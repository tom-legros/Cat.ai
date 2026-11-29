// Les fiches de révision téléchargées : en Markdown tel quel, ou en PDF mis en page pour l'impression.
// Le PDF est fabriqué par main.js dans une fenêtre invisible où aucun script ne s'exécute ; cette page n'y met que
// du HTML déjà nettoyé par l'interface (DOMPurify) et le titre, échappé ici.
const fs = require('fs');
const path = require('path');

const echapper = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Un nom de fichier lisible et sûr sous Windows et Linux : « Fiche - La loi de Bernoulli.pdf »
function nomFichier(titre, format) {
  const propre = String(titre || 'Fiche de révision').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Fiche de révision';
  return `Fiche - ${propre}.${format === 'pdf' ? 'pdf' : 'md'}`;
}

// Les polices de l'app intégrées à la page (la fenêtre du PDF ne lit aucun fichier du disque)
function policesIntegrees(dossierPolices) {
  const police = (fichier, famille, poids = '400') => {
    try {
      const donnees = fs.readFileSync(path.join(dossierPolices, fichier)).toString('base64');
      return `@font-face { font-family: "${famille}"; font-weight: ${poids}; src: url(data:font/woff2;base64,${donnees}) format("woff2"); }`;
    } catch { return ''; }
  };
  return [police('jost-latin.woff2', 'Jost', '300 700'), police('pixelify-sans-latin.woff2', 'Pixelify Sans', '400 700'), police('jetbrainsmono-latin.woff2', 'JetBrains Mono')].join('\n');
}

// La page complète : une feuille A4 claire, le titre en Pixelify comme l'app, le texte en Jost
function pageFiche(titre, html, polices = '') {
  // Le premier titre du texte est déjà dans l'en-tête : il n'est pas répété
  html = String(html).replace(/^\s*<h1[^>]*>[\s\S]*?<\/h1>\s*/, '');
  const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:">
<title>${echapper(titre)}</title>
<style>
${polices}
@page { size: A4; margin: 18mm 17mm 20mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 11pt/1.55 "Jost", "Segoe UI", sans-serif; color: #1d1b18; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding-bottom: 10px; margin-bottom: 18px; border-bottom: 2px solid #1d1b18; }
header h1 { margin: 0; font: 600 20pt/1.15 "Pixelify Sans", "Jost", sans-serif; }
header p { margin: 0; font-size: 9pt; color: #6b6660; white-space: nowrap; }
h1, h2, h3 { break-after: avoid; }
main h1 { font-size: 15pt; margin: 18px 0 8px; }
main h2 { font-size: 13pt; margin: 18px 0 6px; padding-left: 9px; border-left: 4px solid #d9a91e; }
main h3 { font-size: 11.5pt; margin: 14px 0 4px; }
p, ul, ol, table, pre, blockquote { margin: 0 0 9px; }
li { margin: 2px 0; }
strong { font-weight: 600; }
code { font: 9.5pt "JetBrains Mono", Consolas, monospace; background: #f1eee8; padding: 1px 4px; border-radius: 3px; }
pre { padding: 9px 11px; background: #f6f4ef; border: 1px solid #e3ded4; border-radius: 4px; white-space: pre-wrap; break-inside: avoid; }
pre code { background: none; padding: 0; }
blockquote { padding: 6px 12px; border-left: 3px solid #d9a91e; background: #fbf7ea; }
table { border-collapse: collapse; width: 100%; font-size: 10pt; break-inside: avoid; }
th, td { border: 1px solid #ddd6c9; padding: 5px 8px; text-align: left; vertical-align: top; }
th { background: #f6f4ef; font-weight: 600; }
.qcm, .msg__actions, .journal, .reflexion { display: none; }
a { color: inherit; }
</style></head>
<body>
<header><h1>${echapper(titre)}</h1><p>Fiche de révision · Cat Ai · ${date}</p></header>
<main>${html}</main>
</body></html>`;
}

module.exports = { nomFichier, pageFiche, policesIntegrees, echapper };
