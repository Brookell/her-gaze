// The page that adds a film, one step at a time: poster, film, place, publish.
// Uses posterGround(), dissolve(), credit() and THEMES from site.js.

const REPOSITORY = 'Brookell/her-gaze';
const LIVE = 'https://brookell.github.io/her-gaze/';
const KEY_PAGE = 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
    name: 'HER GAZE', description: 'Adds films to the site', target_name: REPOSITORY.split('/')[0], expires_in: 366, contents: 'write'
});

const STEPS = ['poster', 'film', 'place', 'publish'];
const $ = id => document.getElementById(id);
const form = $('film');
const frame = document.querySelector('.add-frame');
const picture = frame.querySelector('img');

// --- The film being added ---
// Kept in this browser until it is published, so a closed tab loses nothing.

const EMPTY = { step: 'poster', poster: '', title: '', titleCn: '', dir: '', year: '', desc: '', themes: [], onHomepage: false };
let draft = { ...EMPTY, ...JSON.parse(localStorage.getItem('filmDraft') || '{}') };

function keepDraft() {
    try { localStorage.setItem('filmDraft', JSON.stringify(draft)); } catch { /* Storage is full or switched off: the page still works */ }
}

function readFields() {
    ['title', 'titleCn', 'dir', 'year', 'desc'].forEach(id => { draft[id] = $(id).value.replace(/\s+/g, id === 'desc' ? '$&' : ' ').trim(); });
    draft.themes = [...form.querySelectorAll('[name="theme"]:checked')].map(box => box.value);
    draft.onHomepage = $('onHomepage').checked;
    keepDraft();
}

function fillFields() {
    ['title', 'titleCn', 'dir', 'year', 'desc'].forEach(id => { $(id).value = draft[id]; });
    form.querySelectorAll('[name="theme"]').forEach(box => { box.checked = draft.themes.includes(box.value); });
    $('onHomepage').checked = draft.onHomepage;
}

// The film as it is written in movies.js
function filmFromDraft() {
    const words = draft.title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) || ['film', Date.now().toString(36)];
    const id = `${words.join('_').slice(0, 60)}_${draft.year}`;
    return {
        id,
        title: draft.title,
        title_cn: draft.titleCn,
        img: `images/${id}.jpg`,
        year: Number(draft.year),
        dir: draft.dir.split(/\s*[,，、|&]\s*|\s+and\s+/).filter(Boolean).join(' | '),
        desc: draft.desc,
        themes: draft.themes,
        isRecommended: draft.onHomepage
    };
}

// The library runs from the newest film to the oldest, so the new one goes in at its year.
// On the homepage it comes first.
function withFilm(films, film) {
    const others = films.filter(m => m.id !== film.id);
    const older = others.findIndex(m => Number(m.year) < film.year);
    others.splice(older === -1 ? others.length : older, 0, film);
    if (film.isRecommended) {
        const place = m => m === film ? -1 : m.homeOrder ?? Number.MAX_SAFE_INTEGER;
        others.filter(m => m.isRecommended).sort((a, b) => place(a) - place(b)).forEach((m, i) => { m.homeOrder = i; });
    }
    return others;
}

function readFilms(code) {
    const films = JSON.parse(code.slice(code.indexOf('['), code.lastIndexOf(']') + 1));
    if (!films.length || !films.every(m => m.id && m.title)) throw new Error('movies.js is not a list of films');
    return films;
}

function writeFilms(films) {
    return `window.HER_GAZE_MOVIES = ${JSON.stringify(films, null, 4)};\n`;
}

// --- Moving between the steps ---

function setPoster() {
    picture.hidden = !draft.poster;
    if (draft.poster) picture.src = draft.poster;
    else picture.removeAttribute('src');
    frame.classList.toggle('is-filled', !!draft.poster);
    $('posterActions').hidden = !draft.poster;
}

// The furthest step that everything before it is ready for
function furthest() {
    if (!draft.poster) return 0;
    return Object.keys(problems()).length ? 1 : 3;
}

async function draw(view = 'ready') {
    const step = STEPS.indexOf(draft.step);
    setPoster();
    form.querySelectorAll('[data-step]').forEach(el => { el.hidden = el.dataset.step !== draft.step; });
    form.querySelectorAll('[data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });
    document.querySelectorAll('.add-steps button').forEach((button, i) => {
        button.disabled = view === 'done' || i > furthest();
        if (i === step) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
    });
    Object.assign(document.body.dataset, { step: draft.step, view });
    document.querySelectorAll('#film textarea').forEach(fitText);
    if (draft.step === 'publish') showFilm();
    window.scrollTo({ top: 0, behavior: 'instant' });

    const ground = draft.poster && await within(400, Promise.all([posterGround(draft.poster), picture.decode().catch(() => {})]).then(([colour]) => colour));
    if (ground) document.documentElement.style.setProperty('--ground', ground);
    else document.documentElement.style.removeProperty('--ground');
}

function go(step, view) {
    readFields();
    draft.step = STEPS[Math.min(STEPS.indexOf(step), furthest())];
    keepDraft();
    dissolve(async () => {
        await draw(view);
        // Start where there is something to do. On a phone that would throw the keyboard up unasked.
        const next = form.querySelector(`[data-step="${draft.step}"] :is(${view === 'connect' ? '#key' : 'textarea, input:not([type="checkbox"])'}):not([hidden] *)`);
        if (next && !next.value && matchMedia('(pointer: fine)').matches) next.focus({ preventScroll: true });
        else document.querySelector('.add-steps [aria-current]').focus({ preventScroll: true });
    });
}

function showFilm() {
    const film = filmFromDraft();
    $('showTitle').textContent = film.title;
    $('showTitle').classList.toggle('is-long', film.title.length > 26);
    $('showTitleCn').textContent = film.title_cn;
    $('showCredit').textContent = credit(film);
    $('showDesc').textContent = film.desc;
    $('showPlaces').textContent = '会出现在：' + ['片库', ...film.themes.map(key => THEMES[key].name), ...(film.isRecommended ? ['首页推荐'] : [])].join('、');
    ['showTitleCn', 'showDesc'].forEach(id => { $(id).hidden = !$(id).textContent; });
    $('forgetKey').hidden = !key();
}

// --- Step 1: the poster ---

async function readPoster(file) {
    const note = $('posterNote');
    note.textContent = '';
    let image;
    try {
        image = await createImageBitmap(file);
    } catch {
        draft.step = 'poster';
        await draw();
        note.textContent = '这张图打不开，换成 JPG 或 PNG 再试一次。';
        return;
    }
    // Large enough for a full screen, small enough to load at once
    const scale = Math.min(1, 1080 / image.width);
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const first = !draft.poster;
    draft.poster = canvas.toDataURL('image/jpeg', 0.86);
    const doubts = [
        image.width > image.height * 0.9 && '这张图不是竖的，在片库里两边会被裁掉。',
        image.width < 500 && `这张图只有 ${image.width} 像素宽，放大后会有点模糊。`
    ].filter(Boolean);
    note.textContent = doubts.length ? doubts.join('') + '可以换一张，也可以继续。' : '';
    if (doubts.length) go('poster');
    else go(first || draft.step === 'poster' ? 'film' : draft.step);
}

function takeFile(files, isDrop) {
    const file = [...files].find(f => f.type.startsWith('image/')) || files[0];
    if (file) readPoster(file);
    else if (isDrop) $('posterNote').textContent = '网页里的图不能直接拖过来。右键复制图片，再回到这里粘贴。';
}

$('posterFile').addEventListener('change', e => { takeFile(e.target.files); e.target.value = ''; });
addEventListener('paste', e => { if (e.clipboardData.files.length && !published()) { e.preventDefault(); takeFile(e.clipboardData.files); } });
addEventListener('dragover', e => { e.preventDefault(); frame.classList.toggle('is-over', !published()); });
addEventListener('dragleave', e => { if (!e.relatedTarget) frame.classList.remove('is-over'); });
addEventListener('drop', e => {
    e.preventDefault();
    frame.classList.remove('is-over');
    if (!published()) takeFile(e.dataTransfer.files, true);
});

// --- Step 2: the film ---

function problems() {
    const found = {};
    const year = Number(draft.year);
    if (!draft.title) found.title = '还没有写片名';
    if (!draft.dir) found.dir = '还没有写导演';
    if (!/^\d{4}$/.test(draft.year) || year < 1888 || year > new Date().getFullYear() + 5) found.year = '写四位数字，比如 2022';
    const same = (window.HER_GAZE_MOVIES || []).find(m => searchable(m.title) === searchable(draft.title) && Number(m.year) === year);
    if (same) found.title = '片库里已经有这部电影了';
    return found;
}

function searchable(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function showProblems(found) {
    ['title', 'dir', 'year'].forEach(id => {
        $(id + 'Error').textContent = found[id] || '';
        $(id).setAttribute('aria-invalid', !!found[id]);
    });
}

// A text box as tall as its text
function fitText(box) {
    box.style.height = 'auto';
    if (box.scrollHeight) box.style.height = box.scrollHeight + 'px';
}

form.addEventListener('input', e => {
    if (e.target.id === 'key') return;
    if (e.target.matches('textarea')) fitText(e.target);
    readFields();
    const error = $(e.target.id + 'Error');
    if (error?.textContent && !problems()[e.target.id]) { error.textContent = ''; e.target.removeAttribute('aria-invalid'); }
    if (e.target.id === 'title') { clearTimeout(looking); looking = setTimeout(lookUp, 600); }
    document.querySelectorAll('.add-steps button').forEach((button, i) => { button.disabled = i > furthest(); });
});

// Enter goes on to the next field. In the description it starts a new line.
form.querySelector('[data-step="film"]').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.target.id === 'desc' || !e.target.matches('input, textarea')) return;
    e.preventDefault();
    const fields = ['title', 'titleCn', 'dir', 'year', 'desc'];
    $(fields[fields.indexOf(e.target.id) + 1]).focus();
});

// The list lies over the fields below it, so it goes away with Escape or a click elsewhere
addEventListener('keydown', e => { if (e.key === 'Escape') $('found').replaceChildren(); });
addEventListener('pointerdown', e => { if (!e.target.closest('.add-lookup')) $('found').replaceChildren(); });
$('titleCn').addEventListener('focus', () => $('found').replaceChildren());

// --- Looking a film up ---
// Wikidata knows the director, the year and the Chinese title of most films.
// It only offers help: when it does not answer, the fields are filled in by hand.

let looking;

async function wikidata(query) {
    const response = await fetch('https://www.wikidata.org/w/api.php?' + new URLSearchParams({ format: 'json', origin: '*', ...query }), { signal: AbortSignal.timeout(6000) });
    return response.json();
}

async function lookUp() {
    const title = draft.title;
    if (title.length < 2) return $('found').replaceChildren();
    const language = /\p{Script=Han}/u.test(title) ? 'zh' : 'en';
    const answer = await wikidata({ action: 'wbsearchentities', search: title, language, uselang: language, type: 'item', limit: 20 }).catch(() => null);
    if (title !== draft.title) return;
    const films = (answer?.search || []).filter(item => /\bfilm\b|movie|电影|電影|影片/i.test(item.description || '') && !/soundtrack|album|series|festival|company|原声|专辑|系列|电影节|公司/i.test(item.description));
    $('found').replaceChildren(...films.slice(0, 3).map(item => {
        const row = document.createElement('li');
        const button = Object.assign(document.createElement('button'), { type: 'button' });
        button.append(Object.assign(document.createElement('b'), { textContent: item.label }), Object.assign(document.createElement('span'), { textContent: item.description }));
        button.addEventListener('click', () => useFound(item.id));
        row.append(button);
        return row;
    }));
}

async function useFound(id) {
    $('found').replaceChildren();
    const entity = (await wikidata({ action: 'wbgetentities', ids: id, props: 'labels|claims', languages: 'en|zh-cn|zh-hans|zh' }).catch(() => null))?.entities?.[id];
    if (!entity) return;
    const values = property => (entity.claims[property] || []).map(claim => claim.mainsnak.datavalue?.value).filter(Boolean);
    const label = (labels, ...languages) => languages.map(language => labels?.[language]?.value).find(Boolean);

    const directors = values('P57').map(person => person.id);
    const people = directors.length ? (await wikidata({ action: 'wbgetentities', ids: directors.join('|'), props: 'labels', languages: 'en|mul' }).catch(() => null))?.entities : null;
    const facts = {
        title: label(entity.labels, 'en', 'mul'),
        titleCn: label(entity.labels, 'zh-cn', 'zh-hans', 'zh'),
        dir: people && directors.map(person => label(people[person]?.labels, 'en', 'mul')).filter(Boolean).join(', '),
        year: values('P577').map(date => date.time.slice(1, 5)).sort()[0]
    };
    Object.entries(facts).forEach(([field, value]) => { if (value) $(field).value = value; });
    readFields();
    showProblems({});
    fitText($('title'));
    $('desc').focus();
}

// --- Step 4: publishing ---

let keyForNow = '';
const key = () => keyForNow || localStorage.getItem('githubKey') || '';
const published = () => !form.querySelector('[data-view="done"]').hidden;

async function github(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/${path}`, {
        method, cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${key()}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
    if (!response.ok) throw Object.assign(new Error(`GitHub answered ${response.status}`), { status: response.status });
    return response.json();
}

// The poster and movies.js go up together in one commit, on top of the newest version of the site
async function publish(film) {
    const parent = (await github('git/ref/heads/main')).object.sha;
    const { tree } = await github(`git/commits/${parent}`);
    const file = await github(`contents/movies.js?ref=${parent}`);
    const code = new TextDecoder().decode(Uint8Array.from(atob(file.content.replace(/\s/g, '')), c => c.charCodeAt(0)));
    const films = withFilm(readFilms(code), film);

    const poster = await github('git/blobs', { encoding: 'base64', content: draft.poster.split(',')[1] });
    const next = await github('git/trees', {
        base_tree: tree.sha,
        tree: [
            { path: film.img, mode: '100644', type: 'blob', sha: poster.sha },
            { path: 'movies.js', mode: '100644', type: 'blob', content: writeFilms(films) }
        ]
    });
    const commit = await github('git/commits', { message: `Add ${film.title} (${film.year})`, tree: next.sha, parents: [parent] });
    await github('git/refs/heads/main', { sha: commit.sha, force: false }, 'PATCH');
}

async function publishNow(button) {
    const film = filmFromDraft(), label = button.textContent;
    $('publishError').textContent = $('keyError').textContent = '';
    button.disabled = true;
    button.textContent = '正在发布…';
    try {
        // Someone else's change can land in between. Then start again from the new version.
        await publish(film).catch(problem => { if (![409, 422].includes(problem.status)) throw problem; return publish(film); });
        finish(film);
    } catch (problem) {
        console.warn(problem.message);
        const locked = { 401: '这把钥匙无效或已经过期，换一把新的。', 403: '这把钥匙不能修改网站。重新生成时记得选 her-gaze。', 404: '这把钥匙看不到 her-gaze。重新生成时记得选它。' }[problem.status];
        if (locked) forgetKey();
        // A key that works is kept, so the next try starts from the film again
        go('publish', locked ? 'connect' : 'ready');
        $(locked ? 'keyError' : 'publishError').textContent = locked
            || (problem.status ? 'GitHub 暂时没有收下，过一会儿再试。内容都还在。'
                : problem.name === 'TypeError' ? '连不上 GitHub，检查网络后再试。内容都还在。'
                    : '读不出网站现在的电影列表，所以什么都没有改动。');
    }
    button.disabled = false;
    button.textContent = label;
}

function forgetKey() {
    keyForNow = '';
    localStorage.removeItem('githubKey');
}

function finish(film) {
    localStorage.removeItem('filmDraft');
    const name = `《${film.title_cn || film.title}》`;
    $('doneText').textContent = `网站正在更新，一两分钟后就能看到${name}。现在可以关掉这个页面。`;
    dissolve(async () => { await draw('done'); $('another').focus({ preventScroll: true }); });
    waitForSite(film, name);
}

// Look at the public site until the film is there
async function waitForSite(film, name) {
    const until = Date.now() + 10 * 60 * 1000;
    while (Date.now() < until) {
        await new Promise(resolve => setTimeout(resolve, 6000));
        const code = await fetch(`${LIVE}movies.js?${Date.now()}`, { cache: 'no-store' }).then(r => r.text()).catch(() => '');
        if (!code.includes(`"id": ${JSON.stringify(film.id)}`)) continue;
        await fetch('movies.js', { cache: 'reload' }).catch(() => {}); // So this browser shows it too
        $('doneText').textContent = `${name}已经上线，所有人都能看到了。`;
        return;
    }
    $('doneText').textContent = '文件已经交给 GitHub，但网站还没有更新。过一会儿再去看看。';
}

function save(name, blob) {
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

$('savePoster').addEventListener('click', () => {
    const bytes = Uint8Array.from(atob(draft.poster.split(',')[1]), c => c.charCodeAt(0));
    save(filmFromDraft().img.split('/').pop(), new Blob([bytes], { type: 'image/jpeg' }));
});
$('saveMovies').addEventListener('click', async () => {
    $('byHandError').textContent = '';
    try {
        // The public copy, since this page may be older than the site
        const code = await fetch(`${LIVE}movies.js?${Date.now()}`, { cache: 'no-store' }).then(r => r.text());
        save('movies.js', new Blob([writeFilms(withFilm(readFilms(code), filmFromDraft()))], { type: 'text/javascript' }));
    } catch {
        $('byHandError').textContent = '读不到网站现在的电影列表，检查网络后再试。';
    }
});
$('byHandDone').addEventListener('click', () => finish(filmFromDraft()));

// --- Buttons ---

document.addEventListener('click', e => {
    const step = e.target.closest('[data-go]'), view = e.target.closest('[data-view-go]');
    if (step && step.dataset.go !== draft.step) go(step.dataset.go);
    else if (step && draft.step === 'publish') go('publish');
    if (view) go('publish', view.dataset.viewGo);
});

form.addEventListener('submit', e => {
    e.preventDefault();
    readFields();
    if (draft.step === 'film') {
        const found = problems();
        showProblems(found);
        const first = ['title', 'dir', 'year'].find(id => found[id]);
        if (first) $(first).focus();
        else go('place');
    } else if (draft.step === 'place') {
        go('publish');
    } else if (draft.step === 'publish' && !form.querySelector('[data-view="ready"]').hidden) {
        if (key()) publishNow($('publishButton'));
        else go('publish', 'connect');
    } else if (draft.step === 'publish' && !form.querySelector('[data-view="connect"]').hidden) {
        keyForNow = $('key').value.trim();
        if (!keyForNow) { $('keyError').textContent = '先把钥匙粘贴到上面'; $('key').focus(); return; }
        if ($('rememberKey').checked) localStorage.setItem('githubKey', keyForNow);
        $('key').value = '';
        publishNow(e.submitter || form.querySelector('[data-view="connect"] .add-go'));
    }
});

$('keyPage').href = KEY_PAGE;
$('forgetKey').addEventListener('click', () => { forgetKey(); $('forgetKey').hidden = true; });

function startOver() {
    draft = { ...EMPTY };
    fillFields();
    showProblems({});
    $('posterNote').textContent = '';
    $('found').replaceChildren();
    keepDraft();
    dissolve(() => draw());
}
$('startOver').addEventListener('click', startOver);
$('another').addEventListener('click', () => location.reload()); // With the list of films as it is now

// What scrolls under the header melts away, see style.css
addEventListener('scroll', () => document.querySelector('header').classList.toggle('is-clear', scrollY < 8), { passive: true });

// --- Opening ---

// Loaded without blocking, so the page still opens where Google Fonts is slow
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Imbue:opsz@10..100&family=Instrument+Sans&display=swap' }));
fillFields();
draft.step = STEPS[Math.min(STEPS.indexOf(draft.step), furthest())];
draw().then(() => document.fonts?.ready).then(() => form.querySelectorAll('textarea').forEach(fitText));
