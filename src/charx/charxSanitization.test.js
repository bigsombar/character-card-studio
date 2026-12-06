import { beforeEach, describe, expect, test, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { BlobReader, Uint8ArrayWriter, ZipReader } from '@zip.js/zip.js';

import exportCharx from './charxExport';
import importCharx from './charxImport';
import { detectAnimation } from '../assets/mediaProbe';
import { getAsset } from '../storage/assetStore';
import { resetEditorDb } from '../storage/db';
import { sampleCard } from '../test/cardFixtures';
import {
    collectChunkTypes,
    collectTextKeywords,
    encodeFixtureChunk,
    encodePngBase64,
    insertFixtureChunkBeforeIend,
    makePngFixture,
} from '../test/pngTestKit';

// zip.js BlobWriter mixes realms under jsdom on Node 22 and can stringify the archive.
// Use Node's Blob for this suite only; the app/browser always has one native Blob realm.
globalThis.Blob = NodeBlob;

vi.mock('../assets/thumbnails', () => ({
    createThumbnail: vi.fn().mockResolvedValue(null),
}));

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const DEFAULT_IDAT = new Uint8Array([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]);
const PRIVATE_TEXT = 'hunter2-private-prompt';

function joinBytes(parts) {
    const size = parts.reduce((total, part) => total + part.length, 0);
    const output = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
        output.set(part, offset);
        offset += part.length;
    }
    return output;
}

function textChunk(keyword, text) {
    const payload = new TextEncoder().encode(`${keyword}\u0000${text}`);
    return encodeFixtureChunk('tEXt', payload);
}

/** PNG fixture that carries private EXIF, a private text prompt and a protected card payload. */
function makeMetadataPng() {
    let png = makePngFixture();
    png = insertFixtureChunkBeforeIend(png, encodeFixtureChunk('eXIf', new TextEncoder().encode('Exif\u0000\u0000private')));
    png = insertFixtureChunkBeforeIend(png, textChunk('parameters', PRIVATE_TEXT));
    png = insertFixtureChunkBeforeIend(png, textChunk('ccv3', 'eyJzcGVjIjoiY2hhcmFfY2FyZF92MyJ9'));
    return png;
}

/** Minimal APNG container: IHDR, acTL before IDAT, one IDAT and IEND. */
function makeApngFixture() {
    const ihdr = new Uint8Array(13);
    const ihdrView = new DataView(ihdr.buffer);
    ihdrView.setUint32(0, 2);
    ihdrView.setUint32(4, 2);
    ihdr[8] = 8;
    ihdr[9] = 6;

    const actl = new Uint8Array(8);
    const actlView = new DataView(actl.buffer);
    actlView.setUint32(0, 1); // num_frames
    actlView.setUint32(4, 0); // num_plays (0 = loop forever)

    return joinBytes([
        new Uint8Array(PNG_SIGNATURE),
        encodeFixtureChunk('IHDR', ihdr),
        encodeFixtureChunk('acTL', actl),
        encodeFixtureChunk('IDAT', DEFAULT_IDAT),
        encodeFixtureChunk('IEND'),
    ]).buffer;
}

function charxCard(png, overrides = {}) {
    return sampleCard({
        name: 'CHARX Sanitization',
        assets: [{
            type: 'icon',
            name: 'main',
            ext: 'png',
            uri: `data:image/png;base64,${encodePngBase64(png)}`,
        }],
        ...overrides,
    });
}

async function asFile(blob, name) {
    return new File([await blob.arrayBuffer()], name, {type: blob.type || 'application/zip'});
}

function pathForUri(uri) {
    return uri.replace(/^embeded:\/\//, '');
}

async function openArchive(blob) {
    const reader = new ZipReader(new BlobReader(blob), {useWebWorkers: false, useCompressionStream: false});
    return {reader, entries: await reader.getEntries()};
}

async function readEntryBytes(blob, path) {
    const {reader, entries} = await openArchive(blob);
    try {
        const entry = entries.find((candidate) => !candidate.directory && candidate.filename === path);
        expect(entry, `archive is missing ${path}`).toBeTruthy();
        const bytes = await entry.getData(new Uint8ArrayWriter());
        return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    } finally {
        await reader.close();
    }
}

async function readCardJson(blob) {
    const bytes = await readEntryBytes(blob, 'card.json');
    return JSON.parse(new TextDecoder().decode(bytes));
}

async function storedBytes(uri) {
    const record = await getAsset(uri);
    expect(record, `asset ${uri} was not stored`).toBeTruthy();
    return new Uint8Array(await record.blob.arrayBuffer());
}

function assetIdentity(asset) {
    return {
        uri: asset.uri,
        ext: asset.ext,
        type: asset.type,
        name: asset.name,
    };
}

describe('CHARX export sanitization', () => {
    beforeEach(async () => {
        localStorage.clear();
        await resetEditorDb();
    });

    test('strips private PNG metadata by default while keeping card payloads and paths', async () => {
        const png = makeMetadataPng();
        const card = charxCard(png);

        // The fixture really carries what the sanitizer is expected to remove or keep.
        const fixtureTypes = collectChunkTypes(png);
        expect(fixtureTypes).toContain('eXIf');
        expect(collectTextKeywords(png)).toEqual(expect.arrayContaining(['parameters', 'ccv3']));

        const stripped = await exportCharx(card, {useWebWorkers: false, stripMetadata: true});
        const path = pathForUri(stripped.card.data.assets[0].uri);
        const entry = await readEntryBytes(stripped.blob, path);
        const entryTypes = collectChunkTypes(entry);

        expect(entryTypes).not.toContain('eXIf');
        expect(collectTextKeywords(entry)).not.toContain('parameters');
        expect(collectTextKeywords(entry)).toContain('ccv3');
        expect(entryTypes).toContain('IDAT');
        expect([...entry.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
        expect(stripped.warnings.map((warning) => warning.code)).toContain('CHARX_METADATA_STRIPPED');

        // Sanitizing the bytes must not rename or retype anything in card.json.
        const untouched = await exportCharx(card, {useWebWorkers: false, stripMetadata: false});
        const strippedCard = await readCardJson(stripped.blob);
        const untouchedCard = await readCardJson(untouched.blob);
        expect(assetIdentity(strippedCard.data.assets[0])).toEqual(assetIdentity(untouchedCard.data.assets[0]));
        expect(strippedCard.data.assets).toHaveLength(untouchedCard.data.assets.length);

        // Import must succeed and persist the sanitized copy, not the original metadata.
        const imported = await importCharx(
            await asFile(stripped.blob, 'sanitized.charx'),
            {useWebWorkers: false},
        );
        expect(imported.warnings.filter((warning) => warning.code === 'CHARX_ASSET_IMPORT_FAILED')).toEqual([]);
        expect(imported.card.data.assets).toHaveLength(1);

        const stored = await storedBytes(imported.card.data.assets[0].uri);
        const storedTypes = collectChunkTypes(stored);
        expect(collectTextKeywords(stored)).toContain('ccv3');
        expect(storedTypes).not.toContain('eXIf');
        expect(collectTextKeywords(stored)).not.toContain('parameters');
    });

    test('keeps PNG bytes untouched when stripMetadata is false', async () => {
        const png = makeMetadataPng();
        const card = charxCard(png);

        const exported = await exportCharx(card, {useWebWorkers: false, stripMetadata: false});
        const path = pathForUri(exported.card.data.assets[0].uri);
        const entry = await readEntryBytes(exported.blob, path);

        expect(collectChunkTypes(entry)).toContain('eXIf');
        expect(collectTextKeywords(entry)).toContain('parameters');
        expect([...entry]).toEqual([...new Uint8Array(png)]);
        expect(exported.warnings.map((warning) => warning.code)).not.toContain('CHARX_METADATA_STRIPPED');
    });

    test('keeps APNG animation chunks through sanitization, export and import', async () => {
        const apng = makeApngFixture();
        const card = charxCard(apng);

        const exported = await exportCharx(card, {useWebWorkers: false, stripMetadata: true});
        const path = pathForUri(exported.card.data.assets[0].uri);
        const entry = await readEntryBytes(exported.blob, path);
        expect(collectChunkTypes(entry)).toContain('acTL');
        expect(detectAnimation(entry)).toEqual({animated: true, format: 'apng'});

        const imported = await importCharx(
            await asFile(exported.blob, 'animated.charx'),
            {useWebWorkers: false},
        );
        expect(imported.card.data.assets).toHaveLength(1);

        const stored = await storedBytes(imported.card.data.assets[0].uri);
        const storedTypes = collectChunkTypes(stored);
        expect(storedTypes).toContain('acTL');
        expect(storedTypes).toContain('IDAT');
        expect(detectAnimation(stored)).toEqual({animated: true, format: 'apng'});
    });

    test('RisuAI compatibility round-trip still restores embeded URIs when sanitizing', async () => {
        const deskUri = 'embeded://assets/background/images/desk.png';
        const dataUri = `data:image/png;base64,${encodePngBase64(makeMetadataPng())}`;
        const description = `![Desk](${deskUri})`;
        const card = sampleCard({
            name: 'Risu sanitized',
            description,
            assets: [{type: 'background', name: 'desk', ext: 'png', uri: dataUri}],
        });

        const exported = await exportCharx(card, {
            useWebWorkers: false,
            risuCompat: true,
            stripMetadata: true,
        });
        expect(exported.card.data.description).toBe('{{image::desk}}');
        expect(exported.card.data.assets).toHaveLength(2);
        expect(exported.warnings.map((warning) => warning.code)).toContain('CHARX_METADATA_STRIPPED');

        const imported = await importCharx(
            await asFile(exported.blob, 'risu-sanitized.charx'),
            {useWebWorkers: false},
        );

        expect(imported.card.data.description).toBe(description);
        expect(imported.card.data.assets).toHaveLength(1);
        expect(imported.card.data.assets.some((asset) => asset.type === 'x-risu-asset')).toBe(false);

        const stored = await storedBytes(imported.card.data.assets[0].uri);
        expect(collectChunkTypes(stored)).not.toContain('eXIf');
    });

    test('SillyTavern compatibility round-trip still restores embeded URIs when sanitizing', async () => {
        const happyUri = 'embeded://assets/emotion/images/happy.png';
        const iconUri = 'embeded://assets/icon/images/main.png';
        const png = makeMetadataPng();
        const dataUri = `data:image/png;base64,${encodePngBase64(png)}`;
        const firstMes = `![Happy](${happyUri}) and ![Portrait](${iconUri})`;
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: firstMes,
            assets: [
                {type: 'emotion', name: 'happy', ext: 'png', uri: dataUri},
                {type: 'icon', name: 'main', ext: 'png', uri: dataUri},
            ],
        });

        const exported = await exportCharx(card, {
            useWebWorkers: false,
            sillyTavernCompat: true,
            stripMetadata: true,
        });
        expect(exported.card.data.first_mes).toBe(
            '![Happy](/characters/Nora%20Bennett/happy.png) and ![Portrait](/user/images/Nora%20Bennett/main.png)',
        );
        expect(exported.card.data.assets).toHaveLength(3);
        expect(exported.entries).toHaveLength(3);

        const imported = await importCharx(
            await asFile(exported.blob, 'st-sanitized.charx'),
            {useWebWorkers: false},
        );

        expect(imported.card.data.first_mes).toBe(firstMes);
        expect(imported.card.data.assets).toHaveLength(2);
        expect(imported.card.data.assets.some((asset) => asset.type === 'other')).toBe(false);
        expect(imported.card.data.assets).toContainEqual(expect.objectContaining({type: 'icon', name: 'main'}));

        const stored = await storedBytes(iconUri);
        expect(collectTextKeywords(stored)).toContain('ccv3');
        expect(collectChunkTypes(stored)).not.toContain('eXIf');
    });
});
