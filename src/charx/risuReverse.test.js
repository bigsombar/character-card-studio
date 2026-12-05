import { describe, expect, test } from 'vitest';

import { sampleBook, sampleCard, sampleEntry } from '../test/cardFixtures';
import restoreCompatCard from './compatReverse';
import { convertCardForRisuAI } from './risuCompat';
import { restoreRisuHeuristic } from './risuReverse';

function asset(type, name, path) {
    return {
        type,
        name,
        ext: path.split('.').pop(),
        uri: `embeded://${path}`,
    };
}

describe('restoreRisuHeuristic', () => {
    test('converts macros through x-risu-asset aliases and removes the used mirrors', () => {
        const uri = 'embeded://assets/background/images/desk.png';
        const card = sampleCard({
            first_mes: '{{image::desk}}',
            assets: [
                asset('background', 'main', 'assets/background/images/desk.png'),
                {type: 'x-risu-asset', name: 'desk', ext: 'png', uri},
            ],
        });

        const result = restoreRisuHeuristic(card);

        expect(result.restored).toBe(true);
        expect(result.converted).toBe(1);
        expect(result.card.data.first_mes).toBe(`![Desk](${uri})`);
        expect(result.card.data.assets).toHaveLength(1);
        expect(result.card.data.assets[0].type).toBe('background');
    });

    test('restores image, audio, video and emotion macros', () => {
        const desk = 'embeded://assets/background/images/desk.png';
        const line = 'embeded://assets/x_voice/audio/line.mp3';
        const clip = 'embeded://assets/x_video/video/clip.mp4';
        const happy = 'embeded://assets/emotion/images/happy.png';
        const card = sampleCard({
            first_mes: '{{image::desk}} {{audio::line}} {{video::clip}} {{emotion::happy}}',
            assets: [
                asset('background', 'main', 'assets/background/images/desk.png'),
                {type: 'x-risu-asset', name: 'desk', ext: 'png', uri: desk},
                asset('x_voice', 'line', 'assets/x_voice/audio/line.mp3'),
                {type: 'x-risu-asset', name: 'line', ext: 'mp3', uri: line},
                asset('x_video', 'clip', 'assets/x_video/video/clip.mp4'),
                {type: 'x-risu-asset', name: 'clip', ext: 'mp4', uri: clip},
                asset('emotion', 'happy', 'assets/emotion/images/happy.png'),
            ],
        });

        const result = restoreRisuHeuristic(card);

        expect(result.card.data.first_mes).toBe([
            `![Desk](${desk})`,
            `<audio controls src="${line}"></audio>`,
            `<video controls src="${clip}"></video>`,
            `![Happy](${happy})`,
        ].join(' '));
        expect(result.card.data.assets.map((item) => item.type)).toEqual([
            'background',
            'x_voice',
            'x_video',
            'emotion',
        ]);
    });

    test('leaves unresolved macros untouched and reports them', () => {
        const uri = 'embeded://assets/background/images/desk.png';
        const card = sampleCard({
            first_mes: '{{image::desk}} {{image::missing}}',
            assets: [
                asset('background', 'main', 'assets/background/images/desk.png'),
                {type: 'x-risu-asset', name: 'desk', ext: 'png', uri},
            ],
        });

        const result = restoreRisuHeuristic(card);

        expect(result.card.data.first_mes).toContain(`![Desk](${uri})`);
        expect(result.card.data.first_mes).toContain('{{image::missing}}');
        expect(result.unresolved).toBe(1);
        expect(result.warnings.map((warning) => warning.code)).toContain('RISU_REVERSE_UNRESOLVED');
    });

    test('does not touch a native RisuAI card without canonical twins', () => {
        const uri = 'embeded://assets/background/images/desk.png';
        const card = sampleCard({
            first_mes: '{{image::desk}}',
            assets: [{type: 'x-risu-asset', name: 'desk', ext: 'png', uri}],
        });

        const result = restoreRisuHeuristic(card);

        expect(result.restored).toBe(false);
        expect(result.card.data.first_mes).toBe('{{image::desk}}');
    });
});

describe('RisuAI provenance round-trip', () => {
    test('restores the exact original markup and removes aliases', () => {
        const uri = 'embeded://assets/other/images/a.png';
        const original = `<img src="${uri}" alt="A"> ![A2](${uri})`;
        const card = sampleCard({
            first_mes: original,
            assets: [asset('other', 'a', 'assets/other/images/a.png')],
        });

        const converted = convertCardForRisuAI(card);
        expect(converted.card.data.first_mes).toBe('{{image::a}} {{image::a}}');
        const provenance = converted.card.data.extensions.character_card_studio.compat;
        expect(provenance.mode).toBe('risu');
        expect(provenance.references['data.first_mes']).toHaveLength(2);

        const restored = restoreCompatCard(converted.card);

        expect(restored.restored).toBe(true);
        expect(restored.mode).toBe('risu');
        expect(restored.card.data.first_mes).toBe(original);
        expect(restored.card.data.assets).toHaveLength(1);
        expect(restored.card.data.assets.some((item) => item.type === 'x-risu-asset')).toBe(false);
        expect(restored.card.data.extensions.character_card_studio).toBeUndefined();
        expect(restored.warnings).toEqual([]);
    });

    test('restores references in greetings, multilingual notes and lorebook entries', () => {
        const uri = 'embeded://assets/other/images/scene.png';
        const original = `![Scene](${uri})`;
        const card = sampleCard({
            alternate_greetings: [original],
            creator_notes_multilingual: {ru: original},
            assets: [asset('other', 'scene', 'assets/other/images/scene.png')],
            character_book: sampleBook({
                entries: [sampleEntry({content: original, comment: original})],
            }),
        });

        const converted = convertCardForRisuAI(card);
        const restored = restoreCompatCard(converted.card);

        expect(restored.card.data.alternate_greetings[0]).toBe(original);
        expect(restored.card.data.creator_notes_multilingual.ru).toBe(original);
        expect(restored.card.data.character_book.entries[0].content).toBe(original);
        expect(restored.card.data.character_book.entries[0].comment).toBe(original);
    });

    test('restores emotion macros without aliases', () => {
        const uri = 'embeded://assets/emotion/images/happy.png';
        const original = `![Happy face](${uri})`;
        const card = sampleCard({
            first_mes: original,
            assets: [asset('emotion', 'happy', 'assets/emotion/images/happy.png')],
        });

        const converted = convertCardForRisuAI(card);
        expect(converted.card.data.first_mes).toBe('{{emotion::happy}}');

        const restored = restoreCompatCard(converted.card);

        expect(restored.card.data.first_mes).toBe(original);
        expect(restored.card.data.assets).toHaveLength(1);
    });
});
