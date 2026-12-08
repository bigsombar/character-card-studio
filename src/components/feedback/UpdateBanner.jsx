import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, IconButton, Snackbar, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

import useIsMobile from '../../hooks/useIsMobile';
import { reloadEditor, UPDATE_REQUIRED_EVENT } from '../../utils/chunkRecovery';

/**
 * Explains a deployment the running tab cannot recover from on its own: the automatic reload was
 * rate-limited, the browser is offline or an extension blocks the chunk request.
 *
 * Lives outside the error boundary so it stays visible whatever the editor is rendering. Phones
 * anchor it under the 56 px app bar (the bottom holds the dock and the section actions), desktop
 * anchors it at the bottom so the section toolbar stays clickable.
 */
export default function UpdateBanner() {
    const [open, setOpen] = useState(false);
    const isMobile = useIsMobile();

    useEffect(() => {
        const handleUpdateRequired = () => setOpen(true);

        window.addEventListener(UPDATE_REQUIRED_EVENT, handleUpdateRequired);
        return () => window.removeEventListener(UPDATE_REQUIRED_EVENT, handleUpdateRequired);
    }, []);

    const dismiss = useCallback(() => setOpen(false), []);

    return (
        <Snackbar
            anchorOrigin={{ horizontal: 'center', vertical: isMobile ? 'top' : 'bottom' }}
            autoHideDuration={null}
            onClose={dismiss}
            open={open}
            sx={isMobile ? { top: 'calc(env(safe-area-inset-top) + 64px)' } : undefined}
        >
            <Alert
                action={(
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                        <Button color="inherit" onClick={reloadEditor} size="small">Reload</Button>
                        <IconButton aria-label="Dismiss update notice" onClick={dismiss} size="small">
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                )}
                severity="warning"
                sx={{ maxWidth: { sm: 560, xs: 'calc(100vw - 24px)' }, width: '100%' }}
            >
                A newer version of the editor is available, or a browser extension is blocking its code.
                Reload to try.
            </Alert>
        </Snackbar>
    );
}
