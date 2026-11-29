// Révisions + agenda : les contrôles repérés dans l'agenda, un planning espacé (J-7, J-3, J-1), le carnet par matière
const test = require('node:test');
const assert = require('node:assert/strict');
const { controlesAVenir, matiereDe, planning, seancesDuJour, matiereCorrespond, revisionsPourControles, presenterPlanning } = require('../principal/planning');

const jour = (s, h = 8) => new Date(`${s}T${String(h).padStart(2, '0')}:00:00`);
const occ = (titre, date) => ({ titre, debut: date, journee: false });

test('planning : seuls les contrôles sont repérés, avec leur matière', () => {
  assert.equal(matiereDe("Contrôle d'histoire"), 'histoire');
  assert.equal(matiereDe('DS Maths'), 'Maths');
  assert.equal(matiereDe('Interro de physique-chimie'), 'physique-chimie');
  assert.equal(matiereDe('Partiel'), 'Partiel', 'sans matière : le titre entier');
  const liste = controlesAVenir([
    occ('Maths', jour('2026-12-01')), // un cours, pas un contrôle
    occ("Contrôle d'histoire", jour('2026-12-03')),
    occ('Rendez-vous dentiste', jour('2026-12-02')),
    occ('DS Maths', jour('2026-12-10')),
    occ('Examen blanc de SVT', jour('2027-01-20')), // trop loin
    occ('Contestation', jour('2026-12-02')), // « test » au milieu d'un mot : pas un contrôle
  ], jour('2026-11-30', 7));
  assert.deepEqual(liste.map((c) => [c.matiere, c.dans]), [['histoire', 3], ['Maths', 10]]);
});

test('planning : séances à J-7, J-3 et J-1, jamais dans le passé, une dernière le jour même', () => {
  const controles = controlesAVenir([occ("Contrôle d'histoire", jour('2026-12-03')), occ('DS Maths', jour('2026-12-10'))], jour('2026-11-30', 7));
  const p = planning(controles, jour('2026-11-30', 7));
  const resume = p.map((j) => `${j.date.getDate()}/${j.date.getMonth() + 1} ${j.seances.map((s) => `${s.matiere}:${s.type}`).join(',')}`);
  assert.deepEqual(resume, [
    '30/11 histoire:fiche', // J-3 tombe aujourd'hui… mais rien n'était prévu avant (J-7 passé) : on commence par la fiche
    '2/12 histoire:veille',
    '3/12 Maths:fiche', // J-7 de Maths
    '7/12 Maths:qcm', // J-3
    '9/12 Maths:veille', // J-1
  ]);
  assert.deepEqual(seancesDuJour(p, jour('2026-11-30', 15)).map((s) => s.matiere), ['histoire']);
  assert.deepEqual(seancesDuJour(p, jour('2026-12-01', 15)), []);
  // Contrôle aujourd'hui : une dernière révision
  const ajd = planning(controlesAVenir([occ('Interro de maths', jour('2026-11-30', 14))], jour('2026-11-30', 7)), jour('2026-11-30', 7));
  assert.deepEqual(ajd.map((j) => j.seances[0].type), ['jour-j']);
});

test('planning : les questions du carnet de la matière du prochain contrôle passent d’abord, même pas encore dues', () => {
  assert.ok(matiereCorrespond('Révisions histoire guerre froide', 'histoire'));
  assert.ok(matiereCorrespond('Cours de Mathématiques', 'maths'), 'maths ≈ mathématiques');
  assert.ok(!matiereCorrespond('Révisions SVT', 'histoire'));
  const maintenant = jour('2026-11-30').getTime();
  const carnet = [
    { question: 'q1', sujet: 'SVT cellule', prochaine: maintenant - 1, boite: 1 },
    { question: 'q2', sujet: 'Révisions histoire guerre froide', prochaine: maintenant + 3 * 864e5, boite: 3 },
    { question: 'q3', sujet: 'Révisions histoire guerre froide', prochaine: maintenant - 1, boite: 2 },
    { question: 'q4', sujet: 'histoire', prochaine: maintenant + 3 * 864e5, boite: 5 }, // sue : elle peut attendre
  ];
  const controles = [{ matiere: 'histoire', dans: 3 }];
  assert.deepEqual(revisionsPourControles(carnet, controles, maintenant, 10).map((f) => f.question), ['q3', 'q2', 'q1']);
  // Sans contrôle proche : seulement les questions dues
  assert.deepEqual(revisionsPourControles(carnet, [], maintenant, 10).map((f) => f.question), ['q1', 'q3']);
});

test('planning : le texte de /planning, lisible et sans contrôle dit clairement', () => {
  const controles = controlesAVenir([occ("Contrôle d'histoire", jour('2026-12-03'))], jour('2026-11-30', 7));
  const texte = presenterPlanning(planning(controles, jour('2026-11-30', 7)), controles);
  assert.match(texte, /Contrôle d'histoire/);
  assert.match(texte, /jeudi 3 décembre/);
  assert.match(texte, /dans 3 jours/);
  assert.match(presenterPlanning([], []), /Aucun contrôle/);
});

// Emplois du temps de fac (ADE…) : contrôle continu « CC1 », « TP noté », soutenance
test('planning : les contrôles de fac (CC, TP noté, soutenance) sont repérés, pas les cours', () => {
  const liste = controlesAVenir([
    occ('CC1 Algorithmique', jour('2026-12-01')),
    occ('TP noté - Bases de données', jour('2026-12-02')),
    occ('Soutenance projet web', jour('2026-12-03')),
    occ('CM Algorithmique', jour('2026-12-01')),
    occ('TD Bases de données', jour('2026-12-02')),
    occ('Accès salle', jour('2026-12-02')), // « cc » au milieu d'un mot : pas un contrôle
  ], jour('2026-11-30', 7));
  assert.deepEqual(liste.map((c) => c.matiere), ['Algorithmique', 'Bases de données', 'projet web']);
});

// Emploi du temps ADE (universités) : tout le titre en champs séparés par « ; » (code et cours, type, groupe, salle, profs)
test('planning : titres ADE découpés, seul le cours et le type restent, jamais la salle ni les profs', () => {
  const liste = controlesAVenir([
    occ('XY101 Anglais; Examen; GRP A1; FIL-CM; S_102; DUPONT Marie; MARTIN Paul', jour('2026-12-02')),
    occ('XY202 Programmation SQL; ; GRP A1; FIL-TD2; Test Moodle; S_103; DURAND Léa', jour('2026-12-03')),
    occ('XY303 Réseaux; ; GRP A1; FIL-TP1; S_104; PETIT Jean', jour('2026-12-03')), // un cours
  ], jour('2026-11-30', 7));
  assert.deepEqual(liste.map((c) => [c.titre, c.matiere]), [['Examen – Anglais', 'Anglais'], ['Test Moodle – Programmation SQL', 'Programmation SQL']]);
  assert.ok(liste.every((c) => !/DUPONT|DURAND|S_1|GRP/.test(c.titre + c.matiere)), 'ni profs, ni salle, ni groupe');
});

test('planning : un titre simple avec un « ; » n’est pas pris pour un titre ADE', () => {
  assert.deepEqual(controlesAVenir([occ("Contrôle d'histoire; salle 12", jour('2026-12-02'))], jour('2026-11-30', 7)).map((c) => c.matiere), ['histoire; salle 12']);
});

// Retour de test : la fiche était générique (« Anglais »). La séance demande d'abord ce qui tombe, et c'est la réponse
// de l'utilisateur qui déclenche la fiche, sur exactement ces notions.
test('séance : Cat Ai demande d’abord ce qui tombe, la fiche suit la réponse', () => {
  const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm');
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ctx = vm.createContext({ setTimeout() {}, window: { addEventListener() {} }, $: () => ({}) });
  vm.runInContext(lire('interface/revisions-agenda.js'), ctx);
  const consigne = vm.runInContext(`consigneSeance({ type: 'fiche', matiere: 'Anglais', titre: 'Examen – Anglais', controle: '2026-12-02T08:00:00' })`, ctx);
  assert.match(consigne, /Anglais/);
  assert.match(consigne, /exactement ces notions-là, pas sur la matière en général/);
  const renderer = lire('renderer.js');
  assert.match(renderer, /const premiereReponseSeance = conv\.seance\?\.type === "fiche" && !conv\.messages\.some\(\(m\) => m\.role === "user"\);/);
  assert.match(renderer, /if \(conv\.seance && conv\.messages\.filter\(\(m\) => m\.role === "user"\)\.length === 1\) liste\.push\(\{ role: "system", content: consigneSeance\(conv\.seance\) \}\);/);
  // La séance commence par une question de Cat Ai, sans appeler le modèle
  assert.match(lire('interface/revisions-agenda.js'), /Qu'est-ce qui tombe dessus \?/);
});

test('planning : un tableau des contrôles seulement, sans « | » venu de l’agenda', () => {
  const controles = controlesAVenir([occ('Contrôle | piège', jour('2026-12-03'))], jour('2026-11-30', 7));
  const texte = presenterPlanning(planning(controles, jour('2026-11-30', 7)), controles);
  assert.match(texte, /\| Contrôle \| Date \| \|/);
  assert.doesNotMatch(texte, /\| Jour \|/, 'pas de programme de révision imposé (retour de test)');
  assert.match(texte, /Contrôle \/ piège/);
  assert.match(texte, /Dis-moi ce qui tombe/);
});

// Retour de test : les discussions s'accumulent ; Maj + clic sur la croix supprime sans « Tu es sûr ? »
test('historique : Maj + clic sur la croix supprime tout de suite, les croix rouges apparaissent avec Maj', () => {
  const lire = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const renderer = lire('renderer.js');
  assert.match(renderer, /if \(e\.shiftKey\) \{ supprimerDiscussion\(c, place\); return; \}\n\s+demanderSuppressionDiscussion\(c, li, place\);/);
  assert.match(renderer, /window\.addEventListener\("blur", \(\) => majSuppression\(false\)\);/, 'Maj relâchée hors de la fenêtre : les croix disparaissent');
  assert.match(lire('style.css'), /body\.maj-suppression \.discussions \.suppr:not\(\[aria-disabled="true"\]\) \{ visibility: visible; color: var\(--erreur\)/);
});
