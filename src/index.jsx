import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { StyledEngineProvider } from '@mui/material';

import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/jetbrains-mono';

import './index.css';
import App from './App';
import { scheduleStaleChunkRecovery } from './utils/chunkRecovery';

// Vite fires this for every failed dynamic import, including imports the app awaits directly.
// Recovery is deferred so the per-import retry in `lazyWithRetry` can absorb a transient network
// error before the tab reloads. Production only: in dev the failure is a real module error.
if (import.meta.env.PROD) {
    window.addEventListener('vite:preloadError', () => {
        scheduleStaleChunkRecovery();
    });
}

function mountApp() {
    const container = document.getElementById('app');
    if (!container) {
        throw new Error('Application root element was not found.');
    }

    createRoot(container).render(
        <StrictMode>
            <StyledEngineProvider injectFirst>
                <App />
            </StyledEngineProvider>
        </StrictMode>,
    );
}

mountApp();
