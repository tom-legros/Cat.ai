// Connecteur Boîte mail : client IMAP en lecture seule (EXAMINE, BODY.PEEK), décodage MIME
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { decoderEntete, texteDuMail, listerMails, lireUnMail, serveurMail, PRESETS_MAIL } = require('../principal/mail');

test('mail : sujets encodés (base64, quoted-printable) et charsets', () => {
  assert.equal(decoderEntete('=?UTF-8?B?Q29udHLDtGxlIGRlIG1hdGhz?='), 'Contrôle de maths');
  assert.equal(decoderEntete('=?iso-8859-1?Q?R=E9union_parents?= demain'), 'Réunion parents demain');
  assert.equal(decoderEntete('Texte simple'), 'Texte simple');
});

test('mail : le texte d’un mail multipart, quoted-printable, avec une partie HTML ignorée', () => {
  const brut = [
    'From: Prof <prof@lycee.fr>', 'Subject: =?UTF-8?B?RGV2b2lycw==?=', 'Content-Type: multipart/alternative; boundary="b1"', '',
    '--b1', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: quoted-printable', '',
    'Pour lundi : exercices 3 et 4 page 52.=0AN=C2=B0 de salle : B12', '',
    '--b1', 'Content-Type: text/html; charset=utf-8', '', '<p>Pour lundi</p>', '--b1--', '',
  ].join('\r\n');
  const t = texteDuMail(Buffer.from(brut));
  assert.match(t, /Pour lundi : exercices 3 et 4 page 52\.\nN° de salle : B12/);
  assert.doesNotMatch(t, /<p>/);
  // Seulement du HTML : converti en texte
  const html = ['Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', Buffer.from('<h1>Bonjour</h1><script>x()</script><p>Le cours est annulé.</p>').toString('base64')].join('\r\n');
  const t2 = texteDuMail(Buffer.from(html));
  assert.match(t2, /Bonjour/);
  assert.match(t2, /Le cours est annulé\./);
  assert.doesNotMatch(t2, /x\(\)/);
});

test('mail : serveurs connus, et seulement des noms d’hôte propres', () => {
  assert.equal(PRESETS_MAIL.gmail.serveur, 'imap.gmail.com');
  assert.equal(serveurMail('imap.exemple.fr'), 'imap.exemple.fr');
  for (const s of ['imap.exemple.fr:25', 'http://imap.fr', 'a b', '', '127.0.0.1\r\nA1 LOGOUT']) assert.equal(serveurMail(s), null, s);
});

// Un faux serveur IMAP : il vérifie qu'on ne fait que lire (EXAMINE, BODY.PEEK, jamais STORE ni SELECT)
function fauxServeur() {
  const commandes = [];
  const mails = {
    41: 'From: =?UTF-8?B?TWFtYW4=?= <maman@exemple.fr>\r\nSubject: Ce soir\r\nDate: Fri, 27 Nov 2026 18:02:00 +0100\r\n\r\n',
    42: 'From: Prof <prof@lycee.fr>\r\nSubject: =?UTF-8?B?Q29udHLDtGxl?=\r\nDate: Sat, 28 Nov 2026 09:15:00 +0100\r\n\r\n',
  };
  const corps42 = 'From: Prof <prof@lycee.fr>\r\nSubject: Controle\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nLe contrôle est lundi.\r\n';
  const serveur = net.createServer((s) => {
    s.write('* OK IMAP pret\r\n');
    let tampon = '';
    s.on('data', (d) => {
      tampon += d;
      let i;
      while ((i = tampon.indexOf('\r\n')) >= 0) {
        const ligne = tampon.slice(0, i); tampon = tampon.slice(i + 2);
        const [tag, cmd, ...reste] = ligne.split(' ');
        commandes.push(`${cmd} ${reste.join(' ')}`.trim());
        const C = cmd.toUpperCase();
        if (C === 'LOGIN') s.write(reste[1] === '"bon"' ? `${tag} OK connecte\r\n` : `${tag} NO [AUTHENTICATIONFAILED] mauvais mot de passe\r\n`);
        else if (C === 'EXAMINE') s.write(`* 42 EXISTS\r\n${tag} OK [READ-ONLY] ok\r\n`);
        else if (C === 'UID' && /^SEARCH/i.test(reste[0])) s.write(`* SEARCH ${/TEXT/i.test(ligne) ? '42' : '41 42'}\r\n${tag} OK fini\r\n`);
        else if (C === 'UID' && /^FETCH/i.test(reste[0]) && /HEADER\.FIELDS/i.test(ligne)) {
          for (const uid of reste[1].split(',')) s.write(`* ${uid} FETCH (UID ${uid} BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {${Buffer.byteLength(mails[uid])}}\r\n${mails[uid]})\r\n`);
          s.write(`${tag} OK fini\r\n`);
        } else if (C === 'UID' && /^FETCH/i.test(reste[0])) s.write(`* 42 FETCH (UID 42 BODY[]<0> {${Buffer.byteLength(corps42)}}\r\n${corps42})\r\n${tag} OK fini\r\n`);
        else if (C === 'LOGOUT') { s.write(`* BYE\r\n${tag} OK au revoir\r\n`); s.end(); }
        else s.write(`${tag} BAD inconnu\r\n`);
      }
    });
  });
  return new Promise((r) => serveur.listen(0, '127.0.0.1', () => r({ serveur, commandes, port: serveur.address().port })));
}

test('mail : lister et lire sans rien modifier dans la boîte, mot de passe faux dit clairement', async () => {
  const { serveur, commandes, port } = await fauxServeur();
  try {
    const connecter = () => net.connect(port, '127.0.0.1');
    const reglage = { serveur: 'imap.exemple.fr', utilisateur: 'moi@exemple.fr' };
    const liste = await listerMails(reglage, { motDePasse: 'bon', connecter, combien: 10 });
    assert.match(liste, /\[42\] .*Prof .*Contrôle/);
    assert.match(liste, /\[41\] .*Maman .*Ce soir/);
    assert.ok(liste.indexOf('[42]') < liste.indexOf('[41]'), 'le plus récent d’abord');
    assert.match(await listerMails(reglage, { motDePasse: 'bon', connecter, cherche: 'controle' }), /\[42\]/);
    assert.match(await lireUnMail(reglage, 42, { motDePasse: 'bon', connecter }), /Le contrôle est lundi\./);
    assert.match(await listerMails(reglage, { motDePasse: 'faux', connecter }), /mot de passe/i);
    assert.ok(commandes.every((c) => !/^(SELECT|STORE|COPY|MOVE|EXPUNGE|APPEND|DELETE)/i.test(c)), commandes.join(' | '));
    assert.ok(commandes.filter((c) => /^UID FETCH/i.test(c)).every((c) => /PEEK/i.test(c)), 'BODY.PEEK : rien n’est marqué comme lu');
  } finally { serveur.close(); }
});

// Relecture de sécurité : un serveur qui envoie une réponse sans fin ne remplit pas la mémoire
test('mail : un littéral énorme coupe la connexion', async () => {
  const serveur = net.createServer((s) => {
    s.write('* OK pret\r\n');
    s.on('error', () => {}); // le client coupe : c'est ce qu'on veut
    s.on('data', () => { s.write('* 1 FETCH (BODY[] {999999999}\r\n'); s.write(Buffer.alloc(64 * 1024)); });
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  try {
    const r = await listerMails({ serveur: 'imap.exemple.fr', utilisateur: 'a@b.c' }, { motDePasse: 'x', connecter: () => net.connect(serveur.address().port, '127.0.0.1') });
    assert.match(r, /trop grosse/);
  } finally { serveur.close(); }
});
