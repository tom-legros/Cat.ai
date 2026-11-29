// Le banc d'essai des modèles : sa notation automatique doit être juste
const test = require('node:test');
const assert = require('node:assert/strict');
const { noterQcm, nombreFinal, noterCode, CODE } = require('../outils/banc-modeles.cjs');

test('noterQcm : compte les questions bien formées (3 choix ou plus, bonne réponse en A, explication)', () => {
  const texte = "Voici :\n```qcm\nQ: Capitale de l'Italie ?\nA) Rome\nB) Milan\nC) Naples\n> Rome depuis 1871.\n\nQ: 2+2 ?\nA) 4\nB) 5\n```";
  assert.deepEqual(noterQcm(texte), { valides: 1, questions: 2 });
  assert.deepEqual(noterQcm('pas de bloc'), { valides: 0, questions: 0 });
});

test('nombreFinal : prend le nombre après « Réponse : », virgule comprise, sinon le dernier nombre', () => {
  assert.equal(nombreFinal('On calcule 0,3 × 0,7.\nRéponse : 0,21'), 0.21);
  assert.equal(nombreFinal('**Réponse :** 155 minutes'), 155);
  assert.equal(nombreFinal('Il reste 20 œufs.'), 20);
  assert.ok(Number.isNaN(nombreFinal('aucune idée')));
});

test('noterCode : une bonne fonction passe ses tests, une fausse échoue', () => {
  const [signature, , tests] = CODE.find(([s]) => s.startsWith('moyenne'));
  assert.equal(noterCode(signature, tests, '```js\nfunction moyenne(t) { return t.length ? t.reduce((a, b) => a + b, 0) / t.length : 0; }\n```').ok, true);
  assert.equal(noterCode(signature, tests, '```js\nfunction moyenne(t) { return 0; }\n```').ok, false);
});

test('juge du banc : seule une note entière de 0 à 10 dans un JSON est retenue', () => {
  const { lireNote } = require('../outils/banc-modeles-juge.cjs');
  assert.deepEqual(lireNote('Voici : {"note": 7, "pourquoi": "clair"}'), { note: 7, pourquoi: 'clair' });
  assert.equal(lireNote('{"note": 12, "pourquoi": "x"}'), null);
  assert.equal(lireNote('{"note": 6.5}'), null);
  assert.equal(lireNote('pas de json'), null);
});

test('juge du banc : la justesse d’un QCM n’accepte qu’un compte cohérent', () => {
  const { lireJustesse } = require('../outils/banc-modeles-juge.cjs');
  assert.deepEqual(lireJustesse('{"justes": 4, "total": 5, "pourquoi": "Q3 fausse"}'), { justes: 4, total: 5, pourquoi: 'Q3 fausse' });
  assert.equal(lireJustesse('{"justes": 6, "total": 5}'), null);
  assert.equal(lireJustesse('rien'), null);
});
