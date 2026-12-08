import { Alert, AlertTitle, Box, Button } from '@mui/material';

import { reloadEditor } from '../../utils/chunkRecovery';

/**
 * Inline replacement for a lazily loaded section or dialog whose chunk the deployment removed and
 * whose automatic reload was rate-limited. Deliberately compact: the rest of the editor still
 * works, so this must not take over the screen.
 */
export default function ChunkLoadFallback() {
    return (
        <Box role="status" sx={{ p: { xs: 1.5, md: 2 } }}>
            <Alert severity="warning">
                <AlertTitle>This part needs the latest version</AlertTitle>
                The editor was updated, or a browser extension is blocking its code. Reload to try.
            </Alert>
            <Button onClick={reloadEditor} sx={{ mt: 1.5 }} variant="contained">
                Reload editor
            </Button>
        </Box>
    );
}
