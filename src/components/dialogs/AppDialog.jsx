import { forwardRef, useCallback, useRef } from 'react';
import { Dialog } from '@mui/material';

import useIsMobile from '../../hooks/useIsMobile';
import useBackClose from '../../mobile/useBackClose';

/**
 * Shared MUI Dialog wrapper.
 *
 * On mobile it connects every dialog to the central back-gesture stack so Android's hardware
 * back closes the dialog instead of changing the editor section. `canClose` can be a boolean or a
 * `(event, reason) => boolean` function for dialogs that must stay open while a task is running.
 * An `onClose` handler may also return `false` to keep the dialog open.
 */
const AppDialog = forwardRef(function AppDialog({
    canClose = true,
    children,
    onClose,
    open,
    useSystemBack = true,
    ...props
}, ref) {
    const isMobile = useIsMobile();
    const canCloseRef = useRef(canClose);
    canCloseRef.current = canClose;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    const handleClose = useCallback((event, reason) => {
        const gate = canCloseRef.current;
        const allowed = typeof gate === 'function' ? gate(event, reason) : gate;
        if (allowed === false) return false;
        const result = onCloseRef.current?.(event, reason);
        return result === false ? false : undefined;
    }, []);

    // MUI Dialog already closes on Escape; the shared hook only needs to own hardware back here.
    useBackClose(Boolean(open) && isMobile && useSystemBack, handleClose, { handleEscape: false });

    return (
        <Dialog
            {...props}
            onClose={handleClose}
            open={open}
            ref={ref}
        >
            {children}
        </Dialog>
    );
});

export default AppDialog;
