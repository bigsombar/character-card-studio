import { useEffect, useState } from 'react';

import { getAsset } from '../storage/assetStore';
import { useAssets } from '../context/AssetContext';
import { fetchAsset, peekAsset, releaseEntry, retainEntry } from './assetUrlCache';

const metaOf = (record) => (record ? {
    size: record.size,
    mime: record.mime,
    ext: record.ext,
    mediaKind: record.mediaKind,
    name: record.name,
    hasThumb: Boolean(record.thumb),
} : null);

/**
 * Returns the IndexedDB record metadata for a local asset URI.
 * Records are shared with the asset URL cache, so the grid reads each asset once per session
 * instead of once per component on every remount.
 */
export default function useAssetRecord(uri) {
    const assets = useAssets();
    const version = assets?.assetVersion ?? 0;
    const embeded = typeof uri === 'string' && uri.startsWith('embeded://');
    const [record, setRecord] = useState(() => (embeded ? peekAsset(version, uri)?.meta ?? null : null));
    const [loading, setLoading] = useState(Boolean(uri) && embeded && !peekAsset(version, uri)?.meta);

    useEffect(() => {
        let cancelled = false;
        if (!uri || uri.startsWith('data:') || /^https?:\/\//i.test(uri) || uri === 'ccdefault:') {
            setRecord(null);
            setLoading(false);
            return undefined;
        }

        const cached = peekAsset(version, uri);
        if (cached?.meta) {
            setRecord(cached.meta);
            setLoading(false);
            retainEntry(cached);
            return () => releaseEntry(cached);
        }

        setLoading(true);
        fetchAsset(version, uri, () => getAsset(uri))
            .then((next) => {
                if (!cancelled) setRecord(metaOf(next));
            })
            .catch(() => {
                if (!cancelled) setRecord(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => { cancelled = true; };
    }, [uri, version]);

    return {record, loading};
}
