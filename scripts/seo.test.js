import { readFileSync } from 'node:fs';

import { describe, expect, test } from 'vitest';

import { CLOUDFLARE_ROBOTS, applyRobots } from './seo.js';

const html = readFileSync('index.html', 'utf8');

describe('robots meta', () => {
    test('flips the noindex Pages copy to index for Cloudflare', () => {
        const output = applyRobots(html, true);

        expect(output).toContain(`<meta name="robots" content="${CLOUDFLARE_ROBOTS}" />`);
        expect(output).not.toContain('noindex, nofollow');
        expect((output.match(/name="robots"/g) ?? []).length).toBe(1);
    });

    test('leaves the Pages copy untouched', () => {
        expect(applyRobots(html, false)).toBe(html);
    });

    test('is idempotent', () => {
        const once = applyRobots(html, true);
        expect(applyRobots(once, true)).toBe(once);
    });

    test('fails loudly when the meta tag disappears', () => {
        expect(() => applyRobots('<html></html>', true)).toThrow(/robots/);
        expect(() => applyRobots('<html></html>', false)).toThrow(/robots/);
    });
});
