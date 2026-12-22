import { useEffect, useState } from 'react';

import { blobImageLimitError, MEDIA_KIND } from '../assets/media';
import { createThumbnail } from '../assets/thumbnails';
import { getAsset, putAsset } from '../storage/assetStore';
import { useAssets } from '../context/AssetContext';
import {
    cachedUrl,
    ensureUrl,
    fetchAsset,
    peekAsset,
    releaseEntry,
    retainEntry,
} from './assetUrlCache';

/**
 * Resolves data:/https:/ccdefault:/embeded:// asset URIs to a URL usable by <img>/<audio>/<video>.
 * Remote HTTPS assets are opt-in: a card must not trigger an outbound request just by being opened.
 *
 * Object URLs are owned by the session cache, so remounting a section (tab switch) reuses the
 * same URL instead of re-reading IndexedDB and re-decoding the image.
 */
export default function useAssetUrl(uri, {thumb = false, fallbackToFull = false, allowRemote = false} = {}) {
    const assets = useAssets();
    const version = assets?.assetVersion ?? 0;
    const remote = typeof uri === 'string' && /^https:\/\//i.test(uri);
    const embeded = typeof uri === 'string' && uri.startsWith('embeded://');
    const variant = `${thumb ? 't' : 'f'}${fallbackToFull ? 'F' : ''}`;

    const [state, setState] = useState(() => {
        if (!embeded) {
            return {url: null, record: null, loading: Boolean(uri), error: null};
        }
        const entry = peekAsset(version, uri);
        const url = cachedUrl(entry, variant);
        return {
            url,
            record: entry?.meta ?? null,
            loading: !url,
            error: null,
        };
    });

    useEffect(() => {
        if (!uri) {
            setState({url: null, record: null, loading: false, error: null});
            return undefined;
        }

        if (uri === 'ccdefault:') {
            setState({url: null, record: null, loading: false, error: null});
            return undefined;
        }

        if (uri.startsWith('data:')) {
            if (/^data:image\/svg\+xml/i.test(uri)) {
                setState({url: null, record: null, loading: false, error: 'SVG data assets are not rendered.'});
                return undefined;
            }
            if (!/^data:(image|audio|video)\//i.test(uri)) {
                setState({url: null, record: null, loading: false, error: 'Unsupported data URI type.'});
                return undefined;
            }
            setState({url: uri, record: null, loading: false, error: null});
            return undefined;
        }

        if (remote) {
            setState({
                url: allowRemote ? uri : null,
                record: null,
                loading: false,
                error: allowRemote ? null : 'Remote asset - not loaded.',
            });
            return undefined;
        }

        if (/^http:\/\//i.test(uri)) {
            // The spec allows applications to ignore insecure HTTP assets, and loading them would
            // downgrade the page. Keep the metadata, but never render it.
            setState({url: null, record: null, loading: false, error: 'Insecure HTTP asset URLs are not loaded.'});
            return undefined;
        }

        if (!embeded) {
            setState({url: null, record: null, loading: false, error: 'Unsupported asset URI scheme.'});
            return undefined;
        }

        const cached = peekAsset(version, uri);
        const ready = cachedUrl(cached, variant);
        if (ready) {
            setState({url: ready, record: cached?.meta ?? null, loading: false, error: null});
            retainEntry(cached);
            return () => releaseEntry(cached);
        }

        let cancelled = false;
        let retained = null;
        setState({url: null, record: cached?.meta ?? null, loading: true, error: null});

        (async () => {
            try {
                const record = await fetchAsset(version, uri, () => getAsset(uri));
                if (!record) throw new Error('Asset data is missing from IndexedDB.');
                let recordForState = record;
                let blob = thumb
                    ? (record.thumb ?? (fallbackToFull ? record.blob : null))
                    : record.blob;
                if (!blob && thumb && record.mediaKind === MEDIA_KIND.video && record.blob) {
                    // Older video records may predate thumbnails (or a previous capture failed).
                    // Generate one lazily, then persist it so the next session paints immediately.
                    const generated = await createThumbnail(record.blob, MEDIA_KIND.video);
                    if (cancelled) return;
                    if (generated) {
                        recordForState = {...record, thumb: generated};
                        try {
                            await putAsset(recordForState);
                        } catch {
                            // A storage write failure must not block this session's preview.
                        }
                        blob = generated;
                    }
                }
                if (!blob) throw new Error('Asset preview is not available.');
                if (blob === record.blob) {
                    // Stored images may predate local size checks or come from a CHARX archive.
                    // Refuse to create an object URL for an oversized full-size image: decoding it
                    // can exhaust the tab's memory.
                    const tooLarge = await blobImageLimitError(blob);
                    if (tooLarge) throw new Error(tooLarge);
                }

                // Another mount may have stored this exact variant while the record was loading.
                // ensureUrl reuses that URL instead of creating a second one and revoking the
                // one already painted.
                const { entry, url } = ensureUrl(
                    version,
                    uri,
                    variant,
                    blob,
                    (source) => URL.createObjectURL(source),
                );
                retainEntry(entry);
                retained = entry;
                if (cancelled) {
                    releaseEntry(retained);
                    retained = null;
                } else {
                    setState({url, record: recordForState, loading: false, error: null});
                }
            } catch (error) {
                if (!cancelled) setState({url: null, record: null, loading: false, error: error.message});
            }
        })();

        return () => {
            cancelled = true;
            if (retained) {
                releaseEntry(retained);
                retained = null;
            }
        };
    }, [uri, thumb, fallbackToFull, version, remote, allowRemote, embeded, variant]);

    return {...state, remote};
}
