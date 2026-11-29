// Mises à jour d'Ollama et des modèles, proposées dans Réglages › Cerveau.
//
// Ollama (Windows) : son application télécharge elle-même les nouvelles versions dans
// %LOCALAPPDATA%\Ollama\updates_v2\<empreinte>\OllamaSetup.exe, puis attend qu'on la redémarre. Cat Ai repère cet
// installateur (sans aucune requête réseau), vérifie qu'il est signé par Ollama Inc., et l'installe sans fenêtre.
//
// Modèles : un modèle d'Ollama est identifié par l'empreinte (sha256) de son manifeste. /api/tags la donne pour le modèle
// installé, le registre d'Ollama la donne pour la dernière version publiée : si elles diffèrent, une nouvelle version
// existe. Cette vérification ne part que quand l'utilisateur la demande, une petite requête par modèle.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const REGISTRE = 'https://registry.ollama.ai/v2/';
const TAILLE_MAX_MANIFESTE = 1024 * 1024;

const lireVersionTexte = (v) => {
  const m = /^\s*(\d+)\.(\d+)\.(\d+)\s*$/.exec(String(v ?? ''));
  return m ? m.slice(1).map(Number) : null;
};
// 1 si a est plus récente que b, -1 si plus ancienne, 0 si égale, null si l'une n'est pas une version x.y.z
function comparerVersions(a, b) {
  const va = lireVersionTexte(a), vb = lireVersionTexte(b);
  if (!va || !vb) return null;
  for (let i = 0; i < 3; i++) if (va[i] !== vb[i]) return va[i] > vb[i] ? 1 : -1;
  return 0;
}

// « qwen3.5:9b » → library/qwen3.5, tag 9b. Les modèles venus d'ailleurs (hf.co/…) ou du cloud n'ont rien à comparer.
const MORCEAU = /^[a-z0-9][a-z0-9._-]*$/i;
function referenceModele(nom) {
  const [base, tag = 'latest', ...reste] = String(nom || '').split(':');
  if (reste.length || !MORCEAU.test(tag) || /cloud/i.test(tag)) return null;
  const parties = base.split('/');
  if (parties.length > 2 || !parties.every((p) => MORCEAU.test(p) && !/^\.+$/.test(p) && !p.includes('..'))) return null;
  if (parties.length === 2 && parties[0].includes('.')) return null; // un hôte (hf.co), pas un compte Ollama
  return { chemin: parties.length === 2 ? parties.join('/') : `library/${base}`, tag };
}

// L'installateur le plus récent déposé par Ollama, s'il dépasse la version qui tourne ; sinon null
async function installateurPret({ dossier, versionActuelle, lireVersion }) {
  if (!lireVersionTexte(versionActuelle)) return null;
  let sousDossiers;
  try { sousDossiers = fs.readdirSync(dossier, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { return null; }
  let meilleur = null;
  for (const d of sousDossiers) {
    const fichier = path.join(dossier, d.name, 'OllamaSetup.exe');
    if (!fs.existsSync(fichier)) continue;
    let version;
    try { version = String(await lireVersion(fichier)).trim(); } catch { continue; }
    if (comparerVersions(version, versionActuelle) !== 1) continue;
    if (!meilleur || comparerVersions(version, meilleur.version) === 1) meilleur = { fichier, version };
  }
  return meilleur;
}

// Sortie de Get-AuthenticodeSignature, « Statut|Sujet du certificat » : signé, intact, et par Ollama Inc.
function signatureOllama(sortie) {
  const [statut, sujet = ''] = String(sortie || '').trim().split('|');
  return statut === 'Valid' && /(^|,\s*)CN=Ollama Inc\.(,|$)/.test(sujet) && /(^|,\s*)O=Ollama Inc\.(,|$)/.test(sujet);
}

// Pour chaque modèle installé : 'a-jour', 'nouvelle' (une version plus récente est publiée) ou 'inconnu'
async function modelesAMettreAJour(modeles, { fetch, signal } = {}) {
  const resultats = [];
  for (const m of modeles) {
    const ref = referenceModele(m.name);
    if (!ref) { resultats.push({ nom: m.name, etat: 'inconnu' }); continue; }
    try {
      const res = await fetch(`${REGISTRE}${ref.chemin}/manifests/${ref.tag}`, {
        headers: { Accept: 'application/vnd.docker.distribution.manifest.v2+json' },
        redirect: 'error', signal: signal || AbortSignal.timeout(10_000),
      });
      if (!res.ok) { resultats.push({ nom: m.name, etat: 'inconnu' }); continue; }
      const corps = Buffer.from(await res.arrayBuffer());
      if (corps.length > TAILLE_MAX_MANIFESTE) { resultats.push({ nom: m.name, etat: 'inconnu' }); continue; }
      const distante = crypto.createHash('sha256').update(corps).digest('hex');
      const locale = String(m.digest || '').replace(/^sha256:/, '');
      resultats.push({ nom: m.name, etat: distante === locale ? 'a-jour' : 'nouvelle' });
    } catch { resultats.push({ nom: m.name, etat: 'inconnu' }); }
  }
  return resultats;
}

module.exports = { comparerVersions, referenceModele, installateurPret, signatureOllama, modelesAMettreAJour };
