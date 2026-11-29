// Le carnet de révision : chaque question de QCM à laquelle l'utilisateur répond est retenue, et revient selon la
// répétition espacée (boîtes de Leitner). Ratée : boîte 1, à revoir tout de suite. Réussie : la boîte suivante, et
// la question revient de plus en plus tard (2, 4, 8 puis 16 jours). La boîte 5 veut dire « sue ».
//
// /reviser en fait un QCM sans appeler le modèle : c'est instantané, même sur un petit PC.
// Rien ici ne connaît Electron : main.js lit et écrit le carnet (revisions.json dans le dossier de l'app).

const JOUR = 24 * 60 * 60 * 1000;
// Le délai avant de revoir une question, en jours, selon sa boîte (indice = numéro de boîte)
const INTERVALLES = [0, 1, 2, 4, 8, 16];
const BOITE_MAX = 5;
const MAX_QUESTIONS = 500;
const MAX_TEXTE = 500;

const propre = (t, max = MAX_TEXTE) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
// La même question, quel que soit l'ordre des choix : son texte et sa bonne réponse
const cleDe = (question, bonneReponse) => `${propre(question).toLowerCase()}\u0000${propre(bonneReponse).toLowerCase()}`;

// Note une réponse. q : { question, choix, bonne (indice dans choix), explication?, sujet? }. Renvoie le nouveau carnet.
function noterReponse(carnet, q, juste, maintenant = Date.now()) {
  const liste = Array.isArray(carnet) ? carnet : [];
  const choix = Array.isArray(q?.choix) ? q.choix.map((c) => propre(c, 200)).filter(Boolean).slice(0, 8) : [];
  const question = propre(q?.question);
  if (!question || choix.length < 2 || !Number.isInteger(q?.bonne) || q.bonne < 0 || q.bonne >= choix.length) return liste;
  // La bonne réponse rangée en premier : c'est le format des blocs qcm (l'app mélange les choix à l'affichage)
  const ranges = [choix[q.bonne], ...choix.filter((_, i) => i !== q.bonne)];
  const cle = cleDe(question, ranges[0]);
  const ancienne = liste.find((x) => x.cle === cle);
  const boite = juste ? Math.min(BOITE_MAX, (ancienne ? ancienne.boite : 1) + 1) : 1;
  const fiche = {
    cle, question, choix: ranges, explication: propre(q.explication) || ancienne?.explication || '', sujet: propre(q.sujet, 80) || ancienne?.sujet || '',
    boite, prochaine: juste ? maintenant + INTERVALLES[boite] * JOUR : maintenant, derniere: maintenant,
    vues: (ancienne?.vues || 0) + 1, ratees: (ancienne?.ratees || 0) + (juste ? 0 : 1),
  };
  const autres = liste.filter((x) => x.cle !== cle);
  // Le carnet plein : les questions les mieux sues et les plus anciennes partent d'abord
  const tri = (a, b) => b.boite - a.boite || a.derniere - b.derniere;
  while (autres.length >= MAX_QUESTIONS) autres.splice(autres.indexOf([...autres].sort(tri)[0]), 1);
  return [...autres, fiche];
}

// Les questions à revoir maintenant : les plus en retard d'abord, puis les moins sues
function aReviser(carnet, maintenant = Date.now(), max = 10) {
  if (!Array.isArray(carnet)) return [];
  return carnet.filter((x) => x && x.prochaine <= maintenant)
    .sort((a, b) => a.prochaine - b.prochaine || a.boite - b.boite)
    .slice(0, max);
}

// Un bloc ```qcm (bonne réponse en A) que la carte de l'app sait afficher. Vide s'il n'y a rien à revoir.
function qcmDeRevision(fiches) {
  if (!fiches?.length) return '';
  const lettres = 'ABCDEFGH';
  const blocs = fiches.map((f) => [`Q: ${f.question}`, ...f.choix.map((c, i) => `${lettres[i]}) ${c}`), ...(f.explication ? [`> ${f.explication}`] : [])].join('\n'));
  return '```qcm\n' + blocs.join('\n\n') + '\n```';
}

function resumeCarnet(carnet, maintenant = Date.now()) {
  const liste = Array.isArray(carnet) ? carnet : [];
  return { total: liste.length, aRevoir: liste.filter((x) => x.prochaine <= maintenant).length, sues: liste.filter((x) => x.boite >= BOITE_MAX).length };
}

module.exports = { noterReponse, aReviser, qcmDeRevision, resumeCarnet, JOUR, INTERVALLES, BOITE_MAX, MAX_QUESTIONS };
