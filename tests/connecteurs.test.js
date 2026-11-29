// Connecteurs de Réglages › Outils : boîte mail, agenda, fichiers et notes (le navigateur est retiré pour l'instant)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { connecteursActifs, connecteurDeLOutil, CONNECTEURS } = require('../principal/connecteurs');
const { outilsPour } = require('../principal/outils');

const noms = (mode) => outilsPour(mode).map((o) => o.function.name);

test('connecteurs : branchés seulement quand settings.json le dit, et jamais sans ce qu’il leur faut', () => {
  assert.deepEqual(connecteursActifs({}), { notes: false, agenda: false, mail: false });
  const actifs = connecteursActifs({ connecteurs: {
    notes: { actif: true, dossier: 'C:/notes' }, agenda: { actif: true, adresseChiffree: 'x' },
    navigateur: { actif: true }, mail: { actif: false, utilisateur: 'a@b.c' }, // navigateur : réglage ancien, ignoré
  } });
  assert.deepEqual(actifs, { notes: true, agenda: true, mail: false });
  assert.equal(connecteursActifs({ connecteurs: { notes: { actif: true } } }).notes, false, 'sans dossier, rien');
  assert.equal(connecteursActifs({ connecteurs: { agenda: { actif: true, adresseChiffree: 'x' } } }, { electron: false }).agenda, false, 'catai : pas d’adresse chiffrée lisible');
});

test('connecteurs : chaque outil appartient à un seul connecteur', () => {
  const vus = new Set();
  for (const [id, c] of Object.entries(CONNECTEURS)) {
    for (const outil of c.outils) {
      assert.ok(!vus.has(outil), outil);
      vus.add(outil);
      assert.equal(connecteurDeLOutil(outil), id);
    }
  }
  assert.equal(connecteurDeLOutil('lire_fichier'), null);
});

test('connecteurs : leurs outils ne sont proposés au modèle que s’ils sont branchés, à la fin de la liste', () => {
  const sans = noms({ projet: true, documents: true });
  for (const c of Object.values(CONNECTEURS)) for (const o of c.outils) assert.ok(!sans.includes(o), o);
  const avec = noms({ projet: true, documents: true, connecteurs: { notes: true, agenda: false, mail: false } });
  assert.ok(avec.includes('lire_note') && !avec.includes('lire_agenda'));
  // Le début de la liste ne change pas (cache d'Ollama)
  assert.deepEqual(avec.slice(0, sans.length), sans);
  // Petite machine : pas de connecteurs
  assert.ok(!noms({ legere: true, connecteurs: { notes: true } }).includes('lire_note'));
});

test('fichiers et notes : lus dans le dossier branché, jamais en dehors, même sans projet ouvert', async () => {
  const { executerOutil } = require('../principal/agent');
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-'));
  fs.mkdirSync(path.join(dossier, 'cours'));
  fs.writeFileSync(path.join(dossier, 'cours', 'bernoulli.md'), '# Loi de Bernoulli\nP(X=1) = p\n');
  const ctx = { projet: () => null, reglages: () => ({ connecteurs: { notes: { actif: true, dossier } } }), ui: { demander: async () => true } };
  assert.match(await executerOutil('lister_notes', {}, ctx), /cours/);
  assert.match(await executerOutil('lire_note', { chemin: 'cours/bernoulli.md' }, ctx), /P\(X=1\) = p/);
  assert.match(await executerOutil('chercher_notes', { texte: 'Bernoulli' }, ctx), /bernoulli\.md/);
  await assert.rejects(executerOutil('lire_note', { chemin: '../dehors.txt' }, ctx));
  const debranche = { ...ctx, reglages: () => ({ connecteurs: { notes: { actif: true, dossier: path.join(dossier, 'absent') } } }) };
  assert.match(await executerOutil('lire_note', { chemin: 'x.md' }, debranche), /Réglages › Outils/);
});

test('navigateur retiré : plus d’outil ouvrir_page ni cliquer_page, ni panneau, ni tuile', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const o of ['ouvrir_page', 'cliquer_page']) assert.ok(!noms({ projet: true, connecteurs: { notes: true, agenda: true, mail: true } }).includes(o), o);
  assert.doesNotMatch(lire('index.html'), /panneau-navigateur|ouvrir-navigateur|data-connecteur="navigateur"/);
  assert.doesNotMatch(lire('main.js'), /WebContentsView|navigateur-zone/);
});

// Retour de test : « lis le README d'Assistant-IA dans mes notes » ouvrait une fenêtre « Ouvrir un dossier »
test('fichiers et notes : parler de ses notes ne propose pas d’ouvrir un projet', () => {
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');
  assert.ok(renderer.includes('const trouve = text && !parleDeSesNotes && (await detectProject(text));'));
  const regle = /\b(mes|tes|dans les) notes\b/i;
  assert.ok(regle.test("lis le README d'Assistant-IA dans mes notes"));
  assert.ok(!regle.test('ouvre Assistant-IA'));
});
