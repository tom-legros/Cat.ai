// Réglage automatique des couches envoyées sur la carte graphique (num_gpu), quand un modèle déborde en RAM
const test = require('node:test');
const assert = require('node:assert/strict');
const { apresReponse, couchesPour, debitDe, SEUIL_LENT } = require('../principal/couches-gpu');

const lent = { debit: 3.8, totalCouches: 33, toutSurCarte: true };

test('couches : un modèle rapide ou déjà en partie sur le processeur ne change pas', () => {
  assert.deepEqual(apresReponse({}, 'm', { debit: 40, totalCouches: 33, toutSurCarte: true }), {});
  assert.deepEqual(apresReponse({}, 'm', { debit: 3, totalCouches: 33, toutSurCarte: false }), {}, 'machine sans carte : rien à régler');
  assert.deepEqual(apresReponse({}, 'm', { debit: 3, totalCouches: null, toutSurCarte: true }), {}, 'nombre de couches inconnu');
  assert.deepEqual(apresReponse({}, 'm', { debit: NaN, totalCouches: 33, toutSurCarte: true }), {});
});

test('couches : lent alors que tout est sur la carte → 3 couches de moins à la réponse suivante', () => {
  const etat = apresReponse({}, 'qwen3.5:9b', lent);
  assert.equal(couchesPour(etat, 'qwen3.5:9b'), 30);
  assert.equal(couchesPour(etat, 'autre'), undefined);
});

test('couches : le réglage est gardé quand la vitesse fait au moins ×1,5', () => {
  let etat = apresReponse({}, 'm', lent);
  etat = apresReponse(etat, 'm', { debit: 27.6, totalCouches: 33, toutSurCarte: false });
  assert.equal(couchesPour(etat, 'm'), 30);
  assert.equal(etat.m.regle, true);
  // Réglé : plus rien ne bouge, même après une réponse lente (autre programme ouvert)
  assert.deepEqual(apresReponse(etat, 'm', { debit: 2, totalCouches: 33, toutSurCarte: false }), etat);
});

test('couches : sans gain, 3 couches de plus à chaque essai, puis abandon et retour au réglage d’Ollama', () => {
  let etat = apresReponse({}, 'm', lent);
  etat = apresReponse(etat, 'm', { debit: 4, totalCouches: 33, toutSurCarte: false });
  assert.equal(couchesPour(etat, 'm'), 27);
  etat = apresReponse(etat, 'm', { debit: 4.1, totalCouches: 33, toutSurCarte: false });
  assert.equal(couchesPour(etat, 'm'), 24);
  etat = apresReponse(etat, 'm', { debit: 4.2, totalCouches: 33, toutSurCarte: false });
  assert.equal(couchesPour(etat, 'm'), undefined, 'aucun gain : Ollama décide de nouveau');
  assert.equal(etat.m.regle, true);
  assert.deepEqual(apresReponse(etat, 'm', lent), etat, 'on ne recommence pas en boucle');
});

test('couches : seuil de lenteur et vitesse calculée sur toutes les étapes de la réponse', () => {
  assert.ok(SEUIL_LENT >= 8 && SEUIL_LENT <= 15);
  assert.equal(debitDe([{ eval_count: 100, eval_duration: 10e9 }, { eval_count: 50, eval_duration: 5e9 }]), 10);
  assert.ok(Number.isNaN(debitDe([{ eval_count: 5, eval_duration: 1e9 }])), 'trop peu de jetons pour juger');
  assert.ok(Number.isNaN(debitDe([])));
});

test('couches : un état abîmé sur le disque est ignoré', () => {
  assert.equal(couchesPour(null, 'm'), undefined);
  assert.equal(couchesPour({ m: { couches: 'beaucoup' } }, 'm'), undefined);
  assert.equal(couchesPour({ m: { couches: -2 } }, 'm'), undefined);
});

test('couches : optionsOllama envoie num_gpu seulement quand un réglage existe', () => {
  const envoi = require('../principal/envoi');
  assert.equal(envoi.optionsOllama('qwen3.5:9b').num_gpu, undefined);
  envoi.reglerCouchesGpu((modele) => (modele === 'qwen3.5:9b' ? 30 : undefined));
  try {
    assert.equal(envoi.optionsOllama('qwen3.5:9b').num_gpu, 30);
    assert.equal(envoi.optionsOllama('gemma4').num_gpu, undefined);
    assert.equal(envoi.optionsOllama('qwen3.5:9b').num_ctx, 8192);
  } finally { envoi.reglerCouchesGpu(() => undefined); }
});

test('couches : le réglage partagé (app et catai) interroge Ollama seulement après une réponse lente', async () => {
  const { creerReglage } = require('../principal/couches-gpu');
  let ecrit = null; const appels = [];
  const fetch = async (url) => {
    appels.push(url);
    return { json: async () => (url.endsWith('/api/ps')
      ? { models: [{ name: 'm', size: 100, size_vram: 100 }] }
      : { model_info: { 'general.architecture': 'qwen35', 'qwen35.block_count': 32 } }) };
  };
  const r = creerReglage({ lire: () => ({}), ecrire: (e) => { ecrit = e; }, ollama: 'http://o', fetch });
  const stat = (debit) => [{ eval_count: debit * 10, eval_duration: 10e9 }];
  assert.equal(await r.apres('m', stat(40)), null);
  assert.equal(appels.length, 0, 'réponse rapide : aucune requête');
  assert.equal(await r.apres('m', stat(4)), 'essai');
  assert.equal(r.couches('m'), 30);
  assert.equal(ecrit.m.couches, 30);
  assert.equal(await r.apres('m', stat(27)), 'regle');
  r.oublier('m');
  assert.equal(r.couches('m'), undefined);
  assert.deepEqual(ecrit, {});
});

// Vu en test (2026-11-29) : pilote de la carte coincé, 1,1 à 1,6 jetons/s quel que soit le réglage. Le réglage ne doit
// pas retenir un « bon partage » trouvé dans cet état, ni rester bloqué : un « sans gain » est réessayé le lendemain.
test('saturation de tout le PC : pas de réglage gardé sous le seuil, et « sans gain » oublié après un jour', () => {
  const essai = { m: { couches: 30, reference: 1.1, essai: 1 } };
  const apres = apresReponse(essai, 'm', { debit: 1.8, totalCouches: 33, toutSurCarte: true }, 1000);
  assert.equal(apres.m.regle, undefined, '1,8 jetons/s ne prouve rien : on continue les essais');
  const fini = apresReponse({ m: { couches: 24, reference: 1.1, essai: 3 } }, 'm', { debit: 1.5, totalCouches: 33, toutSurCarte: true }, 1000);
  assert.deepEqual(fini.m, { regle: true, sansGain: true, jusqua: 1000 + 24 * 3600e3 });
  assert.equal(apresReponse(fini, 'm', { debit: 2, totalCouches: 33, toutSurCarte: true }, 2000), fini, 'le même jour : rien');
  const lendemain = apresReponse(fini, 'm', { debit: 2, totalCouches: 33, toutSurCarte: true }, 1000 + 25 * 3600e3);
  assert.equal(lendemain.m.essai, 1, 'le lendemain, encore lent : on réessaie');
});

test('attente longue : le conseil « carte graphique pleine » apparaît après 45 s sans un mot', () => {
  const r = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'renderer.js'), 'utf8');
  assert.match(r, /const ATTENTE_SATUREE = 45000;/);
  assert.ok(r.includes('silence >= ATTENTE_SATUREE ? CONSEIL_SATURE : ""'));
});
