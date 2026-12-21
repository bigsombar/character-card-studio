import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
    Add,
    MoreHoriz,
    ArrowBack,
    ArrowDownward,
    ArrowUpward,
    Check,
    CleaningServicesOutlined,
    Close,
    ContentCopyOutlined,
    DataObjectOutlined,
    DeleteOutlineOutlined,
    ExpandMore,
    FindReplaceOutlined,
    InfoOutlined,
    IosShareOutlined,
    KeyboardDoubleArrowUp,
    LinkOutlined,
    PhotoCameraOutlined,
    RestartAltOutlined,
    WarningAmber,
} from '@mui/icons-material';

import exampleAvatar from '../assets/example_avatar.png';
import useAssetUrl from '../hooks/useAssetUrl';
import { useCardStore } from '../context/cardStoreContext';
import { useExport } from '../context/ExportContext';
import { useNotifications } from '../context/NotificationContext';
import { useNavigationGuard } from '../app/NavigationGuardContext';
import { collectRemoteMedia } from '../assets/remoteMedia';
import { createExportSnapshot } from '../png/cardPng';
import normalizeImportedCard from '../spec/normalizeImportedCard';
import validateCardV3 from '../spec/validateCardV3';
import removeEmphasisMarkup from '../utils/emphasis';
import { copyText } from '../utils/clipboard';
import lazyWithRetry from '../utils/lazyWithRetry';
import ConfirmActionDialog from '../components/dialogs/ConfirmActionDialog';
import MobileFieldEditor from './MobileFieldEditor';
import useBackClose from './useBackClose';
import useModalFocus from './useModalFocus';
import {
    Empty,
    Group,
    ListRow,
    Panel,
    Row,
    SectionIcon,
    TagRow,
    estimateTokens,
    previewText,
} from './MobilePrimitives';

// Surfaces that are only reachable from their own tab or a nested overlay. Keeping them
// out of the static graph stops the first mobile screen from pulling the lorebook, dnd,
// assets and media panels (~300 kB) before the user asks for them.
const AssetsPanel = lazyWithRetry(() => import('../components/assets/AssetsPanel'), 'AssetsPanel');
const JsonObjectField = lazyWithRetry(() => import('../components/fields/JsonObjectField'), 'JsonObjectField');
const LinkedMediaPanel = lazyWithRetry(() => import('../components/linkedMedia/LinkedMediaPanel'), 'LinkedMediaPanel');
const LorebookSectionImpl = lazyWithRetry(() => import('../sections/LorebookSection'), 'LorebookSection');
const ValidationPanel = lazyWithRetry(() => import('../components/feedback/ValidationPanel'), 'ValidationPanel');

function SectionLoading() {
    return (
        <div className="m-explain" role="status" style={{ fontSize: 12, padding: '24px 4px' }}>
            Loading…
        </div>
    );
}

const LANG_LABELS = {
    en: 'English', ru: 'Русский', ja: '日本語', zh: '中文', de: 'Deutsch',
    fr: 'Français', es: 'Español', pt: 'Português', ko: '한국어',
};

const LANG_SUGGESTIONS = ['en', 'ru', 'ja', 'zh', 'de', 'fr', 'es', 'pt', 'ko'];

function formatDate(seconds) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 'Not set';
    return new Date(seconds * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function ModalPanel({ className = 'm-sheet', label, onClose, children }) {
    const panelRef = useRef(null);
    useBackClose(true, onClose);
    useModalFocus(panelRef);
    return (
        <div className={className} ref={panelRef} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
            {children}
        </div>
    );
}

function Overlay({ title, crumb, onClose, children, footer }) {
    useBackClose(true, onClose);
    const sheetRef = useRef(null);
    useModalFocus(sheetRef);
    return (
        <div className="m-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
            <header className="m-sheet-head">
                <button className="m-iconbtn" onClick={onClose} aria-label="Back">
                    <ArrowBack className="m-icon" />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 style={{ fontSize: 18 }}>{title}</h2>
                    {crumb && <div className="m-crumb">{crumb}</div>}
                </div>
                <button className="m-iconbtn" onClick={onClose} aria-label="Close">
                    <Close className="m-icon" />
                </button>
            </header>
            <div className="m-sheet-body">{children}</div>
            {footer}
        </div>
    );
}

function ActionSheet({ title, children, onClose }) {
    useBackClose(true, onClose);
    const sheetRef = useRef(null);
    useModalFocus(sheetRef);
    return (
        <>
            <div className="m-scrim" onClick={onClose} />
            <div className="m-sheet bottom" ref={sheetRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
                <header className="m-sheet-head">
                    <h2 style={{ fontSize: 17 }}>{title}</h2>
                    <button className="m-iconbtn" onClick={onClose} aria-label="Close">
                        <Close className="m-icon" />
                    </button>
                </header>
                <div className="m-sheet-body">{children}</div>
            </div>
        </>
    );
}

function useMainPortrait() {
    const { cardData } = useCardStore();
    const icon = (cardData?.data?.assets ?? []).find((asset) => asset.type === 'icon' && asset.name === 'main');
    const { url } = useAssetUrl(icon?.uri);
    return url || exampleAvatar;
}

/* ------------------------------------------------------------------ */
/* Character                                                           */
/* ------------------------------------------------------------------ */

export function CharacterSection({ onChooseFile, onOpenPortrait, onSectionChange }) {
    const { cardData, patchCardData } = useCardStore();
    const data = cardData.data;
    const portrait = useMainPortrait();
    const [edit, setEdit] = useState(null);

    const openField = (key, title, multiline = true) => setEdit({
        key,
        multiline,
        title,
        value: data[key] ?? '',
    });

    const commit = (value) => {
        if (!edit) return;
        patchCardData({ [edit.key]: value });
    };

    const alternates = data.alternate_greetings?.length ?? 0;
    const groups = data.group_only_greetings?.length ?? 0;

    return (
        <>
            {!data.name && (
                <div className="m-notice" style={{ marginBottom: 8 }}>
                    <InfoOutlined className="m-icon sm" />
                    <span style={{ flex: 1 }}>Import a JSON, PNG or CHARX card, or start writing below.</span>
                    <button className="m-link" style={{ marginTop: 0 }} onClick={onChooseFile}>Import</button>
                </div>
            )}
            <div className="m-identity">
                <button className="m-avatar" onClick={onOpenPortrait} aria-label="Change portrait">
                    <img alt="" src={portrait} />
                </button>
                <div className="m-grow">
                    <div className="m-name">{data.name || 'Untitled character'}</div>
                    <div className="m-sub">
                        {data.creator ? `@${data.creator}` : 'No creator'} · v{data.character_version || '1.0'} · {data.character_book?.entries?.length ?? 0} entries
                    </div>
                    <TagRow tags={data.tags} max={3} />
                </div>
                <button className="m-iconbtn" onClick={onOpenPortrait} aria-label="Portrait options">
                    <PhotoCameraOutlined className="m-icon" />
                </button>
            </div>

            <div className="m-statline">
                <span><b>{data.character_book?.entries?.length ?? 0}</b> entries</span>
                <span className="sep" />
                <span><b>{data.assets?.length ?? 0}</b> assets</span>
                <span className="sep" />
                <span><b>{alternates}</b> greetings</span>
            </div>

            <Group label="Profile" count="6 fields">
                <Panel>
                    <Row title="Name" sub={data.name || 'Not set'} onClick={() => openField('name', 'Name', false)} />
                    <div className="m-field">
                        <div className="m-field-head">
                            <span>Description</span>
                            <span className="hint">{(data.description ?? '').length} chars</span>
                        </div>
                        <div className="m-well clamp6">{data.description || 'Not set yet.'}</div>
                        <button className="m-link" onClick={() => openField('description', 'Description')}>
                            <ExpandMore className="m-icon xs" /> Open full editor
                        </button>
                    </div>
                    <Row title="Personality" sub={previewText(data.personality, 140)} onClick={() => openField('personality', 'Personality')} />
                    <Row title="Scenario" sub={previewText(data.scenario, 140)} onClick={() => openField('scenario', 'Scenario')} />
                </Panel>
            </Group>

            <Group label="Opening" count={`${alternates} alternates`}>
                <Panel>
                    <Row
                        lead={{ icon: 'chat', node: <InfoOutlined className="m-icon sm" />, tone: 'yellow' }}
                        title="First message"
                        sub={previewText(data.first_mes, 150)}
                        meta={estimateTokens(data.first_mes) ? `${estimateTokens(data.first_mes)} tk` : undefined}
                        onClick={() => openField('first_mes', 'First message')}
                    />
                    <Row
                        title="Example dialogue"
                        sub={previewText(data.mes_example, 140)}
                        onClick={() => openField('mes_example', 'Example dialogue')}
                    />
                    <Row
                        lead={{ icon: 'chat', node: <SectionIcon value={1} />, tone: 'jade' }}
                        title="Alternate greetings"
                        sub={alternates === 0 ? 'No alternate openings yet' : `${alternates} alternate opening${alternates === 1 ? '' : 's'}`}
                        meta={String(alternates)}
                        onClick={() => onSectionChange(1)}
                    />
                    <Row
                        lead={{ icon: 'groups', node: <SectionIcon value={6} /> }}
                        title="Group-only greetings"
                        sub={groups === 0 ? 'Only used in group chats' : `${groups} opening${groups === 1 ? '' : 's'} for group chats`}
                        meta={String(groups)}
                        onClick={() => onSectionChange(6)}
                    />
                </Panel>
            </Group>

            {edit && (
                <MobileFieldEditor
                    multiline={edit.multiline}
                    onClose={() => setEdit(null)}
                    onCommit={commit}
                    placeholder={edit.title}
                    title={edit.title}
                    value={edit.value}
                />
            )}
        </>
    );
}

/* ------------------------------------------------------------------ */
/* Creator                                                             */
/* ------------------------------------------------------------------ */

export function CreatorSection() {
    const { cardData, patchCardData } = useCardStore();
    const data = cardData.data;
    const notes = data.creator_notes_multilingual ?? {};
    const [edit, setEdit] = useState(null);
    const [tagsEditor, setTagsEditor] = useState(false);
    const [language, setLanguage] = useState(null);

    const openField = (key, title, multiline = true) => setEdit({ key, title, value: data[key] ?? '', multiline });
    const commit = (value) => {
        if (!edit) return;
        patchCardData({ [edit.key]: value });
    };

    const addLanguage = () => {
        const code = LANG_SUGGESTIONS.find((candidate) => !Object.hasOwn(notes, candidate)) ?? '';
        setLanguage({ code, isNew: true, text: '' });
    };

    const saveLanguage = (code, text) => {
        const nextCode = code.trim().toLowerCase();
        if (!/^[a-z]{2}$/.test(nextCode)) return 'Use a two-letter ISO 639-1 code, for example “ru”.';
        if (language?.isNew && Object.hasOwn(notes, nextCode)) return 'That language is already in the list.';
        if (!language?.isNew && nextCode !== language?.code && Object.hasOwn(notes, nextCode)) {
            return 'Another language already uses that code.';
        }
        const next = { ...notes };
        if (!language?.isNew && language.code !== nextCode) delete next[language.code];
        next[nextCode] = text;
        patchCardData({ creator_notes_multilingual: next });
        setLanguage(null);
        return null;
    };

    const removeLanguage = (code) => {
        const next = { ...notes };
        delete next[code];
        patchCardData({ creator_notes_multilingual: Object.keys(next).length > 0 ? next : undefined });
        setLanguage(null);
    };

    const sourceItems = Array.isArray(data.source) ? data.source : (data.source ? [data.source] : []);

    return (
        <>
            <Group label="Identity">
                <Panel>
                    <Row title="Creator" sub={data.creator || 'Not set'} onClick={() => openField('creator', 'Creator', false)} />
                    <Row title="Character version" sub={data.character_version || 'Not set'} onClick={() => openField('character_version', 'Character version', false)} />
                    <Row title="Nickname" sub={data.nickname || 'Not set'} onClick={() => openField('nickname', 'Nickname', false)} />
                    <Row
                        title="Tags"
                        sub={data.tags?.length ? previewText(data.tags.join(', '), 72) : 'No tags'}
                        onClick={() => setTagsEditor(true)}
                    />
                </Panel>
            </Group>

            <Group count={`${(data.creator_notes ?? '').length} chars`} label="Creator notes">
                <Panel>
                    <div className="m-field">
                        <div className="m-well clamp4">{data.creator_notes || 'No creator notes yet.'}</div>
                        <button className="m-link" onClick={() => openField('creator_notes', 'Creator notes')}>
                            <ExpandMore className="m-icon xs" /> Open full editor
                        </button>
                    </div>
                </Panel>
            </Group>

            <Group label="Languages" count={Object.keys(notes).length}>
                <Panel>
                    {Object.entries(notes).map(([code, text]) => (
                        <Row
                            key={code}
                            title={`${LANG_LABELS[code] ?? code.toUpperCase()} · ${code}`}
                            sub={previewText(text, 100)}
                            onClick={() => setLanguage({ code, text, isNew: false })}
                        />
                    ))}
                    <Row
                        title="Add language"
                        sub="Localized creator notes fall back to English"
                        onClick={addLanguage}
                        chevron={false}
                        titleExtra={<Add className="m-icon sm" style={{ marginLeft: 'auto', color: 'var(--m-muted)' }} />}
                    />
                </Panel>
            </Group>

            <Group label="Provenance">
                <Panel>
                    <div className="m-kv">
                        <span className="k">Source</span>
                        <span className="v mono" style={{ maxWidth: '68%', textAlign: 'right' }}>
                            {sourceItems.length > 0 ? sourceItems.join('\n') : 'No source recorded'}
                        </span>
                    </div>
                    <div className="m-kv"><span className="k">Created</span><span className="v mono">{formatDate(data.creation_date)}</span></div>
                    <div className="m-kv"><span className="k">Modified</span><span className="v mono">{formatDate(data.modification_date)}</span></div>
                </Panel>
            </Group>

            {edit && (
                <MobileFieldEditor
                    multiline={edit.multiline}
                    onClose={() => setEdit(null)}
                    onCommit={commit}
                    title={edit.title}
                    value={edit.value}
                />
            )}

            {tagsEditor && (
                <MobileFieldEditor
                    countLabel={`${(data.tags ?? []).length} tags`}
                    multiline={false}
                    onClose={() => setTagsEditor(false)}
                    onCommit={(value) => patchCardData({
                        tags: value.split(',').map((tag) => tag.trim()).filter(Boolean),
                    })}
                    placeholder="mystery, ocean, slow burn"
                    title="Tags (comma separated)"
                    value={(data.tags ?? []).join(', ')}
                />
            )}

            {language && (
                <LanguageSheet
                    code={language.code}
                    isNew={language.isNew}
                    onClose={() => setLanguage(null)}
                    onDelete={() => removeLanguage(language.code)}
                    onSave={saveLanguage}
                    text={language.text}
                />
            )}
        </>
    );
}

function LanguageSheet({ code, text, isNew, onClose, onDelete, onSave }) {
    const [codeValue, setCodeValue] = useState(code);
    const [textValue, setTextValue] = useState(text);
    const [error, setError] = useState(null);

    return (
        <Overlay
            crumb={isNew ? 'New translation' : 'Creator notes translation'}
            footer={(
                <div className="m-editor-foot">
                    <div className="m-actions">
                        {!isNew && <button className="m-btn danger" onClick={onDelete}><DeleteOutlineOutlined className="m-icon sm" /> Remove</button>}
                        <button
                            className="m-btn primary"
                            onClick={() => {
                                const nextError = onSave(codeValue, textValue);
                                setError(nextError);
                            }}
                        >
                            <Check className="m-icon sm" /> Save
                        </button>
                    </div>
                </div>
            )}
            onClose={onClose}
            title={isNew ? 'Add language' : 'Edit language'}
        >
            <div className="m-form">
                <label>
                    Language code
                    <input
                        aria-label="Language code"
                        className="m-input code"
                        maxLength={2}
                        onChange={(event) => setCodeValue(event.target.value.toLowerCase())}
                        placeholder="ru"
                        value={codeValue}
                    />
                </label>
                <label>
                    Creator notes
                    <textarea
                        aria-label="Localized creator notes"
                        className="m-input"
                        onChange={(event) => setTextValue(event.target.value)}
                        placeholder="Localized creator notes…"
                        style={{ minHeight: '36vh', resize: 'vertical' }}
                        value={textValue}
                    />
                </label>
                {error && <div className="m-error">{error}</div>}
                <div className="m-hint">Use a lowercase ISO 639-1 code. Readers fall back to English, then to the main notes.</div>
            </div>
        </Overlay>
    );
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

export function PromptsSection() {
    const { cardData, patchCardData } = useCardStore();
    const data = cardData.data;
    const [edit, setEdit] = useState(null);

    const fields = [
        { key: 'system_prompt', title: 'System prompt', value: data.system_prompt },
        { key: 'post_history_instructions', title: 'Post-history instructions', value: data.post_history_instructions },
    ];

    return (
        <>
            <div className="m-notice" style={{ marginBottom: 4 }}>
                <InfoOutlined className="m-icon sm" />
                <span>Prompts are sent as plain text. Macros stay exactly as typed and are never executed by the editor.</span>
            </div>
            <Group label="Instructions">
                <Panel flush>
                    {fields.map((field) => (
                        <button className="m-promptcard" key={field.key} onClick={() => setEdit({ ...field })} style={{ width: '100%', textAlign: 'left' }}>
                            <div className="head">
                                <span className="t">{field.title}</span>
                                <span className="token">≈ {estimateTokens(field.value)} tk</span>
                            </div>
                            <pre className="m-code m-json-preview" style={{ maxHeight: 120 }}>{field.value || 'Not set.'}</pre>
                            <div className="tags">
                                {['{{char}}', '{{user}}', '*emphasis*'].map((tag) => <span className="m-tag" key={tag}>{tag}</span>)}
                            </div>
                        </button>
                    ))}
                </Panel>
            </Group>
            {edit && (
                <MobileFieldEditor
                    onClose={() => setEdit(null)}
                    onCommit={(value) => patchCardData({ [edit.key]: value })}
                    title={edit.title}
                    value={edit.value}
                />
            )}
        </>
    );
}

/* ------------------------------------------------------------------ */
/* Greetings / Groups                                                  */
/* ------------------------------------------------------------------ */

function GreetingList({ kind, onSectionChange }) {
    const { cardData, patchCardData } = useCardStore();
    const fieldKey = kind === 'group' ? 'group_only_greetings' : 'alternate_greetings';
    const items = cardData.data[fieldKey] ?? [];
    const [editIndex, setEditIndex] = useState(-1);
    const [actionsFor, setActionsFor] = useState(-1);
    const [pendingDelete, setPendingDelete] = useState(-1);
    const [pendingPromote, setPendingPromote] = useState(-1);

    const update = (next) => patchCardData({ [fieldKey]: next });

    const add = () => {
        update([...items, '']);
        setEditIndex(items.length);
    };

    const move = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= items.length) return;
        const next = [...items];
        const [moved] = next.splice(index, 1);
        next.splice(target, 0, moved);
        update(next);
        setActionsFor(-1);
    };

    const remove = () => {
        const next = [...items];
        next.splice(pendingDelete, 1);
        update(next);
        setPendingDelete(-1);
        setActionsFor(-1);
        if (editIndex === pendingDelete) setEditIndex(-1);
    };

    const promote = () => {
        const next = [...items];
        const [promoted] = next.splice(pendingPromote, 1);
        next.unshift(cardData.data.first_mes);
        patchCardData({
            first_mes: promoted,
            [fieldKey]: next,
        });
        setPendingPromote(-1);
        setActionsFor(-1);
    };

    const editValue = editIndex >= 0 ? items[editIndex] ?? '' : '';

    return (
        <>
            {kind === 'group' && (
                <div className="m-notice" style={{ marginBottom: 4 }}>
                    <InfoOutlined className="m-icon sm" />
                    <span>Group-only greetings never appear in one-to-one chats. Some frontends ignore them entirely.</span>
                </div>
            )}

            {kind !== 'group' && (
                <Group label="Opening message">
                    <Panel>
                        <Row
                            lead={{ node: <SectionIcon value={1} className="sm" />, tone: 'yellow' }}
                            title="First message"
                            sub={previewText(cardData.data.first_mes, 140)}
                            meta={`${estimateTokens(cardData.data.first_mes)} tk`}
                            onClick={() => setEditIndex(-2)}
                        />
                    </Panel>
                </Group>
            )}

            <Group label={kind === 'group' ? 'Group greetings' : 'Alternate greetings'} count={items.length}>
                <Panel>
                    {items.length === 0 && (
                        <Empty
                            actions={<button className="m-btn primary" onClick={add}><Add className="m-icon sm" /> Add greeting</button>}
                            icon={<SectionIcon value={kind === 'group' ? 6 : 1} className="sm" />}
                            title="No greetings yet"
                        >
                            {kind === 'group'
                                ? 'Add an opening that only appears when the card is in a group chat.'
                                : 'Add another opening scene for readers who want a different start.'}
                        </Empty>
                    )}
                    {items.map((text, index) => (
                        <ListRow
                            action={(
                                <button className="m-row-action" aria-label={`Actions for greeting ${index + 1}`} onClick={() => setActionsFor(index)}>
                                    <MoreHoriz className="m-icon sm" />
                                </button>
                            )}
                            index={index + 1}
                            key={`${fieldKey}-${index}`}
                            meta={`${estimateTokens(text)} tk`}
                            onClick={() => setEditIndex(index)}
                            sub={previewText(text, 120)}
                            title={text ? 'Opening' : 'Empty opening'}
                        />
                    ))}
                    {items.length > 0 && (
                        <button className="m-row" onClick={add} style={{ color: 'var(--m-muted)' }}>
                            <span className="m-lead" style={{ width: 28, height: 28, border: '1px dashed rgba(255,255,255,.18)', background: 'transparent' }}><Add className="m-icon xs" /></span>
                            <span className="m-grow"><span className="m-row-title" style={{ color: 'var(--m-muted)', fontWeight: 500 }}>{kind === 'group' ? 'Add group greeting' : 'Add greeting'}</span></span>
                        </button>
                    )}
                </Panel>
            </Group>

            <Group label="Also in this card">
                <Panel>
                    {kind === 'group' ? (
                        <Row
                            lead={{ node: <SectionIcon value={1} className="sm" />, tone: 'jade' }}
                            title="Solo greetings"
                            sub={`${cardData.data.alternate_greetings?.length ?? 0} alternate openings for one-to-one chats`}
                            meta={String(cardData.data.alternate_greetings?.length ?? 0)}
                            onClick={() => onSectionChange?.(1)}
                        />
                    ) : (
                        <Row
                            lead={{ node: <SectionIcon value={6} className="sm" />, tone: 'jade' }}
                            title="Group-only greetings"
                            sub={`${cardData.data.group_only_greetings?.length ?? 0} openings used in group chats`}
                            meta={String(cardData.data.group_only_greetings?.length ?? 0)}
                            onClick={() => onSectionChange?.(6)}
                        />
                    )}
                </Panel>
            </Group>

            {editIndex === -2 && (
                <MobileFieldEditor
                    countLabel="First message"
                    onClose={() => setEditIndex(-1)}
                    onCommit={(value) => patchCardData({ first_mes: value })}
                    title="First message"
                    value={cardData.data.first_mes ?? ''}
                />
            )}

            {editIndex >= 0 && (
                <MobileFieldEditor
                    countLabel={`${kind === 'group' ? 'Group greeting' : 'Alternate greeting'} ${editIndex + 1}`}
                    onClose={() => setEditIndex(-1)}
                    onCommit={(value) => {
                        const next = [...items];
                        next[editIndex] = value;
                        update(next);
                    }}
                    title={`${kind === 'group' ? 'Group greeting' : 'Greeting'} #${editIndex + 1}`}
                    value={editValue}
                />
            )}

            {actionsFor >= 0 && (
                <ActionSheet onClose={() => setActionsFor(-1)} title={`Greeting #${actionsFor + 1}`}>
                    <button className="m-actionrow" disabled={actionsFor === 0} onClick={() => move(actionsFor, -1)}>
                        <ArrowUpward className="m-icon sm" /> Move up
                    </button>
                    <button className="m-actionrow" disabled={actionsFor === items.length - 1} onClick={() => move(actionsFor, 1)}>
                        <ArrowDownward className="m-icon sm" /> Move down
                    </button>
                    {kind !== 'group' && (
                        <button className="m-actionrow" onClick={() => { setPendingPromote(actionsFor); setActionsFor(-1); }}>
                            <KeyboardDoubleArrowUp className="m-icon sm" /> Promote to first message
                        </button>
                    )}
                    <button className="m-actionrow danger" onClick={() => { setPendingDelete(actionsFor); setActionsFor(-1); }}>
                        <DeleteOutlineOutlined className="m-icon sm" /> Remove greeting
                    </button>
                </ActionSheet>
            )}

            <ConfirmActionDialog
                dialogContent={`${kind === 'group' ? 'Group greeting' : 'Greeting'} #${pendingDelete + 1} will be removed from the list. There is no undo.`}
                dialogTitle="Remove this greeting?"
                handleClose={() => setPendingDelete(-1)}
                handleConfirm={remove}
                open={pendingDelete >= 0}
            />
            <ConfirmActionDialog
                dialogContent={`Promote greeting #${pendingPromote + 1} to the first message? The current first message replaces it in the list.`}
                dialogTitle="Promote greeting?"
                handleClose={() => setPendingPromote(-1)}
                handleConfirm={promote}
                open={pendingPromote >= 0}
            />
        </>
    );
}

export function GreetingsSection({ onSectionChange }) {
    return <GreetingList kind="alternate" onSectionChange={onSectionChange} />;
}

export function GroupsSection({ onSectionChange }) {
    return <GreetingList kind="group" onSectionChange={onSectionChange} />;
}

/* ------------------------------------------------------------------ */
/* Lorebook / Assets wrappers                                          */
/* ------------------------------------------------------------------ */

export function LorebookSection(props) {
    return (
        <Suspense fallback={<SectionLoading />}>
            <LorebookSectionImpl phone {...props} />
        </Suspense>
    );
}

export function AssetsSection() {
    return (
        <Suspense fallback={<SectionLoading />}>
            <AssetsPanel phone />
        </Suspense>
    );
}

/* ------------------------------------------------------------------ */
/* Tools                                                               */
/* ------------------------------------------------------------------ */

export function ToolsSection({ onSectionChange }) {
    const { cardData, patchCardData } = useCardStore();
    const { notify } = useNotifications();
    const { openExportDialog } = useExport();
    const [linkedOpen, setLinkedOpen] = useState(false);
    const [confirmEmphasis, setConfirmEmphasis] = useState(false);
    const [findOpen, setFindOpen] = useState(false);
    const [find, setFind] = useState('');
    const [replace, setReplace] = useState('');
    const [pendingReplace, setPendingReplace] = useState(null);

    const remoteCount = useMemo(() => collectRemoteMedia(cardData).length, [cardData]);

    const stripEmphasis = () => {
        patchCardData((previous) => {
            const data = previous.data;
            return {
                first_mes: removeEmphasisMarkup(data.first_mes),
                mes_example: removeEmphasisMarkup(data.mes_example),
                alternate_greetings: data.alternate_greetings.map(removeEmphasisMarkup),
                group_only_greetings: data.group_only_greetings.map(removeEmphasisMarkup),
            };
        });
        setConfirmEmphasis(false);
        notify({
            title: 'Emphasis markup removed',
            severity: 'success',
            message: 'Message and greeting fields were cleaned.',
        });
    };

    const requestReplace = () => {
        if (!find.trim()) {
            notify({ title: 'Nothing to find', severity: 'warning', message: 'Enter text to find and replace.' });
            return;
        }
        setPendingReplace([find, replace]);
    };

    const applyReplace = () => {
        if (!pendingReplace) return;
        const [findText, replacementText] = pendingReplace;
        patchCardData((previous) => {
            const data = previous.data;
            return {
                description: data.description.replaceAll(findText, replacementText),
                personality: data.personality.replaceAll(findText, replacementText),
                scenario: data.scenario.replaceAll(findText, replacementText),
                first_mes: data.first_mes.replaceAll(findText, replacementText),
                mes_example: data.mes_example.replaceAll(findText, replacementText),
                alternate_greetings: data.alternate_greetings.map((greeting) => greeting.replaceAll(findText, replacementText)),
                group_only_greetings: data.group_only_greetings.map((greeting) => greeting.replaceAll(findText, replacementText)),
            };
        });
        setPendingReplace(null);
        setFindOpen(false);
        notify({ title: 'Text replaced', severity: 'success', message: 'The replacement was applied to all text fields.' });
    };

    return (
        <>
            <Group label="Card utilities">
                <Panel>
                    <Row
                        lead={{ node: <LinkOutlined className="m-icon sm" />, tone: 'jade' }}
                        title="Linked media"
                        sub="Download images and audio linked from card text, then embed them"
                        meta={remoteCount ? `${remoteCount} links` : '0 links'}
                        onClick={() => setLinkedOpen(true)}
                    />
                    <Row
                        lead={{ node: <CleaningServicesOutlined className="m-icon sm" />, tone: 'yellow' }}
                        title="Remove emphasis markup"
                        sub="Strip paired * and ** markers from every message and greeting"
                        meta="Run"
                        onClick={() => setConfirmEmphasis(true)}
                    />
                    <Row
                        lead={{ node: <FindReplaceOutlined className="m-icon sm" /> }}
                        title="Find and replace"
                        sub="Replace text across description, personality, greetings and entries"
                        onClick={() => setFindOpen(true)}
                    />
                </Panel>
            </Group>

            <Group label="Data">
                <Panel>
                    <Row
                        lead={{ node: <SectionIcon value={8} className="sm" /> }}
                        title="Advanced JSON"
                        sub="Raw card JSON, extensions and validation"
                        meta="Open"
                        onClick={() => onSectionChange?.(8)}
                    />
                    <Row
                        lead={{ node: <IosShareOutlined className="m-icon sm" /> }}
                        title="Export card"
                        sub="CHARX, V3 JSON or V3 PNG"
                        onClick={() => openExportDialog()}
                    />
                    <Row
                        lead={{ node: <DataObjectOutlined className="m-icon sm" /> }}
                        title="Copy raw JSON"
                        sub="Put the complete current card on the clipboard"
                        onClick={async () => {
                            try {
                                await copyText(JSON.stringify(cardData, null, 2));
                                notify({ title: 'JSON copied', severity: 'success', message: 'The current card JSON is on the clipboard.' });
                            } catch (error) {
                                notify({ title: 'Copy failed', severity: 'error', message: error.message });
                            }
                        }}
                    />
                </Panel>
            </Group>

            <div className="m-explain">
                Bulk actions change the card in place. A confirmation is shown before anything destructive; every change autosaves.
            </div>

            {linkedOpen && (
                <ModalPanel className="m-sheet" label="Linked media" onClose={() => setLinkedOpen(false)}>
                    <header className="m-sheet-head">
                        <h2>Linked media</h2>
                        <button className="m-iconbtn" onClick={() => setLinkedOpen(false)} aria-label="Close">
                            <Close className="m-icon" />
                        </button>
                    </header>
                    <div className="m-sheet-body" style={{ paddingLeft: 12, paddingRight: 12 }}>
                        <Suspense fallback={<SectionLoading />}>
                            <LinkedMediaPanel compact />
                        </Suspense>
                    </div>
                </ModalPanel>
            )}

            {findOpen && (
                <ModalPanel className="m-editor" label="Find and replace" onClose={() => setFindOpen(false)}>
                    <header className="m-sheet-head">
                        <button className="m-iconbtn" onClick={() => setFindOpen(false)} aria-label="Back">
                            <ArrowBack className="m-icon" />
                        </button>
                        <h2 style={{ fontSize: 18 }}>Find and replace</h2>
                    </header>
                    <div className="m-editor-body">
                        <div className="m-form">
                            <label>Find text<input className="m-input" onChange={(event) => setFind(event.target.value)} value={find} /></label>
                            <label>Replacement<input className="m-input" onChange={(event) => setReplace(event.target.value)} value={replace} /></label>
                            <div className="m-explain">Literal replacement across description, personality, scenario and every greeting. No regex and no undo.</div>
                        </div>
                    </div>
                    <div className="m-editor-foot">
                        <button className="m-btn primary" onClick={requestReplace}>Find and replace</button>
                    </div>
                </ModalPanel>
            )}

            <ConfirmActionDialog
                dialogContent="Paired emphasis markers will be removed from the first message, examples and every greeting. There is no undo."
                dialogTitle="Remove emphasis markup?"
                handleClose={() => setConfirmEmphasis(false)}
                handleConfirm={stripEmphasis}
                open={confirmEmphasis}
            />
            <ConfirmActionDialog
                dialogContent={pendingReplace ? `Replace every occurrence of "${pendingReplace[0]}" in all text fields? There is no undo.` : ''}
                dialogTitle="Apply find and replace?"
                handleClose={() => setPendingReplace(null)}
                handleConfirm={applyReplace}
                open={Boolean(pendingReplace)}
            />
        </>
    );
}

/* ------------------------------------------------------------------ */
/* Advanced                                                            */
/* ------------------------------------------------------------------ */

export function AdvancedSection({ onApplyCard }) {
    const { cardData, patchCardData, setCardData } = useCardStore();
    const { notify } = useNotifications();
    const { registerGuard } = useNavigationGuard();
    const [rawOpen, setRawOpen] = useState(false);
    const [rawText, setRawText] = useState('');
    const [rawError, setRawError] = useState(null);
    const [confirmRawClose, setConfirmRawClose] = useState(false);
    const [extensionsOpen, setExtensionsOpen] = useState(false);
    const [validationOpen, setValidationOpen] = useState(false);
    const validation = useMemo(() => validateCardV3(createExportSnapshot(cardData)), [cardData]);
    const serialized = useMemo(() => JSON.stringify(cardData, null, 2), [cardData]);
    const rawDirty = rawOpen && rawText !== serialized;

    const closeRawSheet = () => {
        setConfirmRawClose(false);
        setRawOpen(false);
        setRawError(null);
    };

    const requestRawClose = () => {
        if (rawText !== serialized) {
            setConfirmRawClose(true);
            return false;
        }
        closeRawSheet();
        return true;
    };

    useEffect(() => {
        if (!rawDirty) return undefined;
        return registerGuard(() => ({
            title: 'Discard unapplied JSON changes?',
            message: 'The raw JSON in this editor has not been applied. Leaving will discard those changes; the card itself is unchanged.',
            confirmLabel: 'Discard changes',
            discard: closeRawSheet,
        }));
    }, [rawDirty, registerGuard]);

    const entryCount = cardData.data.character_book?.entries?.length ?? 0;
    const assetCount = cardData.data.assets?.length ?? 0;
    const extensionCount = Object.keys(cardData.data.extensions ?? {}).length;

    const openRaw = () => {
        setRawText(serialized);
        setRawError(null);
        setConfirmRawClose(false);
        setRawOpen(true);
    };

    const applyRaw = () => {
        let parsed;
        try {
            parsed = JSON.parse(rawText);
        } catch (error) {
            setRawError(`Invalid JSON: ${error.message}`);
            return;
        }
        const result = normalizeImportedCard(parsed);
        if (!result.ok) {
            setRawError(result.error);
            return;
        }
        if (onApplyCard) {
            onApplyCard(result.cardData, result.warnings ?? []);
        } else {
            setCardData(result.cardData);
        }
        setRawOpen(false);
    };

    const copy = async () => {
        try {
            await copyText(serialized);
            notify({ title: 'JSON copied', severity: 'success', message: 'The current card JSON is on the clipboard.' });
        } catch (error) {
            notify({ title: 'Copy failed', severity: 'error', message: error.message });
        }
    };

    const normalize = () => {
        const result = normalizeImportedCard(cardData);
        if (!result.ok) {
            notify({ title: 'Normalization failed', severity: 'error', message: result.error, warnings: result.warnings });
            return;
        }
        setCardData(result.cardData);
        notify({
            title: 'Card normalized',
            severity: result.warnings?.length ? 'warning' : 'success',
            message: result.warnings?.length
                ? 'Defaults were applied and malformed fields were coerced.'
                : 'Defaults were applied; no malformed fields were found.',
            warnings: result.warnings,
        });
    };

    const problemCount = validation.errors.length + validation.warnings.length;

    return (
        <>
            <div className="m-notice" style={{ marginBottom: 4 }}>
                <InfoOutlined className="m-icon sm" />
                <span>Advanced fields are preserved verbatim. The editor validates structure only; it never executes decorators, macros or CIS/CBS scripts.</span>
            </div>

            <Group label="Structure">
                <Panel>
                    <div className="m-kv"><span className="k">Spec</span><span className="v mono">{cardData.spec ?? 'chara_card_v3'} · {cardData.spec_version ?? '3.0'}</span></div>
                    <div className="m-kv"><span className="k">Content</span><span className="v mono">{entryCount} entries · {assetCount} assets</span></div>
                    <div className="m-kv"><span className="k">Extensions</span><span className="v mono">{extensionCount} keys</span></div>
                </Panel>
            </Group>

            <Group label="Validation">
                <div className={`m-notice${problemCount ? ' warn' : ''}`}>
                    {problemCount ? <WarningAmber className="m-icon sm" /> : <Check className="m-icon sm" />}
                    <span style={{ flex: 1 }}>
                        {problemCount
                            ? `${validation.errors.length} error${validation.errors.length === 1 ? '' : 's'} · ${validation.warnings.length} warning${validation.warnings.length === 1 ? '' : 's'}`
                            : 'No structural errors or warnings.'}
                    </span>
                    {problemCount > 0 && (
                        <button className="m-link" style={{ marginTop: 0 }} onClick={() => setValidationOpen(true)}>Details</button>
                    )}
                </div>
            </Group>

            <Group label="Raw JSON">
                <pre className="m-code m-json-preview">{serialized.split('\n').slice(0, 8).join('\n')}</pre>
                <div className="m-inline-actions">
                    <button className="m-btn primary" onClick={openRaw}>Full screen</button>
                    <button className="m-btn" onClick={copy}>Copy JSON</button>
                </div>
            </Group>

            <Group label="Maintenance">
                <Panel>
                    <Row
                        lead={{ node: <SectionIcon value={8} className="sm" /> }}
                        title="Card extensions"
                        sub={`${extensionCount} custom keys · preserved verbatim`}
                        onClick={() => setExtensionsOpen(true)}
                    />
                    <Row
                        lead={{ node: <RestartAltOutlined className="m-icon sm" /> }}
                        title="Normalize card"
                        sub="Apply defaults and coerce malformed fields"
                        onClick={normalize}
                    />
                </Panel>
            </Group>

            {rawOpen && (
                <ModalPanel className="m-editor" label="Raw card JSON" onClose={requestRawClose}>
                    <header className="m-sheet-head">
                        <button className="m-iconbtn" onClick={requestRawClose} aria-label="Back">
                            <ArrowBack className="m-icon" />
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <h2 style={{ fontSize: 18 }}>Raw JSON</h2>
                            <div className="m-crumb">
                                {rawText.length} characters · {rawDirty ? 'unapplied changes · ' : ''}apply replaces the card
                            </div>
                        </div>
                        <button className="m-iconbtn" onClick={copy} aria-label="Copy JSON"><ContentCopyOutlined className="m-icon" /></button>
                    </header>
                    <div className="m-editor-body m-json-editor">
                        <textarea
                            aria-label="Raw card JSON"
                            onChange={(event) => { setRawText(event.target.value); setRawError(null); }}
                            spellCheck={false}
                            value={rawText}
                        />
                    </div>
                    <div className="m-editor-foot">
                        {rawError && <div className="m-error">{rawError}</div>}
                        <div className="m-actions">
                            <button className="m-btn" onClick={() => { setRawText(serialized); setRawError(null); }}>Reset</button>
                            <button className="m-btn primary" onClick={applyRaw} style={{ flex: 1 }}>Apply JSON</button>
                        </div>
                    </div>
                    <ConfirmActionDialog
                        confirmLabel="Discard changes"
                        dialogContent="The raw JSON in this editor has not been applied. Closing it will discard those changes; the card itself is unchanged."
                        dialogTitle="Discard unapplied JSON changes?"
                        handleClose={() => setConfirmRawClose(false)}
                        handleConfirm={closeRawSheet}
                        open={confirmRawClose}
                        useSystemBack={false}
                    />
                </ModalPanel>
            )}

            {extensionsOpen && (
                <Overlay onClose={() => setExtensionsOpen(false)} title="Card extensions">
                    <Suspense fallback={<SectionLoading />}>
                        <JsonObjectField
                            label="data.extensions"
                            onApply={(extensions) => {
                                patchCardData({ extensions });
                                setExtensionsOpen(false);
                                notify({ title: 'Extensions updated', severity: 'success', message: 'The custom extension object was applied.' });
                            }}
                            rows={12}
                            value={cardData.data.extensions}
                        />
                    </Suspense>
                </Overlay>
            )}

            {validationOpen && (
                <Overlay onClose={() => setValidationOpen(false)} title="Validation">
                    <Suspense fallback={<SectionLoading />}>
                        <ValidationPanel errors={validation.errors} maxVisible={20} warnings={validation.warnings} />
                    </Suspense>
                </Overlay>
            )}
        </>
    );
}



