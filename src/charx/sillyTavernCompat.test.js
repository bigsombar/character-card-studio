import { describe, expect, test } from 'vitest';

import { sampleBook, sampleCard, sampleEntry } from '../test/cardFixtures';
import {
    convertCardForSillyTavern,
    sillyTavernBaseName,
    sillyTavernFolderName,
} from './sillyTavernCompat';

function asset(type, name, path) {
    return {
        type,
        name,
        ext: path.split('.').pop(),
        uri: `embeded://${path}`,
    };
}

const FOLDER = '/characters/Nora%20Bennett';

describe('convertCardForSillyTavern', () => {
    test('rewrites emotion images to the sprite folder SillyTavern fills', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Neutral](embeded://assets/emotion/images/neutral.png)\nHello.',
            assets: [asset('emotion', 'neutral', 'assets/emotion/images/neutral.png')],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.first_mes).toBe(`![Neutral](${FOLDER}/neutral.png)\nHello.`);
        expect(result.converted).toBe(1);
        expect(result.folder).toBe('Nora Bennett');
        expect(result.warnings).toEqual([]);
        // Only the exported copy is rewritten.
        expect(card.data.first_mes).toContain('embeded://');
    });

    test('rewrites backgrounds and other images to their SillyTavern folders', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            description: [
                '![Desk](embeded://assets/background/images/desk-after-hours.png)',
                '![Chibi](embeded://assets/other/images/nora-chibi.png)',
            ].join('\n'),
            assets: [
                asset('background', 'desk-after-hours', 'assets/background/images/desk-after-hours.png'),
                asset('other', 'nora-chibi', 'assets/other/images/nora-chibi.png'),
            ],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.description).toBe([
            `![Desk](${FOLDER}/backgrounds/desk_after_hours.png)`,
            `![Chibi](/user/images/Nora%20Bennett/nora_chibi.png)`,
        ].join('\n'));
        expect(result.converted).toBe(2);
    });

    test('keeps the markdown title and handles HTML images and BBCode', () => {
        const uri = 'embeded://assets/background/images/cover.png';
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                `![Cover](<${uri}> "Cover art")`,
                `<img src="${uri}" alt="cover" width="200">`,
                `[img]${uri}[/img]`,
            ].join('\n'),
            assets: [asset('background', 'cover', 'assets/background/images/cover.png')],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.first_mes).toBe([
            `![Cover](<${FOLDER}/backgrounds/cover.png> "Cover art")`,
            `<img src="${FOLDER}/backgrounds/cover.png" alt="cover" width="200">`,
            `[img]${FOLDER}/backgrounds/cover.png[/img]`,
        ].join('\n'));
        expect(result.converted).toBe(3);
    });

    test('rewrites greetings, multilingual notes and lorebook entries', () => {
        const uri = 'embeded://assets/other/images/scene.png';
        const card = sampleCard({
            name: 'Nora Bennett',
            alternate_greetings: [`![Scene](${uri})`],
            creator_notes_multilingual: {ru: `![Scene](${uri})`},
            assets: [asset('other', 'scene', 'assets/other/images/scene.png')],
            character_book: sampleBook({
                entries: [sampleEntry({content: `![Scene](${uri})`})],
            }),
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.alternate_greetings[0]).toBe(`![Scene](/user/images/Nora%20Bennett/scene.png)`);
        expect(result.card.data.creator_notes_multilingual.ru).toBe(`![Scene](/user/images/Nora%20Bennett/scene.png)`);
        expect(result.card.data.character_book.entries[0].content).toBe(`![Scene](/user/images/Nora%20Bennett/scene.png)`);
        expect(result.converted).toBe(3);
    });

    test('follows renamed asset URIs through the alias map', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Desk](embeded://assets/background/images/desk.png)',
            assets: [asset('background', 'desk', 'assets/background/images/main.png')],
        });
        const aliases = new Map([[
            'embeded://assets/background/images/desk.png',
            'embeded://assets/background/images/main.png',
        ]]);

        const result = convertCardForSillyTavern(card, {aliases});

        expect(result.card.data.first_mes).toBe(`![Desk](${FOLDER}/backgrounds/desk.png)`);
        expect(result.warnings).toEqual([]);
    });

    test('normalizes names the way SillyTavern does', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                '![A](embeded://assets/emotion/images/My%20Face.png)',
                '![B](embeded://assets/other/images/My%20Photo.png)',
            ].join('\n'),
            assets: [
                asset('emotion', 'My Face', 'assets/emotion/images/My%20Face.png'),
                asset('other', 'My Photo', 'assets/other/images/My%20Photo.png'),
            ],
        });

        const result = convertCardForSillyTavern(card);

        // Sprites use hyphens, every other category uses underscores.
        expect(result.card.data.first_mes).toBe([
            `![A](${FOLDER}/my-face.png)`,
            '![B](/user/images/Nora%20Bennett/my_photo.png)',
        ].join('\n'));
    });

    test('strips a duplicated image extension from the asset name', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![E](embeded://assets/emotion/images/happy.png)',
            assets: [asset('emotion', 'happy.png', 'assets/emotion/images/happy.png')],
        });

        expect(convertCardForSillyTavern(card).card.data.first_mes).toBe(`![E](${FOLDER}/happy.png)`);
    });

    test('disambiguates colliding file names and renames the asset it exports', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                '![One](embeded://assets/background/images/scene.png)',
                '![Two](embeded://assets/other/images/scene.png)',
            ].join('\n'),
            assets: [
                asset('background', 'scene', 'assets/background/images/scene.png'),
                asset('other', 'scene', 'assets/other/images/scene.png'),
            ],
        });

        const result = convertCardForSillyTavern(card);

        // Different SillyTavern folders, so no collision is expected here.
        expect(result.renamed).toBe(0);

        const sameFolder = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                '![One](embeded://assets/other/images/a.png)',
                '![Two](embeded://assets/other/images/b.png)',
            ].join('\n'),
            assets: [
                asset('other', 'scene', 'assets/other/images/a.png'),
                asset('other', 'scene', 'assets/other/images/b.png'),
            ],
        });

        const collided = convertCardForSillyTavern(sameFolder);

        expect(collided.card.data.first_mes).toBe([
            '![One](/user/images/Nora%20Bennett/scene.png)',
            '![Two](/user/images/Nora%20Bennett/scene-2.png)',
        ].join('\n'));
        expect(collided.renamed).toBe(1);
        expect(collided.card.data.assets[1].name).toBe('scene-2');
        // The archive URI is untouched, so SillyTavern can still extract the file.
        expect(collided.card.data.assets[1].uri).toBe('embeded://assets/other/images/b.png');
    });

    test('leaves audio, video and non-image assets untouched and reports them', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                '<audio controls src="embeded://assets/x_voice/audio/line.mp3"></audio>',
                '![Doc](embeded://assets/other/other/readme.pdf)',
            ].join('\n'),
            assets: [
                asset('x_voice', 'line', 'assets/x_voice/audio/line.mp3'),
                asset('other', 'readme', 'assets/other/other/readme.pdf'),
            ],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.converted).toBe(0);
        expect(result.card.data.first_mes).toContain('embeded://assets/x_voice/audio/line.mp3');
        expect(result.warnings.map((warning) => warning.code)).toEqual([
            'ST_REFERENCE_UNSUPPORTED',
            'ST_REFERENCE_UNSUPPORTED',
        ]);
    });

    test('mirrors a referenced icon so SillyTavern can serve the portrait', () => {
        const uri = 'embeded://assets/icon/images/nora-main.png';
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Portrait](embeded://assets/icon/images/nora-main.png)',
            assets: [asset('icon', 'main', 'assets/icon/images/nora-main.png')],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.first_mes).toBe('![Portrait](/user/images/Nora%20Bennett/main.png)');
        expect(result.mirrors).toBe(1);
        expect(result.card.data.assets).toHaveLength(2);
        expect(result.card.data.assets[1]).toEqual({
            type: 'other',
            name: 'main',
            ext: 'png',
            uri: 'embeded://assets/other/images/main.png',
        });
        expect(result.copies).toEqual([{from: uri, uri: 'embeded://assets/other/images/main.png'}]);
        expect(result.warnings).toEqual([]);
    });

    test('leaves unresolved references untouched and reports them', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Missing](embeded://assets/other/images/missing.png)',
            assets: [asset('other', 'present', 'assets/other/images/present.png')],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.card.data.first_mes).toContain('embeded://assets/other/images/missing.png');
        expect(result.converted).toBe(0);
        expect(result.warnings.map((warning) => warning.code)).toEqual(['ST_REFERENCE_MISSING']);
    });

    test('skips rewriting when the character name cannot become a SillyTavern folder', () => {
        const card = sampleCard({
            name: 'Nora/Bennett',
            first_mes: '![Happy](embeded://assets/emotion/images/happy.png)',
            assets: [asset('emotion', 'happy', 'assets/emotion/images/happy.png')],
        });

        const result = convertCardForSillyTavern(card);

        expect(result.converted).toBe(0);
        expect(result.card.data.first_mes).toContain('embeded://');
        expect(result.warnings.map((warning) => warning.code)).toEqual(['ST_CHARACTER_FOLDER_INVALID']);
    });

    test('does nothing when the card has no assets', () => {
        const card = sampleCard({first_mes: '![X](embeded://assets/other/images/x.png)'});
        const result = convertCardForSillyTavern(card);

        expect(result.card).toEqual(card);
        expect(result.converted).toBe(0);
        expect(result.warnings).toEqual([]);
    });
});

describe('sillyTavernFolderName', () => {
    test('accepts names that survive sanitize-filename unchanged', () => {
        expect(sillyTavernFolderName('Nora Bennett')).toBe('Nora Bennett');
        expect(sillyTavernFolderName('  Nora Bennett  ')).toBe('Nora Bennett');
    });

    test('rejects names SillyTavern cannot use as a folder', () => {
        expect(sillyTavernFolderName('Nora/Bennett')).toBe('');
        expect(sillyTavernFolderName('Nora: Bennett')).toBe('');
        expect(sillyTavernFolderName('')).toBe('');
        expect(sillyTavernFolderName('   ')).toBe('');
    });
});

describe('sillyTavernBaseName', () => {
    test('uses hyphens for sprites and underscores for everything else', () => {
        expect(sillyTavernBaseName('My Face', {useHyphens: true, fallback: 'sprite-0'})).toBe('my-face');
        expect(sillyTavernBaseName('My Face', {useHyphens: false, fallback: 'misc-0'})).toBe('my_face');
    });

    test('falls back when nothing usable is left', () => {
        expect(sillyTavernBaseName('', {useHyphens: true, fallback: 'Sprite-3'})).toBe('sprite-3');
        expect(sillyTavernBaseName('!!!', {useHyphens: false, fallback: 'Misc-3'})).toBe('misc-3');
    });
});
