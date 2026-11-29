// Fiches de révision téléchargées : nom de fichier sûr, page imprimable sans script
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { nomFichier, pageFiche, policesIntegrees } = require('../principal/fiche');

test('nomFichier : lisible et sans caractère interdit', () => {
  assert.equal(nomFichier('La loi de Bernoulli', 'pdf'), 'Fiche - La loi de Bernoulli.pdf');
  assert.equal(nomFichier('HTTP : GET/POST <CRUD>?', 'md'), 'Fiche - HTTP GET POST CRUD.md');
  assert.equal(nomFichier('', 'pdf'), 'Fiche - Fiche de révision.pdf');
});

test('pageFiche : le titre est échappé, aucun script ne peut s exécuter, le contenu est gardé', () => {
  const page = pageFiche('<script>alert(1)</script>Fiche', '<h2>Notions clés</h2><p>Le contenu</p>');
  assert.doesNotMatch(page, /<script>alert/);
  assert.match(page, /&lt;script&gt;alert\(1\)&lt;\/script&gt;Fiche/);
  assert.match(page, /Content-Security-Policy" content="default-src 'none';/);
  assert.match(page, /<main><h2>Notions clés<\/h2><p>Le contenu<\/p><\/main>/);
  assert.match(page, /@page \{ size: A4;/);
});

test('policesIntegrees : les polices de l app en données, sans lien vers le disque', () => {
  const css = policesIntegrees(path.join(__dirname, '..', 'fonts'));
  assert.match(css, /font-family: "Jost"; font-weight: 300 700; src: url\(data:font\/woff2;base64,/);
  assert.doesNotMatch(css, /file:/);
  assert.equal(policesIntegrees(path.join(__dirname, 'absent')), '\n\n');
});

test('pageFiche : le premier titre du texte n est pas répété sous l en-tête', () => {
  const page = pageFiche('Bernoulli', '<h1>Bernoulli</h1>\n<h2>L essentiel</h2>');
  assert.match(page, /<main><h2>L essentiel<\/h2><\/main>/);
});

// Retour de test : la fiche finissait sur un « A: on » brut, et les réponses étaient sous les questions.
test('fiche : les questions pour se tester sans réponse, puis une partie « Réponses » à la fin', () => {
  const consigne = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'interface', 'personnalite.js'), 'utf8').match(/const CONSIGNE_FICHE = "([^"]+)"/)[1];
  assert.match(consigne, /« Pour se tester » \(3 questions numérotées, sans leur réponse\) ; « Réponses » en dernier/);
  assert.doesNotMatch(consigne, /chacune suivie de sa réponse/);
});
