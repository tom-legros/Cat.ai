/* ==========================================================
   Cat Ai — rendu des réponses : Markdown, couleurs du code, étiquettes d'action
   ========================================================== */

// marked transforme le Markdown en HTML, highlight.js colore le code,
// DOMPurify nettoie le résultat (le modèle ne peut pas glisser de HTML dangereux)
const escape = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Colorer le même bloc deux fois serait du travail perdu : pendant le streaming, les blocs déjà
// terminés sont redessinés à chaque fragment. On garde les résultats déjà obtenus, sans grandir sans fin.
const CACHE_COLORATION = new Map();
const LIMITE_CACHE_COLORATION = 100;
function colorer(code, lang) {
    const langage = (lang || "").toLowerCase();
    if (!langage || !hljs.getLanguage(langage)) return escape(code);
    const cle = langage + "\u0000" + code;
    if (CACHE_COLORATION.has(cle)) return CACHE_COLORATION.get(cle);
    const valeur = hljs.highlight(code, { language: langage, ignoreIllegals: true }).value;
    if (CACHE_COLORATION.size >= LIMITE_CACHE_COLORATION) {
        const premiere = CACHE_COLORATION.keys().next().value;
        CACHE_COLORATION.delete(premiere);
    }
    CACHE_COLORATION.set(cle, valeur);
    return valeur;
}

// L'étiquette du bloc : le nom courant du langage, jamais une capacité inventée
const ETIQUETTES_LANGAGES = {
    js: "JavaScript", javascript: "JavaScript", ts: "TypeScript", typescript: "TypeScript",
    py: "Python", python: "Python", rb: "Ruby", ruby: "Ruby", php: "PHP",
    html: "HTML", xml: "XML", css: "CSS", scss: "SCSS", json: "JSON", yaml: "YAML", yml: "YAML",
    md: "Markdown", markdown: "Markdown", sh: "Terminal", bash: "Terminal", shell: "Terminal", zsh: "Terminal",
    ps1: "PowerShell", powershell: "PowerShell", bat: "Batch", batch: "Batch",
    sql: "SQL", c: "C", cpp: "C++", "c++": "C++", csharp: "C#", cs: "C#", java: "Java",
    go: "Go", rust: "Rust", rs: "Rust", kotlin: "Kotlin", swift: "Swift", gdscript: "GDScript",
    diff: "Diff", dockerfile: "Dockerfile", docker: "Dockerfile", ini: "INI", toml: "TOML",
    text: "Texte", txt: "Texte", plaintext: "Texte",
};
const etiquetteLangage = (lang) => ETIQUETTES_LANGAGES[lang] || lang || "Code";

marked.use({
    gfm: true,
    breaks: true, // un retour à la ligne du modèle = un retour à la ligne affiché
    renderer: {
        // Nos blocs de code, avec les boutons Enregistrer et Copier
        code({ text, lang }) {
            const langage = (lang || "").trim().split(/\s/)[0].toLowerCase();
            // Un QCM : une carte avec des boutons, dessinée après le rendu (interface/qcm.js, animerQcm)
            if (langage === "qcm") return `<div class="qcm" data-qcm="${escape(text)}"></div>`;
            // Un choix à faire (« fiche courte ou détaillée ? ») : la même carte, sans bonne réponse
            if (langage === "choix") return `<div class="qcm" data-qcm="${escape(text)}" data-choix="1"></div>`;
            const etiquette = etiquetteLangage(langage);
            const description = langage ? `Bloc de code ${etiquette}` : "Bloc de code";
            return `<div class="code" data-lang="${escape(langage)}"><div class="code__tete"><span class="code__langue">${escape(etiquette)}</span>`
                + `<span class="code__actions"><button type="button" class="enregistrer-btn">Enregistrer</button><button type="button" class="copier-btn">Copier</button></span></div>`
                + `<pre tabindex="0" aria-label="${escape(description)}"><code class="hljs">${colorer(text, langage)}</code></pre></div>`;
        },
        // Du HTML écrit par le modèle en dehors d'un bloc de code s'affiche comme du texte
        html({ text }) { return escape(text); }
    }
});

// Étiquettes d'action (outils vraiment utilisés) : encadrées par deux caractères invisibles
// de la zone "usage privé" d'Unicode. Le modèle ne les voit jamais (retirées de l'historique)
// et ses morceaux de texte en sont nettoyés : il ne peut pas fabriquer une fausse étiquette.
const DEBUT_ACTION = "";
const FIN_ACTION = "";
const LIGNE_ACTION = new RegExp(`${DEBUT_ACTION}[^${FIN_ACTION}]*${FIN_ACTION}`, "g");
const etiquetteAction = (texte) => `\n\n${DEBUT_ACTION}${texte.replace(/[]/g, "")} ${FIN_ACTION}\n\n`;

// Les formules mises de côté par protegerMaths (interface/maths.js), dessinées par KaTeX en MathML : Chromium les
// affiche lui-même, sans style intégré (que la CSP de la fenêtre interdit) ni police à embarquer.
// Une formule fausse reste affichée telle quelle au lieu de casser la réponse.
function afficherMaths(html, formules) {
    return html.replace(new RegExp(`${DEBUT_MATHS}(\\d+)${FIN_MATHS}`, "g"), (_, n) => {
        const formule = formules[n];
        if (!formule) return "";
        try {
            return katex.renderToString(formule.tex, { output: "mathml", displayMode: formule.bloc, throwOnError: false });
        } catch {
            return escape(formule.bloc ? `$$${formule.tex}$$` : `$${formule.tex}$`);
        }
    });
}

// ---------- Le journal des actions ----------
// Les actions qui se suivent (« Lit composer.json », « Cherche sur internet… ») forment une seule petite liste : le
// verbe en texte, l'objet en police de code, un point dont la couleur dit la nature de l'action. Elles sont mises de
// côté avant Markdown (une adresse deviendrait un lien, un « _ » de l'italique), puis remises en HTML échappé.
const DEBUT_JOURNAL = "\uE020"; // U+E010 et U+E011 servent aux maths (interface/maths.js)
const FIN_JOURNAL = "\uE021";
// Les verbes connus (interface : ACTIONS dans renderer.js), du plus long au plus court
const VERBES_ACTION = [
    ["Cherche sur internet", "web"], ["Lit la page", "web"], ["Lit le document", "lecture"],
    ["Regarde les fichiers", "lecture"], ["Demande à ouvrir", "lecture"], ["Lit ton agenda", "info"], ["Regarde tes", "info"],
    ["Ouvre", "web"], ["Clique sur", "web"], ["Lit", "lecture"], ["Cherche", "lecture"],
    ["Veut écrire", "ecriture"], ["Veut modifier", "ecriture"], ["Écrit", "ecriture"], ["Modifie", "ecriture"],
    ["Tu as refusé", "refus"], ["Refusé", "refus"], ["Retient", "info"], ["Regarde l'heure", "info"],
];
// Une adresse : le domaine et le chemin, sans « https:// » ni la fin de l'adresse ; l'adresse entière au survol
function adresseCourte(url) {
    try {
        const u = new URL(url);
        const chemin = u.pathname.replace(/\/$/, "");
        const court = u.hostname.replace(/^www\./, "") + chemin;
        return court.length > 60 ? court.slice(0, 59) + "…" : court;
    } catch { return url; }
}
function formaterAction(texte) {
    const t = String(texte).trim();
    const trouve = VERBES_ACTION.find(([verbe]) => t === verbe || t.startsWith(verbe + " ") || t.startsWith(verbe + " :"));
    const type = trouve ? trouve[1] : "info";
    if (!trouve || t === trouve[0] || type === "refus" || type === "info") {
        return { type, html: `<span class="journal__verbe">${escape(t)}</span>` };
    }
    const objet = t.slice(trouve[0].length).trim();
    const url = /^https?:\/\/\S+$/.test(objet) ? objet : "";
    const affiche = url ? adresseCourte(url) : objet;
    return { type, html: `<span class="journal__verbe">${escape(trouve[0])}</span> <span class="journal__objet"${url ? ` title="${escape(url)}"` : ""}>${escape(affiche)}</span>` };
}

function renderMarkdown(src) {
    // Les qwen3 peuvent écrire leur réflexion entre <think> : on la cache
    src = src.replace(/<think>[\s\S]*?(<\/think>|$)/g, "");
    // Les actions sont mises de côté, chacune dans son paragraphe, avant Markdown et les maths
    const actions = [];
    src = src.replace(LIGNE_ACTION, (ligne) => {
        actions.push(ligne.slice(1, -1).trim());
        return `\n\n${DEBUT_JOURNAL}${actions.length - 1}${FIN_JOURNAL}\n\n`;
    });
    const { texte, formules } = protegerMaths(src);
    const html = afficherMaths(marked.parse(texte), formules)
        // Les paragraphes d'actions qui se suivent deviennent une seule liste
        .replace(new RegExp(`(?:<p>${DEBUT_JOURNAL}\\d+${FIN_JOURNAL}</p>\\s*)+`, "g"), (bloc) => {
            const lignes = [...bloc.matchAll(new RegExp(`${DEBUT_JOURNAL}(\\d+)${FIN_JOURNAL}`, "g"))].map(([, n]) => {
                const { type, html } = formaterAction(actions[Number(n)] || "");
                return `<li class="journal__ligne journal__ligne--${type}">${html}</li>`;
            });
            return `<ul class="journal">${lignes.join("")}</ul>`;
        })
        // Un repère resté seul (action coupée au milieu d'un paragraphe) ne doit jamais s'afficher
        .replace(new RegExp(`${DEBUT_JOURNAL}\\d+${FIN_JOURNAL}`, "g"), "")
        .replace(new RegExp(`[${DEBUT_ACTION}${FIN_ACTION}${DEBUT_JOURNAL}${FIN_JOURNAL}]`, "g"), "");
    return DOMPurify.sanitize(html);
}
