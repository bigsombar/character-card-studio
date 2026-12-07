import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, test } from 'vitest';

import DesktopImportProgress from './DesktopImportProgress';
import MobileImportProgress from './MobileImportProgress';

const files = [
    { id: 'card', path: 'card.json', bytes: 44486, kind: 'card', state: 'done', progress: 1, detail: '' },
    { id: 'a', path: 'assets/emotion/images/happy.png', bytes: 1631659, kind: 'asset', state: 'done', progress: 1, detail: '' },
    { id: 'b', path: 'assets/emotion/images/amused.png', bytes: 1752949, kind: 'asset', state: 'active', progress: 0.45, detail: 'Sniff · strip · thumbnail' },
    { id: 'c', path: 'assets/emotion/images/soft.png', bytes: 1664595, kind: 'asset', state: 'queued', progress: 0, detail: '' },
];

const state = {
    active: true,
    visible: true,
    done: false,
    format: 'CHARX',
    fileName: 'Nora Bennett.charx',
    bytes: 38105307,
    entryCount: 25,
    stage: 'assets',
    files,
    current: files[2],
    total: 4,
    completed: 2,
    skipped: 0,
    assetsTotal: 3,
    assetsDone: 1,
    bytesTotal: 5093689,
    bytesDone: 2464972,
    mediaBytesTotal: 5049203,
    mediaBytesDone: 2420486,
    overall: 0.4839,
    etaMs: 4200,
    startedAt: 0,
};

describe('import progress views', () => {
    test('desktop pipeline shows stages, the active file and byte totals', () => {
        const { container } = render(<DesktopImportProgress descriptionId="desc" state={state} titleId="title" />);

        expect(screen.getByRole('heading', { name: 'Nora Bennett.charx' })).toBeTruthy();
        expect(screen.getByRole('heading').id).toBe('title');
        expect(container.querySelector('.ip-pct').textContent).toBe('48%');
        expect(container.querySelector('.ip-big').textContent).toBe('2');

        const steps = [...container.querySelectorAll('.ip-step')];
        expect(steps.map((step) => step.className)).toEqual([
            'ip-step is-done',
            'ip-step is-done',
            'ip-step is-done',
            'ip-step is-active',
            'ip-step is-pending',
        ]);

        expect(screen.getByRole('progressbar', { name: 'Import progress' }).getAttribute('aria-valuenow')).toBe('48');
        expect(screen.getByRole('progressbar', { name: 'Current file' }).getAttribute('aria-valuenow')).toBe('45');
        expect(screen.getByText('assets/emotion/images/amused.png')).toBeTruthy();
        expect(screen.getByText('assets/emotion/images/soft.png')).toBeTruthy();
        expect(screen.getByText('Sniff · strip · thumbnail')).toBeTruthy();
        expect(screen.getByText('2.3 of 4.8 MB')).toBeTruthy();
        expect(screen.getByText('about 4 s left')).toBeTruthy();
    });

    test('desktop pipeline marks skipped files without hiding the import', () => {
        const { container } = render(
            <DesktopImportProgress descriptionId="desc" state={{ ...state, skipped: 1 }} titleId="title" />,
        );
        expect(container.querySelector('.ip-chip--fail').textContent).toBe('1 skipped');
    });

    test('mobile view uses four phases and one tick per asset', () => {
        const { container } = render(<MobileImportProgress state={state} titleId="title" />);

        expect(container.querySelector('.ip-m5-pct').textContent).toBe('48%');
        expect(container.querySelectorAll('.ip-phase')).toHaveLength(4);
        expect([...container.querySelectorAll('.ip-phase .t')].map((el) => el.textContent))
            .toEqual(['Archive', 'Card JSON', 'Assets', 'Save']);
        expect(container.querySelector('.ip-m5-cap').textContent).toBe('2 of 4 files · 2.3 MB of 4.8 MB');

        const ticks = [...container.querySelectorAll('.ip-ticks i')];
        expect(ticks).toHaveLength(3);
        expect(ticks.map((tick) => tick.className)).toEqual(['is-done', 'is-active', '']);

        expect(screen.getByText('✓ assets/emotion/images/happy.png')).toBeTruthy();
        expect(screen.getByRole('progressbar', { name: 'Current file' }).getAttribute('aria-valuenow')).toBe('45');
    });

    test('mobile view reports skipped files in orange copy', () => {
        const { container } = render(<MobileImportProgress state={{ ...state, skipped: 2 }} titleId="title" />);
        const skipped = container.querySelector('.ip-m5-foot .is-warn');
        expect(skipped.textContent).toBe('2 skipped');
    });

    test('views have no axe violations', async () => {
        const desktop = render(<DesktopImportProgress descriptionId="desc" state={state} titleId="title" />);
        const results = await axe.run(desktop.container, { rules: { 'color-contrast': { enabled: false } } });
        expect(results.violations.map((violation) => violation.id)).toEqual([]);
        desktop.unmount();

        const mobile = render(<MobileImportProgress state={state} titleId="title" />);
        const mobileResults = await axe.run(mobile.container, { rules: { 'color-contrast': { enabled: false } } });
        expect(mobileResults.violations.map((violation) => violation.id)).toEqual([]);
    });
});
