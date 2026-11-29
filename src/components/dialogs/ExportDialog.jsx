import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    ButtonBase,
    Checkbox,
    Collapse,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    LinearProgress,
    Stack,
    Switch,
    Typography,
} from '@mui/material';
import ArchiveOutlined from '@mui/icons-material/ArchiveOutlined';
import DataObjectOutlined from '@mui/icons-material/DataObjectOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import CheckCircleOutlineOutlined from '@mui/icons-material/CheckCircleOutlineOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';

import useIsMobile from '../../hooks/useIsMobile';
import useBackClose from '../../mobile/useBackClose';
import { createExportSnapshot } from '../../png/cardPng';
import validateCardV3 from '../../spec/validateCardV3';
import ValidationPanel from '../feedback/ValidationPanel';

const FORMATS = [
    {
        value: 'charx',
        title: 'CHARX',
        icon: ArchiveOutlined,
        badge: 'Recommended',
        description: 'ZIP archive with card.json plus every image, audio and video asset. Best for sharing and round-tripping.',
    },
    {
        value: 'json',
        title: 'V3 JSON',
        icon: DataObjectOutlined,
        description: 'A single JSON file. Embedded media can be inlined as data URLs so the file is self-contained.',
    },
    {
        value: 'png',
        title: 'V3 PNG',
        icon: ImageOutlined,
        description: 'Portrait image with ccv3 metadata. Lossy: only the main icon can be kept; audio and video are omitted.',
    },
];

function formatDescription(format) {
    return FORMATS.find((item) => item.value === format)?.title ?? 'card';
}

/**
 * Consolidated export surface for all supported formats. Validation is shown before the
 * download so structural errors are visible without triggering an export first.
 */
export default function ExportDialog({ cardData, exporting, onClose, onExport, open, progress }) {
    const isMobile = useIsMobile();
    const [format, setFormat] = useState('charx');
    const [embedRemote, setEmbedRemote] = useState(true);
    const [inlineAssets, setInlineAssets] = useState(true);
    const [risuCompat, setRisuCompat] = useState(false);
    const [sillyTavernCompat, setSillyTavernCompat] = useState(false);
    const [showCompat, setShowCompat] = useState(false);

    const validation = useMemo(() => validateCardV3(createExportSnapshot(cardData)), [cardData]);

    const handleClose = () => {
        if (!exporting) onClose();
    };

    useBackClose(open && isMobile, handleClose);

    const handleExport = async () => {
        const result = await onExport(format, { embedRemote, inlineAssets, risuCompat, sillyTavernCompat });
        if (result?.ok) onClose();
    };

    // Both compatibility layers rewrite the same inline media, so they cannot be combined.
    const enableRisuCompat = (checked) => {
        setRisuCompat(checked);
        if (checked) setSillyTavernCompat(false);
    };

    const enableSillyTavernCompat = (checked) => {
        setSillyTavernCompat(checked);
        if (checked) setRisuCompat(false);
    };

    const determinate = typeof progress?.current === 'number' && typeof progress?.total === 'number' && progress.total > 0;

    if (isMobile) {
        const short = {
            charx: 'Everything · card.json + assets',
            json: 'One file · media inlined',
            png: 'Main icon only · lossy',
        };
        return (
            <Dialog fullScreen onClose={handleClose} open={open} aria-labelledby="export-dialog-title">
                <Box sx={{ bgcolor: 'background.default', color: 'text.primary', display: 'flex', flexDirection: 'column', height: '100%' }}>
                    <Box component="header" sx={{ alignItems: 'center', display: 'flex', gap: 0.5, minHeight: 58, pt: 'env(safe-area-inset-top)', px: 1.5 }}>
                        <IconButton aria-label="Close export" disabled={exporting} onClick={handleClose}>
                            <CloseOutlined />
                        </IconButton>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography component="h2" id="export-dialog-title" sx={{ fontFamily: '"Space Grotesk Variable", "Space Grotesk", sans-serif', fontSize: '1.2rem', fontWeight: 600 }}>
                                Export card
                            </Typography>
                            <Typography color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                                {formatDescription(format)} · generated on this device
                            </Typography>
                        </Box>
                    </Box>

                    <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 2, pb: 2 }}>
                        <Typography color="text.secondary" sx={{ fontSize: '0.72rem', fontWeight: 650, letterSpacing: '0.06em', mt: 1, mb: 1, textTransform: 'uppercase' }}>
                            Format
                        </Typography>
                        <Stack spacing={1}>
                            {FORMATS.map((item) => {
                                const Icon = item.icon;
                                const selected = format === item.value;
                                return (
                                    <ButtonBase
                                        aria-checked={selected}
                                        key={item.value}
                                        onClick={() => setFormat(item.value)}
                                        role="radio"
                                        sx={{
                                            alignItems: 'center',
                                            bgcolor: selected ? 'rgba(20, 167, 108, 0.08)' : 'background.paper',
                                            border: 1,
                                            borderColor: selected ? 'secondary.main' : 'divider',
                                            borderRadius: 2,
                                            display: 'flex',
                                            gap: 1.5,
                                            minHeight: 66,
                                            p: 1.75,
                                            textAlign: 'left',
                                            width: '100%',
                                            '&:focus-visible': { outline: '2px solid #FFE400', outlineOffset: 2 },
                                        }}
                                    >
                                        <Box sx={{ alignItems: 'center', border: '1.5px solid', borderColor: selected ? 'secondary.main' : 'text.disabled', borderRadius: '50%', display: 'grid', flexShrink: 0, height: 22, justifyContent: 'center', width: 22 }}>
                                            {selected && <Box sx={{ bgcolor: 'secondary.main', borderRadius: '50%', height: 12, width: 12 }} />}
                                        </Box>
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography sx={{ fontSize: '0.92rem', fontWeight: 650 }}>{item.title}</Typography>
                                            <Typography color="text.secondary" sx={{ fontSize: '0.72rem', lineHeight: 1.35, mt: 0.25 }}>
                                                {short[item.value]}{item.badge ? ' · recommended' : ''}
                                            </Typography>
                                        </Box>
                                        <Icon sx={{ color: selected ? 'secondary.main' : 'text.secondary', fontSize: 20 }} />
                                    </ButtonBase>
                                );
                            })}
                        </Stack>

                        <Typography color="text.secondary" sx={{ fontSize: '0.72rem', fontWeight: 650, letterSpacing: '0.06em', mt: 2.25, mb: 1, textTransform: 'uppercase' }}>
                            Options
                        </Typography>
                        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
                            {format === 'charx' && (
                                <>
                                    <Box sx={{ alignItems: 'center', display: 'flex', gap: 1, minHeight: 62, px: 2 }}>
                                        <Box sx={{ flex: 1 }}>
                                            <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Download HTTPS assets</Typography>
                                            <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.25 }}>Embed remote images when allowed</Typography>
                                        </Box>
                                        <Switch checked={embedRemote} onChange={(event) => setEmbedRemote(event.target.checked)} slotProps={{ input: { 'aria-label': 'Download HTTPS assets' } }} />
                                    </Box>
                                    <Box sx={{ borderTop: 1, borderColor: 'divider', px: 2, py: 1 }}>
                                        <Button onClick={() => setShowCompat((value) => !value)} size="small" sx={{ px: 0 }}>
                                            {showCompat ? 'Hide' : 'Show'} advanced compatibility
                                        </Button>
                                        <Collapse in={showCompat}>
                                            <Stack spacing={1} sx={{ pb: 1.25, pt: 0.5 }}>
                                                <FormControlLabel
                                                    control={<Switch checked={risuCompat} onChange={(event) => enableRisuCompat(event.target.checked)} size="small" />}
                                                    label={<Typography sx={{ fontSize: '0.75rem' }}>RisuAI media macros</Typography>}
                                                />
                                                <FormControlLabel
                                                    control={<Switch checked={sillyTavernCompat} onChange={(event) => enableSillyTavernCompat(event.target.checked)} size="small" />}
                                                    label={<Typography sx={{ fontSize: '0.75rem' }}>SillyTavern asset paths</Typography>}
                                                />
                                                <Typography color="text.secondary" sx={{ fontSize: '0.66rem', lineHeight: 1.4 }}>
                                                    Changes only this download. The editor card and the standard export stay untouched.
                                                </Typography>
                                            </Stack>
                                        </Collapse>
                                    </Box>
                                </>
                            )}
                            {format === 'json' && (
                                <Box sx={{ alignItems: 'center', display: 'flex', gap: 1, minHeight: 62, px: 2 }}>
                                    <Box sx={{ flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Inline embedded media</Typography>
                                        <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.25 }}>Larger file, fully self-contained</Typography>
                                    </Box>
                                    <Switch checked={inlineAssets} onChange={(event) => setInlineAssets(event.target.checked)} slotProps={{ input: { 'aria-label': 'Inline embedded media' } }} />
                                </Box>
                            )}
                            {format === 'png' && (
                                <Alert severity="warning" sx={{ borderRadius: 0 }}>
                                    PNG keeps only the portrait and metadata. Use CHARX for audio, video or extra images.
                                </Alert>
                            )}
                        </Box>

                        <Box sx={{ mt: 2 }}>
                            {validation.errors.length === 0 && validation.warnings.length === 0 ? (
                                <Alert severity="success" icon={<CheckCircleOutlineOutlined />}>Card is ready to export.</Alert>
                            ) : (
                                <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                                    <ValidationPanel errors={validation.errors} maxVisible={4} warnings={validation.warnings} />
                                </Box>
                            )}
                        </Box>

                        <Typography color="text.secondary" sx={{ display: 'block', fontSize: '0.7rem', lineHeight: 1.45, mt: 1.5 }}>
                            Exports are generated on this device. The original card keeps its assets; nothing is uploaded.
                        </Typography>

                        {exporting && (
                            <Box sx={{ mt: 2 }}>
                                <LinearProgress
                                    aria-label="Export progress"
                                    value={determinate ? Math.round((progress.current / progress.total) * 100) : undefined}
                                    variant={determinate ? 'determinate' : 'indeterminate'}
                                />
                                <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: '0.72rem' }}>
                                    {progress?.message ?? `Preparing ${formatDescription(format)}…`}
                                </Typography>
                            </Box>
                        )}
                    </Box>

                    <Box sx={{ borderTop: 1, borderColor: 'divider', display: 'flex', flexShrink: 0, gap: 1, pb: 'calc(12px + env(safe-area-inset-bottom))', px: 2, pt: 1.25 }}>
                        <Button disabled={exporting} onClick={handleClose}>Cancel</Button>
                        <Button disabled={exporting || !validation.ok} onClick={handleExport} sx={{ flex: 1 }} variant="contained">
                            {exporting ? 'Exporting…' : `Export ${formatDescription(format)}`}
                        </Button>
                    </Box>
                </Box>
            </Dialog>
        );
    }

    return (
        <Dialog fullWidth maxWidth="md" onClose={handleClose} open={open} aria-labelledby="export-dialog-title">
            <DialogTitle id="export-dialog-title">Export card</DialogTitle>
            <DialogContent dividers>
                <Typography color="text.secondary" sx={{ mb: 2 }} variant="body2">
                    CHARX is the primary format and keeps all media. JSON and PNG exist for tools that cannot read
                    archives.
                </Typography>

                <Box role="radiogroup" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)' } }}>
                    {FORMATS.map((item) => {
                        const Icon = item.icon;
                        const selected = format === item.value;
                        return (
                            <ButtonBase
                                aria-checked={selected}
                                key={item.value}
                                onClick={() => setFormat(item.value)}
                                role="radio"
                                sx={{
                                    alignItems: 'flex-start',
                                    bgcolor: selected ? 'rgba(20, 167, 108, 0.12)' : 'background.default',
                                    border: 2,
                                    borderColor: selected ? 'secondary.main' : 'divider',
                                    borderRadius: 2,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 0.75,
                                    p: 1.5,
                                    textAlign: 'left',
                                    transition: 'border-color 120ms ease, background-color 120ms ease',
                                    '&:hover': { borderColor: selected ? 'secondary.main' : 'text.disabled' },
                                    '&:focus-visible': { outline: '2px solid #FFE400', outlineOffset: 2 },
                                }}
                            >
                                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
                                    <Icon sx={{ color: selected ? 'secondary.main' : 'text.secondary', fontSize: 20 }} />
                                    <Typography sx={{ fontWeight: 700 }}>{item.title}</Typography>
                                    {selected && <CheckCircleOutlineOutlined sx={{ color: 'secondary.main', fontSize: 17, ml: 'auto' }} />}
                                </Stack>
                                {item.badge && (
                                    <Typography sx={{ color: 'primary.main', fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                                        {item.badge}
                                    </Typography>
                                )}
                                <Typography color="text.secondary" variant="caption">{item.description}</Typography>
                            </ButtonBase>
                        );
                    })}
                </Box>

                <Box sx={{ mt: 2 }}>
                    {format === 'charx' && (
                        <>
                            <FormControlLabel
                                control={<Checkbox checked={embedRemote} onChange={(event) => setEmbedRemote(event.target.checked)} />}
                                label="Download HTTPS assets and include them in the archive"
                            />
                            <FormControlLabel
                                control={<Checkbox checked={risuCompat} onChange={(event) => enableRisuCompat(event.target.checked)} />}
                                label="Add RisuAI compatibility (media macros and asset aliases)"
                                sx={{ display: 'flex', mt: 0.5 }}
                            />
                            <Typography color="text.secondary" sx={{ display: 'block', ml: 4, mt: 0.25, maxWidth: 620 }} variant="caption">
                                Changes only this download: inline <code>embeded://</code> media becomes
                                RisuAI <code>{'{{image::name}}'}</code> macros and the referenced assets gain
                                <code> x-risu-asset</code> aliases. The editor card and the standard export stay
                                untouched; other apps will show those macros literally.
                            </Typography>
                            <FormControlLabel
                                control={<Checkbox checked={sillyTavernCompat} onChange={(event) => enableSillyTavernCompat(event.target.checked)} />}
                                label="Add SillyTavern compatibility (character asset paths)"
                                sx={{ display: 'flex', mt: 0.5 }}
                            />
                            <Typography color="text.secondary" sx={{ display: 'block', ml: 4, mt: 0.25, maxWidth: 620 }} variant="caption">
                                Changes only this download: inline <code>embeded://</code> images point at the
                                files SillyTavern extracts on import (<code>/characters/&lt;name&gt;/…</code> and
                                <code> /user/images/&lt;name&gt;/…</code>). Import the CHARX into SillyTavern before
                                opening a chat. Audio and video stay embedded because SillyTavern ignores them.
                            </Typography>
                        </>
                    )}
                    {format === 'json' && (
                        <FormControlLabel
                            control={<Checkbox checked={inlineAssets} onChange={(event) => setInlineAssets(event.target.checked)} />}
                            label="Inline embeded:// media as data URLs (larger, but self-contained)"
                        />
                    )}
                    {format === 'png' && (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                            PNG keeps only the portrait and ccv3 data. To preserve audio, video or extra images, export CHARX instead.
                        </Alert>
                    )}
                </Box>

                <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, mt: 2, p: 2 }}>
                    {validation.errors.length === 0 && validation.warnings.length === 0 ? (
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'success.light' }}>
                            <CheckCircleOutlineOutlined sx={{ fontSize: 18 }} />
                            <Typography sx={{ fontWeight: 600 }} variant="body2">Card is ready to export.</Typography>
                        </Stack>
                    ) : (
                        <ValidationPanel
                            errors={validation.errors}
                            maxVisible={6}
                            title="Pre-export check"
                            warnings={validation.warnings}
                        />
                    )}
                </Box>

                {exporting && (
                    <Box sx={{ mt: 2 }}>
                        <LinearProgress
                            aria-label="Export progress"
                            value={determinate ? Math.round((progress.current / progress.total) * 100) : undefined}
                            variant={determinate ? 'determinate' : 'indeterminate'}
                        />
                        <Typography color="text.secondary" sx={{ mt: 0.75 }} variant="caption">
                            {progress?.message ?? `Preparing ${formatDescription(format)}…`}
                        </Typography>
                    </Box>
                )}
            </DialogContent>
            <DialogActions>
                <Button disabled={exporting} onClick={handleClose}>Cancel</Button>
                <Button disabled={exporting || !validation.ok} onClick={handleExport} variant="contained">
                    {exporting ? 'Exporting…' : `Export ${formatDescription(format)}`}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
