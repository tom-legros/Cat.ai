#!/usr/bin/env node
// Le juge du banc : Gemini (CLI) note les textes de rédaction de chaque modèle, de 0 à 10.
// Usage : node outils/banc-modeles-juge.cjs notes/benchmarks [modèle…]
// Lit resultats.json (sans jamais l'écrire, le banc peut tourner en même temps) et écrit juge.json à côté.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const CONSIGNE_JUGE = `Tu es un correcteur exigeant. On a demandé à un petit modèle d'IA :
« {consigne} »
Voici sa réponse, entre les lignes ===.
===
{texte}
===
Note-la de 0 à 10 sur : respect de la demande, exactitude, qualité du français, clarté, longueur adaptée.
Réponds UNIQUEMENT avec un objet JSON sur une ligne : {"note": <entier 0-10>, "pourquoi": "<une phrase en français>"}`;

const CONSIGNE_QCM = `Voici un QCM écrit par un petit modèle d'IA. Dans ce format, la réponse A de chaque question est
censée être la bonne (l'application mélange ensuite les choix).
===
{texte}
===
Compte les questions où A est vraiment la seule bonne réponse. Réponds UNIQUEMENT avec un objet JSON sur une ligne :
{"justes": <entier>, "total": <nombre de questions>, "pourquoi": "<une phrase en français sur les erreurs>"}`;

function lireJustesse(sortie) {
  const json = String(sortie).match(/{[^{}]*"justes"[^{}]*}/);
  if (!json) return null;
  try {
    const { justes, total, pourquoi } = JSON.parse(json[0]);
    if (!Number.isInteger(justes) || !Number.isInteger(total) || justes < 0 || justes > total) return null;
    return { justes, total, pourquoi: String(pourquoi || '').slice(0, 300) };
  } catch { return null; }
}

function demanderGemini(invite) {
  // Un seul mot en argument : sous Windows (shell), les arguments ne sont pas protégés. L'invite passe par l'entrée standard.
  return spawnSync('gemini', ['--skip-trust', '-p', 'Consigne:'], {
    input: invite, encoding: 'utf8', shell: process.platform === 'win32', timeout: 180_000,
  });
}

// Gemini d'abord ; s'il se tait (quota épuisé : erreur 429), Codex en lecture seule, hors du dépôt.
function demanderJuge(invite, lire) {
  const avis = lire(demanderGemini(invite).stdout);
  if (avis) return { ...avis, juge: 'gemini' };
  const r = spawnSync('codex', ['exec', '--skip-git-repo-check', '-s', 'read-only', '-'], {
    input: invite, encoding: 'utf8', shell: process.platform === 'win32', timeout: 300_000, cwd: require('node:os').tmpdir(),
  });
  const secours = lire(r.stdout);
  return secours ? { ...secours, juge: 'codex' } : null;
}

function lireNote(sortie) {
  const json = String(sortie).match(/\{[^{}]*"note"[^{}]*\}/);
  if (!json) return null;
  try {
    const { note, pourquoi } = JSON.parse(json[0]);
    if (!Number.isInteger(note) || note < 0 || note > 10) return null;
    return { note, pourquoi: String(pourquoi || '').slice(0, 300) };
  } catch { return null; }
}

function juger(consigne, texte) {
  const invite = CONSIGNE_JUGE.replace('{consigne}', consigne).replace('{texte}', String(texte).slice(0, 6000));
  return demanderJuge(invite, lireNote) || { note: null, pourquoi: 'juge muet (Gemini et Codex)' };
}

if (require.main === module) {
  const dossier = process.argv[2] || 'notes/benchmarks';
  const resultats = JSON.parse(fs.readFileSync(path.join(dossier, 'resultats.json'), 'utf8'));
  const fichierJuge = path.join(dossier, 'juge.json');
  const juge = fs.existsSync(fichierJuge) ? JSON.parse(fs.readFileSync(fichierJuge, 'utf8')) : {};
  const choisis = process.argv.slice(3);
  for (const [modele, r] of Object.entries(resultats)) {
    if (choisis.length && !choisis.includes(modele)) continue;
    // Ancien format : juge[modele] était la liste des rédactions
    const j = Array.isArray(juge[modele]) ? { redaction: juge[modele] } : (juge[modele] || {});
    // Une note manquante (juge muet) est redemandée ; les autres restent
    if (j.redaction?.some((a) => a.note === null)) delete j.redaction;
    if (j.qcm?.some((a) => a.justes === null)) delete j.qcm;
    j.redaction ??= (r.redaction || []).map(({ consigne, texte }) => {
      const avis = juger(consigne, texte);
      console.log(`${modele} rédaction : ${avis.note ?? '?'}/10 — ${avis.pourquoi}`);
      return { consigne, ...avis };
    });
    j.qcm ??= (r.qcm || []).filter((q) => q.valides > 0).map(({ consigne, texte }) => {
      const avis = demanderJuge(CONSIGNE_QCM.replace('{texte}', String(texte).slice(0, 8000)), lireJustesse) || { justes: null, total: null, pourquoi: 'juge muet' };
      console.log(`${modele} QCM : ${avis.justes ?? '?'}/${avis.total ?? '?'} — ${avis.pourquoi}`);
      return { consigne, ...avis };
    });
    juge[modele] = j;
    fs.writeFileSync(fichierJuge, JSON.stringify(juge, null, 2));
  }
}

module.exports = { lireNote, lireJustesse, CONSIGNE_JUGE };
