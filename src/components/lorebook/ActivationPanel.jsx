import {
    Alert,
    Box,
    Button,
    Chip,
    Divider,
    LinearProgress,
    MenuItem,
    Select,
    Stack,
    Switch,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from '@mui/material';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import CodeOutlined from '@mui/icons-material/CodeOutlined';
import SearchOutlined from '@mui/icons-material/SearchOutlined';

import DeferredTextInput from '../fields/DeferredTextInput';
import FieldLabel from '../fields/FieldLabel';
import KeyChipInput from './KeyChipInput';
import TriStateSwitch from './TriStateSwitch';
import {
    countKeyCollisions,
    describeMode,
    detectEntryMode,
    estimateEntryTokens,
} from './entryModel';

function SwitchRow({ label, description, helpKey, checked, onChange, last = false }) {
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
            <Switch
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                size="small"
                slotProps={{ input: { 'aria-label': label } }}
            />
        </Box>
    );
}

function InlineSelect({ value, onChange, ariaLabel, children, minWidth = 54 }) {
    return (
        <Select
            aria-label={ariaLabel}
            disableUnderline
            onChange={(event) => onChange(event.target.value)}
            value={value}
            variant="standard"
            sx={{
                color: 'primary.main',
                display: 'inline-flex',
                fontFamily: 'inherit',
                fontSize: '0.82rem',
                fontWeight: 700,
                minWidth,
                mx: 0.5,
                verticalAlign: 'baseline',
                '& .MuiSelect-select': { py: 0.15, pr: 2.25 },
                '& .MuiSelect-icon': { color: 'text.secondary', right: 0, width: 18 },
            }}
        >
            {children}
        </Select>
    );
}

function SentenceChips({ keys, tone = 'primary', max = 3 }) {
    if (!keys || keys.length === 0) return null;
    return (
        <>
            {keys.slice(0, max).map((key) => (
                <Chip
                    key={key}
                    label={key}
                    size="small"
                    sx={{
                        backgroundColor: tone === 'secondary' ? 'rgba(20, 167, 108, 0.12)' : 'rgba(255, 228, 0, 0.08)',
                        border: '1px solid',
                        borderColor: tone === 'secondary' ? 'rgba(20, 167, 108, 0.38)' : 'rgba(255, 228, 0, 0.24)',
                        fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace',
                        fontSize: '0.68rem',
                        height: 22,
                        maxWidth: 150,
                        mx: 0.25,
                        verticalAlign: 'middle',
                        '& .MuiChip-label': { overflow: 'hidden', textOverflow: 'ellipsis' },
                    }}
                />
            ))}
            {keys.length > max && (
                <Chip
                    label={`+${keys.length - max}`}
                    size="small"
                    sx={{
                        backgroundColor: 'action.hover',
                        border: '1px solid',
                        borderColor: 'divider',
                        fontSize: '0.68rem',
                        height: 22,
                        mx: 0.25,
                        verticalAlign: 'middle',
                    }}
                />
            )}
        </>
    );
}

function PositionPhrase({ entry, onChange }) {
    return (
        <InlineSelect
            ariaLabel="Insertion point"
            minWidth={190}
            onChange={(value) => onChange(value || undefined)}
            value={entry.position ?? ''}
        >
            <MenuItem value="before_char">before the character description</MenuItem>
            <MenuItem value="after_char">after the character description</MenuItem>
            <MenuItem value="">at the default position</MenuItem>
        </InlineSelect>
    );
}

export default function ActivationPanel({
    entry,
    index,
    entries,
    book,
    onBookSettingChange,
    onFieldChange,
    onKeysChange,
    onModeChange,
    onOpenBookSettings,
    sx,
}) {
    const mode = detectEntryMode(entry);
    const regex = Boolean(entry.use_regex);
    const selective = Boolean(entry.selective);
    const secondary = entry.secondary_keys ?? [];
    const keys = entry.keys ?? [];
    const tokens = estimateEntryTokens(entry);
    const budget = Number(book?.token_budget) || 0;
    const collisions = countKeyCollisions(entries, entry);
    const scanDepth = Number(book?.scan_depth) || null;

    const sentence = (() => {
        if (mode === 'custom') {
            return (
                <>
                    <b>Custom activation.</b> Always active and regex keys are both enabled. Pick a preset above,
                    or adjust the raw flags below.
                </>
            );
        }

        if (mode === 'always') {
            return (
                <>
                    <b>Always</b> insert this entry{' '}
                    <PositionPhrase entry={entry} onChange={(value) => onFieldChange('position', value)} />, regardless of
                    the chat.
                </>
            );
        }

        const trigger = mode === 'regex' ? (
            <>When any <b>pattern</b> matches: <SentenceChips keys={keys} /></>
        ) : keys.length === 0 ? (
            <><b>Never fires</b> until you add a primary key.</>
        ) : (
            <>When <b>any</b> of <SentenceChips keys={keys} /> appears</>
        );

        if (mode === 'keys' && keys.length === 0) {
            return trigger;
        }

        return (
            <>
                {trigger}
                {mode !== 'regex' && (
                    <>
                        {' '}in the last{' '}
                        {scanDepth ? (
                            <InlineSelect
                                ariaLabel="Scan depth"
                                minWidth={36}
                                onChange={(value) => onBookSettingChange('scan_depth', value)}
                                value={String(scanDepth)}
                            >
                                {[2, 4, 6, 8, 12, scanDepth]
                                    .filter((value, valueIndex, list) => list.indexOf(value) === valueIndex)
                                    .sort((a, b) => a - b)
                                    .map((value) => (
                                        <MenuItem key={value} value={String(value)}>{value}</MenuItem>
                                    ))}
                            </InlineSelect>
                        ) : (
                            <Button
                                onClick={onOpenBookSettings}
                                size="small"
                                sx={{ fontSize: '0.72rem', minHeight: 24, px: 0.5, textTransform: 'none' }}
                            >
                                recent
                            </Button>
                        )}{' '}
                        messages
                    </>
                )}
                {selective && (
                    secondary.length > 0 ? (
                        <>
                            {' '}and one of <SentenceChips keys={secondary} tone="secondary" /> also appears
                        </>
                    ) : (
                        <>{' '}and a secondary key must also appear (none set yet)</>
                    )
                )}
                {' '}→ insert <PositionPhrase entry={entry} onChange={(value) => onFieldChange('position', value)} />.
            </>
        );
    })();

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, ...sx }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Box>
                    <Typography component="h3" sx={{ fontFamily: '"Space Grotesk Variable", "Space Grotesk", sans-serif', fontSize: '1rem', fontWeight: 600 }}>
                        Activation
                    </Typography>
                    <Typography color="text.secondary" sx={{ fontSize: '0.72rem' }} variant="caption">
                        {describeMode(entry)}
                    </Typography>
                </Box>
                {mode === 'custom' && <Chip color="warning" label="Custom" size="small" variant="outlined" />}
            </Stack>

            <ToggleButtonGroup
                exclusive
                fullWidth
                onChange={(_event, value) => {
                    if (value) onModeChange(value);
                }}
                size="small"
                value={mode === 'custom' ? null : mode}
                sx={{
                    backgroundColor: 'background.default',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1.5,
                    gap: 0.25,
                    p: 0.25,
                    '& .MuiToggleButton-root': {
                        border: 0,
                        borderRadius: 1,
                        color: 'text.secondary',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        gap: 0.5,
                        minHeight: 30,
                        px: 0.75,
                        textTransform: 'none',
                        '&.Mui-selected': {
                            backgroundColor: 'action.selected',
                            color: 'text.primary',
                        },
                    },
                }}
            >
                <ToggleButton value="keys"><SearchOutlined sx={{ fontSize: 14 }} /> Keywords</ToggleButton>
                <ToggleButton value="always"><BoltOutlined sx={{ fontSize: 14 }} /> Always</ToggleButton>
                <ToggleButton value="regex"><CodeOutlined sx={{ fontSize: 14 }} /> Regex</ToggleButton>
            </ToggleButtonGroup>

            {mode === 'custom' && (
                <Alert severity="warning" variant="outlined" sx={{ py: 0.25, '& .MuiAlert-message': { fontSize: '0.75rem' } }}>
                    This entry combines always-on and regex. Choose a preset or keep the raw flags.
                </Alert>
            )}

            <Box
                sx={{
                    backgroundColor: 'background.default',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    color: 'text.secondary',
                    fontSize: '0.82rem',
                    lineHeight: 2.05,
                    p: 1.25,
                }}
            >
                {sentence}
            </Box>

            {mode === 'custom' && (
                <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, px: 1.25, py: 0.5 }}>
                    <SwitchRow
                        checked={Boolean(entry.constant)}
                        description="Inject every turn, even without a key."
                        helpKey="character_book.entry.constant"
                        label="Always active"
                        onChange={(value) => onFieldChange('constant', value)}
                    />
                    <SwitchRow
                        checked={regex}
                        description="Interpret every key as a regular expression."
                        helpKey="character_book.entry.use_regex"
                        label="Regex keys"
                        last
                        onChange={(value) => onFieldChange('use_regex', value)}
                    />
                </Box>
            )}

            <Box>
                <KeyChipInput
                    help={regex ? 'One pattern per line. Commas are preserved inside a pattern.' : 'Paste a comma or newline separated list. Duplicates are removed.'}
                    label={regex ? 'Patterns' : 'Primary keys'}
                    onChange={(next) => onKeysChange('keys', next)}
                    placeholder={regex ? 'Add pattern…' : 'Add key…'}
                    regex={regex}
                    value={keys}
                />
                {mode === 'always' && (
                    <Typography color="text.secondary" sx={{ fontSize: '0.7rem', lineHeight: 1.45, mt: 0.5 }} variant="caption">
                        Keys are kept but ignored while Always is on.
                    </Typography>
                )}
            </Box>

            {mode !== 'always' && mode !== 'custom' && (
                <Box>
                    <TriStateSwitch
                        description="Also require at least one secondary key before the entry fires."
                        helpKey="character_book.entry.selective"
                        label="Require a secondary key"
                        onChange={(value) => onFieldChange('selective', value)}
                        value={entry.selective}
                    />
                    {selective && (
                        <Box sx={{ mt: 1.25 }}>
                            <KeyChipInput
                                help={secondary.length === 0 ? 'Selective is on, but no secondary keys are set yet.' : 'At least one of these must also match.'}
                                label="Secondary keys"
                                onChange={(next) => onKeysChange('secondary_keys', next)}
                                placeholder="Add secondary key…"
                                tone="secondary"
                                value={secondary}
                            />
                        </Box>
                    )}
                </Box>
            )}

            <Divider />

            <Box>
                <Typography
                    component="div"
                    sx={{ color: 'text.secondary', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', mb: 0.5, textTransform: 'uppercase' }}
                >
                    Behaviour
                </Typography>
                <TriStateSwitch
                    description="Keys must match letter case."
                    helpKey="character_book.entry.case_sensitive"
                    label="Case sensitive"
                    onChange={(value) => onFieldChange('case_sensitive', value)}
                    value={entry.case_sensitive}
                />
                <SwitchRow
                    checked={entry.enabled !== false}
                    description="Turn off without deleting the entry."
                    helpKey="character_book.entry.enabled"
                    label="Enabled"
                    last
                    onChange={(value) => onFieldChange('enabled', value)}
                />
            </Box>

            <Divider />

            <Box>
                <Typography
                    component="div"
                    sx={{ color: 'text.secondary', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', mb: 1, textTransform: 'uppercase' }}
                >
                    Ordering
                </Typography>
                <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr' }}>
                    <DeferredTextInput
                        helpKey="character_book.entry.insertion_order"
                        id={`entry-${index}-insertion-order`}
                        label="Insertion order"
                        onCommit={(value) => onFieldChange('insertion_order', value)}
                        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                        type="number"
                        value={entry.insertion_order ?? ''}
                    />
                    <DeferredTextInput
                        helpKey="character_book.entry.priority"
                        id={`entry-${index}-priority`}
                        label="Priority"
                        onCommit={(value) => onFieldChange('priority', value)}
                        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                        type="number"
                        value={entry.priority ?? ''}
                    />
                </Box>
                <Typography color="text.secondary" sx={{ fontSize: '0.7rem', lineHeight: 1.45, mt: 0.5 }} variant="caption">
                    Lower insertion order goes earlier. Higher priority is kept longer when the budget is tight.
                </Typography>
            </Box>

            <Box
                sx={{
                    backgroundColor: 'background.default',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    p: 1.25,
                }}
            >
                <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <Typography color="text.secondary" sx={{ fontSize: '0.72rem' }} variant="caption">
                        Estimated cost
                    </Typography>
                    <Typography sx={{ fontFamily: '"JetBrains Mono Variable", "JetBrains Mono", monospace', fontSize: '0.78rem' }}>
                        ~{tokens} {budget > 0 ? `/ ${budget.toLocaleString()}` : 'tokens'}
                    </Typography>
                </Stack>
                {budget > 0 && (
                    <LinearProgress
                        aria-label="Estimated share of the lorebook token budget"
                        color={tokens > budget ? 'error' : 'secondary'}
                        sx={{ backgroundColor: 'action.hover', borderRadius: 2, height: 4, mt: 0.75 }}
                        value={Math.min(100, Math.round((tokens / budget) * 100))}
                        variant="determinate"
                    />
                )}
                <Typography color="text.secondary" sx={{ fontSize: '0.7rem', lineHeight: 1.45, mt: 0.5 }} variant="caption">
                    Rough estimate from character count; the frontend tokenizer is authoritative.
                </Typography>
                {collisions > 0 && (
                    <Typography color="warning.main" sx={{ fontSize: '0.72rem', lineHeight: 1.45, mt: 0.5 }} variant="caption">
                        {collisions === 1
                            ? 'A primary key is also used by 1 other entry.'
                            : `Primary keys are also used by ${collisions} other entries.`}
                    </Typography>
                )}
            </Box>
        </Box>
    );
}
