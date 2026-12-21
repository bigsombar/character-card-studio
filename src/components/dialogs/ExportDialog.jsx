import { useEffect, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    ButtonBase,
    Checkbox,
    Chip,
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

import useCookiePreference from '../../hooks/useCookiePreference';
import useIsMobile from '../../hooks/useIsMobile';
import { createExportSnapshot } from '../../png/cardPng';
import validateCardV3 from '../../spec/validateCardV3';
import AppDialog from './AppDialog';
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

const STRIP_METADATA_COOKIE = 'ccs_export_strip_metadata';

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
    const [embedRemote, setEmbedRemote] = useState(false);
    const [inlineAssets, setInlineAssets] = useState(true);
    const [risuCompat, setRisuCompat] = useState(false);
    const [sillyTavernCompat, setSillyTavernCompat] = useState(false);
    const [stripMetadata, setStripMetadata] = useCookiePreference(STRIP_METADATA_COOKIE, true);

    // Validate on demand instead of on every keystroke: the dialog can stay closed for the
    // whole session, and validating a large card recompiles every lorebook regex.
    const [validation, setValidation] = useState(() => validateCardV3(createExportSnapshot(cardData)));

    useEffect(() => {
        if (open) setValidation(validateCardV3(createExportSnapshot(cardData)));
    }, [cardData, open]);

    const handleClose = () => {
        if (exporting) return false;
        onClose();
        return undefined;
    };

    const handleExport = async () => {
        const result = await onExport(format, { embedRemote, inlineAssets, risuCompat, sillyTavernCompat, stripMetadata });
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
            <AppDialog canClose={!exporting} fullScreen onClose={handleClose} open={open} aria-labelledby="export-dialog-title">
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
                        <Stack aria-label="Export format" role="radiogroup" spacing={1}>
                            {FORMATS.map((item) => {
                                const Icon = item.icon;
                                const selected = format === item.value;
                                const hero = item.value === 'charx';
                                return (
                                    <ButtonBase
                                        aria-checked={selected}
                                        key={item.value}
                                        onClick={() => setFormat(item.value)}
                                        role="radio"
                                        sx={{
                                            alignItems: 'center',
                                            background: hero
                                                ? (selected
                                                    ? 'linear-gradient(135deg, rgba(20, 167, 108, 0.24), rgba(20, 167, 108, 0.05))'
                                                    : 'linear-gradient(135deg, rgba(20, 167, 108, 0.07), rgba(20, 167, 108, 0.02))')
                                                : (selected ? 'rgba(20, 167, 108, 0.08)' : 'background.paper'),
                                            border: hero ? 2 : 1,
                                            borderColor: selected
                                                ? 'secondary.main'
                                                : (hero ? 'rgba(20, 167, 108, 0.35)' : 'divider'),
                                            borderRadius: 2,
                                            display: 'flex',
                                            gap: 1.5,
                                            minHeight: hero ? 86 : 62,
                                            p: hero ? 2 : 1.5,
                                            textAlign: 'left',
                                            width: '100%',
                                            '&:focus-visible': { outline: '2px solid #FFE400', outlineOffset: 2 },
                                        }}
                                    >
                                        <Box sx={{ alignItems: 'center', border: '1.5px solid', borderColor: selected ? 'secondary.main' : 'borderStrong', borderRadius: '50%', display: 'grid', flexShrink: 0, height: hero ? 24 : 22, justifyContent: 'center', width: hero ? 24 : 22 }}>
                                            {selected && <Box sx={{ bgcolor: 'secondary.main', borderRadius: '50%', height: hero ? 14 : 12, width: hero ? 14 : 12 }} />}
                                        </Box>
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Box sx={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                                                <Typography sx={{ fontSize: hero ? '1.02rem' : '0.88rem', fontWeight: hero ? 750 : 650 }}>
                                                    {item.title}
                                                </Typography>
                                                {item.badge && (
                                                    <Chip
                                                        color="secondary"
                                                        label={item.badge}
                                                        size="small"
                                                        sx={{ fontSize: '0.6rem', fontWeight: 750, height: 20, letterSpacing: '0.04em', textTransform: 'uppercase' }}
                                                    />
                                                )}
                                            </Box>
                                            <Typography color="text.secondary" sx={{ fontSize: hero ? '0.74rem' : '0.7rem', lineHeight: 1.35, mt: 0.35 }}>
                                                {short[item.value]}
                                            </Typography>
                                        </Box>
                                        <Icon sx={{ color: selected ? 'secondary.main' : 'text.secondary', fontSize: hero ? 24 : 20 }} />
                                    </ButtonBase>
                                );
                            })}
                        </Stack>

                        <Typography color="text.secondary" sx={{ fontSize: '0.72rem', fontWeight: 650, letterSpacing: '0.06em', mt: 2.25, mb: 1, textTransform: 'uppercase' }}>
                            Options
                        </Typography>
                        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
                            {format === 'charx' && (
                                <Box sx={{ alignItems: 'center', display: 'flex', gap: 1, minHeight: 62, px: 2 }}>
                                    <Box sx={{ flex: 1 }}>
                                        <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Download HTTPS assets</Typography>
                                        <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.25 }}>Embed remote images when allowed</Typography>
                                    </Box>
                                    <Switch checked={embedRemote} onChange={(event) => setEmbedRemote(event.target.checked)} slotProps={{ input: { 'aria-label': 'Download HTTPS assets' } }} />
                                </Box>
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
                            <Box sx={{ alignItems: 'center', borderTop: 1, borderColor: 'divider', display: 'flex', gap: 1, minHeight: 62, px: 2 }}>
                                <Box sx={{ flex: 1 }}>
                                    <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>Remove private metadata</Typography>
                                    <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.25 }}>EXIF, GPS, AI prompts, trailing data</Typography>
                                </Box>
                                <Switch
                                    checked={stripMetadata}
                                    onChange={(event) => setStripMetadata(event.target.checked)}
                                    slotProps={{ input: { 'aria-label': 'Remove private metadata' } }}
                                />
                            </Box>
                        </Box>

                        {format === 'charx' && (
                            <>
                                <Typography color="text.secondary" sx={{ fontSize: '0.72rem', fontWeight: 650, letterSpacing: '0.06em', mt: 2.25, mb: 1, textTransform: 'uppercase' }}>
                                    Compatibility
                                </Typography>
                                <Box sx={{ bgcolor: 'rgba(20, 167, 108, 0.07)', border: 1, borderColor: 'rgba(20, 167, 108, 0.5)', borderRadius: 2, overflow: 'hidden' }}>
                                    <Box sx={{ px: 2, pb: 1, pt: 1.5 }}>
                                        <Typography sx={{ fontSize: '0.8rem', fontWeight: 650 }}>Exporting for another app?</Typography>
                                        <Typography color="text.secondary" sx={{ fontSize: '0.68rem', lineHeight: 1.4, mt: 0.25 }}>
                                            Turn on your app so images open right after import.
                                        </Typography>
                                    </Box>
                                    <Box sx={{ alignItems: 'center', borderTop: 1, borderColor: 'divider', display: 'flex', gap: 1, py: 1, px: 2 }}>
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography sx={{ fontSize: '0.88rem', fontWeight: 650 }}>RisuAI</Typography>
                                            <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.2 }}>Images use RisuAI media macros</Typography>
                                        </Box>
                                        <Switch checked={risuCompat} onChange={(event) => enableRisuCompat(event.target.checked)} slotProps={{ input: { 'aria-label': 'RisuAI compatibility' } }} />
                                    </Box>
                                    <Box sx={{ alignItems: 'center', borderTop: 1, borderColor: 'divider', display: 'flex', gap: 1, py: 1, px: 2 }}>
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography sx={{ fontSize: '0.88rem', fontWeight: 650 }}>SillyTavern</Typography>
                                            <Typography color="text.secondary" sx={{ fontSize: '0.68rem', mt: 0.2 }}>Images point to SillyTavern asset paths</Typography>
                                        </Box>
                                        <Switch checked={sillyTavernCompat} onChange={(event) => enableSillyTavernCompat(event.target.checked)} slotProps={{ input: { 'aria-label': 'SillyTavern compatibility' } }} />
                                    </Box>
                                    <Typography color="text.secondary" sx={{ borderTop: 1, borderColor: 'divider', fontSize: '0.66rem', lineHeight: 1.4, px: 2, py: 1 }}>
                                        Only this download changes. Your card and the standard export stay untouched.
                                    </Typography>
                                </Box>
                            </>
                        )}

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
            </AppDialog>
        );
    }

    return (
        <AppDialog canClose={!exporting} fullWidth maxWidth="md" onClose={handleClose} open={open} aria-labelledby="export-dialog-title">
            <DialogTitle id="export-dialog-title">Export card</DialogTitle>
            <DialogContent dividers>
                <Typography color="text.secondary" sx={{ mb: 2 }} variant="body2">
                    CHARX is the primary format and keeps all media. JSON and PNG exist for tools that cannot read
                    archives.
                </Typography>

                <Box aria-label="Export format" role="radiogroup" sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)' } }}>
                    {FORMATS.map((item) => {
                        const Icon = item.icon;
                        const selected = format === item.value;
                        const hero = item.value === 'charx';
                        return (
                            <ButtonBase
                                aria-checked={selected}
                                key={item.value}
                                onClick={() => setFormat(item.value)}
                                role="radio"
                                sx={{
                                    alignItems: 'flex-start',
                                    background: hero
                                        ? (selected
                                            ? 'linear-gradient(135deg, rgba(20, 167, 108, 0.24), rgba(20, 167, 108, 0.05))'
                                            : 'linear-gradient(135deg, rgba(20, 167, 108, 0.07), rgba(20, 167, 108, 0.02))')
                                        : (selected ? 'rgba(20, 167, 108, 0.12)' : 'background.default'),
                                    border: 2,
                                    borderColor: selected
                                        ? 'secondary.main'
                                        : (hero ? 'rgba(20, 167, 108, 0.35)' : 'divider'),
                                    borderRadius: 2,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 0.75,
                                    p: hero ? 2 : 1.5,
                                    textAlign: 'left',
                                    transition: 'border-color 120ms ease, background-color 120ms ease',
                                    '&:hover': { borderColor: selected || hero ? 'secondary.main' : 'borderStrong' },
                                    '&:focus-visible': { outline: '2px solid #FFE400', outlineOffset: 2 },
                                }}
                            >
                                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }}>
                                    <Icon sx={{ color: selected ? 'secondary.main' : 'text.secondary', fontSize: 20 }} />
                                    <Typography sx={{ fontWeight: 700, fontSize: hero ? '1.08rem' : undefined }}>{item.title}</Typography>
                                    {item.badge && (
                                        <Chip
                                            color="secondary"
                                            label={item.badge}
                                            size="small"
                                            sx={{ fontSize: '0.6rem', fontWeight: 750, height: 20, letterSpacing: '0.04em', textTransform: 'uppercase' }}
                                        />
                                    )}
                                    {selected && <CheckCircleOutlineOutlined sx={{ color: 'secondary.main', fontSize: 17, ml: 'auto' }} />}
                                </Stack>
                                <Typography color="text.secondary" sx={{ fontSize: hero ? '0.82rem' : undefined }} variant="caption">{item.description}</Typography>
                            </ButtonBase>
                        );
                    })}
                </Box>

                <Box sx={{ mt: 2 }}>
                    <Box sx={{ alignItems: 'flex-start', display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                        {format === 'charx' && (
                            <FormControlLabel
                                control={<Checkbox checked={embedRemote} onChange={(event) => setEmbedRemote(event.target.checked)} />}
                                label="Download HTTPS assets and include them in the archive"
                                sx={{ mr: 1 }}
                            />
                        )}
                        <FormControlLabel
                            control={<Checkbox checked={stripMetadata} onChange={(event) => setStripMetadata(event.target.checked)} />}
                            label="Remove private metadata"
                            sx={{ mr: 1 }}
                        />
                    </Box>
                    <Typography color="text.secondary" sx={{ display: 'block', fontSize: '0.72rem', lineHeight: 1.45, mt: 0.5 }}>
                        Strips EXIF/GPS, AI prompt data and trailing bytes from the exported copy. Pixels,
                        colour profiles and animation are kept.
                    </Typography>
                    {format === 'charx' && (
                        <Box sx={{ bgcolor: 'rgba(20, 167, 108, 0.07)', border: 1, borderColor: 'rgba(20, 167, 108, 0.5)', borderRadius: 2, mt: 1.5, p: 1.5 }}>
                            <Typography sx={{ color: 'secondary.light', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                                Compatibility
                            </Typography>
                            <Typography color="text.secondary" sx={{ fontSize: '0.78rem', lineHeight: 1.45, mb: 1, mt: 0.25 }}>
                                Exporting for another app? Turn on its option so images open right after import.
                            </Typography>
                            <FormControlLabel
                                control={<Checkbox checked={risuCompat} onChange={(event) => enableRisuCompat(event.target.checked)} />}
                                label={<Typography sx={{ fontSize: '0.88rem', fontWeight: 600 }}>RisuAI compatibility</Typography>}
                                sx={{ display: 'flex' }}
                            />
                            <Typography color="text.secondary" sx={{ display: 'block', fontSize: '0.74rem', lineHeight: 1.45, ml: 4, maxWidth: 640, mt: -0.25 }}>
                                Inline <code>embeded://</code> media becomes RisuAI <code>{'{{image::name}}'}</code> macros and the
                                referenced assets gain <code>x-risu-asset</code> aliases. Apps without RisuAI macros show them
                                literally.
                            </Typography>
                            <FormControlLabel
                                control={<Checkbox checked={sillyTavernCompat} onChange={(event) => enableSillyTavernCompat(event.target.checked)} />}
                                label={<Typography sx={{ fontSize: '0.88rem', fontWeight: 600 }}>SillyTavern compatibility</Typography>}
                                sx={{ display: 'flex', mt: 1 }}
                            />
                            <Typography color="text.secondary" sx={{ display: 'block', fontSize: '0.74rem', lineHeight: 1.45, ml: 4, maxWidth: 640, mt: -0.25 }}>
                                Inline <code>embeded://</code> images point at the files SillyTavern extracts on import
                                (<code>/characters/&lt;name&gt;/…</code> and <code>/user/images/&lt;name&gt;/…</code>). Import the
                                CHARX into SillyTavern before opening a chat; audio and video stay embedded.
                            </Typography>
                            <Typography color="text.secondary" sx={{ borderTop: 1, borderColor: 'divider', fontSize: '0.7rem', lineHeight: 1.45, mt: 1, pt: 1 }}>
                                Only this download changes. The editor card and the standard export stay untouched.
                            </Typography>
                        </Box>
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
        </AppDialog>
    );
}
