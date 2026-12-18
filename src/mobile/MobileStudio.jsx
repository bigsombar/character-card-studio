import { useCallback, useMemo, useRef, useState } from 'react';
import {
    Close,
    DeleteOutlineOutlined,
    GridViewOutlined,
    IosShareOutlined,
    AutoStoriesOutlined,
    MoreHoriz,
    OpenInNewOutlined,
    PhotoCameraOutlined,
    PinDropOutlined,
    SearchOutlined,
    UploadFileOutlined,
} from '@mui/icons-material';

import { EDITOR_SECTIONS } from '../app/editorSections';
import { useCardStore } from '../context/cardStoreContext';
import { useExport } from '../context/ExportContext';
import exampleAvatar from '../assets/example_avatar.png';
import { SectionIcon, Chevron } from './MobilePrimitives';
import useBackClose, { skipNextHistoryBack } from './useBackClose';
import useModalFocus from './useModalFocus';
import { CharacterSection, GreetingsSection, CreatorSection, PromptsSection, LorebookSection, AssetsSection, GroupsSection, ToolsSection, AdvancedSection } from './MobileSections';
import './mobile.css';

const GROUPS = [
    { label: 'Write', values: [0, 1, 6] },
    { label: 'World', values: [4, 5] },
    { label: 'Card setup', values: [2, 3, 7, 8] },
];

const DEFAULT_PINS = [0, 4, 5, 1];
const PIN_KEY = 'ccs.mobilePins';

function readPins() {
    try {
        const stored = JSON.parse(localStorage.getItem(PIN_KEY) ?? 'null');
        if (Array.isArray(stored)) {
            const valid = stored.filter((value, index) => (
                Number.isInteger(value) && value >= 0 && value <= 8 && stored.indexOf(value) === index
            ));
            if (valid.length > 0) return valid.slice(0, 4);
        }
    } catch {
        // A malformed value should never prevent the editor from opening.
    }
    return DEFAULT_PINS;
}

function savePins(pins) {
    try {
        localStorage.setItem(PIN_KEY, JSON.stringify(pins));
    } catch {
        // Storage is optional; the dock still works for this session.
    }
}

function sectionByValue(value) {
    return EDITOR_SECTIONS.find((section) => section.value === value) ?? EDITOR_SECTIONS[0];
}

function SaveIndicator({ isHydrating, saveState, statusMessage }) {
    if (isHydrating) {
        return <span className="m-saved"><i style={{ background: 'var(--m-dim)' }} />Loading…</span>;
    }
    if (statusMessage) {
        return <span className="m-saved"><i style={{ background: 'var(--m-yellow)' }} />{statusMessage}</span>;
    }
    if (saveState?.status === 'error') {
        return <span className="m-saved warn"><i />Not saved</span>;
    }
    if (saveState?.status === 'saving') {
        return <span className="m-saved"><i style={{ background: 'var(--m-yellow)' }} />Saving…</span>;
    }
    return <span className="m-saved"><i />Saved</span>;
}

function AppBar({ section, save, onAvatar, onExport, onMenu }) {
    return (
        <header className="m-appbar">
            {section.value !== 0 && (
                <button className="m-avatar-btn" onClick={onAvatar} aria-label="Change portrait">
                    <img alt="" src={save.portraitSource || exampleAvatar} />
                </button>
            )}
            <div className="m-titleblock">
                <h1>{section.label}</h1>
                <div className="m-crumb">{save.cardName || 'Untitled character'} · v{save.version}</div>
            </div>
            <SaveIndicator isHydrating={save.isHydrating} saveState={save.saveState} statusMessage={save.statusMessage} />
            <button className="m-iconbtn" onClick={onExport} aria-label="Export card">
                <IosShareOutlined className="m-icon" />
            </button>
            <button className="m-iconbtn" onClick={onMenu} aria-label="Card menu">
                <MoreHoriz className="m-icon" />
            </button>
        </header>
    );
}

function Dock({ pins, activeSection, onSelect, onOpenSections }) {
    const activePinned = pins.includes(activeSection);
    return (
        <nav className="m-dock" aria-label="Editor sections">
            {pins.map((value) => {
                const section = sectionByValue(value);
                const active = activeSection === value;
                return (
                    <button
                        aria-current={active ? 'page' : undefined}
                        className={`m-dockitem${active ? ' on' : ''}`}
                        key={value}
                        onClick={() => onSelect(value)}
                    >
                        <span className="m-pill" />
                        <SectionIcon value={value} />
                        <span>{section.label}</span>
                    </button>
                );
            })}
            <button
                aria-current={activePinned ? undefined : 'page'}
                className={`m-dockitem${activePinned ? '' : ' on'}`}
                onClick={onOpenSections}
            >
                <span className="m-pill" />
                <GridViewOutlined className="m-icon" />
                <span>Sections</span>
            </button>
        </nav>
    );
}

function SectionSheet({ activeSection, pins, metaFor, onClose, onSelect, onTogglePin }) {
    useBackClose(true, onClose);
    const sheetRef = useRef(null);
    useModalFocus(sheetRef);
    const [query, setQuery] = useState('');
    const filtered = useMemo(() => {
        const value = query.trim().toLowerCase();
        if (!value) return EDITOR_SECTIONS;
        return EDITOR_SECTIONS.filter((section) => `${section.label} ${section.hint}`.toLowerCase().includes(value));
    }, [query]);

    const values = GROUPS.map((group) => ({
        ...group,
        sections: filtered.filter((section) => group.values.includes(section.value)),
    })).filter((group) => group.sections.length > 0);

    return (
        <div className="m-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label="All sections" tabIndex={-1}>
            <header className="m-sheet-head">
                <h2>All sections</h2>
                <button className="m-iconbtn" onClick={onClose} aria-label="Close">
                    <Close className="m-icon" />
                </button>
            </header>
            <div className="m-sheet-body fill">
                <label className="m-search" style={{ margin: '4px 0 12px' }}>
                    <SearchOutlined className="m-icon sm" aria-hidden="true" />
                    <input
                        aria-label="Find a section"
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Find a section"
                        type="search"
                        value={query}
                    />
                </label>

                {values.length === 0 && <div className="m-explain" style={{ padding: '18px 4px' }}>No section matches “{query}”.</div>}

                {values.map((group) => (
                    <section className="m-group" key={group.label}>
                        <div className="m-label">{group.label}</div>
                        {group.sections.map((section) => {
                            const pinned = pins.includes(section.value);
                            const active = section.value === activeSection;
                            const atLimit = !pinned && pins.length >= 4;
                            return (
                                <div className={`m-srow${active ? ' on' : ''}`} key={section.value}>
                                    <button className="m-grow m-srow-main" onClick={() => onSelect(section.value)}>
                                        <span className="m-lead"><SectionIcon value={section.value} className="sm" /></span>
                                        <span className="m-srowtext">
                                            <span className="m-srow-head">
                                                <span className="t">{section.label}</span>
                                                <span className="m-count">{metaFor(section.value)}</span>
                                            </span>
                                            <span className="s">{section.hint}</span>
                                        </span>
                                    </button>
                                    <button
                                        aria-label={pinned ? `Unpin ${section.label}` : `Pin ${section.label} to dock`}
                                        aria-pressed={pinned}
                                        className={`m-pinbtn${pinned ? ' on' : ''}`}
                                        disabled={atLimit}
                                        onClick={() => onTogglePin(section.value)}
                                    >
                                        <PinDropOutlined className="m-icon sm" />
                                    </button>
                                </div>
                            );
                        })}
                    </section>
                ))}
                <div className="m-sheet-footer">
                    <section className="m-group">
                        <div className="m-label">Help</div>
                        <a
                            className="m-srow m-docs-row"
                            href="https://character-card-studio.cc/docs/"
                            onClick={onClose}
                            rel="noopener noreferrer"
                            target="_blank"
                        >
                            <span className="m-lead"><AutoStoriesOutlined className="m-icon sm" aria-hidden="true" /></span>
                            <span className="m-srowtext">
                                <span className="m-srow-head"><span className="t">Docs</span></span>
                                <span className="s">Guides, field reference and troubleshooting</span>
                            </span>
                            <OpenInNewOutlined className="m-icon sm" aria-hidden="true" />
                        </a>
                    </section>
                    <div className="m-explain m-sheet-note">
                        {pins.length >= 4
                            ? 'Four sections are pinned. Unpin one before pinning another. Import, export and card settings live in the card menu.'
                            : 'Tap a pin to change the dock. Import, export and card settings live in the card menu.'}
                    </div>
                </div>
            </div>
        </div>
    );
}

function CardMenu({ file, onChooseFile, onClose, onExport, onOpenPortrait, onRemoveFile, onSectionChange }) {
    useBackClose(true, onClose);
    const sheetRef = useRef(null);
    useModalFocus(sheetRef);
    return (
        <>
        <div className="m-scrim" onClick={onClose} />
        <div className="m-sheet bottom" ref={sheetRef} role="dialog" aria-modal="true" aria-label="Card menu" tabIndex={-1}>
            <header className="m-sheet-head">
                <h2>Card</h2>
                <button className="m-iconbtn" onClick={onClose} aria-label="Close">
                    <Close className="m-icon" />
                </button>
            </header>
            <div className="m-sheet-body" style={{ paddingBottom: 'calc(18px + env(safe-area-inset-bottom))' }}>
                <button className="m-row" onClick={onChooseFile}>
                    <span className="m-lead yellow"><UploadFileOutlined className="m-icon sm" /></span>
                    <span className="m-grow"><span className="m-row-title">{file ? 'Change card file' : 'Import card file'}</span><span className="m-row-sub">{file?.name || 'JSON, PNG or CHARX'}</span></span>
                    <Chevron />
                </button>
                <button className="m-row" onClick={onOpenPortrait}>
                    <span className="m-lead"><PhotoCameraOutlined className="m-icon sm" /></span>
                    <span className="m-grow"><span className="m-row-title">Portrait</span><span className="m-row-sub">Upload or compress the main icon</span></span>
                    <Chevron />
                </button>
                <button className="m-row" onClick={onExport}>
                    <span className="m-lead jade"><IosShareOutlined className="m-icon sm" /></span>
                    <span className="m-grow"><span className="m-row-title">Export card</span><span className="m-row-sub">CHARX, V3 JSON or V3 PNG</span></span>
                    <Chevron />
                </button>
                <button className="m-row" onClick={() => onSectionChange(8)}>
                    <span className="m-lead"><SectionIcon value={8} className="sm" /></span>
                    <span className="m-grow"><span className="m-row-title">Advanced JSON</span><span className="m-row-sub">Raw fields, extensions and validation</span></span>
                    <Chevron />
                </button>
                <button className="m-row danger" onClick={onRemoveFile}>
                    <span className="m-lead orange"><DeleteOutlineOutlined className="m-icon sm" /></span>
                    <span className="m-grow"><span className="m-row-title">Remove card</span><span className="m-row-sub">Clear every field and asset from this device</span></span>
                    <Chevron />
                </button>
            </div>
        </div>
        </>
    );
}

function PortraitSheet({ portraitSource, onUpload, onCompress, onClose }) {
    useBackClose(true, onClose);
    const inputRef = useRef(null);
    const sheetRef = useRef(null);
    useModalFocus(sheetRef);
    const canCompress = portraitSource && portraitSource !== exampleAvatar;
    return (
        <div className="m-sheet" ref={sheetRef} role="dialog" aria-modal="true" aria-label="Portrait" tabIndex={-1}>
            <header className="m-sheet-head">
                <h2>Portrait</h2>
                <button className="m-iconbtn" onClick={onClose} aria-label="Close">
                    <Close className="m-icon" />
                </button>
            </header>
            <div className="m-sheet-body" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ borderRadius: 18, overflow: 'hidden', background: 'var(--m-well)' }}>
                    <img alt="Card portrait" src={portraitSource || exampleAvatar} style={{ width: '100%', maxHeight: '52vh', objectFit: 'contain' }} />
                </div>
                <div className="m-explain" style={{ marginTop: 10 }}>
                    The portrait is the card&apos;s main icon and is used by PNG export. CHARX keeps every asset.
                </div>
                <div className="m-bottom-actions" style={{ marginTop: 14 }}>
                    <button className="m-btn primary" onClick={() => inputRef.current?.click()} style={{ flex: 1 }}>
                        <PhotoCameraOutlined className="m-icon sm" /> Upload
                    </button>
                    {canCompress && (
                        <button className="m-btn" onClick={onCompress} style={{ flex: 1 }}>Compress</button>
                    )}
                </div>
                <input
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                        onUpload(event);
                        onClose();
                    }}
                    ref={inputRef}
                    type="file"
                />
            </div>
        </div>
    );
}

const SECTION_COMPONENTS = {
    0: CharacterSection,
    1: GreetingsSection,
    2: CreatorSection,
    3: PromptsSection,
    4: LorebookSection,
    5: AssetsSection,
    6: GroupsSection,
    7: ToolsSection,
    8: AdvancedSection,
};

export default function MobileStudio({
    activeSection = 0,
    onSectionChange,
    file,
    isHydrating,
    statusMessage,
    portraitSource,
    onPortraitUpload,
    onOpenPortraitResize,
    onChooseFile,
    onRemoveFile,
    onApplyCard,
    onImportLorebook,
}) {
    const { cardData, saveState } = useCardStore();
    const { openExportDialog } = useExport();
    const [pins, setPins] = useState(readPins);
    const [sectionsOpen, setSectionsOpen] = useState(false);
    const [cardMenuOpen, setCardMenuOpen] = useState(false);
    const [portraitOpen, setPortraitOpen] = useState(false);
    const mainRef = useRef(null);

    const data = useMemo(() => cardData?.data ?? {}, [cardData]);
    const section = sectionByValue(activeSection);
    const SectionComponent = SECTION_COMPONENTS[activeSection] ?? CharacterSection;

    const metaFor = useCallback((value) => {
        switch (value) {
            case 0: return '6 fields';
            case 1: return `${data.alternate_greetings?.length ?? 0} alternates`;
            case 2: return data.creator || 'not set';
            case 3: return '2 prompts';
            case 4: return `${data.character_book?.entries?.length ?? 0} entries`;
            case 5: return `${data.assets?.length ?? 0} items`;
            case 6: return `${data.group_only_greetings?.length ?? 0} greetings`;
            case 7: return '3 tools';
            case 8: return 'Raw JSON';
            default: return '';
        }
    }, [data]);

    const goToSection = useCallback((value) => {
        skipNextHistoryBack();
        onSectionChange?.(value);
        setSectionsOpen(false);
        setCardMenuOpen(false);
        window.requestAnimationFrame(() => {
            mainRef.current?.scrollTo({ top: 0 });
        });
    }, [onSectionChange]);

    const togglePin = useCallback((value) => {
        setPins((previous) => {
            let next;
            if (previous.includes(value)) {
                next = previous.length > 1 ? previous.filter((item) => item !== value) : previous;
            } else if (previous.length >= 4) {
                next = previous;
            } else {
                next = [...previous, value];
            }
            savePins(next);
            return next;
        });
    }, []);

    const closeMenuAnd = (action) => () => {
        setCardMenuOpen(false);
        action?.();
    };

    const save = {
        cardName: data.name,
        isHydrating,
        portraitSource,
        saveState,
        statusMessage,
        version: data.character_version || cardData?.spec_version || '3.0',
    };

    return (
        <div className="m-app">
            <AppBar
                onAvatar={() => setPortraitOpen(true)}
                onExport={() => openExportDialog()}
                onMenu={() => setCardMenuOpen(true)}
                save={save}
                section={section}
            />

            {activeSection === 4 ? (
                <main className="m-main fixed" ref={mainRef}>
                    <SectionComponent
                        onImportFile={onImportLorebook}
                        onSectionChange={goToSection}
                        phone
                    />
                </main>
            ) : (
                <main className="m-main" ref={mainRef}>
                    <div className={`m-screen${activeSection === 0 ? ' no-lede' : ''}`}>
                        {activeSection !== 0 && <div className="m-lede"><span>{section.hint}</span></div>}
                        <SectionComponent
                            onChooseFile={onChooseFile}
                            onSectionChange={goToSection}
                            onOpenPortrait={() => setPortraitOpen(true)}
                            onApplyCard={onApplyCard}
                        />
                    </div>
                </main>
            )}

            <Dock
                activeSection={activeSection}
                onOpenSections={() => setSectionsOpen(true)}
                onSelect={goToSection}
                pins={pins}
            />

            {sectionsOpen && (
                <SectionSheet
                    activeSection={activeSection}
                    metaFor={metaFor}
                    onClose={() => setSectionsOpen(false)}
                    onSelect={goToSection}
                    onTogglePin={togglePin}
                    pins={pins}
                />
            )}

            {cardMenuOpen && (
                <CardMenu
                    file={file}
                    onChooseFile={closeMenuAnd(onChooseFile)}
                    onClose={() => setCardMenuOpen(false)}
                    onExport={closeMenuAnd(() => openExportDialog())}
                    onOpenPortrait={closeMenuAnd(() => setPortraitOpen(true))}
                    onRemoveFile={closeMenuAnd(onRemoveFile)}
                    onSectionChange={goToSection}
                />
            )}

            {portraitOpen && (
                <PortraitSheet
                    onClose={() => setPortraitOpen(false)}
                    onCompress={() => {
                        setPortraitOpen(false);
                        onOpenPortraitResize?.();
                    }}
                    onUpload={onPortraitUpload}
                    portraitSource={portraitSource}
                />
            )}
        </div>
    );
}


