// Blocs de code : l'étiquette du langage reste honnête (aucune capacité inventée), les boutons
// sont explicites, et un bloc très long défile sur place sans pousser tout le fil.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'interface', 'markdown.js'), 'utf8');
const style = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

function cadre() {
    const contexte = {
        marked: {
            use(options) { contexte.options = options; },
            parse: (texte) => `<p>${texte}</p>`,
        },
        hljs: {
            getLanguage: (lang) => ['js', 'javascript', 'python', 'py', 'css', 'html', 'json', 'bash', 'sh'].includes(lang),
            highlight: (code) => ({ value: code.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]) }),
        },
        DOMPurify: { sanitize: (html) => html },
        protegerMaths: (texte) => ({ texte, formules: [] }),
        katex: { renderToString: () => '' },
        DEBUT_MATHS: '\uE100',
        FIN_MATHS: '\uE101',
        URL,
    };
    vm.createContext(contexte);
    vm.runInContext(source, contexte);
    return contexte;
}

test('blocs de code : langage lisible, boutons explicites, code coloré', () => {
    const c = cadre();
    const html = c.options.renderer.code({ text: 'const x = 1;', lang: 'js' });
    assert.match(html, /class="code" data-lang="js"/);
    assert.match(html, /class="code__langue">JavaScript</);
    assert.match(html, /<pre tabindex="0" aria-label="Bloc de code JavaScript">/);
    assert.match(html, /<button type="button" class="enregistrer-btn">Enregistrer<\/button>/);
    assert.match(html, /<button type="button" class="copier-btn">Copier<\/button>/);
    assert.match(html, /const x = 1;/);
    // Alias courants et repli honnête quand le langage est absent
    assert.match(c.options.renderer.code({ text: '', lang: 'py' }), />Python</);
    assert.match(c.options.renderer.code({ text: '', lang: 'bash' }), />Terminal</);
    const sansLangue = c.options.renderer.code({ text: '', lang: '' });
    assert.match(sansLangue, />Code</);
    assert.match(sansLangue, /aria-label="Bloc de code"/);
    assert.doesNotMatch(sansLangue, /Bloc de code Code/);
    // Le nom du langage ne peut pas injecter de HTML
    const piege = c.options.renderer.code({ text: 'x', lang: '"><img' });
    assert.doesNotMatch(piege, /<img/);
    assert.match(piege, /data-lang="&quot;&gt;&lt;img"/);
});

test('blocs longs : défilement sur place et focus clavier', () => {
    assert.match(style, /\.code pre \{[^}]*max-height: min\(420px, 55vh\)/);
    assert.match(style, /\.code pre \{[^}]*overflow: auto/);
    assert.match(style, /\.code pre:focus-visible/);
    const html = cadre().options.renderer.code({ text: 'ligne', lang: 'text' });
    assert.match(html, /<pre tabindex="0"/);
});

test('HTML du modèle hors bloc de code : toujours échappé', () => {
    const html = cadre().options.renderer.html({ text: '<script>alert(1)</script>' });
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script>/);
});

test('journal des actions : verbe et objet séparés, type selon l action, adresses raccourcies, texte échappé', () => {
    const c = cadre();
    const lire = c.formaterAction('Lit composer.json');
    assert.equal(lire.type, 'lecture');
    assert.match(lire.html, /<span class="journal__verbe">Lit<\/span> <span class="journal__objet">composer\.json<\/span>/);
    assert.equal(c.formaterAction('Cherche sur internet « laravel crud »').type, 'web');
    const page = c.formaterAction('Lit la page https://laravel.com/docs/11.x/validation#form-request-validation');
    assert.equal(page.type, 'web');
    assert.match(page.html, /<span class="journal__verbe">Lit la page<\/span> <span class="journal__objet" title="https:\/\/laravel\.com\/docs\/11\.x\/validation#form-request-validation">laravel\.com\/docs\/11\.x\/validation<\/span>/);
    assert.equal(c.formaterAction('Veut modifier src/a.php').type, 'ecriture');
    assert.equal(c.formaterAction('Écrit src/a.php (copie)').type, 'ecriture');
    assert.equal(c.formaterAction("Tu as refusé : .env n'a pas été lu").type, 'refus');
    assert.equal(c.formaterAction('Pause de 20 s : limite par minute du fournisseur').type, 'info');
    assert.doesNotMatch(c.formaterAction('Lit <img src=x onerror=alert(1)>').html, /<img/);
});

test('journal des actions : les actions qui se suivent forment une seule liste, le texte autour reste un paragraphe', () => {
    const c = cadre();
    const A = (t) => `\n\n\uE000${t} \uE001\n\n`;
    c.marked.parse = (texte) => texte.split(/\n{2,}/).filter(Boolean).map((p) => `<p>${p}</p>`).join('\n');
    const html = c.renderMarkdown(A('Lit a.js') + A('Lit b.js') + 'Voici ma réponse.' + A('Veut modifier a.js'));
    assert.equal((html.match(/<ul class="journal"/g) || []).length, 2, 'deux journaux séparés par le texte');
    assert.match(html, /<ul class="journal"><li class="journal__ligne journal__ligne--lecture">.*a\.js.*<\/li><li class="journal__ligne journal__ligne--lecture">.*b\.js.*<\/li><\/ul>/s);
    assert.match(html, /<p>Voici ma réponse\.<\/p>/);
    assert.doesNotMatch(html, /[\uE000-\uE003]/, 'aucun repère invisible ne reste');
});

test('journal des actions : ses repères invisibles sont différents de ceux des maths', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'interface', 'markdown.js'), 'utf8');
    const maths = fs.readFileSync(path.join(__dirname, '..', 'interface', 'maths.js'), 'utf8');
    const car = (texte, nom) => { const m = texte.match(new RegExp(`const ${nom} = "([^"]+)"`)); return JSON.parse(`"${m[1]}"`); };
    const journal = [car(src, 'DEBUT_JOURNAL'), car(src, 'FIN_JOURNAL')];
    for (const c of [car(maths, 'DEBUT_MATHS'), car(maths, 'FIN_MATHS')]) assert.ok(!journal.includes(c));
});

test('affichage façon OpenCode : aperçus des outils et réflexion du modèle arrivent jusqu à la réponse', () => {
    const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const main = lire('main.js');
    assert.match(main, /resultatOutil: \(name, result\) => \{ const apercu = apercuResultat\(name, \{\}, result\); if \(apercu\) envoiChat\('chat-detail', \{ name, apercu \}\); \}/);
    assert.match(main, /onReflexion: \(text\) => envoiChat\('chat-reflexion', \{ text \}\)/);
    assert.match(lire('principal/envoi.js'), /if \(!options\.chantier\) options\.onReflexion\?\.\(data\.message\.thinking\);/);
    const renderer = lire('renderer.js');
    assert.match(renderer, /enrichirJournal\(flux\.el, flux\.etapes\);\n\s+afficherReflexion\(flux, termine\);/);
    assert.match(renderer, /window\.api\.onDetail\(/);
    assert.match(renderer, /window\.api\.onReflexion\(/);
    assert.match(renderer, /if \(message\?\.apercus\) enrichirJournal\(bulle, message\.apercus\.map/, 'une discussion rouverte garde ses lignes dépliables');
    const style = lire('style.css');
    assert.match(style, /\.journal__details > summary::after \{ content: "›";/);
    assert.match(style, /\.reflexion > summary\.is-en-cours::before/);
});
