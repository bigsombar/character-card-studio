import {
    FORMAT_LABELS,
    extOf,
    formatEta,
    stageRows,
    stageState,
} from './importProgressCopy';

function ShieldIcon() {
    return (
        <svg aria-hidden="true" className="ip-shield" fill="none" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 16 16">
            <path d="M8 1.8 13.2 4v4.1c0 3.1-2.2 5.6-5.2 6.1-3-.5-5.2-3-5.2-6.1V4L8 1.8Z" />
            <path d="M5.8 7.9l1.6 1.6 2.9-3.1" />
        </svg>
    );
}

function progressBarClass(state) {
    if (state.done) return 'ip-bar is-done';
    return state.overall > 0 ? 'ip-bar is-active' : 'ip-bar';
}

/**
 * D2 Pipeline: stages on the left, the file being written on the right, byte totals underneath.
 * It answers "what is it doing?" without a 25-row list, and keeps finished work in the counter.
 */
export default function DesktopImportProgress({ state, titleId, descriptionId }) {
    const rows = stageRows(state);
    const percent = Math.round(state.overall * 100);
    const active = state.current;
    const finalizing = !active && state.stage === 'finalize';
    const finished = state.files.find((file) => file.state === 'done' && file.kind === 'asset')
        ?? state.files.find((file) => file.state === 'done');

    const focus = active
        ? { name: active.path, ext: extOf(active.path), percent: Math.round(active.progress * 100), size: active.bytes, detail: active.detail }
        : finalizing
            ? {
                name: state.done ? 'Import complete' : 'Saving the card',
                ext: 'V3',
                percent: 100,
                size: 0,
                detail: state.done ? 'Ready' : 'IndexedDB · portrait',
            }
            : finished
                ? { name: finished.path, ext: extOf(finished.path), percent: 100, size: finished.bytes, detail: 'Written' }
                : { name: 'Preparing the import…', ext: '—', percent: 0, size: 0, detail: 'Waiting for the first file' };

    const queue = state.files.filter((file) => file.state === 'queued').slice(0, 3);
    const stageLabel = rows.find((row) => row.key === state.stage)?.label ?? '';
    const chip = state.stage === 'assets' && state.assetsTotal > 0
        ? `asset ${state.assetsDone} of ${state.assetsTotal}`
        : stageLabel;
    // The "of X MB" line describes the media payload, so it ends exactly at the archive's asset size.
    const hasAssets = state.assetsTotal > 0;
    const displayTotal = hasAssets ? state.mediaBytesTotal : state.bytesTotal;
    const displayDone = hasAssets ? state.mediaBytesDone : state.bytesDone;
    const showBytes = displayTotal > 0;

    return (
        <div className="ip ip-d2">
            <header className="ip-d2-head">
                <div className="ip-d2-headrow">
                    <div className="grow">
                        <p className="ip-overline">Importing · {FORMAT_LABELS[state.format] ?? 'card'}</p>
                        <h2 className="ip-title" id={titleId}>{state.fileName || 'Card import'}</h2>
                        <p className="ip-sub" id={descriptionId}>
                            {state.bytes > 0 ? `${(state.bytes / 1048576).toFixed(1)} MB · ` : ''}
                            {state.assetsTotal > 0
                                ? `${state.assetsTotal} embedded assets`
                                : 'validating before it reaches your card'}
                        </p>
                    </div>
                    <span className="ip-eta">{state.done ? 'finishing…' : formatEta(state.etaMs)}</span>
                </div>
                <div className="ip-barline">
                    <div
                        aria-label="Import progress"
                        aria-valuemax="100"
                        aria-valuemin="0"
                        aria-valuenow={percent}
                        aria-valuetext={`${percent}%, ${state.completed} of ${state.total} files`}
                        className={progressBarClass(state)}
                        role="progressbar"
                    >
                        <i style={{ transform: `scaleX(${state.overall})` }} />
                    </div>
                    <span className="ip-pct">{percent}%</span>
                </div>
            </header>

            <div className="ip-d2-body">
                <aside aria-label="Stages" className="ip-steps">
                    {rows.map((row) => {
                        const status = state.done ? 'done' : stageState(state.stage, row.key);
                        return (
                            <div className={`ip-step is-${status}`} key={row.key}>
                                <span className="ip-step-dot" />
                                <span>
                                    <span className="ip-step-label">{row.label}</span>
                                    <span className="ip-step-meta">{row.meta}</span>
                                </span>
                            </div>
                        );
                    })}
                </aside>

                <div className="ip-now">
                    <div className="ip-nowcard">
                        <div className="ip-nowtop">
                            <span className="ip-ext">{focus.ext}</span>
                            <span className="ip-nowname" title={focus.name}>{focus.name}</span>
                            <span className="ip-nowpct">{focus.percent}%</span>
                        </div>
                        <div
                            aria-label="Current file"
                            aria-valuemax="100"
                            aria-valuemin="0"
                            aria-valuenow={focus.percent}
                            className={focus.percent >= 100 ? 'ip-bar is-done' : 'ip-bar is-active'}
                            role="progressbar"
                        >
                            {/* Keyed by file: a new file starts at 0 instead of animating down from the previous one. */}
                            <i key={focus.name} style={{ transform: `scaleX(${focus.percent / 100})` }} />
                        </div>
                        <div className="ip-nowsub">
                            <span>{focus.detail || 'Validating'}</span>
                            <span className="ip-mono">{focus.size > 0 ? `${(focus.size / 1048576).toFixed(1)} MB` : ''}</span>
                        </div>
                    </div>

                    <div className="ip-queue">
                        <b>Next in queue</b>
                        {queue.length > 0
                            ? queue.map((file) => (
                                <span key={file.id}>
                                    <i>{extOf(file.path)}</i>
                                    <em title={file.path}>{file.path}</em>
                                </span>
                            ))
                            : <span><i>—</i><em>last entries</em></span>}
                    </div>

                    <div className="ip-counts">
                        <span className="ip-big">{state.completed}</span>
                        <span className="ip-cap">
                            files written<br />
                            <span className="ip-mono">
                                {showBytes
                                    ? `${(displayDone / 1048576).toFixed(1)} of ${(displayTotal / 1048576).toFixed(1)} MB`
                                    : `${state.total || '—'} total`}
                            </span>
                        </span>
                        <span style={{ flex: 1 }} />
                        {state.skipped > 0 && (
                            <span className="ip-chip ip-chip--fail">{state.skipped} skipped</span>
                        )}
                        <span className="ip-chip">{chip}</span>
                    </div>
                </div>
            </div>

            <footer className="ip-d2-foot">
                <ShieldIcon />
                <span>Nothing is written to the card until the archive passes every check.</span>
            </footer>
        </div>
    );
}
