// La mémoire dans catai.md : lisible, modifiable à la main, reprise de l'ancien memory.json
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { memoireDepuisMarkdown, markdownDepuisMemoire, lireMemoire, ecrireMemoire } = require('../principal/memoire-md');
const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'catai-memoire-'));

test('memoireDepuisMarkdown : les lignes de liste sont les souvenirs, le reste est ignoré', () => {
  const md = '# Ce que Cat Ai sait de toi\n\nUne explication.\n\n- je code en Python\n* je révise le bac\n  + j\'ai une RX 6600\n- je code en Python\n-pas une liste\n';
  assert.deepEqual(memoireDepuisMarkdown(md), ['je code en Python', 'je révise le bac', "j'ai une RX 6600"]);
  assert.deepEqual(memoireDepuisMarkdown(''), []);
});

test('markdownDepuisMemoire puis relecture : on retrouve les mêmes souvenirs', () => {
  const md = markdownDepuisMemoire(['a', 'b']);
  assert.match(md, /^# Ce que Cat Ai sait de toi\n/);
  assert.match(md, /\n- a\n- b\n$/);
  assert.deepEqual(memoireDepuisMarkdown(md), ['a', 'b']);
});

test('lireMemoire : reprend memory.json au premier lancement et le garde en sauvegarde', () => {
  const d = dossier();
  fs.writeFileSync(path.join(d, 'memory.json'), JSON.stringify(['je code en Python', 'je suis en BTS']));
  assert.deepEqual(lireMemoire(d), ['je code en Python', 'je suis en BTS']);
  assert.ok(fs.existsSync(path.join(d, 'catai.md')));
  assert.ok(fs.existsSync(path.join(d, 'memory.json.avant-catai')));
  assert.ok(!fs.existsSync(path.join(d, 'memory.json')));
  // Une modification à la main est lue telle quelle
  fs.appendFileSync(path.join(d, 'catai.md'), '- ajouté à la main\n');
  assert.deepEqual(lireMemoire(d), ['je code en Python', 'je suis en BTS', 'ajouté à la main']);
  assert.deepEqual(lireMemoire(dossier()), [], 'sans rien : une mémoire vide');
});

test('ecrireMemoire : enregistre nettoyé, garde l en-tête', () => {
  const d = dossier();
  assert.deepEqual(ecrireMemoire(d, ['  x  ', 'x', '', 'y']), ['x', 'y']);
  assert.match(fs.readFileSync(path.join(d, 'catai.md'), 'utf8'), /^# Ce que Cat Ai sait de toi[\s\S]*\n- x\n- y\n$/);
});
