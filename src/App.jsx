import { useCallback, useEffect, useState } from 'react';

import AppProviders from './app/AppProviders';
import { EDITOR_SECTIONS } from './app/editorSections';
import AppShell from './components/layout/AppShell';
import CardWorkspace from './components/workspace/CardWorkspace';

const SECTION_COUNT = 9;

function sectionFromHash() {
    if (typeof window === 'undefined') return 0;
    const slug = window.location.hash.replace(/^#\/?/, '').trim();
    const index = EDITOR_SECTIONS.findIndex((section) => section.slug === slug);
    return index >= 0 ? index : 0;
}

function writeSectionHash(value) {
    if (typeof window === 'undefined') return;
    const section = EDITOR_SECTIONS[value] ?? EDITOR_SECTIONS[0];
    const next = `#${section.slug}`;
    if (window.location.hash !== next) {
        window.history.replaceState(null, '', next);
    }
}

function useSectionShortcuts(setSection) {
    useEffect(() => {
        const handleKeyDown = (event) => {
            if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

            const match = /^Digit([1-9])$/.exec(event.code);
            if (!match) return;

            const index = Number.parseInt(match[1], 10) - 1;
            if (index >= SECTION_COUNT) return;

            event.preventDefault();
            setSection(index);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [setSection]);
}

function App() {
    const [sectionIndex, setSectionIndex] = useState(sectionFromHash);

    const changeSection = useCallback((value) => {
        setSectionIndex(value);
        writeSectionHash(value);
    }, []);

    useEffect(() => {
        writeSectionHash(sectionIndex);
    }, [sectionIndex]);

    useEffect(() => {
        const handleHashChange = () => setSectionIndex(sectionFromHash());
        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, []);

    useSectionShortcuts(changeSection);

    return (
        <AppProviders>
            <AppShell activeSection={sectionIndex} onSectionChange={changeSection}>
                <CardWorkspace activeSection={sectionIndex} onSectionChange={changeSection} />
            </AppShell>
        </AppProviders>
    );
}

export default App;
