// Les connecteurs de Réglages › Outils : donner au chat l'accès à une app, en lecture seule, d'un clic.
//
// Cat Ai les fournit lui-même (rien n'est téléchargé ni lancé à part) :
// - notes : un dossier choisi (cours, Obsidian…), lu comme un projet mais sans pouvoir y écrire ;
// - agenda : une adresse iCal (Google Agenda « adresse secrète ») ou un fichier .ics (principal/agenda.js) ;
// - mail : une boîte IMAP lue sans rien modifier (principal/mail.js).
// Leurs réglages sont dans settings.json, sous « connecteurs » ; les secrets y sont chiffrés comme les clés d'API.
const CONNECTEURS = {
  // pret(réglage, electron) : complet, et utilisable ici. Hors de l'app (commande catai), les secrets chiffrés ne se
  // lisent pas.
  notes: { outils: ['lister_notes', 'lire_note', 'chercher_notes'], pret: (r) => typeof r.dossier === 'string' && r.dossier.length > 0 },
  agenda: { outils: ['lire_agenda'], pret: (r, electron) => !!(r.fichier || (electron && r.adresseChiffree)) },
  mail: { outils: ['lire_mails', 'lire_mail'], pret: (r, electron) => electron && !!(r.serveur && r.utilisateur && r.motDePasseChiffre) },
};

const PAR_OUTIL = Object.fromEntries(Object.entries(CONNECTEURS).flatMap(([id, c]) => c.outils.map((o) => [o, id])));
const connecteurDeLOutil = (nom) => PAR_OUTIL[nom] || null;

// { notes: true, … } : branchés (actif) et complets. electron: false pour la commande catai (les secrets chiffrés ne s'y lisent pas).
function connecteursActifs(reglages, { electron = true } = {}) {
  const tous = reglages && typeof reglages.connecteurs === 'object' && reglages.connecteurs ? reglages.connecteurs : {};
  return Object.fromEntries(Object.entries(CONNECTEURS).map(([id, c]) => {
    const r = tous[id] && typeof tous[id] === 'object' ? tous[id] : {};
    return [id, r.actif === true && c.pret(r, electron)];
  }));
}

module.exports = { CONNECTEURS, connecteursActifs, connecteurDeLOutil };
