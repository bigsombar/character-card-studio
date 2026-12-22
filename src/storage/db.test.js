import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { forceCloseDatabase } from 'fake-indexeddb';

import { ASSET_STORE, DB_NAME, DB_VERSION, openEditorDb, PROJECT_STORE, resetEditorDb } from './db';

function openRawDatabase(version) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, version);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(PROJECT_STORE)) {
                db.createObjectStore(PROJECT_STORE, {keyPath: 'id'});
            }
            if (!db.objectStoreNames.contains(ASSET_STORE)) {
                db.createObjectStore(ASSET_STORE, {keyPath: 'uri'});
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

function deleteDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.deleteDatabase(DB_NAME);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

function readProject(db) {
    return db.get(PROJECT_STORE, 'current');
}

describe('openEditorDb', () => {
    beforeEach(async () => {
        await resetEditorDb();
    });

    afterEach(async () => {
        await resetEditorDb();
    });

    test('releases the connection when another context deletes the database and reopens lazily', async () => {
        const first = await openEditorDb();
        await first.put(PROJECT_STORE, {id: 'current', card: {name: 'First'}});

        // Without a `blocking` handler the open connection keeps this request blocked forever.
        await deleteDatabase();

        const second = await openEditorDb();
        expect(second).not.toBe(first);
        expect(await readProject(second)).toBeUndefined();
        await second.put(PROJECT_STORE, {id: 'current', card: {name: 'Second'}});
        expect((await readProject(second)).card.name).toBe('Second');
    });

    test('drops a connection terminated by the browser and reconnects on next use', async () => {
        const first = await openEditorDb();
        await first.put(PROJECT_STORE, {id: 'current', card: {name: 'Kept'}});

        forceCloseDatabase(first);

        const second = await openEditorDb();
        expect(second).not.toBe(first);
        expect((await readProject(second)).card.name).toBe('Kept');
    });

    test('does not cache a rejected open so a later attempt can succeed', async () => {
        const newer = await openRawDatabase(DB_VERSION + 1);
        await expect(openEditorDb()).rejects.toMatchObject({name: 'VersionError'});

        newer.close();
        await deleteDatabase();

        const db = await openEditorDb();
        await db.put(PROJECT_STORE, {id: 'current', card: {name: 'Recovered'}});
        expect((await readProject(db)).card.name).toBe('Recovered');
    });
});
