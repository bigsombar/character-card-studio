// Ten prototype renderers. Each returns { update(state), done() } and owns its own DOM.
import { CARD, FILES, formatBytes, formatEta } from './sim.js';

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[c]));

export function statusOf(row) {
    if (!row.started) return 'queued';
    if (!row.done) return 'active';
    return row.failed ? 'failed' : 'done';
}

const CHECK = '<svg class="tick" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.4 8.4l3 3 6.2-6.8"/></svg>';
const WARN = '<svg class="warnglyph" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 2.6 14 13H2L8 2.6Z"/><path d="M8 6.4v3.2M8 11.4v.2"/></svg>';
const SHIELD = '<svg class="shield" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 13.2 4v4.1c0 3.1-2.2 5.6-5.2 6.1-3-.5-5.2-3-5.2-6.1V4L8 1.8Z"/><path d="M5.8 7.9l1.6 1.6 2.9-3.1"/></svg>';
const PHOTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4 16.5 9 12l3.5 3 2.5-2 5 4.5"/></svg>';
const CHEV = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6.5 8 9.5l3-3"/></svg>';
const ARROW = '<svg views="16" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';

function pathHtml(path) {
    const index = path.lastIndexOf('/');
    if (index < 0) return `<span>${esc(path)}</span>`;
    return `<span class="frow__dir">${esc(path.slice(0, index + 1))}</span>${esc(path.slice(index + 1))}`;
}
const baseName = (path) => path.slice(path.lastIndexOf('/') + 1);

// The row list used by the checklist variants: card.json first, then the 24 assets.
const LIST_FILES = [
    { id: 'card', path: 'card.json', bytes: 44486, kind: 'json', detail: 'CCv3 upcast · lorebook 19 entries' },
    ...FILES,
];

export function extOf(path) {
    const name = baseName(path);
    const dot = name.lastIndexOf('.');
    return dot < 0 ? 'bin' : name.slice(dot + 1).toUpperCase();
}

function ring(size = 112) {
    return `<div class="ring" style="--size:${size}px;--p:0">
        <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle class="track" cx="50" cy="50" r="46" stroke-width="4.5"/>
            <circle class="arc" cx="50" cy="50" r="46" stroke-width="4.5"/>
        </svg>
        <span class="ring__value">0<small>%</small></span>
    </div>`;
}

function smallRing() {
    return `<span class="pill__ring" style="--p:0"><svg viewBox="0 0 32 32" aria-hidden="true">
        <circle class="track" cx="16" cy="16" r="12.5" stroke-width="3"/>
        <circle class="arc" cx="16" cy="16" r="12.5" stroke-width="3"/>
    </svg></span>`;
}

function setBar(el, progress, { done = false } = {}) {
    if (!el) return;
    el.style.setProperty('--p', Math.max(0, Math.min(1, progress)).toFixed(4));
    el.classList.toggle('is-done', done);
}

function keepVisible(list, el, rowHeight = 34) {
    if (!list || !el) return;
    const top = el.offsetTop;
    const bottom = top + rowHeight;
    // Row offsets are whole multiples of the row height, so snapping to them never leaves a
    // half-cut row at the top of the dialog.
    if (bottom > list.scrollTop + list.clientHeight || top < list.scrollTop) {
        list.scrollTop = Math.max(0, top - rowHeight);
    }
}

/** Row refs for the plain list variants (D1, M1, M3). */
function mountRows(list, rows, { compact = false } = {}) {
    list.innerHTML = rows.map((row) => {
        const ext = extOf(row.path);
        if (compact) {
            return `<li class="mrow" data-id="${row.id}">
                <div class="mrow__inner">
                    <span class="mrow__name" title="${esc(row.path)}"><em>${esc(ext)}</em> ${esc(baseName(row.path))}</span>
                    <span class="mrow__state"><span class="dot"></span></span>
                    <span class="mrow__bar"><i></i></span>
                </div>
            </li>`;
        }
        return `<li class="frow" data-id="${row.id}">
            <div class="frow__inner">
                <span class="frow__ext">${esc(ext)}</span>
                <span class="frow__name" title="${esc(row.path)}">${pathHtml(row.path)}</span>
                <span class="frow__size">${formatBytes(row.bytes)}</span>
                <span class="frow__state"><span class="dot"></span></span>
                <span class="frow__bar"><i></i></span>
            </div>
        </li>`;
    }).join('');

    const refs = new Map();
    for (const el of list.children) {
        refs.set(el.dataset.id, {
            el,
            name: el.querySelector(compact ? '.mrow__name' : '.frow__name'),
            state: el.querySelector(compact ? '.mrow__state' : '.frow__state'),
            bar: el.querySelector(compact ? '.mrow__bar i' : '.frow__bar i'),
            track: el.querySelector(compact ? '.mrow__bar' : '.frow__bar'),
            status: 'queued',
            exited: false,
            timer: 0,
        });
    }
    return refs;
}

function paintRows(refs, rows, { animate = true, onExit = null } = {}) {
    let active = null;
    for (const row of rows) {
        const ref = refs.get(row.id);
        if (!ref) continue;
        const status = statusOf(row);

        if (status !== ref.status) {
            ref.el.classList.remove('is-queued', 'is-active', 'is-done', 'is-failed');
            ref.el.classList.add(`is-${status}`);
            if (status === 'queued') ref.state.innerHTML = '<span class="dot"></span>';
            else if (status === 'active') ref.state.innerHTML = '<span class="spin"></span>';
            else if (status === 'failed') ref.state.innerHTML = WARN;
            else ref.state.innerHTML = CHECK;
            ref.status = status;
        }

        if (ref.bar) ref.bar.style.setProperty('--p', Math.max(0, Math.min(1, row.progress)).toFixed(4));
        if (ref.track) ref.track.classList.toggle('is-failed', status === 'failed');

        if (status === 'active') active = ref.el;

        if ((status === 'done' || status === 'failed') && !ref.exited && animate) {
            ref.exited = true;
            const delay = status === 'failed' ? 1500 : 320;
            ref.timer = window.setTimeout(() => {
                ref.el.classList.add('is-leaving');
                if (onExit) onExit(row);
            }, delay);
        }
    }
    return active;
}

/* ======================================================================= D1 */

function viewD1(host) {
    host.innerHTML = `<div class="scrim scrim--blur"></div>
    <section class="panel panel--d1" role="dialog" aria-modal="true" aria-labelledby="d1-title" aria-describedby="d1-sub">
        <header class="d1__head">
            <p class="overline">Importing · CHARX archive</p>
            <h2 class="ptitle" id="d1-title">${esc(CARD.archive)}</h2>
            <p class="psub" id="d1-sub">${formatBytes(CARD.bytes)} · ${CARD.files} files · every asset is validated before it reaches your card</p>
            <div class="d1__stats">
                <span class="counter"><b class="js-count">0</b> of ${CARD.files} files</span>
                <span class="mono js-pct" style="color:#b3b3b3;font-size:11px">0%</span>
            </div>
            <div class="obar d1__bar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
            <div class="d1__meta">
                <span class="js-phase">Reading archive</span>
                <span class="mono js-bytes">0 of 36.3 MB</span>
            </div>
            <div class="d1__donebar" hidden>
                <span class="chip chip--done js-donechip">0 completed</span>
                <span class="chip chip--fail js-failchip" hidden>0 skipped</span>
                <button class="js-logbutton" type="button">View log</button>
            </div>
        </header>
        <ul class="files d1__list js-list" role="list" aria-label="Files"></ul>
        <div class="d1__donelist js-donelist" aria-label="Completed files"></div>
        <footer class="d1__foot">
            ${SHIELD}
            <p>CRC-32, zip-slip and size limits are checked per entry. Keep this tab open; closing it stops the import.</p>
            <span class="mono js-eta" style="color:#9a9a9a;font-size:10px">about 7 s left</span>
        </footer>
        <p class="sr-only" role="status" aria-live="polite"></p>
    </section>`;

    const list = host.querySelector('.js-list');
    const refs = mountRows(list, LIST_FILES.map((file) => ({ ...file, started: false, done: false, progress: 0 })));
    const overall = host.querySelector('.js-overall');
    const donebar = host.querySelector('.d1__donebar');
    const donelist = host.querySelector('.d1__donelist');
    const live = host.querySelector('[role="status"]');
    const completed = [];
    let skipped = 0;
    let lastAnnounced = 0;
    let lastActive = null;
    let logOpen = false;

    host.querySelector('.js-logbutton').addEventListener('click', (event) => {
        logOpen = !logOpen;
        donelist.classList.toggle('is-open', logOpen);
        event.currentTarget.textContent = logOpen ? 'Hide log' : 'View log';
    });

    return {
        update(state) {
            setBar(overall, state.overall, { done: state.overall >= 1 });
            overall.setAttribute('aria-valuenow', String(Math.round(state.overall * 100)));
            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-pct').textContent = `${Math.round(state.overall * 100)}%`;
            host.querySelector('.js-phase').textContent = state.activePhase.label;
            host.querySelector('.js-bytes').textContent = `${(state.bytesDone / 1048576).toFixed(1)} of ${(state.bytesTotal / 1048576).toFixed(1)} MB`;
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'finishing…' : formatEta(state.etaMs);

            const active = paintRows(refs, state.rows, {
                onExit: (row) => {
                    window.setTimeout(() => keepVisible(list, lastActive, 34), 280);
                    completed.push(row.path);
                    if (row.failed) skipped += 1;
                    donelist.insertAdjacentHTML('afterbegin', `<div>${row.failed ? WARN : CHECK}${esc(row.path)}</div>`);
                    donebar.hidden = false;
                    host.querySelector('.js-donechip').textContent = `Log · ${completed.length} files`;
                    if (skipped > 0) {
                        const chip = host.querySelector('.js-failchip');
                        chip.hidden = false;
                        chip.textContent = `${skipped} skipped`;
                    }
                },
            });
            lastActive = active;
            keepVisible(list, active, 34);

            if (completed.length >= 2) {
                donebar.hidden = false;
                host.querySelector('.js-donechip').textContent = `Log · ${completed.length} files`;
            }

            const milestone = Math.floor(state.completed / 4) * 4;
            if (milestone > lastAnnounced && !state.finished) {
                lastAnnounced = milestone;
                live.textContent = `${state.completed} of ${state.total} files imported`;
            }
        },
    };
}

/* ======================================================================= D2 */

const D2_STEPS = [
    { key: 'read', label: 'Read archive', meta: '25 entries' },
    { key: 'card', label: 'Parse card', meta: 'card.json · 43 KB' },
    { key: 'validate', label: 'Validate', meta: 'CRCs · paths · limits' },
    { key: 'assets', label: 'Write assets', meta: '24 files · 36.3 MB' },
    { key: 'finalize', label: 'Finish', meta: 'thumbnails · IndexedDB' },
];

function viewD2(host) {
    host.innerHTML = `<div class="scrim scrim--blur"></div>
    <section class="panel panel--d2" role="dialog" aria-modal="true" aria-labelledby="d2-title">
        <header class="d2__head">
            <div class="grow">
                <p class="overline">Importing · CHARX archive</p>
                <h2 class="ptitle" id="d2-title">${esc(CARD.archive)}</h2>
                <p class="psub">${formatBytes(CARD.bytes)} · 24 embedded assets</p>
                <div class="d2__barline">
                    <div class="obar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
                    <span class="mono js-pct">0%</span>
                </div>
            </div>
            <span class="d2__eta js-eta">about 7 s left</span>
        </header>
        <div class="d2__body">
            <aside class="d2__steps" aria-label="Stages">
                ${D2_STEPS.map((step) => `<div class="step js-step" data-key="${step.key}">
                    <span class="step__dot"></span>
                    <span><span class="step__label">${step.label}</span><span class="step__meta">${step.meta}</span></span>
                </div>`).join('')}
            </aside>
            <div class="d2__now">
                <div class="nowcard">
                    <div class="nowcard__top">
                        <span class="frow__ext js-ext" style="width:34px">PNG</span>
                        <span class="nowcard__name js-name">—</span>
                        <span class="nowcard__pct js-nowpct">0%</span>
                    </div>
                    <div class="obar js-nowbar" role="progressbar" aria-label="Current file" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
                    <div class="nowcard__sub"><span class="js-detail">Validating</span><span class="js-size">1.6 MB</span></div>
                </div>
                <div class="d2__queue js-queue"><b>Next in queue</b></div>
                <div class="d2__counts">
                    <span class="big js-count">0</span>
                    <span class="cap">files written<br><span class="mono js-bytes" style="font-size:9.5px;color:#7c7c7c">0.0 of 36.3 MB</span></span>
                    <span style="flex:1"></span>
                    <span class="chip js-currentchip">asset 0 of 24</span>
                </div>
            </div>
        </div>
        <footer class="d2__foot">${SHIELD}<span>Nothing is written to the card until the archive passes every check.</span></footer>
    </section>`;

    const steps = new Map();
    for (const el of host.querySelectorAll('.js-step')) steps.set(el.dataset.key, el);
    const queue = host.querySelector('.js-queue');
    const overall = host.querySelector('.js-nowbar');
    let lastQueueKey = '';

    return {
        update(state) {
            const phaseKey = state.activePhase?.key;
            for (const [key, el] of steps) {
                const index = D2_STEPS.findIndex((step) => step.key === key);
                const activeIndex = D2_STEPS.findIndex((step) => step.key === phaseKey);
                el.classList.toggle('is-done', index < activeIndex);
                el.classList.toggle('is-active', index === activeIndex);
            }

            const row = state.current ?? state.rows.find((item) => item.id === 'card');
            if (row) {
                host.querySelector('.js-name').textContent = row.path;
                host.querySelector('.js-ext').textContent = extOf(row.path);
                host.querySelector('.js-nowpct').textContent = `${Math.round(row.progress * 100)}%`;
                host.querySelector('.js-size').textContent = formatBytes(row.bytes);
                host.querySelector('.js-detail').textContent = row.detail ?? 'Validating';
                setBar(overall, row.progress, { done: row.done });
                overall.setAttribute('aria-valuenow', String(Math.round(row.progress * 100)));
            }

            const upcoming = state.rows.filter((item) => !item.started).slice(0, 3);
            const queueKey = upcoming.map((item) => item.id).join(',');
            if (queueKey !== lastQueueKey) {
                lastQueueKey = queueKey;
                queue.innerHTML = '<b>Next in queue</b>' + (upcoming.length
                    ? upcoming.map((item) => `<span><i>${esc(extOf(item.path))}</i>${esc(item.path)}</span>`).join('')
                    : '<span><i>—</i>last entries</span>');
            }

            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-pct').textContent = `${Math.round(state.overall * 100)}%`;
            setBar(host.querySelector('.js-overall'), state.overall, { done: state.overall >= 1 });
            host.querySelector('.js-bytes').textContent = `${(state.bytesDone / 1048576).toFixed(1)} of ${(state.bytesTotal / 1048576).toFixed(1)} MB`;
            host.querySelector('.js-currentchip').textContent = state.current && state.current.phase === 'assets'
                ? `asset ${state.completed} of 24`
                : state.activePhase?.label ?? '';
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'finishing…' : formatEta(state.etaMs);
        },
    };
}

/* ======================================================================= D3 */

function viewD3(host) {
    host.innerHTML = `<div class="scrim scrim--soft"></div>
    <section class="tray" role="region" aria-label="Import progress">
        <header class="tray__head">
            <span class="spin"></span>
            <h3>Importing card</h3>
            <span class="count js-count">0 / 25</span>
            <button class="g-btn g-btn--ghost js-hide" type="button" aria-expanded="true" aria-label="Collapse import log">Hide</button>
        </header>
        <div class="tray__log js-log" role="log" aria-live="off"></div>
        <footer class="tray__foot">
            <div class="obar obar--thin js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
            <span class="mono js-pct">0%</span>
            <span class="js-eta">about 7 s left</span>
        </footer>
    </section>`;

    const log = host.querySelector('.js-log');
    const overall = host.querySelector('.js-overall');
    const tray = host.querySelector('.tray');
    const hide = host.querySelector('.js-hide');
    const lines = new Map();
    let collapsed = false;

    hide.addEventListener('click', () => {
        collapsed = !collapsed;
        log.style.display = collapsed ? 'none' : '';
        hide.textContent = collapsed ? 'Show' : 'Hide';
        hide.setAttribute('aria-expanded', String(!collapsed));
    });

    return {
        update(state) {
            for (const row of state.rows) {
                const status = statusOf(row);
                let line = lines.get(row.id);
                if (!line && (status === 'active' || status === 'done' || status === 'failed')) {
                    const el = document.createElement('div');
                    el.className = 'logline';
                    el.innerHTML = `<span class="logline__inner"><span class="t">${(state.time / 1000).toFixed(1)}s</span><span class="n">${esc(row.path)}</span></span>`;
                    log.append(el);
                    line = { el, status: 'new', timer: 0 };
                    lines.set(row.id, line);
                    while (log.children.length > 6) log.firstElementChild.remove();
                }
                if (!line) continue;
                if (status !== line.status) {
                    if (status === 'active') {
                        line.el.classList.add('is-active');
                        line.el.querySelector('.n').textContent = row.path;
                    }
                    if (status === 'done' || status === 'failed') {
                        line.el.classList.remove('is-active');
                        line.el.classList.add(status === 'failed' ? 'is-fail' : 'is-done');
                        line.el.querySelector('.n').insertAdjacentHTML('beforebegin', status === 'failed' ? WARN : CHECK);
                        line.timer = window.setTimeout(() => line.el.classList.add('is-leaving'), 700);
                    }
                    line.status = status;
                }
            }

            setBar(overall, state.overall, { done: state.overall >= 1 });
            overall.setAttribute('aria-valuenow', String(Math.round(state.overall * 100)));
            host.querySelector('.js-count').textContent = `${state.completed} / ${state.total}`;
            host.querySelector('.js-pct').textContent = `${Math.round(state.overall * 100)}%`;
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'done' : formatEta(state.etaMs);
            tray.classList.toggle('is-done', state.overall >= 1);
        },
    };
}

/* ======================================================================= D4 */

function viewD4(host) {
    host.innerHTML = `<div class="scrim scrim--blur"></div>
    <section class="panel panel--d4" role="dialog" aria-modal="true" aria-labelledby="d4-title">
        <header class="d4__head">
            <div class="row">
                <div style="min-width:0">
                    <p class="overline">Importing · media</p>
                    <h2 class="ptitle" id="d4-title">${esc(CARD.name)}</h2>
                    <p class="psub">24 images are validated, stripped and thumbnailed before they reach the asset shelf.</p>
                </div>
                <span class="counter"><b class="js-count">0</b> of 24</span>
            </div>
            <div class="obar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
        </header>
        <div class="shelf js-shelf" role="list"></div>
        <footer class="d4__foot">
            ${SHIELD}<span class="js-phase">Reading archive</span>
            <span style="flex:1"></span>
            <span class="chip chip--fail js-failchip" hidden>0 skipped</span>
            <span class="mono js-bytes">0.0 of 36.3 MB</span>
        </footer>
    </section>`;

    const shelf = host.querySelector('.js-shelf');
    shelf.innerHTML = FILES.map((file) => `<div class="tile" role="listitem" data-id="${file.id}" title="${esc(file.path)}">
        <div class="tile__art">${PHOTO}<span class="tile__check">${CHECK}</span><span class="tile__bar"><i></i></span><span class="d4__ghost"></span></div>
        <span class="tile__name">${esc(baseName(file.path).replace(/\.png$/, ''))}</span>
    </div>`).join('');

    const refs = new Map();
    for (const el of shelf.children) {
        refs.set(el.dataset.id, {
            el,
            status: 'queued',
            bar: el.querySelector('.tile__bar i'),
            done: false,
        });
    }
    const overall = host.querySelector('.js-overall');

    return {
        update(state) {
            for (const row of state.rows) {
                if (row.id === 'archive' || row.id === 'card') continue;
                const ref = refs.get(row.id);
                if (!ref) continue;
                const status = statusOf(row);
                if (status !== ref.status) {
                    ref.el.classList.remove('is-queued', 'is-active', 'is-done', 'is-failed');
                    ref.el.classList.add(`is-${status}`);
                    ref.status = status;
                    if ((status === 'done' || status === 'failed') && !ref.done) {
                        ref.done = true;
                        window.setTimeout(() => {
                            ref.el.classList.add('is-leaving');
                            window.setTimeout(() => {
                                ref.el.classList.remove('is-leaving');
                                ref.el.classList.add('is-ghost');
                            }, 240);
                        }, 260);
                    }
                }
                if (ref.bar) ref.bar.style.setProperty('--p', row.progress.toFixed(4));
            }

            const media = state.rows.filter((row) => row.id !== 'archive' && row.id !== 'card');
            const done = media.filter((row) => statusOf(row) === 'done').length;
            setBar(overall, (state.bytesDone - (state.rows[1]?.bytes ?? 0)) / Math.max(1, state.bytesTotal - (state.rows[1]?.bytes ?? 0)), { done: done === media.length });
            host.querySelector('.js-count').textContent = String(done);
            host.querySelector('.js-phase').textContent = state.activePhase?.label ?? '';
            host.querySelector('.js-bytes').textContent = `${(state.bytesDone / 1048576).toFixed(1)} of ${(state.bytesTotal / 1048576).toFixed(1)} MB`;
            const failed = media.filter((row) => row.failed).length;
            if (failed > 0) {
                const chip = host.querySelector('.js-failchip');
                chip.hidden = false;
                chip.textContent = `${failed} skipped`;
            }
        },
    };
}

/* ======================================================================= D5 */

function viewD5(host) {
    host.innerHTML = `<div class="scrim scrim--blur"></div>
    <section class="panel panel--d5" role="dialog" aria-modal="true" aria-labelledby="d5-title">
        ${ring(116)}
        <h2 class="sr-only" id="d5-title">Importing ${esc(CARD.archive)}</h2>
        <p class="d5__now js-name">—</p>
        <div class="obar d5__bar js-bar" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
        <div class="d5__ticker js-ticker" aria-hidden="true"></div>
        <div class="d5__foot">
            <span class="js-count mono">0 / 25</span>
            <span class="js-eta">about 7 s left</span>
        </div>
    </section>`;

    const ringEl = host.querySelector('.ring');
    const value = host.querySelector('.ring__value');
    const ticker = host.querySelector('.js-ticker');
    const bar = host.querySelector('.js-bar');

    return {
        update(state) {
            const pct = Math.round(state.overall * 100);
            ringEl.style.setProperty('--p', state.overall.toFixed(4));
            ringEl.classList.toggle('is-done', state.overall >= 1);
            value.innerHTML = `${pct}<small>%</small>`;
            setBar(bar, state.overall, { done: state.overall >= 1 });
            bar.setAttribute('aria-valuenow', String(pct));
            host.querySelector('.js-name').textContent = state.current?.path ?? 'Finishing';
            host.querySelector('.js-count').textContent = `${state.completed} / ${state.total}`;
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'done' : formatEta(state.etaMs);

            const finished = state.rows.filter((row) => row.done).length;
            while (ticker.children.length < Math.min(2, finished)) {
                const line = document.createElement('div');
                line.className = 'd5__line';
                ticker.append(line);
            }
            const newest = [...state.rows].reverse().find((row) => row.done);
            if (newest && ticker.firstElementChild?.dataset.id !== newest.id) {
                ticker.insertAdjacentHTML('afterbegin', `<div class="d5__line is-new" data-id="${newest.id}">✓ ${esc(newest.path)}</div>`);
                while (ticker.children.length > 2) ticker.lastElementChild.remove();
                for (const el of ticker.children) el.classList.remove('is-new');
            }
        },
    };
}

/* ======================================================================= M1 */

function viewM1(host) {
    host.innerHTML = `<section class="m-screen" role="dialog" aria-modal="true" aria-labelledby="m1-title">
        <header class="m-head">
            <p class="overline">Importing card</p>
            <h2 id="m1-title">${esc(CARD.name)}</h2>
            <p>${esc(CARD.archive)} · ${formatBytes(CARD.bytes)}</p>
        </header>
        <div class="m-hero">
            ${ring(86)}
            <div class="m-hero__meta">
                <div class="big"><span class="js-count">0</span> <small>of 25 files</small></div>
                <div class="sub js-phase">Reading archive</div>
                <div class="file js-name">—</div>
            </div>
        </div>
        <ul class="m-list js-list" role="list" aria-label="Files"></ul>
        <footer class="m-foot">
            <div class="m-foot__row"><span class="js-bytes mono" style="font-size:10px">0.0 of 36.3 MB</span><b class="js-pct">0%</b></div>
            <div class="obar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
            <div class="m-note js-note" style="margin-top:10px">${SHIELD}<span>Keep this screen open — the card is saved only when the last file is written.</span></div>
        </footer>
        <p class="sr-only" role="status" aria-live="polite"></p>
    </section>`;

    const list = host.querySelector('.js-list');
    const refs = mountRows(list, LIST_FILES.map((file) => ({ ...file, started: false, done: false, progress: 0 })), { compact: true });
    const overall = host.querySelector('.js-overall');
    const ringEl = host.querySelector('.ring');
    const live = host.querySelector('[role="status"]');
    let lastAnnounced = 0;
    let lastActive = null;

    return {
        update(state) {
            const active = paintRows(refs, state.rows.filter((row) => row.counts), {
                onExit: () => window.setTimeout(() => keepVisible(list, lastActive, 46), 260),
            });
            lastActive = active;
            keepVisible(list, active, 46);
            const pct = Math.round(state.overall * 100);
            ringEl.style.setProperty('--p', state.overall.toFixed(4));
            ringEl.classList.toggle('is-done', state.overall >= 1);
            ringEl.querySelector('.ring__value').innerHTML = `${pct}<small>%</small>`;
            setBar(overall, state.overall, { done: state.overall >= 1 });
            overall.setAttribute('aria-valuenow', String(pct));
            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-pct').textContent = `${pct}%`;
            host.querySelector('.js-phase').textContent = state.activePhase?.label ?? '';
            host.querySelector('.js-name').textContent = state.current?.path ?? 'Finishing';
            host.querySelector('.js-bytes').textContent = `${(state.bytesDone / 1048576).toFixed(1)} of ${(state.bytesTotal / 1048576).toFixed(1)} MB`;
            const failed = state.rows.filter((row) => row.failed).length;
            if (failed > 0) {
                const note = host.querySelector('.js-note');
                note.classList.add('is-warn');
                note.innerHTML = `${WARN}<span>${failed} file${failed > 1 ? 's were' : ' was'} skipped. The card still imports with a warning.</span>`;
            }
            const milestone = Math.floor(state.completed / 4) * 4;
            if (milestone > lastAnnounced && !state.finished) {
                lastAnnounced = milestone;
                live.textContent = `${state.completed} of ${state.total} files imported`;
            }
        },
    };
}

/* ======================================================================= M2 */

function viewM2(host) {
    host.innerHTML = `<div class="scrim"></div>
    <section class="panel panel--m2" role="dialog" aria-modal="true" aria-labelledby="m2-title">
        <span class="grabber" aria-hidden="true"></span>
        <header class="m2__head">
            <p class="overline">Importing card</p>
            <h2 id="m2-title">${esc(CARD.name)}</h2>
        </header>
        <div class="m2__now">
            <div class="m2__top">
                <span class="frow__ext js-ext">PNG</span>
                <span class="m2__name js-name">—</span>
                <span class="m2__pct js-nowpct">0%</span>
            </div>
            <div class="obar js-nowbar" role="progressbar" aria-label="Current file" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
            <div class="m2__sub"><span class="js-detail">Validating</span><span class="js-size mono">${formatBytes(1600000)}</span></div>
        </div>
        <div class="m2__overall">
            <div class="row"><span><b class="js-count">0</b> of 25 files</span><span class="mono js-pct">0%</span></div>
            <div class="obar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
        </div>
        <div class="m2__next js-next"><div class="cap">Next</div></div>
        <div class="m2__foot">
            <span class="m-note">${SHIELD}<span>Keep open</span></span>
            <span style="flex:1"></span>
            <span class="mono js-eta" style="color:#8a8a8a;font-size:10px">about 7 s left</span>
            <button class="m2__minimize js-min" type="button">Minimize ${CHEV}</button>
        </div>
    </section>
    <div class="pill js-pill" aria-hidden="true">
        ${smallRing()}
        <div class="pill__body"><b>Importing ${esc(CARD.name)}</b><span class="js-pill-name">Reading archive</span></div>
        <span class="pill__bar"><i></i></span>
        <button class="pill__open js-restore" type="button" aria-label="Show import details">${CHEV}</button>
    </div>`;

    const hostEl = host;
    const next = host.querySelector('.js-next');
    const pill = host.querySelector('.js-pill');
    const overall = host.querySelector('.js-overall');
    const nowBar = host.querySelector('.js-nowbar');
    let lastNextKey = '';

    host.querySelector('.js-min').addEventListener('click', () => {
        hostEl.classList.add('is-min');
        pill.setAttribute('aria-hidden', 'false');
    });
    host.querySelector('.js-restore').addEventListener('click', () => {
        hostEl.classList.remove('is-min');
        pill.setAttribute('aria-hidden', 'true');
    });

    return {
        update(state) {
            const row = state.current;
            if (row) {
                host.querySelector('.js-name').textContent = row.path;
                host.querySelector('.js-ext').textContent = extOf(row.path);
                host.querySelector('.js-nowpct').textContent = `${Math.round(row.progress * 100)}%`;
                host.querySelector('.js-size').textContent = formatBytes(row.bytes);
                host.querySelector('.js-detail').textContent = row.detail ?? '';
                setBar(nowBar, row.progress, { done: row.done });
            }
            const pct = Math.round(state.overall * 100);
            setBar(overall, state.overall, { done: state.overall >= 1 });
            overall.setAttribute('aria-valuenow', String(pct));
            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-pct').textContent = `${pct}%`;
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'done' : formatEta(state.etaMs);
            host.querySelector('.js-pill-name').textContent = state.current?.path ?? 'Finishing';

            const pillRing = pill.querySelector('.pill__ring');
            pillRing.style.setProperty('--p', state.overall.toFixed(4));
            pill.querySelector('.pill__bar i').style.setProperty('--p', state.overall.toFixed(4));

            const upcoming = state.rows.filter((item) => !item.started).slice(0, 3);
            const key = upcoming.map((item) => item.id).join(',');
            if (key !== lastNextKey) {
                lastNextKey = key;
                next.innerHTML = '<div class="cap">Next</div>' + (upcoming.length
                    ? upcoming.map((item) => `<div class="m2__row"><i>${esc(extOf(item.path))}</i><span>${esc(item.path)}</span>${formatBytes(item.bytes)}</div>`).join('')
                    : '<div class="m2__row"><i>—</i><span>last entries</span></div>');
            }
        },
    };
}

/* ======================================================================= M3 */

function viewM3(host) {
    host.innerHTML = `<div class="scrim"></div>
    <section class="panel panel--m3" role="dialog" aria-modal="true" aria-labelledby="m3-title">
        ${ring(82)}
        <h2 class="m3__title" id="m3-title">${esc(CARD.name)}</h2>
        <p class="m3__count"><b class="js-count mono" style="color:#f2f0e9">0</b> of 25 files</p>
        <p class="m3__now js-name">—</p>
        <div class="obar m3__bar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
        <button class="m3__toggle js-toggle" type="button" aria-expanded="false">Show files</button>
        <ul class="m3__list js-list" role="list" aria-label="Files" hidden></ul>
    </section>`;

    const list = host.querySelector('.js-list');
    const refs = mountRows(list, LIST_FILES.map((file) => ({ ...file, started: false, done: false, progress: 0 })), { compact: true });
    const toggle = host.querySelector('.js-toggle');
    const overall = host.querySelector('.js-overall');
    const ringEl = host.querySelector('.ring');
    let open = false;

    toggle.addEventListener('click', () => {
        open = !open;
        list.hidden = !open;
        list.classList.toggle('is-open', open);
        toggle.textContent = open ? 'Hide files' : 'Show files';
        toggle.setAttribute('aria-expanded', String(open));
    });

    return {
        update(state) {
            const active = paintRows(refs, state.rows.filter((row) => row.counts));
            if (open) keepVisible(list, active, 38);
            const pct = Math.round(state.overall * 100);
            ringEl.style.setProperty('--p', state.overall.toFixed(4));
            ringEl.classList.toggle('is-done', state.overall >= 1);
            ringEl.querySelector('.ring__value').innerHTML = `${pct}<small>%</small>`;
            setBar(overall, state.overall, { done: state.overall >= 1 });
            overall.setAttribute('aria-valuenow', String(pct));
            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-name').textContent = state.current?.path ?? 'Finishing';
        },
    };
}

/* ======================================================================= M4 */

function viewM4(host) {
    host.innerHTML = `<div class="scrim" style="opacity:0"></div>
    <section class="panel panel--m4x" role="dialog" aria-modal="true" aria-labelledby="m4-title">
        <span class="grabber" aria-hidden="true"></span>
        <header class="m2__head">
            <p class="overline">Importing card</p>
            <h2 id="m4-title">${esc(CARD.name)}</h2>
        </header>
        <div class="m2__overall" style="margin-top:12px">
            <div class="row"><span><b class="js-count">0</b> of 25 files</span><span class="mono js-pct">0%</span></div>
            <div class="obar js-overall" role="progressbar" aria-label="Import progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="obar__fill"></span></div>
        </div>
        <ul class="m3__list js-list is-open" role="list" aria-label="Files" style="margin:10px 18px 0;max-height:300px"></ul>
        <div class="m2__foot">
            <span class="m-note">${SHIELD}<span>You can keep editing — the card updates when the import ends.</span></span>
            <button class="m2__minimize js-collapse" type="button" aria-label="Back to compact progress">${ARROW}</button>
        </div>
    </section>
    <div class="pill js-pill" role="status" aria-live="polite" aria-label="Import progress">
        ${smallRing()}
        <div class="pill__body"><b class="js-pill-title">Importing ${esc(CARD.name)}</b><span class="js-pill-name">Reading archive</span></div>
        <span class="pill__bar"><i></i></span>
        <button class="pill__open js-open" type="button" aria-label="Open import details">${CHEV}</button>
    </div>`;

    const list = host.querySelector('.js-list');
    const refs = mountRows(list, LIST_FILES.map((file) => ({ ...file, started: false, done: false, progress: 0 })), { compact: true });
    const overall = host.querySelector('.js-overall');
    const pill = host.querySelector('.js-pill');
    const scrim = host.querySelector('.scrim');
    let expanded = false;
    let finished = false;

    const setExpanded = (value) => {
        expanded = value;
        host.classList.toggle('m4x-open', value);
        scrim.style.opacity = value ? '' : '0';
        pill.setAttribute('aria-hidden', String(value));
    };
    host.querySelector('.js-open').addEventListener('click', () => setExpanded(true));
    host.querySelector('.js-collapse').addEventListener('click', () => setExpanded(false));

    return {
        update(state) {
            const active = paintRows(refs, state.rows.filter((row) => row.counts));
            if (expanded) keepVisible(list, active, 38);
            const pct = Math.round(state.overall * 100);

            if (state.overall >= 1 && !finished) {
                finished = true;
                setExpanded(false);
                pill.classList.add('is-done');
                host.querySelector('.js-pill-title').textContent = 'Import complete';
                host.querySelector('.js-pill-name').textContent = `25 files · ${CARD.name}`;
                pill.querySelector('.pill__ring .arc').style.stroke = 'var(--jade)';
                pill.querySelector('.pill__bar').style.display = 'none';
            }

            if (finished) return;

            setBar(overall, state.overall);
            overall.setAttribute('aria-valuenow', String(pct));
            host.querySelector('.js-count').textContent = String(state.completed);
            host.querySelector('.js-pct').textContent = `${pct}%`;
            if (host.querySelector('.js-name')) host.querySelector('.js-name').textContent = state.current?.path ?? 'Finishing';
            host.querySelector('.js-pill-name').textContent = state.current
                ? `${state.completed} of 25 · ${baseName(state.current.path)}`
                : 'Finishing';
            pill.querySelector('.pill__ring').style.setProperty('--p', state.overall.toFixed(4));
            pill.querySelector('.pill__bar i').style.setProperty('--p', state.overall.toFixed(4));
        },
    };
}

/* ======================================================================= M5 */

const M5_PHASES = [
    { key: 'read', label: 'Archive', meta: 'Nora Bennett.charx · 25 entries' },
    { key: 'card', label: 'Card JSON', meta: 'CCv3 · 19 lorebook entries' },
    { key: 'assets', label: 'Assets', meta: '24 files' },
    { key: 'finalize', label: 'Save', meta: 'IndexedDB' },
];

function viewM5(host) {
    host.innerHTML = `<section class="m-screen" role="dialog" aria-modal="true" aria-labelledby="m5-title">
        <div class="m5">
            <div class="m5__top">
                <p class="overline">Importing · CHARX</p>
                <h2 class="m5__pct js-pct" id="m5-title">0<span>%</span></h2>
                <p class="m5__cap js-cap">Reading the archive…</p>
            </div>
            <div class="m5__phases js-phases">
                ${M5_PHASES.map((phase) => `<div class="m5__phase" data-key="${phase.key}">
                    <span class="ico"><span class="dot"></span></span>
                    <span class="body">
                        <span class="t">${phase.label}</span>
                        <span class="s">${phase.meta}</span>
                        ${phase.key === 'assets' ? '<span class="ticks js-ticks" aria-hidden="true"></span>' : ''}
                    </span>
                </div>`).join('')}
            </div>
            <div class="m5__bottom">
                <div class="m5__now">
                    <div class="r1">
                        <span class="n js-name">—</span>
                        <span class="p js-nowpct">0%</span>
                    </div>
                    <div class="obar js-nowbar"><span class="obar__fill"></span></div>
                </div>
                <div class="m5__stream js-stream" aria-hidden="true"></div>
            </div>
            <div class="m5__foot">
                <span class="js-eta">about 8 s left</span>
                <span>Keep this screen open</span>
            </div>
        </div>
    </section>`;

    const ticks = host.querySelector('.js-ticks');
    ticks.innerHTML = FILES.map(() => '<i></i>').join('');
    const phases = new Map();
    for (const el of host.querySelectorAll('.m5__phase')) phases.set(el.dataset.key, el);
    const nowBar = host.querySelector('.js-nowbar');
    const stream = host.querySelector('.js-stream');
    const tickEls = [...ticks.children];
    let lastSeen = null;

    return {
        update(state) {
            const pct = Math.round(state.overall * 100);
            host.querySelector('.js-pct').innerHTML = `${pct}<span>%</span>`;
            host.querySelector('.js-eta').textContent = state.overall >= 1 ? 'done' : formatEta(state.etaMs);
            host.querySelector('.js-cap').textContent = `${state.completed} of 25 files · ${(state.bytesDone / 1048576).toFixed(1)} of 36.3 MB`;

            const activeKey = state.activePhase?.key;
            for (const [key, el] of phases) {
                const order = M5_PHASES.findIndex((phase) => phase.key === key);
                const activeOrder = M5_PHASES.findIndex((phase) => phase.key === activeKey);
                el.classList.toggle('is-done', order < activeOrder);
                el.classList.toggle('is-active', order === activeOrder);
                el.querySelector('.ico').innerHTML = order < activeOrder ? CHECK : '<span class="dot"></span>';
            }

            const assets = state.rows.filter((row) => row.phase === 'assets');
            const assetsMeta = host.querySelector('.m5__phase[data-key="assets"] .s');
            if (assetsMeta) assetsMeta.textContent = `${state.completed} of ${state.total} files`;
            tickEls.forEach((el, index) => {
                const row = assets[index];
                if (!row) return;
                el.className = row.done ? (row.failed ? 'fail' : 'done') : (row.started ? 'active' : '');
            });

            const row = state.current;
            if (row) {
                host.querySelector('.js-name').textContent = row.path;
                host.querySelector('.js-nowpct').textContent = `${Math.round(row.progress * 100)}%`;
                setBar(nowBar, row.progress, { done: row.done });
            }

            const lastDone = [...state.rows].reverse().find((item) => item.done);
            if (lastDone && (!lastSeen || lastSeen.id !== lastDone.id)) {
                lastSeen = lastDone;
                stream.insertAdjacentHTML('afterbegin', `<div class="m5__line is-new">✓ ${esc(lastDone.path)}</div>`);
                while (stream.children.length > 3) stream.lastElementChild.remove();
            }
        },
    };
}

/* ======================================================================= meta */

export const VIEWS = {
    d1: {
        kind: 'desktop',
        name: 'Manifest',
        blurb: 'The whole archive as a checklist. Rows fly left when a file is written and land in a collapsible “completed” log, so the motion never destroys the record. The safe default for desktop.',
        tags: ['Blocking', 'Blur scrim', 'Per-file rows', '604 px'],
        render: viewD1,
    },
    d2: {
        kind: 'desktop',
        name: 'Pipeline',
        blurb: 'Stage first: five phases on the left, the file being written on the right, byte-weighted totals, and an honest “next in queue”. Best when the asset loop dominates and people ask “what is it doing?”.',
        tags: ['Blocking', 'Stepper', 'Byte-weighted', 'ETA'],
        render: viewD2,
    },
    d3: {
        kind: 'desktop',
        name: 'Tray',
        blurb: 'A docked console that never takes the editor away. Monospace log, finished lines slide off after 700 ms, one click collapses it. For power users who import while reading.',
        tags: ['Non-blocking', 'Docked', 'Log style', 'Collapsible'],
        render: viewD3,
    },
    d4: {
        kind: 'desktop',
        name: 'Asset shelf',
        blurb: 'Shows the payload, not just the queue: a thumbnail grid fills as media is written. Finished tiles fly out and leave a ghost slot, so the grid never reflows mid-import.',
        tags: ['Blocking', 'Thumbnail grid', 'No reflow'],
        render: viewD4,
    },
    d5: {
        kind: 'desktop',
        name: 'Focus ring',
        blurb: 'One ring, one filename, two lines of history. The quietest card: nothing moves except the arc. Least likely to read as a hang or an error.',
        tags: ['Blocking', 'Minimal', 'Calm'],
        render: viewD5,
    },
    m1: {
        kind: 'mobile',
        name: 'Import screen',
        blurb: 'Full-screen with a large ring and a real 3 px progress bar per file, exactly as you described for phones. Rows fly left, the list follows the active file, the total stays pinned.',
        tags: ['Blocking', 'Per-file bars', 'Scrolls', 'Detailed'],
        render: viewM1,
    },
    m2: {
        kind: 'mobile',
        name: 'Bottom sheet',
        blurb: 'A sheet over the live card: current file, next three, one overall bar. Minimize drops it to a pill and brings it back. Sheets are meant for short looks, so details stay one tap away.',
        tags: ['Blocking', 'Sheet', 'Collapsible'],
        render: viewM2,
    },
    m3: {
        kind: 'mobile',
        name: 'Compact card',
        blurb: 'The smallest blocking option: ring, counts, current file, one bar. “Show files” expands the per-file list on demand. Least intrusive on a small screen.',
        tags: ['Blocking', 'Compact', 'Details on demand'],
        render: viewM3,
    },
    m4: {
        kind: 'mobile',
        name: 'Progress pill',
        blurb: 'Never leaves the app unusable: a pill above the dock with the ring, counts and current file. Tapping expands the full detail sheet. Only correct if editing during an import is safe.',
        tags: ['Non-blocking', 'Pill', 'Expandable'],
        render: viewM4,
    },
    m5: {
        kind: 'mobile',
        name: 'Phases and ticks',
        blurb: 'Progress as a story: a big percentage, four phases, and 24 ticks that fill one asset at a time, plus a stream of finished names. Reads instantly at arm’s length.',
        tags: ['Blocking', 'Phases', 'Tick grid'],
        render: viewM5,
    },
};

export const ORDER = ['d1', 'd2', 'd3', 'd4', 'd5', 'm1', 'm2', 'm3', 'm4', 'm5'];
