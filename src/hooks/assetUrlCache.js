/**
 * Session cache for asset object URLs and light metadata.
 *
 * Sections unmount when the user switches tabs, so without a cache every remount re-reads the
 * blob from IndexedDB, creates a new object URL and re-decodes the image. Keeping one URL per
 * (asset, variant) lets a remounted section paint the image on its first render instead of
 * flashing a skeleton or the default avatar.
 *
 * URLs are owned by the cache: components retain/release entries but never revoke them. An
 * entry is revoked when it is pruned after an assetVersion bump or evicted by the LRU limits.
 */

const MAX_URLS = 96;
const MAX_BYTES = 64 * 1024 * 1024;
// A revoked blob URL that an <img>/<video> or the portrait pipeline is still loading fails with
// ERR_FILE_NOT_FOUND. Keep it alive long enough for every pending consumer to finish.
const REVOKE_DELAY_MS = 30_000;

/** @type {Map<string, {version: number, urls: Map<string, {url: string, bytes: number}>, meta: object|null, refs: number, bytes: number, lastUsed: number}>} */
const entries = new Map();
const pending = new Map();
const pendingRevokes = new Map();
let clock = 0;
let currentVersion = null;

function keyOf(version, uri) {
    return `${version}\u0000${uri}`;
}

function emptyEntry(version, uri) {
    return { version, uri, urls: new Map(), meta: null, refs: 0, bytes: 0, lastUsed: ++clock };
}

function revokeLater(url) {
    if (!url || pendingRevokes.has(url)) return;
    if (typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
    const timer = setTimeout(() => {
        pendingRevokes.delete(url);
        URL.revokeObjectURL(url);
    }, REVOKE_DELAY_MS);
    if (typeof timer.unref === 'function') timer.unref();
    pendingRevokes.set(url, timer);
}

function revokeEntry(entry) {
    for (const { url } of entry.urls.values()) revokeLater(url);
    entry.urls.clear();
    entry.bytes = 0;
    entry.meta = null;
}

function evict() {
    let count = 0;
    let bytes = 0;
    for (const entry of entries.values()) {
        count += 1;
        bytes += entry.bytes;
    }
    if (count <= MAX_URLS && bytes <= MAX_BYTES) return;

    const candidates = [...entries.entries()]
        .filter(([, entry]) => entry.refs === 0)
        .sort((left, right) => left[1].lastUsed - right[1].lastUsed);

    for (const [key, entry] of candidates) {
        if (count <= MAX_URLS && bytes <= MAX_BYTES) break;
        const freed = entry.bytes;
        revokeEntry(entry);
        entries.delete(key);
        count -= 1;
        bytes -= freed;
    }
}

/** Returns the cache entry for an asset, touching its recency. */
export function peekAsset(version, uri) {
    const entry = entries.get(keyOf(version, uri));
    if (!entry) return null;
    entry.lastUsed = ++clock;
    return entry;
}

/** Returns the cached object URL for one rendering variant (thumb/full + fallback). */
export function cachedUrl(entry, variant) {
    return entry?.urls.get(variant)?.url ?? null;
}

/** Stores an object URL under a variant; the cache becomes its owner. */
export function storeUrl(version, uri, variant, url, bytes) {
    const key = keyOf(version, uri);
    let entry = entries.get(key);
    if (!entry) {
        entry = emptyEntry(version, uri);
        entries.set(key, entry);
    }

    const previous = entry.urls.get(variant);
    if (previous) {
        entry.bytes -= previous.bytes;
        if (previous.url !== url) revokeLater(previous.url);
    }

    entry.urls.set(variant, { url, bytes: Math.max(0, bytes || 0) });
    entry.bytes += Math.max(0, bytes || 0);
    entry.lastUsed = ++clock;
    evict();
    return entry;
}

/**
 * Returns the cached URL for a variant, creating and storing one only if nobody else did.
 * The peek → create → store sequence is synchronous, so two mounts that awaited the same
 * record cannot create two URLs and revoke the one already painted.
 */
export function ensureUrl(version, uri, variant, blob, create) {
    const existing = peekAsset(version, uri);
    const ready = cachedUrl(existing, variant);
    if (ready) return { entry: existing, url: ready, created: false };

    const url = create(blob);
    const entry = storeUrl(version, uri, variant, url, blob.size);
    return { entry, url, created: true };
}

export function retainEntry(entry) {
    if (entry) entry.refs += 1;
}

export function releaseEntry(entry) {
    if (!entry) return;
    entry.refs = Math.max(0, entry.refs - 1);
    // A version bump leaves the old generation unreachable; drop it once nothing displays it.
    if (entry.refs === 0 && currentVersion !== null && entry.version !== currentVersion) {
        const key = keyOf(entry.version, entry.uri);
        if (entries.get(key) === entry) {
            revokeEntry(entry);
            entries.delete(key);
        }
    }
}

/**
 * Reads a record from IndexedDB at most once per asset and version, even when several
 * components mount together. Only light metadata is cached; blobs stay owned by their URL.
 */
export function fetchAsset(version, uri, fetcher) {
    const key = keyOf(version, uri);
    if (pending.has(key)) return pending.get(key);

    const promise = fetcher().then((record) => {
        pending.delete(key);
        if (record) {
            let entry = entries.get(key);
            if (!entry) {
                entry = emptyEntry(version, uri);
                entries.set(key, entry);
            }
            entry.meta = {
                size: record.size,
                mime: record.mime,
                ext: record.ext,
                mediaKind: record.mediaKind,
                name: record.name,
                hasThumb: Boolean(record.thumb),
            };
            entry.lastUsed = ++clock;
        }
        return record;
    }, (error) => {
        pending.delete(key);
        throw error;
    });

    pending.set(key, promise);
    return promise;
}

/** Revokes entries that belong to older versions of the asset store. */
export function pruneAssetCache(version) {
    currentVersion = version;
    for (const [key, entry] of [...entries]) {
        if (entry.version === version || entry.refs > 0) continue;
        revokeEntry(entry);
        entries.delete(key);
    }
}

/** Test helper: revoke everything and reset the cache. */
export function resetAssetCache() {
    for (const timer of pendingRevokes.values()) clearTimeout(timer);
    pendingRevokes.clear();
    for (const entry of entries.values()) {
        for (const { url } of entry.urls.values()) {
            if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
                URL.revokeObjectURL(url);
            }
        }
    }
    entries.clear();
    pending.clear();
    clock = 0;
    currentVersion = null;
}
