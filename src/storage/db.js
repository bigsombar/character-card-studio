import { openDB } from 'idb';

export const DB_NAME = 'ccv3-editor';
export const DB_VERSION = 1;
export const PROJECT_STORE = 'project';
export const ASSET_STORE = 'assets';

let dbPromise = null;

export function isIndexedDbAvailable() {
    return typeof indexedDB !== 'undefined';
}

function upgrade(db) {
    if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, {keyPath: 'id'});
    }
    if (!db.objectStoreNames.contains(ASSET_STORE)) {
        db.createObjectStore(ASSET_STORE, {keyPath: 'uri'});
    }
}

export function openEditorDb() {
    if (!isIndexedDbAvailable()) {
        return Promise.reject(new Error('IndexedDB is not available in this browser.'));
    }

    if (dbPromise) return dbPromise;

    let tracked = null;
    const forget = () => {
        if (dbPromise === tracked) dbPromise = null;
    };

    tracked = openDB(DB_NAME, DB_VERSION, {
        upgrade,
        blocked() {
            console.warn('Character Card Studio is waiting for another tab or connection to close the database.');
        },
        blocking(_currentVersion, _blockedVersion, event) {
            // Another tab or script wants to upgrade or delete the database. Releasing our
            // connection unblocks it; the next access opens a fresh connection lazily.
            try {
                event?.target?.close();
            } catch {
                // The connection is already closed.
            }
            forget();
        },
        terminated() {
            // The browser closed the connection unexpectedly (storage cleared or evicted).
            // Drop the stale cache so the next operation reconnects.
            forget();
        },
    }).catch((error) => {
        // Never cache a failed open: a later attempt must try a fresh connection.
        forget();
        throw error;
    });

    dbPromise = tracked;
    return tracked;
}

/** Test helper. */
export async function resetEditorDb() {
    const pending = dbPromise;
    dbPromise = null;
    if (pending) {
        try {
            const db = await pending;
            db.close();
        } catch {
            // A rejected open has no connection to close.
        }
    }
    if (isIndexedDbAvailable()) {
        await new Promise((resolve) => {
            const request = indexedDB.deleteDatabase(DB_NAME);
            request.onsuccess = request.onerror = request.onblocked = () => resolve();
        });
    }
}
