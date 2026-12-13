/** Only appearance is persisted. Content, source names and selections stay in memory. */
export const CARD_THEMES = ['paper', 'sage', 'night', 'ocean', 'rose', 'sand'] as const;
export type CardTheme = typeof CARD_THEMES[number];
export const CARD_LAYOUTS = ['editorial', 'excerpt', 'letterpress', 'notebook'] as const;
export type CardLayoutId = typeof CARD_LAYOUTS[number];
export const CARD_BACKDROPS = ['none', 'linen', 'mist', 'aurora', 'sunset', 'matcha', 'lavender', 'dusk'] as const;
export type CardBackdrop = typeof CARD_BACKDROPS[number];
export interface CardPreferences {
    layout: CardLayoutId;
    theme: CardTheme;
    backdrop: CardBackdrop;
    format: 'auto' | 'square' | 'portrait';
    fontSize: 'small' | 'medium' | 'large';
    showSource: boolean;
    showDate: boolean;
}
export function normalizeCardPreferences(value?: unknown): CardPreferences {
    const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    return {
        layout: CARD_LAYOUTS.includes(raw.layout as CardLayoutId) ? raw.layout as CardLayoutId : 'editorial',
        theme: CARD_THEMES.includes(raw.theme as CardTheme) ? raw.theme as CardTheme : 'paper',
        backdrop: CARD_BACKDROPS.includes(raw.backdrop as CardBackdrop) ? raw.backdrop as CardBackdrop : 'none',
        format: raw.format === 'square' || raw.format === 'portrait' ? raw.format : 'auto',
        fontSize: raw.fontSize === 'small' || raw.fontSize === 'large' ? raw.fontSize : 'medium',
        showSource: raw.showSource !== false,
        showDate: raw.showDate === true
    };
}
