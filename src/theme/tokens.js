// Single source of truth for the dark-only CCv3 editor visual language.
export const tokens = {
    color: {
        bg: '#272727',
        bgDeep: '#1E1E1E',
        surface: '#2F2F2F',
        surfaceRaised: '#363636',
        border: '#404040',
        // Input borders need 3:1 against the surrounding paper (WCAG 1.4.11), not just the fill.
        inputBorder: '#7A7A7A',
        text: '#F2F0E9',
        textMuted: '#B3B3B3',
        textPlaceholder: '#8F8F8F',
        textDisabled: '#747474',
        orange: '#FF652F',
        yellow: '#FFE400',
        yellowMuted: '#EBD200',
        jade: '#14A76C',
        onAccent: '#171717',
    },
    font: {
        body: "'Inter Variable', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        display: "'Space Grotesk Variable', 'Space Grotesk', 'Inter Variable', sans-serif",
        mono: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace",
    },
    shape: {
        input: 8,
        surface: 12,
    },
};
