import type { CardBackdrop, CardTheme } from './preferences';
export const CARD_PALETTES: Record<CardTheme, { background: string; end: string; ink: string; secondary: string; accent: string; rule: string }> = {
    paper: { background: '#fffefb', end: '#f8f6ef', ink: '#292c32', secondary: '#646871', accent: '#737c9c', rule: '#dfded6' },
    sage: { background: '#f3f7ef', end: '#e7eee1', ink: '#263b2d', secondary: '#526757', accent: '#6c8869', rule: '#cddac8' },
    night: { background: '#202535', end: '#141925', ink: '#f1f0e9', secondary: '#b9c0d0', accent: '#b3a7e8', rule: '#42495e' },
    ocean: { background: '#f1f8fc', end: '#e3eff8', ink: '#203e55', secondary: '#506e85', accent: '#5386a8', rule: '#c9dce9' },
    rose: { background: '#fff7f5', end: '#f8e9e5', ink: '#503634', secondary: '#846561', accent: '#bd827e', rule: '#e8cdca' },
    sand: { background: '#fcf6e9', end: '#f0e5ce', ink: '#463b2a', secondary: '#78684d', accent: '#a88c53', rule: '#ded0b3' }
};
export const CARD_BACKDROP_GRADIENTS: Record<Exclude<CardBackdrop, 'none'>, [string, string]> = {
    aurora: ['#4f8ef7', '#38d9c0'],
    sunset: ['#fca5a5', '#fcd34d'],
    matcha: ['#a7f3d0', '#d9f99d'],
    lavender: ['#a5b4fc', '#f0abfc'],
    dusk: ['#334155', '#0f172a']
};
