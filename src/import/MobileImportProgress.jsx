import formatByteSize from '../utils/formatByteSize';
import {
    FORMAT_LABELS,
    formatEta,
    mobileStageState,
    stageRows,
} from './importProgressCopy';

function CheckIcon() {
    return (
        <svg aria-hidden="true" className="ip-tick" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 16 16">
            <path d="M3.4 8.4l3 3 6.2-6.8" />
        </svg>
    );
}

const MAX_TICKS = 48;

/** One tick per asset, or one per group on very large cards, so the strip never outgrows the screen. */
function buildTicks(assets, currentId) {
    if (assets.length === 0) return [];
    const groupSize = Math.max(1, Math.ceil(assets.length / MAX_TICKS));
    const ticks = [];
    for (let index = 0; index < assets.length; index += groupSize) {
        const group = assets.slice(index, index + groupSize);
        const finished = group.every((file) => file.state === 'done' || file.state === 'failed');
        const failed = group.some((file) => file.state === 'failed');
        const running = group.some((file) => file.id === currentId || file.state === 'active');
        if (finished) ticks.push(failed ? 'is-fail' : 'is-done');
        else if (running || group.some((file) => file.state === 'done')) ticks.push('is-active');
        else ticks.push('');
    }
    return ticks;
}

/**
 * M5 Phases and ticks: a large percentage, four phone-sized phases, and one tick per asset.
 * It reads at arm's length and still keeps per-file detail without a long scrolling list.
 */
export default function MobileImportProgress({ state, titleId }) {
    const rows = stageRows(state, { mobile: true });
    const percent = Math.round(state.overall * 100);
    const current = state.current;
    const finalizing = !current && state.stage === 'finalize';
    const done = state.done;
    const nowName = current?.path
        ?? (done ? 'Import complete' : finalizing ? 'Saving the card' : 'Preparing the import…');
    const nowPercent = done ? 100 : current ? Math.round(current.progress * 100) : finalizing ? 100 : 0;
    const ticks = buildTicks(state.files.filter((file) => file.kind === 'asset'), current?.id);
    const displayTotal = state.assetsTotal > 0 ? state.mediaBytesTotal : state.bytesTotal;
    const displayDone = state.assetsTotal > 0 ? state.mediaBytesDone : state.bytesDone;
    const recent = [...state.files]
        .reverse()
        .filter((file) => file.kind === 'asset' && file.state === 'done')
        .slice(0, 3);
    const milestone = Math.floor(state.completed / 4) * 4;
    const announcement = done
        ? `Import complete. ${state.total} files.`
        : milestone > 0 ? `${milestone} of ${state.total} files imported` : '';

    return (
        <div className="ip ip-m5">
            <h2 className="ip-sr" id={titleId}>Importing {state.fileName || 'card'}</h2>

            <div className="ip-m5-top">
                <p className="ip-overline">Importing · {FORMAT_LABELS[state.format] ?? 'card'}</p>
                <div className="ip-m5-pct" aria-hidden="true">{percent}<span>%</span></div>
                <p className="ip-m5-cap">
                    {state.total > 0
                        ? `${state.completed} of ${state.total} files · ${formatByteSize(displayDone)} of ${formatByteSize(displayTotal)}`
                        : 'Preparing the import…'}
                </p>
            </div>

            <div className="ip-phases">
                {rows.map((row) => {
                    const status = mobileStageState(state.stage, row.key, done);
                    return (
                        <div className={`ip-phase is-${status}`} key={row.key}>
                            <span className="ico">
                                {status === 'done' ? <CheckIcon /> : <span className="dot" />}
                            </span>
                            <span className="body">
                                <span className="t">{row.label}</span>
                                <span className="s" title={row.meta}>{row.meta}</span>
                                {row.key === 'assets' && ticks.length > 0 && (
                                    <span aria-hidden="true" className="ip-ticks">
                                        {ticks.map((tick, index) => (
                                            <i className={tick} key={index} />
                                        ))}
                                    </span>
                                )}
                            </span>
                        </div>
                    );
                })}
            </div>

            <div className="ip-m5-bottom">
                <div className="ip-m5-now">
                    <div className="r1">
                        <span className="n" title={nowName}>{nowName}</span>
                        <span className="p">{nowPercent}%</span>
                    </div>
                    <div
                        aria-label="Current file"
                        aria-valuemax="100"
                        aria-valuemin="0"
                        aria-valuenow={nowPercent}
                        className={nowPercent >= 100 ? 'ip-bar is-done' : 'ip-bar is-active'}
                        role="progressbar"
                    >
                        <i key={nowName} style={{ transform: `scaleX(${nowPercent / 100})` }} />
                    </div>
                </div>
                <div aria-hidden="true" className="ip-stream">
                    {recent.map((file) => (
                        <div key={file.id}>✓ {file.path}</div>
                    ))}
                </div>
            </div>

            <div className="ip-m5-foot">
                {state.skipped > 0 ? (
                    <span className="is-warn">{state.skipped} skipped</span>
                ) : (
                    <span>{done ? 'Import complete' : formatEta(state.etaMs)}</span>
                )}
                <span>{done ? 'Closing…' : 'Keep this screen open'}</span>
            </div>

            <p aria-live="polite" className="ip-sr" role="status">{announcement}</p>
        </div>
    );
}
