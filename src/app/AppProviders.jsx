import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';

import ErrorBoundary from '../components/feedback/ErrorBoundary';
import UpdateBanner from '../components/feedback/UpdateBanner';
import ProjectRecoveryDialog from '../components/dialogs/ProjectRecoveryDialog';
import SingleTabGuard from './SingleTabGuard';
import { NavigationGuardProvider } from './NavigationGuardContext';
import { AssetProvider } from '../context/AssetContext';
import { CardStoreProvider } from '../context/CardStoreProvider';
import { ExportProvider } from '../context/ExportContext';
import ImportProgressOverlay from '../import/ImportProgressOverlay';
import { NotificationProvider } from '../context/NotificationContext';
import { theme } from '../theme/theme';

/**
 * Global providers and theme boundaries for the editor.
 *
 * Keeping this composition outside `App` lets the shell stay focused on layout and navigation.
 */
export default function AppProviders({ children }) {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <ErrorBoundary>
                <NavigationGuardProvider>
                    <SingleTabGuard>
                        <CardStoreProvider>
                            <AssetProvider>
                                <NotificationProvider>
                                    <ExportProvider>
                                        {children}
                                    </ExportProvider>
                                    {/* Outside both shells: an import must stay visible across section and shell switches. */}
                                    <ImportProgressOverlay />
                                </NotificationProvider>
                            </AssetProvider>
                            <ProjectRecoveryDialog />
                        </CardStoreProvider>
                    </SingleTabGuard>
                </NavigationGuardProvider>
            </ErrorBoundary>
            {/* Outside the boundary: an update notice must survive whatever the editor renders. */}
            <UpdateBanner />
        </ThemeProvider>
    );
}
