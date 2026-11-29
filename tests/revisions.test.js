// Carnet de révision : chaque question de QCM est retenue et revient selon la répétition espacée (boîtes de Leitner)
const test = require('node:test');
const assert = require('node:assert/strict');
const { noterReponse, aReviser, qcmDeRevision, resumeCarnet, JOUR, INTERVALLES, MAX_QUESTIONS } = require('../principal/revisions');

const T0 = Date.UTC(2026, 10, 28, 8, 0, 0);
const question = { question: 'Où se fait la photosynthèse ?', choix: ['Dans les mitochondries', 'Dans les chloroplastes', 'Dans le noyau'], bonne: 1, explication: 'Les chloroplastes contiennent la chlorophylle.', sujet: 'SVT' };

test('une question réussie du premier coup va en boîte 2 et revient plus tard ; ratée, elle va en boîte 1 et revient tout de suite', () => {
  const juste = noterReponse([], question, true, T0);
  assert.equal(juste.length, 1);
  assert.equal(juste[0].boite, 2);
  assert.equal(juste[0].prochaine, T0 + INTERVALLES[2] * JOUR);
  assert.deepEqual(juste[0].choix, ['Dans les chloroplastes', 'Dans les mitochondries', 'Dans le noyau'], 'la bonne réponse est rangée en premier');
  assert.equal(juste[0].sujet, 'SVT');

  const fausse = noterReponse([], question, false, T0);
  assert.equal(fausse[0].boite, 1);
  assert.equal(fausse[0].prochaine, T0, 'à revoir tout de suite');
  assert.equal(fausse[0].ratees, 1);
});

test('la même question est reconnue même si ses choix arrivent dans un autre ordre ; elle monte de boîte en boîte puis redescend en boîte 1', () => {
  let carnet = noterReponse([], question, true, T0);
  const melangee = { ...question, choix: ['Dans le noyau', 'Dans les chloroplastes', 'Dans les mitochondries'], bonne: 1 };
  carnet = noterReponse(carnet, melangee, true, T0 + 3 * JOUR);
  assert.equal(carnet.length, 1);
  assert.equal(carnet[0].boite, 3);
  assert.equal(carnet[0].vues, 2);
  carnet = noterReponse(carnet, question, true, T0 + 10 * JOUR);
  carnet = noterReponse(carnet, question, true, T0 + 20 * JOUR);
  carnet = noterReponse(carnet, question, true, T0 + 40 * JOUR);
  assert.equal(carnet[0].boite, 5, 'la boîte 5 est la dernière');
  assert.equal(carnet[0].prochaine, T0 + 40 * JOUR + INTERVALLES[5] * JOUR);
  carnet = noterReponse(carnet, question, false, T0 + 60 * JOUR);
  assert.equal(carnet[0].boite, 1);
});

test('aReviser : seulement les questions dues, les plus en retard et les moins sues d abord, au plus n', () => {
  let carnet = [];
  carnet = noterReponse(carnet, { ...question, question: 'Q1' }, true, T0); // boîte 2, due dans 2 jours
  carnet = noterReponse(carnet, { ...question, question: 'Q2' }, false, T0); // boîte 1, due maintenant
  carnet = noterReponse(carnet, { ...question, question: 'Q3' }, false, T0 - JOUR); // boîte 1, due depuis hier
  assert.deepEqual(aReviser(carnet, T0).map((q) => q.question), ['Q3', 'Q2']);
  assert.deepEqual(aReviser(carnet, T0 + 3 * JOUR).map((q) => q.question), ['Q3', 'Q2', 'Q1']);
  assert.equal(aReviser(carnet, T0, 1).length, 1);
});

test('qcmDeRevision : un bloc qcm lisible par la carte de l app, bonne réponse en A, avec l explication', () => {
  const carnet = noterReponse([], question, false, T0);
  const bloc = qcmDeRevision(aReviser(carnet, T0));
  assert.match(bloc, /^```qcm\n/);
  assert.match(bloc, /\nQ: Où se fait la photosynthèse \?\nA\) Dans les chloroplastes\nB\) Dans les mitochondries\nC\) Dans le noyau\n> Les chloroplastes contiennent la chlorophylle\.\n/);
  assert.match(bloc, /```$/);
  // La carte de l'app relit bien ce bloc
  const { lireQcm } = require('../interface/qcm');
  const qcm = lireQcm(bloc.replace(/^```qcm\n|```$/g, ''));
  assert.equal(qcm.questions.length, 1);
  assert.equal(qcm.questions[0].bonne, 0);
  assert.equal(qcmDeRevision([]), '');
});

test('resumeCarnet et limites : combien à revoir, combien sues ; le carnet ne grossit pas sans fin ; les entrées mal formées sont ignorées', () => {
  let carnet = [];
  carnet = noterReponse(carnet, { ...question, question: 'A' }, false, T0);
  carnet = noterReponse(carnet, { ...question, question: 'B' }, true, T0);
  assert.deepEqual(resumeCarnet(carnet, T0), { total: 2, aRevoir: 1, sues: 0 });
  for (let i = 0; i < MAX_QUESTIONS + 20; i++) carnet = noterReponse(carnet, { ...question, question: `Q${i}` }, true, T0 + i);
  assert.equal(carnet.length, MAX_QUESTIONS);
  assert.deepEqual(noterReponse(carnet.slice(0, 2), { question: '', choix: [], bonne: 0 }, true, T0).length, 2);
  assert.deepEqual(noterReponse([], { question: 'x', choix: ['a', 'b'], bonne: 5 }, true, T0), []);
  assert.deepEqual(aReviser('pas un tableau', T0), []);
});

test('branchement : les QCM notent chaque réponse, /reviser tire les questions du jour sans appeler le modèle', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const main = lire('main.js');
  assert.match(main, /ipcMain\.handle\('revision-noter'/);
  assert.match(main, /ipcMain\.handle\('revisions-a-revoir'/);
  assert.match(lire('preload.js'), /revisionNoter: \(question, juste\) => ipcRenderer\.invoke\('revision-noter', \{ question, juste \}\)/);
  const qcm = lire('interface/qcm.js');
  assert.match(qcm, /window\.api\?\.revisionNoter\?\.\(\{ question: q\.question, choix: q\.choix, bonne: q\.bonne, explication: q\.explication, sujet \}, i === q\.bonne\)/);
  const renderer = lire('renderer.js');
  // La commande /reviser est retirée (retour de test) ; reviser() sert encore à la séance « veille » de l'accueil
  assert.doesNotMatch(renderer, /case "reviser"/);
  assert.match(renderer, /async function reviser\(\)/);
  const { trouverCommande, COMMANDES } = require('../interface/commandes');
  assert.equal(trouverCommande('/reviser'), null);
  // Les commandes d'agent (dont /garder et /jeter) sont marquées expérimentales : cachées sans les fonctions bêta
  for (const agent of ['agent', 'chantier', 'taches', 'garder', 'jeter']) assert.equal(COMMANDES.find((c) => c.nom === agent).experimental, true, agent);
});
