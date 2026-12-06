import { buildPlan, ImportRun } from './sim.js';
import { VIEWS } from './views.js';

const deviceEl = document.querySelector('.device');
const baseEl = document.querySelector('.device__base');
const fitEl = document.querySelector('.fit');
const stageEl = document.querySelector('.g-stage');
const overlayHost = document.querySelector('.device__overlay');
const notesEl = document.querySelector('.g-notes-body');
const statusEl = document.querySelector('.g-status');
const preEl = document.querySelector('.device__pre');

const state = {
    device: 'desktop',
    variant: { desktop: 'd2', mobile: 'm5' },
    speed: 1,
    delay: false,
    fail: false,
    reduce: false,
    zoom: 'fit',
    seek: null,
};

let run = null;
let view = null;
let timers = [];
let startedAt = 0;
let shownAt = 0;

const deviceSize = () => (state.device === 'mobile' ? { w: 390, h: 844 } : { w: 1440, h: 900 });

function clearTimers() {
    for (const id of timers) window.clearTimeout(id);
    timers = [];
}

function later(fn, ms) {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
    return id;
}

function fit() {
    const { w, h } = deviceSize();
    const pad = document.body.classList.contains('kiosk') ? 0 : 40;
    const availableW = stageEl.clientWidth - pad;
    const availableH = stageEl.clientHeight - pad;
    const scale = state.zoom === '100' ? 1 : Math.min(1, availableW / w, availableH / h);
    deviceEl.style.width = `${w}px`;
    deviceEl.style.height = `${h}px`;
    fitEl.style.width = `${w * scale}px`;
    fitEl.style.height = `${h * scale}px`;
    deviceEl.style.transform = `scale(${scale})`;
    deviceEl.style.transformOrigin = 'top left';
}

function setStatus(lines) {
    if (statusEl) statusEl.innerHTML = lines;
}

function clearSeek() {
    // Any real interaction leaves the frozen screenshot state.
    state.seek = null;
    document.documentElement.classList.remove('snap');
}

function renderNotes() {
    const key = state.variant[state.device];
    const meta = VIEWS[key];
    notesEl.innerHTML = `
        <span class="g-idx">${key.toUpperCase()}</span>
        <div class="g-note-main">
            <h2>${meta.name} <span style="color:#747474;font-weight:500">· ${state.device === 'mobile' ? '390 px' : '1440 px'}</span></h2>
            <p>${meta.blurb}</p>
        </div>
        <div class="g-tags">${meta.tags.map((tag) => `<span class="g-tag${tag === 'Blocking' ? ' g-tag--y' : tag === 'Non-blocking' ? ' g-tag--j' : ''}">${tag}</span>`).join('')}</div>
    `;
}

function syncChrome() {
    for (const button of document.querySelectorAll('[data-device]')) {
        button.setAttribute('aria-pressed', String(state.device === button.dataset.device));
    }
    renderNotes();
}

function showKioskHint(show) {
    const hint = document.querySelector('.kiosk-hint');
    if (hint) hint.classList.toggle('is-on', show);
}

function destroyOverlay() {
    showKioskHint(false);
    clearTimers();
    if (run) {
        run.stop();
        run = null;
    }
    view = null;
    overlayHost.innerHTML = '';
    preEl.hidden = true;
}

// D2 is a centered dialog, M5 takes over the whole screen.
const LAYOUT = { d2: 'center', m5: 'full' };

function mountOverlay() {
    const key = state.variant[state.device];
    const layout = LAYOUT[key];
    const ov = document.createElement('div');
    ov.className = layout === 'full' ? 'ov' : `ov ov--${layout}`;
    ov.dataset.ov = key;
    overlayHost.innerHTML = '';
    overlayHost.append(ov);
    view = VIEWS[key].render(ov, { phone: state.device === 'mobile' });
    shownAt = performance.now();
    return ov;
}

function start() {
    destroyOverlay();
    const isMobile = state.device === 'mobile';
    const key = state.variant[state.device];
    const plan = buildPlan({ phone: isMobile, failId: state.fail ? 'roof' : null });

    baseEl.src = isMobile ? './assets/mobile-base.png' : './assets/desktop-base.png';
    baseEl.alt = isMobile ? 'Character Card Studio mobile shell' : 'Character Card Studio desktop editor';

    startedAt = performance.now();
    let mounted = false;
    let finished = false;

    preEl.hidden = true;
    setStatus(`${isMobile ? 'mobile · 390 × 844' : 'desktop · 1440 × 900'}\nwaiting…`);

    // Real behaviour: the inline indicator is enough for the first two seconds.
    if (state.delay) {
        preEl.hidden = false;
        preEl.querySelector('.js-pre-name').textContent = isMobile ? 'Reading CHARX…' : 'Reading Nora Bennett.charx…';
        preEl.querySelector('.js-pre-pct').textContent = '0%';
    }

    const showOverlay = () => {
        if (mounted || finished) return;
        mounted = true;
        preEl.hidden = true;
        mountOverlay();
    };

    if (state.delay) {
        later(showOverlay, 2000);
    } else {
        showOverlay();
    }

    const engine = new ImportRun(plan, {
        speed: state.speed,
        onFrame: (snapshot) => {
            if (!mounted) {
                if (state.delay) {
                    preEl.querySelector('.js-pre-pct').textContent = `${Math.round(snapshot.overall * 100)}%`;
                }
                return;
            }
            view?.update(snapshot);
        },
        onDone: (snapshot) => {
            finished = true;
            const elapsed = (performance.now() - startedAt) / 1000;
            const overlayTime = mounted ? ((shownAt - startedAt) / 1000) : null;
            setStatus([
                `${isMobile ? 'mobile' : 'desktop'} · ${key} · ${VIEWS[key].name}`,
                overlayTime === null
                    ? `finished in <b>${elapsed.toFixed(2)} s</b> — overlay never appeared`
                    : `overlay at <i>${overlayTime.toFixed(2)} s</i> · total <b>${elapsed.toFixed(2)} s</b>`,
                `<span style="color:#5c5c5c">${snapshot.completed} of ${snapshot.total} files · ${Math.round(snapshot.bytesTotal / 1048576 * 10) / 10} MB</span>`,
            ].join('\n'));

            if (!mounted) return;
            later(() => {
                const ov = overlayHost.querySelector('.ov');
                if (!ov) return;
                ov.classList.add('is-closing');
                later(() => {
                    overlayHost.innerHTML = '';
                    if (document.body.classList.contains('kiosk')) showKioskHint(true);
                }, 240);
            }, 1100);
        },
    });

    run = engine;
    engine.start();

    // Dev hook for deterministic screenshots: window.setSeek(4200) freezes the run there.
    if (typeof state.seek === 'number') {
        engine.stop();
        engine.time = Math.min(state.seek, plan.duration - 1);
        view?.update(engine.snapshot());
        setStatus([
            `${isMobile ? 'mobile' : 'desktop'} · ${key} · ${VIEWS[key].name}`,
            `frozen at <i>${(state.seek / 1000).toFixed(1)} s</i> — press Replay to animate`,
        ].join('\n'));
    }
}

function setDevice(device) {
    if (state.device === device) return;
    clearSeek();
    state.device = device;
    document.body.dataset.device = device;
    deviceEl.classList.toggle('device--m', device === 'mobile');
    syncChrome();
    fit();
    start();
}

// ---- chrome wiring --------------------------------------------------------

document.querySelectorAll('[data-device]').forEach((button) => {
    button.addEventListener('click', () => setDevice(button.dataset.device));
});

document.querySelector('.js-replay').addEventListener('click', () => {
    clearSeek();
    start();
});

document.querySelector('.js-speed').addEventListener('change', (event) => {
    state.speed = Number(event.target.value);
    start();
});

document.querySelector('.js-delay').addEventListener('change', (event) => {
    state.delay = event.target.checked;
    start();
});

document.querySelector('.js-fail').addEventListener('change', (event) => {
    state.fail = event.target.checked;
    start();
});

document.querySelector('.js-reduce').addEventListener('change', (event) => {
    state.reduce = event.target.checked;
    document.documentElement.classList.toggle('reduce', state.reduce);
});

document.querySelector('.js-zoom').addEventListener('click', (event) => {
    state.zoom = state.zoom === 'fit' ? '100' : 'fit';
    event.currentTarget.textContent = state.zoom === 'fit' ? 'Fit' : '100%';
    stageEl.classList.toggle('is-100', state.zoom === '100');
    fit();
});

window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
        event.preventDefault();
        clearSeek();
        start();
        return;
    }
    if (key === 'd' || key === 'm') {
        setDevice(key === 'd' ? 'desktop' : 'mobile');
    }
});

window.addEventListener('resize', fit);
new ResizeObserver(() => fit()).observe(stageEl);

// ---- boot ----------------------------------------------------------------

const params = new URLSearchParams(location.search);
const kiosk = params.get('kiosk');

if (kiosk && VIEWS[kiosk]) {
    // Phone check: one URL renders only the device, edge to edge. Tap to replay.
    document.body.classList.add('kiosk');
    state.device = VIEWS[kiosk].kind === 'mobile' ? 'mobile' : 'desktop';
    state.variant[state.device] = kiosk;
    if (state.device === 'mobile') document.body.classList.add('kiosk-m');
    document.addEventListener('click', (event) => {
        if (event.target.closest('button, a, input, select, textarea')) return;
        clearSeek();
        start();
    });
}

document.body.dataset.device = state.device;
deviceEl.classList.toggle('device--m', state.device === 'mobile');
syncChrome();
fit();
start();

// ---- dev hook -------------------------------------------------------------

window.setSeek = (value) => {
    state.seek = typeof value === 'number' ? value : null;
    document.documentElement.classList.toggle('snap', state.seek !== null);
    start();
};
