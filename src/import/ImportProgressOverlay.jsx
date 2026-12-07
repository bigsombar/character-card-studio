import { useSyncExternalStore } from 'react';
import Dialog from '@mui/material/Dialog';

import useIsMobile from '../hooks/useIsMobile';
import { tokens } from '../theme/tokens';
import DesktopImportProgress from './DesktopImportProgress';
import MobileImportProgress from './MobileImportProgress';
import importTask from './importTaskStore';
import './importProgress.css';

const TITLE_ID = 'import-progress-title';
const DESCRIPTION_ID = 'import-progress-description';

// Palette and type stacks come from the single token source, exposed to the scoped stylesheet.
const THEME_VARS = {
    '--ip-bg': tokens.color.bg,
    '--ip-surface': tokens.color.surface,
    '--ip-deep': tokens.color.bgDeep,
    '--ip-border': tokens.color.border,
    '--ip-text': tokens.color.text,
    '--ip-muted': tokens.color.textMuted,
    '--ip-dim': tokens.color.textDisabled,
    '--ip-yellow': tokens.color.yellow,
    '--ip-jade': tokens.color.jade,
    '--ip-orange': tokens.color.orange,
    '--ip-body': tokens.font.body,
    '--ip-display': tokens.font.display,
    '--ip-mono': tokens.font.mono,
};

/**
 * Global host for the slow-import overlay.
 *
 * Mounted once in `AppProviders`, above both shells, so it survives section changes and the
 * desktop/mobile switch. It only mounts a dialog once the import has run for two seconds; until
 * then the compact toolbar message from `handleCardFile` carries the status.
 */
export default function ImportProgressOverlay() {
    const state = useSyncExternalStore(
        importTask.subscribe,
        importTask.getSnapshot,
        importTask.getSnapshot,
    );
    const isMobile = useIsMobile();

    return (
        <Dialog
            aria-describedby={isMobile ? undefined : DESCRIPTION_ID}
            aria-labelledby={TITLE_ID}
            fullScreen={isMobile}
            maxWidth={false}
            // The import writes to IndexedDB: Escape and outside clicks must not dismiss it mid-write.
            onClose={() => {}}
            open={state.visible}
            slotProps={{
                backdrop: {
                    sx: {
                        backgroundColor: 'rgba(20, 20, 20, 0.62)',
                        // Blur is desktop-only: re-blurring the page every frame is expensive on phones.
                        backdropFilter: isMobile ? 'none' : 'blur(9px)',
                    },
                },
                paper: {
                    sx: {
                        ...THEME_VARS,
                        m: isMobile ? 0 : 2,
                        width: isMobile ? '100%' : 748,
                        maxWidth: isMobile ? 'none' : 'calc(100vw - 48px)',
                        overflow: 'hidden',
                        color: 'var(--ip-text)',
                        backgroundImage: 'none',
                        backgroundColor: isMobile ? 'var(--ip-bg)' : 'var(--ip-surface)',
                        border: isMobile ? 'none' : '1px solid var(--ip-border)',
                        borderRadius: isMobile ? 0 : '12px',
                        boxShadow: isMobile ? 'none' : '0 30px 90px rgba(0, 0, 0, 0.55)',
                    },
                },
            }}
        >
            {isMobile
                ? <MobileImportProgress state={state} titleId={TITLE_ID} />
                : <DesktopImportProgress descriptionId={DESCRIPTION_ID} state={state} titleId={TITLE_ID} />}
        </Dialog>
    );
}
