import { describe, expect, test } from 'vitest';

import { createNewCard, isBlankCard } from './emptyCard';
import normalizeImportedCard from './normalizeImportedCard';

describe('isBlankCard', () => {
    test('treats the untouched new-card preset as blank', () => {
        const card = createNewCard();
        expect(isBlankCard(card)).toBe(true);
        expect(isBlankCard({ ...card, data: { ...card.data, creation_date: 123 } })).toBe(true);
        const normalized = normalizeImportedCard(card);
        expect(normalized.ok).toBe(true);
        expect(isBlankCard(normalized.cardData)).toBe(true);
        expect(isBlankCard(null)).toBe(true);
    });

    test('detects user content and imported cards', () => {
        const base = createNewCard();
        expect(isBlankCard({
            ...base,
            data: { ...base.data, name: 'Hero' },
        })).toBe(false);
        expect(isBlankCard({
            ...base,
            data: { ...base.data, description: '   ' },
        })).toBe(true);
        expect(isBlankCard({
            ...base,
            data: { ...base.data, tags: ['demo'] },
        })).toBe(false);
        expect(isBlankCard({
            ...base,
            data: {
                ...base.data,
                assets: [{ type: 'icon', name: 'main', ext: 'png', uri: 'ccdefault:' }],
            },
        })).toBe(false);
        expect(isBlankCard({
            ...base,
            data: {
                ...base.data,
                character_book: { entries: [{ content: 'lore', keys: ['k'] }] },
            },
        })).toBe(false);
    });
});
