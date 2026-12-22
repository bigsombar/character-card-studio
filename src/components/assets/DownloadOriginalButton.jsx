import { useState } from 'react';
import { Button, Typography } from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';

import { downloadAssetOriginal, isDownloadableAsset } from '../../assets/originalFile';

export default function DownloadOriginalButton({ asset, disabled = false, size = 'small', variant = 'outlined' }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    if (!isDownloadableAsset(asset)) return null;

    const handleClick = async (event) => {
        event.stopPropagation();
        if (busy || disabled) return;
        setBusy(true);
        setError(null);
        try {
            await downloadAssetOriginal(asset);
        } catch (downloadError) {
            setError(downloadError?.message || 'Could not download this file.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Button
                disabled={disabled || busy}
                onClick={handleClick}
                size={size}
                startIcon={<FileDownloadOutlined />}
                variant={variant}
            >
                {busy ? 'Downloading…' : 'Download original'}
            </Button>
            {error && <Typography color="error.main" role="alert" variant="caption">{error}</Typography>}
        </>
    );
}
