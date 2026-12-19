import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Chip, InputBase, Typography } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';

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
    placeholder = 'Add key…',
    tone = 'primary',
    regex = false,
    disabled = false,
    compact = false,
}) {
    const [draft, setDraft] = useState('');
    const inputRef = useRef(null);
    const deleteButtonRefs = useRef([]);
    const pendingFocusRef = useRef(null);
    const invalid = useMemo(() => (regex ? invalidRegexKeys(value) : []), [regex, value]);
    const invalidSet = useMemo(() => new Set(invalid), [invalid]);
    const removeNoun = regex ? 'pattern' : 'key';

    useEffect(() => {
        const pending = pendingFocusRef.current;
        if (!pending || value.length !== pending.nextLength) return;
        pendingFocusRef.current = null;
        if (pending.focus === 'delete' && value.length > 0) {
            deleteButtonRefs.current[Math.min(pending.index, value.length - 1)]?.focus();
            return;
        }
        inputRef.current?.focus();
    }, [value]);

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

    const removeAt = (index, focus = null) => {
        if (focus && onChange) {
            pendingFocusRef.current = { index, focus, nextLength: value.length - 1 };
        }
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
                        borderColor: disabled || compact ? 'divider' : 'primary.main',
                    },
                }}
            >
                {value.map((key, index) => {
                    const isInvalid = invalidSet.has(key);
                    return (
                        <Chip
                            deleteIcon={(
                                <button
                                    aria-label={`Remove ${removeNoun} ${key}`}
                                    ref={(node) => {
                                        deleteButtonRefs.current[index] = node;
                                    }}
                                    type="button"
                                >
                                    <CancelIcon fontSize="inherit" />
                                </button>
                            )}
                            key={`${key}-${index}`}
                            label={key}
                            onDelete={disabled
                                ? undefined
                                : (event) => removeAt(index, event?.detail === 0 ? 'delete' : 'input')}
                            size="small"
                            slotProps={disabled ? undefined : { root: { role: undefined, tabIndex: -1 } }}
                            title={isInvalid ? 'Invalid regular expression' : key}
                            sx={{
                                border: '1px solid',
                                ...TONE_STYLES[tone],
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
                                    alignItems: 'center',
                                    appearance: 'none',
                                    background: 'none',
                                    border: 0,
                                    borderRadius: '50%',
                                    color: 'text.secondary',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    flexShrink: 0,
                                    fontSize: 14,
                                    height: 14,
                                    justifyContent: 'center',
                                    lineHeight: 0,
                                    padding: 0,
                                    width: 14,
                                    WebkitAppearance: 'none',
                                    '&:hover': { color: 'text.primary' },
                                    '&:focus-visible': compact
                                        ? { outline: 'none' }
                                        : { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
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
                        '& input::placeholder': { color: 'text.placeholder', opacity: 1 },
                    }}
                />
            </Box>
            {invalid.length > 0 && (
                <Typography color="error.main" sx={{ fontSize: '0.72rem', mt: 0.5 }} variant="caption">
                    {invalid.length === 1 ? '1 key is not a valid regular expression.' : `${invalid.length} keys are not valid regular expressions.`}
                </Typography>
            )}
        </Box>
    );
}
