import { useEffect, useRef, useState } from 'react';
import {
    Box,
    Button,
    Chip,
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
    extensionsForAssetType,
    mediaKindForAsset,
    MEDIA_LABELS,
    typeOptionsForMedia,
} from '../../assets/media';
import { assetMarkdownLink } from '../../assets/markdownLink';
import { createAssetUri, safeSlug } from '../../assets/paths';
import useAssetRecord from '../../hooks/useAssetRecord';
import useIsMobile from '../../hooks/useIsMobile';
import { formatByteSizeShort } from '../../utils/blob';
import AppDialog from '../dialogs/AppDialog';
import DownloadOriginalButton from './DownloadOriginalButton';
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
    onRename,
    onSetMain,
    onReplace,
}) {
    const replaceRef = useRef(null);
    const cancelRenameRef = useRef(false);
    const isMobile = useIsMobile();
    const [nameDraft, setNameDraft] = useState(asset?.name ?? '');
    const [nameError, setNameError] = useState('');
    const [savingName, setSavingName] = useState(false);
    const {loading, record} = useAssetRecord(asset?.uri);
    const kind = mediaKindForAsset(asset);
    const canBeMain = asset?.type === 'icon' || asset?.type === 'background';
    const isMain = canBeMain && asset?.name === 'main';
    const isLocalAsset = Boolean(asset?.uri?.startsWith('embeded://'));
    const isRecordMissing = isLocalAsset && !loading && !record;
    const canCopyLink = assetMarkdownLink(asset) !== null;
    const availableTypes = asset
        ? [...new Set([asset.type, ...typeOptionsForMedia(kind)])]
        : [];
    const isOnlyMainIcon = Boolean(
        asset?.type === 'icon'
        && isMain
        && !assets.some((item) => item.uri !== asset.uri && item.type === 'icon'),
    );
    const isOnlyMainAsset = Boolean(
        canBeMain
        && isMain
        && !assets.some((item) => item.uri !== asset.uri && item.type === asset.type),
    );
    const trimmedName = nameDraft.trim();
    const fileName = `${safeSlug(trimmedName || asset?.name || 'asset')}.${asset?.ext || 'bin'}`;
    const otherAssets = asset ? assets.filter((item) => item.uri !== asset.uri) : [];
    let validationError = '';
    if (isLocalAsset && !isOnlyMainAsset && !isRecordMissing && !trimmedName) {
        validationError = 'Enter a name.';
    } else if (isLocalAsset && !isOnlyMainAsset && !isRecordMissing && trimmedName) {
        if (otherAssets.some((item) => (
            item.type === asset.type
            && String(item.name ?? '').toLowerCase() === trimmedName.toLowerCase()
        ))) {
            validationError = `Another ${asset.type} asset is already named "${trimmedName}".`;
        } else if (otherAssets.some((item) => (
            item.uri === createAssetUri({type: asset.type, name: trimmedName, ext: asset.ext || 'bin'})
        ))) {
            validationError = 'Another asset already uses that file name.';
        }
    }
    const nameHelper = validationError
        || nameError
        || (isOnlyMainAsset
            ? `Add another ${asset?.type} before renaming the main ${asset?.type}.`
            : isRecordMissing
                ? 'The stored file is missing. Replace it before renaming.'
                : `File: ${fileName}`);
    const accept = extensionsForAssetType(asset?.type).map((ext) => `.${ext}`).join(',');

    useEffect(() => {
        setNameDraft(asset?.name ?? '');
        setNameError('');
        setSavingName(false);
    }, [asset?.uri, asset?.name]);

    if (!asset) return null;

    const commitName = async () => {
        if (!isLocalAsset || isOnlyMainAsset || isRecordMissing || savingName) return;
        const nextName = nameDraft.trim();
        if (!nextName || nextName === asset.name || validationError) return;
        setSavingName(true);
        setNameError('');
        try {
            await onRename?.(asset.uri, nextName);
        } catch (error) {
            setNameError(error?.message || 'Could not rename the asset.');
        } finally {
            setSavingName(false);
        }
    };

    const handleNameBlur = () => {
        if (cancelRenameRef.current) {
            cancelRenameRef.current = false;
            setNameDraft(asset.name ?? '');
            return;
        }
        commitName();
    };

    return (
        <AppDialog fullScreen={isMobile} fullWidth maxWidth="md" onClose={onClose} open={open}>
            <DialogTitle aria-label="Asset details" sx={{alignItems: 'flex-start', display: 'flex', gap: 1, justifyContent: 'space-between'}}>
                <Box sx={{flex: 1, minWidth: 0}}>
                    {isLocalAsset ? (
                        <TextField
                            autoComplete="off"
                            disabled={savingName || isOnlyMainAsset || isRecordMissing}
                            error={Boolean(validationError || nameError)}
                            fullWidth
                            helperText={nameHelper}
                            id="asset-name"
                            label="Name"
                            onBlur={handleNameBlur}
                            onChange={(event) => {
                                setNameDraft(event.target.value);
                                setNameError('');
                            }}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                } else if (event.key === 'Escape') {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    cancelRenameRef.current = true;
                                    event.currentTarget.blur();
                                }
                            }}
                            size="small"
                            slotProps={{ htmlInput: { maxLength: 120, spellCheck: false } }}
                            sx={{'& .MuiInputBase-input': {
                                fontFamily: '"Space Grotesk Variable", sans-serif',
                                fontSize: '1.05rem',
                                fontWeight: 500,
                            }}}
                            value={nameDraft}
                        />
                    ) : (
                        <Typography noWrap sx={{fontFamily: '"Space Grotesk Variable", sans-serif', fontSize: '1.15rem'}}>
                            {asset.name || 'Unnamed asset'}
                        </Typography>
                    )}
                    <Typography color="text.secondary" sx={{fontSize: '0.7rem', mt: isLocalAsset ? 0.5 : 0}}>
                        {MEDIA_LABELS[kind]} · {isLocalAsset ? '' : `${asset.type} · `}.{asset.ext || '?'}
                    </Typography>
                </Box>
                <Chip label={isMain ? 'main' : asset.type} size="small" variant="outlined" sx={{flexShrink: 0}} />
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
                            disabled={isOnlyMainIcon || savingName}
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
            <DialogActions
                sx={isMobile
                    ? { p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))' }
                    : { flexWrap: 'wrap' }}
            >
                <Stack
                    direction={isMobile ? 'column' : 'row'}
                    spacing={1}
                    sx={{
                        alignItems: isMobile ? 'stretch' : 'center',
                        flexWrap: 'wrap',
                        width: '100%',
                        ...(isMobile
                            ? {
                                '& > span': { display: 'flex' },
                                '& .MuiButton-root': { width: '100%' },
                            }
                            : {}),
                    }}
                >
                    {canBeMain && (
                        <Tooltip title={isMain ? 'Already the main asset' : 'Use as the main icon/background'}>
                            <span>
                                <Button
                                    disabled={isMain || savingName}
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
                    <Button disabled={savingName} onClick={() => replaceRef.current?.click()} startIcon={<UploadFileOutlined />} variant="outlined">
                        Replace file
                    </Button>
                    <DownloadOriginalButton
                        asset={asset}
                        disabled={isRecordMissing || savingName}
                    />
                    <Tooltip title={copied
                        ? 'Copied to the clipboard'
                        : canCopyLink ? 'Copy a markdown image link' : 'Data URLs cannot be copied as a short link'}>
                        <span>
                            <Button
                                color={copied ? 'success' : undefined}
                                disabled={!canCopyLink || savingName}
                                onClick={() => onCopyLink?.(asset)}
                                startIcon={copied ? <Check /> : <LinkOutlined />}
                                variant="outlined"
                            >
                                {copied ? 'Copied' : 'Copy Link'}
                            </Button>
                        </span>
                    </Tooltip>
                    <Button color="error" disabled={savingName} onClick={() => onDelete(asset)} startIcon={<DeleteOutlineOutlined />} variant="outlined">
                        Delete
                    </Button>
                    <Button disabled={savingName} onClick={onClose} sx={{ ml: isMobile ? 0 : 'auto' }} variant="contained">Close</Button>
                </Stack>
            </DialogActions>
        </AppDialog>
    );
}
