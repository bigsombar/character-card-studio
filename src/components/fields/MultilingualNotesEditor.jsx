import { useEffect, useState } from 'react';
import { Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';

import FieldLabel from './FieldLabel';
import useMultilingualNotes from './useMultilingualNotes';

function LanguageRow({
    code,
    onCommitCode,
    onRemove,
    onTextChange,
    text,
}) {
    const [codeDraft, setCodeDraft] = useState(code);
    const [error, setError] = useState(null);

    useEffect(() => {
        setCodeDraft(code);
        setError(null);
    }, [code]);

    const commitCode = () => {
        const normalized = codeDraft.trim().toLowerCase();
        const nextError = onCommitCode(normalized);
        if (nextError) {
            setError(nextError);
            return false;
        }
        setError(null);
        setCodeDraft(normalized);
        return true;
    };

    const inputLabel = `Language code for ${code || 'new translation'}`;

    return (
        <Box
            sx={{
                alignItems: 'flex-start',
                display: 'grid',
                gap: 1,
                gridTemplateColumns: '96px minmax(0, 1fr) auto',
            }}
        >
            <TextField
                error={Boolean(error)}
                onBlur={commitCode}
                onChange={(event) => {
                    setCodeDraft(event.target.value.toLowerCase());
                    setError(null);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        commitCode();
                    } else if (event.key === 'Escape') {
                        event.preventDefault();
                        setCodeDraft(code);
                        setError(null);
                    }
                }}
                placeholder="en"
                size="small"
                slotProps={{ htmlInput: {
                    'aria-invalid': Boolean(error),
                    'aria-label': inputLabel,
                    maxLength: 2,
                    style: { fontFamily: 'monospace', textTransform: 'lowercase' },
                } }}
                value={codeDraft}
            />
            <TextField
                fullWidth
                minRows={2}
                multiline
                onChange={(event) => onTextChange(event.target.value)}
                placeholder="Localized creator notes."
                size="small"
                slotProps={{ htmlInput: { 'aria-label': `Creator notes in ${code || 'new language'}` } }}
                value={text}
            />
            <IconButton
                aria-label={`Remove ${code || 'new'} translation`}
                color="error"
                onClick={onRemove}
            >
                <DeleteOutline />
            </IconButton>
            {error && (
                <Typography
                    color="error.main"
                    role="alert"
                    sx={{ fontSize: '0.72rem', gridColumn: '1 / -1', mt: -0.5 }}
                    variant="caption"
                >
                    {error}
                </Typography>
            )}
        </Box>
    );
}

/**
 * Edits `creator_notes_multilingual` as a list of { language code, notes } rows.
 * Language code edits stay local until blur/Enter, so invalid intermediate keys are never saved.
 */
export default function MultilingualNotesEditor() {
    const {
        addSuggestedLanguage,
        removeLanguage,
        rows,
        saveLanguage,
        updateText,
    } = useMultilingualNotes();
    const [draft, setDraft] = useState(null);

    const addRow = () => {
        if (draft) return;
        const code = addSuggestedLanguage();
        if (!code) setDraft({ text: '' });
    };

    return (
        <Box>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                <FieldLabel helpKey="creator_notes_multilingual" text="Creator notes by language" />
                <Button disabled={Boolean(draft)} onClick={addRow} size="small" startIcon={<Add />} variant="text">Add language</Button>
            </Stack>

            {rows.length === 0 && !draft ? (
                <Box sx={{ border: '1px dashed', borderColor: 'divider', borderRadius: 2, p: 2 }}>
                    <Typography color="text.secondary" variant="body2">
                        No translations yet. Add a language to provide localized creator notes; readers fall back to
                        English, then to the main creator notes.
                    </Typography>
                </Box>
            ) : (
                <Stack spacing={1.25}>
                    {rows.map(([code, text]) => (
                        <LanguageRow
                            code={code}
                            key={code}
                            onCommitCode={(nextCode) => saveLanguage({
                                code: nextCode,
                                originalCode: code,
                                text,
                            })}
                            onRemove={() => removeLanguage(code)}
                            onTextChange={(nextText) => updateText(code, nextText)}
                            text={text}
                        />
                    ))}
                    {draft && (
                        <LanguageRow
                            code=""
                            key="__draft__"
                            onCommitCode={(nextCode) => {
                                const nextError = saveLanguage({ code: nextCode, text: draft.text });
                                if (!nextError) setDraft(null);
                                return nextError;
                            }}
                            onRemove={() => setDraft(null)}
                            onTextChange={(nextText) => setDraft({ text: nextText })}
                            text={draft.text}
                        />
                    )}
                </Stack>
            )}
            <Typography color="text.secondary" sx={{ mt: 0.75 }} variant="caption">
                Use lowercase ISO 639-1 codes. Codes must be exactly two letters; duplicate codes are rejected.
            </Typography>
        </Box>
    );
}
