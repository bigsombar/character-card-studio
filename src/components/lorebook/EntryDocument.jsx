import { useRef } from 'react';
import { Box, Chip, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';

import DeferredTextInput from '../fields/DeferredTextInput';
import JsonObjectField from '../fields/JsonObjectField';
import useDebouncedFieldDraft from '../../hooks/useDebouncedFieldDraft';
import Surface from '../layout/Surface';
import { tokens } from '../../theme/tokens';
import { entryTitle, estimateEntryTokens } from './entryModel';

/**
 * A native input avoids MUI's outlined-input chrome competing with the document title. The draft
 * is buffered through the same hook as the other card fields, so typing stays smooth and the last
 * keystrokes are flushed when the entry changes.
 */
export function EntryTitleField({ entry, index, onTitleChange, compact = false }) {
    const inputRef = useRef(null);
    const {
        draft,
        flush,
        handleChange,
        handleCompositionEnd,
        handleCompositionStart,
    } = useDebouncedFieldDraft({
        fieldKey: `entry-${index}-title`,
        inputRef,
        onCommit: (value) => onTitleChange(value),
        value: entry.name || entry.comment || '',
    });

    return (
        <Box
            aria-label="Entry name"
            component="input"
            id={`entry-${index}-title`}
            onBlur={() => flush('blur')}
            onChange={handleChange}
            onCompositionEnd={handleCompositionEnd}
            onCompositionStart={handleCompositionStart}
            placeholder={entryTitle(entry, index)}
            ref={inputRef}
            sx={{
                backgroundColor: 'transparent',
                border: 0,
                color: 'text.primary',
                display: 'block',
                fontFamily: compact ? 'inherit' : '"Space Grotesk Variable", "Space Grotesk", sans-serif',
                fontSize: compact ? '1rem' : { xs: '1.35rem', md: '1.7rem' },
                fontWeight: compact ? 400 : 600,
                letterSpacing: compact ? 0 : '-0.02em',
                lineHeight: compact ? 1.5 : 1.2,
                outline: 'none',
                p: 0,
                width: '100%',
                '&::placeholder': { color: 'text.placeholder', opacity: 1 },
                // The compact editor is a form field: same deep well, 1px border and 8px radius as
                // every other input. The writing desk keeps the document-title look instead.
                ...(compact ? {
                    backgroundColor: tokens.color.bgDeep,
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1,
                    px: 1.75,
                    py: 1.25,
                    '&:hover': { borderColor: tokens.color.borderStrong },
                } : {
                    borderRadius: 1,
                }),
                // Desktop keeps the yellow focus ring, but it follows the field shape instead of a
                // square box around the text. Mobile shows focus with the caret, so no ring there.
                '&:focus-visible': compact
                    ? { outline: 'none' }
                    : { borderRadius: 1, outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
            }}
            value={draft ?? ''}
        />
    );
}

export function EntryContentField({ entry, index, fill = false, minHeight = 460, onContentChange }) {
    return (
        <Box
            sx={{
                backgroundColor: 'background.default',
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                display: 'flex',
                flex: 1,
                height: fill ? '100%' : undefined,
                minHeight: fill ? 0 : minHeight,
                overflow: fill ? 'hidden' : undefined,
                p: 0,
            }}
        >
            <DeferredTextInput
                fill={fill}
                highlightMacros
                id={`entry-${index}-content`}
                margin="none"
                minRows={14}
                multiline
                onCommit={onContentChange}
                placeholder="Write the text that should be injected when this entry activates…"
                showLength
                slotProps={fill ? {
                    htmlInput: { style: { height: '100%', overflowY: 'auto' } },
                } : undefined}
                value={entry.content ?? ''}
                sx={{
                    display: 'flex',
                    flex: 1,
                    flexDirection: 'column',
                    height: fill ? '100%' : undefined,
                    minHeight: 0,
                    mt: 0,
                    '&& .MuiOutlinedInput-root': {
                        alignItems: 'stretch',
                        backgroundColor: 'transparent',
                        flex: 1,
                        fontSize: { xs: '0.88rem', md: '0.94rem' },
                        height: fill ? '100%' : undefined,
                        lineHeight: 1.75,
                        minHeight: 0,
                        overflow: 'hidden',
                        p: 0,
                        '& .MuiOutlinedInput-notchedOutline': { border: 0 },
                        '&.Mui-focused .MuiOutlinedInput-notchedOutline': { border: 0 },
                    },
                    '&& .MuiInputBase-input': {
                        ...(fill ? { boxSizing: 'border-box' } : {}),
                        flex: 1,
                        fontSize: 'inherit',
                        height: fill ? '100%' : undefined,
                        lineHeight: 'inherit',
                        p: '16.5px 14px',
                    },
                    '&& textarea': {
                        height: fill ? '100% !important' : undefined,
                        minHeight: fill ? '0 !important' : undefined,
                        overflowY: fill ? 'auto !important' : undefined,
                        resize: 'none',
                    },
                    '&& .MuiFormHelperText-root': { flexShrink: 0, m: 0, mt: 0, pb: 0.75, px: 1.5, textAlign: 'right' },
                }}
            />
        </Box>
    );
}

export function EntryJsonFields({ entry, index, fill = false, onExtensionsChange, onIdChange, rows = 14 }) {
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: fill ? '100%' : undefined, minHeight: 0 }}>
            <Box sx={{ flexShrink: 0, maxWidth: 220 }}>
                <DeferredTextInput
                    helpKey="character_book.entry.id"
                    id={`entry-${index}-id`}
                    label="Entry ID"
                    onCommit={onIdChange}
                    value={entry.id ?? ''}
                />
            </Box>
            <Box sx={{ display: 'flex', flex: fill ? 1 : undefined, minHeight: fill ? 0 : undefined, mt: 2 }}>
                <JsonObjectField
                    fill={fill}
                    helpKey="character_book.entry.extensions"
                    label="Entry extensions (JSON)"
                    onApply={onExtensionsChange}
                    rows={rows}
                    value={entry.extensions}
                />
            </Box>
        </Box>
    );
}

/**
 * Centre pane of the writing desk: one entry's identity, text and advanced JSON.
 *
 * The two tabs are intentionally local to the entry. The old page-level "Advanced JSON"
 * switch forced every entry to show its JSON at once and made long extension blobs hard to read.
 */
export default function EntryDocument({
    entry,
    index,
    tab,
    onContentChange,
    onDelete,
    onDuplicate,
    onExtensionsChange,
    onIdChange,
    onTabChange,
    onTitleChange,
}) {
    return (
        <Surface sx={{ display: 'flex', flex: 1, flexDirection: 'column', height: '100%', minHeight: 0, minWidth: 0, overflow: 'hidden', p: 0 }}>
            <Box sx={{ flexShrink: 0, px: { xs: 2, md: 2.5 }, pt: { xs: 2, md: 2.5 } }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <EntryTitleField entry={entry} index={index} onTitleChange={onTitleChange} />
                    </Box>
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0, mt: -0.25 }}>
                        <Tooltip title="Duplicate this entry and keep its activation rules">
                            <IconButton
                                aria-label="Duplicate entry"
                                onClick={onDuplicate}
                                size="small"
                                sx={{
                                    border: '1px solid',
                                    borderColor: 'divider',
                                    color: 'text.secondary',
                                    '&:hover': {
                                        borderColor: 'text.secondary',
                                        color: 'text.primary',
                                    },
                                }}
                            >
                                <ContentCopyOutlined fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Remove this entry">
                            <IconButton
                                aria-label="Remove entry"
                                onClick={onDelete}
                                size="small"
                                sx={{
                                    backgroundColor: 'rgba(255, 101, 47, 0.08)',
                                    border: '1px solid rgba(255, 101, 47, 0.45)',
                                    color: 'error.main',
                                    '&:hover': {
                                        backgroundColor: 'rgba(255, 101, 47, 0.18)',
                                        borderColor: 'error.main',
                                    },
                                }}
                            >
                                <DeleteOutline fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                </Stack>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.75 }}>
                    <Box
                        aria-hidden="true"
                        sx={{
                            backgroundColor: entry.enabled !== false ? 'secondary.main' : 'text.disabled',
                            borderRadius: '50%',
                            height: 7,
                            width: 7,
                        }}
                    />
                    <Typography color="text.secondary" sx={{ fontSize: '0.75rem' }} variant="caption">
                        {entry.enabled !== false ? 'Active' : 'Disabled'}
                    </Typography>
                    <Typography color="text.disabled" sx={{ fontSize: '0.75rem' }} variant="caption">·</Typography>
                    <Typography color="text.secondary" sx={{ fontSize: '0.75rem' }} variant="caption">
                        {(entry.keys ?? []).length} {(entry.keys ?? []).length === 1 ? 'key' : 'keys'}
                    </Typography>
                    <Typography color="text.disabled" sx={{ fontSize: '0.75rem' }} variant="caption">·</Typography>
                    <Typography color="text.secondary" sx={{ fontSize: '0.75rem' }} variant="caption">
                        ~{estimateEntryTokens(entry)} tokens
                    </Typography>
                    <Typography color="text.disabled" sx={{ fontSize: '0.75rem' }} variant="caption">·</Typography>
                    <Typography sx={{ color: 'text.secondary', fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace', fontSize: '0.7rem' }} variant="caption">
                        ID {entry.id ?? '—'}
                    </Typography>
                    {entry.selective && (
                        <Chip
                            label="secondary required"
                            size="small"
                            sx={{ backgroundColor: 'rgba(20, 167, 108, 0.12)', border: '1px solid', borderColor: 'rgba(20, 167, 108, 0.38)', fontSize: '0.66rem', height: 19 }}
                        />
                    )}
                </Stack>
                <Tabs
                    aria-label="Entry editor tabs"
                    onChange={(_event, value) => onTabChange(value)}
                    sx={{ borderBottom: 1, borderColor: 'divider', minHeight: 34, mt: 1 }}
                    value={tab}
                >
                    <Tab label="Entry text" sx={{ fontSize: '0.78rem', minHeight: 34, py: 0.5 }} value="text" />
                    <Tab label="Advanced JSON" sx={{ fontSize: '0.78rem', minHeight: 34, py: 0.5 }} value="json" />
                </Tabs>
            </Box>

            <Box sx={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0, overflow: 'hidden', p: { xs: 1.5, md: 2 } }}>
                {tab === 'json' ? (
                    <EntryJsonFields
                        entry={entry}
                        fill
                        index={index}
                        onExtensionsChange={onExtensionsChange}
                        onIdChange={onIdChange}
                    />
                ) : (
                    <EntryContentField entry={entry} fill index={index} onContentChange={onContentChange} />
                )}
            </Box>
        </Surface>
    );
}
