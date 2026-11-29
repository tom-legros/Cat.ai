// La mémoire du chat dans catai.md (dossier de l'app) : un fichier Markdown lisible et modifiable à la main, comme
// un CLAUDE.md. Une ligne « - » par souvenir ; le reste (titre, explications, lignes vides) est ignoré à la lecture.
// Au premier lancement, l'ancienne mémoire (memory.json) y est recopiée, puis gardée sous un autre nom en sauvegarde.
const fs = require('fs');
const path = require('path');
const { nettoyerMemoire } = require('./memoire');

const FICHIER = 'catai.md';
const ANCIEN = 'memory.json';
const ENTETE = `# Ce que Cat Ai sait de toi

Cat Ai lit ce fichier au début de chaque discussion. Tu peux le modifier ici ou dans Cat Ai (Réglages › Mémoire) :
une ligne qui commence par « - » = un souvenir. Le reste du fichier est ignoré.

`;

// Les souvenirs d'un texte Markdown : les lignes de liste (« - », « * » ou « + »), nettoyées comme avant
function memoireDepuisMarkdown(texte) {
  const faits = String(texte || '').split(/\r?\n/).map((l) => l.match(/^\s*[-*+]\s+(.+)$/)?.[1]).filter(Boolean);
  return nettoyerMemoire(faits);
}

function markdownDepuisMemoire(faits) {
  const liste = nettoyerMemoire(faits);
  return ENTETE + (liste.length ? liste.map((f) => `- ${f}`).join('\n') + '\n' : '');
}

// Lit catai.md ; s'il n'existe pas encore, reprend memory.json (gardé en memory.json.avant-catai)
function lireMemoire(dossier) {
  const fichier = path.join(dossier, FICHIER);
  try { return memoireDepuisMarkdown(fs.readFileSync(fichier, 'utf8')); } catch (err) { if (err.code !== 'ENOENT') return []; }
  let anciens = [];
  try { anciens = JSON.parse(fs.readFileSync(path.join(dossier, ANCIEN), 'utf8')); } catch { anciens = []; }
  const faits = nettoyerMemoire(anciens);
  try {
    fs.writeFileSync(fichier, markdownDepuisMemoire(faits));
    if (fs.existsSync(path.join(dossier, ANCIEN))) fs.renameSync(path.join(dossier, ANCIEN), path.join(dossier, `${ANCIEN}.avant-catai`));
  } catch { /* dossier en lecture seule : la mémoire reste lisible */ }
  return faits;
}

// Écrit la mémoire en gardant l'en-tête ; renvoie ce qui a été enregistré (nettoyé), ou null en cas d'échec
function ecrireMemoire(dossier, faits) {
  const propre = nettoyerMemoire(faits);
  try {
    const fichier = path.join(dossier, FICHIER);
    const temporaire = `${fichier}.${process.pid}.tmp`;
    fs.writeFileSync(temporaire, markdownDepuisMemoire(propre));
    fs.renameSync(temporaire, fichier);
    return propre;
  } catch { return null; }
}

module.exports = { FICHIER, memoireDepuisMarkdown, markdownDepuisMemoire, lireMemoire, ecrireMemoire };
