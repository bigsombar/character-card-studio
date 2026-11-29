import { useEffect, useRef } from 'react';
import { ArrowBack, Check } from '@mui/icons-material';

import { useCardStore } from '../context/cardStoreContext';
import useDebouncedFieldDraft from '../hooks/useDebouncedFieldDraft';
import useBackClose from './useBackClose';

/**
 * Full-screen mobile field editor.
 *
 * The field owns the whole viewport, so the page and the textarea never compete for scroll. The
 * draft is committed on Done, blur, and unmount (the shared hook flushes on cleanup).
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
        window.requestAnimationFrame(() => {
            input.focus({ preventScroll: true });
            const caret = start + snippet.length;
            try {
                input.setSelectionRange(caret, caret);
            } catch {
                // Ignore inputs without a selection API.
            }
        });
    };

    const savedLabel = saveState?.status === 'error'
        ? 'Not saved'
        : saveState?.status === 'saving' ? 'Saving…' : 'Saved';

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
                    <textarea
                        aria-label={title}
                        className="m-editor-input"
                        onChange={handleChange}
                        onCompositionEnd={handleCompositionEnd}
                        onCompositionStart={handleCompositionStart}
                        onBlur={() => flush('blur')}
                        placeholder={placeholder}
                        ref={inputRef}
                        value={draft ?? ''}
                    />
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
                    <div className="m-macrobar" aria-label="Insert token">
                        {['{{char}}', '{{user}}', '*italics*', '**bold**', '“quote”'].map((token) => (
                            <button className="m-chip" key={token} onClick={() => insert(token)} type="button">
                                {token}
                            </button>
                        ))}
                    </div>
                )}
                <div className="m-actions">
                    <button className="m-btn primary" onClick={done} type="button">Done · saved</button>
                </div>
            </div>
        </div>
    );
}
