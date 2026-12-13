import type { CardContent } from './model';
import type { CardPreferences } from './preferences';
import { wrapCardText } from './text';
import { wrapMarkdownText, type MarkdownRun } from './markdown';
export const CARD_WIDTH = 640;
export const CARD_SERIF_FONT = 'Georgia, "Songti SC", "Noto Serif CJK SC", serif';
export const CARD_SANS_FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
export const CARD_MONO_FONT = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
const SERIF = CARD_SERIF_FONT;
const SANS = CARD_SANS_FONT;
export type Ink = 'ink' | 'secondary' | 'accent';
export interface CardTextStyle { size: number; weight: number; family: string; }
export function formatRunFont(base: CardTextStyle, run: MarkdownRun): string {
    const italic = run.italic && !run.code ? 'italic ' : '';
    const weight = run.bold ? 700 : base.weight;
    const size = run.code ? Math.round(base.size * 0.88) : base.size;
    const family = run.code ? CARD_MONO_FONT : base.family;
    return `${italic}${weight} ${size}px ${family}`;
}
export interface CardText {
    lines: string[]; x: number; y: number; width: number;
    font: string; lineHeight: number; ink: Ink; centered?: boolean; align?: 'left' | 'center' | 'right'; alpha?: number;
    styledLines?: MarkdownRun[][];
    baseStyle?: CardTextStyle;
}
export interface CardRule {
    x: number; y: number; width: number; height: number;
    ink: 'rule' | 'accent' | 'ink' | 'surface';
    radius?: number;
    stroke?: 'rule' | 'accent';
    alpha?: number;
    strokeAlpha?: number;
    fadeRight?: boolean;
    icon?: 'bookmark';
}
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
    const addRich = (value: string, x: number, y: number, width: number, baseStyle: CardTextStyle, lineHeight: number, ink: Ink = 'ink', centered = false): number => {
        const font = `${baseStyle.weight} ${baseStyle.size}px ${baseStyle.family}`;
        const styledLines = wrapMarkdownText(value, width, (segment, run) => {
            ctx.font = formatRunFont(baseStyle, run);
            return ctx.measureText(segment).width;
        });
        const lines = styledLines.map(line => line.map(run => run.text).join(''));
        text.push({ lines, styledLines, baseStyle, x, y, width, font, lineHeight, ink, centered });
        return y + styledLines.length * lineHeight;
    };
    const label = (value: string, x: number, y: number, width: number, ink: Ink = 'accent') =>
        value ? add(value, x, y, width, `600 18px ${SANS}`, 26, ink) : y;
    const notes = content.notes;
    let bottom = 0, inset = 52;
    if (preferences.layout === 'excerpt') {
        inset = 48;
        const width = CARD_WIDTH - inset * 2;
        const hasSource = !!(preferences.showSource && content.source);
        const hasDate = !!(preferences.showDate && content.date);
        let y = 42;
        if (hasSource || hasDate) {
            // Refined UI header: tinted squircle bookmark chip + source on left, glowing-dot date pill on right.
            rules.push({ x: inset, y, width: 36, height: 36, ink: 'accent', alpha: 0.11, radius: 11, stroke: 'accent', strokeAlpha: 0.28, icon: 'bookmark' });
            let pillWidth = 0;
            if (hasDate) {
                ctx.font = `500 12.5px ${SANS}`;
                const dateTextWidth = ctx.measureText(content.date).width;
                pillWidth = Math.min(200, Math.ceil(dateTextWidth + 36));
                const pillX = inset + width - pillWidth;
                rules.push({ x: pillX, y: y + 5, width: pillWidth, height: 26, ink: 'surface', radius: 13, stroke: 'rule', strokeAlpha: 0.85 });
                rules.push({ x: pillX + 9, y: y + 12.5, width: 11, height: 11, ink: 'accent', alpha: 0.2, radius: 5.5 });
                rules.push({ x: pillX + 12, y: y + 15.5, width: 5, height: 5, ink: 'accent', radius: 2.5 });
                text.push({ lines: [content.date], x: pillX + 24, y: y + 11.5, width: pillWidth - 34, font: `500 12.5px ${SANS}`, lineHeight: 15, ink: 'secondary' });
            }
            if (hasSource) {
                const sourceX = inset + 48;
                const sourceWidth = Math.max(120, width - 48 - (pillWidth ? pillWidth + 14 : 0));
                const sourceEnd = add(content.source, sourceX, y + 7, sourceWidth, `600 16px ${SANS}`, 22, 'ink');
                y = Math.max(y + 36, sourceEnd);
            } else {
                y += 36;
            }
            rules.push({ x: inset, y: y + 22, width, height: 1, ink: 'rule', fadeRight: true });
            y += 48;
        }
        if (content.quote) {
            const fontSize = size + 1, lineHeight = fontSize * 1.68;
            y = addRich(content.quote, inset, y, width, { size: fontSize, weight: 500, family: SANS }, lineHeight, 'ink');
            if (notes.length) {
                rules.push({ x: inset, y: y + 20, width: 40, height: 2.5, ink: 'accent', radius: 1.25, fadeRight: true });
                y += 44;
            }
        }
        if (notes.length) {
            const boxTop = y;
            const boxPadX = 24, boxPadY = 22;
            let innerY = boxTop + boxPadY;
            const innerWidth = width - boxPadX * 2;
            rules.push({ x: inset + boxPadX - 3, y: innerY + 4.5, width: 11, height: 11, ink: 'accent', alpha: 0.2, radius: 5.5 });
            rules.push({ x: inset + boxPadX, y: innerY + 7.5, width: 5, height: 5, ink: 'accent', radius: 2.5 });
            text.push({ lines: [content.notesLabel], x: inset + boxPadX + 14, y: innerY + 1, width: innerWidth - 14, font: `600 13px ${SANS}`, lineHeight: 19, ink: 'accent' });
            innerY += 32;
            notes.forEach((note, index) => {
                if (index) {
                    rules.push({ x: inset + boxPadX, y: innerY + 8, width: innerWidth, height: 1, ink: 'rule', alpha: 0.55 });
                    innerY += 20;
                }
                const fontSize = content.quote ? size - 4 : size - 1, lineHeight = fontSize * 1.74;
                innerY = addRich(note, inset + boxPadX, innerY, innerWidth, { size: fontSize, weight: 400, family: SANS }, lineHeight, 'secondary');
            });
            const boxHeight = innerY - boxTop + boxPadY;
            rules.unshift({ x: inset, y: boxTop, width, height: boxHeight, ink: 'surface', radius: 16, stroke: 'rule', strokeAlpha: 0.85 });
            y = boxTop + boxHeight;
        }
        bottom = y;
    } else if (preferences.layout === 'letterpress') {
        inset = 64;
        const width = CARD_WIDTH - inset * 2;
        let y = 64;
        if (content.quote) {
            y = label(content.quoteLabel, inset, y, width) + 16;
            const fontSize = size + 1, lineHeight = fontSize * 1.72;
            y = addRich(content.quote, inset, y, width, { size: fontSize, weight: 500, family: SERIF }, lineHeight);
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
                y = addRich(note, inset, y, width, { size: fontSize, weight: 400, family: SANS }, lineHeight, 'secondary');
            });
        }
        bottom = y + 26;
    } else if (preferences.layout === 'notebook') {
        inset = 68;
        const width = 528, quoteHeight = Math.ceil(size * 1.65 / 8) * 8;
        let y = 42;
        const ruledText = (value: string, top: number, fontSize: number, lineHeight: number, ink: Ink) => {
            const end = addRich(value, inset, top, width, { size: fontSize, weight: 400, family: SANS }, lineHeight, ink);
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
            y = addRich(content.quote, inset, y, 536, { size: fontSize, weight: 500, family: SERIF }, lineHeight);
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
                y = addRich(note, inset, y, 536, { size: fontSize, weight: 400, family: SANS }, lineHeight, 'secondary');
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
            ? Math.ceil(bottom + 44)
            : Math.ceil(bottom + 48 + (footer.length ? 32 + footer.length * 28 : 0));
    return { text, rules, height, footer, inset, footerAlign: 'left', hideFooterRule: preferences.layout === 'notebook' || preferences.layout === 'letterpress', frameBottom };
}
export const CARD_FOOTER_FONT = `400 18px ${SANS}`;
