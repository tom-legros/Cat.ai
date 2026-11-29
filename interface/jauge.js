/* ==========================================================
   Cat Ai — la jauge de contexte
   Combien de la « mémoire de travail » du modèle la discussion occupe. Avec Ollama, le contexte est petit
   (8 192 jetons) : au-delà, le début de la discussion est résumé. La mesure vient d'Ollama quand il l'a donnée
   (jetons lus + écrits par la dernière demande), sinon d'une estimation (environ 3 caractères par jeton).
   ========================================================== */

const CARACTERES_PAR_JETON = 3;
// Les consignes du chat et le contexte du projet, quand on n'a pas encore de mesure : une estimation prudente
const JETONS_CONSIGNES = 1800;

// { jetons, mesure } : mesure = true si le nombre vient d'Ollama
// resume / resumeA (la discussion) : après un résumé, la mesure d'avant ne vaut plus, on estime avec le résumé
function contexteUtilise(messages = [], resumeJusqua = 0, { resume = "", resumeA = 0 } = {}) {
    const derniere = [...messages].reverse().find((m) => m.role === "assistant" && Array.isArray(m.statistiquesOllama) && m.statistiquesOllama.length);
    const indexDerniere = derniere ? messages.lastIndexOf(derniere) : -1;
    if (derniere && indexDerniere >= resumeA) {
        const appel = derniere.statistiquesOllama.at(-1) || {};
        const lus = Number(appel.prompt_eval_count) || 0;
        const ecrits = Number(appel.eval_count) || 0;
        // Ce qui a été écrit depuis (la question suivante, pas encore envoyée) s'ajoute à l'estimation
        const apres = messages.slice(indexDerniere + 1).reduce((n, m) => n + String(m.content || "").length, 0);
        if (lus) return { jetons: lus + ecrits + Math.ceil(apres / CARACTERES_PAR_JETON), mesure: true };
    }
    const texte = String(resume || "").length + messages.slice(resumeJusqua).reduce((n, m) => n + String(m.content || "").length, 0);
    return { jetons: JETONS_CONSIGNES + Math.ceil(texte / CARACTERES_PAR_JETON), mesure: false };
}

// Le texte et le niveau de la jauge : bas (< 60 %), moyen, haut (≥ 85 %, le résumé approche)
function etatJauge({ jetons, mesure }, limite) {
    const pourcent = Math.min(100, Math.round((jetons / limite) * 100));
    const niveau = pourcent >= 85 ? "haut" : pourcent >= 60 ? "moyen" : "bas";
    const nombre = (n) => n.toLocaleString("fr-FR");
    const aide = `${mesure ? "" : "Environ "}${nombre(jetons)} jetons sur ${nombre(limite)}. `
        + "Le modèle ne voit que cette quantité de texte à la fois : quand la discussion la dépasse, son début est résumé.";
    return { pourcent, niveau, texte: `${pourcent} %`, aide };
}

if (typeof module !== "undefined") module.exports = { contexteUtilise, etatJauge, JETONS_CONSIGNES };
