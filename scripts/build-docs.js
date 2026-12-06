/**
 * Builds the static documentation site and the machine-readable index files.
 *
 * Inputs (committed):
 *   site/docs/manifest.js   page list, slugs, titles, descriptions, sections
 *   site/docs/src/*.md      Markdown snapshot produced by scripts/sync-docs.js
 *   site/docs/docs.css      stylesheet
 *   site/docs/layout.html   page shell
 *   site/docs/llms-intro.md hand-written llms.txt introduction
 *
 * Outputs (generated, gitignored):
 *   public/docs/*.html      one page per manifest entry
 *   public/docs/*.md        Markdown twin for agents
 *   public/docs/media/*     documentation screenshots
 *   public/sitemap.xml      regenerated from the manifest
 *   public/llms.txt         introduction + generated link lists
 */

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

import { SITE_URL, docs, pagePath, pageUrl, sections } from '../site/docs/manifest.js';
import { CLOUDFLARE_ROBOTS } from './seo.js';

const SRC_DIR = resolve('site/docs/src');
const OUT_DIR = resolve('public/docs');
const PUBLIC_DIR = resolve('public');

const CALLOUTS = /<blockquote>\s*<p><strong>(Note|Tip|Important|Warning|Caution)<\/strong><\/p>/g;

// Documentation content is maintainer-authored, but the wiki is a separate trust boundary:
// anything that reaches the published page must pass an allowlist, not a regex "cleaner".
const SANITIZE_OPTIONS = {
    allowedTags: [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'p', 'br', 'hr', 'blockquote', 'pre', 'code',
        'ul', 'ol', 'li', 'dl', 'dt', 'dd',
        'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
        'strong', 'em', 'b', 'i', 'u', 's', 'del', 'ins', 'sup', 'sub', 'small', 'mark',
        'a', 'img', 'div', 'span', 'details', 'summary', 'figure', 'figcaption',
    ],
    allowedAttributes: {
        a: ['href', 'title', 'target', 'rel'],
        img: ['src', 'alt', 'title', 'width', 'height'],
        ol: ['start'],
        th: ['scope', 'colspan', 'rowspan'],
        td: ['colspan', 'rowspan'],
        '*': ['class', 'id'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
};

export function currentBase(env = process.env) {
    if (env.DOCS_BASE) return env.DOCS_BASE;
    if (env.DEPLOY_TARGET === 'cloudflare') return '/';
    if (env.GITHUB_ACTIONS) return '/character-card-studio/';
    return '/';
}

/** The Pages playground stays noindex; the canonical Workers build is indexable. */
export function currentIndexable(env = process.env) {
    return env.DEPLOY_TARGET === 'cloudflare' || !env.GITHUB_ACTIONS;
}

function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

function fileName(doc, extension) {
    return `${doc.slug || 'index'}.${extension}`;
}

function markdownUrl(doc) {
    return doc.slug ? `${SITE_URL}/docs/${doc.slug}.md` : `${SITE_URL}/docs/index.md`;
}

function canonicalUrl(doc) {
    return doc.slug ? `${SITE_URL}/docs/${doc.slug}` : `${SITE_URL}/docs/`;
}

export function sanitizeDocumentHtml(html) {
    return sanitizeHtml(html, SANITIZE_OPTIONS);
}

function decorateCallouts(html) {
    return html.replace(
        CALLOUTS,
        (match, label) =>
            `<blockquote class="callout callout--${label.toLowerCase()}">\n` +
            `<p><strong>${label}</strong></p>`,
    );
}

function localize(html, base) {
    if (base === '/') return html;
    return html.replaceAll('href="/docs/', `href="${base}docs/`).replaceAll('src="/docs/', `src="${base}docs/`);
}

function buildNav(active, base) {
    const item = (doc) => {
        const current = doc === active ? ' aria-current="page"' : '';
        return `<li><a href="${pagePath(doc, base)}"${current}>${escapeHtml(doc.nav)}</a></li>`;
    };

    const overview = docs.find((doc) => doc.section === null);
    const groups = [
        `<div class="nav-group"><ul class="nav-list">${item(overview)}</ul></div>`,
    ];

    for (const section of sections) {
        const pages = docs.filter((doc) => doc.section === section);
        groups.push(
            `<div class="nav-group"><p class="nav-group__title">${escapeHtml(section)}</p>` +
                `<ul class="nav-list">${pages.map(item).join('')}</ul></div>`,
        );
    }

    return groups.join('');
}

function buildBreadcrumbs(doc, base) {
    const home = `<a href="${base}">Home</a>`;
    const index = `<a href="${base}docs/">Documentation</a>`;
    const separator = '<span class="breadcrumbs__sep">/</span>';

    if (!doc.slug) return `${home}${separator}<span aria-current="page">Documentation</span>`;

    return (
        `${home}${separator}${index}${separator}` +
        `<span>${escapeHtml(doc.section)}</span>${separator}` +
        `<span aria-current="page">${escapeHtml(doc.nav)}</span>`
    );
}

function buildPageNav(index, base) {
    const previous = docs[index - 1];
    const next = docs[index + 1];
    if (!previous && !next) return '';

    const link = (doc, direction) =>
        `<a class="page-nav__${direction}" href="${pagePath(doc, base)}">` +
        `<span class="page-nav__label">${direction === 'prev' ? 'Previous' : 'Next'}</span>` +
        `<span class="page-nav__title">${escapeHtml(doc.nav)}</span></a>`;

    return `${previous ? link(previous, 'prev') : '<span></span>'}${next ? link(next, 'next') : ''}`;
}

function buildJsonLd(doc) {
    const url = canonicalUrl(doc);
    const breadcrumbs = {
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Documentation', item: `${SITE_URL}/docs/` },
            ...(doc.slug
                ? [{ '@type': 'ListItem', position: 2, name: doc.nav, item: url }]
                : []),
        ],
    };

    const page = doc.slug
        ? {
              '@type': 'TechArticle',
              '@id': `${url}#article`,
              headline: doc.title,
              description: doc.description,
              url,
              mainEntityOfPage: url,
              inLanguage: 'en',
              license: 'https://www.gnu.org/licenses/agpl-3.0.html',
              author: { '@id': `${SITE_URL}/#organization` },
              publisher: { '@id': `${SITE_URL}/#organization` },
              isPartOf: { '@id': `${SITE_URL}/#website` },
          }
        : {
              '@type': 'CollectionPage',
              '@id': `${url}#page`,
              name: doc.title,
              description: doc.description,
              url,
              inLanguage: 'en',
              isPartOf: { '@id': `${SITE_URL}/#website` },
          };

    const graph = {
        '@context': 'https://schema.org',
        '@graph': [
            { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: 'Character Card Studio', url: `${SITE_URL}/` },
            { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'Character Card Studio', url: `${SITE_URL}/` },
            breadcrumbs,
            page,
        ],
    };

    return JSON.stringify(graph).replaceAll('<', '\\u003c');
}

// Screenshots make up most of the docs payload. Only an image that appears before the first
// section heading can be the LCP candidate; keep that one eager, defer everything else.
function optimizeImages(html) {
    const firstSection = html.indexOf('<h2');
    let index = 0;

    return html.replace(/<img\b([^>]*)>/g, (tag, attributes, offset) => {
        if (/\bloading=/.test(attributes)) return tag;

        const hero = index === 0 && (firstSection === -1 || offset < firstSection);
        index += 1;

        const selfClosing = /\/\s*$/.test(attributes);
        const attrs = (selfClosing ? attributes.replace(/\/\s*$/, '') : attributes).replace(/\s+$/, '');
        const hints = hero
            ? ' decoding="async" fetchpriority="high"'
            : ' loading="lazy" decoding="async"';

        return `<img${attrs}${hints}${selfClosing ? ' />' : '>'}`;
    });
}

function fillLayout(template, tokens) {
    return template.replace(/\{\{([A-Z_]+)\}\}/g, (match, key) => tokens[key] ?? match);
}

function readSource(doc) {
    const file = join(SRC_DIR, `${doc.slug || 'overview'}.md`);
    if (!existsSync(file)) {
        throw new Error(`Missing documentation source ${file}. Run npm run docs:pull first.`);
    }
    return readFileSync(file, 'utf8');
}

function lastModified(paths = ['site/docs/src']) {
    try {
        const date = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...paths], {
            encoding: 'utf8',
        }).trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    } catch {
        // Not a git checkout (or git is unavailable): fall back to the build date.
    }
    return new Date().toISOString().slice(0, 10);
}

function buildSitemap() {
    const urls = [`${SITE_URL}/`, ...docs.map((doc) => pageUrl(doc))];
    const docsDate = lastModified();
    const appDate = lastModified(['src', 'index.html', 'package.json', 'public', 'vite.config.js']);
    const body = urls
        .map((url, index) => `  <url>\n    <loc>${url}</loc>\n    <lastmod>${index === 0 ? appDate : docsDate}</lastmod>\n  </url>`)
        .join('\n');

    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        `${body}\n</urlset>\n`
    );
}

function buildLlms() {
    const intro = readFileSync(resolve('site/docs/llms-intro.md'), 'utf8').trim();
    const overview = docs.find((doc) => doc.section === null);

    const blocks = [
        intro,
        '## Documentation\n\n' +
            `- [Documentation overview](${markdownUrl(overview)}): ${overview.description}`,
    ];

    for (const section of sections) {
        const list = docs
            .filter((doc) => doc.section === section)
            .map((doc) => `- [${doc.nav}](${markdownUrl(doc)}): ${doc.description}`)
            .join('\n');
        blocks.push(`## ${section}\n\n${list}`);
    }

    blocks.push(
        '## Full documentation\n\n' +
            `- [Full documentation](${SITE_URL}/llms-full.txt): Every guide concatenated into one ` +
            'Markdown file, for agents that prefer a single request.',
    );

    blocks.push(
        [
            '## Project',
            '',
            '- [Application](https://character-card-studio.cc/): The editor itself.',
            '- [Source code](https://github.com/bigsombar/character-card-studio): Repository, issues and releases.',
            '- [Releases and changelog](https://github.com/bigsombar/character-card-studio/releases): Version history.',
            '- [CCv3 specification](https://raw.githubusercontent.com/bigsombar/character-card-studio/main/SPEC_V3.md): The specification the editor implements.',
            '- [License (AGPL-3.0)](https://raw.githubusercontent.com/bigsombar/character-card-studio/main/LICENSE): Fully free and open source.',
        ].join('\n'),
    );

    return `${blocks.join('\n\n')}\n`;
}

/** Demote headings by one level outside fenced code blocks. */
function demoteHeadings(markdown) {
    let fenced = false;
    return markdown
        .split('\n')
        .map((line) => {
            if (/^\s*(```|~~~)/.test(line)) {
                fenced = !fenced;
                return line;
            }
            if (fenced) return line;
            return line.replace(/^(#{1,5})(\s)/, '#$1$2');
        })
        .join('\n');
}

function stripTitle(markdown) {
    return markdown.replace(/^#\s+[^\n]*\n+/, '');
}

function buildLlmsFull() {
    const header = [
        '# Character Card Studio — full documentation',
        '',
        '> Complete user documentation for Character Card Studio, concatenated from ' +
            'https://character-card-studio.cc/docs/ for agents that prefer a single request. ' +
            'For a short index, see https://character-card-studio.cc/llms.txt.',
        '',
    ].join('\n');

    const parts = docs.map((doc) => {
        const body = demoteHeadings(stripTitle(readSource(doc)))
            .replaceAll('](/docs/', `](${SITE_URL}/docs/`)
            .replaceAll('href="/docs/', `href="${SITE_URL}/docs/`);
        return `## ${doc.title}\n\nSource: ${markdownUrl(doc)}\n\n${body.trim()}`;
    });

    return `${header}\n${parts.join('\n\n---\n\n')}\n`;
}

function resolveDocLink(link) {
    const clean = link.split('#')[0].split('?')[0];
    if (clean === '/docs' || clean === '/docs/') return 'index.html';
    if (!clean.startsWith('/docs/')) return null;

    const rest = clean.slice('/docs/'.length);
    if (rest.endsWith('/')) return `${rest}index.html`;
    if (/\.[a-z0-9]+$/i.test(rest)) return rest;
    return `${rest}.html`;
}

function collectLinks(html) {
    const links = [];
    const pattern = /\b(?:href|src)="([^"]+)"/g;
    let match;
    while ((match = pattern.exec(html)) !== null) links.push(match[1]);
    return links;
}

function validateLinks(collected, available) {
    const broken = new Set();
    for (const link of collected) {
        const target = resolveDocLink(link);
        if (target && !available.has(target)) broken.add(`${link} -> ${target}`);
    }
    if (broken.size) {
        throw new Error(`Broken documentation links:\n${[...broken].sort().join('\n')}`);
    }
}

/**
 * @param {{outDir?: string, publicDir?: string, base?: string, indexable?: boolean, layout?: string}} options
 */
export function buildDocs({
    outDir = OUT_DIR,
    publicDir = PUBLIC_DIR,
    base = currentBase(),
    indexable = currentIndexable(),
    layout,
} = {}) {
    if (!existsSync(SRC_DIR)) {
        throw new Error(`Missing ${SRC_DIR}. Run npm run docs:pull first.`);
    }

    const template = layout ?? readFileSync(resolve('site/docs/layout.html'), 'utf8');
    const robots = indexable ? CLOUDFLARE_ROBOTS : 'noindex, nofollow';

    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });

    const available = new Set(['docs.css']);
    for (const doc of docs) {
        available.add(fileName(doc, 'html'));
        available.add(fileName(doc, 'md'));
    }

    const mediaDir = resolve('site/docs/media');
    if (existsSync(mediaDir)) {
        cpSync(mediaDir, join(outDir, 'media'), { recursive: true });
        for (const file of readdirSync(mediaDir)) available.add(`media/${file}`);
    }

    const collected = [];

    docs.forEach((doc, index) => {
        const markdown = readSource(doc);
        let html = marked.parse(markdown);
        html = sanitizeDocumentHtml(html);
        html = optimizeImages(html);
        html = decorateCallouts(html);
        collected.push(...collectLinks(html));
        html = localize(html, base);

        const title = doc.slug ? `${doc.nav} — Character Card Studio` : doc.title;
        const page = fillLayout(template, {
            TITLE: escapeHtml(title),
            DESCRIPTION: escapeHtml(doc.description),
            CANONICAL: canonicalUrl(doc),
            OG_TYPE: doc.section === null ? 'website' : 'article',
            ROBOTS: robots,
            JSON_LD: buildJsonLd(doc),
            NAV: buildNav(doc, base),
            BREADCRUMBS: buildBreadcrumbs(doc, base),
            CONTENT: html,
            PAGE_NAV: buildPageNav(index, base),
            MD_PATH: `${base}docs/${fileName(doc, 'md')}`,
            BASE: base,
        });

        writeFileSync(join(outDir, fileName(doc, 'html')), page);
        writeFileSync(join(outDir, fileName(doc, 'md')), markdown);
    });

    cpSync(resolve('site/docs/docs.css'), join(outDir, 'docs.css'));

    if (!layout) validateLinks(collected, available);

    mkdirSync(publicDir, { recursive: true });
    writeFileSync(join(publicDir, 'sitemap.xml'), buildSitemap());
    writeFileSync(join(publicDir, 'llms.txt'), buildLlms());
    writeFileSync(join(publicDir, 'llms-full.txt'), buildLlmsFull());

    return { pages: docs.length, outDir };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { pages } = buildDocs();
    console.log(`Built ${pages} documentation pages, sitemap.xml and llms.txt.`);
}
