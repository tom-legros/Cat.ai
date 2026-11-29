// Les outils proposés au modèle, ce que le mode prof a le droit d'écrire,
// et les petites fonctions qui travaillent sur leurs arguments. Que des fonctions pures.

// ---------- Outils que le modèle peut utiliser ----------
const OUTILS_MCP = new Set(['lister_connecteur', 'lire_connecteur']);
const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'ouvrir_dossier',
      description: "Ouvre un dossier de l'ordinateur comme projet, avec son chemin complet (ex : C:\\Users\\moi\\Documents\\portfolio, ou /home/moi/projets/portfolio sous Linux). À utiliser quand l'utilisateur parle d'un dossier ou d'un projet. L'utilisateur doit confirmer.",
      parameters: { type: 'object', properties: { chemin: { type: 'string', description: 'Chemin complet du dossier' } }, required: ['chemin'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lister_fichiers',
      description: 'Liste les fichiers du dossier projet ouvert (ou d\'un sous-dossier).',
      parameters: { type: 'object', properties: { dossier: { type: 'string', description: 'Sous-dossier relatif, vide pour la racine' } } },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lire_fichier',
      description: "Lit le contenu d'un fichier du projet. Un long fichier arrive par morceaux : l'en-tête donne la ligne à demander pour lire la suite.",
      parameters: {
        type: 'object',
        properties: {
          chemin: { type: 'string', description: 'Chemin relatif au projet' },
          ligne: { type: 'number', description: 'Facultatif : numéro de la première ligne à lire (1 = début du fichier)' },
        },
        required: ['chemin'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'chercher',
      description: "Cherche un texte dans tous les fichiers du projet (ou d'un sous-dossier) et renvoie chaque ligne trouvée sous la forme fichier:ligne: extrait. À utiliser pour trouver où une fonction, une variable ou un message est défini ou utilisé, au lieu de lire les fichiers un par un. Majuscules et minuscules sont confondues.",
      parameters: {
        type: 'object',
        properties: {
          texte: { type: 'string', description: 'Texte à chercher (ou expression régulière si regex vaut true)' },
          regex: { type: 'boolean', description: 'true si texte est une expression régulière' },
          dossier: { type: 'string', description: 'Sous-dossier relatif où chercher, vide pour tout le projet' },
        },
        required: ['texte'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ecrire_fichier',
      description: "Crée un fichier, ou remplace un fichier entier avec le contenu COMPLET donné. Pour modifier un fichier existant, surtout un long, ne le réécris pas : change seulement les passages avec remplacer_texte. L'utilisateur doit confirmer.",
      parameters: {
        type: 'object',
        properties: {
          chemin: { type: 'string', description: 'Chemin relatif au projet' },
          contenu: { type: 'string', description: 'Contenu complet du fichier' },
        },
        required: ['chemin', 'contenu'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'remplacer_texte',
      description: "Modifie un passage d'un fichier existant du projet : remplace ancien_texte par nouveau_texte. ancien_texte doit être copié EXACTEMENT depuis le fichier (espaces et retours à la ligne compris) et apparaître une seule fois : prends quelques lignes autour si besoin. Pour renommer quelque chose partout dans le fichier : ancien_texte = SEULEMENT l'ancien nom (ex : calculer), nouveau_texte = le nouveau nom, et remplacer_partout à true. C'est la bonne façon de corriger ou modifier un fichier. L'utilisateur doit confirmer.",
      parameters: {
        type: 'object',
        properties: {
          chemin: { type: 'string', description: 'Chemin relatif au projet' },
          ancien_texte: { type: 'string', description: 'Passage actuel, copié exactement depuis le fichier' },
          nouveau_texte: { type: 'string', description: 'Ce qui le remplace (vide pour le supprimer)' },
          remplacer_partout: { type: 'boolean', description: 'true pour remplacer toutes les occurrences (renommage) ; sinon ancien_texte doit être unique' },
        },
        required: ['chemin', 'ancien_texte', 'nouveau_texte'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'verifier_godot',
      description: "Vérifie l’import d’un projet Godot 4 ouvert. L’utilisateur choisit son exécutable Godot et confirme l’opération. Renvoie les erreurs d’import ou de script. À utiliser quand l’utilisateur demande de vérifier un projet Godot.",
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lancer_tests',
      description: "Lance les tests du projet ouvert (node --test, et les tests Python test_*.py) après l'accord de l'utilisateur et renvoie le résultat. À utiliser quand il demande de tester le projet.",
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'proposer_tache',
      description: "Propose à l'utilisateur de faire un VRAI travail de code sur le projet ouvert en tâche de fond : un agent le fera seul dans une copie du projet, pendant que l'utilisateur fait autre chose, et il gardera ou jettera le résultat. À utiliser quand la demande change le code en plusieurs endroits (corriger un bug, ajouter une fonctionnalité, refaire une partie). Jamais pour une question, une explication ou une petite modification d'une ligne. L'utilisateur confirme avant que la tâche ne parte.",
      parameters: {
        type: 'object',
        properties: { tache: { type: 'string', description: "Ce que l'agent doit faire, écrit comme une consigne complète : fichiers, fonctions, comportement attendu." } },
        required: ['tache'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lire_document',
      description: "Lit un document joint par l'utilisateur (PDF, cours, long texte) : un morceau à partir d'une ligne, ou les passages qui contiennent un texte. L'identifiant du document est écrit dans le message où il a été joint.",
      parameters: {
        type: 'object',
        properties: {
          document: { type: 'string', description: 'Identifiant du document (16 lettres et chiffres), donné dans le message' },
          ligne: { type: 'number', description: 'Facultatif : première ligne à lire (1 = début)' },
          texte: { type: 'string', description: 'Facultatif : texte à chercher dans le document, au lieu de lire à partir d\'une ligne' },
        },
        required: ['document'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'chercher_web',
      description: "Cherche sur internet et renvoie les meilleurs résultats (titre, adresse, extrait). À utiliser pour une doc (Linux, une commande, un langage), une erreur, ou une info récente. Ensuite, lis les pages utiles avec lire_page_web. Quelques mots-clés suffisent, sans info personnelle.",
      parameters: { type: 'object', properties: { requete: { type: 'string', description: 'Les mots à chercher, comme dans un moteur de recherche' } }, required: ['requete'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lire_page_web',
      description: "Lit le texte d'une page internet dont tu as l'adresse exacte (un lien donné par l'utilisateur, ou un résultat de chercher_web), pour la résumer ou répondre à partir d'elle. Pour une autre adresse, l'utilisateur doit confirmer.",
      parameters: { type: 'object', properties: { url: { type: 'string', description: "Adresse complète de la page, qui commence par https://" } }, required: ['url'] },
    },
  },
  // L'horloge du PC : sans elle, les modèles inventent l'heure ou la cherchent sur internet (sans résultat)
  { type: 'function', function: { name: 'date_heure', description: "Donne la date et l'heure exactes de l'ordinateur, et son fuseau horaire.", parameters: { type: 'object', properties: {} } } },
  // Connecteur MCP en dernier : quand on l'active, le début de la liste (gardé en mémoire par Ollama) ne change pas
  { type: 'function', function: { name: 'lister_connecteur', description: 'Liste les outils en lecture seule du connecteur local lorsque l’utilisateur demande de l’utiliser.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
  { type: 'function', function: { name: 'lire_connecteur', description: 'Lit des informations via un outil trouvé par lister_connecteur. Demande toujours confirmation.', parameters: { type: 'object', properties: { nom: { type: 'string' }, parametres: { type: 'string', description: 'Objet JSON encodé en texte, ou {}.' } }, required: ['nom', 'parametres'] } } },
  // Connecteurs de Réglages › Outils (principal/connecteurs.js), seulement quand ils sont branchés. Tout en lecture seule.
  { type: 'function', function: { name: 'lister_notes', description: "Liste les fichiers du dossier de notes de l'utilisateur (cours, Obsidian…), ou d'un de ses sous-dossiers.", parameters: { type: 'object', properties: { dossier: { type: 'string', description: 'Sous-dossier relatif, vide pour la racine' } } } } },
  { type: 'function', function: { name: 'lire_note', description: "Lit un fichier du dossier de notes de l'utilisateur.", parameters: { type: 'object', properties: { chemin: { type: 'string', description: 'Chemin relatif au dossier de notes' }, ligne: { type: 'number', description: 'Ligne où commencer, pour un long fichier' } }, required: ['chemin'] } } },
  { type: 'function', function: { name: 'chercher_notes', description: "Cherche un mot ou une phrase dans les notes de l'utilisateur.", parameters: { type: 'object', properties: { texte: { type: 'string', description: 'Le texte à chercher' } }, required: ['texte'] } } },
  { type: 'function', function: { name: 'lire_agenda', description: "Lit l'agenda de l'utilisateur (cours, contrôles, rendez-vous) entre deux dates. Sans dates : les 7 prochains jours. Pour une autre période (le mois, les vacances), donne du et au.", parameters: { type: 'object', properties: { du: { type: 'string', description: 'Date de début, AAAA-MM-JJ' }, au: { type: 'string', description: 'Date de fin, AAAA-MM-JJ' } } } } },
  { type: 'function', function: { name: 'lire_mails', description: "Liste les derniers mails de la boîte de l'utilisateur (expéditeur, sujet, date, numéro), éventuellement ceux qui contiennent un mot.", parameters: { type: 'object', properties: { cherche: { type: 'string', description: 'Un mot à chercher dans les mails (facultatif)' }, combien: { type: 'number', description: 'Combien de mails, 10 par défaut, 30 au plus' } } } } },
  { type: 'function', function: { name: 'lire_mail', description: 'Lit un mail de la boîte de l’utilisateur, par son numéro donné par lire_mails. Appelle-le pour CHAQUE mail dont tu donnes le contenu : ne devine jamais un mail que tu n’as pas lu, même s’il ressemble à un autre.', parameters: { type: 'object', properties: { numero: { type: 'number', description: 'Le numéro du mail' } }, required: ['numero'] } } },
];
const { connecteurDeLOutil } = require('./connecteurs');

// En mode prof, le chat n'a pas le droit d'écrire : il explique, l'utilisateur code.
// mode = { prof, projet, fournisseurId }
const OUTILS_ECRITURE = new Set(['ecrire_fichier', 'remplacer_texte']);
const peutEcrire = ({ prof } = {}) => !prof;
// Un outil impossible à utiliser alourdit le contexte et ralentit les modèles locaux.
const OUTILS_PROJET = new Set(['lister_fichiers', 'lire_fichier', 'chercher', 'ecrire_fichier', 'remplacer_texte', 'verifier_godot', 'lancer_tests', 'proposer_tache']);
// mode.seulement : la liste des seuls outils permis (l'ouvrier du mode chantier n'a ni internet ni autre dossier)
const outilsPour = (mode) => TOOLS.filter(({ function: { name } }) => {
  if (Array.isArray(mode?.seulement) && !mode.seulement.includes(name)) return false;
  if (mode?.projet === false && OUTILS_PROJET.has(name)) return false;
  if (mode?.documents === false && name === 'lire_document') return false;
  // Petite machine (principal/machine-legere.js) : ni web, ni autre dossier, ni connecteur
  if (mode?.legere && !OUTILS_PROJET.has(name) && name !== 'lire_document') return false;
  if (OUTILS_MCP.has(name)) return mode?.connecteur === true;
  const connecteur = connecteurDeLOutil(name);
  if (connecteur) return mode?.connecteurs?.[connecteur] === true;
  if ((name === 'lancer_tests' || name === 'verifier_godot' || name === 'proposer_tache')) return peutEcrire(mode);
  return peutEcrire(mode) || !OUTILS_ECRITURE.has(name);
});

// Les petits modèles annoncent parfois une modification qui n'a pas eu lieu : chaque refus le dit clairement
const RIEN_N_A_CHANGE = " Le fichier n'a pas changé : ne dis pas à l'utilisateur qu'il est modifié.";
// Début du résultat d'une lecture de fichier sensible refusée : main.js et resumerAction le reconnaissent
const REFUS_LECTURE = "L'utilisateur a refusé la lecture de ";

// Les petits modèles tournent parfois en rond (même lecture, même recherche, même écriture proposée) :
// au-delà de REPETITIONS_MAX fois le même appel avec les mêmes arguments pour un message, il n'est plus refait.
// `deja` est une Map propre à chaque message de l'utilisateur.
const REPETITIONS_MAX = 2;
const BOUCLE = "Tu as déjà fait exactement cette action pour ce message, le résultat serait le même : ne la refais pas. Continue autrement, ou réponds à l'utilisateur avec ce que tu as.";
function appelRepete(deja, nom, args) {
  const cle = `${nom} ${JSON.stringify(args ?? {})}`;
  const fois = (deja.get(cle) || 0) + 1;
  deja.set(cle, fois);
  return fois > REPETITIONS_MAX;
}

// Renvoie la raison du refus, ou rien si l'écriture est permise
function ecritureRefusee({ prof } = {}) {
  if (prof) return "Mode prof activé : tu n'as pas le droit d'écrire de fichier. Explique à l'utilisateur ce qu'il doit faire et laisse-le coder." + RIEN_N_A_CHANGE;
}

// Remplace le passage `ancien` de `contenu` par `nouveau`. Renvoie { contenu, fois } ou { erreur } pour le modèle.
// Par défaut, l'ancien texte doit apparaître exactement une fois : s'il apparaît plusieurs fois, on ne devine pas
// lequel modifier. Avec partout (renommage), toutes les occurrences sont remplacées : l'utilisateur les voit toutes dans l'avant / après.
// Pas de String.replace : il interprète $& ou $1 dans le nouveau texte, fréquents dans du code (PHP, regex…).
function remplacerTexte(contenu, ancien, nouveau, partout = false) {
  if (!ancien) return { erreur: 'ancien_texte est vide : copie le passage à modifier depuis le fichier.' };
  // qwen3 « échappe deux fois » : il envoie les deux caractères \ et n au lieu d'un vrai retour à la ligne.
  // On essaie d'abord le passage tel quel (un vrai "\n" dans du code doit rester trouvable), puis déséchappé.
  const essais = [[ancien, nouveau]];
  if (/\\[nrt"\\]/.test(ancien)) essais.push([desechapper(ancien), desechapper(nouveau)]);
  for (let [a, n] of essais) {
    // Fichier Windows (fins de ligne \r\n) mais passage écrit avec de simples \n : on s'aligne sur le fichier
    if (contenu.includes('\r\n') && !a.includes('\r\n')) {
      a = a.replace(/\n/g, '\r\n');
      n = n.replace(/\r?\n/g, '\r\n');
    }
    const morceaux = contenu.split(a);
    const fois = morceaux.length - 1;
    if (!fois) continue;
    if (fois > 1 && !partout) return { erreur: `ancien_texte apparaît ${fois} fois dans le fichier : ajoute quelques lignes autour pour qu'il n'apparaisse qu'une fois, ou mets remplacer_partout à true pour tout remplacer.` + RIEN_N_A_CHANGE };
    return { contenu: morceaux.join(n), fois };
  }
  return { erreur: "ancien_texte est introuvable dans le fichier. Relis-le avec lire_fichier et copie le passage exactement, espaces et retours à la ligne compris (de vrais retours à la ligne, pas \\n)." + RIEN_N_A_CHANGE };
}

const desechapper = (texte) => texte.replace(/\\([nrt"\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\' })[c]);

// Qwen-Coder écrit souvent ses appels d'outils en JSON dans le texte au lieu de vrais appels :
// on cherche chaque objet {"name": ..., "arguments": ...} n'importe où dans la réponse
function parseTextToolCalls(content) {
  const names = new Set(TOOLS.map((t) => t.function.name));
  const calls = [];
  let i = content.indexOf('{');
  while (i !== -1) {
    const end = matchingBrace(content, i);
    if (end === -1) break;
    try {
      const obj = JSON.parse(content.slice(i, end + 1));
      const args = typeof obj.arguments === 'string' ? JSON.parse(obj.arguments) : obj.arguments || obj.parameters || {};
      if (names.has(obj.name)) {
        calls.push({ function: { name: obj.name, arguments: args } });
        i = content.indexOf('{', end + 1);
        continue;
      }
    } catch {}
    i = content.indexOf('{', i + 1);
  }
  return calls;
}

// Trouve l'accolade fermante correspondante en ignorant celles dans les chaînes
function matchingBrace(s, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}

// Une ligne qui résume ce qu'un outil a fait, d'après son résultat : gardée dans l'historique de la discussion
// pour que le modèle sache, aux messages suivants, ce qu'il a déjà lu ou modifié (sans le contenu des fichiers).
// Renvoie '' pour ce qui n'est pas une action à retenir.
function resumerAction(nom, args = {}, resultat = '') {
  const r = String(resultat);
  const chemin = args.chemin || '';
  const rate = r.startsWith('Erreur') || r.startsWith('Fichier trop gros') || r.includes("n'existe pas");
  switch (nom) {
    case 'lire_fichier':
      if (r.startsWith(REFUS_LECTURE)) return `n'a pas pu lire ${chemin} (lecture refusée : fichier sensible)`;
      if (rate) return `n'a pas pu lire ${chemin}`;
      return `a lu ${chemin}${Number(args.ligne) > 1 ? ` à partir de la ligne ${Math.floor(Number(args.ligne))}` : ''}`;
    case 'chercher': {
      if (rate) return `n'a pas pu chercher « ${args.texte} »`;
      const trouves = r.split('\n').filter((l) => /^[^\s(…].*:\d+: /.test(l)).length;
      return `a cherché « ${args.texte} »${args.dossier ? ` dans ${args.dossier}` : ''} (${trouves ? `${trouves}${r.includes("d'autres résultats") ? '+' : ''} résultat${trouves > 1 ? 's' : ''}` : 'aucun résultat'})`;
    }
    case 'lister_fichiers':
      return rate ? '' : `a listé les fichiers${args.dossier ? ` de ${args.dossier}` : ''}`;
    case 'ecrire_fichier':
    case 'remplacer_texte':
      if (r.startsWith('Fichier créé')) return `a créé ${chemin}`;
      if (r.startsWith('Fichier modifié')) return `a modifié ${chemin}`;
      if (r.startsWith("L'utilisateur a refusé")) return `voulait modifier ${chemin}, mais la modification a été refusée : le fichier n'a pas changé`;
      return `n'a pas pu modifier ${chemin} : le fichier n'a pas changé`;
    case 'lire_document':
      if (/^(Identifiant|Ce document)/.test(r)) return "n'a pas pu lire le document joint";
      return args.texte ? `a cherché « ${args.texte} » dans le document joint` : `a lu le document joint${Number(args.ligne) > 1 ? ` à partir de la ligne ${Math.floor(Number(args.ligne))}` : ''}`;
    case 'chercher_web': {
      if (!r.startsWith('Résultats de recherche')) return `n'a rien trouvé en cherchant « ${args.requete} » sur internet`;
      const nombre = (r.match(/^\d+\. /gm) || []).length;
      return `a cherché « ${args.requete} » sur internet (${nombre} résultat${nombre > 1 ? 's' : ''})`;
    }
    case 'lire_page_web':
      if (r.startsWith("L'utilisateur a refusé")) return `n'a pas pu lire la page ${args.url} (lecture refusée)`;
      return r.startsWith('Page : ') ? `a lu la page ${args.url}` : `n'a pas pu lire la page ${args.url}`;
    case 'memoriser':
      return r.startsWith('Mémorisé') ? `a retenu : ${args.fait}` : '';
    case 'ouvrir_dossier':
      return r.startsWith('Dossier ouvert') ? `a ouvert le dossier ${chemin}` : '';
    default:
      return '';
  }
}

// L'extrait d'un résultat d'outil montré quand on déroule une ligne du journal (« Lit main.js » → ses premières
// lignes) : seulement pour l'utilisateur, jamais renvoyé au modèle. Rien pour une lecture refusée.
const OUTILS_DEROULABLES = new Set(['lire_fichier', 'chercher', 'lister_fichiers', 'lire_document', 'chercher_web', 'lire_page_web', 'lancer_tests', 'ecrire_fichier', 'remplacer_texte', 'lire_connecteur', 'verifier_godot',
  'lister_notes', 'lire_note', 'chercher_notes', 'lire_agenda', 'lire_mails', 'lire_mail']);
const MAX_LIGNES_APERCU = 25;
const MAX_APERCU = 1500;
function apercuResultat(nom, args = {}, resultat = '') {
  if (!OUTILS_DEROULABLES.has(nom)) return '';
  const r = String(resultat).replace(/\r\n/g, '\n').trim();
  if (!r || r.startsWith(REFUS_LECTURE) || r.startsWith("L'utilisateur a refusé")) return '';
  const lignes = r.split('\n');
  let texte = lignes.slice(0, MAX_LIGNES_APERCU).join('\n');
  if (texte.length > MAX_APERCU) texte = texte.slice(0, MAX_APERCU - 1) + '…';
  const reste = lignes.length - MAX_LIGNES_APERCU;
  return reste > 0 ? `${texte}\n… (${reste} lignes de plus)` : texte;
}

module.exports = { apercuResultat, TOOLS, OUTILS_ECRITURE, peutEcrire, outilsPour, RIEN_N_A_CHANGE, REFUS_LECTURE, BOUCLE, appelRepete, ecritureRefusee, remplacerTexte, desechapper, parseTextToolCalls, matchingBrace, resumerAction };
