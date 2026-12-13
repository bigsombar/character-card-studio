import { useEffect, useState } from 'react';
import {
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
} from '@mui/material';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';

import { claimSingleTab, getSingleTabStatus, subscribeSingleTab } from './singleTabLock';

const TITLE_ID = 'single-tab-title';
const DESCRIPTION_ID = 'single-tab-description';

/**
 * Renders the editor only when this tab owns the browser-wide editor lock.
 *
 * A second tab shows a blocking notice instead. The guard sits outside `CardStoreProvider` so a
 * blocked tab never reads or writes IndexedDB, and it unlocks by itself once the other tab closes.
 */
export default function SingleTabGuard({ children }) {
    const [status, setStatus] = useState(getSingleTabStatus);

    useEffect(() => {
        const unsubscribe = subscribeSingleTab(setStatus);
        claimSingleTab();
        return unsubscribe;
    }, []);

    if (status === 'owner') return children;

    if (status === 'blocked') {
        return (
            <Dialog
                aria-describedby={DESCRIPTION_ID}
                aria-labelledby={TITLE_ID}
                fullWidth
                maxWidth="sm"
                open
            >
                <DialogTitle id={TITLE_ID} sx={{ pb: 1 }}>
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                        <WarningAmberRounded sx={{ color: 'primary.main', fontSize: 30 }} />
                        <span>This editor is already open</span>
                    </Stack>
                </DialogTitle>
                <DialogContent>
                    <Typography color="text.secondary" id={DESCRIPTION_ID} variant="body2">
                        Character Card Studio is open in another tab of this browser. Two tabs editing the
                        same local card can overwrite each other&apos;s changes and media, so this tab stays
                        locked.
                    </Typography>
                    <Typography color="text.secondary" sx={{ mt: 1.5 }} variant="body2">
                        Close this tab and keep the other one. This window unlocks by itself as soon as the
                        other tab is closed.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2.5 }}>
                    <Button onClick={() => window.location.reload()} variant="contained">
                        Reload
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    // A few milliseconds while the browser answers the lock query.
    return (
        <Box
            sx={{
                alignItems: 'center',
                backgroundColor: 'background.default',
                display: 'flex',
                justifyContent: 'center',
                minHeight: '100vh',
            }}
        >
            <CircularProgress size={28} />
        </Box>
    );
}
