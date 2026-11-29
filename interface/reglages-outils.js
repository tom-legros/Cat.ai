/* ==========================================================
   Réglages › Outils : moteur de recherche, connecteurs (mail, agenda,
   notes), commande catai et serveur MCP avancé
   Script de page chargé après renderer.js : il en utilise les fonctions et l'état
   ($, window.api, ouvrirFournisseurs…), sans module ni import.
   ========================================================== */

// Recherche sur internet (Réglages › Outils) : un moteur choisi d'un clic. SearXNG demande d'abord son adresse.
const NOMS_MOTEURS = { duckduckgo: "DuckDuckGo", searxng: "ton SearXNG", wikipedia: "Wikipédia" };
function afficherMoteurRecherche(moteur) {
    for (const t of document.querySelectorAll("[data-moteur-recherche]")) t.setAttribute("aria-checked", String(t.dataset.moteurRecherche === moteur));
}
async function majRecherche() {
    try {
        const { url, moteur } = await window.api.rechercheEtat();
        $("#recherche-url").value = url;
        afficherMoteurRecherche(moteur);
        $("#searxng-reglage").hidden = moteur !== "searxng";
        $("#recherche-statut").textContent = `Le chat cherche avec ${NOMS_MOTEURS[moteur]}.`;
    } catch { /* l'affichage reste celui d'avant */ }
}
for (const tuile of document.querySelectorAll("[data-moteur-recherche]")) {
    tuile.onclick = async () => {
        const moteur = tuile.dataset.moteurRecherche;
        $("#searxng-reglage").hidden = moteur !== "searxng";
        if (moteur === "searxng" && !$("#recherche-url").value) {
            $("#recherche-statut").textContent = "Entre l'adresse de ton SearXNG, puis Essayer.";
            $("#recherche-url").focus();
            return;
        }
        const r = await window.api.rechercheMoteur(moteur);
        if (r.ok) { afficherMoteurRecherche(moteur); $("#recherche-statut").textContent = `Le chat cherche avec ${NOMS_MOTEURS[moteur]}.`; }
        else $("#recherche-statut").textContent = r.erreur;
    };
}
$("#recherche-enregistrer").onclick = async () => {
    const bouton = $("#recherche-enregistrer");
    bouton.disabled = true;
    $("#recherche-statut").textContent = "Essai…";
    try {
        const r = await window.api.rechercheRegler($("#recherche-url").value);
        $("#recherche-statut").textContent = r.ok ? r.message : r.erreur;
        if (r.ok) { $("#recherche-url").value = r.url; afficherMoteurRecherche(r.url ? "searxng" : "duckduckgo"); }
    } finally { bouton.disabled = false; }
};

// Connecteurs (Réglages › Outils) : une tuile par app ; un clic ouvre son panneau sous les tuiles, un seul à la fois
let etatConnecteurs = null;
let connecteurOuvert = null;
const elementHtml = (balise, attributs = {}, ...enfants) => {
    const el = document.createElement(balise);
    for (const [k, v] of Object.entries(attributs)) {
        if (k === "texte") el.textContent = v; else if (k.startsWith("on")) el[k] = v; else el.setAttribute(k, v);
    }
    el.append(...enfants);
    return el;
};
function resumeConnecteur(id, e) {
    if (!e.actif) return "Brancher";
    if (id === "mail") return `Branché · ${e.utilisateur}`;
    if (id === "notes") return `Branché · ${e.dossier}`;
    if (id === "agenda") return e.source === "adresse" ? "Branché · en ligne" : `Branché · ${e.source}`;
    return "Branché";
}
async function majConnecteurs() {
    try { etatConnecteurs = await window.api.connecteursEtat(); } catch { return; }
    for (const tuile of document.querySelectorAll("[data-connecteur]")) {
        const e = etatConnecteurs[tuile.dataset.connecteur];
        tuile.classList.toggle("is-branche", !!e.actif);
        tuile.querySelector("[data-etat]").textContent = resumeConnecteur(tuile.dataset.connecteur, e);
    }
    if (connecteurOuvert) remplirPanneauConnecteur(connecteurOuvert);
}
function remplirPanneauConnecteur(id, message = "") {
    const e = etatConnecteurs[id];
    const panneau = $("#connecteur-panneau");
    const statut = elementHtml("p", { class: "reglages__statut", "aria-live": "polite", texte: message });
    const brancher = async (valeurs, bouton) => {
        if (bouton) bouton.disabled = true;
        statut.textContent = "Essai…";
        let r;
        try { r = await window.api.connecteurBrancher(id, valeurs); } catch { r = { ok: false, erreur: "Le branchement a échoué." }; }
        if (bouton) bouton.disabled = false;
        if (r.annule) { statut.textContent = ""; return; }
        if (!r.ok) { statut.textContent = r.erreur; return; }
        await majConnecteurs();
        remplirPanneauConnecteur(id, r.message);
    };
    const debrancher = elementHtml("button", { class: "bouton-calme", type: "button", texte: "Débrancher", onclick: async () => {
        await window.api.connecteurDebrancher(id);
        await majConnecteurs();
        remplirPanneauConnecteur(id, "Débranché : le chat n'y a plus accès.");
    } });
    const contenu = [];
    if (id === "notes") {
        contenu.push(elementHtml("p", { class: "reglages__aide", texte: e.actif ? `Le chat peut lire « ${e.dossier} » (cours, notes Obsidian…), même sans l'ouvrir comme projet. Il ne peut rien y écrire.` : "Choisis un dossier de cours ou de notes (Obsidian…) : le chat pourra le lire et y chercher, sans jamais rien y écrire." }));
        contenu.push(elementHtml("div", { class: "rangee" },
            elementHtml("button", { class: e.actif ? "bouton-calme" : "bouton", type: "button", texte: e.actif ? "Changer de dossier" : "Choisir le dossier", onclick: (ev) => brancher({}, ev.currentTarget) }),
            ...(e.actif ? [debrancher] : [])));
    }
    if (id === "agenda") {
        if (e.actif) {
            contenu.push(elementHtml("p", { class: "reglages__aide", texte: "Le chat peut lire ton agenda (cours, contrôles, rendez-vous) pour t'aider à t'organiser." }));
            contenu.push(elementHtml("div", { class: "rangee" }, debrancher));
        } else {
            const champ = elementHtml("input", { type: "url", placeholder: "https://calendar.google.com/calendar/ical/…/basic.ics", "aria-label": "Adresse iCal de ton agenda", autocomplete: "off", spellcheck: "false" });
            contenu.push(elementHtml("p", { class: "reglages__aide", texte: "Google Agenda : Paramètres › ton agenda › « Adresse secrète au format iCal ». Pronote, ENT et Outlook donnent aussi une adresse iCal. Elle reste chiffrée sur ton PC." }));
            contenu.push(elementHtml("div", { class: "distant__champs" }, champ,
                elementHtml("button", { class: "bouton", type: "button", texte: "Brancher", onclick: (ev) => brancher({ adresse: champ.value }, ev.currentTarget) })));
            contenu.push(elementHtml("button", { class: "lien", type: "button", texte: "Ou choisir un fichier .ics", onclick: (ev) => brancher({ fichier: true }, ev.currentTarget) }));
        }
    }
    if (id === "mail") {
        if (e.actif) {
            contenu.push(elementHtml("p", { class: "reglages__aide", texte: `Le chat peut lire ${e.utilisateur}, sans rien marquer comme lu ni rien supprimer. Il te demande la permission à chaque réponse qui lit tes mails.` }));
            contenu.push(elementHtml("div", { class: "rangee" }, debrancher));
        } else {
            const presets = etatConnecteurs.presetsMail;
            const choix = elementHtml("select", { "aria-label": "Ta messagerie" },
                ...Object.entries(presets).map(([v, p]) => elementHtml("option", { value: v, texte: p.nom })),
                elementHtml("option", { value: "autre", texte: "Autre (serveur IMAP)" }));
            const serveur = elementHtml("input", { type: "text", placeholder: "imap.exemple.fr", "aria-label": "Serveur IMAP", autocomplete: "off", spellcheck: "false" });
            const adresse = elementHtml("input", { type: "email", placeholder: "toi@gmail.com", "aria-label": "Ton adresse mail", autocomplete: "email" });
            const mdp = elementHtml("input", { type: "password", placeholder: "Mot de passe d'application", "aria-label": "Mot de passe d'application", autocomplete: "off" });
            const aide = elementHtml("p", { class: "reglages__aide" });
            const majChoix = () => {
                serveur.hidden = choix.value !== "autre";
                aide.textContent = choix.value === "autre"
                    ? "Le serveur IMAP de ta messagerie (port 993, connexion chiffrée)."
                    : `Pas ton mot de passe habituel : un mot de passe d'application (${presets[choix.value].aide}). Il reste chiffré sur ton PC.`;
            };
            choix.onchange = majChoix;
            majChoix();
            contenu.push(elementHtml("div", { class: "connecteur-formulaire" }, choix, serveur, adresse, mdp));
            contenu.push(aide);
            contenu.push(elementHtml("div", { class: "rangee" }, elementHtml("button", { class: "bouton", type: "button", texte: "Brancher", onclick: async (ev) => {
                await brancher({ preset: choix.value === "autre" ? "" : choix.value, serveur: serveur.value, utilisateur: adresse.value, motDePasse: mdp.value }, ev.currentTarget);
                mdp.value = "";
            } })));
        }
    }
    panneau.replaceChildren(...contenu, statut);
}
for (const tuile of document.querySelectorAll("[data-connecteur]")) {
    tuile.onclick = async () => {
        const id = tuile.dataset.connecteur;
        connecteurOuvert = connecteurOuvert === id ? null : id;
        for (const t of document.querySelectorAll("[data-connecteur]")) t.setAttribute("aria-expanded", String(t.dataset.connecteur === connecteurOuvert));
        $("#connecteur-panneau").hidden = !connecteurOuvert;
        if (!etatConnecteurs) await majConnecteurs();
        if (connecteurOuvert) remplirPanneauConnecteur(connecteurOuvert);
    };
}

// La commande catai (Réglages › Outils) : installée en un clic, sans npm link (principal/installer-catai.js)
let cataiInstallee = false;
async function majCommandeCatai(message = "") {
    try {
        const etat = await window.api.cataiEtat();
        cataiInstallee = !!etat.installee;
        $("#catai-installer").textContent = cataiInstallee ? "Retirer" : "Installer";
        $("#catai-etat").textContent = message || (cataiInstallee ? "Installée : tape catai dans un terminal." : "Cat Ai dans n'importe quel terminal : tape catai.");
    } catch { /* l'état reste celui d'avant */ }
}
$("#catai-installer").onclick = async () => {
    const bouton = $("#catai-installer");
    bouton.disabled = true;
    try {
        const r = cataiInstallee ? await window.api.cataiRetirer() : await window.api.cataiInstaller();
        await majCommandeCatai(r.ok ? r.message : r.erreur);
    } finally { bouton.disabled = false; }
};

window.api.lireAdresseMcp().then((adresse) => { if (!$("#mcp-adresse").value) $("#mcp-adresse").value = adresse; });
$("#mcp-form").onsubmit = async (e) => {
    e.preventDefault();
    const champ = $("#mcp-adresse");
    const statut = $("#mcp-statut");
    try {
        const resultat = await window.api.enregistrerAdresseMcp(champ.value.trim());
        statut.textContent = resultat.erreur || (resultat.adresse ? "Connecteur enregistré." : "Connecteur désactivé.");
        if (!resultat.erreur) {
            champ.value = resultat.adresse;
            dejaPrechauffe = "";
            prechauffer();
        }
    } catch { statut.textContent = "Impossible d’enregistrer le connecteur."; }
};
