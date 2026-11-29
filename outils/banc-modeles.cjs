// Banc d'essai des modèles Ollama pour Cat Ai : réviser, réfléchir, coder, outils, rédiger, vitesse.
// Chaque modèle passe les mêmes épreuves, notées par programme quand c'est possible (QCM bien formés, réponses
// numériques exactes, tests de code, appels d'outils). Les textes rédigés et les QCM sont gardés pour être notés
// ensuite par un juge (outils/banc-modeles-juge.cjs).
//
//   node outils/banc-modeles.cjs [dossier de sortie] [modèle…]
//
// Les résultats s'ajoutent au fur et à mesure dans <sortie>/resultats.json : on peut arrêter et relancer.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { lireQcm } = require('../interface/qcm');

const OLLAMA = 'http://127.0.0.1:11434';
const SORTIE = path.resolve(process.argv[2] || path.join(__dirname, '..', 'notes', 'benchmarks'));
// --code : refaire seulement l'épreuve de code des modèles déjà passés (après une correction des tests)
const SEULEMENT_CODE = process.argv.includes('--code');
const ARGUMENTS = process.argv.slice(3).filter((a) => a !== '--code');
const MODELES = ARGUMENTS.length ? ARGUMENTS : [
  'qwen3.5:9b', 'qwen3.5:4b', 'gemma4:e4b-it-qat', 'llama3.1:8b', 'qwen3:8b', 'deepseek-r1:8b', 'qwen2.5-coder:7b',
];
// Les modèles qui savent réfléchir avant de répondre (paramètre think d'Ollama)
const REFLECHIT = /^(qwen3|qwen3\.5|deepseek-r1|gemma4)/;
const CONTEXTE = 8192;

const CONSIGNE = `Tu es Cat Ai, un assistant de bureau qui aide un étudiant. Tu réponds en français, clairement, simplement, en le tutoyant.
Pour interroger l'utilisateur (« fais-moi un QCM », réviser), écris un bloc \`\`\`qcm de questions : « Q: » et la question, puis les choix « A) », « B) »… : la bonne réponse TOUJOURS en A, les mauvaises après (l'app mélange les choix). Vérifie que A est vraiment juste. Puis « > » et une explication d'une phrase. Exemple :
\`\`\`qcm
Q: Quelle est la capitale de l'Italie ?
A) Rome
B) Milan
C) Naples
> Rome est la capitale depuis 1871.
\`\`\``;

// ---------- Les épreuves ----------
const QCM = [
  'Fais-moi un QCM de 5 questions sur la photosynthèse.',
  'Fais-moi un QCM de 5 questions sur la loi de Bernoulli en probabilités.',
  'Fais-moi un QCM de 5 questions sur les méthodes HTTP (GET, POST, PUT, DELETE) pour un CRUD web.',
];
const PROBLEMES = [
  ['Un train part à 14 h 10 et arrive à 16 h 45. Combien de minutes dure le trajet ?', 155],
  ["J'ai 3 boîtes de 12 œufs. J'en casse 7 et j'en utilise 9 pour un gâteau. Combien d'œufs me reste-t-il ?", 20],
  ['Un article coûte 80 €. Il est soldé de 25 %, puis le prix soldé augmente de 10 %. Quel est le prix final en euros ?', 66],
  ['Combien de nombres entiers entre 1 et 100 (inclus) sont divisibles par 3 ou par 5 ?', 47],
  ['Si 5 machines font 5 pièces en 5 minutes, combien de minutes faut-il à 100 machines pour faire 100 pièces ?', 5],
  ['Une variable X suit une loi de Bernoulli de paramètre p = 0,3. Quelle est sa variance ?', 0.21],
  ["Le périmètre d'un rectangle est 30 cm et sa longueur est le double de sa largeur. Quelle est son aire en cm² ?", 50],
  ["De combien de façons peut-on choisir 2 délégués parmi 6 élèves, si l'ordre ne compte pas ?", 15],
];
const CODE = [
  ['estPalindrome(texte)', 'renvoie true si le texte se lit pareil dans les deux sens, en ignorant les majuscules et tout ce qui n’est pas une lettre ou un chiffre',
    `assert.equal(estPalindrome('Été'), true); assert.equal(estPalindrome('Kayak'), true); assert.equal(estPalindrome('Engage le jeu que je le gagne'), true); assert.equal(estPalindrome('abc'), false); assert.equal(estPalindrome(''), true);`],
  ['fizzbuzz(n)', 'renvoie un tableau des nombres de 1 à n où les multiples de 3 sont remplacés par "Fizz", ceux de 5 par "Buzz" et ceux de 15 par "FizzBuzz" (les autres restent des nombres)',
    `assert.deepEqual(fizzbuzz(5), [1, 2, 'Fizz', 4, 'Buzz']); assert.equal(fizzbuzz(15)[14], 'FizzBuzz'); assert.deepEqual(fizzbuzz(0), []);`],
  ['moyenne(nombres)', 'renvoie la moyenne d’un tableau de nombres, ou 0 si le tableau est vide',
    `assert.equal(moyenne([2, 4, 6]), 4); assert.equal(moyenne([]), 0); assert.equal(moyenne([5]), 5); assert.equal(moyenne([1, 2]), 1.5);`],
  ['compterMots(texte)', 'renvoie un objet qui associe chaque mot (en minuscules, séparé par des espaces ou de la ponctuation) à son nombre d’apparitions',
    `assert.deepEqual(compterMots('Le chat et le chien.'), { le: 2, chat: 1, et: 1, chien: 1 }); assert.deepEqual(compterMots(''), {});`],
  ['versRomain(n)', 'convertit un entier de 1 à 3999 en chiffres romains',
    `assert.equal(versRomain(4), 'IV'); assert.equal(versRomain(9), 'IX'); assert.equal(versRomain(14), 'XIV'); assert.equal(versRomain(1994), 'MCMXCIV'); assert.equal(versRomain(3999), 'MMMCMXCIX');`],
];
const REDACTION = [
  'Écris un mail court et poli à mon professeur pour lui demander un délai de deux jours pour rendre mon projet, parce que j’ai été malade.',
  'Fais-moi une fiche de révision claire sur le cycle de l’eau : les notions clés, les définitions et deux pièges à éviter.',
];
const OUTILS = [
  { type: 'function', function: { name: 'lire_fichier', description: 'Lit un fichier du projet ouvert et renvoie son contenu.', parameters: { type: 'object', properties: { chemin: { type: 'string', description: 'Chemin du fichier' } }, required: ['chemin'] } } },
  { type: 'function', function: { name: 'chercher_web', description: 'Cherche sur internet et renvoie les résultats.', parameters: { type: 'object', properties: { requete: { type: 'string', description: 'Ce qu’il faut chercher' } }, required: ['requete'] } } },
];
const APPELS = [
  ['Lis le fichier config.json et dis-moi quel port est utilisé.', 'lire_fichier', (a) => /config\.json/.test(a.chemin || '')],
  ['Cherche sur internet la dernière version de Node.js.', 'chercher_web', (a) => /node/i.test(a.requete || '')],
];

// ---------- Ollama ----------
async function demander(modele, messages, { think = false, outils, max = 2048 } = {}) {
  const debut = Date.now();
  // En flux : sans lui, Ollama n'envoie rien avant la fin, et Node coupe la requête au bout de 5 minutes
  // (« fetch failed ») quand le modèle réfléchit longtemps
  const corps = { model: modele, messages, stream: true, options: { num_ctx: CONTEXTE, temperature: 0.2, num_predict: max }, keep_alive: '10m' };
  if (outils) corps.tools = outils;
  if (REFLECHIT.test(modele)) corps.think = think;
  const r = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', body: JSON.stringify(corps), signal: AbortSignal.timeout(15 * 60 * 1000) });
  if (!r.ok) throw new Error(`Ollama a répondu ${r.status} : ${(await r.text()).slice(0, 200)}`);
  const d = { message: { content: '', tool_calls: [] } };
  let reste = '';
  const decodeur = new TextDecoder();
  for await (const morceau of r.body) {
    reste += decodeur.decode(morceau, { stream: true });
    const lignes = reste.split('\n');
    reste = lignes.pop();
    for (const ligne of lignes.filter((l) => l.trim())) {
      const p = JSON.parse(ligne);
      if (p.error) throw new Error(p.error);
      d.message.content += p.message?.content || '';
      if (p.message?.tool_calls) d.message.tool_calls.push(...p.message.tool_calls);
      if (p.done) Object.assign(d, p, { message: d.message });
    }
  }
  const sec = (ns) => (ns || 0) / 1e9;
  return {
    texte: String(d.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim(),
    appels: d.message?.tool_calls || [],
    mesures: {
      motsParSeconde: d.eval_duration ? Math.round((d.eval_count / sec(d.eval_duration)) * 10) / 10 : 0,
      avantPremierMot: Math.round((sec(d.load_duration) + sec(d.prompt_eval_duration)) * 10) / 10,
      duree: Math.round((Date.now() - debut) / 100) / 10,
      jetons: d.eval_count || 0,
    },
  };
}
const message = (contenu) => [{ role: 'system', content: CONSIGNE }, { role: 'user', content: contenu }];

// ---------- Notation ----------
function noterQcm(texte) {
  const bloc = texte.match(/```qcm\s*\n([\s\S]*?)```/);
  if (!bloc) return { valides: 0, questions: 0 };
  const qcm = lireQcm(bloc[1]);
  const questions = qcm?.questions || [];
  const valides = questions.filter((q) => q.question && q.choix.length >= 3 && q.bonne === 0 && q.explication).length;
  return { valides, questions: questions.length };
}
function nombreFinal(texte) {
  const m = [...String(texte).matchAll(/r[ée]ponse\s*:?\s*\**\s*(-?\d+(?:[.,]\d+)?)/gi)].pop() || [...String(texte).matchAll(/(-?\d+(?:[.,]\d+)?)/g)].pop();
  return m ? Number(m[1].replace(',', '.')) : NaN;
}
function noterCode(signature, tests, texte) {
  const nom = signature.split('(')[0];
  const bloc = (texte.match(/```(?:js|javascript)?\s*\n([\s\S]*?)```/) || [])[1] || texte;
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'banc-code-'));
  const fichier = path.join(dossier, 'essai.cjs');
  fs.writeFileSync(fichier, `${bloc}\n;const assert = require('node:assert/strict');\n${tests}\nconsole.log('OK');\n`);
  try {
    const sortie = execFileSync(process.execPath, [fichier], { timeout: 10000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: sortie.includes('OK'), erreur: '' };
  } catch (err) {
    return { ok: false, erreur: String(err.stderr || err.message).split('\n').find((l) => /Error|assert/i.test(l))?.slice(0, 160) || `échec (${nom})` };
  } finally { fs.rmSync(dossier, { recursive: true, force: true }); }
}

// ---------- Déroulé ----------
async function epreuveCode(modele, r, vitesse = () => {}) {
  r.code = [];
  for (const [signature, consigne, tests] of CODE) {
    const { texte, mesures } = await demander(modele, message(`Écris en JavaScript une fonction ${signature} qui ${consigne}. Réponds avec un seul bloc \`\`\`js contenant uniquement la fonction, sans exemple ni export.`));
    vitesse(mesures);
    r.code.push({ signature, ...noterCode(signature, tests, texte), texte, mesures });
    console.log(`  code ${signature} : ${r.code.at(-1).ok ? 'tests réussis' : r.code.at(-1).erreur}`);
  }
}

async function banc(modele) {
  const r = { modele, date: new Date().toISOString(), qcm: [], problemes: [], code: [], outils: [], redaction: [], vitesse: [] };
  const vitesse = (m) => r.vitesse.push(m);
  console.log(`\n== ${modele}`);
  for (const q of QCM) {
    const { texte, mesures } = await demander(modele, message(q));
    vitesse(mesures);
    r.qcm.push({ consigne: q, ...noterQcm(texte), texte, mesures });
    console.log(`  qcm ${r.qcm.at(-1).valides}/${r.qcm.at(-1).questions} (${mesures.duree} s)`);
  }
  for (const [p, attendu] of PROBLEMES) {
    // Avec la réflexion quand le modèle sait réfléchir : c'est l'usage « réfléchir »
    const { texte, mesures } = await demander(modele, message(`${p}\nRéfléchis, puis termine par une ligne « Réponse : » suivie du nombre seul.`), { think: true, max: 6000 });
    const donne = nombreFinal(texte);
    r.problemes.push({ probleme: p, attendu, donne, juste: Math.abs(donne - attendu) < 1e-6, mesures });
    console.log(`  problème ${r.problemes.length} : ${r.problemes.at(-1).juste ? 'juste' : `faux (${donne})`} (${mesures.duree} s)`);
  }
  await epreuveCode(modele, r, vitesse);
  for (const [consigne, outil, bonArgument] of APPELS) {
    const { appels, texte, mesures } = await demander(modele, message(consigne), { outils: OUTILS });
    const appel = appels.find((a) => a.function?.name === outil);
    let args = appel?.function?.arguments || {};
    if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = {}; } }
    r.outils.push({ consigne, ok: !!appel && bonArgument(args), appels: appels.map((a) => a.function?.name), texte: texte.slice(0, 200), mesures });
    console.log(`  outil ${outil} : ${r.outils.at(-1).ok ? 'appelé' : 'non'}`);
  }
  for (const consigne of REDACTION) {
    const { texte, mesures } = await demander(modele, message(consigne));
    vitesse(mesures);
    r.redaction.push({ consigne, texte, mesures });
    console.log(`  rédaction (${mesures.duree} s)`);
  }
  // Décharger le modèle : le suivant a toute la carte
  await fetch(`${OLLAMA}/api/generate`, { method: 'POST', body: JSON.stringify({ model: modele, keep_alive: 0 }) }).catch(() => {});
  return r;
}

async function principal() {
  fs.mkdirSync(SORTIE, { recursive: true });
  const fichier = path.join(SORTIE, 'resultats.json');
  const resultats = fs.existsSync(fichier) ? JSON.parse(fs.readFileSync(fichier, 'utf8')) : {};
  for (const modele of MODELES) {
    if (SEULEMENT_CODE) {
      if (!resultats[modele] || resultats[modele].erreur) { console.log(`${modele} : pas encore passé`); continue; }
      console.log(`\n== ${modele} (code seulement)`);
      await epreuveCode(modele, resultats[modele]);
      await fetch(`${OLLAMA}/api/generate`, { method: 'POST', body: JSON.stringify({ model: modele, keep_alive: 0 }) }).catch(() => {});
      fs.writeFileSync(fichier, JSON.stringify(resultats, null, 2));
      continue;
    }
    if (resultats[modele] && !resultats[modele].erreur) { console.log(`${modele} : déjà fait`); continue; }
    try {
      resultats[modele] = await banc(modele);
    } catch (err) {
      console.log(`${modele} : arrêt (${err.message})`);
      resultats[modele] = { modele, erreur: err.message };
    }
    fs.writeFileSync(fichier, JSON.stringify(resultats, null, 2));
  }
  console.log('\nFini :', fichier);
}

if (require.main === module) principal();
module.exports = { noterQcm, nombreFinal, noterCode, PROBLEMES, CODE };
