/**
 * Sync the public documentation from the GitHub wiki.
 *
 * GitHub does not emit webhook events for wiki changes, so the scheduled
 * `.github/workflows/sync-docs.yml` job (and `npm run docs:pull`) reruns this script.
 *
 * The wiki stays the source of truth. This script copies only the pages listed in
 * `site/docs/manifest.js`, rewrites wiki links to /docs/ URLs, converts GitHub admonitions
 * and fixes the few wiki-only phrases. It fails loudly when a manifest source is missing or
 * when a page links to a wiki page that is not published, so a rename cannot silently drop
 * or break a page.
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { docs } from '../site/docs/manifest.js';

const WIKI_URL = 'https://github.com/bigsombar/character-card-studio.wiki.git';
const RELEASES_URL = 'https://github.com/bigsombar/character-card-studio/releases';
const OUT_DIR = resolve('site/docs');

const ADMONITIONS = {
    note: 'Note',
    tip: 'Tip',
    important: 'Important',
    warning: 'Warning',
    caution: 'Caution',
};

const pageBySource = new Map(docs.map((doc) => [doc.source.toLowerCase(), doc]));

function docsHref(doc) {
    return doc.slug ? `/docs/${doc.slug}` : '/docs/';
}

/** Rewrite one link/image destination. Throws on a wiki page that is not in the manifest. */
function rewriteTarget(target) {
    if (!target) return target;
    if (target.startsWith('#')) return target;
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return target;
    if (target.startsWith('media/')) return `/docs/${target}`;
    if (target.startsWith('/') || target.startsWith('./')) return target;

    const [name, ...rest] = target.split('#');
    const anchor = rest.length ? `#${rest.join('#')}` : '';
    const key = name.replace(/\.md$/i, '').toLowerCase();

    if (/^release-[\d.]+$/.test(key)) return `${RELEASES_URL}${anchor}`;

    const doc = pageBySource.get(key);
    if (doc) return `${docsHref(doc)}${anchor}`;

    throw new Error(`Unknown wiki link target "${target}". Add the page to site/docs/manifest.js.`);
}

function rewriteLinks(markdown) {
    return markdown
        .replace(/(\]\()([^)\s]+)(\))/g, (match, open, target, close) => {
            try {
                return `${open}${rewriteTarget(target)}${close}`;
            } catch (error) {
                throw new Error(`${error.message} (in ${match})`, { cause: error });
            }
        })
        .replace(/\b(href|src)="([^"]*)"/g, (match, attribute, target) => {
            if (attribute === 'src' && !target.startsWith('media/')) return match;
            return `${attribute}="${rewriteTarget(target)}"`;
        });
}

function rewriteAdmonitions(markdown) {
    return markdown.replace(
        /^>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/gim,
        (_match, type) => `> **${ADMONITIONS[type.toLowerCase()]}**\n>`,
    );
}

const TEXT_PATCHES = [
    [/screenshots in this wiki/gi, 'Screenshots in this documentation'],
    [/## About this wiki/g, '## About this documentation'],
    [/this is why the wiki repeatedly says/gi, 'this is why this documentation repeatedly says'],
    [/the wiki is english/gi, 'the documentation is English'],
    [/in this wiki/gi, 'in this documentation'],
    [/what changed in [\d.]+/gi, 'What changed in the latest release'],
];

function applyTextPatches(markdown) {
    return TEXT_PATCHES.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), markdown);
}

/** The overview page starts with centered wiki chrome and ends with a wiki footer. */
function cleanOverview(markdown) {
    return markdown
        .replace(/^<div align="center">[\s\S]*?<\/div>\s*/i, '')
        .replace(/^---\s*/,'')
        .replace(/\n<sub>\[Open the editor\][^\n]*<\/sub>\s*$/i, '')
        .replace(
            /This documentation describes \*\*v[\d.]+\*\* \([^)]*\)\./i,
            'This documentation tracks the current release; see the [changelog](' +
                RELEASES_URL +
                ') for what changed.',
        )
        .replace(/\n---\s*$/, '');
}

function transform(doc, markdown) {
    let text = markdown.replace(/\r\n/g, '\n').trim();

    if (doc.slug === '') text = cleanOverview(text);

    text = applyTextPatches(text);
    text = rewriteLinks(text);
    text = rewriteAdmonitions(text);

    // The wiki pages start with a bold lede and no H1; every published page needs one.
    if (!/^#\s/m.test(text)) text = `# ${doc.title}\n\n${text}`;

    return `${text}\n`;
}

function parseArgs(argv) {
    const index = argv.indexOf('--source');
    return index === -1 ? {} : { source: argv[index + 1] };
}

function cloneWiki() {
    const dir = mkdtempSync(join(tmpdir(), 'ccs-wiki-'));
    execFileSync('git', ['clone', '--depth', '1', WIKI_URL, dir], { stdio: 'inherit' });
    return dir;
}

export function syncDocs({ source } = {}) {
    const scratch = source ? null : cloneWiki();
    const wikiDir = source ? resolve(source) : scratch;

    try {
        const srcDir = join(OUT_DIR, 'src');
        rmSync(srcDir, { recursive: true, force: true });
        mkdirSync(srcDir, { recursive: true });

        for (const doc of docs) {
            const file = join(wikiDir, `${doc.source}.md`);
            if (!existsSync(file)) {
                throw new Error(`Wiki page "${doc.source}" is missing (expected ${file}).`);
            }
            const output = transform(doc, readFileSync(file, 'utf8'));
            const name = doc.slug || 'overview';
            writeFileSync(join(srcDir, `${name}.md`), output);
        }

        const media = join(wikiDir, 'media');
        const mediaOut = join(OUT_DIR, 'media');
        rmSync(mediaOut, { recursive: true, force: true });
        if (existsSync(media)) cpSync(media, mediaOut, { recursive: true });

        return { pages: docs.length };
    } finally {
        if (scratch) rmSync(scratch, { recursive: true, force: true });
    }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { pages } = syncDocs(parseArgs(process.argv.slice(2)));
    console.log(`Synced ${pages} documentation pages from the wiki.`);
}
