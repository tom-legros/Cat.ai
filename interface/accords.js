/* ==========================================================
   Les demandes d'accord du chat, en cartes dans la conversation (Autoriser / Refuser).
   Script de page chargé après renderer.js : il en utilise fluxParId, etiquetteAction,
   afficherFlux, messagesEl… La vraie fenêtre Windows reste pour un fichier sensible ou
   du code lancé (fenetre: true dans principal/agent.js).
   ========================================================== */

// Une demande d'accord du chat : une carte sous la réponse qui la demande (moins de fenêtres). Tout est affiché en
// texte brut ; après le choix, la carte laisse une ligne dans le journal de la réponse.
const cartesAccord = new Map();
function afficherAccordChat(d) {
    const flux = fluxParId(d.requeteId);
    const carte = document.createElement("div");
    carte.className = "accord" + (d.attention ? " accord--attention" : "");
    carte.setAttribute("role", "group");
    carte.setAttribute("aria-label", d.titre || "Demande d'accord");
    const titre = document.createElement("p");
    titre.className = "accord__titre";
    titre.textContent = d.message || d.titre;
    carte.append(titre);
    if (d.detail) {
        const detail = document.createElement("p");
        detail.className = "accord__detail";
        detail.textContent = d.detail;
        carte.append(detail);
    }
    const actions = document.createElement("div");
    actions.className = "accord__actions";
    const repondre = (ok) => {
        window.api.repondreAccordChat(d.id, ok);
        cartesAccord.delete(d.id);
        carte.remove();
        if (flux) {
            // « Autoriser la lecture du connecteur » → « Refusé : lecture du connecteur »
            const quoi = String(d.titre || "la demande").replace(/^Autoriser (la |le |l’|l')?/i, "");
            flux.text += etiquetteAction(ok ? `Autorisé : ${quoi}` : `Refusé : ${quoi}`);
            flux.etapes.push({ nom: ok ? "accord" : "refus" });
            afficherFlux(flux);
        }
    };
    const oui = document.createElement("button");
    oui.type = "button";
    oui.className = "bouton";
    oui.textContent = d.accepter || "Autoriser";
    oui.addEventListener("click", () => repondre(true));
    const non = document.createElement("button");
    non.type = "button";
    non.className = "bouton-calme";
    non.textContent = d.refuser || "Refuser";
    non.addEventListener("click", () => repondre(false));
    actions.append(oui, non);
    carte.append(actions);
    cartesAccord.set(d.id, carte);
    (flux?.el || messagesEl.lastElementChild || messagesEl).after?.(carte);
    if (!flux) messagesEl.append(carte);
    if (flux?.conv === current) { carte.scrollIntoView({ block: "nearest" }); oui.focus({ preventScroll: true }); }
    else if (flux?.conv) { flux.conv.nonLu = true; renderList(); }
}
window.api.onAccordChat(afficherAccordChat);
window.api.onAccordChatAnnule(({ id }) => { cartesAccord.get(id)?.remove(); cartesAccord.delete(id); });
