import type { CardContent } from './model';
import type { CardPreferences } from './preferences';
import { CARD_BACKDROP_GRADIENTS, CARD_PALETTES } from './themes';
import { cleanCardText } from './text';
import { composeCard, formatRunFont, CARD_WIDTH, CARD_FOOTER_FONT, type CardText } from './layout';
export class CardRenderError extends Error {
    constructor(public reason: 'empty' | 'long' | 'fit' | 'canvas') { super(reason); }
}
export interface DrawnCard {
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
    logicalWidth: number;
    logicalHeight: number;
}
export interface CardImage extends DrawnCard {
    blob: Blob;
}
const SCALE = 2, MAX_HEIGHT = 3000, BACKDROP_PAD = 36, CARD_RADIUS = 22;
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
        if (preferences.layout === 'excerpt' && typeof ctx.createRadialGradient === 'function') {
            ctx.save?.();
            ctx.globalAlpha = 0.11;
            const glow = ctx.createRadialGradient(CARD_WIDTH * 0.9, 44, 0, CARD_WIDTH * 0.9, 44, 340);
            glow.addColorStop(0, palette.accent);
            glow.addColorStop(1, 'transparent');
            ctx.fillStyle = glow;
            ctx.fillRect(0, 0, CARD_WIDTH, innerHeight);
            ctx.restore?.();
        }
        if (preferences.layout === 'letterpress') {
            const fb = plan.frameBottom ? Math.min(plan.frameBottom, innerHeight - 24) : innerHeight - 24;
            ctx.save?.();
            ctx.strokeStyle = palette.rule;
            ctx.lineWidth = 1;
            ctx.strokeRect?.(22, 22, CARD_WIDTH - 44, fb - 22);
            ctx.strokeRect?.(27, 27, CARD_WIDTH - 54, fb - 32);
            // Interlocking corner squares (Smartisan Notes signature detail).
            ctx.strokeRect?.(17, 17, 5, 5);
            ctx.strokeRect?.(CARD_WIDTH - 22, 17, 5, 5);
            ctx.strokeRect?.(17, fb, 5, 5);
            ctx.strokeRect?.(CARD_WIDTH - 22, fb, 5, 5);
            ctx.restore?.();
        }
        for (const rule of plan.rules) {
            ctx.save?.();
            if (rule.alpha !== undefined) ctx.globalAlpha = rule.alpha;
            if (rule.fadeRight) {
                const fade = ctx.createLinearGradient(rule.x, rule.y, rule.x + rule.width, rule.y);
                fade.addColorStop(0, palette[rule.ink]);
                fade.addColorStop(1, 'transparent');
                ctx.fillStyle = fade;
            } else {
                ctx.fillStyle = palette[rule.ink];
            }
            if (rule.radius && typeof ctx.roundRect === 'function') {
                ctx.beginPath();
                ctx.roundRect(rule.x, rule.y, rule.width, rule.height, rule.radius);
                ctx.fill();
                if (rule.stroke) {
                    ctx.globalAlpha = rule.strokeAlpha ?? 1;
                    ctx.strokeStyle = palette[rule.stroke];
                    ctx.lineWidth = 1;
                    ctx.stroke();
                }
            } else {
                ctx.fillRect(rule.x, rule.y, rule.width, rule.height);
                if (rule.stroke) {
                    ctx.globalAlpha = rule.strokeAlpha ?? 1;
                    ctx.strokeStyle = palette[rule.stroke];
                    ctx.lineWidth = 1;
                    ctx.strokeRect?.(rule.x, rule.y, rule.width, rule.height);
                }
            }
            if (rule.icon === 'bookmark' && typeof ctx.moveTo === 'function') {
                const iconSize = 16;
                const scaleFactor = iconSize / 24;
                const ox = rule.x + (rule.width - iconSize) / 2;
                const oy = rule.y + (rule.height - iconSize) / 2;
                ctx.globalAlpha = 1;
                ctx.strokeStyle = palette.accent;
                ctx.lineWidth = 2;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.translate?.(ox, oy);
                ctx.scale?.(scaleFactor, scaleFactor);
                ctx.beginPath();
                ctx.moveTo(19, 21);
                ctx.lineTo(12, 16);
                ctx.lineTo(5, 21);
                ctx.lineTo(5, 5);
                ctx.quadraticCurveTo(5, 3, 7, 3);
                ctx.lineTo(17, 3);
                ctx.quadraticCurveTo(19, 3, 19, 5);
                ctx.closePath();
                ctx.stroke();
            }
            ctx.restore?.();
        }
        ctx.textBaseline = 'top';
        const draw = (block: CardText) => {
            ctx.save?.();
            if (block.alpha !== undefined) ctx.globalAlpha = block.alpha;
            ctx.font = block.font; ctx.fillStyle = palette[block.ink];
            // Preserve paragraph direction on wrapped continuation lines, too.
            const letter = Array.from(block.lines.join('')).find(part => /[A-Za-z\u0590-\u08ff\u4e00-\u9fff]/.test(part)) || '';
            const rtl = /[\u0590-\u08ff]/.test(letter);
            ctx.direction = rtl ? 'rtl' : 'ltr';
            const align = block.align ?? (block.centered ? 'center' : rtl ? 'right' : 'left');
            ctx.textAlign = align;
            if (block.styledLines && block.baseStyle && !rtl) {
                const base = block.baseStyle;
                ctx.textAlign = 'left';
                block.styledLines.forEach((runs, lineIndex) => {
                    const lineY = block.y + lineIndex * block.lineHeight;
                    const measured = runs.map(run => {
                        const font = formatRunFont(base, run);
                        ctx.font = font;
                        const textWidth = ctx.measureText(run.text).width;
                        const padX = run.code ? 4 : 0;
                        return { run, font, textWidth, padX, totalWidth: textWidth + padX * 2 };
                    });
                    const lineWidth = measured.reduce((sum, item) => sum + item.totalWidth, 0);
                    let cursorX = align === 'center'
                        ? block.x + (block.width - lineWidth) / 2
                        : align === 'right'
                            ? block.x + block.width - lineWidth
                            : block.x;
                    for (const item of measured) {
                        const { run, font, textWidth, padX, totalWidth } = item;
                        if (run.mark) {
                            ctx.save?.();
                            ctx.globalAlpha = 0.18;
                            ctx.fillStyle = palette.accent;
                            if (typeof ctx.roundRect === 'function') {
                                ctx.beginPath(); ctx.roundRect(cursorX - 1, lineY - 1, totalWidth + 2, base.size * 1.28, 4); ctx.fill();
                            } else {
                                ctx.fillRect(cursorX - 1, lineY - 1, totalWidth + 2, base.size * 1.28);
                            }
                            ctx.restore?.();
                        }
                        if (run.code) {
                            ctx.save?.();
                            ctx.fillStyle = palette.surface;
                            if (typeof ctx.roundRect === 'function') {
                                ctx.beginPath(); ctx.roundRect(cursorX, lineY, totalWidth, base.size * 1.22, 5); ctx.fill();
                            } else {
                                ctx.fillRect(cursorX, lineY, totalWidth, base.size * 1.22);
                            }
                            ctx.restore?.();
                        }
                        ctx.font = font;
                        ctx.fillStyle = palette[block.ink];
                        ctx.fillText(run.text, cursorX + padX, lineY + (run.code ? Math.round(base.size * 0.08) : 0));
                        if (run.strike) {
                            ctx.save?.();
                            ctx.fillStyle = palette[block.ink];
                            ctx.globalAlpha = 0.65;
                            ctx.fillRect(cursorX + padX, lineY + Math.round(base.size * 0.56), textWidth, 1.5);
                            ctx.restore?.();
                        }
                        cursorX += totalWidth;
                    }
                });
            } else {
                const drawX = align === 'center' ? block.x + block.width / 2 : align === 'right' ? block.x + block.width : block.x;
                block.lines.forEach((line, index) => ctx.fillText(line, drawX, block.y + index * block.lineHeight));
            }
            ctx.restore?.();
        };
        plan.text.forEach(block => draw(block));
        if (plan.footer.length) {
            const isLetterpress = preferences.layout === 'letterpress';
            const y = isLetterpress
                ? (plan.frameBottom ?? innerHeight - 54) + 22
                : innerHeight - 36 - plan.footer.length * 28;
            const footerX = isLetterpress ? 52 : plan.inset;
            const footerWidth = isLetterpress
                ? CARD_WIDTH - 24 - 52
                : CARD_WIDTH - plan.inset - (preferences.layout === 'notebook' ? 44 : plan.inset);
            if (!plan.hideFooterRule) {
                ctx.fillStyle = palette.rule; ctx.fillRect(plan.inset, y - 14, footerWidth, 1);
            }
            if (isLetterpress) {
                ctx.save?.();
                ctx.globalAlpha = 0.72;
                ctx.fillStyle = palette.secondary;
                if (typeof ctx.arc === 'function') {
                    ctx.beginPath(); ctx.arc(32, y + 12, 10, 0, Math.PI * 2); ctx.fill();
                } else {
                    ctx.fillRect(22, y + 2, 20, 20);
                }
                ctx.fillStyle = palette.background;
                ctx.font = `700 11px -apple-system, BlinkMacSystemFont, sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('H', 32, y + 12.5);
                ctx.restore?.();
            }
            draw({ lines: plan.footer, x: footerX, y, width: footerWidth, font: CARD_FOOTER_FONT, lineHeight: 28, ink: 'secondary', align: plan.footerAlign, alpha: isLetterpress ? 0.72 : undefined });
        }
        if (preferences.layout === 'excerpt') {
            ctx.save?.();
            ctx.strokeStyle = palette.rule;
            ctx.lineWidth = 1;
            if (backdrop && typeof ctx.roundRect === 'function') {
                ctx.beginPath(); ctx.roundRect(0.5, 0.5, CARD_WIDTH - 1, innerHeight - 1, CARD_RADIUS); ctx.stroke();
            } else {
                ctx.strokeRect?.(0.5, 0.5, CARD_WIDTH - 1, innerHeight - 1);
            }
            ctx.restore?.();
        }
        if (backdrop) ctx.restore?.();
        return { canvas, width: canvas.width, height: canvas.height, logicalWidth, logicalHeight };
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
