/**
 * Import progress task store.
 *
 * A card import can take several seconds (24 embedded PNGs on a phone), so the UI needs a single
 * place that owns "what is happening right now". This module is deliberately outside React:
 * progress events arrive dozens of times per second and a context value would re-render every
 * consumer. `ImportProgressOverlay` subscribes with `useSyncExternalStore`; the rest of the app
 * only calls the mutation helpers.
 *
 * The overlay is gated: nothing is visible for the first two seconds, so a fast JSON import never
 * flashes a dialog. Once shown it stays up for the final "done" hold, then closes itself.
 */

export const IMPORT_STAGES = ['read', 'card', 'validate', 'assets', 'finalize'];

const GATE_MS = 2000;
const DONE_HOLD_MS = 900;
const MIN_EMIT_MS = 32;

const now = () => (
    typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now()
);

function emptyState() {
    return {
        active: false,
        visible: false,
        done: false,
        format: 'CHARX',
        fileName: '',
        bytes: 0,
        entryCount: 0,
        stage: 'read',
        files: [],
        current: null,
        total: 0,
        completed: 0,
        skipped: 0,
        assetsTotal: 0,
        assetsDone: 0,
        bytesTotal: 0,
        bytesDone: 0,
        mediaBytesTotal: 0,
        mediaBytesDone: 0,
        overall: 0,
        etaMs: null,
        startedAt: 0,
    };
}

let state = emptyState();
const listeners = new Set();
let gateTimer = null;
let hideTimer = null;
let emitTimer = null;
let startedAt = 0;
let assetsStartedAt = 0;

const clamp01 = (value) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

function derive(source) {
    const files = source.files;
    const assets = files.filter((file) => file.kind === 'asset');

    let bytesTotal = 0;
    let bytesDone = 0;
    let mediaBytesTotal = 0;
    let mediaBytesDone = 0;
    for (const file of files) {
        const bytes = file.bytes || 0;
        const fraction = file.state === 'done' ? 1 : file.progress || 0;
        bytesTotal += bytes;
        bytesDone += bytes * fraction;
        if (file.kind === 'asset') {
            mediaBytesTotal += bytes;
            mediaBytesDone += bytes * fraction;
        }
    }

    const overall = source.done ? 1 : (bytesTotal > 0 ? clamp01(bytesDone / bytesTotal) : 0);

    // The ETA is measured on the asset loop, because byte progress only exists there. Falling back
    // to total elapsed would let the fast read/validate stages inflate the estimate.
    let etaMs = null;
    if (!source.done) {
        const stamp = now();
        if (mediaBytesTotal > 0 && mediaBytesDone > 0 && assetsStartedAt) {
            const assetElapsed = stamp - assetsStartedAt;
            if (assetElapsed > 700) {
                etaMs = Math.max(0, ((mediaBytesTotal - mediaBytesDone) / mediaBytesDone) * assetElapsed);
            }
        } else if (overall > 0.04 && startedAt) {
            const elapsed = stamp - startedAt;
            if (elapsed > 600) etaMs = Math.max(0, (elapsed / overall) * (1 - overall));
        }
    }

    return {
        ...source,
        total: files.length,
        completed: files.filter((file) => file.state === 'done').length,
        skipped: files.filter((file) => file.state === 'failed').length,
        assetsTotal: assets.length,
        assetsDone: assets.filter((file) => file.state === 'done').length,
        current: files.find((file) => file.state === 'active') ?? null,
        bytesTotal,
        bytesDone,
        mediaBytesTotal,
        mediaBytesDone,
        overall,
        etaMs,
    };
}

function flush() {
    state = derive(state);
    for (const listener of [...listeners]) listener();
}

/**
 * Progress arrives in bursts (one event per chunk and per sub-step). Coalescing them into one
 * notification per frame-sized window keeps the overlay from re-rendering a hundred times a second
 * during the asset loop.
 */
function emit(force = false) {
    if (force) {
        if (emitTimer) {
            clearTimeout(emitTimer);
            emitTimer = null;
        }
        flush();
        return;
    }
    if (emitTimer) return;
    emitTimer = setTimeout(() => {
        emitTimer = null;
        flush();
    }, MIN_EMIT_MS);
}

function clearTimers() {
    if (gateTimer) {
        clearTimeout(gateTimer);
        gateTimer = null;
    }
    if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
    }
    if (emitTimer) {
        clearTimeout(emitTimer);
        emitTimer = null;
    }
}

function show() {
    gateTimer = null;
    if (!state.active || state.visible) return;
    state.visible = true;
    emit(true);
}

function reset() {
    clearTimers();
    state = emptyState();
    startedAt = 0;
    assetsStartedAt = 0;
}

export const importTask = {
    /**
     * Starts a task and arms the two-second gate. `source` is shown as the active row until the
     * archive reveals its real file list.
     */
    begin({ format = 'CHARX', fileName = '', bytes = 0, kind = 'card' } = {}) {
        reset();
        startedAt = now();
        state = {
            ...emptyState(),
            active: true,
            format,
            fileName,
            bytes,
            startedAt,
            stage: 'read',
            files: fileName
                ? [{ id: 'source', path: fileName, bytes, kind, state: 'active', progress: 0, detail: '' }]
                : [],
        };
        emit(true);
        gateTimer = setTimeout(show, GATE_MS);
    },

    setStage(stage) {
        if (!IMPORT_STAGES.includes(stage) || state.stage === stage) return;
        if (stage === 'assets' && state.active && !assetsStartedAt) assetsStartedAt = now();
        state.stage = stage;
        emit(true);
    },

    setEntryCount(count) {
        if (!Number.isFinite(count) || count === state.entryCount) return;
        state.entryCount = count;
        emit();
    },

    /** Replaces the queue with the files the archive actually contains. */
    setFiles(files) {
        state.files = files.map((file) => ({
            id: file.id,
            path: file.path,
            bytes: file.bytes || 0,
            kind: file.kind ?? 'asset',
            state: file.state ?? 'queued',
            progress: file.state === 'done' ? 1 : 0,
            detail: '',
        }));
        emit(true);
    },

    startFile(id, { detail = '' } = {}) {
        const file = state.files.find((item) => item.id === id);
        if (!file || file.state === 'done' || file.state === 'failed') return;
        for (const item of state.files) {
            if (item !== file && item.state === 'active') item.state = 'queued';
        }
        file.state = 'active';
        file.detail = detail;
        emit(true);
    },

    setFileProgress(id, fraction) {
        const file = state.files.find((item) => item.id === id);
        if (!file || file.state === 'done' || file.state === 'failed') return;
        file.progress = clamp01(fraction);
        emit();
    },

    setFileDetail(id, detail) {
        const file = state.files.find((item) => item.id === id);
        if (!file || file.detail === detail) return;
        file.detail = detail;
        emit();
    },

    finishFile(id, { failed = false } = {}) {
        const file = state.files.find((item) => item.id === id);
        if (!file) return;
        file.state = failed ? 'failed' : 'done';
        file.progress = failed ? file.progress : 1;
        emit(true);
    },

    /** Successful end: shows 100 % for a moment, then hides the overlay. */
    finish() {
        if (!state.active && !state.visible) return;
        clearTimers();
        state.active = false;
        state.done = true;
        state.stage = 'finalize';
        state.files = state.files.map((file) => (
            file.state === 'failed' ? file : { ...file, state: 'done', progress: 1 }
        ));
        emit(true);
        if (!state.visible) return;
        hideTimer = setTimeout(() => {
            hideTimer = null;
            state.visible = false;
            emit(true);
        }, DONE_HOLD_MS);
    },

    /** Failed or cancelled end: the overlay disappears immediately. */
    abort() {
        clearTimers();
        state.active = false;
        state.visible = false;
        state.done = false;
        emit(true);
    },

    isActive() {
        return state.active;
    },

    getSnapshot() {
        return state;
    },

    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    },

    /** Test helper: drops timers and listeners state between cases. */
    __reset() {
        reset();
    },
};

export default importTask;
