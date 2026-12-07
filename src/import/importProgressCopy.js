import formatByteSize from '../utils/formatByteSize';
import { IMPORT_STAGES } from './importTaskStore';

export const FORMAT_LABELS = {
    CHARX: 'CHARX archive',
    JSON: 'JSON card',
    PNG: 'PNG card',
    LOREBOOK: 'lorebook',
};

export function extOf(path) {
    const name = String(path ?? '');
    const slash = name.lastIndexOf('/');
    const base = slash < 0 ? name : name.slice(slash + 1);
    const dot = base.lastIndexOf('.');
    return dot < 0 ? 'file' : base.slice(dot + 1).toUpperCase();
}

/** Short, honest estimate: only appears once real progress and time are available. */
export function formatEta(ms) {
    if (!Number.isFinite(ms)) return 'estimating…';
    const seconds = ms / 1000;
    if (seconds < 1) return 'less than a second left';
    if (seconds < 2) return 'about 1 s left';
    if (seconds < 60) return `about ${Math.round(seconds)} s left`;
    const minutes = Math.round(seconds / 60);
    return `about ${minutes} min left`;
}

export function stageState(current, key) {
    const currentIndex = IMPORT_STAGES.indexOf(current);
    const index = IMPORT_STAGES.indexOf(key);
    if (currentIndex < 0) return 'pending';
    if (index < currentIndex) return 'done';
    if (index === currentIndex) return 'active';
    return 'pending';
}

/** M5 folds card parsing and validation into one phone-sized row. */
export function mobileStageState(current, key, done) {
    if (done) return 'done';
    const index = IMPORT_STAGES.indexOf(current);
    switch (key) {
        case 'read': return index >= 1 ? 'done' : 'active';
        case 'card': return index >= 3 ? 'done' : index >= 1 ? 'active' : 'pending';
        case 'assets': return index >= 4 ? 'done' : index === 3 ? 'active' : 'pending';
        case 'finalize': return index >= 4 ? 'active' : 'pending';
        default: return 'pending';
    }
}

function assetBytesOf(state) {
    return state.files
        .filter((file) => file.kind === 'asset')
        .reduce((total, file) => total + (file.bytes || 0), 0);
}

/**
 * Stage labels and captions for both designs. The same five stages are used everywhere; the phone
 * just drops the separate validation row.
 */
export function stageRows(state, { mobile = false } = {}) {
    const isCharx = state.format === 'CHARX';
    const card = state.files.find((file) => file.kind === 'card');
    const assets = state.files.filter((file) => file.kind === 'asset');
    const assetBytes = assetBytesOf(state);

    if (mobile) {
        return [
            {
                key: 'read',
                label: isCharx ? 'Archive' : 'File',
                meta: isCharx
                    ? `${state.fileName} · ${state.entryCount || '—'} entries`
                    : `${state.fileName} · ${formatByteSize(state.bytes)}`,
            },
            {
                key: 'card',
                label: isCharx ? 'Card JSON' : 'Card',
                meta: card ? `card.json · ${formatByteSize(card.bytes)}` : 'CCv3',
            },
            {
                key: 'assets',
                label: 'Assets',
                meta: assets.length > 0
                    ? `${state.assetsDone} of ${state.assetsTotal} files`
                    : 'no embedded media',
            },
            {
                key: 'finalize',
                label: 'Save',
                meta: 'IndexedDB',
            },
        ];
    }

    return [
        {
            key: 'read',
            label: isCharx ? 'Read archive' : 'Read file',
            meta: isCharx ? `${state.entryCount || '—'} entries` : formatByteSize(state.bytes),
        },
        {
            key: 'card',
            label: 'Parse card',
            meta: card
                ? `card.json · ${formatByteSize(card.bytes)}`
                : (isCharx ? 'card.json' : 'CCv3 fields'),
        },
        {
            key: 'validate',
            label: 'Validate',
            meta: isCharx ? 'paths · sizes' : 'V3 rules',
        },
        {
            key: 'assets',
            label: 'Write assets',
            meta: assets.length > 0
                ? `${assets.length} files · ${formatByteSize(assetBytes)}`
                : 'no embedded media',
        },
        {
            key: 'finalize',
            label: 'Finish',
            meta: 'thumbnails · IndexedDB',
        },
    ];
}
