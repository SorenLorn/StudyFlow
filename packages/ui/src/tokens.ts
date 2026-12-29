export const tokens = {
  color: {
    ink: '#1b2a4a',
    inkSoft: '#48566f',
    inkFaint: '#7c879b',
    paper: '#f3f6fb',
    surface: '#ffffff',
    rule: '#d8e0ee',
    ruleStrong: '#b9c5da',
    cobalt: '#2743c7',
    cobaltStrong: '#1c3299',
    cobaltSoft: '#e7ecfb',
    marker: '#f5e252',
    markerSoft: '#fbf4b6',
    teal: '#0e7c66',
    tealSoft: '#e2f4ef',
    danger: '#b42318',
    dangerStrong: '#961b12',
    dangerSoft: '#fdecea',
  },
  font: {
    ui: "'Avenir Next', 'Segoe UI', system-ui, -apple-system, sans-serif",
    reading: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, Georgia, serif",
    mono: "ui-monospace, 'Cascadia Mono', 'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
  },
  radius: {
    sm: '4px',
    md: '8px',
    lg: '12px',
  },
  shadow: {
    card: '0 1px 0 rgba(27, 42, 74, 0.05), 0 10px 28px -16px rgba(27, 42, 74, 0.25)',
  },
} as const;

export type StudyFlowTokens = typeof tokens;
