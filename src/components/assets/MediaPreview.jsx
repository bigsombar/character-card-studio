import { useEffect, useState } from 'react';

import { Box, Button, Skeleton, Typography } from '@mui/material';
import AudiotrackOutlined from '@mui/icons-material/AudiotrackOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import PlayArrow from '@mui/icons-material/PlayArrow';
import VideocamOutlined from '@mui/icons-material/VideocamOutlined';

import useAssetUrl from '../../hooks/useAssetUrl';
import { mediaKindForAsset, MEDIA_KIND } from '../../assets/media';
import AudioPlayer from './AudioPlayer';

function Placeholder({kind, message, action}) {
    const Icon = kind === MEDIA_KIND.audio ? AudiotrackOutlined
        : kind === MEDIA_KIND.video ? VideocamOutlined
            : kind === MEDIA_KIND.other ? InsertDriveFileOutlined
                : ImageOutlined;

    return (
        <Box sx={{
            alignItems: 'center',
            bgcolor: 'background.default',
            color: 'text.secondary',
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5,
            height: '100%',
            justifyContent: 'center',
            minHeight: 80,
            p: 1,
            textAlign: 'center',
        }}>
            <Icon sx={{fontSize: 30}} />
            {message && <Typography sx={{fontSize: '0.65rem'}}>{message}</Typography>}
            {action}
        </Box>
    );
}

function remoteHost(uri) {
    try {
        return new URL(uri).host;
    } catch {
        return 'a remote host';
    }
}

/**
 * Renders an asset in the grid (variant="card") or in the details dialog (variant="detail").
 * Remote/data/embedded URIs all go through useAssetUrl, which shares one object URL per asset
 * across remounts through the session cache.
 */
export default function MediaPreview({asset, variant = 'card', onOpen, maxHeight}) {
    const kind = mediaKindForAsset(asset);
    const isCard = variant === 'card';
    const [remoteAllowed, setRemoteAllowed] = useState(false);
    const [previewFailed, setPreviewFailed] = useState(false);
    const {url, loading, error, remote} = useAssetUrl(asset?.uri, {
        thumb: isCard && kind !== MEDIA_KIND.audio,
        fallbackToFull: isCard && kind === MEDIA_KIND.image,
        allowRemote: remoteAllowed,
    });

    useEffect(() => {
        setPreviewFailed(false);
    }, [asset?.uri, url, variant]);

    if (!asset) return <Placeholder kind={MEDIA_KIND.other} message="No asset" />;
    if (kind === MEDIA_KIND.other) {
        const message = isCard
            ? `No preview for .${asset.ext || 'file'}`
            : 'Preview is not available for this file type.';
        return <Placeholder kind={kind} message={message} />;
    }
    if (remote && !remoteAllowed) {
        return (
            <Placeholder
                action={(
                    <Button
                        onClick={(event) => {
                            event.stopPropagation();
                            setRemoteAllowed(true);
                        }}
                        size="small"
                        sx={{mt: 0.5, textTransform: 'none'}}
                        variant="outlined"
                    >
                        Load
                    </Button>
                )}
                kind={kind}
                message={`Remote media on ${remoteHost(asset.uri)} — not loaded.`}
            />
        );
    }
    if (loading) return <Skeleton height={isCard ? 160 : 260} variant="rectangular" />;
    if (error || !url) {
        if (kind === MEDIA_KIND.video && isCard) {
            return <Placeholder kind={kind} message="Open to play video." />;
        }
        return <Placeholder kind={kind} message={isCard ? 'Preview unavailable' : (error || 'Preview unavailable')} />;
    }
    if (previewFailed) {
        const message = kind === MEDIA_KIND.video
            ? (isCard
                ? 'Open to play video.'
                : 'This video cannot be played in this browser.')
            : (isCard
                ? 'Image could not be loaded.'
                : 'This image cannot be displayed. It may be damaged or in an unsupported format.');
        return <Placeholder kind={kind} message={message} />;
    }

    if (kind === MEDIA_KIND.audio) {
        return (
            <Box
                onClick={(event) => event.stopPropagation()}
                sx={{bgcolor: 'background.default', borderRadius: 1, minHeight: 80, p: 1}}
            >
                <AudioPlayer compact={isCard} src={url} title={asset.name} />
            </Box>
        );
    }

    if (kind === MEDIA_KIND.video) {
        if (isCard) {
            return (
                <Box
                    onClick={onOpen}
                    sx={{cursor: onOpen ? 'pointer' : 'default', height: '100%', minHeight: 120, position: 'relative'}}
                >
                    <Box
                        alt={asset.name}
                        component="img"
                        onError={() => setPreviewFailed(true)}
                        referrerPolicy="no-referrer"
                        src={url}
                        sx={{display: 'block', height: '100%', objectFit: 'cover', width: '100%'}}
                    />
                    <Box sx={{
                        alignItems: 'center',
                        bgcolor: 'rgba(0, 0, 0, 0.45)',
                        borderRadius: '50%',
                        display: 'flex',
                        height: 38,
                        justifyContent: 'center',
                        left: '50%',
                        position: 'absolute',
                        top: '50%',
                        transform: 'translate(-50%, -50%)',
                        width: 38,
                    }}>
                        <PlayArrow sx={{color: 'primary.main'}} />
                    </Box>
                </Box>
            );
        }

        return (
            <Box
                autoPlay={false}
                component="video"
                controls
                onError={() => setPreviewFailed(true)}
                playsInline
                preload="metadata"
                referrerPolicy="no-referrer"
                src={url}
                sx={{bgcolor: 'black', borderRadius: 1, display: 'block', maxHeight: maxHeight ?? '60vh', width: '100%'}}
            />
        );
    }

    return (
        <Box
            alt={asset.name}
            component="img"
            onError={() => setPreviewFailed(true)}
            onClick={onOpen}
            referrerPolicy="no-referrer"
            src={url}
            sx={{
                bgcolor: 'background.default',
                cursor: onOpen ? 'zoom-in' : 'default',
                display: 'block',
                height: isCard ? '100%' : 'auto',
                maxHeight: isCard ? undefined : (maxHeight ?? '60vh'),
                objectFit: isCard ? 'cover' : 'contain',
                width: '100%',
            }}
        />
    );
}
