import type { CardBackdrop, CardTheme } from './preferences';
export const CARD_PALETTES: Record<CardTheme, { background: string; end: string; ink: string; secondary: string; accent: string; rule: string; surface: string }> = {
    paper: { background: '#fffefb', end: '#f8f6ef', ink: '#292c32', secondary: '#646871', accent: '#737c9c', rule: '#dfded6', surface: 'rgba(41, 44, 50, 0.038)' },
    sage: { background: '#f3f7ef', end: '#e7eee1', ink: '#263b2d', secondary: '#526757', accent: '#6c8869', rule: '#cddac8', surface: 'rgba(38, 59, 45, 0.048)' },
    night: { background: '#202535', end: '#141925', ink: '#f1f0e9', secondary: '#b9c0d0', accent: '#b3a7e8', rule: '#3b4257', surface: 'rgba(255, 255, 255, 0.055)' },
    ocean: { background: '#f1f8fc', end: '#e3eff8', ink: '#203e55', secondary: '#506e85', accent: '#5386a8', rule: '#c9dce9', surface: 'rgba(32, 62, 85, 0.045)' },
    rose: { background: '#fff7f5', end: '#f8e9e5', ink: '#503634', secondary: '#846561', accent: '#bd827e', rule: '#e8cdca', surface: 'rgba(80, 54, 52, 0.045)' },
    sand: { background: '#fcf6e9', end: '#f0e5ce', ink: '#463b2a', secondary: '#78684d', accent: '#a88c53', rule: '#ded0b3', surface: 'rgba(70, 59, 42, 0.045)' }
};
export const CARD_BACKDROP_GRADIENTS: Record<Exclude<CardBackdrop, 'none'>, [string, string]> = {
    linen: ['#ede0d4', '#d4d5e3'],
    mist: ['#d7e6e2', '#c3d1e6'],
    aurora: ['#c5dce9', '#d8cee8'],
    sunset: ['#f2dcd0', '#e1c6d6'],
    matcha: ['#dce8d3', '#c4dce2'],
    lavender: ['#e4d3ea', '#c8d6ea'],
    dusk: ['#2a3b4c', '#3e324a']
};
