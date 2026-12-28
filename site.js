// Shared by index.html and recommendations.html. Load after movies.js.

// Edit mode is opened with ?edit in the address. Edits stay in this browser's
// localStorage until they are exported to movies.js and pushed.
const EDIT_MODE = new URLSearchParams(window.location.search).has('edit');

const EDIT_KEYS = ['customMovies', 'deletedRecommended', 'deletedFromArchive', 'recommendedOrder', 'libraryOrder'];

function readEdits(key) {
    return JSON.parse(localStorage.getItem(key) || '[]');
}

function sortByIds(list, ids) {
    const rank = m => ids.includes(m.id) ? ids.indexOf(m.id) : ids.length;
    return [...list].sort((a, b) => rank(a) - rank(b));
}

// Every film in Library order, with this browser's edits applied in edit mode.
function loadLibrary() {
    const films = window.HER_GAZE_MOVIES || [];
    if (!EDIT_MODE) return [...films];

    const edits = new Map(readEdits('customMovies').map(m => [m.id, m]));
    const existing = new Set(films.map(m => m.id));
    const added = [...edits.values()].filter(m => !existing.has(m.id));
    const removed = readEdits('deletedFromArchive');

    const merged = [...added, ...films.map(m => ({ ...m, ...edits.get(m.id) }))]
        .filter(m => !removed.includes(m.id));
    return sortByIds(merged, readEdits('libraryOrder'));
}

// The same films in homepage order.
function loadHomepage() {
    const last = Number.MAX_SAFE_INTEGER;
    const films = loadLibrary().sort((a, b) => (a.homeOrder ?? last) - (b.homeOrder ?? last));
    if (!EDIT_MODE) return films;

    const hidden = readEdits('deletedRecommended');
    return sortByIds(films.filter(m => !hidden.includes(m.id)), readEdits('recommendedOrder'));
}

function exportMovies() {
    const homepage = loadHomepage().filter(m => m.isRecommended).map(m => m.id);
    const films = loadLibrary().map(({ homeOrder, ...m }) => {
        const position = homepage.indexOf(m.id);
        return position === -1
            ? { ...m, isRecommended: false }
            : { ...m, isRecommended: true, homeOrder: position };
    });

    const code = `window.HER_GAZE_MOVIES = ${JSON.stringify(films, null, 4)};\n`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    link.download = 'movies.js';
    link.click();
    URL.revokeObjectURL(link.href);
}

function discardEdits() {
    if (!confirm('Discard every edit saved in this browser?')) return;
    EDIT_KEYS.forEach(key => localStorage.removeItem(key));
    window.location.reload();
}

function setMenuOpen(open) {
    document.querySelector('header').classList.toggle('menu-open', open);
    document.querySelector('.menu-toggle').setAttribute('aria-expanded', open);
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.menu-toggle').addEventListener('click', () => {
        setMenuOpen(!document.querySelector('header').classList.contains('menu-open'));
    });
    document.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => setMenuOpen(false)));

    // Stay in edit mode when moving between the two pages.
    if (EDIT_MODE) {
        document.querySelectorAll('a[href*=".html"]').forEach(a => {
            a.setAttribute('href', a.getAttribute('href').replace('.html', '.html?edit'));
        });
    }
});
