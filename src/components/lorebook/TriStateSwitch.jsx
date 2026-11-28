import { Box, IconButton, Stack, Switch, Tooltip, Typography } from '@mui/material';
import RestartAlt from '@mui/icons-material/RestartAlt';

import FieldLabel from '../fields/FieldLabel';

/**
 * Boolean switch that can also represent CCv3's explicit "unset" state.
 *
 * `undefined` means "use the frontend default" and must survive an edit. The switch toggles
 * between true and false; the reset button restores `undefined`. That keeps the friendly switch
 * UI without silently normalising imported data.
 */
export default function TriStateSwitch({
    label,
    description,
    helpKey,
    value,
    onChange,
    disabled = false,
    last = false,
}) {
    const isDefault = value === undefined || value === null;

    return (
        <Box
            sx={{
                alignItems: 'center',
                borderBottom: last ? 0 : 1,
                borderColor: 'divider',
                display: 'flex',
                gap: 1,
                justifyContent: 'space-between',
                py: 0.9,
            }}
        >
            <Box sx={{ minWidth: 0 }}>
                <FieldLabel helpKey={helpKey} text={label} />
                {description && (
                    <Typography color="text.secondary" sx={{ fontSize: '0.72rem', lineHeight: 1.45 }} variant="caption">
                        {description}
                    </Typography>
                )}
            </Box>
            <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                {isDefault && (
                    <Typography color="text.disabled" sx={{ fontSize: '0.68rem' }} variant="caption">
                        Default
                    </Typography>
                )}
                <Switch
                    checked={value === true}
                    disabled={disabled}
                    onChange={(event) => onChange(event.target.checked)}
                    size="small"
                    slotProps={{ input: { 'aria-label': label } }}
                />
                {!isDefault && (
                    <Tooltip title="Use frontend default">
                        <span>
                            <IconButton
                                aria-label={`Reset ${label} to the frontend default`}
                                disabled={disabled}
                                onClick={() => onChange(undefined)}
                                size="small"
                                sx={{ color: 'text.disabled' }}
                            >
                                <RestartAlt sx={{ fontSize: 16 }} />
                            </IconButton>
                        </span>
                    </Tooltip>
                )}
            </Stack>
        </Box>
    );
}
