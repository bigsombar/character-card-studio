import { describe, expect, test } from 'vitest';

import { sampleCard } from '../test/cardFixtures';
import {
    applyProvenanceReferences,
    attachProvenance,
    createProvenance,
    createReferenceRecorder,
    dataReferencesUri,
    hasProvenanceData,
    readProvenance,
    recordAddedAsset,
    recordReference,
    removeAddedAssets,
    removeProvenance,
} from './compatProvenance';

describe('compat provenance', () => {
    test('records references in final text order even across regex passes', () => {
        const provenance = createProvenance('risu');
        const recorder = createReferenceRecorder('no placeholders here');

        const first = recorder.placeholder('<img src="embeded://a">', '{{image::a}}');
        const second = recorder.placeholder('![B](embeded://b)', '{{image::b}}');
        const text = recorder.finalize(`${second} and ${first}`, 'data.first_mes', provenance);

        expect(text).toBe('{{image::b}} and {{image::a}}');
        expect(provenance.references['data.first_mes']).toEqual([
            {original: '![B](embeded://b)', converted: '{{image::b}}'},
            {original: '<img src="embeded://a">', converted: '{{image::a}}'},
        ]);
    });

    test('round-trips a provenance block through extensions and removes only its own block', () => {
        const provenance = createProvenance('sillytavern');
        recordReference(provenance, 'data.first_mes', '![A](embeded://a.png)', '![A](/characters/N/a.png)');
        recordAddedAsset(provenance, {type: 'other', name: 'a', ext: 'png', uri: 'embeded://assets/other/images/a.png'});
        const card = sampleCard({
            extensions: {
                depth_prompt: {prompt: 'keep me'},
                character_card_studio: {custom: 'keep me too'},
            },
        });

        attachProvenance(card, provenance);

        expect(card.data.extensions.depth_prompt).toEqual({prompt: 'keep me'});
        expect(card.data.extensions.character_card_studio.custom).toBe('keep me too');
        const read = readProvenance(card);
        expect(read).toEqual(provenance);

        removeProvenance(card);

        expect(card.data.extensions.depth_prompt).toEqual({prompt: 'keep me'});
        expect(card.data.extensions.character_card_studio).toEqual({custom: 'keep me too'});
        expect(readProvenance(card)).toBeNull();
    });

    test('applies repeated references in order and reports missing ones', () => {
        const provenance = createProvenance('risu');
        recordReference(provenance, 'data.first_mes', 'first', '{{image::a}}');
        recordReference(provenance, 'data.first_mes', 'second', '{{image::a}}');
        recordReference(provenance, 'data.description', 'gone', '{{image::missing}}');
        const card = sampleCard({first_mes: '{{image::a}} then {{image::a}}', description: 'unchanged'});

        const result = applyProvenanceReferences(card, provenance);

        expect(result).toEqual({converted: 2, unresolved: 1});
        expect(card.data.first_mes).toBe('first then second');
        expect(card.data.description).toBe('unchanged');
    });

    test('removes added assets from the end and preserves an identical pre-existing entry', () => {
        const asset = {type: 'x-risu-asset', name: 'desk', ext: 'png', uri: 'embeded://assets/desk.png'};
        const assets = [
            {type: 'background', name: 'desk', ext: 'png', uri: 'embeded://assets/desk.png'},
            asset,
            {...asset},
        ];

        const result = removeAddedAssets(assets, [asset]);

        expect(result.removed).toBe(1);
        expect(result.assets).toEqual([
            {type: 'background', name: 'desk', ext: 'png', uri: 'embeded://assets/desk.png'},
            asset,
        ]);
    });

    test('keeps a mirror when its URI is still referenced outside the asset list', () => {
        const uri = 'embeded://assets/other/images/main.png';
        const data = sampleCard({
            first_mes: `Manual link: ${uri}`,
            assets: [{type: 'other', name: 'main', ext: 'png', uri}],
        }).data;

        expect(dataReferencesUri(data, uri)).toBe(true);

        const result = removeAddedAssets(data.assets, [data.assets[0]], {checkUriUsage: true, data});

        expect(result.removed).toBe(0);
        expect(result.kept).toBe(1);
        expect(result.assets).toHaveLength(1);
    });

    test('ignores incomplete provenance blocks', () => {
        const card = sampleCard({extensions: {character_card_studio: {compat: {version: 1}}}});
        expect(readProvenance(card)).toBeNull();
        expect(hasProvenanceData(createProvenance('risu'))).toBe(false);
    });
});
