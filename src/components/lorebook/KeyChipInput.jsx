import { useMemo, useRef, useState } from 'react';
import { Box, Chip, InputBase, Typography } from '@mui/material';

import FieldLabel from '../fields/FieldLabel';
import { invalidRegexKeys, mergeKeys, splitKeyInput } from './entryModel';

const TONE_STYLES = {
    primary: {
        backgroundColor: 'rgba(255, 228, 0, 0.08)',
        borderColor: 'rgba(255, 228, 0, 0.24)',
    },
    secondary: {
        backgroundColor: 'rgba(20, 167, 108, 0.12)',
        borderColor: 'rgba(20, 167, 108, 0.38)',
    },
};

/**
 * Chip editor for primary and secondary lorebook keys.
 *
 * Plain keywords accept comma/semicolon/newline pastes. Regex keys accept newlines only because
 * commas are meaningful inside a pattern. Values are kept as strings and never coerced.
 */
export default function KeyChipInput({
    value = [],
    onChange,
    label,
    helpKey,
    help,
    placeholder = 'Add key…',
    tone = 'primary',
    regex = false,
    disabled = false,
}) {
    const [draft, setDraft] = useState('');
    const inputRef = useRef(null);
    const invalid = useMemo(() => (regex ? invalidRegexKeys(value) : []), [regex, value]);
    const invalidSet = useMemo(() => new Set(invalid), [invalid]);

    const commit = (text = draft) => {
        const incoming = splitKeyInput(text, { regex });
        if (incoming.length === 0) {
            setDraft('');
            return;
        }
        const next = mergeKeys(value, incoming, { regex });
        if (next.join('\u0000') !== value.join('\u0000')) onChange?.(next);
        setDraft('');
    };

    const removeAt = (index) => {
        onChange?.(value.filter((_key, keyIndex) => keyIndex !== index));
    };

    const handleKeyDown = (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            commit();
            return;
        }
        if (event.key === 'Backspace' && draft === '' && value.length > 0) {
            event.preventDefault();
            removeAt(value.length - 1);
            return;
        }
        if (event.key === 'Escape') {
            setDraft('');
        }
    };

    const handlePaste = (event) => {
        const text = event.clipboardData?.getData('text');
        if (!text || (!text.includes('\n') && !text.includes(',') && !text.includes(';'))) return;
        event.preventDefault();
        commit(text);
    };

    return (
        <Box>
            {label && <FieldLabel helpKey={helpKey} text={label} sx={{ mb: 0.5 }} />}
            <Box
                onClick={() => inputRef.current?.focus()}
                sx={{
                    alignItems: 'center',
                    backgroundColor: 'background.default',
                    border: 1,
                    borderColor: invalid.length > 0 ? 'error.main' : 'divider',
                    borderRadius: 1.5,
                    cursor: disabled ? 'default' : 'text',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 0.5,
                    minHeight: 42,
                    opacity: disabled ? 0.55 : 1,
                    p: 0.75,
                    transition: 'border-color 120ms ease',
                    '&:focus-within': {
                        borderColor: disabled ? 'divider' : 'primary.main',
                    },
                }}
            >
                {value.map((key, index) => {
                    const isInvalid = invalidSet.has(key);
                    return (
                        <Chip
                            key={`${key}-${index}`}
                            label={key}
                            onDelete={disabled ? undefined : () => removeAt(index)}
                            size="small"
                            title={isInvalid ? 'Invalid regular expression' : key}
                            sx={{
                                ...TONE_STYLES[tone],
                                border: '1px solid',
                                color: isInvalid ? 'error.light' : 'text.primary',
                                fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace',
                                fontSize: '0.72rem',
                                height: 24,
                                maxWidth: '100%',
                                '& .MuiChip-label': {
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                },
                                '& .MuiChip-deleteIcon': {
                                    color: 'text.secondary',
                                    fontSize: 14,
                                    '&:hover': { color: 'text.primary' },
                                },
                                ...(isInvalid ? {
                                    backgroundColor: 'rgba(255, 101, 47, 0.1)',
                                    borderColor: 'error.main',
                                } : {}),
                            }}
                        />
                    );
                })}
                <InputBase
                    disabled={disabled}
                    inputRef={inputRef}
                    inputProps={{ 'aria-label': label || placeholder }}
                    onBlur={() => commit()}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    placeholder={value.length > 0 ? 'Add…' : placeholder}
                    value={draft}
                    sx={{
                        flex: '1 1 110px',
                        fontFamily: regex ? '"JetBrains Mono Variable", "JetBrains Mono", monospace' : 'inherit',
                        fontSize: '0.82rem',
                        minWidth: 110,
                        px: 0.5,
                        '& input::placeholder': { color: 'text.disabled', opacity: 1 },
                    }}
                />
            </Box>
            {invalid.length > 0 && (
                <Typography color="error.main" sx={{ fontSize: '0.72rem', mt: 0.5 }} variant="caption">
                    {invalid.length === 1 ? '1 key is not a valid regular expression.' : `${invalid.length} keys are not valid regular expressions.`}
                </Typography>
            )}
            {help && (
                <Typography color="text.secondary" sx={{ fontSize: '0.72rem', lineHeight: 1.5, mt: 0.5 }} variant="caption">
                    {help}
                </Typography>
            )}
        </Box>
    );
}
