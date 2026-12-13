import { createContext, Suspense, useCallback, useContext, useMemo, useRef, useState } from 'react';

import exampleAvatar from '../assets/example_avatar.png';
import useAssetUrl from '../hooks/useAssetUrl';
import validateCardV3 from '../spec/validateCardV3';
import { createExportSnapshot } from '../png/cardPng';
import { downloadBlob } from '../utils/blob';
import { safeFilename } from '../utils/filename';
import lazyWithRetry from '../utils/lazyWithRetry';
import { isStaleChunkError, recoverFromStaleChunk } from '../utils/chunkRecovery';
import { useCardStore } from './cardStoreContext';
import { useNotifications } from './NotificationContext';

const ExportContext = createContext(null);

// The export dialog pulls MUI Select/Radio/Switch/Tabs and the validation stack into the
// entry chunk. Split it out and only fetch it once the user actually opens the dialog.
const ExportDialog = lazyWithRetry(() => import('../components/dialogs/ExportDialog'), 'ExportDialog');

const FORMAT_EXTENSION = { charx: 'charx', json: 'json', png: 'png' };
const FORMAT_LABEL = { charx: 'CHARX', json: 'V3 JSON', png: 'V3 PNG' };

/**
 * Owns export state so the top bar, toolbar and export dialog all trigger the same flow.
 * Heavy archive/PNG modules are imported on demand to keep the initial bundle small.
 */
export function ExportProvider({ children }) {
    const { cardData } = useCardStore();
    const { notify } = useNotifications();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [dialogLoaded, setDialogLoaded] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [progress, setProgress] = useState(null);
    const busyRef = useRef(false);

    const mainIconAsset = (cardData?.data?.assets ?? [])
        .find((asset) => asset.type === 'icon' && asset.name === 'main');
    const { url: mainIconUrl, loading: mainIconLoading } = useAssetUrl(mainIconAsset?.uri, { allowRemote: true });
    // The cached portrait belongs to this browser profile, not to the card, so it must never become
    // export artwork. When the declared main icon cannot be resolved, the PNG gets the default
    // avatar and `exportV3Png` reports it instead of silently shipping another card's picture.
    const pngPortrait = mainIconUrl || exampleAvatar;
    const pngPortraitFallback = Boolean(mainIconAsset) && !mainIconUrl;

    const exportCard = useCallback(async (format, options = {}) => {
        if (busyRef.current) return { ok: false, reason: 'busy' };

        const outgoing = createExportSnapshot(cardData);
        const validation = validateCardV3(outgoing);
        if (!validation.ok) {
            notify({
                title: 'Export blocked',
                severity: 'error',
                message: 'The card has structural CCv3 errors. Fix them before exporting.',
                errors: validation.errors,
                warnings: validation.warnings,
            });
            return { ok: false, validation };
        }

        busyRef.current = true;
        setExporting(true);
        setProgress({ message: `Preparing ${FORMAT_LABEL[format] ?? 'card'}…` });

        try {
            let result;
            if (format === 'charx') {
                const { default: exportCharx } = await import('../charx/charxExport');
                result = await exportCharx(outgoing, {
                    embedRemote: options.embedRemote ?? false,
                    stripMetadata: options.stripMetadata ?? true,
                    risuCompat: options.risuCompat ?? false,
                    sillyTavernCompat: options.sillyTavernCompat ?? false,
                    onProgress: setProgress,
                });
            } else if (format === 'json') {
                const { default: exportV3Json } = await import('../export/jsonExport');
                result = await exportV3Json(outgoing, {
                    inlineAssets: options.inlineAssets ?? true,
                    stripMetadata: options.stripMetadata ?? true,
                    onProgress: setProgress,
                });
            } else if (format === 'png') {
                if (mainIconLoading) {
                    notify({
                        title: 'Portrait is still loading',
                        severity: 'warning',
                        message: 'The main icon is still being read. Try the PNG export again in a moment.',
                    });
                    return { ok: false, reason: 'loading' };
                }
                const { default: exportV3Png } = await import('../export/pngExport');
                result = await exportV3Png(cardData, pngPortrait, {
                    stripMetadata: options.stripMetadata ?? true,
                    portraitFallback: pngPortraitFallback,
                });
            } else {
                throw new Error(`Unknown export format: ${format}`);
            }

            const extension = FORMAT_EXTENSION[format] ?? 'json';
            const nameSuffix = format === 'charx'
                ? (options.risuCompat ? ' (RisuAI)' : options.sillyTavernCompat ? ' (SillyTavern)' : '')
                : '';
            downloadBlob(
                result.blob,
                safeFilename(`${result.card?.data?.name ?? outgoing.data.name}${nameSuffix}`, extension),
            );

            const warnings = [...validation.warnings, ...(result.warnings ?? [])];
            const risuSummary = result.risuCompat;
            const risuNote = risuSummary
                ? ` ${risuSummary.converted} media reference${risuSummary.converted === 1 ? '' : 's'} converted and ${risuSummary.mirrors} RisuAI asset alias${risuSummary.mirrors === 1 ? '' : 'es'} added.`
                : '';
            const stSummary = result.sillyTavernCompat;
            const stNote = stSummary
                ? ` ${stSummary.converted} media reference${stSummary.converted === 1 ? '' : 's'} pointed at SillyTavern asset paths${stSummary.renamed > 0 ? `, ${stSummary.renamed} asset${stSummary.renamed === 1 ? '' : 's'} renamed to avoid a collision` : ''}${stSummary.mirrors > 0 ? `, ${stSummary.mirrors} portrait${stSummary.mirrors === 1 ? '' : 's'} mirrored` : ''}.`
                : '';
            notify({
                title: `${FORMAT_LABEL[format] ?? 'Card'} exported`,
                severity: warnings.length > 0 ? 'warning' : 'success',
                message: warnings.length > 0
                    ? `The ${FORMAT_LABEL[format] ?? 'card'} file was downloaded. Review the warnings below.${risuNote}${stNote}`
                    : `The ${FORMAT_LABEL[format] ?? 'card'} file was downloaded.${risuNote}${stNote}`,
                warnings,
            });

            return { ok: true, warnings, result };
        } catch (error) {
            // The exporter modules are chunks too; a deploy can remove them mid-session.
            if (isStaleChunkError(error)) {
                await recoverFromStaleChunk({ label: `export-${format}` });
                return { ok: false, error };
            }
            notify({
                title: `${FORMAT_LABEL[format] ?? 'Card'} export failed`,
                severity: 'error',
                message: error.message,
            });
            return { ok: false, error };
        } finally {
            busyRef.current = false;
            setExporting(false);
            setProgress(null);
        }
    }, [cardData, mainIconLoading, notify, pngPortrait, pngPortraitFallback]);

    const openExportDialog = useCallback(() => {
        setDialogLoaded(true);
        setDialogOpen(true);
    }, []);
    const closeExportDialog = useCallback(() => setDialogOpen(false), []);

    const value = useMemo(() => ({
        closeExportDialog,
        dialogOpen,
        exportCard,
        exporting,
        openExportDialog,
        progress,
    }), [closeExportDialog, dialogOpen, exportCard, exporting, openExportDialog, progress]);

    return (
        <ExportContext.Provider value={value}>
            {children}
            {dialogLoaded && (
                <Suspense fallback={null}>
                    <ExportDialog
                        cardData={cardData}
                        exporting={exporting}
                        onClose={closeExportDialog}
                        onExport={exportCard}
                        open={dialogOpen}
                        progress={progress}
                    />
                </Suspense>
            )}
        </ExportContext.Provider>
    );
}

export function useExport() {
    const context = useContext(ExportContext);
    if (!context) throw new Error('useExport must be used inside ExportProvider.');
    return context;
}
