import { Box, Link, Typography } from '@mui/material';

import useIsMobile from '../../hooks/useIsMobile';
import SideRail from './SideRail';
import TopBar from './TopBar';

/**
 * Application shell: dark canvas, vertical section rail, top bar and a scroll-contained workspace.
 * The editor itself remains responsible for its content and dialogs.
 */
export default function AppShell({ activeSection, onSectionChange, children }) {
    const isMobile = useIsMobile();
    const isPagesBuild =
        typeof window !== 'undefined' && window.location.hostname === 'bigsombar.github.io';

    if (isMobile) {
        // The mobile shell (app bar, dock, sheets) lives in CardWorkspace/MobileStudio so the
        // import pipeline and dialogs stay in one place. AppShell is only a full-height viewport.
        return (
            <Box
                sx={{
                    bgcolor: 'background.default',
                    color: 'text.primary',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100vh',
                    '@supports (height: 100dvh)': { height: '100dvh' },
                    overflow: 'hidden',
                }}
            >
                {children}
            </Box>
        );
    }

    return (
        <Box
            sx={{
                bgcolor: 'background.default',
                color: 'text.primary',
                display: 'flex',
                height: '100vh',
                '@supports (height: 100dvh)': {
                    height: '100dvh',
                },
                overflow: 'hidden',
            }}
        >
            {!isMobile && <SideRail activeSection={activeSection} onSectionChange={onSectionChange} />}
            <Box sx={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
                <TopBar />
                <Box
                    component="main"
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        minWidth: 0,
                        overflow: 'hidden',
                    }}
                >
                    {children}
                </Box>
                {isPagesBuild && (
                    <Box
                        component="footer"
                        sx={{
                            bgcolor: 'background.default',
                            color: 'text.secondary',
                            flexShrink: 0,
                            px: { xs: 1.5, md: 2 },
                            py: { xs: 0.5, md: 0.75 },
                            textAlign: 'right',
                        }}
                    >
                        <Typography
                            component="p"
                            sx={{ fontSize: '0.65rem', lineHeight: 1.3, m: 0, opacity: 0.8 }}
                        >
                            DEV build ·{' '}
                            <Link
                                href="https://character-card-studio.bigsombar.workers.dev/"
                                rel="noopener noreferrer"
                                sx={{ color: 'inherit', '&:hover': { color: 'text.primary' } }}
                                target="_blank"
                                underline="hover"
                            >
                                release build
                            </Link>
                        </Typography>
                    </Box>
                )}
            </Box>
        </Box>
    );
}
