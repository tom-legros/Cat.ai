/* ==========================================================
   Mises à jour : Ollama et les modèles (Réglages › Cerveau), puis Cat Ai
   lui-même (fenêtre « Cat Ai x.y.z est sortie »)
   Script de page chargé après renderer.js : il en utilise les fonctions et l'état
   ($, window.api, ouvrirFournisseurs…), sans module ni import.
   ========================================================== */

// Mises à jour d'Ollama et des modèles (principal/maj-ollama.js) : dans Réglages › Cerveau, sans fenêtre à part
async function afficherMajOllama() {
    let etat;
    try { etat = await window.api.etatMajOllama(); } catch { return; }
    const bouton = $("#ollama-maj-bouton");
    if (bouton.dataset.enCours) return;
    $("#ollama-maj-texte").textContent = !etat.version ? "ne répond pas."
        : etat.nouvelle ? `${etat.version} · la version ${etat.nouvelle} est prête.` : `${etat.version}, à jour.`;
    bouton.hidden = !etat.nouvelle;
    bouton.textContent = etat.nouvelle ? `Mettre à jour en ${etat.nouvelle}` : "Mettre à jour";
    $("#open-reglages").classList.toggle("a-mettre-a-jour", !!etat.nouvelle);
}
$("#ollama-maj-bouton").onclick = async () => {
    const bouton = $("#ollama-maj-bouton");
    bouton.dataset.enCours = "1";
    bouton.disabled = true;
    $("#ollama-maj-texte").textContent = "installation… Ollama redémarre, ça prend une minute.";
    let r;
    try { r = await window.api.installerMajOllama(); } catch { r = { ok: false, erreur: "La mise à jour n'a pas pu se lancer." }; }
    delete bouton.dataset.enCours;
    bouton.disabled = false;
    if (!r.ok) { $("#ollama-maj-texte").textContent = r.erreur; return; }
    await afficherMajOllama();
    $("#ollama-maj-texte").textContent = `${r.version}, mis à jour.`;
    loadModels();
};
let majModeleEnCours = null; // la ligne du modèle en train de se retélécharger, pour sa progression
$("#modeles-maj-verifier").onclick = async () => {
    const statut = $("#modeles-maj-statut");
    const liste = $("#modeles-maj-liste");
    const bouton = $("#modeles-maj-verifier");
    bouton.disabled = true;
    statut.textContent = "vérification…";
    let r;
    try { r = await window.api.verifierMajModeles(); } catch { r = { ok: false, erreur: "La vérification a échoué." }; }
    bouton.disabled = false;
    if (!r.ok) { statut.textContent = r.erreur; liste.hidden = true; return; }
    const nouvelles = r.modeles.filter((m) => m.etat === "nouvelle");
    const inconnus = r.modeles.filter((m) => m.etat === "inconnu").length;
    statut.textContent = nouvelles.length
        ? `${nouvelles.length === 1 ? "Un modèle a" : `${nouvelles.length} modèles ont`} une nouvelle version.`
        : `Tous tes modèles sont à jour${inconnus ? ` (${inconnus} impossible${inconnus > 1 ? "s" : ""} à vérifier)` : ""}.`;
    liste.replaceChildren(...nouvelles.map(({ nom }) => {
        const li = document.createElement("li");
        const libelle = document.createElement("span");
        libelle.textContent = nom;
        const etat = document.createElement("span");
        etat.className = "reglage__discret";
        const maj = document.createElement("button");
        maj.className = "bouton-calme";
        maj.type = "button";
        maj.textContent = "Mettre à jour";
        maj.onclick = async () => {
            if (majModeleEnCours) return;
            majModeleEnCours = etat;
            maj.disabled = true;
            etat.textContent = "Préparation…";
            const res = await window.api.telechargerModele(nom);
            majModeleEnCours = null;
            if (res.ok) { etat.textContent = "à jour."; maj.remove(); loadModels(); }
            else { etat.textContent = `échec : ${res.erreur}`; maj.disabled = false; }
        };
        li.append(libelle, etat, maj);
        return li;
    }));
    liste.hidden = !nouvelles.length;
};
window.api.onProgressionOllama(({ fait = 0, total }) => {
    if (majModeleEnCours && total) majModeleEnCours.textContent = `${Math.floor((fait / total) * 100)} % de ${(total / 1e9).toFixed(1)} Go`;
});
// Au démarrage, sans réseau : un installateur d'Ollama plus récent attend-il ? (point sur le bouton Réglages)
setTimeout(afficherMajOllama, 4000);

$("#maj-modal").addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented) { $("#maj-modal").hidden = true; return; }
    bouclerFocus($("#maj-modal"), e);
});

// Mise à jour : main.js prévient quand une version plus récente existe sur GitHub (principal/miseajour.js).
// Une fenêtre l'annonce avec ses nouveautés ; rien ne se télécharge sans un clic, et « Redémarrer » installe
// puis relance l'app (les discussions sont gardées). « Plus tard » ferme : une version téléchargée
// s'installera de toute façon à la fermeture de l'app.
$("#maj-plus-tard").onclick = () => ($("#maj-modal").hidden = true);

window.api.onMiseAJour(({ etat, version, pourcent, notes }) => {
    const titre = $("#maj-titre");
    const texte = $("#maj-texte");
    const bouton = $("#maj-bouton");
    const etaitFermee = $("#maj-modal").hidden;
    $("#maj-modal").hidden = false;
    // À l'ouverture seulement : le clavier entre dans la fenêtre, sans le reprendre à chaque progression
    if (etaitFermee) $("#maj-plus-tard").focus();
    bouton.hidden = false;
    bouton.disabled = false;
    if (etat === "dispo") {
        titre.textContent = `Cat Ai ${version} est sortie`;
        texte.textContent = "Une nouvelle version du chat t'attend. La mise à jour garde tes discussions, ta mémoire et tes réglages.";
        // Les notes viennent de la page de la release sur GitHub : nettoyées, et sans images (elles ne chargeraient pas)
        $("#maj-notes").innerHTML = notes ? DOMPurify.sanitize(notes, { FORBID_TAGS: ["img", "style", "form", "input", "button"], FORBID_ATTR: ["style"] }) : "";
        $("#maj-notes").hidden = !notes;
        bouton.textContent = "Mettre à jour";
        bouton.onclick = () => { bouton.disabled = true; texte.textContent = "Téléchargement…"; window.api.telechargerMiseAJour(); };
    } else if (etat === "telechargement") {
        texte.textContent = `Téléchargement… ${pourcent} %`;
        bouton.hidden = true;
    } else if (etat === "prete") {
        titre.textContent = `Cat Ai ${version} est prête`;
        texte.textContent = "Redémarre l'app pour l'installer, ça prend quelques secondes. Sinon, elle s'installera quand tu fermeras Cat Ai.";
        bouton.textContent = "Redémarrer maintenant";
        bouton.onclick = () => window.api.installerMiseAJour();
    } else {
        titre.textContent = "La mise à jour a échoué";
        texte.textContent = "Elle n'a pas pu se télécharger. Vérifie ta connexion, ou prends-la à la main sur la page GitHub de Cat Ai.";
        bouton.hidden = true;
    }
});
