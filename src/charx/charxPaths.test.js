import { describe, expect, test } from 'vitest';

import {
    CHARX_CARD_PATH,
    defaultCharxPath,
    embededUriToPath,
    isAsciiZipPath,
    isSafeZipPath,
    makeUniqueCharxPath,
    pathToEmbededUri,
    sanitizeExportPath,
} from './charxPaths';

describe('charxPaths', () => {
    test('accepts safe asset paths', () => {
        expect(isSafeZipPath('assets/icon/images/main.png')).toBe(true);
        expect(isAsciiZipPath('assets/x_audio/audio/intro.mp3')).toBe(true);
        expect(isSafeZipPath('./card.json')).toBe(true);
        expect(CHARX_CARD_PATH).toBe('card.json');
    });

    test('rejects path traversal and absolute paths', () => {
        expect(isSafeZipPath('../card.json')).toBe(false);
        expect(isSafeZipPath('assets/../../evil.png')).toBe(false);
        expect(isSafeZipPath('/assets/icon.png')).toBe(false);
        expect(isSafeZipPath('assets\\icon.png')).toBe(false);
        expect(isSafeZipPath('C:/assets/icon.png')).toBe(false);
        expect(isSafeZipPath('assets//icon.png')).toBe(false);
    });

    test('converts embeded URIs and builds canonical paths', () => {
        expect(embededUriToPath('embeded://assets/icon/images/main.png')).toBe('assets/icon/images/main.png');
        expect(embededUriToPath('https://example.com/a.png')).toBeNull();
        expect(pathToEmbededUri('assets/icon/images/main.png')).toBe('embeded://assets/icon/images/main.png');
        expect(defaultCharxPath({type: 'icon', name: 'main', ext: 'png'})).toBe('assets/icon/images/main.png');
    });

    test('makes duplicate paths unique', () => {
        expect(makeUniqueCharxPath('assets/icon/images/main.png', new Set(['assets/icon/images/main.png']))).toBe(
            'assets/icon/images/main-2.png',
        );
    });

    test('sanitises a hostile asset extension instead of writing traversal segments', () => {
        const cases = [
            '../../../../card.json',
            'png/%2e%2e/%2e%2e/%2e%2e/%2e%2e/evil',
            'png/../../../evil',
            'a/b',
        ];
        for (const ext of cases) {
            const path = sanitizeExportPath({type: 'other', name: 'pic', uri: '', ext}, new Set());
            expect(isSafeZipPath(path)).toBe(true);
            expect(path.includes('..')).toBe(false);
            expect(path.includes('%')).toBe(false);
        }
    });

    test('sanitises the ext in a generated default path', () => {
        expect(defaultCharxPath({type: 'other', name: 'pic', ext: '../../card.json'}))
            .toBe('assets/other/other/pic.bin');
    });
});
