/**
 * Recovery for code-split chunks that a deployment removed from the origin.
 *
 * A tab that stays open across a deploy keeps the chunk names of the old build in its module
 * graph. The first section or dialog it opens then requests a URL that no longer exists, the
 * dynamic import rejects, and React would show that as a full-screen error. Reloading once is
 * normally enough, because the new HTML points at the new chunks.
 *
 * The reload must be rate-limited: a browser holding a stale HTML copy, an offline tab or an
 * extension that blocks the request would otherwise reload on every attempt. The decision is
 * split into `planRecovery` (pure, testable) and `recoverFromStaleChunk` (browser side effects).
 */

const STALE_CHUNK_PATTERN =
    /dynamically imported module|importing a module script failed|expected a javascript(-or-wasm)? module script|unable to preload css|chunkloaderror|loading chunk \d+ failed/i;

const STORAGE_KEY = 'ccs:chunk-recovery';

// The same chunk failing again after a reload means reloading does not help: a stale HTML copy,
// an offline browser or an extension that blocks the request. Keep the failure visible instead of
// reloading on every attempt.
const SAME_CHUNK_WINDOW_MS = 10 * 60 * 1000;

// Two different chunks failing back to back is one broken build, not two.
const RETRY_COOLDOWN_MS = 30 * 1000;

// IndexedDB writes can stall on a slow device; never keep the user waiting longer than this.
const FLUSH_TIMEOUT_MS = 1500;

/** Fired when a chunk failure cannot be fixed by reloading, so the shell can explain it. */
export const UPDATE_REQUIRED_EVENT = 'ccs:update-required';

/**
 * True for the errors a new deployment produces: Vite's preload rejection, the browser's MIME
 * error when a host answers a chunk request with the SPA shell, and the legacy webpack wording.
 */
export function isStaleChunkError(error) {
    if (!error) return false;
    const message = typeof error === 'string' ? error : error.message ?? '';
    return STALE_CHUNK_PATTERN.test(String(message));
}

/**
 * Decides whether a reload is allowed. Kept free of browser globals so the policy can be tested
 * without a DOM.
 *
 * @param {Object} input
 * @param {string} input.label Chunk identity used to recognise a repeated failure
 * @param {{label: string, at: number}|null} input.record Previous recovery attempt
 * @param {number} input.now
 * @param {boolean} input.online
 * @returns {{reload: boolean, reason: string}}
 */
export function planRecovery({ label, record, now, online }) {
    if (!online) return { reload: false, reason: 'offline' };
    if (!record) return { reload: true, reason: 'first-attempt' };

    const elapsed = now - record.at;
    if (!Number.isFinite(elapsed) || elapsed < 0) return { reload: true, reason: 'first-attempt' };
    if (record.label === label && elapsed < SAME_CHUNK_WINDOW_MS) {
        return { reload: false, reason: 'same-chunk' };
    }
    if (elapsed < RETRY_COOLDOWN_MS) return { reload: false, reason: 'cooldown' };
    return { reload: true, reason: 'retry' };
}

const flushHandlers = new Set();

/**
 * Registers work that must reach IndexedDB before a recovery reload. The card store uses it to
 * write its debounced autosave, so "your card is saved" stays true across the unload.
 *
 * @param {() => (void|Promise<void>)} handler
 * @returns {() => void} unregister
 */
export function registerFlushHandler(handler) {
    flushHandlers.add(handler);
    return () => {
        flushHandlers.delete(handler);
    };
}

async function flushPendingWork() {
    const pending = [...flushHandlers].map((handler) => {
        try {
            return handler();
        } catch {
            return undefined;
        }
    });

    await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
            setTimeout(resolve, FLUSH_TIMEOUT_MS);
        }),
    ]);
}

function readRecord() {
    try {
        const raw = window.sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return { blocked: false, record: null };

        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed.label !== 'string' || !Number.isFinite(parsed.at)) {
            return { blocked: false, record: null };
        }
        return { blocked: false, record: parsed };
    } catch {
        // Storage can be denied (private mode, sandboxed frames). Without it the reload cannot be
        // rate-limited, so the safer choice is not to reload at all.
        return { blocked: true, record: null };
    }
}

function writeRecord(label, now) {
    try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ label, at: now }));
        return true;
    } catch {
        return false;
    }
}

function announce(detail) {
    try {
        window.dispatchEvent(new CustomEvent(UPDATE_REQUIRED_EVENT, { detail }));
    } catch {
        // No CustomEvent support: the inline fallback still explains the failure.
    }
}

let inFlight = null;
let announceRequested = false;

/**
 * Reloads the tab once so it picks up the deployed chunks. Returns instead of reloading when the
 * attempt is already rate-limited; the caller then keeps its inline fallback on screen.
 *
 * @param {Object} [options]
 * @param {string} [options.label] Chunk identity used to recognise a repeated failure
 * @param {boolean} [options.announce] Explain the failure in the shell banner. Lazy sections pass
 *     false because they render their own inline notice.
 * @returns {Promise<{reloaded: boolean, reason: string}>}
 */
export function recoverFromStaleChunk({ label = 'chunk', announce: shouldAnnounce = true } = {}) {
    if (shouldAnnounce) announceRequested = true;
    if (inFlight) return inFlight;

    inFlight = run(label).finally(() => {
        inFlight = null;
        announceRequested = false;
    });
    return inFlight;
}

async function run(label) {
    if (typeof window === 'undefined') return { reloaded: false, reason: 'no-window' };

    // A dev-server import failure is a real module error; reloading would only hide it.
    if (import.meta.env.DEV) return { reloaded: false, reason: 'dev' };

    const { blocked, record } = readRecord();
    if (blocked) return blockedResult('storage-blocked', label);

    const now = Date.now();
    const plan = planRecovery({
        label,
        record,
        now,
        online: typeof navigator === 'undefined' || navigator.onLine !== false,
    });

    if (!plan.reload) return blockedResult(plan.reason, label);

    if (!writeRecord(label, now)) return blockedResult('storage-blocked', label);

    await flushPendingWork();
    window.location.reload();
    return { reloaded: true, reason: plan.reason };
}

function blockedResult(reason, label) {
    if (announceRequested) announce({ label, reason });
    return { reloaded: false, reason };
}

let scheduledTimer = null;

/**
 * Deferred recovery for Vite's global `vite:preloadError` event. The delay lets the per-import
 * retry run first, so a dropped connection costs a retry instead of a reload. Silent, because the
 * caller that owns the import reports the failure in its own UI.
 */
export function scheduleStaleChunkRecovery({ label = 'preload', delayMs = 500 } = {}) {
    if (scheduledTimer !== null) return;

    scheduledTimer = setTimeout(() => {
        scheduledTimer = null;
        recoverFromStaleChunk({ announce: false, label });
    }, delayMs);
}

/** Cancels a pending deferred recovery after an import succeeded on its retry. */
export function cancelScheduledRecovery() {
    if (scheduledTimer === null) return;

    clearTimeout(scheduledTimer);
    scheduledTimer = null;
}

/**
 * Reload for an explicit user action ("Reload editor" buttons). The recovery record is cleared so
 * the automatic path starts fresh afterwards, and the user's intent is never rate-limited.
 */
export function reloadEditor() {
    try {
        window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
        // Denied storage only costs the rate-limit reset, not the reload.
    }
    window.location.reload();
}
