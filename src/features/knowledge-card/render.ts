import type { CardContent } from './model';
import type { CardPreferences } from './preferences';
import { CARD_BACKDROP_GRADIENTS, CARD_PALETTES } from './themes';
import { cleanCardText } from './text';
import { composeCard, CARD_WIDTH, CARD_FOOTER_FONT, type CardEditableRegion, type CardText } from './layout';
export class CardRenderError extends Error {
    constructor(public reason: 'empty' | 'long' | 'fit' | 'canvas') { super(reason); }
}
export interface CardRenderedRegion extends CardEditableRegion {
    color: string;
    background: string;
    accent: string;
}
export interface DrawnCard {
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
    logicalWidth: number;
    logicalHeight: number;
    regions: CardRenderedRegion[];
}
export interface CardImage extends DrawnCard {
    blob: Blob;
}
const SCALE = 2, MAX_HEIGHT = 3000, BACKDROP_PAD = 36, CARD_RADIUS = 14;
/** Draw the exact card onto a Canvas synchronously (~2ms) for instant preview or PNG export. */
export function drawKnowledgeCard(doc: Document, content: CardContent, preferences: CardPreferences, scale = SCALE): DrawnCard {
    content = { ...content, quote: cleanCardText(content.quote), notes: content.notes.map(cleanCardText).filter(Boolean), source: cleanCardText(content.source) };
    if (!content.quote && !content.notes.length) throw new CardRenderError('empty');
    if ([content.quote, ...content.notes, content.source].join('').length > 16000) throw new CardRenderError('long');
    const canvas = doc.adoptNode(createEl('canvas'));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new CardRenderError('canvas');
    try {
        const plan = composeCard(ctx, content, preferences);
        const innerHeight = preferences.format === 'auto' ? Math.max(320, plan.height) : preferences.format === 'square' ? CARD_WIDTH : 854;
        if (plan.height > innerHeight) throw new CardRenderError('fit');
        const backdrop = preferences.backdrop && preferences.backdrop !== 'none' ? CARD_BACKDROP_GRADIENTS[preferences.backdrop] : null;
        const pad = backdrop ? BACKDROP_PAD : 0;
        const logicalWidth = CARD_WIDTH + pad * 2;
        const logicalHeight = innerHeight + pad * 2;
        if (logicalHeight > MAX_HEIGHT) throw new CardRenderError('long');
        canvas.width = Math.round(logicalWidth * scale); canvas.height = Math.round(logicalHeight * scale);
        ctx.scale(scale, scale);
        const palette = CARD_PALETTES[preferences.theme];
        if (backdrop) {
            const outer = ctx.createLinearGradient(0, 0, logicalWidth, logicalHeight);
            outer.addColorStop(0, backdrop[0]); outer.addColorStop(1, backdrop[1]);
            ctx.fillStyle = outer; ctx.fillRect(0, 0, logicalWidth, logicalHeight);
            ctx.save?.();
            ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
            ctx.shadowBlur = 24;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 8;
            ctx.fillStyle = palette.background;
            if (typeof ctx.roundRect === 'function') {
                ctx.beginPath(); ctx.roundRect(pad, pad, CARD_WIDTH, innerHeight, CARD_RADIUS); ctx.fill();
            } else ctx.fillRect(pad, pad, CARD_WIDTH, innerHeight);
            ctx.restore?.();
            ctx.save?.();
            if (typeof ctx.roundRect === 'function') {
                ctx.beginPath(); ctx.roundRect(pad, pad, CARD_WIDTH, innerHeight, CARD_RADIUS); ctx.clip();
            }
            ctx.translate?.(pad, pad);
        }
        const gradient = ctx.createLinearGradient(0, 0, CARD_WIDTH, innerHeight);
        gradient.addColorStop(0, palette.background); gradient.addColorStop(1, palette.end);
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, CARD_WIDTH, innerHeight);
        for (const rule of plan.rules) {
            ctx.fillStyle = palette[rule.ink];
            if (rule.rounded && typeof ctx.roundRect === 'function') {
                ctx.beginPath(); ctx.roundRect(rule.x, rule.y, rule.width, rule.height, 12); ctx.fill();
            } else ctx.fillRect(rule.x, rule.y, rule.width, rule.height);
        }
        ctx.textBaseline = 'top';
        const draw = (block: CardText) => {
            ctx.font = block.font; ctx.fillStyle = block.ink === 'inverse' ? palette.background : palette[block.ink];
            // Preserve paragraph direction on wrapped continuation lines, too.
            const letter = Array.from(block.lines.join('')).find(part => /[A-Za-z\u0590-\u08ff\u4e00-\u9fff]/.test(part)) || '';
            const rtl = /[\u0590-\u08ff]/.test(letter);
            ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.textAlign = block.centered ? 'center' : rtl ? 'right' : 'left';
            block.lines.forEach((line, index) => ctx.fillText(line, block.centered ? block.x + block.width / 2 : rtl ? block.x + block.width : block.x, block.y + index * block.lineHeight));
        };
        plan.text.forEach(block => draw(block));
        const toRenderedRegion = (region: CardEditableRegion): CardRenderedRegion => ({
            ...region,
            x: region.x + pad,
            y: region.y + pad,
            color: region.ink === 'inverse' ? palette.background : palette[region.ink],
            background: region.ink === 'inverse' ? palette.ink : palette.background,
            accent: palette.accent
        });
        const regions: CardRenderedRegion[] = plan.regions.map(toRenderedRegion);
        if (plan.footer.length) {
            const y = innerHeight - 36 - plan.footer.length * 28;
            const footerWidth = CARD_WIDTH - plan.inset - (preferences.layout === 'notebook' ? 44 : plan.inset);
            ctx.fillStyle = palette.rule; ctx.fillRect(plan.inset, y - 14, footerWidth, 1);
            draw({ lines: plan.footer, x: plan.inset, y, width: CARD_WIDTH - plan.inset * 2, font: CARD_FOOTER_FONT, lineHeight: 28, ink: 'secondary', centered: plan.centeredFooter });
            if (preferences.showSource) {
                regions.push(toRenderedRegion({
                    kind: 'source', x: plan.inset, y, width: footerWidth, height: plan.footer.length * 28,
                    fontSize: 18, lineHeight: 28, fontFamily: 'sans', fontWeight: 400, baselineShift: 0, ink: 'secondary', centered: plan.centeredFooter
                }));
            }
        }
        if (backdrop) ctx.restore?.();
        return { canvas, width: canvas.width, height: canvas.height, logicalWidth, logicalHeight, regions };
    } catch (error) {
        canvas.width = 0; canvas.height = 0;
        throw error;
    }
}
export async function encodeCardImage(drawn: DrawnCard): Promise<CardImage> {
    try {
        const blob = await new Promise<Blob>((resolve, reject) => {
            drawn.canvas.toBlob(result => result ? resolve(result) : reject(new CardRenderError('canvas')), 'image/png');
        });
        return { ...drawn, blob };
    } catch (error) {
        drawn.canvas.width = 0; drawn.canvas.height = 0;
        throw error;
    }
}
/** The visible preview, clipboard and download use this exact, fully composed PNG. */
export async function renderKnowledgeCard(doc: Document, content: CardContent, preferences: CardPreferences): Promise<CardImage> {
    return encodeCardImage(drawKnowledgeCard(doc, content, preferences));
}
