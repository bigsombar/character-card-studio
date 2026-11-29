import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowBack, Check } from '@mui/icons-material';

import { useCardStore } from '../context/cardStoreContext';
import useDebouncedFieldDraft from '../hooks/useDebouncedFieldDraft';
import { splitHighlightSegments } from '../components/fields/MacroHighlight';
import { tokens } from '../theme/tokens';
import useBackClose from './useBackClose';

const SEGMENT_STYLES = {
    italic: { color: tokens.color.textMuted, fontStyle: 'italic' },
    macro: { color: '#4BD49A', fontStyle: 'normal' },
    quote: { color: tokens.color.yellowMuted },
};

/**
 * Full-screen mobile field editor.
 *
 * The editor fills the space between the app bar and the keyboard accessory bar. Long text scrolls
 * inside the textarea; a mirror layer paints {{char}} / {{user}}, *italic* and "quoted" spans while
 * the textarea keeps the native caret, selection and scroll. The native text takes over while a
 * selection or IME composition is active so selection handles and composition underlines stay
 * visible.
 */
export default function MobileFieldEditor({
    title,
    value,
    onCommit,
    onClose,
    multiline = true,
    placeholder,
    fieldKey,
    countLabel,
}) {
    const inputRef = useRef(null);
    const mirrorRef = useRef(null);
    const [showNativeText, setShowNativeText] = useState(false);
    const { saveState } = useCardStore();
    useBackClose(true, onClose);
    const {
        draft,
        flush,
        handleChange,
        handleCompositionEnd,
        handleCompositionStart,
    } = useDebouncedFieldDraft({
        delayMs: 350,
        fieldKey: fieldKey ?? title,
        inputRef,
        onCommit,
        value: value ?? '',
    });

    const syncMirrorScroll = useCallback(() => {
        const input = inputRef.current;
        const mirror = mirrorRef.current;
        if (!input || !mirror) return;
        mirror.scrollTop = input.scrollTop;
        mirror.scrollLeft = input.scrollLeft;
    }, []);

    const syncSelection = useCallback(() => {
        const input = inputRef.current;
        if (!input) return;
        const hasSelection = input.selectionStart !== input.selectionEnd;
        setShowNativeText((current) => (current === hasSelection ? current : hasSelection));
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            const input = inputRef.current;
            if (!input) return;
            input.focus({ preventScroll: true });
            const end = input.value.length;
            try {
                input.setSelectionRange(end, end);
            } catch {
                // Inputs without selection support keep native behaviour.
            }
        }, 30);
        return () => window.clearTimeout(timer);
    }, []);

    useEffect(() => {
        if (!multiline) return undefined;
        const input = inputRef.current;
        if (!input) return undefined;

        const handleSelectionChange = () => syncSelection();
        document.addEventListener('selectionchange', handleSelectionChange);
        input.addEventListener('select', handleSelectionChange);
        return () => {
            document.removeEventListener('selectionchange', handleSelectionChange);
            input.removeEventListener('select', handleSelectionChange);
        };
    }, [multiline, syncSelection]);

    useEffect(() => {
        syncMirrorScroll();
    }, [draft, syncMirrorScroll]);

    const done = () => {
        flush('manual');
        onClose();
    };

    const insert = (snippet) => {
        const input = inputRef.current;
        if (!input) return;
        const start = input.selectionStart ?? draft.length;
        const end = input.selectionEnd ?? draft.length;
        const next = `${draft.slice(0, start)}${snippet}${draft.slice(end)}`;
        handleChange({ target: { value: next } });
        setShowNativeText(false);
        window.requestAnimationFrame(() => {
            input.focus({ preventScroll: true });
            const caret = start + snippet.length;
            try {
                input.setSelectionRange(caret, caret);
            } catch {
                // Ignore inputs without a selection API.
            }
            syncMirrorScroll();
        });
    };

    const savedLabel = saveState?.status === 'error'
        ? 'Not saved'
        : saveState?.status === 'saving' ? 'Saving…' : 'Saved';
    const segments = multiline ? splitHighlightSegments(draft ?? '') : [];

    return (
        <div className="m-editor" role="dialog" aria-modal="true" aria-label={`Edit ${title}`}>
            <header className="m-sheet-head">
                <button className="m-iconbtn" onClick={done} aria-label="Back">
                    <ArrowBack className="m-icon" />
                </button>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h2 style={{ fontSize: 18 }}>{title}</h2>
                    <div className="m-crumb">
                        {countLabel ?? `${draft?.length ?? 0} characters`} · {savedLabel}
                    </div>
                </div>
                <button className="m-iconbtn" onClick={done} aria-label="Done">
                    <Check className="m-icon" style={{ color: 'var(--m-yellow)' }} />
                </button>
            </header>

            <div className="m-editor-body">
                {multiline ? (
                    <div className="m-editor-field">
                        <div
                            aria-hidden="true"
                            className="m-editor-mirror"
                            data-highlight={showNativeText ? 'native' : 'mirror'}
                            ref={mirrorRef}
                        >
                            {segments.map((segment, index) => (
                                segment.style ? (
                                    <span key={index} style={SEGMENT_STYLES[segment.style]}>{segment.text}</span>
                                ) : (
                                    <Fragment key={index}>{segment.text}</Fragment>
                                )
                            ))}
                            {'\n'}
                        </div>
                        <textarea
                            aria-label={title}
                            className={`m-editor-input m-editor-textarea${showNativeText ? ' native-text' : ''}`}
                            onBlur={() => { flush('blur'); syncSelection(); }}
                            onChange={(event) => {
                                handleChange(event);
                                if (!event.nativeEvent?.isComposing) setShowNativeText(false);
                            }}
                            onCompositionEnd={(event) => { handleCompositionEnd(event); setShowNativeText(false); }}
                            onCompositionStart={(event) => { setShowNativeText(true); handleCompositionStart(event); }}
                            onFocus={syncSelection}
                            onKeyUp={syncSelection}
                            onMouseUp={syncSelection}
                            onScroll={syncMirrorScroll}
                            onSelect={syncSelection}
                            onTouchEnd={syncSelection}
                            placeholder={placeholder}
                            ref={inputRef}
                            value={draft ?? ''}
                        />
                    </div>
                ) : (
                    <input
                        aria-label={title}
                        autoComplete="off"
                        className="m-editor-input single"
                        onChange={handleChange}
                        onCompositionEnd={handleCompositionEnd}
                        onCompositionStart={handleCompositionStart}
                        onBlur={() => flush('blur')}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                done();
                            }
                        }}
                        placeholder={placeholder}
                        ref={inputRef}
                        value={draft ?? ''}
                    />
                )}
            </div>

            <div className="m-editor-foot">
                {multiline && (
                    <div className="m-macrobar" aria-label="Text formatting">
                        {['{{char}}', '{{user}}'].map((token) => (
                            <button className="m-chip" key={token} onClick={() => insert(token)} type="button">
                                {token}
                            </button>
                        ))}
                        <span className="m-chip hint" aria-label="Italic formatting hint">*italics*</span>
                        <span className="m-chip hint" aria-label="Quote formatting hint">“quote”</span>
                    </div>
                )}
                <div className="m-actions">
                    <button className="m-btn primary" onClick={done} type="button">Done · saved</button>
                </div>
            </div>
        </div>
    );
}
