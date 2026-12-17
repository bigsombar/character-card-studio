import { describe, expect, test } from 'vitest';

import {
    findAssetReferences,
    removeAssetReferences,
    removeAssetReferencesInData,
} from './references';

const URI = 'embeded://assets/background/images/scene.png';
const OTHER = 'embeded://assets/emotion/images/happy.png';

function sampleData(overrides = {}) {
    return {
        name: 'Demo',
        description: `Scene:\n![Scene](${URI})\nCaption: <img src="${URI}" alt="scene">`,
        first_mes: `Welcome ![Scene](${URI})!`,
        alternate_greetings: [`Alt ![Scene](${URI})`],
        group_only_greetings: [],
        creator_notes_multilingual: {de: `Notiz ![Szene](${URI})`},
        extensions: {custom: `Raw ${URI}`},
        assets: [{type: 'background', name: 'scene', ext: 'png', uri: URI}],
        character_book: {
            name: 'Book',
            entries: [
                {
                    name: 'Scene lore',
                    keys: ['scene'],
                    content: `Lore ![Scene](${URI}) and again ${URI}`,
                    extensions: {},
                },
            ],
        },
        ...overrides,
    };
}

describe('findAssetReferences', () => {
    test('lists every card location that uses the URI with readable labels', () => {
        const references = findAssetReferences(sampleData(), URI);

        expect(references).toEqual([
            {path: 'description', label: 'Description', occurrences: 2},
            {path: 'first_mes', label: 'First message', occurrences: 1},
            {path: 'alternate_greetings[0]', label: 'Alternate greeting 1', occurrences: 1},
            {path: 'creator_notes_multilingual.de', label: 'Creator notes (de)', occurrences: 1},
            {path: 'extensions.custom', label: 'extensions.custom', occurrences: 1},
            {path: 'character_book.entries[0].content', label: 'Lorebook entry "Scene lore" · Content', occurrences: 2},
        ]);
    });

    test('returns an empty list when there are no references or bad input', () => {
        expect(findAssetReferences(sampleData({description: 'plain', first_mes: '', alternate_greetings: [], creator_notes_multilingual: {}, extensions: {}, character_book: {name: 'Book', entries: []}}), URI)).toEqual([]);
        expect(findAssetReferences(null, URI)).toEqual([]);
        expect(findAssetReferences(sampleData(), '')).toEqual([]);
    });
});

describe('removeAssetReferences', () => {
    test('removes markdown and HTML markup that points at the URI', () => {
        const text = [
            'Intro',
            `![Scene](${URI})`,
            `Inline ![Scene](${URI}) here and [link](${URI}).`,
            `<img src="${URI}" alt="scene">`,
            `<audio controls src="${URI}"></audio>`,
            `<audio src="${URI}">fallback</audio>`,
            `Bare ${URI} end`,
            `Keep ![Happy](${OTHER})`,
        ].join('\n');

        const cleaned = removeAssetReferences(text, URI);

        expect(cleaned).not.toContain(URI);
        expect(cleaned).not.toContain('![Scene]');
        expect(cleaned).not.toContain('<audio');
        expect(cleaned).not.toContain('<img');
        expect(cleaned).toContain('Intro');
        expect(cleaned).toContain('Inline');
        expect(cleaned).toContain('here and');
        expect(cleaned).toContain('Bare');
        expect(cleaned).toContain('end');
        expect(cleaned).toContain(`Keep ![Happy](${OTHER})`);
    });

    test('returns non-matching text unchanged', () => {
        expect(removeAssetReferences('Nothing here', URI)).toBe('Nothing here');
        expect(removeAssetReferences(null, URI)).toBeNull();
    });
});

describe('removeAssetReferencesInData', () => {
    test('cleans strings across the card while keeping the assets array intact', () => {
        const data = sampleData();
        const cleaned = removeAssetReferencesInData(data, URI);

        expect(cleaned.description).toBe('Scene:\nCaption:');
        expect(cleaned.first_mes).toBe('Welcome!');
        expect(cleaned.alternate_greetings).toEqual(['Alt']);
        expect(cleaned.creator_notes_multilingual).toEqual({de: 'Notiz'});
        expect(cleaned.extensions).toEqual({custom: 'Raw'});
        expect(cleaned.character_book.name).toBe('Book');
        expect(cleaned.character_book.entries[0].content).toBe('Lore and again');
        expect(cleaned.assets).toEqual(data.assets);
        expect(data.description).toContain(URI);
    });
});
