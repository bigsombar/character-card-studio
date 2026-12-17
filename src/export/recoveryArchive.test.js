import { describe, expect, test } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { BlobReader, TextWriter, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js';

import { buildRecoveryCharx } from './recoveryArchive';

globalThis.Blob = NodeBlob;

async function readArchive(blob) {
    const reader = new ZipReader(new BlobReader(blob), { useWebWorkers: false, useCompressionStream: false });
    const entries = await reader.getEntries();
    const result = {};
    for (const entry of entries) {
        if (entry.directory) continue;
        if (entry.filename === 'card.json') {
            result['card.json'] = await entry.getData(new TextWriter());
        } else {
            result[entry.filename] = [...await entry.getData(new Uint8ArrayWriter())];
        }
    }
    await reader.close();
    return result;
}

describe('buildRecoveryCharx', () => {
    test('keeps the raw card.json and packs all stored local assets safely', async () => {
        const rawJson = JSON.stringify({ spec: 'chara_card_v3', data: { name: 42 } }, null, 2);
        const assets = [
            { uri: 'embeded://assets/icon/images/main.png', blob: new Blob([Uint8Array.of(1, 2, 3)]), ext: 'png' },
            { uri: 'embeded://assets/icon/images/main.png', blob: new Blob([Uint8Array.of(4)]), ext: 'png' },
            { uri: 'embeded://../evil.png', blob: new Blob([Uint8Array.of(5, 6)]), ext: 'png' },
            { uri: 'https://example.com/voice.mp3', blob: new Blob([Uint8Array.of(7)]), ext: 'mp3' },
            { uri: 'embeded://assets/other/images/no-blob.png' },
        ];

        const archive = await buildRecoveryCharx(rawJson, assets);
        const entries = await readArchive(archive);

        expect(entries['card.json']).toBe(rawJson);
        expect(entries['assets/icon/images/main.png']).toEqual([1, 2, 3]);
        expect(entries['assets/icon/images/main-2.png']).toEqual([4]);
        expect(entries['assets/recovery/asset-3.png']).toEqual([5, 6]);
        expect(entries['assets/recovery/asset-4.mp3']).toEqual([7]);
        expect(Object.keys(entries).some((name) => name.includes('..'))).toBe(false);
    });

    test('rejects a missing or empty card.json payload', async () => {
        await expect(buildRecoveryCharx('', [])).rejects.toThrow(/serialized to JSON/i);
        await expect(buildRecoveryCharx(null, [])).rejects.toThrow(/serialized to JSON/i);
    });
});
