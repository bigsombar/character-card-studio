import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { beforeAll, describe, expect, test } from 'vitest';

import { ardManifest, appDescriptor } from '../site/agent-files.js';
import { SITE_URL, docs } from '../site/docs/manifest.js';
import { buildDocs, sanitizeDocumentHtml } from './build-docs.js';
import { buildAgentFiles } from './build-agent-files.js';

const URN = /^urn:air:[a-zA-Z0-9.-]+:(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+(:(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+)?$/;

const VERSION = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version;

let output;
let agents;

beforeAll(() => {
    const root = mkdtempSync(join(tmpdir(), 'ccs-docs-'));
    output = {
        ...buildDocs({
            outDir: join(root, 'docs'),
            publicDir: join(root, 'public'),
            base: '/',
            indexable: true,
        }),
        root,
    };
    agents = buildAgentFiles({ outDir: join(root, 'well-known') });
});

describe('documentation build', () => {
    test('emits one HTML page and one Markdown twin per manifest entry', () => {
        const files = readdirSync(output.outDir);
        for (const doc of docs) {
            const name = doc.slug || 'index';
            expect(files).toContain(`${name}.html`);
            expect(files).toContain(`${name}.md`);
        }
        expect(files).toContain('docs.css');
    });

    test('every page has an H1, a description and a canonical URL', () => {
        for (const doc of docs) {
            const html = readFileSync(join(output.outDir, `${doc.slug || 'index'}.html`), 'utf8');
            expect(html).toMatch(/<h1[^>]*>/);
            expect(html).toContain(`<meta name="description" content="${doc.description.replaceAll('&', '&amp;')}"`);
            const canonical = doc.slug ? `${SITE_URL}/docs/${doc.slug}` : `${SITE_URL}/docs/`;
            expect(html).toContain(`<link rel="canonical" href="${canonical}" />`);
        }
    });

    test('markdown twins start with the page H1', () => {
        for (const doc of docs) {
            const markdown = readFileSync(join(output.outDir, `${doc.slug || 'index'}.md`), 'utf8');
            expect(markdown.startsWith(`# ${doc.title}\n`)).toBe(true);
        }
    });

    test('converts GitHub admonitions into callouts', () => {
        const html = readFileSync(join(output.outDir, 'quickstart.html'), 'utf8');
        expect(html).toContain('class="callout callout--tip"');
        expect(html).not.toContain('[!TIP]');
    });

    test('keeps internal links on the /docs/ namespace', () => {
        const html = readFileSync(join(output.outDir, 'index.html'), 'utf8');
        expect(html).toContain('href="/docs/quickstart"');
        expect(html).not.toContain('href="Quickstart"');
        expect(html).not.toContain('href="media/');
    });

    test('the Pages build is marked noindex', () => {
        const root = mkdtempSync(join(tmpdir(), 'ccs-docs-pages-'));
        buildDocs({
            outDir: join(root, 'docs'),
            publicDir: join(root, 'public'),
            base: '/character-card-studio/',
            indexable: false,
        });
        const html = readFileSync(join(root, 'docs', 'quickstart.html'), 'utf8');
        expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
        expect(html).toContain('href="/character-card-studio/docs/quickstart"');
    });
});

describe('documentation sanitizer', () => {
    test('removes scripts, event handlers and javascript: URLs', () => {
        const dirty = [
            '<p>ok</p>',
            '<script>alert(1)</script>',
            '<img src="/docs/media/x.png" onerror="alert(1)" width="860" alt="x">',
            '<a href="javascript:alert(1)">bad</a>',
            '<iframe src="https://evil.example"></iframe>',
            '<div onclick="alert(1)">text</div>',
        ].join('');
        const clean = sanitizeDocumentHtml(dirty);
        expect(clean).toContain('<p>ok</p>');
        expect(clean).not.toContain('<script');
        expect(clean).not.toContain('onerror');
        expect(clean).not.toContain('onclick');
        expect(clean).not.toContain('javascript:');
        expect(clean).not.toContain('<iframe');
        expect(clean).toContain('src="/docs/media/x.png"');
        expect(clean).toContain('width="860"');
    });

    test('keeps the markup the documentation actually uses', () => {
        const markup =
            '<a href="/docs/quickstart"><img src="/docs/media/x.png" width="860" alt="x"></a>' +
            '<sub>caption</sub><table><tr><td colspan="2">x</td></tr></table>';
        const clean = sanitizeDocumentHtml(markup);
        expect(clean).toContain('href="/docs/quickstart"');
        expect(clean).toContain('<sub>caption</sub>');
        expect(clean).toContain('<table>');
        expect(clean).toContain('colspan="2"');
    });
});

describe('llms.txt', () => {
    test('satisfies the llms.txt spec shape and Lighthouse checks', () => {
        const text = readFileSync(join(output.root, 'public', 'llms.txt'), 'utf8');
        expect(text.length).toBeGreaterThan(50);
        expect(text).toMatch(/^# .+/m);
        expect(text).toMatch(/^> .+/m);
        expect(text).toMatch(/\[[^\]\n]+\]\(https:\/\/[^)\n]+\)/);
    });

    test('lists every documentation page as an absolute Markdown link', () => {
        const text = readFileSync(join(output.root, 'public', 'llms.txt'), 'utf8');
        for (const doc of docs) {
            expect(text).toContain(`(${SITE_URL}/docs/${doc.slug || 'index'}.md)`);
        }
        const links = [...text.matchAll(/\]\(([^)]+)\)/g)].map((match) => match[1]);
        expect(links.length).toBeGreaterThan(docs.length);
        for (const link of links) expect(link.startsWith('https://')).toBe(true);
        expect(text).toContain(`(${SITE_URL}/llms-full.txt)`);
    });

    test('llms-full.txt concatenates every page under a single H1', () => {
        const text = readFileSync(join(output.root, 'public', 'llms-full.txt'), 'utf8');
        expect(text.length).toBeLessThan(400_000);
        expect(text).toMatch(/^# Character Card Studio/m);
        expect(text.match(/^# /gm)).toHaveLength(1);
        expect(text).not.toContain('[!');

        for (const doc of docs) {
            expect(text).toContain(`## ${doc.title}`);
            expect(text).toContain(`Source: ${SITE_URL}/docs/${doc.slug || 'index'}.md`);
        }
    });
});

describe('sitemap.xml', () => {
    test('contains the app and every canonical documentation URL exactly once', () => {
        const xml = readFileSync(join(output.root, 'public', 'sitemap.xml'), 'utf8');
        const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
        expect(locations[0]).toBe(`${SITE_URL}/`);
        for (const doc of docs) {
            const url = doc.slug ? `${SITE_URL}/docs/${doc.slug}` : `${SITE_URL}/docs/`;
            expect(locations.filter((location) => location === url)).toHaveLength(1);
        }
        expect(locations).toHaveLength(docs.length + 1);
        expect(xml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    });
});

describe('agent files', () => {
    test('ARD manifest matches the v0.91 entry schema', () => {
        const manifest = agents.manifest;
        expect(Array.isArray(manifest.entries)).toBe(true);
        expect(manifest.entries.length).toBeGreaterThan(0);

        for (const entry of manifest.entries) {
            expect(entry.identifier).toMatch(URN);
            expect(entry.displayName.length).toBeGreaterThan(0);
            expect(entry.type).toMatch(/^application\/[a-z0-9.+-]+$/);
            expect(entry.url).toMatch(/^https:\/\//);
            expect(entry.data).toBeUndefined();
            expect(Array.isArray(entry.representativeQueries)).toBe(true);
            expect(entry.representativeQueries.length).toBeGreaterThanOrEqual(2);
            expect(entry.representativeQueries.length).toBeLessThanOrEqual(5);
            for (const query of entry.representativeQueries) expect(typeof query).toBe('string');
            for (const value of Object.values(entry.metadata ?? {})) {
                expect(['string', 'number', 'boolean']).toContain(typeof value);
            }
        }
    });

    test('the ARD entry points at the app descriptor that is actually published', () => {
        const entry = agents.manifest.entries[0];
        expect(entry.url).toBe(`${SITE_URL}/.well-known/character-card-studio.json`);

        const descriptor = JSON.parse(
            readFileSync(join(output.root, 'well-known', 'character-card-studio.json'), 'utf8'),
        );
        expect(descriptor).toEqual(agents.descriptor);
        expect(descriptor.url).toBe(`${SITE_URL}/`);
        expect(descriptor.version).toBe(VERSION);
        expect(descriptor.license).toBe('AGPL-3.0-only');
        expect(descriptor.api).toBeNull();
        expect(descriptor.links.documentation).toBe(`${SITE_URL}/docs/`);
    });

    test('the generated files are valid JSON on disk', () => {
        for (const file of ['ard.json', 'character-card-studio.json']) {
            const raw = readFileSync(join(output.root, 'well-known', file), 'utf8');
            expect(() => JSON.parse(raw)).not.toThrow();
        }
    });

    test('descriptor factory and disk output stay in sync', () => {
        expect(appDescriptor({ version: VERSION })).toEqual(agents.descriptor);
        expect(ardManifest({ version: VERSION })).toEqual(agents.manifest);
    });
});
