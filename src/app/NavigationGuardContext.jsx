import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

import ConfirmActionDialog from '../components/dialogs/ConfirmActionDialog';

const NavigationGuardContext = createContext(null);

/**
 * Lets a mounted view block section navigation until the user confirms discarding unsaved work.
 * A guard returns null to allow navigation, or { title, message, confirmLabel, discard } to ask.
 */
export function NavigationGuardProvider({ children }) {
    const guardsRef = useRef(new Set());
    const [pending, setPending] = useState(null);

    const registerGuard = useCallback((guard) => {
        guardsRef.current.add(guard);
        return () => guardsRef.current.delete(guard);
    }, []);

    const confirmNavigation = useCallback((proceed, cancel) => {
        const blockers = [];
        for (const guard of [...guardsRef.current]) {
            const result = guard?.();
            if (result) blockers.push(result);
        }
        if (blockers.length === 0) {
            proceed();
            return true;
        }
        setPending({
            ...blockers[0],
            proceed: () => {
                for (const blocker of blockers) blocker.discard?.();
                proceed();
            },
            cancel,
        });
        return false;
    }, []);

    const close = () => {
        const current = pending;
        setPending(null);
        current?.cancel?.();
    };

    const confirm = () => {
        const current = pending;
        setPending(null);
        current?.proceed?.();
    };

    const value = useMemo(() => ({ confirmNavigation, registerGuard }), [confirmNavigation, registerGuard]);

    return (
        <NavigationGuardContext.Provider value={value}>
            {children}
            <ConfirmActionDialog
                confirmLabel={pending?.confirmLabel ?? 'Discard changes'}
                dialogContent={pending?.message ?? ''}
                dialogTitle={pending?.title ?? 'Discard unapplied changes?'}
                handleClose={close}
                handleConfirm={confirm}
                open={Boolean(pending)}
            />
        </NavigationGuardContext.Provider>
    );
}

export function useNavigationGuard() {
    const context = useContext(NavigationGuardContext);
    if (!context) throw new Error('useNavigationGuard must be used inside NavigationGuardProvider.');
    return context;
}
