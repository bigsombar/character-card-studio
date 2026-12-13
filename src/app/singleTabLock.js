/**
 * One editor per browser profile.
 *
 * The Web Locks API gives a real cross-tab lock: the browser releases it when the tab unloads, so a
 * second tab can wait on it instead of racing the first one for the same IndexedDB record. The
 * status is module state on purpose: it describes the tab, not a React tree, so StrictMode remounts
 * and hot reloads do not drop the lock.
 *
 * Without the API (older browsers, jsdom) the editor runs alone, exactly like before.
 */

const LOCK_NAME = 'ccs-editor-instance';
// A second tab queues its request right after the query. If the lock is not granted by then,
// another tab won the race and this one must show the notice.
const RACE_GRACE_MS = 250;

let status = 'checking';
let started = false;
const listeners = new Set();

function setStatus(next) {
    if (status === next) return;
    status = next;
    for (const listener of listeners) listener(status);
}

export function getSingleTabStatus() {
    return status;
}

export function subscribeSingleTab(listener) {
    listeners.add(listener);
    listener(status);
    return () => listeners.delete(listener);
}

function getLocks() {
    if (typeof navigator === 'undefined') return null;
    const locks = navigator.locks;
    return locks && typeof locks.request === 'function' && typeof locks.query === 'function'
        ? locks
        : null;
}

export function claimSingleTab() {
    if (started) return;
    started = true;

    const locks = getLocks();
    if (!locks) {
        setStatus('owner');
        return;
    }

    (async () => {
        let held = false;
        try {
            const snapshot = await locks.query();
            held = Array.isArray(snapshot?.held)
                && snapshot.held.some((lock) => lock?.name === LOCK_NAME);
        } catch {
            // A failed query must not lock the user out; treat the lock as free and continue.
        }

        if (held) setStatus('blocked');

        let grace = null;
        if (!held) {
            grace = setTimeout(() => {
                if (status !== 'owner') setStatus('blocked');
            }, RACE_GRACE_MS);
        }

        try {
            // The callback keeps the lock for the lifetime of the tab; the browser releases it on
            // unload, so the waiting tab is promoted without any heartbeat or stored timestamp.
            await locks.request(LOCK_NAME, () => {
                if (grace) {
                    clearTimeout(grace);
                    grace = null;
                }
                setStatus('owner');
                return new Promise(() => {});
            });
        } catch {
            if (grace) clearTimeout(grace);
            // Never trap the user behind a broken lock implementation.
            setStatus('owner');
        }
    })();
}
