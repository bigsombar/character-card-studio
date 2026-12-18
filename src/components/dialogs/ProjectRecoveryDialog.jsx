import { useEffect, useState } from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
} from '@mui/material';

import { useCardStore } from '../../context/cardStoreContext';
import { buildRecoveryCharx } from '../../export/recoveryArchive';
import useIsMobile from '../../hooks/useIsMobile';
import { downloadBlob } from '../../utils/blob';

function recoveryFileName(extension) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    return `card-recovery-${stamp}.${extension}`;
}

/**
 * Shown when the stored project exists but cannot be normalized. Autosave stays paused until the
 * user downloads a raw backup (JSON or CHARX with local assets) or explicitly discards it.
 */
export default function ProjectRecoveryDialog() {
    const { recovery, resolveRecovery } = useCardStore();
    const isMobile = useIsMobile();
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(null);
    const [confirmDiscard, setConfirmDiscard] = useState(false);

    useEffect(() => {
        setBusy(null);
        setError(null);
        setConfirmDiscard(false);
    }, [recovery]);

    if (!recovery) return null;

    const canDownload = Boolean(recovery.rawJson);
    const working = Boolean(busy);

    const handleDownloadJson = () => {
        if (working) return;
        setError(null);
        try {
            downloadBlob(
                new Blob([recovery.rawJson], { type: 'application/json' }),
                recoveryFileName('json'),
            );
            resolveRecovery();
        } catch (downloadError) {
            setError(downloadError?.message || 'Could not download the project JSON.');
        }
    };

    const handleDownloadCharx = async () => {
        if (working) return;
        setBusy('charx');
        setError(null);
        try {
            const blob = await buildRecoveryCharx(recovery.rawJson);
            downloadBlob(blob, recoveryFileName('charx'));
            resolveRecovery();
        } catch (archiveError) {
            setError(archiveError?.message || 'Could not build the recovery archive.');
            setBusy(null);
        }
    };

    const handleDiscard = () => {
        if (working) return;
        if (!confirmDiscard) {
            setConfirmDiscard(true);
            return;
        }
        resolveRecovery();
    };

    return (
        <Dialog
            aria-describedby="project-recovery-description"
            aria-labelledby="project-recovery-title"
            fullScreen={isMobile}
            fullWidth
            maxWidth="sm"
            open
        >
            <DialogTitle id="project-recovery-title">Stored project could not be loaded</DialogTitle>
            <DialogContent dividers>
                <Alert severity="error">{recovery.error}</Alert>
                <Typography id="project-recovery-description" sx={{ mt: 2 }} variant="body2">
                    The saved card in this browser could not be read. Autosave is paused so the damaged record is
                    not overwritten. Download a backup to repair it, or discard it and start with an empty card.
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1.5 }} variant="body2">
                    JSON contains just the raw card fields. CHARX includes the raw card.json plus every locally
                    stored asset file, so you can repair the JSON and keep the media.
                </Typography>
                {!canDownload && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                        The damaged data could not be serialized to JSON, so it can only be discarded.
                    </Alert>
                )}
                {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                {confirmDiscard && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                        Discard the damaged project without a backup? This cannot be undone.
                    </Alert>
                )}
            </DialogContent>
            <DialogActions
                sx={isMobile
                    ? { p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))' }
                    : { flexWrap: 'wrap' }}
            >
                <Stack
                    direction={isMobile ? 'column' : 'row'}
                    spacing={1}
                    sx={{
                        alignItems: isMobile ? 'stretch' : 'center',
                        flexWrap: 'wrap',
                        justifyContent: 'flex-end',
                        width: isMobile ? '100%' : 'auto',
                        ...(isMobile ? { '& .MuiButton-root': { width: '100%' } } : {}),
                    }}
                >
                    <Button
                        disabled={!canDownload || working}
                        onClick={handleDownloadJson}
                        variant="contained"
                    >
                        Download JSON
                    </Button>
                    <Button
                        disabled={!canDownload || working}
                        onClick={handleDownloadCharx}
                        variant="contained"
                    >
                        {busy === 'charx' ? 'Preparing CHARX…' : 'Download CHARX'}
                    </Button>
                    <Button
                        color="error"
                        disabled={working}
                        onClick={handleDiscard}
                        variant={confirmDiscard ? 'contained' : 'outlined'}
                    >
                        {confirmDiscard ? 'Confirm discard' : 'Discard and start fresh'}
                    </Button>
                    {confirmDiscard && (
                        <Button disabled={working} onClick={() => setConfirmDiscard(false)} variant="outlined">
                            Cancel
                        </Button>
                    )}
                </Stack>
            </DialogActions>
        </Dialog>
    );
}
