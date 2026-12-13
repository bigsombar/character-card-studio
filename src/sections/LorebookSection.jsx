import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    IconButton,
    Stack,
    Switch,
    Tab,
    Tabs,
    Tooltip,
    Typography,
    useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import Add from '@mui/icons-material/Add';
import ArrowBack from '@mui/icons-material/ArrowBack';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import WarningAmber from '@mui/icons-material/WarningAmber';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';

import ConfirmActionDialog from '../components/dialogs/ConfirmActionDialog';
import SectionHeader from '../components/layout/SectionHeader';
import Surface from '../components/layout/Surface';
import ActivationPanel from '../components/lorebook/ActivationPanel';
import BookSettingsDrawer from '../components/lorebook/BookSettingsDrawer';
import EntryDocument, {
    EntryContentField,
    EntryJsonFields,
    EntryTitleField,
} from '../components/lorebook/EntryDocument';
import EntryOutline from '../components/lorebook/EntryOutline';
import {
    customEntryIdExamples,
    entryTitle,
    estimateEntryTokens,
    hasCustomEntryIds,
    modePatch,
} from '../components/lorebook/entryModel';
import { readBooleanCookie, writeBooleanCookie } from '../hooks/useCookiePreference';
import { useCardStore } from '../context/cardStoreContext';
import { useNotifications } from '../context/NotificationContext';
import { downloadBlob } from '../utils/blob';
import { safeFilename } from '../utils/filename';
import { emptyBookEntry, emptyCharacterBook } from '../spec/emptyCard';

const NUMERIC_META_FIELDS = new Set(['scan_depth', 'token_budget']);
const NUMERIC_ENTRY_FIELDS = new Set(['insertion_order', 'priority']);

const SCROLLBAR_SX = {
    scrollbarColor: '#747474 #2f2f2f',
    scrollbarWidth: 'thin',
    '&::-webkit-scrollbar': { width: 9 },
    '&::-webkit-scrollbar-thumb': {
        backgroundColor: '#747474',
        backgroundClip: 'content-box',
        border: '2px solid transparent',
        borderRadius: 8,
    },
    '&::-webkit-scrollbar-track': { backgroundColor: '#2f2f2f' },
};

function coerceNumber(value, { blank } = {}) {
    if (value === '' || value === undefined || value === null) return blank;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : blank;
}

function coerceId(value) {
    if (value === '' || value === undefined || value === null) return undefined;
    return /^-?\d+$/.test(value) ? Number(value) : value;
}

function numericId(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'string' && value.trim() !== '') {
        const numeric = Number(value);
        return Number.isFinite(numeric) ? numeric : null;
    }
    return null;
}

// New entries continue the numeric ID sequence. If the last entry has no usable ID, fall back to
// the highest numeric ID in the book so a new entry still gets a unique value.
function nextEntryId(entries) {
    const lastId = numericId(entries[entries.length - 1]?.id);
    if (lastId !== null) return lastId + 1;

    const numericIds = entries
        .map((entry) => numericId(entry.id))
        .filter((id) => id !== null);
    return numericIds.length > 0 ? Math.max(...numericIds) + 1 : 1;
}

// Reordering makes the entry ID reflect its new position, so a moved fourth entry that lands in
// slot six receives ID 6 and every other entry is renumbered consistently.
function withPositionalIds(entries) {
    return entries.map((entry, index) => ({ ...entry, id: index + 1 }));
}

// Set once the user accepts that a reorder renumbers custom entry ids.
const RENUMBER_ACK_COOKIE = 'ccs_ack_renumber_ids';

export default function LorebookSection({ onImportFile, phone = false }) {
    const theme = useTheme();
    // The three-column desk needs the full desktop width. Below lg it becomes the same list +
    // full-screen detail flow as a phone; that keeps the writing area usable instead of squeezing
    // it between a 250px outline and a 340px rail.
    const isCompact = useMediaQuery(theme.breakpoints.down('lg'));
    const { cardData, patchCardData } = useCardStore();
    const { notify } = useNotifications();
    const book = cardData.data.character_book;
    const entries = useMemo(() => book?.entries ?? [], [book]);

    const [selectedIndex, setSelectedIndex] = useState(0);
    const [entryTab, setEntryTab] = useState('text');
    const [mobileEntryIndex, setMobileEntryIndex] = useState(null);
    const [mobileTab, setMobileTab] = useState('text');
    const [bookSettingsOpen, setBookSettingsOpen] = useState(false);
    const [confirmDeleteBook, setConfirmDeleteBook] = useState(false);
    const [confirmSyncLabels, setConfirmSyncLabels] = useState(false);
    const [pendingDeleteEntry, setPendingDeleteEntry] = useState(-1);
    const [pendingReorder, setPendingReorder] = useState(null);

    const selectedIndexSafe = entries.length > 0 ? Math.min(selectedIndex, entries.length - 1) : 0;
    const selectedEntry = entries[selectedIndexSafe];
    const mobileEntry = mobileEntryIndex !== null && mobileEntryIndex >= 0 && mobileEntryIndex < entries.length
        ? entries[mobileEntryIndex]
        : undefined;

    const labelConflicts = useMemo(() => {
        if (!entries.length) return [];
        return entries
            .map((entry, index) => ({ index, entry }))
            .filter(({ entry }) => {
                const name = entry.name ?? '';
                const comment = entry.comment ?? '';
                return name !== comment && (!name || !comment);
            });
    }, [entries]);

    const updateBook = (updater) => {
        patchCardData((prev) => ({ character_book: updater(prev.data.character_book) }));
    };

    const attachCharacterBook = () => updateBook(() => emptyCharacterBook());

    const openMobileEntry = (index) => {
        setSelectedIndex(index);
        setMobileEntryIndex(index);
        setMobileTab('text');
    };

    const addEntry = () => {
        const newIndex = entries.length;
        updateBook((previous) => {
            const currentEntries = previous?.entries ?? [];
            return {
                ...previous,
                entries: [
                    ...currentEntries,
                    { ...emptyBookEntry(), id: nextEntryId(currentEntries) },
                ],
            };
        });
        setSelectedIndex(newIndex);
        if (isCompact) openMobileEntry(newIndex);
    };

    // A partial copy of the selected entry: the activation rules travel with the copy, while the
    // identity and the text stay empty so the new entry starts as a template.
    const duplicateSelectedEntry = () => {
        const source = entries[selectedIndexSafe];
        if (!source) return;
        const newIndex = selectedIndexSafe + 1;
        updateBook((previous) => {
            const currentEntries = previous?.entries ?? [];
            const nextEntries = [...currentEntries];
            nextEntries.splice(newIndex, 0, {
                ...source,
                comment: undefined,
                content: '',
                id: nextEntryId(currentEntries),
                keys: [],
                name: undefined,
                secondary_keys: undefined,
            });
            return { ...previous, entries: nextEntries };
        });
        setSelectedIndex(newIndex);
        if (isCompact) openMobileEntry(newIndex);
    };

    const deleteBook = () => {
        patchCardData({ character_book: undefined });
        setConfirmDeleteBook(false);
        setBookSettingsOpen(false);
        setMobileEntryIndex(null);
        setSelectedIndex(0);
    };

    const deleteEntry = () => {
        const deletedIndex = pendingDeleteEntry;
        if (deletedIndex < 0 || !book) return;

        updateBook((previous) => {
            const currentEntries = previous.entries ?? [];
            const remaining = currentEntries.filter((_entry, index) => index !== deletedIndex);
            // Custom ids are references imported from another frontend: deleting an entry must not
            // rewrite the ids of the entries that stay.
            return {
                ...previous,
                entries: hasCustomEntryIds(currentEntries) ? remaining : withPositionalIds(remaining),
            };
        });

        const newLength = Math.max(0, entries.length - 1);
        setSelectedIndex((current) => {
            if (current === deletedIndex) return Math.max(0, Math.min(deletedIndex, newLength - 1));
            return current > deletedIndex ? current - 1 : current;
        });
        setMobileEntryIndex((current) => {
            if (current === null) return null;
            if (current === deletedIndex) return null;
            return current > deletedIndex ? current - 1 : current;
        });
        setPendingDeleteEntry(-1);
    };

    const applyMove = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= entries.length) return;

        updateBook((previous) => {
            const nextEntries = [...(previous.entries ?? [])];
            const [moved] = nextEntries.splice(index, 1);
            nextEntries.splice(target, 0, moved);
            return { ...previous, entries: withPositionalIds(nextEntries) };
        });

        setSelectedIndex((current) => {
            if (current === index) return target;
            if (current === target) return index;
            return current;
        });
        setMobileEntryIndex((current) => {
            if (current === index) return target;
            if (current === target) return index;
            return current;
        });
    };

    const applyReorder = (source, destination) => {
        updateBook((previous) => {
            const nextEntries = [...(previous.entries ?? [])];
            const [moved] = nextEntries.splice(source, 1);
            nextEntries.splice(destination, 0, moved);
            return { ...previous, entries: withPositionalIds(nextEntries) };
        });

        setSelectedIndex((current) => {
            if (current === source) return destination;
            if (source < destination && current > source && current <= destination) return current - 1;
            if (source > destination && current >= destination && current < source) return current + 1;
            return current;
        });
        setMobileEntryIndex((current) => {
            if (current === null) return null;
            if (current === source) return destination;
            if (source < destination && current > source && current <= destination) return current - 1;
            if (source > destination && current >= destination && current < source) return current + 1;
            return current;
        });
    };

    // Reordering always renumbers, so a book with meaningful ids (34, 467, 5) asks once before the
    // first move. Deleting does not ask: it keeps the remaining ids untouched instead.
    const needsRenumberConfirm = () => hasCustomEntryIds(entries)
        && !readBooleanCookie(RENUMBER_ACK_COOKIE, false);

    const requestMove = (index, direction) => {
        if (needsRenumberConfirm()) {
            setPendingReorder({kind: 'move', index, direction});
            return;
        }
        applyMove(index, direction);
    };

    const requestReorder = (source, destination) => {
        if (needsRenumberConfirm()) {
            setPendingReorder({kind: 'reorder', source, destination});
            return;
        }
        applyReorder(source, destination);
    };

    const confirmPendingReorder = () => {
        const pending = pendingReorder;
        setPendingReorder(null);
        if (!pending) return;
        writeBooleanCookie(RENUMBER_ACK_COOKIE, true);
        if (pending.kind === 'move') applyMove(pending.index, pending.direction);
        else applyReorder(pending.source, pending.destination);
    };

    const onBookSettingChange = (fieldKey, value) => {
        updateBook((previous) => ({
            ...previous,
            [fieldKey]: NUMERIC_META_FIELDS.has(fieldKey) ? coerceNumber(value, { blank: undefined }) : value,
        }));
    };

    const updateEntry = (index, updater) => {
        updateBook((previous) => ({
            ...previous,
            entries: (previous.entries ?? []).map((entry, entryIndex) => (entryIndex === index ? updater(entry) : entry)),
        }));
    };

    const onEntryFieldChange = (index, fieldKey, value) => {
        updateEntry(index, (entry) => {
            if (fieldKey === 'name') return { ...entry, name: value, comment: value };
            if (NUMERIC_ENTRY_FIELDS.has(fieldKey)) {
                return {
                    ...entry,
                    [fieldKey]: coerceNumber(value, { blank: fieldKey === 'insertion_order' ? 0 : undefined }),
                };
            }
            if (fieldKey === 'id') return { ...entry, id: coerceId(value) };
            if (fieldKey === 'position') return { ...entry, position: value || undefined };
            return { ...entry, [fieldKey]: value };
        });
    };

    const onEntryKeysChange = (index, fieldKey, keys) => {
        updateEntry(index, (entry) => ({ ...entry, [fieldKey]: keys }));
    };

    const onEntryModeChange = (index, mode) => {
        const patch = modePatch(mode);
        if (!patch) return;
        updateEntry(index, (entry) => ({ ...entry, ...patch }));
    };

    const onEntryTitleChange = (index, value) => {
        updateEntry(index, (entry) => ({ ...entry, name: value, comment: value }));
    };

    const onEntryContentChange = (index, value) => {
        updateEntry(index, (entry) => ({ ...entry, content: value }));
    };

    const onEntryExtensionsChange = (index, extensions) => {
        updateEntry(index, (entry) => ({ ...entry, extensions }));
    };

    const onEntryIdChange = (index, value) => {
        updateEntry(index, (entry) => ({ ...entry, id: coerceId(value) }));
    };

    const syncEntryLabels = () => {
        const updated = labelConflicts.length;
        updateBook((previous) => ({
            ...previous,
            entries: (previous.entries ?? []).map((entry) => {
                if (entry.name === entry.comment) return entry;
                const value = entry.name || entry.comment || '';
                return value === '' ? entry : { ...entry, name: value, comment: value };
            }),
        }));
        setConfirmSyncLabels(false);
        notify({
            title: 'Entry labels synced',
            severity: 'success',
            message: `${updated} ${updated === 1 ? 'entry' : 'entries'} updated; conflicting non-empty labels were left untouched.`,
        });
    };

    const downloadLorebook = () => {
        if (!book) return;
        const payload = { spec: 'lorebook_v3', data: book };
        const blob = new Blob([JSON.stringify(payload, null, 4)], { type: 'application/json' });
        downloadBlob(blob, safeFilename(book.name || 'lorebook', 'json'));
        notify({ title: 'Lorebook exported', severity: 'success', message: 'The lorebook JSON was downloaded.' });
    };

    const onImportRequest = (event) => {
        onImportFile?.(event);
        event.target.value = '';
    };

    const activationPanelProps = selectedEntry ? {
        book,
        entries,
        entry: selectedEntry,
        index: selectedIndexSafe,
        onBookSettingChange,
        onFieldChange: (fieldKey, value) => onEntryFieldChange(selectedIndexSafe, fieldKey, value),
        onKeysChange: (fieldKey, keys) => onEntryKeysChange(selectedIndexSafe, fieldKey, keys),
        onModeChange: (mode) => onEntryModeChange(selectedIndexSafe, mode),
        onOpenBookSettings: () => setBookSettingsOpen(true),
    } : null;

    const dialogs = (
        <>
            <BookSettingsDrawer
                book={book}
                onBookChange={onBookSettingChange}
                onClose={() => setBookSettingsOpen(false)}
                onDownload={downloadLorebook}
                onImportFile={onImportRequest}
                onRemove={() => {
                    setBookSettingsOpen(false);
                    setConfirmDeleteBook(true);
                }}
                open={bookSettingsOpen}
            />

            <Dialog
                aria-labelledby="lorebook-mobile-entry-title"
                fullScreen
                onClose={() => setMobileEntryIndex(null)}
                open={Boolean(mobileEntry)}
            >
                {mobileEntry && (
                    <Box sx={{ backgroundColor: 'background.default', display: 'flex', flexDirection: 'column', height: '100%' }}>
                        <Box
                            component="header"
                            sx={{
                                alignItems: 'center',
                                borderBottom: 1,
                                borderColor: 'divider',
                                display: 'flex',
                                gap: 0.5,
                                minHeight: 56,
                                pt: 'env(safe-area-inset-top)',
                                px: 1,
                            }}
                        >
                            <IconButton aria-label="Back to entries" onClick={() => setMobileEntryIndex(null)}>
                                <ArrowBack />
                            </IconButton>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography color="text.secondary" sx={{ fontSize: '0.7rem' }} variant="caption">
                                    Entry {mobileEntryIndex + 1} of {entries.length}
                                </Typography>
                                <Typography component="h2" id="lorebook-mobile-entry-title" noWrap sx={{ fontWeight: 600 }}>
                                    {entryTitle(mobileEntry, mobileEntryIndex)}
                                </Typography>
                            </Box>
                            <Tooltip title={mobileEntry.enabled !== false ? 'Entry enabled' : 'Entry disabled'}>
                                <Switch
                                    checked={mobileEntry.enabled !== false}
                                    onChange={(event) => onEntryFieldChange(mobileEntryIndex, 'enabled', event.target.checked)}
                                    size="small"
                                    slotProps={{ input: { 'aria-label': 'Entry enabled' } }}
                                />
                            </Tooltip>
                            <IconButton
                                aria-label="Remove entry"
                                color="error"
                                onClick={() => setPendingDeleteEntry(mobileEntryIndex)}
                            >
                                <DeleteOutline />
                            </IconButton>
                        </Box>

                        <Tabs
                            aria-label="Mobile entry tabs"
                            onChange={(_event, value) => setMobileTab(value)}
                            sx={{ borderBottom: 1, borderColor: 'divider' }}
                            value={mobileTab}
                            variant="fullWidth"
                        >
                            <Tab label="Text" sx={{ fontSize: '0.8rem' }} value="text" />
                            <Tab label="Activation" sx={{ fontSize: '0.8rem' }} value="activation" />
                            <Tab label="JSON" sx={{ fontSize: '0.8rem' }} value="json" />
                        </Tabs>

                        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 2, ...SCROLLBAR_SX }}>
                            {mobileTab === 'text' && (
                                <Stack spacing={2}>
                                    <Box>
                                        <Typography color="text.secondary" sx={{ fontSize: '0.72rem', mb: 0.25 }}>Entry name</Typography>
                                        <EntryTitleField
                                            compact
                                            entry={mobileEntry}
                                            index={mobileEntryIndex}
                                            onTitleChange={(value) => onEntryTitleChange(mobileEntryIndex, value)}
                                        />
                                    </Box>
                                    <EntryContentField
                                        entry={mobileEntry}
                                        index={mobileEntryIndex}
                                        minHeight={340}
                                        onContentChange={(value) => onEntryContentChange(mobileEntryIndex, value)}
                                    />
                                </Stack>
                            )}
                            {mobileTab === 'activation' && (
                                <ActivationPanel
                                    book={book}
                                    entries={entries}
                                    entry={mobileEntry}
                                    index={mobileEntryIndex}
                                    onBookSettingChange={onBookSettingChange}
                                    onFieldChange={(fieldKey, value) => onEntryFieldChange(mobileEntryIndex, fieldKey, value)}
                                    onKeysChange={(fieldKey, keys) => onEntryKeysChange(mobileEntryIndex, fieldKey, keys)}
                                    onModeChange={(mode) => onEntryModeChange(mobileEntryIndex, mode)}
                                    onOpenBookSettings={() => setBookSettingsOpen(true)}
                                />
                            )}
                            {mobileTab === 'json' && (
                                <EntryJsonFields
                                    entry={mobileEntry}
                                    index={mobileEntryIndex}
                                    onExtensionsChange={(extensions) => onEntryExtensionsChange(mobileEntryIndex, extensions)}
                                    onIdChange={(value) => onEntryIdChange(mobileEntryIndex, value)}
                                    rows={12}
                                />
                            )}
                        </Box>
                        <Box
                            sx={{
                                alignItems: 'center',
                                borderTop: 1,
                                borderColor: 'divider',
                                display: 'flex',
                                flexShrink: 0,
                                gap: 1,
                                px: 1.5,
                                py: 1,
                                pb: 'calc(8px + env(safe-area-inset-bottom))',
                            }}
                        >
                            <Button
                                disabled={mobileEntryIndex <= 0}
                                onClick={() => setMobileEntryIndex(mobileEntryIndex - 1)}
                                sx={{ minHeight: 40 }}
                            >
                                ‹ Prev
                            </Button>
                            <Typography color="text.secondary" sx={{ flex: 1, fontSize: '0.72rem', textAlign: 'center' }} variant="caption">
                                {mobileEntryIndex + 1} of {entries.length}
                            </Typography>
                            <Button
                                disabled={mobileEntryIndex >= entries.length - 1}
                                onClick={() => setMobileEntryIndex(mobileEntryIndex + 1)}
                                sx={{ minHeight: 40 }}
                                variant="contained"
                            >
                                Next ›
                            </Button>
                        </Box>
                    </Box>
                )}
            </Dialog>

            <ConfirmActionDialog
                dialogContent="The whole lorebook and every entry will be removed from this card. There is no undo."
                dialogTitle="Remove this lorebook?"
                handleClose={() => setConfirmDeleteBook(false)}
                handleConfirm={deleteBook}
                open={confirmDeleteBook}
            />
            <ConfirmActionDialog
                dialogContent={`${pendingDeleteEntry >= 0 && entries[pendingDeleteEntry] ? entryTitle(entries[pendingDeleteEntry], pendingDeleteEntry) : `Entry #${pendingDeleteEntry + 1}`} will be removed from this book. There is no undo.`}
                dialogTitle="Remove this entry?"
                handleClose={() => setPendingDeleteEntry(-1)}
                handleConfirm={deleteEntry}
                open={pendingDeleteEntry >= 0}
            />
            <ConfirmActionDialog
                dialogContent={`Copy the available name or comment into the missing field for ${labelConflicts.length} ${labelConflicts.length === 1 ? 'entry' : 'entries'}. Conflicting non-empty labels are left untouched.`}
                dialogTitle="Sync entry labels?"
                handleClose={() => setConfirmSyncLabels(false)}
                handleConfirm={syncEntryLabels}
                open={confirmSyncLabels}
            />
            <ConfirmActionDialog
                confirmLabel="Renumber and reorder"
                dialogContent={`This book uses custom entry IDs (${customEntryIdExamples(entries).join(', ')}). Reordering entries renumbers every ID to 1…N, so references to the old IDs stop matching.`}
                dialogTitle="Renumber entry IDs?"
                handleClose={() => setPendingReorder(null)}
                handleConfirm={confirmPendingReorder}
                open={Boolean(pendingReorder)}
            />
        </>
    );

    if (!book) {
        if (phone) {
            return (
                <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, p: 2 }}>
                    <Box className="m-empty" sx={{ flex: 1 }}>
                        <MenuBookOutlined sx={{ color: 'text.disabled', fontSize: 44 }} />
                        <Typography sx={{ fontWeight: 600 }}>No lorebook attached</Typography>
                        <Typography color="text.secondary" variant="body2">
                            Keep world info with the card, or import a lorebook from JSON, PNG or CHARX.
                        </Typography>
                        <Stack direction="column" spacing={1} sx={{ mt: 1, width: '100%' }}>
                            <Button onClick={attachCharacterBook} startIcon={<Add />} variant="contained">Attach new lorebook</Button>
                            <Button component="label" startIcon={<UploadFileOutlined />} variant="outlined">
                                Import existing
                                <input accept=".json,.png,.charx" hidden onChange={onImportRequest} type="file" />
                            </Button>
                        </Stack>
                    </Box>
                </Box>
            );
        }
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                <SectionHeader
                    description="World info and lorebook entries"
                    sx={{ flexShrink: 0, mb: 2 }}
                    title="Lorebook"
                />
                <Box
                    sx={{
                        alignItems: 'center',
                        border: '1px dashed',
                        borderColor: 'divider',
                        borderRadius: 2,
                        display: 'flex',
                        flex: 1,
                        flexDirection: 'column',
                        gap: 1,
                        justifyContent: 'center',
                        minHeight: 0,
                        overflow: 'auto',
                        p: 4,
                        textAlign: 'center',
                        ...SCROLLBAR_SX,
                    }}
                >
                    <MenuBookOutlined sx={{ color: 'text.disabled', fontSize: 48 }} />
                    <Typography sx={{ fontWeight: 600 }}>No lorebook attached</Typography>
                    <Typography color="text.secondary" sx={{ maxWidth: 560 }} variant="body2">
                        Add a character book to keep world info with the card, or import an existing lorebook from a
                        card, CHARX archive or standalone JSON file.
                    </Typography>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1 }}>
                        <Button onClick={attachCharacterBook} startIcon={<Add />} variant="contained">Attach new lorebook</Button>
                        <Button component="label" startIcon={<UploadFileOutlined />} variant="outlined">
                            Import existing
                            <input accept=".json,.png,.charx" hidden onChange={onImportRequest} type="file" />
                        </Button>
                    </Stack>
                </Box>
            </Box>
        );
    }

    if (phone) {
        const enabledCount = entries.filter((entry) => entry.enabled !== false).length;
        const regexCount = entries.filter((entry) => entry.use_regex).length;
        const tokenTotal = entries.reduce((sum, entry) => sum + estimateEntryTokens(entry), 0);
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                <Box sx={{ px: 1.5, pt: 1.25 }}>
                    <Box className="m-statline" sx={{ pt: 0, pb: 1.25, px: 0.5 }}>
                        <span><b>{entries.length}</b> entries</span>
                        <span className="sep" />
                        <span><b>{enabledCount}</b> on</span>
                        {regexCount > 0 && <><span className="sep" /><span><b>{regexCount}</b> regex</span></>}
                        <span className="sep" />
                        <span><b>~{tokenTotal}</b> tk</span>
                    </Box>
                    {labelConflicts.length > 0 && (
                        <div className="m-notice warn" style={{ marginBottom: 8, padding: '7px 10px' }}>
                            <WarningAmber className="m-icon sm" />
                            <span style={{ flex: 1 }}>{labelConflicts.length} entr{labelConflicts.length === 1 ? 'y has' : 'ies have'} mismatched labels.</span>
                            <button className="m-link" style={{ marginTop: 0 }} onClick={() => setConfirmSyncLabels(true)}>Sync</button>
                        </div>
                    )}
                </Box>

                <EntryOutline
                    entries={entries}
                    isMobile
                    onMove={requestMove}
                    onReorder={requestReorder}
                    onSelect={openMobileEntry}
                    phone
                    selectedIndex={selectedIndexSafe}
                    sx={{ flex: 1, minHeight: 0 }}
                />

                <Box className="m-lorebook-footer">
                    <Button onClick={() => setBookSettingsOpen(true)} startIcon={<SettingsOutlined />} sx={{ flex: 1, minHeight: 44 }} variant="outlined">
                        Book settings
                    </Button>
                    <Button onClick={addEntry} startIcon={<Add />} sx={{ flex: 1, minHeight: 44 }} variant="contained">
                        New entry
                    </Button>
                </Box>
                {dialogs}
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            <SectionHeader
                actions={(
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <Button onClick={() => setBookSettingsOpen(true)} startIcon={<SettingsOutlined />} variant="outlined">
                            Book settings
                        </Button>
                        <Button onClick={addEntry} startIcon={<Add />} variant="contained">
                            Add entry
                        </Button>
                    </Stack>
                )}
                description="World info and lorebook entries"
                sx={{ flexShrink: 0, flexWrap: 'wrap', mb: 1.25, rowGap: 1 }}
                title="Lorebook"
            />

            {/* The book exists even with zero entries, so its name stays visible outside Book settings. */}
            <Box sx={{ alignItems: 'center', display: 'flex', flexShrink: 0, gap: 1, mb: 2, minWidth: 0 }}>
                <Tooltip title="Lorebook name — edit it in Book settings">
                    <Box
                        sx={{
                            alignItems: 'center',
                            border: '1px solid rgba(20, 167, 108, 0.45)',
                            borderRadius: 1,
                            color: '#7be3b4',
                            display: 'inline-flex',
                            gap: 0.75,
                            maxWidth: '100%',
                            minWidth: 0,
                            px: 1,
                            py: 0.25,
                        }}
                    >
                        <MenuBookOutlined sx={{ flexShrink: 0, fontSize: 15 }} />
                        <Typography
                            noWrap
                            sx={{ fontSize: '0.75rem', fontWeight: 600, lineHeight: 1.5 }}
                            variant="caption"
                        >
                            {book.name?.trim() || 'Untitled lorebook'}
                        </Typography>
                    </Box>
                </Tooltip>
            </Box>

            {labelConflicts.length > 0 && (
                <Alert
                    action={<Button color="inherit" onClick={() => setConfirmSyncLabels(true)} size="small">Sync labels</Button>}
                    severity="warning"
                    sx={{ flexShrink: 0, mb: 2 }}
                >
                    {labelConflicts.length} entr{labelConflicts.length === 1 ? 'y has' : 'ies have'} a name or
                    comment that is missing from the other field. Sync copies the available value across.
                </Alert>
            )}

            {isCompact ? (
                <EntryOutline
                    entries={entries}
                    isMobile
                    onDuplicate={duplicateSelectedEntry}
                    onMove={requestMove}
                    onReorder={requestReorder}
                    onSelect={openMobileEntry}
                    selectedIndex={selectedIndexSafe}
                    showDuplicate
                    sx={{ flex: 1, height: 'auto', minHeight: 0 }}
                />
            ) : (
                <Box
                    sx={{
                        alignItems: 'stretch',
                        display: 'grid',
                        flex: 1,
                        gap: 2,
                        gridTemplateAreas: '"outline doc rail"',
                        gridTemplateColumns: '250px minmax(0, 1fr) 380px',
                        gridTemplateRows: 'minmax(0, 1fr)',
                        height: '100%',
                        minHeight: 0,
                    }}
                >
                    <EntryOutline
                        entries={entries}
                        isMobile={false}
                        onMove={requestMove}
                        onReorder={requestReorder}
                        onSelect={setSelectedIndex}
                        selectedIndex={selectedIndexSafe}
                        sx={{ gridArea: 'outline' }}
                    />

                    <Box sx={{ display: 'flex', gridArea: 'doc', minHeight: 0 }}>
                        {selectedEntry ? (
                            <EntryDocument
                                entry={selectedEntry}
                                index={selectedIndexSafe}
                                key={`entry-document-${selectedEntry.id ?? selectedIndexSafe}`}
                                onContentChange={(value) => onEntryContentChange(selectedIndexSafe, value)}
                                onDelete={() => setPendingDeleteEntry(selectedIndexSafe)}
                                onDuplicate={duplicateSelectedEntry}
                                onExtensionsChange={(extensions) => onEntryExtensionsChange(selectedIndexSafe, extensions)}
                                onIdChange={(value) => onEntryIdChange(selectedIndexSafe, value)}
                                onTabChange={setEntryTab}
                                onTitleChange={(value) => onEntryTitleChange(selectedIndexSafe, value)}
                                tab={entryTab}
                            />
                        ) : (
                            <Surface sx={{ alignItems: 'center', display: 'flex', flex: 1, flexDirection: 'column', gap: 1, justifyContent: 'center', minHeight: 0, p: 4, textAlign: 'center' }}>
                                <MenuBookOutlined sx={{ color: 'text.disabled', fontSize: 40 }} />
                                <Typography sx={{ fontWeight: 600 }}>No entries yet</Typography>
                                <Typography color="text.secondary" variant="body2">
                                    Add an entry to define keywords and the text they inject.
                                </Typography>
                                <Button onClick={addEntry} startIcon={<Add />} sx={{ mt: 1 }} variant="contained">
                                    Add entry
                                </Button>
                            </Surface>
                        )}
                    </Box>

                    <Surface
                        sx={{
                            gridArea: 'rail',
                            height: '100%',
                            minHeight: 0,
                            overflowY: 'auto',
                            p: 2,
                            ...SCROLLBAR_SX,
                        }}
                    >
                        {activationPanelProps ? (
                            <ActivationPanel {...activationPanelProps} />
                        ) : (
                            <Box sx={{ p: 2, textAlign: 'center' }}>
                                <Typography color="text.secondary" variant="body2">
                                    Add an entry to edit its activation rules.
                                </Typography>
                            </Box>
                        )}
                    </Surface>
                </Box>
            )}

            {dialogs}
        </Box>
    );
}
