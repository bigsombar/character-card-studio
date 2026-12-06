// The chosen import-progress designs: D2 on desktop, M5 on phones.
import { CARD, FILES, formatBytes, formatEta } from './sim.js';

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[c]));

const CHECK = '<svg class="tick" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.4 8.4l3 3 6.2-6.8"/></svg>';
const SHIELD = '<svg class="shield" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 13.2 4v4.1c0 3.1-2.2 5.6-5.2 6.1-3-.5-5.2-3-5.2-6.1V4L8 1.8Z"/><path d="M5.8 7.9l1.6 1.6 2.9-3.1"/></svg>';

export function extOf(path) {
    const name = path.slice(path.lastIndexOf('/') + 1);
    const dot = name.lastIndexOf('.');
    return dot < 0 ? 'bin' : name.slice(dot + 1).toUpperCase();
}

function setBar(el, progress, { done = false } = {}) {
    if (!el) return;
    el.style.setProperty('--p', Math.max(0, Math.min(1, progress)).toFixed(4));
    el.classList.toggle('is-done', done);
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
    d2: {
        kind: 'desktop',
        name: 'Pipeline',
        blurb: 'Stage first: five phases on the left, the file being written on the right, byte-weighted totals and an honest “next in queue”. Answers “what is it doing?” without listing all 25 rows.',
        tags: ['Blocking', 'Stepper', 'Byte-weighted', 'ETA'],
        render: viewD2,
    },
    m5: {
        kind: 'mobile',
        name: 'Phases and ticks',
        blurb: 'Progress as a story: a big percentage, four phases, and 24 ticks that fill one asset at a time, plus a stream of finished names. Reads instantly at arm’s length on a phone.',
        tags: ['Blocking', 'Phases', 'Tick grid', 'Detailed'],
        render: viewM5,
    },
};

export const ORDER = ['d2', 'm5'];
