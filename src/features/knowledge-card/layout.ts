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
    font: string; lineHeight: number; ink: Ink; centered?: boolean;
}
export interface CardRule { x: number; y: number; width: number; height: number; ink: 'rule' | 'accent' | 'ink'; rounded?: boolean; }
export interface CardEditableRegion {
    kind: 'quote' | 'note' | 'source';
    index?: number;
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    lineHeight: number;
    fontFamily: 'serif' | 'sans';
    fontWeight: number;
    baselineShift: number;
    ink: Ink;
    centered?: boolean;
}
export interface CardLayout {
    text: CardText[]; rules: CardRule[]; regions: CardEditableRegion[]; height: number;
    footer: string[]; inset: number; centeredFooter: boolean;
}
/** Measure each composition before drawing. No layout may crop or silently omit text. */
export function composeCard(ctx: CanvasRenderingContext2D, content: CardContent, preferences: CardPreferences): CardLayout {
    const size = { small: 23, medium: 27, large: 31 }[preferences.fontSize];
    const text: CardText[] = [], rules: CardRule[] = [], regions: CardEditableRegion[] = [];
    const measureBaselineShift = (lineHeight: number, fontSize: number): number => {
        const prev = ctx.textBaseline;
        ctx.textBaseline = 'top';
        const top = ctx.measureText('H永');
        ctx.textBaseline = 'alphabetic';
        const alpha = ctx.measureText('H永');
        ctx.textBaseline = prev;
        if (
            typeof top.actualBoundingBoxAscent === 'number' &&
            typeof alpha.actualBoundingBoxAscent === 'number' &&
            typeof alpha.fontBoundingBoxAscent === 'number' &&
            typeof alpha.fontBoundingBoxDescent === 'number'
        ) {
            const canvasBaseline = alpha.actualBoundingBoxAscent - top.actualBoundingBoxAscent;
            const cssFontBox = alpha.fontBoundingBoxAscent + alpha.fontBoundingBoxDescent;
            const cssBaseline = (lineHeight - cssFontBox) / 2 + alpha.fontBoundingBoxAscent;
            return cssBaseline - canvasBaseline;
        }
        return Math.max(0, (lineHeight - fontSize * 1.3) / 2);
    };
    const add = (value: string, x: number, y: number, width: number, font: string, lineHeight: number, ink: Ink = 'ink', centered = false): number => {
        ctx.font = font;
        const lines = wrapCardText(value, width, value => ctx.measureText(value).width);
        text.push({ lines, x, y, width, font, lineHeight, ink, centered });
        return y + lines.length * lineHeight;
    };
    const label = (value: string, x: number, y: number, width: number, ink: Ink = 'accent') =>
        value ? add(value, x, y, width, `600 18px ${SANS}`, 26, ink) : y;
    const notes = content.notes;
    let bottom = 0, inset = 48;
    if (preferences.layout === 'notebook') {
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
            const start = y, fontSize = size - 1;
            y = ruledText(content.quote, y, fontSize, quoteHeight, 'ink');
            regions.push({ kind: 'quote', x: inset, y: start, width, height: y - start, fontSize, lineHeight: quoteHeight, fontFamily: 'sans', fontWeight: 400, baselineShift: measureBaselineShift(quoteHeight, fontSize), ink: 'ink' });
        }
        if (notes.length) {
            if (content.quote) y += 28;
            y = label(content.notesLabel, inset, y, width) + 16;
            notes.forEach((note, index) => {
                if (index) y += 18;
                const start = y, fontSize = size - 4, lineHeight = Math.ceil(fontSize * 1.8 / 8) * 8;
                add(String(index + 1).padStart(2, '0'), 20, y + Math.round((fontSize - 15) / 2), 28, `600 15px ${SANS}`, 22, 'accent');
                y = ruledText(note, y, fontSize, lineHeight, 'secondary');
                regions.push({ kind: 'note', index, x: inset, y: start, width, height: y - start, fontSize, lineHeight, fontFamily: 'sans', fontWeight: 400, baselineShift: measureBaselineShift(lineHeight, fontSize), ink: 'secondary' });
            });
        }
        bottom = y;
        rules.push({ x: 51, y: 28, width: 1, height: bottom - 12, ink: 'accent' });
    } else {
        inset = 52;
        let y = 42;
        if (content.quote) {
            y = label(content.quoteLabel, inset, y, 536) + 18;
            const start = y, fontSize = size + 1, lineHeight = fontSize * 1.7;
            y = add(content.quote, inset, y, 536, `500 ${fontSize}px ${SERIF}`, lineHeight);
            regions.push({ kind: 'quote', x: inset, y: start, width: 536, height: y - start, fontSize, lineHeight, fontFamily: 'serif', fontWeight: 500, baselineShift: measureBaselineShift(lineHeight, fontSize), ink: 'ink' });
        }
        if (notes.length) {
            if (content.quote) {
                rules.push({ x: inset, y: y + 22, width: 32, height: 2, ink: 'accent' });
                y += 40;
            }
            y = label(content.notesLabel, inset, y, 536) + 14;
            notes.forEach((note, index) => {
                if (index) y += 22;
                const start = y, fontSize = content.quote ? size - 5 : size, lineHeight = fontSize * 1.75;
                y = add(note, inset, y, 536, `400 ${fontSize}px ${SANS}`, lineHeight, 'secondary');
                regions.push({ kind: 'note', index, x: inset, y: start, width: 536, height: y - start, fontSize, lineHeight, fontFamily: 'sans', fontWeight: 400, baselineShift: measureBaselineShift(lineHeight, fontSize), ink: 'secondary' });
            });
        }
        bottom = y;
    }
    const footerText = [preferences.showSource ? content.source : '', preferences.showDate ? content.date : ''].filter(Boolean).join('  ·  ');
    ctx.font = `400 18px ${SANS}`;
    const footer = footerText ? wrapCardText(footerText, CARD_WIDTH - inset - (preferences.layout === 'notebook' ? 44 : inset), value => ctx.measureText(value).width) : [];
    const height = Math.ceil(bottom + 48 + (footer.length ? 32 + footer.length * 28 : 0));
    return { text, rules, regions, height, footer, inset, centeredFooter: false };
}
export const CARD_FOOTER_FONT = `400 18px ${SANS}`;
