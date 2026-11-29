// La jauge de contexte : la mesure d'Ollama quand elle existe, sinon une estimation
const test = require('node:test');
const assert = require('node:assert/strict');
const { contexteUtilise, etatJauge, JETONS_CONSIGNES } = require('../interface/jauge');

test('contexteUtilise : la dernière mesure d Ollama (lus + écrits), plus ce qui a été tapé depuis', () => {
  const messages = [
    { role: 'user', content: 'Bonjour' },
    { role: 'assistant', content: 'Salut', statistiquesOllama: [{ prompt_eval_count: 900, eval_count: 50 }, { prompt_eval_count: 2400, eval_count: 300 }] },
    { role: 'user', content: 'x'.repeat(300) },
  ];
  assert.deepEqual(contexteUtilise(messages), { jetons: 2400 + 300 + 100, mesure: true });
});

test('contexteUtilise : sans mesure, une estimation à partir du texte (après le résumé)', () => {
  const messages = [{ role: 'user', content: 'a'.repeat(3000) }, { role: 'assistant', content: 'b'.repeat(600) }];
  assert.deepEqual(contexteUtilise(messages), { jetons: JETONS_CONSIGNES + 1200, mesure: false });
  assert.deepEqual(contexteUtilise(messages, 1), { jetons: JETONS_CONSIGNES + 200, mesure: false });
  assert.deepEqual(contexteUtilise([]), { jetons: JETONS_CONSIGNES, mesure: false });
});

test('etatJauge : pourcentage, niveau et explication en français', () => {
  const bas = etatJauge({ jetons: 2048, mesure: true }, 8192);
  assert.equal(bas.texte, '25 %');
  assert.equal(bas.niveau, 'bas');
  assert.match(bas.aide, /^2\s048 jetons sur 8\s192\./);
  assert.equal(etatJauge({ jetons: 5000, mesure: false }, 8192).niveau, 'moyen');
  const haut = etatJauge({ jetons: 9000, mesure: false }, 8192);
  assert.equal(haut.pourcent, 100);
  assert.equal(haut.niveau, 'haut');
  assert.match(haut.aide, /^Environ /);
});

test('contexteUtilise : après un résumé, l’ancienne mesure ne compte plus (estimation avec le résumé)', () => {
  const messages = [
    { role: 'user', content: 'a'.repeat(3000) },
    { role: 'assistant', content: 'b'.repeat(600), statistiquesOllama: [{ prompt_eval_count: 7000, eval_count: 300 }] },
  ];
  assert.equal(contexteUtilise(messages, 0).jetons, 7300);
  assert.deepEqual(contexteUtilise(messages, 1, { resume: 'r'.repeat(300), resumeA: 2 }), { jetons: JETONS_CONSIGNES + 100 + 200, mesure: false });
});
