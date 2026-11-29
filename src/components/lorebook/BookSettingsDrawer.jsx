import {
    Box,
    Button,
    Divider,
    Drawer,
    IconButton,
    Stack,
    Typography,
} from '@mui/material';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';

import useIsMobile from '../../hooks/useIsMobile';
import useBackClose from '../../mobile/useBackClose';
import JsonObjectField from '../fields/JsonObjectField';
import { BookSettingNumberField, BookSettingTextField } from './BookFieldInputs';
import TriStateSwitch from './TriStateSwitch';

const SCROLLBAR_SX = {
    scrollbarColor: '#747474 #2f2f2f',
    scrollbarWidth: 'thin',
    '&::-webkit-scrollbar': { width: 9 },
    '&::-webkit-scrollbar-thumb': {
        backgroundColor: '#747474',
        backgroundClip: 'content-box',
        border: '2px solid transparent',
        borderRadius: 8,
    },
    '&::-webkit-scrollbar-track': { backgroundColor: '#2f2f2f' },
};

export default function BookSettingsDrawer({
    book,
    onBookChange,
    onClose,
    onDownload,
    onImportFile,
    onRemove,
    open,
}) {
    const isMobile = useIsMobile();
    useBackClose(open && isMobile, onClose);

    return (
        <Drawer
            anchor="right"
            onClose={onClose}
            open={open}
            slotProps={{
                paper: {
                    sx: {
                        backgroundColor: 'background.paper',
                        backgroundImage: 'none',
                        borderLeft: 1,
                        borderColor: 'divider',
                        maxWidth: '100%',
                        width: { xs: '100%', sm: 390 },
                    },
                },
            }}
        >
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <Box sx={{ borderBottom: 1, borderColor: 'divider', p: 2 }}>
                    <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography
                                component="div"
                                sx={{ color: 'text.secondary', fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}
                            >
                                Character book
                            </Typography>
                            <Typography
                                component="h2"
                                sx={{ fontFamily: '"Space Grotesk Variable", "Space Grotesk", sans-serif', fontSize: '1.15rem', fontWeight: 600, mt: 0.25 }}
                            >
                                Book settings
                            </Typography>
                        </Box>
                        <IconButton aria-label="Close book settings" onClick={onClose} size="small">
                            <CloseOutlined fontSize="small" />
                        </IconButton>
                    </Stack>
                </Box>

                <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 2, ...SCROLLBAR_SX }}>
                    <Stack spacing={2}>
                        <BookSettingTextField fieldKey="name" minRows={1} onValueChange={onBookChange} />
                        <BookSettingTextField fieldKey="description" onValueChange={onBookChange} />

                        <Divider />
                        <Box>
                            <Typography
                                component="div"
                                sx={{ color: 'text.secondary', fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.1em', mb: 1, textTransform: 'uppercase' }}
                            >
                                Retrieval
                            </Typography>
                            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: '1fr 1fr' }}>
                                <BookSettingNumberField fieldKey="scan_depth" label="Scan depth" onValueChange={onBookChange} />
                                <BookSettingNumberField fieldKey="token_budget" label="Token budget" onValueChange={onBookChange} />
                            </Box>
                            <Typography color="text.secondary" sx={{ fontSize: '0.72rem', lineHeight: 1.5, mt: 1 }} variant="caption">
                                Scan depth limits how many recent messages are checked. The token budget caps the whole book.
                            </Typography>
                        </Box>

                        <TriStateSwitch
                            description="Allow matched entries to trigger other entries while the book is scanned."
                            helpKey="character_book.recursive_scanning"
                            label="Recursive scanning"
                            last
                            onChange={(value) => onBookChange('recursive_scanning', value)}
                            value={book.recursive_scanning}
                        />

                        <Divider />

                        <JsonObjectField
                            helpKey="character_book.extensions"
                            label="Lorebook extensions (JSON)"
                            onApply={(extensions) => onBookChange('extensions', extensions)}
                            rows={4}
                            value={book.extensions}
                        />

                        <Divider />

                        <Box>
                            <Typography
                                component="div"
                                sx={{ color: 'text.secondary', fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.1em', mb: 1, textTransform: 'uppercase' }}
                            >
                                Import / export
                            </Typography>
                            <Stack spacing={1}>
                                <Button component="label" fullWidth startIcon={<UploadFileOutlined />} variant="outlined">
                                    Import from card
                                    <input accept=".json,.png,.charx" hidden onChange={onImportFile} type="file" />
                                </Button>
                                <Button fullWidth onClick={onDownload} startIcon={<DownloadOutlined />} variant="outlined">
                                    Download lorebook
                                </Button>
                            </Stack>
                        </Box>

                        <Box sx={{ pt: 1 }}>
                            <Button
                                color="error"
                                fullWidth
                                onClick={onRemove}
                                startIcon={<DeleteOutline />}
                                variant="text"
                            >
                                Remove lorebook
                            </Button>
                        </Box>
                    </Stack>
                </Box>

                <Box sx={{ borderTop: 1, borderColor: 'divider', p: 1.5 }}>
                    <Button fullWidth onClick={onClose} variant="contained">
                        Done
                    </Button>
                </Box>
            </Box>
        </Drawer>
    );
}
