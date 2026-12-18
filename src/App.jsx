import { useCallback, useEffect, useRef, useState } from 'react';

import AppProviders from './app/AppProviders';
import { useNavigationGuard } from './app/NavigationGuardContext';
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

function AppContent() {
    const [sectionIndex, setSectionIndex] = useState(sectionFromHash);
    const sectionRef = useRef(sectionIndex);
    sectionRef.current = sectionIndex;
    const { confirmNavigation } = useNavigationGuard();

    const changeSection = useCallback((value) => {
        if (value === sectionRef.current) return;
        confirmNavigation(
            () => {
                setSectionIndex(value);
                writeSectionHash(value);
            },
            () => writeSectionHash(sectionRef.current),
        );
    }, [confirmNavigation]);

    useEffect(() => {
        writeSectionHash(sectionIndex);
    }, [sectionIndex]);

    useEffect(() => {
        const handleHashChange = () => {
            const target = sectionFromHash();
            if (target === sectionRef.current) return;
            confirmNavigation(
                () => setSectionIndex(target),
                () => writeSectionHash(sectionRef.current),
            );
        };
        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, [confirmNavigation]);

    useSectionShortcuts(changeSection);

    return (
        <AppShell activeSection={sectionIndex} onSectionChange={changeSection}>
            <CardWorkspace activeSection={sectionIndex} onSectionChange={changeSection} />
        </AppShell>
    );
}

function App() {
    return (
        <AppProviders>
            <AppContent />
        </AppProviders>
    );
}

export default App;
