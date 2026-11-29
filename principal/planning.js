// Révisions + agenda : les contrôles repérés dans l'agenda (connecteur Agenda, principal/agenda.js), un planning de
// révision espacé, et le carnet de révision (principal/revisions.js) qui passe la matière du prochain contrôle en premier.
//
// Le planning suit la même idée que le carnet : revoir un peu, plusieurs fois, plutôt que tout la veille.
// Pour chaque contrôle : J-7, J-3 et J-1. La première séance est toujours la fiche (on pose le cours), J-1 est la veille
// (les questions du carnet), entre les deux un QCM. Si J-7 est déjà passé, on commence aujourd'hui.
// Rien ici ne connaît Electron ni le disque : main.js donne l'agenda et le carnet.
const JOUR = 24 * 60 * 60 * 1000;
const HORIZON = 21; // jours d'agenda regardés
const AVANCE = [7, 3, 1]; // séances, en jours avant le contrôle
const PROCHE = 7; // un contrôle à moins de 7 jours fait passer sa matière en premier dans /reviser

// Les mots qui font d'un événement un contrôle. Entiers seulement : « Contestation » ne contient pas « test ».
const MOTS_CONTROLE = /(^|[^\p{L}])(contr[ôo]le|ds|devoir surveill[ée]|interro(gation)?|partiel(s)?|examen(s)?|exam|bac|brevet|[ée]valuation|[ée]val|test|qcm|oral|colle|concours|bts|dst|composition|cc\d*|contr[ôo]le continu|tp not[ée]|rendu not[ée]|projet not[ée]|soutenance)(?=$|[^\p{L}])/iu;

const debutDuJour = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const ecart = (de, a) => Math.round((debutDuJour(a) - debutDuJour(de)) / JOUR);
const ajouterJours = (d, n) => { const x = debutDuJour(d); x.setDate(x.getDate() + n); return x; };

// « Contrôle d'histoire » → « histoire » ; sans matière, le titre entier
function matiereDe(titre) {
  const t = String(titre || '').trim();
  const reste = t.replace(MOTS_CONTROLE, ' ')
    .replace(/^[\s:–-]*(?:(?:blanc|final|commun)\s+)?(?:(?:de la|de l'|de l’|du|des|de|d'|d’|en|sur)\s*)?/iu, '')
    .replace(/\s+/g, ' ').trim();
  return reste || t;
}

// Emplois du temps ADE (la plupart des universités) : tout est dans le titre, en champs séparés par « ; » :
// « XY101 Anglais; Examen; groupe; salle; profs ». On garde le cours (sans son code) et le champ qui dit le type
// de contrôle ; le groupe, la salle et les noms des profs ne sont jamais affichés. null : un titre simple.
const CODE_COURS = /^[A-Z]{1,6}[-_]?\d{1,4}[A-Z]?\s+/;
function lireTitre(titre) {
  const champs = String(titre || '').split(/\s*;\s*/).map((c) => c.trim()).filter(Boolean);
  if (champs.length < 3) return null; // « Contrôle d'histoire; salle 12 » reste un titre simple
  const nature = champs.find((c) => MOTS_CONTROLE.test(c)) || null;
  const cours = champs.find((c) => c !== nature) || champs[0];
  return { nature, matiere: cours.replace(CODE_COURS, '').trim() || cours };
}

// Les contrôles des HORIZON prochains jours, dans l'ordre : { titre, matiere, date, dans (jours) }
function controlesAVenir(occurrences, maintenant = new Date()) {
  return (occurrences || [])
    .map((o) => {
      const ade = lireTitre(o.titre);
      if (ade) return ade.nature ? { titre: `${ade.nature} – ${ade.matiere}`, matiere: ade.matiere, debut: o.debut } : null;
      return MOTS_CONTROLE.test(o.titre || '') ? { titre: o.titre, matiere: matiereDe(o.titre), debut: o.debut } : null;
    })
    .filter(Boolean)
    .map((o) => ({ titre: o.titre, matiere: o.matiere, date: o.debut, dans: ecart(maintenant, o.debut) }))
    .filter((c) => c.dans >= 0 && c.dans <= HORIZON)
    .sort((a, b) => a.date - b.date);
}

// Les jours de révision, du plus proche au plus loin : [{ date, seances: [{ matiere, titre, controle (Date), type }] }]
// type : 'fiche' (faire la fiche), 'qcm', 'veille' (J-1 : les questions du carnet), 'jour-j' (relire, le jour même)
function planning(controles, aujourdhui = new Date()) {
  const parJour = new Map();
  const ajouter = (date, seance) => {
    const cle = debutDuJour(date).getTime();
    if (!parJour.has(cle)) parJour.set(cle, []);
    parJour.get(cle).push(seance);
  };
  for (const c of controles || []) {
    const base = { matiere: c.matiere, titre: c.titre, controle: c.date };
    if (c.dans === 0) { ajouter(aujourdhui, { ...base, type: 'jour-j' }); continue; }
    let jours = AVANCE.filter((j) => j <= c.dans);
    // J-7 déjà passé et rien aujourd'hui : on commence maintenant, plutôt que d'attendre J-3
    if (c.dans >= 2 && !jours.includes(c.dans) && c.dans < AVANCE[0]) jours = [c.dans, ...jours];
    jours.forEach((j, i) => ajouter(ajouterJours(c.date, -j), { ...base, type: j === 1 ? 'veille' : i === 0 ? 'fiche' : 'qcm' }));
  }
  return [...parJour.entries()].sort((a, b) => a[0] - b[0]).map(([t, seances]) => ({ date: new Date(t), seances }));
}

const seancesDuJour = (p, date = new Date()) => (p || []).find((j) => j.date.getTime() === debutDuJour(date).getTime())?.seances || [];

// Le sujet d'une question du carnet (souvent le titre de la discussion) parle-t-il de cette matière ?
// Comparé sur le début des mots, sans accents : « maths » ≈ « Mathématiques », « hist » ≈ « histoire ».
const sansAccents = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function matiereCorrespond(sujet, matiere) {
  const mots = sansAccents(sujet).split(/[^a-z0-9]+/).filter(Boolean);
  const cles = sansAccents(matiere).split(/[^a-z0-9]+/).filter((m) => m.length >= 3).map((m) => m.slice(0, 4));
  return cles.length > 0 && cles.some((c) => mots.some((m) => m.startsWith(c)));
}

// Les questions pour /reviser : celles de la matière d'un contrôle proche d'abord (même pas encore dues, sauf celles
// déjà sues), puis les autres questions dues, comme d'habitude
function revisionsPourControles(carnet, controles, maintenant = Date.now(), max = 10) {
  const liste = Array.isArray(carnet) ? carnet.filter(Boolean) : [];
  const matieres = (controles || []).filter((c) => c.dans <= PROCHE).map((c) => c.matiere);
  const parDate = (a, b) => a.prochaine - b.prochaine || a.boite - b.boite;
  const urgentes = liste.filter((f) => matieres.some((m) => matiereCorrespond(f.sujet, m)) && (f.boite < 5 || f.prochaine <= maintenant)).sort(parDate);
  const dues = liste.filter((f) => f.prochaine <= maintenant && !urgentes.includes(f)).sort(parDate);
  return [...urgentes, ...dues].slice(0, max);
}

const LIBELLES = { fiche: 'faire la fiche', qcm: 'un petit QCM', veille: 'revoir le carnet', 'jour-j': 'relire la fiche' };
const dateLongue = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const dans = (n) => (n === 0 ? 'aujourd’hui' : n === 1 ? 'demain' : `dans ${n} jours`);
// Une cellule de tableau Markdown : pas de « | » ni de retour à la ligne venus de l'agenda
const cellule = (t) => String(t).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

// Le texte de /planning : les prochains contrôles, simplement (pas de programme de révision imposé)
function presenterPlanning(_p, controles) {
  if (!controles?.length) return 'Aucun contrôle dans ton agenda pour les 3 prochaines semaines. Écris « Contrôle », « DS » ou « Interro » dans le titre de l’événement pour que je le repère.';
  return [
    '## Tes prochains contrôles', '',
    '| Contrôle | Date | |', '|---|---|---|',
    ...controles.map((c) => `| ${cellule(c.titre)} | ${dateLongue(c.date)} | ${dans(c.dans)} |`),
    '', 'Dis-moi ce qui tombe à l’un d’eux, et je te prépare une fiche ou un QCM dessus.',
  ].join('\n');
}

module.exports = { controlesAVenir, matiereDe, planning, seancesDuJour, matiereCorrespond, revisionsPourControles, presenterPlanning, LIBELLES };
