import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Box,
    ButtonBase,
    IconButton,
    InputAdornment,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import DragHandle from '@mui/icons-material/DragHandle';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import KeyboardArrowUpRounded from '@mui/icons-material/KeyboardArrowUpRounded';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import { DragDropContext, Draggable, Droppable } from '@hello-pangea/dnd';

import Surface from '../layout/Surface';
import { entryTitle, estimateEntryTokens } from './entryModel';

function EntryRow({ entry, index, isLast, selected, onSelect, onMove, isMobile, phone, dragHandleProps }) {
    const title = entryTitle(entry, index);
    const keys = entry.keys ?? [];
    const tokens = estimateEntryTokens(entry);
    const enabled = entry.enabled !== false;

    return (
        <Box
            sx={{
                alignItems: 'center',
                backgroundColor: selected ? 'rgba(20, 167, 108, 0.14)' : 'transparent',
                border: 1,
                borderColor: selected ? 'rgba(20, 167, 108, 0.45)' : 'transparent',
                borderRadius: 1.5,
                display: 'flex',
                gap: 0.25,
                mb: 0.25,
                minHeight: phone ? 58 : 50,
                px: phone ? 1 : 0.5,
                transition: 'background-color 120ms ease, border-color 120ms ease',
                '&:hover': { backgroundColor: selected ? 'rgba(20, 167, 108, 0.18)' : 'action.hover' },
            }}
        >
            {dragHandleProps && (
                <Tooltip title="Drag to reorder">
                    <IconButton
                        {...dragHandleProps}
                        aria-label={`Reorder ${title}`}
                        size="small"
                        sx={{ color: 'text.disabled', flexShrink: 0, '&:hover': { color: 'text.secondary' } }}
                    >
                        <DragHandle sx={{ fontSize: 16 }} />
                    </IconButton>
                </Tooltip>
            )}
            <ButtonBase
                onClick={() => onSelect(index)}
                sx={{
                    alignItems: 'center',
                    borderRadius: 1,
                    display: 'flex',
                    flex: 1,
                    gap: 0.75,
                    justifyContent: 'flex-start',
                    minWidth: 0,
                    p: 0.25,
                    textAlign: 'left',
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
                }}
            >
                <Box
                    aria-hidden="true"
                    sx={{
                        backgroundColor: enabled ? 'secondary.main' : 'text.disabled',
                        borderRadius: '50%',
                        flexShrink: 0,
                        height: 7,
                        width: 7,
                    }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap sx={{ fontSize: phone ? '0.88rem' : '0.82rem', fontWeight: 600, lineHeight: 1.3 }}>
                        {title}
                    </Typography>
                    <Typography
                        noWrap
                        sx={{
                            color: !enabled ? 'text.secondary' : keys.length === 0 ? 'warning.main' : 'text.secondary',
                            fontSize: phone ? '0.72rem' : '0.68rem',
                            lineHeight: 1.35,
                        }}
                        variant="caption"
                    >
                        {keys.length === 0 ? 'No keys' : `${keys.length} ${keys.length === 1 ? 'key' : 'keys'}`}
                        {!enabled ? ' · off' : ''}
                    </Typography>
                </Box>
                <Typography
                    sx={{
                        color: 'text.secondary',
                        flexShrink: 0,
                        fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace',
                        fontSize: '0.64rem',
                    }}
                    variant="caption"
                >
                    ~{tokens} tk
                </Typography>
            </ButtonBase>
            {isMobile && (
                <Stack direction="row" sx={{ flexShrink: 0 }}>
                    <IconButton
                        aria-label={`Move ${title} up`}
                        disabled={index === 0}
                        onClick={() => onMove(index, -1)}
                        size="small"
                    >
                        <ArrowUpward sx={{ fontSize: 15 }} />
                    </IconButton>
                    <IconButton
                        aria-label={`Move ${title} down`}
                        disabled={isLast}
                        onClick={() => onMove(index, 1)}
                        size="small"
                    >
                        <ArrowDownward sx={{ fontSize: 15 }} />
                    </IconButton>
                </Stack>
            )}
        </Box>
    );
}

export default function EntryOutline({
    entries,
    selectedIndex,
    isMobile,
    phone = false,
    onDuplicate,
    onMove,
    onReorder,
    onSelect,
    showDuplicate = false,
    sx,
}) {
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const scrollRef = useRef(null);
    const [scrollState, setScrollState] = useState({ up: false, down: false });

    const updateScrollState = useCallback(() => {
        const element = scrollRef.current;
        if (!element) return;
        const up = element.scrollTop > 4;
        const down = element.scrollTop + element.clientHeight < element.scrollHeight - 4;
        setScrollState((current) => (current.up === up && current.down === down ? current : { up, down }));
    }, []);

    useEffect(() => {
        updateScrollState();
        const element = scrollRef.current;
        if (!element) return undefined;

        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateScrollState);
        observer?.observe(element);
        if (element.firstElementChild) observer?.observe(element.firstElementChild);
        window.addEventListener('resize', updateScrollState);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', updateScrollState);
        };
    }, [updateScrollState]);

    const scrollByPage = () => {
        const element = scrollRef.current;
        if (!element) return;
        element.scrollBy({ behavior: 'smooth', top: element.clientHeight * 0.8 });
    };

    const scrollToTop = () => {
        scrollRef.current?.scrollTo({ behavior: 'smooth', top: 0 });
    };

    const filtered = useMemo(() => {
        const value = query.trim().toLowerCase();
        return entries
            .map((entry, index) => ({ entry, index }))
            .filter(({ entry }) => {
                if (filter === 'on' && entry.enabled === false) return false;
                if (filter === 'off' && entry.enabled !== false) return false;
                if (filter === 'regex' && !entry.use_regex) return false;
                if (!value) return true;
                return [
                    entry.name,
                    entry.comment,
                    ...(entry.keys ?? []),
                    ...(entry.secondary_keys ?? []),
                    entry.content,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase()
                    .includes(value);
            });
    }, [entries, filter, query]);

    useEffect(() => {
        updateScrollState();
    }, [filtered.length, updateScrollState]);

    const canReorder = !isMobile && query.trim() === '' && filtered.length === entries.length;

    const rows = filtered.map(({ entry, index }) => (
        <EntryRow
            entry={entry}
            index={index}
            isLast={index === entries.length - 1}
            isMobile={isMobile}
            phone={phone}
            key={`entry-row-${index}`}
            onMove={onMove}
            onSelect={onSelect}
            selected={selectedIndex === index}
        />
    ));

    return (
        <Surface
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                minHeight: 0,
                p: 0,
                ...(phone ? { bgcolor: 'transparent', border: 0, borderRadius: 0 } : {}),
                ...sx,
            }}
        >
            <Box sx={{ borderBottom: 1, borderColor: 'divider', p: phone ? 1.25 : 1.25 }}>
                {phone ? (
                    <>
                        <div className="m-search" style={{ marginBottom: 8 }}>
                            <SearchOutlined className="m-icon sm" aria-hidden="true" />
                            <input
                                aria-label="Search lorebook entries"
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder="Search entries…"
                                type="search"
                                value={query}
                            />
                        </div>
                        <div className="m-chipbar" style={{ paddingBottom: 0 }}>
                            {(() => {
                                const onCount = entries.filter((entry) => entry.enabled !== false).length;
                                const regexCount = entries.filter((entry) => entry.use_regex).length;
                                const chips = [
                                    { id: 'all', label: `All ${entries.length}` },
                                    { id: 'on', label: `On ${onCount}` },
                                    { id: 'off', label: `Off ${entries.length - onCount}` },
                                    ...(regexCount > 0 ? [{ id: 'regex', label: `Regex ${regexCount}` }] : []),
                                ];
                                return chips.map((chip) => (
                                    <button
                                        className={`m-chip${filter === chip.id ? ' on' : ''}`}
                                        key={chip.id}
                                        onClick={() => setFilter(chip.id)}
                                        type="button"
                                    >
                                        {chip.label}
                                    </button>
                                ));
                            })()}
                        </div>
                    </>
                ) : (
                    <>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                            <Box>
                                <Typography component="h3" sx={{ fontFamily: '"Space Grotesk Variable", "Space Grotesk", sans-serif', fontSize: '0.95rem', fontWeight: 600 }}>
                                    Entries
                                </Typography>
                                <Typography color="text.secondary" sx={{ fontSize: '0.68rem' }} variant="caption">
                                    {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                                    {query.trim() && ` · ${filtered.length} shown`}
                                </Typography>
                            </Box>
                            <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center' }}>
                                {scrollState.up && (
                                    <Tooltip title="Back to top">
                                        <IconButton aria-label="Back to top" onClick={scrollToTop} size="small">
                                            <KeyboardArrowUpRounded sx={{ fontSize: 18 }} />
                                        </IconButton>
                                    </Tooltip>
                                )}
                                {showDuplicate && (
                                    <Tooltip title="Duplicate the selected entry">
                                        <span>
                                            <IconButton
                                                aria-label="Duplicate the selected entry"
                                                disabled={entries.length === 0}
                                                onClick={onDuplicate}
                                                size="small"
                                            >
                                                <ContentCopyOutlined sx={{ fontSize: 17 }} />
                                            </IconButton>
                                        </span>
                                    </Tooltip>
                                )}
                            </Stack>
                        </Stack>
                        <TextField
                            fullWidth
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="Search entries…"
                            size="small"
                            slotProps={{
                                htmlInput: { 'aria-label': 'Search lorebook entries' },
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchOutlined sx={{ color: 'text.secondary', fontSize: 16 }} />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                            value={query}
                        />
                    </>
                )}
            </Box>

            <Box sx={{ display: 'flex', flex: 1, flexDirection: 'column', minHeight: 0, position: 'relative' }}>
                {!phone && scrollState.up && (
                    <Box
                        aria-hidden="true"
                        sx={{
                            background: 'linear-gradient(to bottom, #2F2F2F 0%, rgba(47, 47, 47, 0) 100%)',
                            height: 32,
                            left: 0,
                            pointerEvents: 'none',
                            position: 'absolute',
                            right: 0,
                            top: 0,
                            zIndex: 1,
                        }}
                    />
                )}
                <Box
                    onScroll={updateScrollState}
                    ref={scrollRef}
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        msOverflowStyle: 'none',
                        overflowY: 'auto',
                        p: 0.5,
                        pb: phone ? 1 : 5,
                        pt: phone ? 0.5 : 0.75,
                        scrollbarWidth: 'none',
                        '&::-webkit-scrollbar': { display: 'none' },
                    }}
                >
                    {entries.length === 0 ? (
                    <Box sx={{ p: 2, textAlign: 'center' }}>
                        <Typography color="text.secondary" variant="caption">
                            No entries yet. Add one to define keywords and the text they inject.
                        </Typography>
                    </Box>
                ) : filtered.length === 0 ? (
                    <Box sx={{ p: 2, textAlign: 'center' }}>
                        <Typography color="text.secondary" variant="caption">
                            Nothing matches “{query.trim()}”.
                        </Typography>
                    </Box>
                ) : canReorder ? (
                    <DragDropContext
                        onDragEnd={(result) => {
                            if (!result.destination || result.source.index === result.destination.index) return;
                            onReorder(result.source.index, result.destination.index);
                        }}
                    >
                        <Droppable droppableId="lorebook-entry-outline">
                            {(provided) => (
                                <Box ref={provided.innerRef} {...provided.droppableProps}>
                                    {filtered.map(({ entry, index }) => (
                                        <Draggable draggableId={`outline-entry-${index}`} index={index} key={`outline-entry-${index}`}>
                                            {(dragProvided) => (
                                                <Box
                                                    ref={dragProvided.innerRef}
                                                    {...dragProvided.draggableProps}
                                                    style={dragProvided.draggableProps.style}
                                                >
                                                    <EntryRow
                                                        dragHandleProps={dragProvided.dragHandleProps}
                                                        entry={entry}
                                                        index={index}
                                                        isLast={index === entries.length - 1}
                                                        isMobile={false}
                                                        onMove={onMove}
                                                        onSelect={onSelect}
                                                        selected={selectedIndex === index}
                                                    />
                                                </Box>
                                            )}
                                        </Draggable>
                                    ))}
                                    {provided.placeholder}
                                </Box>
                            )}
                        </Droppable>
                    </DragDropContext>
                    ) : (
                        rows
                    )}
                </Box>
                {!phone && scrollState.down && (
                    <Box
                        aria-hidden="true"
                        sx={{
                            background: 'linear-gradient(to top, #2F2F2F 0%, rgba(47, 47, 47, 0) 100%)',
                            bottom: 0,
                            height: 40,
                            left: 0,
                            pointerEvents: 'none',
                            position: 'absolute',
                            right: 0,
                            zIndex: 1,
                        }}
                    />
                )}
                {!phone && scrollState.down && (
                    <Tooltip title="More entries">
                        <IconButton
                            aria-label="Scroll entries down"
                            onClick={scrollByPage}
                            size="small"
                            sx={{
                                backgroundColor: 'background.paper',
                                border: 1,
                                borderColor: 'divider',
                                bottom: 7,
                                boxShadow: 1,
                                height: 30,
                                left: '50%',
                                position: 'absolute',
                                transform: 'translateX(-50%)',
                                width: 30,
                                zIndex: 2,
                                '&:hover': { backgroundColor: 'action.hover', color: 'primary.main' },
                            }}
                        >
                            <KeyboardArrowDownRounded sx={{ fontSize: 20 }} />
                        </IconButton>
                    </Tooltip>
                )}
            </Box>

            {!isMobile && (
                <Box sx={{ borderTop: 1, borderColor: 'divider', p: 0.75 }}>
                    <Typography color="text.disabled" sx={{ fontSize: '0.66rem', textAlign: 'center' }} variant="caption">
                        Drag to reorder · IDs renumber
                    </Typography>
                </Box>
            )}
        </Surface>
    );
}
