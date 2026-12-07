import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import importTask from './importTaskStore';

const beginJson = () => importTask.begin({ format: 'JSON', fileName: 'card.json', bytes: 1000, kind: 'source' });

describe('importTask store', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        importTask.__reset();
    });

    afterEach(() => {
        importTask.__reset();
        vi.useRealTimers();
    });

    test('a fast import never shows the overlay', () => {
        beginJson();
        vi.advanceTimersByTime(1500);
        expect(importTask.getSnapshot().visible).toBe(false);

        importTask.finish();
        vi.advanceTimersByTime(5000);

        expect(importTask.getSnapshot().visible).toBe(false);
        expect(importTask.getSnapshot().active).toBe(false);
    });

    test('shows after two seconds and holds the finished frame before hiding', () => {
        beginJson();
        vi.advanceTimersByTime(1999);
        expect(importTask.getSnapshot().visible).toBe(false);

        vi.advanceTimersByTime(1);
        expect(importTask.getSnapshot().visible).toBe(true);

        importTask.finish();
        expect(importTask.getSnapshot().done).toBe(true);
        expect(importTask.getSnapshot().overall).toBe(1);

        vi.advanceTimersByTime(800);
        expect(importTask.getSnapshot().visible).toBe(true);

        vi.advanceTimersByTime(150);
        expect(importTask.getSnapshot().visible).toBe(false);
    });

    test('weights progress by bytes and keeps counts consistent', () => {
        beginJson();
        importTask.setFiles([
            { id: 'card', path: 'card.json', bytes: 1000, kind: 'card', state: 'done' },
            { id: 'a', path: 'assets/a.png', bytes: 3000, kind: 'asset' },
            { id: 'b', path: 'assets/b.png', bytes: 1000, kind: 'asset' },
        ]);

        let snapshot = importTask.getSnapshot();
        expect(snapshot.total).toBe(3);
        expect(snapshot.completed).toBe(1);
        expect(snapshot.assetsTotal).toBe(2);
        expect(snapshot.overall).toBeCloseTo(0.2, 4);

        importTask.startFile('a');
        importTask.setFileProgress('a', 0.5);
        vi.advanceTimersByTime(50);

        snapshot = importTask.getSnapshot();
        expect(snapshot.overall).toBeCloseTo(0.5, 4);
        expect(snapshot.current.id).toBe('a');
        expect(snapshot.assetsDone).toBe(0);

        importTask.finishFile('a');
        snapshot = importTask.getSnapshot();
        expect(snapshot.overall).toBeCloseTo(0.8, 4);
        expect(snapshot.completed).toBe(2);
        expect(snapshot.assetsDone).toBe(1);
        expect(snapshot.current).toBe(null);
    });

    test('separates skipped files from written ones', () => {
        beginJson();
        importTask.setFiles([
            { id: 'a', path: 'assets/a.png', bytes: 1000, kind: 'asset', state: 'done' },
            { id: 'b', path: 'assets/b.png', bytes: 1000, kind: 'asset' },
        ]);
        importTask.startFile('b');
        importTask.finishFile('b', { failed: true });

        const snapshot = importTask.getSnapshot();
        expect(snapshot.completed).toBe(1);
        expect(snapshot.skipped).toBe(1);
        expect(snapshot.files.find((file) => file.id === 'b').state).toBe('failed');
    });

    test('abort drops the overlay immediately, even after the gate', () => {
        beginJson();
        vi.advanceTimersByTime(2000);
        expect(importTask.getSnapshot().visible).toBe(true);

        importTask.abort();
        expect(importTask.getSnapshot().visible).toBe(false);
        expect(importTask.getSnapshot().active).toBe(false);
    });

    test('starting a new task resets the previous one', () => {
        beginJson();
        vi.advanceTimersByTime(2000);
        expect(importTask.getSnapshot().visible).toBe(true);

        importTask.begin({ format: 'CHARX', fileName: 'Nora Bennett.charx', bytes: 38105307, kind: 'source' });
        expect(importTask.getSnapshot().visible).toBe(false);
        expect(importTask.getSnapshot().active).toBe(true);
        expect(importTask.getSnapshot().fileName).toBe('Nora Bennett.charx');

        vi.advanceTimersByTime(2000);
        expect(importTask.getSnapshot().visible).toBe(true);
    });

    test('ignores progress for unknown or finished files', () => {
        beginJson();
        importTask.setFiles([{ id: 'a', path: 'assets/a.png', bytes: 1000, kind: 'asset', state: 'done' }]);
        vi.advanceTimersByTime(50);

        importTask.setFileProgress('missing', 0.5);
        importTask.setFileProgress('a', 0.2);
        importTask.startFile('a');
        vi.advanceTimersByTime(50);

        const snapshot = importTask.getSnapshot();
        expect(snapshot.overall).toBe(1);
        expect(snapshot.files[0].state).toBe('done');
    });
});
