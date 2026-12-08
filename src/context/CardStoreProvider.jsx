import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import debounce from 'lodash.debounce';

import { CardStoreContext } from './cardStoreContext';
import { createNewCard } from '../spec/emptyCard';
import loadInitialProject from '../storage/loadInitialProject';
import { saveProject } from '../storage/projectStore';
import { registerFlushHandler } from '../utils/chunkRecovery';

export const CardStoreProvider = ({children}) => {
    const [cardData, setCardData] = useState(createNewCard);
    // Patch only the `data` payload; the spec header and unknown top-level keys stay untouched.
    const patchCardData = useCallback((patch) => {
        setCardData((prev) => {
            const resolved = typeof patch === 'function' ? patch(prev) : patch;
            return { ...prev, data: { ...prev.data, ...resolved } };
        });
    }, [setCardData]);
    const [isHydrating, setIsHydrating] = useState(true);
    const [initialWarnings, setInitialWarnings] = useState([]);
    const [saveState, setSaveState] = useState({status: 'idle', savedAt: null, error: null});

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                const loaded = await loadInitialProject();
                if (cancelled) return;
                if (loaded?.card) setCardData(loaded.card);
                if (loaded?.warnings?.length) setInitialWarnings(loaded.warnings);
            } catch (error) {
                if (!cancelled) {
                    setInitialWarnings([{
                        code: 'PROJECT_LOAD_FAILED',
                        message: `The project could not be loaded: ${error.message}`,
                    }]);
                }
            } finally {
                if (!cancelled) setIsHydrating(false);
            }
        })();

        return () => { cancelled = true; };
    }, []);

    const writeProject = useCallback(async (card) => {
        setSaveState((previous) => ({...previous, status: 'saving', error: null}));
        try {
            await saveProject(card);
            setSaveState({status: 'saved', savedAt: new Date(), error: null});
        } catch (error) {
            setSaveState({status: 'error', savedAt: null, error: error.message});
        }
    }, []);

    const queueProjectSave = useMemo(() => debounce(writeProject, 1000), [writeProject]);

    // A recovery reload unloads the tab without unmounting React, so the pending debounce would be
    // dropped. `flushSave` writes the latest card immediately and is registered with the chunk
    // recovery, which awaits it before reloading.
    const cardRef = useRef(cardData);
    cardRef.current = cardData;
    const isHydratingRef = useRef(isHydrating);
    isHydratingRef.current = isHydrating;

    const flushSave = useCallback(async () => {
        if (isHydratingRef.current) return;

        queueProjectSave.cancel();
        await writeProject(cardRef.current);
    }, [queueProjectSave, writeProject]);

    useEffect(() => {
        if (!isHydrating) queueProjectSave(cardData);
    }, [cardData, isHydrating, queueProjectSave]);

    useEffect(() => () => {
        queueProjectSave.cancel();
    }, [queueProjectSave]);

    useEffect(() => registerFlushHandler(flushSave), [flushSave]);

    useEffect(() => {
        const handlePageHide = () => {
            void flushSave();
        };

        window.addEventListener('pagehide', handlePageHide);
        return () => window.removeEventListener('pagehide', handlePageHide);
    }, [flushSave]);

    return(
        <CardStoreContext.Provider value={{ cardData, setCardData, patchCardData, isHydrating, initialWarnings, saveState }}>
            {children}
        </CardStoreContext.Provider>
    );
};

export default CardStoreProvider;
