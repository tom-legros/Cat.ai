// Le chat connaît la date du jour, dans l'app comme dans catai (sans l'heure : le message change une fois par jour,
// les consignes restent identiques et Ollama les garde en cache)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('date : une phrase claire, avec le jour de la semaine et l’année', () => {
  const ctx = vm.createContext({});
  vm.runInContext(`${lire('interface/personnalite.js')}\n;globalThis.__phrase = phraseDate(new Date(2026, 10, 28, 23, 59));`, ctx);
  assert.equal(ctx.__phrase, 'Nous sommes le samedi 28 novembre 2026.');
});

test('date : envoyée avec chaque question, dans l’app et dans catai, mais pas dans les consignes fixes', () => {
  const renderer = lire('renderer.js');
  // Dans projectInfo : le chat et le préchauffage envoient exactement le même contexte (sinon le cache d'Ollama est perdu)
  const projectInfo = renderer.match(/async function projectInfo[\s\S]*?\n}/)[0];
  assert.match(projectInfo, /if \(!ctx\) return phraseDate\(\);/);
  assert.match(projectInfo, /return `\$\{phraseDate\(\)\}\$\{p\}`;/);
  assert.match(lire('cli/catai.js'), /name: 'contexte_projet', content: `\$\{phraseDate\(\)\}/);
  assert.doesNotMatch(lire('interface/personnalite.js').match(/function systemPrompt[\s\S]*?\n}/)?.[0] || '', /phraseDate/, 'les consignes ne changent pas avec la date');
});
