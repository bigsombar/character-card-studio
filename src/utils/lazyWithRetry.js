import { lazy } from 'react';

import ChunkLoadFallback from '../components/feedback/ChunkLoadFallback';
import { cancelScheduledRecovery, isStaleChunkError, recoverFromStaleChunk } from './chunkRecovery';

// One retry absorbs a dropped connection. A deploy that removed the chunk fails both attempts.
const RETRY_DELAY_MS = import.meta.env.DEV ? 0 : 200;

const wait = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});

/**
 * `React.lazy` caches a rejected import for the lifetime of the module, so a chunk that failed
 * once keeps throwing on every remount. This wrapper retries once, then asks for a reload; when a
 * reload is not allowed it resolves to an inline notice instead of rejecting, so one missing
 * chunk cannot replace the whole editor with an error screen.
 *
 * Non-chunk errors are rethrown untouched and reach the regular error boundary.
 *
 * @param {() => Promise<{default: React.ComponentType}>} factory
 * @param {string} [label] Chunk identity used to recognise a repeated failure
 */
export default function lazyWithRetry(factory, label = 'chunk') {
    return lazy(() => loadWithRetry(factory, label));
}

async function loadWithRetry(factory, label) {
    try {
        return await factory();
    } catch (error) {
        if (!isStaleChunkError(error)) throw error;
    }

    await wait(RETRY_DELAY_MS);

    try {
        const module = await factory();
        // Vite already scheduled a recovery for this failure; the retry made it unnecessary.
        cancelScheduledRecovery();
        return module;
    } catch (error) {
        if (!isStaleChunkError(error)) throw error;
        await recoverFromStaleChunk({ announce: false, label });
        return { default: ChunkLoadFallback };
    }
}
