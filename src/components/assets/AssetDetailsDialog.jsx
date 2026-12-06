import { useRef } from 'react';
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    MenuItem,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import Check from '@mui/icons-material/Check';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import Star from '@mui/icons-material/Star';
import StarBorder from '@mui/icons-material/StarBorder';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';

import {
    ACCEPTED_FILE_EXTENSIONS,
    mediaKindForAsset,
    MEDIA_LABELS,
    typeOptionsForMedia,
} from '../../assets/media';
import { assetMarkdownLink } from '../../assets/markdownLink';
import useAssetRecord from '../../hooks/useAssetRecord';
import useIsMobile from '../../hooks/useIsMobile';
import useBackClose from '../../mobile/useBackClose';
import { formatByteSizeShort } from '../../utils/blob';
import MediaPreview from './MediaPreview';

export default function AssetDetailsDialog({
    asset,
    assets = [],
    copied = false,
    open,
    onClose,
    onCopyLink,
    onDelete,
    onChangeType,
    onSetMain,
    onReplace,
}) {
    const replaceRef = useRef(null);
    const isMobile = useIsMobile();
    useBackClose(isMobile && open, onClose);
    const {record} = useAssetRecord(asset?.uri);
    const kind = mediaKindForAsset(asset);
    const canBeMain = asset?.type === 'icon' || asset?.type === 'background';
    const isMain = canBeMain && asset?.name === 'main';
    const isLocalAsset = Boolean(asset?.uri?.startsWith('embeded://'));
    const canCopyLink = assetMarkdownLink(asset) !== null;
    const availableTypes = asset
        ? [...new Set([asset.type, ...typeOptionsForMedia(kind)])]
        : [];
    const isOnlyMainIcon = Boolean(
        asset?.type === 'icon'
        && isMain
        && !assets.some((item) => item.uri !== asset.uri && item.type === 'icon'),
    );
    const accept = ACCEPTED_FILE_EXTENSIONS.map((ext) => `.${ext}`).join(',');

    if (!asset) return null;

    return (
        <Dialog fullScreen={isMobile} fullWidth maxWidth="md" onClose={onClose} open={open} aria-labelledby="asset-details-title">
            <DialogTitle id="asset-details-title" sx={{alignItems: 'center', display: 'flex', gap: 1, justifyContent: 'space-between'}}>
                <Box sx={{minWidth: 0}}>
                    <Typography noWrap sx={{fontFamily: '"Space Grotesk Variable", sans-serif', fontSize: '1.15rem'}}>
                        {asset.name || 'Unnamed asset'}
                    </Typography>
                    <Typography color="text.secondary" sx={{fontSize: '0.7rem'}}>
                        {MEDIA_LABELS[kind]} · {isLocalAsset ? '' : `${asset.type} · `}.{asset.ext || '?'}
                    </Typography>
                </Box>
                <Chip label={isMain ? 'main' : asset.type} size="small" variant="outlined" />
            </DialogTitle>
            <DialogContent dividers>
                <Box sx={{bgcolor: 'background.default', borderRadius: 2, overflow: 'hidden'}}>
                    <MediaPreview asset={asset} maxHeight={isMobile ? '34vh' : undefined} variant="detail" />
                </Box>

                <Stack direction="row" spacing={1} sx={{alignItems: 'flex-start', flexWrap: 'wrap', gap: 1, mt: 2}}>
                    <Typography color="text.secondary" variant="body2">
                        {record ? `${record.mime} · ${formatByteSizeShort(record.size)}`
                            : isLocalAsset ? 'Local file not found' : 'Remote or data asset'}
                    </Typography>
                    {record?.origin?.route && (
                        <Typography color="text.secondary" sx={{ flexBasis: '100%', fontSize: '0.72rem', overflowWrap: 'anywhere' }}>
                            {record.origin.route === 'Direct'
                                ? `Downloaded from ${record.origin.sourceUrl ?? 'the original host'}`
                                : `Downloaded via ${record.origin.route} (third-party proxy, content not verified)`}
                        </Typography>
                    )}
                    {isLocalAsset ? (
                        <TextField
                            disabled={isOnlyMainIcon}
                            helperText={isOnlyMainIcon
                                ? 'Add another icon before changing the main icon.'
                                : undefined}
                            label="Type"
                            onChange={(event) => onChangeType?.(asset.uri, event.target.value)}
                            select
                            size="small"
                            sx={{minWidth: isMobile ? '100%' : 180}}
                            value={asset.type}
                        >
                            {availableTypes.map((type) => (
                                <MenuItem key={type} value={type}>{type}</MenuItem>
                            ))}
                        </TextField>
                    ) : (
                        <Typography color="text.secondary" sx={{fontFamily: 'monospace', fontSize: '0.72rem', overflowWrap: 'anywhere'}}>
                            {asset.uri}
                        </Typography>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions sx={isMobile ? { alignItems: 'stretch', flexDirection: 'column', gap: 1, p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', '& > span': { display: 'flex' }, '& .MuiButton-root': { width: '100%' } } : {flexWrap: 'wrap', gap: 1}}>
                {canBeMain && (
                    <Tooltip title={isMain ? 'Already the main asset' : 'Use as the main icon/background'}>
                        <span>
                            <Button
                                disabled={isMain}
                                onClick={() => onSetMain(asset.uri)}
                                startIcon={isMain ? <Star /> : <StarBorder />}
                                variant="outlined"
                            >
                                {isMain ? 'Main asset' : 'Set as main'}
                            </Button>
                        </span>
                    </Tooltip>
                )}
                <input
                    ref={replaceRef}
                    accept={accept}
                    hidden
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = null;
                        if (file) onReplace(asset.uri, file);
                    }}
                    type="file"
                />
                <Button onClick={() => replaceRef.current?.click()} startIcon={<UploadFileOutlined />} variant="outlined">
                    Replace file
                </Button>
                <Tooltip title={copied
                    ? 'Copied to the clipboard'
                    : canCopyLink ? 'Copy a markdown image link' : 'Data URLs cannot be copied as a short link'}>
                    <span>
                        <Button
                            color={copied ? 'success' : undefined}
                            disabled={!canCopyLink}
                            onClick={() => onCopyLink?.(asset)}
                            startIcon={copied ? <Check /> : <LinkOutlined />}
                            variant="outlined"
                        >
                            {copied ? 'Copied' : 'Copy Link'}
                        </Button>
                    </span>
                </Tooltip>
                <Button color="error" onClick={() => onDelete(asset)} startIcon={<DeleteOutlineOutlined />} variant="outlined">
                    Delete
                </Button>
                <Button onClick={onClose} sx={{ ml: isMobile ? 0 : 'auto' }} variant="contained">Close</Button>
            </DialogActions>
        </Dialog>
    );
}
