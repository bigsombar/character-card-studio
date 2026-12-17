import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

import exportCharx from './charxExport';
import importCharx from './charxImport';
import { getAsset, putAsset } from '../storage/assetStore';
import { resetEditorDb } from '../storage/db';
import { sampleCard } from '../test/cardFixtures';
import { makePngFixture, encodePngBase64 } from '../test/pngTestKit';

// zip.js BlobWriter mixes realms under jsdom on Node 22 and can stringify the archive.
// Use Node's Blob for this suite only; the app/browser always has one native Blob realm.
globalThis.Blob = NodeBlob;

vi.mock('../assets/thumbnails', () => ({
    createThumbnail: vi.fn().mockResolvedValue(null),
}));

const BLANK_PNG = encodePngBase64(makePngFixture());

function charxCard() {
    return sampleCard({
        name: 'CHARX Roundtrip',
        assets: [{
            type: 'icon',
            name: 'main',
            ext: 'png',
            uri: `data:image/png;base64,${BLANK_PNG}`,
        }],
    });
}

async function asFile(blob, name) {
    return new File([await blob.arrayBuffer()], name, {type: blob.type || 'application/zip'});
}

function crc32(bytes) {
    let crc = 0xffffffff;
    for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) {
            crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a deliberately malformed ZIP for security tests. zip.js refuses to write unsafe
 * names itself, so the bytes are assembled manually with the stored (uncompressed) method.
 */
function makeStoredZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const [name, text] of entries) {
        const nameBytes = encoder.encode(name);
        const data = encoder.encode(text);
        const checksum = crc32(data);

        const local = new Uint8Array(30 + nameBytes.length);
        const localView = new DataView(local.buffer);
        localView.setUint32(0, 0x04034b50, true);
        localView.setUint16(4, 20, true);
        localView.setUint32(14, checksum, true);
        localView.setUint32(18, data.length, true);
        localView.setUint32(22, data.length, true);
        localView.setUint16(26, nameBytes.length, true);
        local.set(nameBytes, 30);
        localParts.push(local, data);

        const central = new Uint8Array(46 + nameBytes.length);
        const centralView = new DataView(central.buffer);
        centralView.setUint32(0, 0x02014b50, true);
        centralView.setUint16(4, 20, true);
        centralView.setUint16(6, 20, true);
        centralView.setUint32(16, checksum, true);
        centralView.setUint32(20, data.length, true);
        centralView.setUint32(24, data.length, true);
        centralView.setUint16(28, nameBytes.length, true);
        centralView.setUint32(42, offset, true);
        central.set(nameBytes, 46);
        centralParts.push(central);

        offset += local.length + data.length;
    }

    const centralSize = centralParts.reduce((size, part) => size + part.length, 0);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, entries.length, true);
    endView.setUint16(10, entries.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, offset, true);

    const parts = [...localParts, ...centralParts, end];
    const output = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
    let position = 0;
    for (const part of parts) {
        output.set(part, position);
        position += part.length;
    }
    return output;
}

describe('CHARX export/import', () => {
    beforeEach(async () => {
        localStorage.clear();
        await resetEditorDb();
    });

    test('round-trips card.json and an embedded icon asset', async () => {
        const exported = await exportCharx(charxCard(), {useWebWorkers: false});
        expect(exported.blob.size).toBeGreaterThan(0);
        expect(exported.card.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/icon\/images\//);
        expect(exported.card.data.extensions.character_card_studio).toBeUndefined();
        expect(exported.warnings).toEqual([]);

        const imported = await importCharx(
            await asFile(exported.blob, 'roundtrip.charx'),
            {useWebWorkers: false},
        );

        expect(imported.card.data.name).toBe('CHARX Roundtrip');
        expect(imported.card.data.assets).toHaveLength(1);
        expect(imported.card.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/icon\/images\//);
    });

    test('rewrites text references when an asset path is normalised for the archive', async () => {
        const oldUri = 'embeded://assets/icon/images/my portrait.png';
        const png = new Blob([Buffer.from(BLANK_PNG, 'base64')], {type: 'image/png'});
        await putAsset({
            uri: oldUri,
            blob: png,
            mime: 'image/png',
            size: png.size,
            ext: 'png',
            mediaKind: 'image',
            name: 'main',
        });

        const card = sampleCard({
            name: 'Normalised path',
            description: `![Portrait](${oldUri}) and more`,
            first_mes: `Hello ![Portrait](${oldUri})`,
            character_book: {
                name: 'Book',
                extensions: {},
                entries: [{
                    keys: ['k'],
                    content: `Lore ![Portrait](${oldUri})`,
                    enabled: true,
                    insertion_order: 0,
                    use_regex: false,
                    extensions: {},
                }],
            },
            assets: [{type: 'icon', name: 'main', ext: 'png', uri: oldUri}],
        });

        const exported = await exportCharx(card, {useWebWorkers: false});
        const newUri = exported.card.data.assets[0].uri;

        expect(newUri).not.toBe(oldUri);
        expect(exported.card.data.description).toBe(`![Portrait](${newUri}) and more`);
        expect(exported.card.data.first_mes).toBe(`Hello ![Portrait](${newUri})`);
        expect(exported.card.data.character_book.entries[0].content).toBe(`Lore ![Portrait](${newUri})`);
        // The archive really contains the file the rewritten text points at.
        expect(exported.entries.map((entry) => entry.path)).toContain(newUri.slice('embeded://'.length));
        expect(exported.warnings).toEqual([]);
    });

    test('importAssets: false reads card.json without overwriting stored media', async () => {
        const card = sampleCard({
            name: 'Lorebook donor',
            character_book: {
                name: 'Donor book',
                extensions: {},
                entries: [{
                    keys: ['donor'],
                    content: 'Entry from the donor archive.',
                    enabled: true,
                    insertion_order: 0,
                    use_regex: false,
                    extensions: {},
                }],
            },
            assets: [{type: 'icon', name: 'main', ext: 'png', uri: `data:image/png;base64,${BLANK_PNG}`}],
        });

        const exported = await exportCharx(card, {useWebWorkers: false});
        const uri = exported.card.data.assets[0].uri;
        const openCardBytes = new Blob(['x'.repeat(1234)]);

        // The open card already owns the same global URI with different bytes.
        await putAsset({
            uri,
            blob: openCardBytes,
            mime: 'image/png',
            size: openCardBytes.size,
            ext: 'png',
            mediaKind: 'image',
            name: 'main',
        });

        const file = await asFile(exported.blob, 'lorebook-only.charx');
        const imported = await importCharx(file, {useWebWorkers: false, importAssets: false});

        expect(imported.card.data.character_book.name).toBe('Donor book');
        expect(imported.card.data.assets).toHaveLength(1);
        expect(imported.card.data.assets[0].uri).toBe(uri);
        const untouched = await getAsset(uri);
        expect(untouched.blob.size).toBe(1234);

        // Control: a full import still stores the archive asset, so the guard is not a no-op.
        await importCharx(await asFile(exported.blob, 'full-import.charx'), {useWebWorkers: false});
        const replaced = await getAsset(uri);
        expect(replaced.blob.size).not.toBe(1234);
    });

    test('warns and keeps the metadata of an embedded asset whose data is missing', async () => {
        const asset = {
            type: 'icon',
            name: 'main',
            ext: 'png',
            uri: 'embeded://assets/icon/images/missing.png',
            custom_field: {keep: true},
        };
        const card = sampleCard({name: 'Missing asset', assets: [asset]});

        const exported = await exportCharx(card, {useWebWorkers: false});
        expect(exported.warnings.map((warning) => warning.code)).toContain('CHARX_ASSET_MISSING');
        expect(exported.card.data.assets).toEqual([asset]);
        expect(exported.entries).toEqual([]);
    });

    test('adds a RisuAI compatibility layer without duplicating archive entries', async () => {
        const dataUri = `data:image/png;base64,${BLANK_PNG}`;
        const deskUri = 'embeded://assets/background/images/desk.png';
        const happyUri = 'embeded://assets/emotion/images/happy.png';
        const card = sampleCard({
            name: 'Risu compat',
            first_mes: `![Desk](${deskUri}) and ![Happy](${happyUri})`,
            assets: [
                {type: 'background', name: 'desk', ext: 'png', uri: dataUri},
                {type: 'emotion', name: 'happy', ext: 'png', uri: dataUri},
            ],
        });

        const exported = await exportCharx(card, {useWebWorkers: false, risuCompat: true});

        expect(exported.risuCompat).toEqual({converted: 2, mirrors: 1});
        expect(exported.card.data.first_mes).toBe('{{image::desk}} and {{emotion::happy}}');
        expect(exported.card.data.assets).toHaveLength(3);
        expect(exported.card.data.assets).toContainEqual({
            type: 'x-risu-asset',
            name: 'desk',
            ext: 'png',
            uri: deskUri,
        });
        // Mirrors reuse the same archive entries.
        expect(exported.entries).toHaveLength(2);
        // The editor card is never mutated by the compatibility export.
        expect(card.data.assets).toHaveLength(2);
        expect(card.data.first_mes).toContain(deskUri);

        const standard = await exportCharx(card, {useWebWorkers: false});
        expect(standard.risuCompat).toBeNull();
        expect(standard.card.data.first_mes).toContain(deskUri);
        expect(standard.card.data.assets.some((asset) => asset.type === 'x-risu-asset')).toBe(false);
    });

    test('points inline media at SillyTavern asset paths without changing the archive', async () => {
        const dataUri = `data:image/png;base64,${BLANK_PNG}`;
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Happy](embeded://assets/emotion/images/happy.png) and ![Desk](embeded://assets/background/images/desk.png)',
            assets: [
                {type: 'emotion', name: 'happy', ext: 'png', uri: dataUri},
                {type: 'background', name: 'desk', ext: 'png', uri: dataUri},
            ],
        });

        const exported = await exportCharx(card, {useWebWorkers: false, sillyTavernCompat: true});
        const standard = await exportCharx(card, {useWebWorkers: false});

        expect(exported.sillyTavernCompat).toEqual({converted: 2, renamed: 0, mirrors: 0});
        expect(exported.card.data.first_mes).toBe(
            '![Happy](/characters/Nora%20Bennett/happy.png) and ![Desk](/characters/Nora%20Bennett/backgrounds/desk.png)',
        );
        // Assets keep their canonical URIs so SillyTavern can extract them.
        expect(exported.card.data.assets).toHaveLength(2);
        expect(exported.card.data.assets[0].uri).toMatch(/^embeded:\/\/assets\/emotion\/images\//);
        expect(exported.entries).toEqual(standard.entries);
        // The editor card and the standard export stay untouched.
        expect(card.data.first_mes).toContain('embeded://');
        expect(standard.sillyTavernCompat).toBeNull();
        expect(standard.card.data.first_mes).toContain('embeded://');
    });

    test('adds a unique archive entry for a referenced portrait in SillyTavern mode', async () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            description: '![Portrait](embeded://assets/icon/images/main.png)',
            assets: [{type: 'icon', name: 'main', ext: 'png', uri: `data:image/png;base64,${BLANK_PNG}`}],
        });

        const exported = await exportCharx(card, {useWebWorkers: false, sillyTavernCompat: true});

        expect(exported.sillyTavernCompat).toEqual({converted: 1, renamed: 0, mirrors: 1});
        expect(exported.card.data.description).toBe('![Portrait](/user/images/Nora%20Bennett/main.png)');
        expect(exported.card.data.assets[1]).toEqual({
            type: 'other',
            name: 'main',
            ext: 'png',
            uri: 'embeded://assets/other/images/main.png',
        });
        expect(exported.entries.map((entry) => entry.path)).toEqual([
            'assets/icon/images/main.png',
            'assets/other/images/main.png',
        ]);
    });

    test('restores a RisuAI compatibility export on import and re-exports without duplicates', async () => {
        const deskUri = 'embeded://assets/background/images/desk.png';
        const happyUri = 'embeded://assets/emotion/images/happy.png';
        const dataUri = `data:image/png;base64,${BLANK_PNG}`;
        const card = sampleCard({
            name: 'Risu return',
            first_mes: `![Desk](${deskUri}) and ![Happy](${happyUri})`,
            assets: [
                {type: 'background', name: 'desk', ext: 'png', uri: dataUri},
                {type: 'emotion', name: 'happy', ext: 'png', uri: dataUri},
            ],
        });

        const exported = await exportCharx(card, {useWebWorkers: false, risuCompat: true});
        expect(exported.card.data.first_mes).toBe('{{image::desk}} and {{emotion::happy}}');
        expect(exported.entries).toHaveLength(2);

        const imported = await importCharx(
            await asFile(exported.blob, 'risu-return.charx'),
            {useWebWorkers: false},
        );

        expect(imported.card.data.first_mes).toBe(card.data.first_mes);
        expect(imported.card.data.assets).toHaveLength(2);
        expect(imported.card.data.assets.some((asset) => asset.type === 'x-risu-asset')).toBe(false);
        expect(imported.card.data.extensions.character_card_studio).toBeUndefined();
        expect(imported.warnings).toEqual([]);

        const again = await exportCharx(imported.card, {useWebWorkers: false, risuCompat: true});
        expect(again.card.data.first_mes).toBe(exported.card.data.first_mes);
        expect(again.entries).toHaveLength(2);
    });

    test('restores a SillyTavern compatibility export and drops the portrait mirror', async () => {
        const happyUri = 'embeded://assets/emotion/images/happy.png';
        const iconUri = 'embeded://assets/icon/images/main.png';
        const dataUri = `data:image/png;base64,${BLANK_PNG}`;
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: `![Happy](${happyUri}) and ![Portrait](${iconUri})`,
            assets: [
                {type: 'emotion', name: 'happy', ext: 'png', uri: dataUri},
                {type: 'icon', name: 'main', ext: 'png', uri: dataUri},
            ],
        });

        const exported = await exportCharx(card, {useWebWorkers: false, sillyTavernCompat: true});
        expect(exported.card.data.first_mes).toBe(
            '![Happy](/characters/Nora%20Bennett/happy.png) and ![Portrait](/user/images/Nora%20Bennett/main.png)',
        );
        expect(exported.card.data.assets).toHaveLength(3);
        expect(exported.entries).toHaveLength(3);

        const imported = await importCharx(
            await asFile(exported.blob, 'st-return.charx'),
            {useWebWorkers: false},
        );

        expect(imported.card.data.first_mes).toBe(card.data.first_mes);
        expect(imported.card.data.assets).toHaveLength(2);
        expect(imported.card.data.assets.some((asset) => asset.type === 'other')).toBe(false);
        expect(imported.card.data.extensions.character_card_studio).toBeUndefined();
        expect(imported.warnings).toEqual([]);

        const again = await exportCharx(imported.card, {useWebWorkers: false, sillyTavernCompat: true});
        expect(again.card.data.first_mes).toBe(exported.card.data.first_mes);
        expect(again.card.data.assets).toHaveLength(3);
        expect(again.entries).toHaveLength(3);
    });

    test('rejects an archive without card.json', async () => {
        const blobWriter = new BlobWriter('application/zip');
        const writer = new ZipWriter(blobWriter, {useWebWorkers: false, useCompressionStream: false});
        await writer.add('readme.txt', new TextReader('not a card'));
        await writer.close();
        const blob = await blobWriter.getData();

        await expect(importCharx(
            await asFile(blob, 'bad.charx'),
            {useWebWorkers: false},
        )).rejects.toThrow(/card\.json/i);
    });

    test('rejects archives with unsafe entry paths', async () => {
        const bytes = makeStoredZip([
            ['card.json', JSON.stringify(charxCard())],
            ['../evil.txt', 'escape attempt'],
        ]);

        await expect(importCharx(
            new File([bytes], 'zip-slip.charx', {type: 'application/zip'}),
            {useWebWorkers: false},
        )).rejects.toThrow(/unsafe filename/i);
    });

    test('rejects encrypted archives', async () => {
        const blobWriter = new BlobWriter('application/zip');
        const writer = new ZipWriter(blobWriter, {useWebWorkers: false, useCompressionStream: false, password: 'secret'});
        await writer.add('card.json', new TextReader(JSON.stringify(charxCard())), {password: 'secret'});
        await writer.close();
        const blob = await blobWriter.getData();

        await expect(importCharx(
            await asFile(blob, 'encrypted.charx'),
            {useWebWorkers: false},
        )).rejects.toThrow(/encrypted/i);
    });

    test('rejects corrupt archives and invalid card.json', async () => {
        await expect(importCharx(
            new File([new Uint8Array([80, 75, 3, 4, 0, 0, 0])], 'corrupt.charx', {type: 'application/zip'}),
            {useWebWorkers: false},
        )).rejects.toThrow();

        const blobWriter = new BlobWriter('application/zip');
        const writer = new ZipWriter(blobWriter, {useWebWorkers: false, useCompressionStream: false});
        await writer.add('card.json', new TextReader('{not json'));
        await writer.close();
        const blob = await blobWriter.getData();

        await expect(importCharx(
            await asFile(blob, 'invalid-json.charx'),
            {useWebWorkers: false},
        )).rejects.toThrow(/not valid JSON/i);
    });
});
