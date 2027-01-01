// Shared by index.html, recommendations.html and add.html. Load after movies.js.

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

// --- Themes ---

// `words` also match tags typed by hand in Airtable, such as "Maternal Bonds".
const THEMES = {
    theme_holiday: { name: 'A Christmas of Her Own', words: ['holiday', 'christmas'] },
    theme_special: { name: 'Maternal Bonds', words: ['special', 'maternal', 'mother'] },
    theme_unruly: { name: 'The Unruly Woman', words: ['unruly', 'rebel'] },
    theme_domestic: { name: 'Domestic Battlegrounds', words: ['domestic', 'home'] },
    theme_body: { name: 'Reclaiming the Body', words: ['body', 'landscape'] }
};

function filmThemes(film) {
    const tags = (film.themes || []).map(t => t.toLowerCase());
    return Object.keys(THEMES).filter(key => tags.some(tag => THEMES[key].words.some(w => tag.includes(w))));
}

function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
}

function credit(m) {
    return `${m.dir.replace(/\s*\|\s*/g, ' and ')}, ${m.year}`;
}

// Poster, titles and credit, used on the homepage strip and in the Library.
function filmCardHtml(m, removeLabel) {
    const arrow = points => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="${points}"></path></svg>`;

    return `
        ${EDIT_MODE ? `
        <div class="admin-delete-btn">
            <button class="admin-btn" aria-label="${removeLabel}" title="${removeLabel}" onclick="deleteMovie(event, this.closest('[data-id]').dataset.id)">${arrow('M6 6l12 12M18 6L6 18')}</button>
        </div>
        <div class="admin-controls">
            <button class="admin-btn" aria-label="Move left" onclick="moveMovie(event, this.closest('[data-id]').dataset.id, 'left')">${arrow('M15 5l-7 7 7 7')}</button>
            <button class="admin-btn" aria-label="Move right" onclick="moveMovie(event, this.closest('[data-id]').dataset.id, 'right')">${arrow('M9 5l7 7-7 7')}</button>
        </div>` : ''}
        <button class="film-open">
            <img src="${escapeHtml(m.img)}" alt="" class="film-image" draggable="false">
            <span class="film-caption">
                <b>${escapeHtml(m.title)}</b>
                ${m.title_cn ? `<span lang="zh">${escapeHtml(m.title_cn)}</span>` : ''}
                ${escapeHtml(credit(m))}
            </span>
        </button>`;
}

// --- Motion ---
// Styles are under "Motion" in style.css. Visitors who ask their system for
// less movement, and browsers without view transitions, get plain changes.

const CALM = matchMedia('(prefers-reduced-motion: reduce)');

function within(ms, promise) {
    return Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);
}

// Dissolve from the page as it is to the page after `change`. When `from` is a
// picture and `change` returns the same picture in its new place, it travels.
// `poster` is 'in' or 'out' for a film poster going to or from the viewer.
let travelling = [];
let pointer = null;
addEventListener('pointermove', e => { pointer = e.pointerType === 'mouse' ? e : null; }, { passive: true });

// A poster rests in the tone of its section, and shows its own colours in the viewer or under the pointer.
// These two tell the travelling poster which tone it leaves and which one it arrives in.
function toneOf(picture) {
    return getComputedStyle(picture.querySelector('img') || picture).filter.replace('none', 'var(--colour)');
}

function restingTone(picture) {
    const pointed = pointer && document.elementsFromPoint(pointer.clientX, pointer.clientY).includes(picture);
    return pointed || picture.closest('a, button')?.matches(':focus-visible')
        ? 'var(--colour)' : getComputedStyle(picture).getPropertyValue('--toned');
}

function dissolve(change, from, poster = '') {
    if (!document.startViewTransition || CALM.matches || document.hidden) return void change();

    const settle = () => { travelling.forEach(p => { p.style.viewTransitionName = ''; }); travelling = []; };
    document.documentElement.dataset.poster = from ? poster : '';
    const travel = (el, name) => { el.style.viewTransitionName = name; travelling.push(el); };
    const tones = (leaving, arriving) => {
        document.documentElement.style.setProperty('--tone-from', leaving);
        document.documentElement.style.setProperty('--tone-to', arriving);
    };
    settle();
    if (from) {
        tones(toneOf(from), 'var(--colour)');
        travel(from, 'picture');
    }
    const transition = document.startViewTransition(async () => {
        settle();
        const to = await change();
        if (!from || !to) return;
        travel(to, 'picture');
        if (poster === 'out') tones('var(--colour)', restingTone(to));
        // Words written on the picture fade in on top of it, not after it has landed
        to.parentElement.querySelectorAll('[data-over]').forEach(el => travel(el, 'over-' + el.dataset.over));
    });
    dissolve.latest = transition;
    transition.ready.catch(() => {}); // A newer dissolve took over
    transition.finished.finally(() => { if (dissolve.latest === transition) settle(); });
}

// Fetch a picture that is likely to be wanted next, so its dissolve is not held up.
function preload(src) {
    new Image().src = src;
}

// The picture with this address inside `area`, if it is on screen now.
function pictureIn(area, src) {
    const img = [...area.querySelectorAll('img')].find(i => {
        const r = i.getBoundingClientRect();
        return i.src === new URL(src, location.href).href && r.width > 0
            && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    });
    return img && (img.closest('.print') || img);
}

function goTo(section, from) {
    dissolve(() => {
        setMenuOpen(false);
        section.querySelectorAll('.reveal').forEach(el => el.classList.add('is-in', 'at-once'));
        section.scrollIntoView({ behavior: 'instant' });
        keepHeader();
        section.tabIndex = -1;
        section.focus({ preventScroll: true });
        return from && pictureIn(section, from.querySelector('img').src);
    }, from);
}

// A button in the corner, once the first screen is behind you.
function offerTop() {
    const button = document.createElement('button');
    button.className = 'to-top';
    button.setAttribute('aria-label', 'Back to top');
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.5v-15M5.5 11 12 4.5l6.5 6.5"/></svg>';
    button.addEventListener('click', () => dissolve(() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        keepHeader();
        button.classList.remove('is-shown');
        document.querySelector('.logo').focus({ preventScroll: true });
    }));
    document.body.append(button);
    const update = () => button.classList.toggle('is-shown', window.scrollY > innerHeight * 0.8);
    window.addEventListener('scroll', update, { passive: true });
    update();
}

// The manifesto is read one passage at a time. After the last one, the same button goes on to the themes.
function stepManifesto() {
    const section = document.querySelector('.manifesto');
    if (!section) return;
    const passages = [...section.querySelectorAll('.passages p')];
    const [back, on] = section.querySelectorAll('[data-step]');
    let now = 0;
    const show = i => {
        now = i;
        passages.forEach((p, k) => { p.classList.toggle('is-now', k === i); p.classList.toggle('is-past', k < i); });
        back.disabled = i === 0;
        on.textContent = i === passages.length - 1 ? 'See the themes' : 'Next';
        section.querySelector('.manifesto-nav span').textContent = `${i + 1} of ${passages.length}`;
    };
    const next = () => now < passages.length - 1 ? show(now + 1) : goTo(document.getElementById('themes'));
    on.addEventListener('click', next);
    back.addEventListener('click', () => { show(now - 1); if (back.disabled) on.focus(); });
    section.querySelector('.passages').addEventListener('click', () => { if (now < passages.length - 1) next(); });
    show(0);
}

function followAnchors() {
    document.addEventListener('click', e => {
        const link = e.target.closest('a[href^="#"]');
        if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
        const section = document.getElementById(link.hash.slice(1));
        if (!section) return;
        e.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, '', link.hash);
        goTo(section, link.querySelector('.print'));
    });
}

// Parts of the page dissolve in the first time they are reached.
function watchReveals() {
    if (CALM.matches) return;
    const pictures = '.bar, .garland li, .theme > .print, .director, .strip';
    const words = '.hero h1 span, .hero-text, .manifesto h2, .passages, .manifesto-nav, .bars h2, .theme-title, .theme-text, .directors h2, .recommended h2, .recommended > p, .library-hero h1, .search, .letter-open';
    document.querySelectorAll(pictures).forEach(el => el.classList.add('reveal', 'picture'));
    document.querySelectorAll(words).forEach(el => el.classList.add('reveal'));
    document.querySelector('.hero .print img')?.classList.add('reveal', 'print-img');

    const observer = new IntersectionObserver(entries => {
        let order = 0;
        entries.forEach(({ target, isIntersecting, boundingClientRect }) => {
            const passed = boundingClientRect.bottom < 0;
            if (!isIntersecting && !passed) return;
            if (passed) target.classList.add('at-once');
            else target.style.setProperty('--delay', `${Math.min(order++ * 0.09, 0.45)}s`);
            target.classList.add('is-in');
            if (!passed) target.querySelector('.hang')?.parentElement.classList.add('is-swinging');
            observer.unobserve(target);
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}

async function typefaces() {
    const sheet = document.querySelector('link[href*="fonts.googleapis.com/css"]');
    if (sheet.media !== 'all') await new Promise(resolve => ['load', 'error'].forEach(type => sheet.addEventListener(type, resolve)));
    await Promise.all(['400 40px Imbue', '400 18px "Instrument Sans"'].map(font => document.fonts.load(font)));
}

// The header steps aside on the way down and returns on the way up.
let lastScroll = 0;

function keepHeader() {
    lastScroll = window.scrollY;
    document.querySelector('header').classList.remove('is-away');
}

function watchHeader() {
    const header = document.querySelector('header');
    const closing = document.querySelector('.closing');
    const update = () => {
        const y = window.scrollY;
        // Over the two full-screen photographs the header needs no shade
        header.classList.toggle('is-clear', y < 40 || (closing !== null && closing.getBoundingClientRect().top < 40));
        if (Math.abs(y - lastScroll) < 6) return;
        header.classList.toggle('is-away', y > lastScroll && y > 120);
        lastScroll = y;
    };
    lastScroll = window.scrollY;
    window.addEventListener('scroll', update, { passive: true });
    update();
}

// Posters fade in when they have loaded. Load events do not bubble, so listen on the way down.
['load', 'error'].forEach(type => document.addEventListener(type, e => {
    if (e.target.classList?.contains('film-image')) e.target.classList.add('is-loaded');
}, true));

// --- Viewer ---
// One full-screen dialog for films, directors and the letter.

// The main colour of a poster, taken down to the depth of the site's own ground, so
// that every film has its own room and the text stays readable in all of them.
// Resolves to null when the picture cannot be read, for example from another site.
const posterGrounds = new Map();

function posterGround(src) {
    if (!posterGrounds.has(src)) posterGrounds.set(src, readGround(src).catch(() => null));
    return posterGrounds.get(src);
}

async function readGround(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const size = 96;
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = false; // Blending would turn blue next to orange into mud
    context.drawImage(img, 0, 0, size, size);
    const { data } = context.getImageData(0, 0, size, size);

    // Sort the pixels by hue in OKLab, where equal steps look equal. The colour that covers
    // most wins, not the loudest. Greys count for nothing. Skin, wood and brown cloth count for
    // less, since on a film poster they are mostly the people and not the ground behind them.
    // The edges count for more, because the page continues from there.
    const linear = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    const step = 15;
    const bins = Array.from({ length: 360 / step }, () => ({ weight: 0, count: 0, L: 0, a: 0, b: 0 }));
    for (let i = 0; i < data.length; i += 4) {
        const [R, G, B] = [linear(data[i]), linear(data[i + 1]), linear(data[i + 2])];
        const l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0815 * B);
        const m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B);
        const s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.6300 * B);
        const L = 0.2105 * l + 0.7936 * m - 0.0041 * s;
        const a = 1.9780 * l - 2.4286 * m + 0.4506 * s;
        const b = 0.0259 * l + 0.7828 * m - 0.8087 * s;
        const chroma = Math.hypot(a, b);
        const hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
        const x = i / 4 % size, y = Math.floor(i / 4 / size);
        const edge = Math.min(x, y, size - 1 - x, size - 1 - y) < size / 8;
        const people = (hue < 85 || hue > 350) && chroma < 0.15;
        const weight = Math.max(0, Math.min(chroma, 0.05) - 0.012) * (edge ? 2.5 : 1) * (people ? 0.22 : 1);
        const bin = bins[Math.floor(hue / step) % bins.length];
        bin.weight += weight; bin.L += L * weight; bin.a += a * weight; bin.b += b * weight;
        if (chroma > 0.03) bin.count++;
    }
    const sum = (list, key) => list.reduce((total, bin) => total + bin[key], 0);
    const around = (i, reach) => bins.filter((_, j) => Math.min((i - j + bins.length) % bins.length, (j - i + bins.length) % bins.length) <= reach);
    const pull = i => sum(around(i, 1), 'weight') + sum(around(i, 2), 'weight'); // Neighbouring hues support each other
    const best = around(bins.map((_, i) => i).reduce((x, y) => pull(y) > pull(x) ? y : x), 1);

    const weight = sum(best, 'weight') || 1;
    const share = sum(best, 'count') / (size * size);
    const a = sum(best, 'a') / weight, b = sum(best, 'b') / weight;
    const strength = Math.min(Math.hypot(a, b) * 1.4, 0.09) * Math.min(1, 0.5 + share * 2);
    const hue = Math.atan2(b, a);
    return rgb(0.25 + 0.12 * sum(best, 'L') / weight, strength * Math.cos(hue), strength * Math.sin(hue));
}

// OKLab to an rgb() colour
function rgb(L, a, b) {
    const [l, m, s] = [L + 0.3963 * a + 0.2158 * b, L - 0.1056 * a - 0.0639 * b, L - 0.0895 * a - 1.2915 * b].map(v => v ** 3);
    const channels = [4.0767 * l - 3.3077 * m + 0.2310 * s, -1.2684 * l + 2.6098 * m - 0.3413 * s, -0.0042 * l - 0.7034 * m + 1.7076 * s];
    return `rgb(${channels.map(v => {
        v = Math.min(1, Math.max(0, v));
        return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
    }).join(', ')})`;
}

let viewer = null;
let viewerItems = [];
let viewerIndex = 0;

function filmItem(m) {
    const themes = filmThemes(m);
    return {
        title: m.title, titleCn: m.title_cn, meta: credit(m), text: m.desc, img: m.img,
        themes: themes.map(key => THEMES[key].name)
    };
}

function buildViewer() {
    viewer = document.createElement('dialog');
    viewer.id = 'viewer';
    viewer.className = 'viewer';
    viewer.innerHTML = `
        <button class="viewer-close" onclick="closeViewer()">Close</button>
        <div class="viewer-film">
            <img alt="">
            <div class="viewer-text">
                <h2></h2>
                <p class="viewer-cn" lang="zh"></p>
                <p class="viewer-meta"></p>
                <p class="viewer-desc"></p>
                <div class="viewer-works"></div>
                <p class="viewer-themes"></p>
                <div class="viewer-nav">
                    <button class="link" onclick="stepViewer(-1)">Previous</button>
                    <button class="link" onclick="stepViewer(1)">Next</button>
                    <span class="viewer-count" aria-live="polite"></span>
                </div>
            </div>
        </div>
        <div class="viewer-letter"></div>`;
    viewer.addEventListener('cancel', e => { e.preventDefault(); closeViewer(); });
    viewer.addEventListener('keydown', e => {
        if (viewer.dataset.mode !== 'film' || viewerItems.length < 2) return;
        if (e.key === 'ArrowRight') stepViewer(1);
        if (e.key === 'ArrowLeft') stepViewer(-1);
    });
    document.body.appendChild(viewer);
}

// Returns the picture once it is ready to be shown
function showViewerItem() {
    const item = viewerItems[viewerIndex];
    const set = (selector, text) => {
        const el = viewer.querySelector(selector);
        el.textContent = text || '';
        el.hidden = !text;
    };
    set('h2', item.title);
    viewer.querySelector('h2').classList.toggle('is-long', item.title.length > 26);
    set('.viewer-cn', item.titleCn);
    set('.viewer-meta', item.meta);
    set('.viewer-desc', item.text);
    set('.viewer-themes', (item.themes || []).join(', '));
    viewer.querySelector('.viewer-works').innerHTML = item.works || '';
    viewer.querySelector('.viewer-works').hidden = !item.works;
    viewer.querySelector('.viewer-nav').hidden = viewerItems.length < 2;
    set('.viewer-count', `${viewerIndex + 1} of ${viewerItems.length}`);
    const img = viewer.querySelector('.viewer-film img');
    img.src = item.img;
    img.alt = item.meta ? `Poster for ${item.title}` : `Portrait of ${item.title}`;
    viewer.scrollTop = 0;
    [-1, 1].forEach(by => { const next = viewerItems.at((viewerIndex + by) % viewerItems.length); next.meta ? posterGround(next.img) : preload(next.img); });

    // Directors keep the site's own ground
    let late = false;
    const painted = Promise.resolve(item.meta ? posterGround(item.img) : null).then(ground => {
        if (viewerItems[viewerIndex] !== item) return;
        const before = getComputedStyle(viewer).backgroundColor;
        paintViewer(ground);
        if (late) viewer.animate({ backgroundColor: [before, getComputedStyle(viewer).backgroundColor] }, CALM.matches ? 0 : 800);
    });
    return within(300, Promise.all([img.decode().catch(() => {}), painted])).then(() => { late = true; return img; });
}

function paintViewer(ground) {
    if (ground) viewer.style.setProperty('--ground', ground);
    else viewer.style.removeProperty('--ground');
}

function revealViewer(mode) {
    viewer.dataset.mode = mode;
    if (!viewer.open) viewer.showModal();
    viewer.scrollTop = 0;
}

function openViewer(items, index = 0) {
    if (!viewer) buildViewer();
    viewerItems = items;
    viewerIndex = index;
    dissolve(() => {
        const picture = showViewerItem();
        revealViewer('film');
        return picture;
    }, pictureIn(document.querySelector('main'), items[index].img), items[index].meta ? 'in' : '');
}

function openLetter(html) {
    if (!viewer) buildViewer();
    viewer.querySelector('.viewer-letter').innerHTML = html;
    dissolve(() => { paintViewer(null); revealViewer('letter'); });
}

function stepViewer(by) {
    viewerIndex = (viewerIndex + by + viewerItems.length) % viewerItems.length;
    dissolve(showViewerItem, viewer.querySelector('.viewer-film img'));
}

function closeViewer() {
    const film = viewer.dataset.mode === 'film';
    dissolve(() => {
        viewer.close();
        return film && pictureIn(document.querySelector('main'), viewerItems[viewerIndex].img);
    }, film && viewer.querySelector('.viewer-film img'), viewerItems[viewerIndex]?.meta ? 'out' : '');
}

// Drag a horizontal strip with the mouse, without the drag counting as a click.
function dragToScroll(strip) {
    let startX = null, startLeft = 0, moved = false;
    strip.classList.add('draggable');
    strip.addEventListener('mousedown', e => { startX = e.pageX; startLeft = strip.scrollLeft; moved = false; });
    window.addEventListener('mouseup', () => { startX = null; strip.classList.remove('dragging'); });
    window.addEventListener('mousemove', e => {
        if (startX === null) return;
        const distance = e.pageX - startX;
        if (Math.abs(distance) > 5) { moved = true; strip.classList.add('dragging'); }
        if (moved) strip.scrollLeft = startLeft - distance;
    });
    strip.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}

function setMenuOpen(open) {
    document.querySelector('header').classList.toggle('menu-open', open);
    const toggle = document.querySelector('.menu-toggle');
    toggle.setAttribute('aria-expanded', open);
    toggle.textContent = open ? 'Close' : 'Menu';
}

document.addEventListener('DOMContentLoaded', () => {
    if (!document.querySelector('.menu-toggle')) return; // The page that adds a film has no menu
    document.querySelector('.menu-toggle').addEventListener('click', () => {
        setMenuOpen(!document.querySelector('header').classList.contains('menu-open'));
    });
    document.querySelectorAll('.nav-links li').forEach((li, i) => li.style.setProperty('--i', i));
    window.addEventListener('pageshow', e => { if (e.persisted) setMenuOpen(false); });

    watchHeader();
    followAnchors();
    offerTop();
    stepManifesto();
    within(1200, typefaces()).then(() => {
        watchReveals();
        document.documentElement.classList.remove('waiting');
    });
    // Pictures further down load after the first screen, before anyone jumps to them
    window.addEventListener('load', () => document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; }));

    // Stay in edit mode when moving between the two pages.
    if (EDIT_MODE) {
        document.querySelectorAll('a[href*=".html"]').forEach(a => {
            a.setAttribute('href', a.getAttribute('href').replace('.html', '.html?edit'));
        });
    }
});
