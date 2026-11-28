import { useEffect, useState } from 'react';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';

import FieldLabel from './FieldLabel';

/**
 * Small JSON object editor for CCv3 `extensions`, which are free-form and cannot be
 * represented by typed fields. Changes only apply when the JSON parses as an object.
 */
export default function JsonObjectField({ label, helpKey, value, onApply, rows = 3, fill = false }) {
    const serialized = JSON.stringify(value ?? {}, null, 2);
    const [text, setText] = useState(serialized);
    const [error, setError] = useState(null);

    useEffect(() => {
        setText(serialized);
        setError(null);
    }, [serialized]);

    const apply = () => {
        try {
            const parsed = JSON.parse(text);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('Expected a JSON object such as {"key": "value"}.');
            }
            onApply(parsed);
            setError(null);
        } catch (parseError) {
            setError(parseError.message);
        }
    };

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                ...(fill ? { flex: 1, height: '100%', minHeight: 0 } : {}),
            }}
        >
            <FieldLabel helpKey={helpKey} text={label} sx={{ flexShrink: 0, mb: 0.5 }} />
            <TextField
                autoComplete="off"
                error={Boolean(error)}
                fullWidth
                margin="none"
                minRows={rows}
                multiline
                onChange={(event) => {
                    setText(event.target.value);
                    setError(null);
                }}
                slotProps={{ htmlInput: {
                    'aria-label': label,
                    style: {
                        fontFamily: 'monospace',
                        fontSize: '0.82rem',
                        ...(fill ? { height: '100%', overflowY: 'auto', resize: 'none' } : {}),
                    },
                } }}
                sx={fill ? {
                    display: 'flex',
                    flex: 1,
                    flexDirection: 'column',
                    height: '100%',
                    minHeight: 0,
                    mt: 0.5,
                    '& .MuiOutlinedInput-root': {
                        alignItems: 'stretch',
                        flex: 1,
                        height: '100%',
                        minHeight: 0,
                        overflow: 'hidden',
                    },
                    '& .MuiInputBase-input': {
                        height: '100%',
                    },
                    '& textarea': {
                        height: '100% !important',
                        minHeight: '0 !important',
                        overflowY: 'auto !important',
                        resize: 'none',
                    },
                } : { mt: 0.5 }}
                value={text}
            />
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    alignItems: 'center',
                    flexShrink: 0,
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    mt: 0.5,
                    rowGap: 0.5,
                }}
            >
                <Typography
                    color={error ? 'error.main' : 'text.secondary'}
                    sx={{ flex: '1 1 180px', minWidth: 0 }}
                    variant="caption"
                >
                    {error ?? 'Extensions are preserved verbatim; unknown keys are never dropped.'}
                </Typography>
                <Button onClick={apply} size="small" sx={{ flexShrink: 0, ml: 'auto' }} variant="outlined">
                    Apply JSON
                </Button>
            </Stack>
        </Box>
    );
}
