import { useCallback, useEffect, useState } from 'react';

import exampleAvatar from '../assets/example_avatar.png';
import { MAX_HEADER_PROBE_BYTES } from '../assets/media';
import { detectAnimation } from '../assets/mediaProbe';
import { dropPngTextPayloads } from '../png/cardPng';
import { dataUrlToBlob } from '../utils/blob';
import { imageSourceToPngArrayBuffer } from '../utils/imageToPng';
import { useAssets } from '../context/AssetContext';
import { useNotifications } from '../context/NotificationContext';

// Versioned separately from the legacy `previewImage` key so an old cached placeholder can never
// be shown after the bundled avatar changes.
export const PORTRAIT_STORAGE_KEY = 'portraitPreview';

/**
 * Mirrors the active portrait into localStorage so the next visit starts with the right image.
 *
 * Browsers cap this storage at a few megabytes per origin, and a photo-sized data URL can push a
 * write past that cap. The cached copy is discarded on failure by design: a surviving entry would
 * belong to whichever card was open before, and the editor would reopen with the wrong portrait.
 * The in-memory portrait is unaffected, so only the across-reload behaviour is lost.
 */
function persistPortrait(dataUrl) {
    try {
        localStorage.setItem(PORTRAIT_STORAGE_KEY, dataUrl);
    } catch (error) {
        localStorage.removeItem(PORTRAIT_STORAGE_KEY);
        console.warn('Portrait not cached; the next visit will start from the default image.', error);
    }
}

function clearPersistedPortrait() {
    try {
        localStorage.removeItem(PORTRAIT_STORAGE_KEY);
    } catch {
        // Storage can be unavailable in private or restricted contexts; the in-memory avatar still works.
    }
}

function readAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

async function isAnimatedImage(file) {
    try {
        const head = new Uint8Array(await file.slice(0, MAX_HEADER_PROBE_BYTES).arrayBuffer());
        return Boolean(detectAnimation(head)?.animated);
    } catch {
        return false;
    }
}

function bufferToDataUrl(buffer) {
    const blob = new Blob([buffer], { type: 'image/png' });
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.readAsDataURL(blob);
    });
}

// Browser image compression is only needed after a portrait upload, so keep it out of the initial
// bundle. Web-worker mode is disabled because the library otherwise loads its worker from a CDN.
async function normalizePngBlob(blob) {
    const { default: imageCompression } = await import('browser-image-compression');
    const compressed = await imageCompression(blob, { useWebWorker: false });
    return imageCompression.getDataUrlFromFile(compressed);
}

/**
 * Portrait state for the editor shell.
 *
 * The main icon asset always wins over the locally cached preview, because the asset is what the
 * CHARX and PNG exporters embed. Uploading a file strips any card chunks, normalizes non-PNG
 * images to PNG, caches the result for reloads and refreshes the main icon asset in one place.
 *
 * @param {Object} options
 * @param {File|{name: string}|null} options.file Selected card file; PNG files also seed the preview
 * @param {string|undefined} options.mainIconUrl Resolved URL of the V3 main icon asset, if any
 * @returns {{
 *   applyCompression: Function,
 *   exportBytes: number|null,
 *   handlePortraitUpload: Function,
 *   portraitSource: string,
 *   resetPortrait: Function
 * }}
 */
export default function usePortraitPipeline({ file, mainIconUrl }) {
    const { setMainIcon } = useAssets();
    const { notify } = useNotifications();
    const [cachedPortrait, setCachedPortrait] = useState(exampleAvatar);
    const [exportBytes, setExportBytes] = useState(null);

    const updateMainIcon = useCallback(async (dataUrl) => {
        const blob = await dataUrlToBlob(dataUrl);
        const iconFile = new File([blob], 'card-portrait.png', { type: blob.type || 'image/png' });
        await setMainIcon(iconFile);
    }, [setMainIcon]);

    const rememberPortrait = useCallback(async (dataUrl) => {
        setCachedPortrait(dataUrl);
        persistPortrait(dataUrl);
        try {
            await updateMainIcon(dataUrl);
        } catch (error) {
            console.warn('Could not update the main icon asset:', error);
        }
    }, [updateMainIcon]);

    const resetPortrait = useCallback(() => {
        setCachedPortrait(exampleAvatar);
        clearPersistedPortrait();
    }, []);

    const applyCompression = useCallback(async (dataUrl) => {
        await rememberPortrait(dataUrl);
    }, [rememberPortrait]);

    // Restore the last portrait as soon as the shell mounts; the main icon asset (if the project
    // has one) replaces it once assets finish hydrating.
    useEffect(() => {
        const stored = localStorage.getItem(PORTRAIT_STORAGE_KEY);
        if (stored) setCachedPortrait(stored);
    }, []);

    // A PNG card carries its own portrait. Strip the card chunks before caching the image, and
    // ignore synthetic file labels (the card name) so they cannot wipe a stored portrait.
    useEffect(() => {
        let cancelled = false;
        if (!file) return undefined;
        if (!/.+\.png$/i.test(file.name)) {
            if (typeof file.size === 'number') setCachedPortrait(exampleAvatar);
            return undefined;
        }

        (async () => {
            try {
                const sourceBytes = await readAsArrayBuffer(file);
                const stripped = await dropPngTextPayloads(sourceBytes, ['ccv3', 'chara']);
                const dataUrl = await bufferToDataUrl(stripped);
                if (!cancelled) {
                    setCachedPortrait(dataUrl);
                    persistPortrait(dataUrl);
                }
            } catch (error) {
                if (!cancelled) console.warn('Could not read the PNG portrait:', error);
            }
        })();

        return () => { cancelled = true; };
    }, [file]);

    const handlePortraitUpload = useCallback(async (event) => {
        const selectedFile = event.target.files?.[0];
        if (!selectedFile) return;

        if (await isAnimatedImage(selectedFile)) {
            notify({
                title: 'Animated portrait',
                severity: 'warning',
                message: 'Only the first frame will be used as the card portrait.',
            });
        }

        if (selectedFile.type.startsWith('image/') && selectedFile.type !== 'image/png') {
            const img = new Image();
            const objectUrl = URL.createObjectURL(selectedFile);
            img.onerror = () => URL.revokeObjectURL(objectUrl);
            img.onload = async () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    canvas.getContext('2d').drawImage(img, 0, 0);
                    const dataUrl = canvas.toDataURL('image/png');
                    const pngBlob = await (await fetch(dataUrl)).blob();
                    await rememberPortrait(await normalizePngBlob(pngBlob));
                } catch (error) {
                    console.error('Could not convert the portrait to PNG:', error);
                } finally {
                    URL.revokeObjectURL(objectUrl);
                }
            };
            img.src = objectUrl;
            return;
        }

        if (selectedFile.type === 'image/png') {
            try {
                const sourceBytes = await readAsArrayBuffer(selectedFile);
                const stripped = await dropPngTextPayloads(sourceBytes, ['ccv3', 'chara']);
                const pngBlob = new Blob([stripped], { type: 'image/png' });
                await rememberPortrait(await normalizePngBlob(pngBlob));
            } catch (error) {
                console.error('Could not strip PNG chunks and convert the portrait:', error);
            }
            return;
        }

        notify({ title: 'Unsupported portrait', severity: 'error', message: 'Choose an image file.' });
    }, [notify, rememberPortrait]);

    const portraitSource = mainIconUrl || cachedPortrait;

    // The footer reports the size of the PNG that would be exported, so measure the portrait after
    // stripping every text chunk rather than only the two card keywords.
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const buffer = await imageSourceToPngArrayBuffer(portraitSource);
                const cleaned = await dropPngTextPayloads(buffer);
                if (alive) setExportBytes(cleaned.byteLength);
            } catch {
                if (alive) setExportBytes(null);
            }
        })();
        return () => { alive = false; };
    }, [portraitSource]);

    return {
        applyCompression,
        exportBytes,
        handlePortraitUpload,
        portraitSource,
        resetPortrait,
    };
}
