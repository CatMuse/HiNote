import type { CardContent } from './model';
import type { CardPreferences } from './preferences';
import { wrapCardText } from './text';
export const CARD_WIDTH = 640;
export const CARD_SERIF_FONT = 'Georgia, "Songti SC", "Noto Serif CJK SC", serif';
export const CARD_SANS_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
const SERIF = CARD_SERIF_FONT;
const SANS = CARD_SANS_FONT;
export type Ink = 'ink' | 'secondary' | 'accent' | 'inverse';
export interface CardText {
    lines: string[]; x: number; y: number; width: number;
    font: string; lineHeight: number; ink: Ink; centered?: boolean; align?: 'left' | 'center' | 'right'; alpha?: number;
}
export interface CardRule { x: number; y: number; width: number; height: number; ink: 'rule' | 'accent' | 'ink'; }
export interface CardLayout {
    text: CardText[]; rules: CardRule[]; height: number;
    footer: string[]; inset: number; footerAlign: 'left' | 'center' | 'right'; hideFooterRule: boolean;
    frameBottom?: number;
}
/** Measure each composition before drawing. No layout may crop or silently omit text. */
export function composeCard(ctx: CanvasRenderingContext2D, content: CardContent, preferences: CardPreferences): CardLayout {
    const size = { small: 23, medium: 27, large: 31 }[preferences.fontSize];
    const text: CardText[] = [], rules: CardRule[] = [];
    const add = (value: string, x: number, y: number, width: number, font: string, lineHeight: number, ink: Ink = 'ink', centered = false): number => {
        ctx.font = font;
        const lines = wrapCardText(value, width, value => ctx.measureText(value).width);
        text.push({ lines, x, y, width, font, lineHeight, ink, centered });
        return y + lines.length * lineHeight;
    };
    const label = (value: string, x: number, y: number, width: number, ink: Ink = 'accent') =>
        value ? add(value, x, y, width, `600 18px ${SANS}`, 26, ink) : y;
    const notes = content.notes;
    let bottom = 0, inset = 52;
    if (preferences.layout === 'excerpt') {
        inset = 52;
        const width = CARD_WIDTH - inset * 2;
        const metaParts = [preferences.showSource ? content.source : '', preferences.showDate ? content.date : ''].filter(Boolean);
        const hasHero = !!(content.quote || metaParts.length);
        let y = 38;
        if (metaParts.length) {
            if (preferences.showSource && content.source) {
                const sourceWidth = preferences.showDate && content.date ? width - 130 : width;
                y = add(content.source, inset, y, sourceWidth, `500 15px ${SANS}`, 22, 'inverse');
            }
            if (preferences.showDate && content.date) {
                const dateY = preferences.showSource && content.source ? 38 : y;
                text.push({ lines: [content.date], x: inset, y: dateY, width, font: `400 15px ${SANS}`, lineHeight: 22, ink: 'inverse', align: preferences.showSource && content.source ? 'right' : 'left', alpha: 0.68 });
                if (!preferences.showSource || !content.source) y += 22;
            }
            y += 26;
        }
        if (content.quote) {
            const fontSize = size + 3, lineHeight = fontSize * 1.68;
            y = add(content.quote, inset, y, width, `500 ${fontSize}px ${SERIF}`, lineHeight, 'inverse');
        }
        const heroBottom = hasHero ? Math.ceil(y + 42) : 0;
        if (notes.length) {
            if (hasHero) rules.push({ x: 0, y: 0, width: CARD_WIDTH, height: heroBottom, ink: 'ink' });
            y = hasHero ? heroBottom + 34 : 42;
            y = label(content.notesLabel, inset, y, width) + 14;
            notes.forEach((note, index) => {
                if (index) y += 20;
                const fontSize = content.quote ? size - 4 : size, lineHeight = fontSize * 1.78;
                y = add(note, inset, y, width, `400 ${fontSize}px ${SANS}`, lineHeight, 'secondary');
            });
            bottom = y;
        } else {
            rules.push({ x: 0, y: 0, width: CARD_WIDTH, height: Math.max(320, heroBottom + 16), ink: 'ink' });
            bottom = heroBottom;
        }
    } else if (preferences.layout === 'letterpress') {
        inset = 64;
        const width = CARD_WIDTH - inset * 2;
        let y = 64;
        if (content.quote) {
            y = label(content.quoteLabel, inset, y, width) + 16;
            const fontSize = size + 1, lineHeight = fontSize * 1.72;
            y = add(content.quote, inset, y, width, `500 ${fontSize}px ${SERIF}`, lineHeight);
        }
        if (notes.length) {
            if (content.quote) {
                const midY = y + 26;
                rules.push({ x: inset + width / 2 - 64, y: midY, width: 46, height: 1, ink: 'rule' });
                rules.push({ x: inset + width / 2 + 18, y: midY, width: 46, height: 1, ink: 'rule' });
                add('❖', inset + width / 2 - 12, midY - 9, 24, `400 13px ${SANS}`, 18, 'accent', true);
                y += 50;
            }
            y = label(content.notesLabel, inset, y, width) + 14;
            notes.forEach((note, index) => {
                if (index) y += 20;
                const fontSize = content.quote ? size - 4 : size, lineHeight = fontSize * 1.8;
                y = add(note, inset, y, width, `400 ${fontSize}px ${SANS}`, lineHeight, 'secondary');
            });
        }
        bottom = y + 26;
    } else if (preferences.layout === 'notebook') {
        inset = 68;
        const width = 528, quoteHeight = Math.ceil(size * 1.65 / 8) * 8;
        let y = 42;
        const ruledText = (value: string, top: number, fontSize: number, lineHeight: number, ink: Ink) => {
            const end = add(value, inset, top, width, `400 ${fontSize}px ${SANS}`, lineHeight, ink);
            for (let line = top; line < end; line += lineHeight) {
                rules.push({ x: inset - 8, y: line + lineHeight - 7, width: width + 8, height: .6, ink: 'rule' });
            }
            return end;
        };
        if (content.quote) {
            y = label(content.quoteLabel, inset, y, width) + 16;
            y = ruledText(content.quote, y, size - 1, quoteHeight, 'ink');
        }
        if (notes.length) {
            if (content.quote) y += 28;
            y = label(content.notesLabel, inset, y, width) + 16;
            notes.forEach((note, index) => {
                if (index) y += 18;
                const fontSize = size - 4, lineHeight = Math.ceil(fontSize * 1.8 / 8) * 8;
                add(String(index + 1).padStart(2, '0'), 20, y + Math.round((fontSize - 15) / 2), 28, `600 15px ${SANS}`, 22, 'accent');
                y = ruledText(note, y, fontSize, lineHeight, 'secondary');
            });
        }
        bottom = y;
        rules.push({ x: 51, y: 28, width: 1, height: bottom - 12, ink: 'accent' });
    } else {
        inset = 52;
        let y = 42;
        if (content.quote) {
            y = label(content.quoteLabel, inset, y, 536) + 18;
            const fontSize = size + 1, lineHeight = fontSize * 1.7;
            y = add(content.quote, inset, y, 536, `500 ${fontSize}px ${SERIF}`, lineHeight);
        }
        if (notes.length) {
            if (content.quote) {
                rules.push({ x: inset, y: y + 22, width: 32, height: 2, ink: 'accent' });
                y += 40;
            }
            y = label(content.notesLabel, inset, y, 536) + 14;
            notes.forEach((note, index) => {
                if (index) y += 22;
                const fontSize = content.quote ? size - 5 : size, lineHeight = fontSize * 1.75;
                y = add(note, inset, y, 536, `400 ${fontSize}px ${SANS}`, lineHeight, 'secondary');
            });
        }
        bottom = y;
    }
    const footerText = preferences.layout === 'excerpt'
        ? ''
        : [preferences.showSource ? content.source : '', preferences.showDate ? content.date : ''].filter(Boolean).join('  ·  ');
    ctx.font = `400 18px ${SANS}`;
    const footerMaxWidth = preferences.layout === 'letterpress'
        ? CARD_WIDTH - 24 - 52
        : CARD_WIDTH - inset - (preferences.layout === 'notebook' ? 44 : inset);
    const footer = footerText ? wrapCardText(footerText, footerMaxWidth, value => ctx.measureText(value).width) : [];
    const frameBottom = preferences.layout === 'letterpress' ? Math.ceil(bottom + 14) : undefined;
    const height = preferences.layout === 'letterpress'
        ? Math.ceil((frameBottom ?? bottom) + (footer.length ? 24 + footer.length * 28 + 26 : 24))
        : preferences.layout === 'excerpt'
            ? Math.ceil(bottom + (notes.length ? 44 : 16))
            : Math.ceil(bottom + 48 + (footer.length ? 32 + footer.length * 28 : 0));
    return { text, rules, height, footer, inset, footerAlign: 'left', hideFooterRule: preferences.layout === 'notebook' || preferences.layout === 'letterpress', frameBottom };
}
export const CARD_FOOTER_FONT = `400 18px ${SANS}`;
