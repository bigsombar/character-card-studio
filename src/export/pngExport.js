import { composeCardPng, createExportSnapshot } from '../png/cardPng';
import { sanitizeBytesForExport } from '../assets/sanitizeMedia';
import { imageSourceToPngArrayBuffer } from '../utils/imageToPng';

/**
 * Builds a lossy V3 PNG: only the main icon is retained (as ccdefault:), because PNG cannot
 * carry audio/video or additional CHARX assets. The caller should show the returned warnings.
 *
 * @param {Object} card
 * @param {string} portraitSource Object/data URL used as the actual PNG image
 * @param {{stripMetadata?: boolean, portraitFallback?: boolean}} [options] `portraitFallback` is
 *   set when the card declares a main icon whose data could not be resolved, so the PNG contains
 *   the default avatar instead of the real portrait.
 * @returns {Promise<{blob: Blob, card: Object, warnings: Array}>}
 */
export default async function exportV3Png(card, portraitSource, options = {}) {
    const {stripMetadata = true, portraitFallback = false} = options;
    const outgoing = createExportSnapshot(card);
    const assets = outgoing.data.assets ?? [];
    const mainIcon = assets.find((asset) => asset.type === 'icon' && asset.name === 'main');
    const warnings = [];

    if (assets.length > (mainIcon ? 1 : 0)) {
        warnings.push({
            code: 'PNG_ASSETS_OMITTED',
            message: 'PNG export can only include the main icon. Audio, video and extra image assets were omitted; use CHARX to keep them.',
        });
    }
    if (!mainIcon && assets.length > 0) {
        warnings.push({
            code: 'PNG_NO_MAIN_ICON',
            message: 'No icon/main asset was found; the PNG uses the current portrait image.',
        });
    }
    if (portraitFallback) {
        warnings.push({
            code: 'PNG_PORTRAIT_FALLBACK',
            message: 'The main icon data could not be read, so the PNG contains the default avatar while the card still declares its main icon as ccdefault:. Re-add the icon to export the real portrait.',
        });
    }

    const cardForPng = {
        ...outgoing,
        data: {
            ...outgoing.data,
            assets: mainIcon ? [{...mainIcon, uri: 'ccdefault:'}] : undefined,
        },
    };

    const pngArrayBuffer = await imageSourceToPngArrayBuffer(portraitSource);
    const clean = sanitizeBytesForExport(pngArrayBuffer, 'png', {stripMetadata});
    const png = await composeCardPng(clean.bytes, cardForPng);
    if (clean.stripped.length > 0) {
        warnings.push({
            code: 'PNG_METADATA_STRIPPED',
            message: `Private metadata (${clean.stripped.join(', ')}) was removed from the exported portrait.`,
        });
    }

    return {
        blob: new Blob([png], {type: 'image/png'}),
        card: cardForPng,
        warnings,
    };
}
