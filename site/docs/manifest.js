/**
 * Documentation manifest.
 *
 * This file is the single source of truth for the public documentation site at /docs/.
 * The Markdown snapshots in site/docs/src are produced from the GitHub wiki by
 * `npm run docs:pull`; `source` must match the wiki page name.
 *
 * `slug: ''` renders the overview at /docs/ and owns that canonical URL. Every other slug
 * becomes /docs/<slug> (extensionless), with a Markdown twin at /docs/<slug>.md.
 */

export const SITE_URL = 'https://character-card-studio.cc';

export const docs = [
    {
        slug: '',
        source: 'Home',
        nav: 'Overview',
        section: null,
        title: 'Character Card Studio documentation',
        description:
            'Documentation for Character Card Studio, a free, local-first browser editor for Character Card V3 (CCv3) cards and lorebooks.',
    },
    {
        slug: 'quickstart',
        source: 'Quickstart',
        nav: 'Quickstart',
        section: 'Start here',
        title: 'Quickstart: from an empty tab to an exported card',
        description:
            'Open the editor, load a card, edit one field and export it — the shortest path from an empty tab to a finished character card.',
    },
    {
        slug: 'interface-tour',
        source: 'Interface-Tour',
        nav: 'Interface tour',
        section: 'Start here',
        title: 'Interface tour: desktop studio and mobile deck',
        description:
            'The desktop studio sections, the card strip and portrait, and the mobile Studio Deck shell with its four pinnable shortcuts.',
    },
    {
        slug: 'importing-cards',
        source: 'Importing-Cards',
        nav: 'Importing cards',
        section: 'Start here',
        title: 'Importing cards: PNG, JSON and CHARX',
        description:
            'Import PNG, JSON and CHARX character cards, convert V2 cards to V3 automatically, and understand the warnings the importer can show.',
    },
    {
        slug: 'privacy-and-local-data',
        source: 'Privacy-and-Local-Data',
        nav: 'Privacy & local data',
        section: 'Start here',
        title: 'Privacy and local data',
        description:
            'Where cards and media are stored, how IndexedDB works, what offline use means, and how to back up or erase local data.',
    },
    {
        slug: 'character-fields',
        source: 'Character-Fields',
        nav: 'Character fields',
        section: 'Write a card',
        title: 'Character card fields',
        description:
            'Every CCv3 character field: name, description, personality, scenario, first message, system prompt, post-history instructions and more.',
    },
    {
        slug: 'greetings-and-examples',
        source: 'Greetings-and-Examples',
        nav: 'Greetings & examples',
        section: 'Write a card',
        title: 'Greetings and example messages',
        description:
            'Alternate greetings, group-only greetings and example messages, including how group greetings behave in different frontends.',
    },
    {
        slug: 'creator-and-metadata',
        source: 'Creator-and-Metadata',
        nav: 'Creator & metadata',
        section: 'Write a card',
        title: 'Creator notes and metadata',
        description:
            'Creator notes, multilingual notes, tags, source links, nickname, version and the other metadata a CCv3 card can carry.',
    },
    {
        slug: 'prompts',
        source: 'Prompts',
        nav: 'Prompts',
        section: 'Write a card',
        title: 'System prompts and post-history instructions',
        description:
            'How system prompts and post-history instructions are stored in a CCv3 card and how different frontends apply them.',
    },
    {
        slug: 'lorebook-editor',
        source: 'Lorebook-Editor',
        nav: 'Lorebook editor',
        section: 'Lorebook',
        title: 'Lorebook editor',
        description:
            'The three-pane lorebook workspace: searchable outline, entry document and the activation rail for keys, regex and ordering.',
    },
    {
        slug: 'lorebook-entry-reference',
        source: 'Lorebook-Entry-Reference',
        nav: 'Entry reference',
        section: 'Lorebook',
        title: 'Lorebook entry reference',
        description:
            'Lorebook entry fields: keys, secondary keys, regex triggers, content, position, priority, insertion order, scan depth and extensions.',
    },
    {
        slug: 'lorebook-book-settings',
        source: 'Lorebook-Book-Settings',
        nav: 'Book settings',
        section: 'Lorebook',
        title: 'Book settings',
        description:
            'Character book settings: name, description, scan depth, token budget, recursive scanning and case sensitivity.',
    },
    {
        slug: 'assets-and-media',
        source: 'Assets-and-Media',
        nav: 'Assets & media',
        section: 'Media',
        title: 'Assets and media',
        description:
            'Add, preview, replace, compress and delete embedded images, audio and video, and choose the main card icon.',
    },
    {
        slug: 'linked-media',
        source: 'Linked-Media',
        nav: 'Linked media',
        section: 'Media',
        title: 'Linked media and remote files',
        description:
            'Remote media referenced from card text, the HTTPS-only fetch rule, and why external links are never loaded automatically.',
    },
    {
        slug: 'tools',
        source: 'Tools',
        nav: 'Tools',
        section: 'Power tools',
        title: 'Power tools',
        description:
            'Duplicate entries, reorder chapters, scan card text for remote media and other batch actions for card authors.',
    },
    {
        slug: 'advanced-json',
        source: 'Advanced-JSON',
        nav: 'Advanced JSON',
        section: 'Power tools',
        title: 'Advanced JSON editing',
        description:
            'Edit raw CCv3 JSON safely, see what the validator checks, and learn which fields the visual editor does not expose.',
    },
    {
        slug: 'exporting-cards',
        source: 'Exporting-Cards',
        nav: 'Exporting cards',
        section: 'Export',
        title: 'Exporting cards',
        description:
            'Export CHARX, V3 JSON or V3 PNG, see what each format carries, and understand why CHARX is the lossless choice.',
    },
    {
        slug: 'compatibility',
        source: 'Compatibility',
        nav: 'Compatibility',
        section: 'Export',
        title: 'SillyTavern and RisuAI compatibility',
        description:
            'What the SillyTavern and RisuAI compatibility modes rewrite, and which frontends read PNG, CHARX and lorebooks.',
    },
    {
        slug: 'ccv3-fields-reference',
        source: 'CCv3-Fields-Reference',
        nav: 'CCv3 fields',
        section: 'Reference',
        title: 'CCv3 fields reference',
        description:
            'A field-by-field reference for the Character Card V3 specification as implemented by the editor, including spec version and extensions.',
    },
    {
        slug: 'file-formats',
        source: 'File-Formats',
        nav: 'File formats',
        section: 'Reference',
        title: 'File formats: CCv3 PNG, JSON and CHARX',
        description:
            'How CCv3 PNG chunks, JSON cards and CHARX archives are structured, including embeded:// asset URIs and security limits.',
    },
    {
        slug: 'glossary',
        source: 'Glossary',
        nav: 'Glossary',
        section: 'Reference',
        title: 'Glossary',
        description:
            'Definitions for CCv3, CHARX, lorebook, embeded://, chunk, frontend, macro and the other terms used in this documentation.',
    },
    {
        slug: 'faq-and-troubleshooting',
        source: 'FAQ-and-Troubleshooting',
        nav: 'FAQ & troubleshooting',
        section: 'Help',
        title: 'FAQ and troubleshooting',
        description:
            'Symptom, cause and fix for common import, export, lorebook, media and browser-storage problems.',
    },
    {
        slug: 'known-limitations',
        source: 'Known-Limitations',
        nav: 'Known limitations',
        section: 'Help',
        title: 'Known limitations',
        description:
            'What the editor deliberately does not do, and the recommended workaround for each limitation.',
    },
];

/** Documentation sections in navigation order. */
export const sections = docs.reduce((list, doc) => {
    if (doc.section && !list.includes(doc.section)) list.push(doc.section);
    return list;
}, []);

/** Absolute URL for a documentation page (no trailing slash except the overview). */
export function pageUrl(doc, base = SITE_URL) {
    return doc.slug ? `${base}/docs/${doc.slug}` : `${base}/docs/`;
}

/** Public path (site root relative) for a documentation page. */
export function pagePath(doc, base = '/') {
    return doc.slug ? `${base}docs/${doc.slug}` : `${base}docs/`;
}
