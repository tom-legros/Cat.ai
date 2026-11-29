// Mises à jour d'Ollama (installateur déjà téléchargé par Ollama) et des modèles (comparaison avec le registre)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { comparerVersions, referenceModele, installateurPret, modelesAMettreAJour, signatureOllama } = require('../principal/maj-ollama');

test('versions : comparaison numérique, versions mal formées refusées', () => {
  assert.equal(comparerVersions('0.40.19', '0.40.16'), 1);
  assert.equal(comparerVersions('0.40.9', '0.40.16'), -1);
  assert.equal(comparerVersions('1.0.0', '1.0.0'), 0);
  assert.equal(comparerVersions(' 0.40.19 ', '0.40.16'), 1, 'espaces de VersionInfo tolérés');
  assert.equal(comparerVersions('0.40', '0.40.16'), null);
  assert.equal(comparerVersions('abc', '0.40.16'), null);
});

test('modèles : référence dans le registre, seulement les modèles publiés sur Ollama', () => {
  assert.deepEqual(referenceModele('qwen3.5:9b'), { chemin: 'library/qwen3.5', tag: '9b' });
  assert.deepEqual(referenceModele('llama3.1'), { chemin: 'library/llama3.1', tag: 'latest' });
  assert.deepEqual(referenceModele('quelquun/modele:q4'), { chemin: 'quelquun/modele', tag: 'q4' });
  for (const nom of ['hf.co/org/modele:Q4', 'qwen3.5:cloud', 'gpt-oss:120b-cloud', '../etc:x', 'a/b/c:d', '', 'x y']) {
    assert.equal(referenceModele(nom), null, nom);
  }
});

test('Ollama : l’installateur prêt le plus récent, seulement s’il dépasse la version installée', async () => {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'maj-ollama-'));
  const versions = {};
  for (const [hash, version] of [['aa', '0.40.17'], ['bb', '0.40.19'], ['cc', 'pas une version']]) {
    fs.mkdirSync(path.join(dossier, hash));
    const f = path.join(dossier, hash, 'OllamaSetup.exe');
    fs.writeFileSync(f, 'x');
    versions[f] = version;
  }
  fs.mkdirSync(path.join(dossier, 'dd')); // dossier sans installateur
  const lireVersion = async (f) => versions[f];
  const pret = await installateurPret({ dossier, versionActuelle: '0.40.16', lireVersion });
  assert.equal(pret.version, '0.40.19');
  assert.equal(pret.fichier, path.join(dossier, 'bb', 'OllamaSetup.exe'));
  assert.equal(await installateurPret({ dossier, versionActuelle: '0.40.19', lireVersion }), null, 'déjà à jour');
  assert.equal(await installateurPret({ dossier: path.join(dossier, 'absent'), versionActuelle: '0.40.16', lireVersion }), null);
  assert.equal(await installateurPret({ dossier, versionActuelle: null, lireVersion }), null, 'Ollama ne répond pas : on ne propose rien');
});

test('Ollama : signature acceptée seulement si valide et signée par Ollama Inc.', () => {
  assert.equal(signatureOllama('Valid|CN=Ollama Inc., O=Ollama Inc., L=Toronto'), true);
  assert.equal(signatureOllama('NotSigned|'), false);
  assert.equal(signatureOllama('HashMismatch|CN=Ollama Inc., O=Ollama Inc.'), false);
  assert.equal(signatureOllama('Valid|CN=Pas Ollama Inc. du tout, O=Autre'), false);
  assert.equal(signatureOllama('Valid|CN=Autre, O=Ollama Inc.'), false);
});

test('modèles : à jour quand l’empreinte locale est celle du manifeste du registre', async () => {
  const manifeste = (n) => Buffer.from(JSON.stringify({ schemaVersion: 2, n }));
  const empreinte = (b) => crypto.createHash('sha256').update(b).digest('hex');
  const appels = [];
  const fetch = async (url, options) => {
    appels.push({ url, options });
    if (url.includes('introuvable')) return { ok: false, status: 404 };
    return { ok: true, status: 200, arrayBuffer: async () => manifeste(url.includes('qwen3.5') ? 'neuf' : 'pareil') };
  };
  const modeles = [
    { name: 'qwen3.5:9b', digest: empreinte(manifeste('ancien')) },
    { name: 'gemma4:e4b', digest: empreinte(manifeste('pareil')) },
    { name: 'introuvable:1b', digest: 'x' },
    { name: 'hf.co/org/m:Q4', digest: 'y' },
  ];
  const r = await modelesAMettreAJour(modeles, { fetch });
  assert.deepEqual(r.map((m) => [m.nom, m.etat]), [['qwen3.5:9b', 'nouvelle'], ['gemma4:e4b', 'a-jour'], ['introuvable:1b', 'inconnu'], ['hf.co/org/m:Q4', 'inconnu']]);
  assert.equal(appels.length, 3, 'rien demandé pour un modèle hors du registre');
  assert.ok(appels.every((a) => a.url.startsWith('https://registry.ollama.ai/v2/') && a.options.redirect === 'error'));
  assert.equal(appels[0].url, 'https://registry.ollama.ai/v2/library/qwen3.5/manifests/9b');
});
