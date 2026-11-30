/**
 * The planner's looks. A theme is a set of design tokens and a few reshaped
 * components, switched by `data-theme` on the root element (see the SCSS
 * partials). Light and dark are separate from this: every theme has both,
 * and follows the device. So are colors: a palette recolors whichever theme
 * is on, and changes nothing else.
 *
 * To add a theme: give it an entry here and in `User::THEMES` on the server,
 * and a `_theme-<id>.scss` partial. To add a palette: an entry here and in
 * `User::PALETTES`, and its hues in `_palettes.scss`.
 */
export const THEMES = [
    {
        id: 'fun',
        name: 'Fun Theme',
        description:
            'A hand-kept bullet journal: dotted paper, inked boxes, handwriting and highlighter.',
        // The browser and status bar color, light and dark.
        chrome: { light: '#fbf8f1', dark: '#1b1a21' },
    },
    {
        id: 'clean',
        name: 'Clean Theme',
        description:
            'Calm and precise, in the style of a system app: the system typeface, white cards and one blue tint.',
        chrome: { light: '#f2f2f7', dark: '#000000' },
    },
    {
        id: 'mine',
        name: 'My Theme',
        description:
            'Natural and grown-up, over a landscape or a photo of your own, with each part of the page in its own earthy color.',
        chrome: { light: '#efe8da', dark: '#1c1a15' },
    },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

type Palette = {
    id: string;
    name: string;
    note: string;
    /** What it looks like, for the picker. */
    swatches: string[];
    chrome?: { light: string; dark: string };
};

export const PALETTES = [
    {
        id: 'theme',
        name: 'Theme colors',
        note: 'The theme’s own',
        swatches: ['#4f7358', '#b5654a', '#b07d2b', '#4f7286'],
    },
    {
        id: 'rwb',
        name: 'Red, white & blue',
        note: 'Game day, July 4th',
        swatches: ['#1f4e9e', '#c8202f', '#ffffff', '#2a4f8c'],
        chrome: { light: '#e9eef7', dark: '#111827' },
    },
    {
        id: 'christmas',
        name: 'Christmas',
        note: 'Red and green',
        swatches: ['#1f6b45', '#b3262e', '#f5eedd', '#a87b1e'],
        chrome: { light: '#eef2e8', dark: '#121c16' },
    },
    {
        id: 'halloween',
        name: 'Halloween',
        note: 'Orange and purple',
        swatches: ['#c65d12', '#6a3d9a', '#2a2333', '#5b7f2a'],
        chrome: { light: '#f5ebe0', dark: '#1a1521' },
    },
    {
        id: 'spring',
        name: 'Spring',
        note: 'Easter, first blooms',
        swatches: ['#c0567f', '#4f8a4c', '#7c66b0', '#a9811f'],
        chrome: { light: '#f5eef3', dark: '#1d181e' },
    },
] as const satisfies readonly Palette[];

export type PaletteId = (typeof PALETTES)[number]['id'];

/** The pictures My Theme can sit on. "photo" is one the person uploaded. */
export const BACKGROUNDS = [
    { id: 'hills', name: 'Hills' },
    { id: 'forest', name: 'Forest' },
    { id: 'lake', name: 'Mountain lake' },
    { id: 'dunes', name: 'Dunes' },
    { id: 'plain', name: 'None' },
    { id: 'photo', name: 'My photo' },
] as const;

export type BackgroundId = (typeof BACKGROUNDS)[number]['id'];

const THEME_KEY = 'planner.theme';
const PALETTE_KEY = 'planner.palette';

export const isTheme = (value: unknown): value is ThemeId =>
    THEMES.some((theme) => theme.id === value);

/**
 * Switch the page to a theme and palette, and remember them on this device so
 * the next visit can be drawn in them straight away, before the session has loaded.
 */
export function applyTheme(themeId: string, paletteId: string = 'theme'): void {
    const theme = THEMES.find(({ id }) => id === themeId) ?? THEMES[0];
    const palette: Palette = PALETTES.find(({ id }) => id === paletteId) ?? PALETTES[0];

    document.documentElement.dataset.theme = theme.id;
    document.documentElement.dataset.palette = palette.id;

    for (const mode of ['light', 'dark'] as const) {
        document
            .querySelector(`meta[name="theme-color"][media*="${mode}"]`)
            ?.setAttribute('content', (palette.chrome ?? theme.chrome)[mode]);
    }

    try {
        window.localStorage.setItem(THEME_KEY, theme.id);
        window.localStorage.setItem(PALETTE_KEY, palette.id);
    } catch {
        // Private browsing: the theme still applies for this visit.
    }
}
