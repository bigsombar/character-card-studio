/**
 * Agent-facing files.
 *
 * Two files are generated into public/.well-known at build time so their metadata
 * cannot drift from package.json:
 *
 * - ard.json: Agentic Resource Discovery manifest (ARD v0.91). It advertises one
 *   machine-readable resource: the app descriptor below. ARD is a registry for agents,
 *   so the entry points at real JSON rather than the HTML page.
 * - character-card-studio.json: a small, self-describing app passport.
 */

import { SITE_URL } from './docs/manifest.js';

const REPOSITORY = 'https://github.com/bigsombar/character-card-studio';

/** @param {{version: string}} options */
export function appDescriptor({ version }) {
    return {
        name: 'Character Card Studio',
        url: `${SITE_URL}/`,
        version,
        license: 'AGPL-3.0-only',
        description:
            'Free, local-first browser editor for Character Card V3 (CCv3) cards and lorebooks. Import PNG, JSON or CHARX; edit every CCv3 field and lorebook entry; embed images, audio and video; export CHARX, V3 JSON or V3 PNG. No account, no server uploads, no API: all data stays in the visitor browser.',
        kind: 'web-app',
        requires: {
            javascript: true,
            indexedDb: true,
            network: false,
        },
        api: null,
        formats: {
            import: ['charx', 'ccv3-png', 'ccv3-json', 'v2-png', 'v2-json', 'lorebook-v3-json'],
            export: ['charx', 'ccv3-json', 'ccv3-png'],
        },
        links: {
            documentation: `${SITE_URL}/docs/`,
            llms: `${SITE_URL}/llms.txt`,
            specification: 'https://raw.githubusercontent.com/bigsombar/character-card-studio/main/SPEC_V3.md',
            source: REPOSITORY,
            releases: `${REPOSITORY}/releases`,
        },
    };
}

/** @param {{version: string}} options */
export function ardManifest({ version }) {
    return {
        entries: [
            {
                identifier: 'urn:air:character-card-studio.cc:app:character-card-studio',
                displayName: 'Character Card Studio',
                type: 'application/json',
                url: `${SITE_URL}/.well-known/character-card-studio.json`,
                description:
                    'Free, local-first browser editor for Character Card V3 (CCv3) cards and lorebooks. Import PNG, JSON or CHARX; edit every CCv3 field and lorebook entry; embed images, audio and video; export CHARX, V3 JSON or V3 PNG. No account, no server uploads, no API: all data stays in the visitor browser (IndexedDB).',
                tags: [
                    'character-cards',
                    'ccv3',
                    'sillytavern',
                    'risuai',
                    'roleplay',
                    'lorebook',
                    'editor',
                    'local-first',
                    'privacy',
                ],
                representativeQueries: [
                    'make a character card for a fantasy innkeeper',
                    'open my SillyTavern character card and add lorebook entries',
                    'convert a character card PNG into a CHARX file',
                    'check that my character card is valid CCv3',
                    'edit a character card without uploading it anywhere',
                ],
                metadata: {
                    license: 'AGPL-3.0-only',
                    pricing: 'free',
                    hosting: 'static',
                    dataStorage: 'browser-local',
                    api: 'none',
                    version,
                },
            },
        ],
    };
}
