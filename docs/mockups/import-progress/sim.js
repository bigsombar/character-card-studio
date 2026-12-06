// Deterministic simulation of a CHARX import, used by every prototype.
// The numbers mirror examples/Nora Bennett.charx: 25 archive entries, 24 embedded PNG assets.

export const CARD = {
    name: 'Nora Bennett',
    archive: 'Nora Bennett.charx',
    bytes: 38105307,
    files: 25,
};

export const FILES = [
    { id: 'main', path: 'assets/icon/images/nora-main.png', bytes: 1768396, kind: 'png', group: 'icon' },
    { id: 'desk', path: 'assets/background/images/desk-after-hours.png', bytes: 1436463, kind: 'png', group: 'background' },
    { id: 'break', path: 'assets/background/images/break-room-night.png', bytes: 1499562, kind: 'png', group: 'background' },
    { id: 'roof', path: 'assets/background/images/rooftop-rain.png', bytes: 1702996, kind: 'png', group: 'background' },
    { id: 'neutral', path: 'assets/emotion/images/neutral.png', bytes: 1694099, kind: 'png', group: 'emotion' },
    { id: 'happy', path: 'assets/emotion/images/happy.png', bytes: 1631659, kind: 'png', group: 'emotion' },
    { id: 'amused', path: 'assets/emotion/images/amused.png', bytes: 1752949, kind: 'png', group: 'emotion' },
    { id: 'tired', path: 'assets/emotion/images/tired.png', bytes: 1582207, kind: 'png', group: 'emotion' },
    { id: 'focused', path: 'assets/emotion/images/focused.png', bytes: 1729548, kind: 'png', group: 'emotion' },
    { id: 'worried', path: 'assets/emotion/images/worried.png', bytes: 1660211, kind: 'png', group: 'emotion' },
    { id: 'annoyed', path: 'assets/emotion/images/annoyed.png', bytes: 1632274, kind: 'png', group: 'emotion' },
    { id: 'surprised', path: 'assets/emotion/images/surprised.png', bytes: 1787734, kind: 'png', group: 'emotion' },
    { id: 'soft', path: 'assets/emotion/images/soft.png', bytes: 1664595, kind: 'png', group: 'emotion' },
    { id: 'sleepy', path: 'assets/emotion/images/sleepy.png', bytes: 1697290, kind: 'png', group: 'emotion' },
    { id: 'coffee', path: 'assets/other/images/coffee-ritual.png', bytes: 1565239, kind: 'png', group: 'other' },
    { id: 'tickets', path: 'assets/other/images/ticket-queue.png', bytes: 1577939, kind: 'png', group: 'other' },
    { id: 'game', path: 'assets/other/images/game-night.png', bytes: 1741256, kind: 'png', group: 'other' },
    { id: 'plant', path: 'assets/other/images/office-plant.png', bytes: 1620065, kind: 'png', group: 'other' },
    { id: 'notes', path: 'assets/other/images/sticky-notes.png', bytes: 1421013, kind: 'png', group: 'other' },
    { id: 'chibi', path: 'assets/other/images/nora-chibi.png', bytes: 166081, kind: 'png', group: 'other' },
    { id: 'rain', path: 'assets/other/images/rainy-window.png', bytes: 1642761, kind: 'png', group: 'other' },
    { id: 'badge', path: 'assets/other/images/badge-lanyard.png', bytes: 1388833, kind: 'png', group: 'other' },
    { id: 'shelf', path: 'assets/other/images/board-game-shelf.png', bytes: 1727086, kind: 'png', group: 'other' },
    { id: 'market', path: 'assets/other/images/weekend-market.png', bytes: 1996689, kind: 'png', group: 'other' },
];

function mulberry32(seed) {
    let a = seed;
    return function random() {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Builds a fixed timeline. Every task gets an absolute start/end so the views can render
 * continuous progress without any timers of their own.
 */
export function buildPlan({ phone = false, failId = null } = {}) {
    const random = mulberry32(phone ? 0x51DE : 0x0C4A);
    const factor = phone ? 1.9 : 1;
    const tasks = [];
    const phases = [];
    let cursor = 0;

    const addTask = (task, duration) => {
        const start = cursor;
        cursor += duration;
        tasks.push({ ...task, start, end: cursor, duration });
    };
    const addPhase = (key, label, duration, task = null) => {
        phases.push({ key, label, start: cursor, end: cursor + duration, task });
        cursor += duration;
    };

    // The phase and its first task share the same window: the archive row *is* the read phase.
    addPhase('read', 'Reading archive', 0, 'archive');
    addTask({
        id: 'archive',
        path: CARD.archive,
        kind: 'charx',
        bytes: CARD.bytes,
        counts: false,
        indeterminate: true,
        phase: 'read',
        detail: 'Central directory · 25 entries',
    }, 1050 * factor);
    phases[phases.length - 1].end = cursor;

    addPhase('card', 'Parsing card.json', 0, 'card');
    addTask({
        id: 'card',
        path: 'card.json',
        kind: 'json',
        bytes: 44486,
        counts: true,
        phase: 'card',
        detail: 'CCv3 upcast · lorebook 19 entries',
    }, 300 * factor);
    phases[phases.length - 1].end = cursor;

    addPhase('validate', 'Validating V3 structure', 430 * factor);

    addPhase('assets', 'Writing assets', 0);
    for (const file of FILES) {
        const sizeFactor = Math.max(0.2, file.bytes / 1650000);
        const duration = (150 + sizeFactor * 55 + random() * 90) * factor;
        addTask({
            ...file,
            counts: true,
            phase: 'assets',
            detail: file.kind === 'png' ? 'Sniff · strip · thumbnail' : 'Validate · store',
        }, duration);
        // The phase spans every asset task, so extend it as tasks are appended.
        phases[phases.length - 1].end = cursor;
    }

    addPhase('finalize', 'Finishing card', 340 * factor);

    for (const task of tasks) {
        task.fail = task.id === failId;
    }

    return { tasks, phases, duration: cursor, phone };
}

const clamp01 = (value) => Math.min(1, Math.max(0, value));

export class ImportRun {
    constructor(plan, { speed = 1, onFrame = () => {}, onTaskEnd = () => {}, onDone = () => {} } = {}) {
        this.plan = plan;
        this.speed = speed;
        this.onFrame = onFrame;
        this.onTaskEnd = onTaskEnd;
        this.onDone = onDone;
        this.time = 0;
        this.raf = 0;
        this.ended = new Set();
        this.finished = false;
        this.startedWall = 0;
        this.closedWall = 0;
    }

    snapshot() {
        const { tasks, phases, duration } = this.plan;
        let completed = 0;
        let total = 0;
        const rows = tasks.map((task) => {
            const raw = clamp01((this.time - task.start) / Math.max(1, task.duration));
            const started = this.time >= task.start;
            const ended = this.time >= task.end;
            if (task.counts) total += 1;
            if (task.counts && ended) completed += 1;
            return {
                ...task,
                progress: task.indeterminate ? Math.min(0.92, 0.12 + raw * 0.8) : raw,
                started,
                done: ended,
                failed: ended && task.fail,
            };
        });
        const activePhase = phases.find((phase) => this.time < phase.end) ?? phases[phases.length - 1];
        const current = [...rows].reverse().find((row) => row.started && !row.done) ?? null;
        // Byte totals describe the media payload only, so the MB line always ends at 36.3 MB.
        const media = rows.filter((row) => row.phase === 'assets');
        const bytesTotal = media.reduce((sum, row) => sum + row.bytes, 0);
        const bytesDone = media.reduce((sum, row) => sum + row.bytes * row.progress, 0);
        return {
            time: this.time,
            duration,
            elapsedWall: this.startedWall ? (performance.now() - this.startedWall) : 0,
            overall: clamp01(this.time / duration),
            completed,
            total,
            bytesDone,
            bytesTotal,
            rows,
            activePhase,
            current,
            finished: this.finished,
            etaMs: Math.max(0, (duration - this.time) / this.speed),
        };
    }

    start() {
        this.startedWall = performance.now();
        const tick = () => {
            const wall = performance.now() - this.startedWall;
            this.time = Math.min(wall * this.speed, this.plan.duration);

            for (const task of this.plan.tasks) {
                if (this.time >= task.end && !this.ended.has(task.id)) {
                    this.ended.add(task.id);
                    this.onTaskEnd(task);
                }
            }

            const state = this.snapshot();
            this.onFrame(state);

            if (this.time >= this.plan.duration) {
                if (!this.finished) {
                    this.finished = true;
                    this.closedWall = performance.now();
                    this.onDone(state);
                }
                return;
            }
            this.raf = requestAnimationFrame(tick);
        };
        this.raf = requestAnimationFrame(tick);
    }

    stop() {
        cancelAnimationFrame(this.raf);
    }
}

export function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    return `${Math.round(bytes / 1024)} KB`;
}

export function formatEta(ms) {
    const seconds = Math.max(0, ms / 1000);
    if (seconds < 1) return 'less than a second';
    if (seconds < 2) return 'about 1 s left';
    return `about ${Math.round(seconds)} s left`;
}
