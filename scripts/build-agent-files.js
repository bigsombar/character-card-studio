/**
 * Writes the generated agent files into public/.well-known so both deploy targets serve
 * them as real JSON files instead of the SPA fallback.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ardManifest, appDescriptor } from '../site/agent-files.js';

const VERSION = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version;

export function buildAgentFiles({ outDir = resolve('public/.well-known') } = {}) {
    mkdirSync(outDir, { recursive: true });

    const descriptor = appDescriptor({ version: VERSION });
    const manifest = ardManifest({ version: VERSION });

    writeFileSync(join(outDir, 'character-card-studio.json'), `${JSON.stringify(descriptor, null, 2)}\n`);
    writeFileSync(join(outDir, 'ard.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    return { descriptor, manifest };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    buildAgentFiles();
    console.log('Wrote .well-known/ard.json and .well-known/character-card-studio.json.');
}
