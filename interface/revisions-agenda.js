/* ==========================================================
   Révisions + agenda : sur l'accueil, une ligne discrète pour le prochain contrôle repéré dans l'agenda
   (masquable pour la journée) ; une séance de révision qui demande d'abord ce qui tombe ; /planning.
   Planning J-7, J-3, J-1 : principal/planning.js. Script de page chargé après renderer.js : il en utilise
   send, reviser, renderConv, save… Rien ne s'affiche sans le connecteur Agenda (Réglages › Outils).
   ========================================================== */

const dateControle = (c) => new Date(c.date ?? c.controle).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const quandControle = (c) => {
    const date = new Date(c.date ?? c.controle);
    const jours = Math.round((new Date(date).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
    return jours <= 0 ? "aujourd'hui" : jours === 1 ? "demain" : date.toLocaleDateString("fr-FR", { weekday: "long" });
};
const CE_QUE_FAIT_LA_SEANCE = { fiche: "ta fiche de révision", qcm: "un QCM de 5 questions pour vérifier ce que tu sais", "jour-j": "l'essentiel en 10 lignes, pièges compris" };

// La consigne pour la réponse qui suit « voilà ce qui tombe » (renderer.js, messagesPourLeModele)
function consigneSeance(s) {
    const quoi = { fiche: "une fiche de révision", qcm: "un QCM de 5 questions", "jour-j": "un rappel de l'essentiel en 10 lignes maximum, avec les pièges à éviter" }[s.type] || "une fiche de révision";
    return `L'utilisateur révise ${s.matiere} pour ${s.titre} (${dateControle(s)}). Son dernier message dit ce qui tombe à ce contrôle : fais-lui ${quoi} sur exactement ces notions-là, pas sur la matière en général. S'il ne sait pas ce qui tombe, aide-le à le retrouver (plan du cours, derniers chapitres) avant de faire quoi que ce soit.`;
}

// « Contrôle d'histoire » → « contrôle d'histoire » au milieu d'une phrase ; un sigle (« DS Maths ») reste tel quel
const dansLaPhrase = (t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t);

// Une séance : la veille, les questions du carnet (/reviser). Sinon une discussion où Cat Ai demande d'abord ce qui
// tombe au contrôle (le modèle n'est pas appelé tant que l'utilisateur n'a pas répondu)
async function lancerSeance(seance) {
    if (seance.type === "veille") { await reviser(); return; }
    const conv = {
        id: crypto.randomUUID(), title: `Révisions : ${seance.matiere}`, titreChoisi: true, seance,
        messages: [{ role: "assistant", content: `Ton ${dansLaPhrase(seance.titre)}, c'est ${quandControle(seance) === "aujourd'hui" ? "aujourd'hui" : dateControle(seance)}. Qu'est-ce qui tombe dessus ? Dis-moi les chapitres ou les notions (ou colle le plan du cours), et je te prépare ${CE_QUE_FAIT_LA_SEANCE[seance.type] || "ta fiche de révision"}.` }],
    };
    convs.unshift(conv);
    current = conv;
    renderConv();
    renderList();
    save();
    input.focus();
}

// Masquée pour la journée : un rappel, pas une obligation
const cleMasque = () => `revisions-masquees-${new Date().toISOString().slice(0, 10)}`;
const carteMasquee = () => { try { return localStorage.getItem(cleMasque()) === "1"; } catch { return false; } };

async function afficherCarteRevisions() {
    const carte = $("#carte-revisions");
    if (carteMasquee()) { carte.hidden = true; return; }
    let r;
    try { r = await window.api.planningRevisions(); } catch { return; }
    const prochain = r.agenda && r.controles?.find((c) => c.dans <= 7);
    if (!prochain) { carte.hidden = true; return; }
    // La séance du jour pour ce contrôle, s'il y en a une ; sinon on prépare la fiche
    const seance = r.aujourdhui?.find((s) => s.titre === prochain.titre) || { ...prochain, controle: prochain.date, type: "fiche" };
    const pastille = document.createElement("span");
    pastille.className = "carte-revisions__icone";
    pastille.innerHTML = typeof icone === "function" ? icone("calendrier") : "";
    const texte = document.createElement("span");
    texte.id = "carte-revisions-titre";
    texte.className = "carte-revisions__texte";
    texte.textContent = `${prochain.titre}, ${quandControle(prochain)}`;
    const bouton = (libelle, action, classe = "lien") => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = classe;
        b.textContent = libelle;
        b.onclick = action;
        return b;
    };
    const fermer = bouton("×", () => {
        try { localStorage.setItem(cleMasque(), "1"); } catch { /* sans stockage : masquée jusqu'au prochain lancement */ }
        carte.hidden = true;
    }, "carte-revisions__fermer");
    fermer.setAttribute("aria-label", "Masquer pour aujourd'hui");
    fermer.title = "Masquer pour aujourd'hui";
    carte.replaceChildren(pastille, texte, bouton("Préparer", () => lancerSeance(seance)), bouton("Planning", afficherPlanning), fermer);
    carte.hidden = false;
}

// /planning : le planning dans une discussion, écrit par l'app (le modèle n'est pas appelé)
async function afficherPlanning() {
    let r;
    try { r = await window.api.planningRevisions({ forcer: true }); } catch { r = { agenda: false }; }
    if (!r.agenda) { noteSaisie("Branche ton agenda (Réglages › Outils › Agenda) : je repère tes contrôles et je te fais un planning"); return; }
    const conv = { id: crypto.randomUUID(), title: "Planning de révision", titreChoisi: true, messages: [{ role: "assistant", content: r.texte }] };
    convs.unshift(conv);
    current = conv;
    renderConv();
    renderList();
    save();
}

// Au démarrage, puis quand on revient sur l'app (l'agenda est gardé 15 min côté main.js)
setTimeout(afficherCarteRevisions, 3000);
window.addEventListener("focus", () => { if (!$("#welcome").hidden) afficherCarteRevisions(); });
