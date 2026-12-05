import { describe, expect, test } from 'vitest';

import { sampleCard } from '../test/cardFixtures';
import restoreCompatCard from './compatReverse';
import { convertCardForSillyTavern } from './sillyTavernCompat';
import {
    buildSillyTavernCandidates,
    parseSillyTavernPath,
    restoreSillyTavernHeuristic,
} from './sillyTavernReverse';

function asset(type, name, path) {
    return {
        type,
        name,
        ext: path.split('.').pop(),
        uri: `embeded://${path}`,
    };
}

describe('parseSillyTavernPath', () => {
    test('classifies sprites, backgrounds and other images', () => {
        expect(parseSillyTavernPath('/characters/Nora%20Bennett/happy.png')).toEqual({
            key: 'sprite\u0000happy.png',
            category: 'sprite',
            file: 'happy.png',
        });
        expect(parseSillyTavernPath('/characters/Nora%20Bennett/backgrounds/desk_after_hours.png')).toEqual({
            key: 'background\u0000desk_after_hours.png',
            category: 'background',
            file: 'desk_after_hours.png',
        });
        expect(parseSillyTavernPath('/user/images/Nora%20Bennett/nora_chibi.png')).toEqual({
            key: 'misc\u0000nora_chibi.png',
            category: 'misc',
            file: 'nora_chibi.png',
        });
    });

    test('rejects non-images, external URLs and malformed paths', () => {
        expect(parseSillyTavernPath('https://example.com/characters/Nora/happy.png')).toBeNull();
        expect(parseSillyTavernPath('/characters/Nora/happy.txt')).toBeNull();
        expect(parseSillyTavernPath('/characters/Nora/../happy.png')).toBeNull();
        expect(parseSillyTavernPath('/user/images/Nora/readme.pdf')).toBeNull();
        expect(parseSillyTavernPath('/characters/%E0%A4%A/happy.png')).toBeNull();
    });
});

describe('buildSillyTavernCandidates', () => {
    test('adds the pre-collision candidate for a renamed asset', () => {
        const assets = [
            asset('other', 'scene', 'assets/other/images/a.png'),
            asset('other', 'scene-2', 'assets/other/images/b.png'),
        ];

        const candidates = buildSillyTavernCandidates(assets);

        expect(candidates.get('misc\u0000scene.png')?.map((entry) => entry.uri)).toEqual([
            'embeded://assets/other/images/a.png',
        ]);
        expect(candidates.get('misc\u0000scene-2.png')?.map((entry) => entry.uri)).toEqual([
            'embeded://assets/other/images/b.png',
        ]);
    });
});

describe('restoreSillyTavernHeuristic', () => {
    test('restores sprite, background and other paths without provenance', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: [
                '![Happy](/characters/Nora%20Bennett/happy.png)',
                '![Desk](/characters/Nora%20Bennett/backgrounds/desk_after_hours.png)',
                '![Chibi](/user/images/Nora%20Bennett/nora_chibi.png)',
            ].join(' '),
            assets: [
                asset('emotion', 'happy', 'assets/emotion/images/happy.png'),
                asset('background', 'desk-after-hours', 'assets/background/images/desk-after-hours.png'),
                asset('other', 'nora-chibi', 'assets/other/images/nora-chibi.png'),
            ],
        });

        const result = restoreSillyTavernHeuristic(card);

        expect(result.restored).toBe(true);
        expect(result.converted).toBe(3);
        expect(result.card.data.first_mes).toBe([
            '![Happy](embeded://assets/emotion/images/happy.png)',
            '![Desk](embeded://assets/background/images/desk-after-hours.png)',
            '![Chibi](embeded://assets/other/images/nora-chibi.png)',
        ].join(' '));
    });

    test('leaves unresolved paths untouched and reports them', () => {
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: '![Missing](/characters/Nora%20Bennett/missing.png)',
            assets: [asset('emotion', 'happy', 'assets/emotion/images/happy.png')],
        });

        const result = restoreSillyTavernHeuristic(card);

        expect(result.restored).toBe(false);
        expect(result.card.data.first_mes).toContain('/characters/Nora%20Bennett/missing.png');
    });
});

describe('SillyTavern provenance round-trip', () => {
    test('restores the exact text, removes the portrait mirror and drops provenance', () => {
        const original = [
            '![Happy](embeded://assets/emotion/images/happy.png)',
            '![Desk](embeded://assets/background/images/desk-after-hours.png)',
            '![Chibi](embeded://assets/other/images/nora-chibi.png)',
            '![Portrait](embeded://assets/icon/images/main.png)',
        ].join(' ');
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: original,
            assets: [
                asset('emotion', 'happy', 'assets/emotion/images/happy.png'),
                asset('background', 'desk-after-hours', 'assets/background/images/desk-after-hours.png'),
                asset('other', 'nora-chibi', 'assets/other/images/nora-chibi.png'),
                asset('icon', 'main', 'assets/icon/images/main.png'),
            ],
        });

        const converted = convertCardForSillyTavern(card);
        expect(converted.card.data.first_mes).toContain('/characters/Nora%20Bennett/');
        expect(converted.card.data.first_mes).toContain('/user/images/Nora%20Bennett/main.png');
        expect(converted.card.data.assets).toHaveLength(5);
        expect(converted.card.data.extensions.character_card_studio.compat.mode).toBe('sillytavern');

        const restored = restoreCompatCard(converted.card);

        expect(restored.restored).toBe(true);
        expect(restored.mode).toBe('sillytavern');
        expect(restored.card.data.first_mes).toBe(original);
        expect(restored.card.data.assets).toHaveLength(4);
        expect(restored.card.data.assets.some((item) => item.type === 'other' && item.name === 'main')).toBe(false);
        expect(restored.card.data.extensions.character_card_studio).toBeUndefined();
        expect(restored.warnings).toEqual([]);
    });

    test('restores a collision-renamed asset name', () => {
        const original = [
            '![One](embeded://assets/other/images/a.png)',
            '![Two](embeded://assets/other/images/b.png)',
        ].join(' ');
        const card = sampleCard({
            name: 'Nora Bennett',
            first_mes: original,
            assets: [
                asset('other', 'scene', 'assets/other/images/a.png'),
                asset('other', 'scene', 'assets/other/images/b.png'),
            ],
        });

        const converted = convertCardForSillyTavern(card);
        expect(converted.renamed).toBe(1);
        expect(converted.card.data.assets[1].name).toBe('scene-2');

        const restored = restoreCompatCard(converted.card);

        expect(restored.card.data.first_mes).toBe(original);
        expect(restored.card.data.assets.map((item) => item.name)).toEqual(['scene', 'scene']);
    });
});
