/**
 * Registry of active debounced field drafts. The card store flushes these synchronously before
 * writing the project on pagehide/visibilitychange, so text typed in the last few hundred
 * milliseconds is not lost when the tab or mobile app goes away.
 */

const handlers = new Set();

export function registerDraftFlush(handler) {
    handlers.add(handler);
    return () => {
        handlers.delete(handler);
    };
}

export function flushActiveDrafts(source = 'flush') {
    for (const handler of [...handlers]) {
        try {
            handler(source);
        } catch {
            // A broken field must not prevent the remaining drafts from being flushed.
        }
    }
}
