// Connecteur Agenda : lecture d'un calendrier iCalendar (.ics), événements répétés compris
const test = require('node:test');
const assert = require('node:assert/strict');
const { evenementsIcs, occurrences, presenterAgenda, adresseAgenda, lireAgenda } = require('../principal/agenda');

const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:maths@test',
  'DTSTART;TZID=Europe/Paris:20261130T080000',
  'DTEND;TZID=Europe/Paris:20261130T100000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,TH;COUNT=6',
  'EXDATE;TZID=Europe/Paris:20261203T080000',
  'SUMMARY:Maths',
  'LOCATION:Salle B12',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:maths@test',
  'RECURRENCE-ID;TZID=Europe/Paris:20261207T080000',
  'DTSTART;TZID=Europe/Paris:20261207T140000',
  'DTEND;TZID=Europe/Paris:20261207T160000',
  'SUMMARY:Maths (déplacé)',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:controle@test',
  'DTSTART;VALUE=DATE:20261204',
  'DTEND;VALUE=DATE:20261205',
  'SUMMARY:Contrôle\\, histoire',
  'DESCRIPTION:Chapitre 3 : la guerre',
  '  froide',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:loin@test',
  'DTSTART:20270115T090000Z',
  'SUMMARY:Trop loin',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const jour = (s) => new Date(`${s}T00:00:00`);

test('agenda : lignes repliées, échappements, journées entières', () => {
  const evts = evenementsIcs(ICS);
  const controle = evts.find((e) => e.uid === 'controle@test');
  assert.equal(controle.titre, 'Contrôle, histoire');
  assert.equal(controle.description, 'Chapitre 3 : la guerre froide');
  assert.equal(controle.journee, true);
  assert.equal(evts.find((e) => e.uid === 'loin@test').debut.toISOString(), '2027-01-15T09:00:00.000Z');
});

test('agenda : un cours répété chaque semaine, avec un jour annulé et une séance déplacée', () => {
  const liste = occurrences(evenementsIcs(ICS), jour('2026-11-30'), jour('2026-12-31'));
  const resume = liste.map((o) => `${o.debut.getDate()}/${o.debut.getMonth() + 1} ${o.debut.getHours()}h ${o.titre}`);
  assert.deepEqual(resume, [
    '30/11 8h Maths',
    '4/12 0h Contrôle, histoire',
    '7/12 14h Maths (déplacé)',
    '10/12 8h Maths',
    '14/12 8h Maths',
    '17/12 8h Maths',
  ], 'jeudi 3 annulé (EXDATE, il compte quand même dans COUNT), lundi 7 déplacé à 14 h, 6 séances en tout');
});

test('agenda : présentation lisible pour le modèle, période vide dite clairement', () => {
  const liste = occurrences(evenementsIcs(ICS), jour('2026-11-30'), jour('2026-12-01'));
  const texte = presenterAgenda(liste, jour('2026-11-30'), jour('2026-12-01'));
  assert.match(texte, /lundi 30 novembre/);
  assert.match(texte, /08:00–10:00 Maths \(Salle B12\)/);
  assert.match(presenterAgenda([], jour('2026-11-30'), jour('2026-12-01')), /Rien dans l'agenda/);
});

test('agenda : adresse acceptée en https (webcal compris), jamais autre chose', () => {
  assert.equal(adresseAgenda('webcal://calendar.google.com/calendar/ical/x/basic.ics'), 'https://calendar.google.com/calendar/ical/x/basic.ics');
  assert.equal(adresseAgenda(' https://exemple.fr/a.ics '), 'https://exemple.fr/a.ics');
  for (const a of ['http://exemple.fr/a.ics', 'file:///C:/a.ics', 'https://moi:secret@exemple.fr/a.ics', 'pas une adresse']) assert.equal(adresseAgenda(a), null, a);
});

test('agenda : lu depuis l’adresse déchiffrée, taille limitée, erreurs dites simplement', async () => {
  const fetch = async (url) => ({ ok: true, status: 200, headers: new Map([['content-length', '100']]), text: async () => (url.includes('bon') ? ICS : 'pas un agenda') });
  const ok = await lireAgenda({ adresseChiffree: 'x' }, { du: '2026-11-30', au: '2026-11-30', dechiffrer: async () => 'https://bon.fr/a.ics', fetch });
  assert.match(ok, /Maths/);
  assert.match(await lireAgenda({ adresseChiffree: 'x' }, { dechiffrer: async () => 'https://mauvais.fr/a.ics', fetch }), /n'est pas un agenda/);
  assert.match(await lireAgenda({ adresseChiffree: 'x' }, { du: 'demain', dechiffrer: async () => 'https://bon.fr/a.ics', fetch }), /AAAA-MM-JJ/);
});

// Relecture de sécurité : un .ics piégé ne doit jamais bloquer l'app (la boucle tourne dans le processus principal)
test('agenda : une répétition absurde (intervalle énorme, jours inconnus) se termine vite', () => {
  const piege = (regle) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:p', 'DTSTART:20261130T080000', `RRULE:${regle}`, 'SUMMARY:Piège', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  for (const regle of ['FREQ=WEEKLY;INTERVAL=999999999999;BYDAY=MO', 'FREQ=WEEKLY;BYDAY=MO;INTERVAL=1e400', 'FREQ=DAILY;INTERVAL=0', 'FREQ=MONTHLY;INTERVAL=99999999999']) {
    const debut = Date.now();
    occurrences(evenementsIcs(piege(regle)), jour('2026-11-30'), jour('2027-11-30'));
    assert.ok(Date.now() - debut < 1000, regle);
  }
});

test('agenda : une réponse trop grosse est refusée sans tout charger en mémoire', async () => {
  const { texteAgenda } = require('../principal/agenda');
  let lus = 0;
  const flux = new ReadableStream({ pull(c) { lus += 1024 * 1024; c.enqueue(new Uint8Array(1024 * 1024)); } });
  const fetch = async () => ({ ok: true, status: 200, url: 'https://exemple.fr/a.ics', headers: new Map(), body: flux });
  await assert.rejects(texteAgenda({ adresseChiffree: 'x' }, { dechiffrer: async () => 'https://exemple.fr/a.ics', fetch }), /trop gros/);
  assert.ok(lus <= 7 * 1024 * 1024, `${lus} octets lus`);
  // Redirigé vers une adresse non chiffrée : refusé
  const redirige = async () => ({ ok: true, status: 200, url: 'http://exemple.fr/a.ics', headers: new Map(), body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('BEGIN:VCALENDAR')); c.close(); } }) });
  await assert.rejects(texteAgenda({ adresseChiffree: 'x' }, { dechiffrer: async () => 'https://exemple.fr/a.ics', fetch: redirige }), /https/);
});

// Retour de test : l'emploi du temps de fac (ADE) envoyait au modèle des identifiants, le groupe, les profs et une
// description répétée. 13,5 s de lecture pour rien : on garde le cours, son type et la salle.
test('agenda : un cours ADE devient « cours (type), salle », sans identifiants ni description', () => {
  const titre = 'XY305 Prog système; [TD]; DEP R09; GRP-TD2; 12_A04; DUPONT Marie';
  const occ = [{ debut: jour('2026-11-30'), fin: new Date(jour('2026-11-30').getTime() + 2 * 3600e3), titre, lieu: '12_A04', description: 'Staff: DUPONT Marie Group: GRP-TD2 Event id: 123, Register id: 456' }];
  const texte = presenterAgenda(occ, jour('2026-11-30'), jour('2026-12-01'));
  assert.match(texte, /00:00–02:00 Prog système \(TD\), salle 12_A04/);
  assert.doesNotMatch(texte, /Event id|Register id|Staff|GRP-TD2|DEP R09|XY305/);
  // Un titre simple reste tel quel, avec son lieu et sa description
  const simple = presenterAgenda([{ debut: jour('2026-11-30'), titre: 'Dentiste', lieu: 'Centre', description: 'Apporter la carte' }], jour('2026-11-30'), jour('2026-12-01'));
  assert.match(simple, /Dentiste \(Centre\) : Apporter la carte/);
});
