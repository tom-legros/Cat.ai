// Le tableau des résultats du banc des modèles (outils/banc-modeles.cjs), en Markdown
//   node outils/banc-modeles-tableau.cjs [dossier]   → écrit <dossier>/tableau.md et l'affiche
const fs = require('fs');
const path = require('path');

const DOSSIER = path.resolve(process.argv[2] || path.join(__dirname, '..', 'notes', 'benchmarks'));
const mediane = (l) => { const t = l.filter(Number.isFinite).sort((a, b) => a - b); return t.length ? t[Math.floor(t.length / 2)] : NaN; };
const arrondi = (n, d = 1) => (Number.isFinite(n) ? n.toLocaleString('fr-FR', { maximumFractionDigits: d }) : '–');

// Les avis du juge (outils/banc-modeles-juge.cjs) : note moyenne des rédactions, QCM vraiment justes
function avisJuge(j) {
  if (!j) return {};
  const notes = (Array.isArray(j) ? j : j.redaction || []).map((a) => a.note).filter(Number.isFinite);
  const qcm = (j.qcm || []).filter((a) => Number.isInteger(a.justes));
  return {
    redaction: notes.length ? arrondi(notes.reduce((a, b) => a + b, 0) / notes.length) : undefined,
    qcm: qcm.length ? `${qcm.reduce((n, a) => n + a.justes, 0)}/${qcm.reduce((n, a) => n + a.total, 0)}` : undefined,
  };
}

function ligne(r, juge) {
  if (r.erreur) return { modele: r.modele, erreur: r.erreur };
  const qcmValides = r.qcm.reduce((n, q) => n + q.valides, 0);
  const qcmTotal = r.qcm.length * 5;
  const juste = r.problemes.filter((p) => p.juste).length;
  const code = r.code.filter((c) => c.ok).length;
  const outils = r.outils.filter((o) => o.ok).length;
  const toutes = [...r.vitesse, ...r.problemes.map((p) => p.mesures), ...r.outils.map((o) => o.mesures)];
  return {
    modele: r.modele,
    qcm: `${qcmValides}/${qcmTotal}`, raisonnement: `${juste}/${r.problemes.length}`, code: `${code}/${r.code.length}`, outils: `${outils}/${r.outils.length}`,
    redaction: avisJuge(juge).redaction ?? '–', justesseQcm: avisJuge(juge).qcm ?? '–',
    vitesse: mediane(r.vitesse.map((m) => m.motsParSeconde)), demarrage: mediane(toutes.map((m) => m.avantPremierMot)),
    dureeQcm: mediane(r.qcm.map((q) => q.mesures.duree)), dureeProbleme: mediane(r.problemes.map((p) => p.mesures.duree)),
  };
}

function tableau(resultats, juge = {}) {
  const lignes = Object.values(resultats).map((r) => ligne(r, juge[r.modele]));
  const entete = '| Modèle | QCM bien formés | QCM justes (juge) | Raisonnement | Code (tests) | Outils | Rédaction (juge /10) | Vitesse (jetons/s) | Démarrage (s) | Durée QCM (s) | Durée problème (s) |\n|---|---|---|---|---|---|---|---|---|---|---|';
  const corps = lignes.map((l) => (l.erreur ? `| ${l.modele} | erreur : ${l.erreur} |||||||||| `
    : `| ${l.modele} | ${l.qcm} | ${l.justesseQcm} | ${l.raisonnement} | ${l.code} | ${l.outils} | ${l.redaction} | ${arrondi(l.vitesse)} | ${arrondi(l.demarrage)} | ${arrondi(l.dureeQcm, 0)} | ${arrondi(l.dureeProbleme, 0)} |`));
  return [entete, ...corps].join('\n');
}

if (require.main === module) {
  const resultats = JSON.parse(fs.readFileSync(path.join(DOSSIER, 'resultats.json'), 'utf8'));
  const fichierJuge = path.join(DOSSIER, 'juge.json');
  const md = tableau(resultats, fs.existsSync(fichierJuge) ? JSON.parse(fs.readFileSync(fichierJuge, 'utf8')) : {});
  fs.writeFileSync(path.join(DOSSIER, 'tableau.md'), md + '\n');
  console.log(md);
}
module.exports = { ligne, tableau, avisJuge };
