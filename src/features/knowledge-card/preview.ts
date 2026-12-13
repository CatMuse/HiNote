import { Component, setIcon } from 'obsidian';
import { t } from '../../i18n';
import type { CardDraft, CardMode } from './model';
import type { CardPreferences } from './preferences';
import { CARD_BACKDROP_GRADIENTS, CARD_PALETTES } from './themes';
import { CARD_MONO_FONT, CARD_SANS_FONT, CARD_SERIF_FONT } from './layout';
import { renderMarkdownToElement } from './markdown';
export interface LivePreviewOptions {
    owner: Component;
    draft: CardDraft;
    mode: CardMode;
    preferences: CardPreferences;
    date: string;
    onInput: () => void;
}
const FONT_SIZES = { small: 23, medium: 27, large: 31 } as const;
export function renderLiveCardPreview(container: HTMLElement, options: LivePreviewOptions): () => void {
    const { owner, draft, mode, preferences, date, onInput } = options;
    container.empty();
    const palette = CARD_PALETTES[preferences.theme];
    const backdrop = preferences.backdrop !== 'none' ? CARD_BACKDROP_GRADIENTS[preferences.backdrop] : null;
    const logicalWidth = backdrop ? 712 : 640;
    const size = FONT_SIZES[preferences.fontSize];
    const isNotebook = preferences.layout === 'notebook';
    const isExcerpt = preferences.layout === 'excerpt';
    const isLetterpress = preferences.layout === 'letterpress';
    const showQuote = mode !== 'notes' && (!!draft.quote || mode === 'quote');
    const noteEntries = mode === 'quote'
        ? []
        : draft.notes.map((note, index) => ({ note, index })).filter(item => item.note.selected);
    const quoteFontSize = isNotebook ? size - 1 : size + 1;
    const quoteLineHeight = isNotebook ? Math.ceil(size * 1.65 / 8) * 8 : isExcerpt ? quoteFontSize * 1.68 : isLetterpress ? quoteFontSize * 1.72 : quoteFontSize * 1.7;
    const noteFontSize = isNotebook ? size - 4 : isExcerpt ? (showQuote ? size - 4 : size - 1) : isLetterpress ? (showQuote ? size - 4 : size) : (showQuote ? size - 5 : size);
    const noteLineHeight = isNotebook ? Math.ceil((size - 4) * 1.8 / 8) * 8 : isLetterpress ? noteFontSize * 1.8 : isExcerpt ? noteFontSize * 1.74 : noteFontSize * 1.75;
    const frame = container.createDiv({ cls: backdrop ? 'knowledge-card-live-frame is-framed' : 'knowledge-card-live-frame' });
    frame.setCssProps({
        '--kc-lw': String(logicalWidth),
        '--kc-bg': palette.background,
        '--kc-end': palette.end,
        '--kc-ink': palette.ink,
        '--kc-secondary': palette.secondary,
        '--kc-accent': palette.accent,
        '--kc-rule': palette.rule,
        '--kc-surface': palette.surface,
        '--kc-serif': CARD_SERIF_FONT,
        '--kc-sans': CARD_SANS_FONT,
        '--kc-mono': CARD_MONO_FONT,
        '--kc-quote-fs': String(quoteFontSize),
        '--kc-quote-lh': String(quoteLineHeight),
        '--kc-note-fs': String(noteFontSize),
        '--kc-note-lh': String(noteLineHeight)
    });
    if (backdrop) {
        frame.setCssProps({ background: `linear-gradient(135deg, ${backdrop[0]}, ${backdrop[1]})` });
    }
    const card = frame.createDiv({ cls: `knowledge-card-live-card is-${preferences.layout}` });
    const bodyHost = isLetterpress ? card.createDiv({ cls: 'knowledge-card-lp-box' }) : card;
    if (isLetterpress) {
        for (const corner of ['is-tl', 'is-tr', 'is-bl', 'is-br']) {
            bodyHost.createSpan({ cls: `kc-lp-corner ${corner}` });
        }
    }
    const textareas: HTMLTextAreaElement[] = [];
    const syncTextarea = (field: HTMLTextAreaElement) => {
        field.setCssProps({ height: '0px' });
        field.setCssProps({ height: `${field.scrollHeight}px` });
    };
    const syncAll = () => { textareas.forEach(syncTextarea); };
    const createArea = (parent: HTMLElement, cls: string, value: string, onValue: (next: string) => void) => {
        const display = parent.createDiv({
            cls: `knowledge-card-live-display ${cls}`,
            attr: { dir: 'auto', tabindex: '0', role: 'textbox' }
        });
        renderMarkdownToElement(display, value);
        const field = parent.createEl('textarea', {
            cls: `knowledge-card-live-input ${cls} is-hidden`,
            attr: { rows: '1', maxlength: '16000', dir: 'auto', spellcheck: 'false' }
        });
        field.value = value;
        textareas.push(field);
        const startEditing = () => {
            display.addClass('is-hidden');
            field.removeClass('is-hidden');
            syncTextarea(field);
            field.focus();
        };
        const stopEditing = () => {
            renderMarkdownToElement(display, field.value);
            field.addClass('is-hidden');
            display.removeClass('is-hidden');
        };
        owner.registerDomEvent(display, 'click', startEditing);
        owner.registerDomEvent(display, 'keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                startEditing();
            }
        });
        owner.registerDomEvent(field, 'input', () => {
            onValue(field.value);
            syncTextarea(field);
            onInput();
        });
        owner.registerDomEvent(field, 'blur', stopEditing);
        owner.registerDomEvent(field, 'keydown', event => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                field.blur();
            }
        });
        return field;
    };
    if (isExcerpt) {
        if (preferences.showSource || preferences.showDate) {
            const header = card.createDiv({ cls: 'knowledge-card-bento-header' });
            const identity = header.createDiv({ cls: 'knowledge-card-bento-identity' });
            const chip = identity.createSpan({ cls: 'knowledge-card-bento-chip' });
            setIcon(chip, 'bookmark');
            if (preferences.showSource) {
                const source = identity.createEl('input', {
                    cls: 'knowledge-card-live-input is-bento-source',
                    attr: { type: 'text', maxlength: '160', dir: 'auto', spellcheck: 'false', placeholder: t('Source label') }
                });
                source.value = draft.source;
                owner.registerDomEvent(source, 'input', () => {
                    draft.source = source.value;
                    onInput();
                });
            }
            if (preferences.showDate) {
                const pill = header.createDiv({ cls: 'knowledge-card-bento-pill' });
                pill.createSpan({ cls: 'knowledge-card-bento-dot' });
                pill.createSpan({ text: date });
            }
        }
        if (showQuote) {
            createArea(card, 'is-quote', draft.quote, value => { draft.quote = value; });
        }
    } else if (showQuote) {
        bodyHost.createDiv({ cls: 'knowledge-card-live-label', text: t('Highlight') });
        createArea(bodyHost, 'is-quote', draft.quote, value => { draft.quote = value; });
    }
    if (noteEntries.length) {
        if (showQuote && isLetterpress) {
            const ornament = bodyHost.createDiv({ cls: 'knowledge-card-live-ornament' });
            ornament.createSpan({ cls: 'knowledge-card-live-ornament-line' });
            ornament.createSpan({ cls: 'knowledge-card-live-ornament-mark', text: '❖' });
            ornament.createSpan({ cls: 'knowledge-card-live-ornament-line' });
        } else if (showQuote && isExcerpt) {
            bodyHost.createDiv({ cls: 'knowledge-card-bento-accent' });
        } else if (showQuote && !isNotebook) {
            bodyHost.createDiv({ cls: 'knowledge-card-live-divider' });
        }
        const notesSection = bodyHost.createDiv({ cls: showQuote ? 'knowledge-card-live-notes has-quote' : 'knowledge-card-live-notes' });
        if (isExcerpt) {
            const noteHeader = notesSection.createDiv({ cls: 'knowledge-card-bento-notes-label' });
            noteHeader.createSpan({ cls: 'knowledge-card-bento-dot' });
            noteHeader.createSpan({ text: t('My thoughts') });
        } else {
            notesSection.createDiv({ cls: 'knowledge-card-live-label', text: t('My thoughts') });
        }
        noteEntries.forEach((entry, visualIndex) => {
            const item = notesSection.createDiv({ cls: 'knowledge-card-live-note-item' });
            if (isNotebook) {
                item.createSpan({ cls: 'knowledge-card-live-note-num', text: String(visualIndex + 1).padStart(2, '0') });
            }
            createArea(item, 'is-note', entry.note.text, value => { draft.notes[entry.index].text = value; });
        });
    }
    if (!isExcerpt && (preferences.showSource || preferences.showDate)) {
        const footer = card.createDiv({ cls: 'knowledge-card-live-footer' });
        if (isLetterpress) {
            footer.createSpan({ cls: 'knowledge-card-lp-badge', text: 'H' });
        }
        if (preferences.showSource) {
            const source = footer.createEl('input', {
                cls: 'knowledge-card-live-input is-source',
                attr: { type: 'text', maxlength: '160', dir: 'auto', spellcheck: 'false', placeholder: t('Source label') }
            });
            source.value = draft.source;
            owner.registerDomEvent(source, 'input', () => {
                draft.source = source.value;
                onInput();
            });
        }
        if (preferences.showSource && preferences.showDate) {
            footer.createSpan({ cls: 'knowledge-card-live-dot', text: '·' });
        }
        if (preferences.showDate) {
            footer.createSpan({ cls: 'knowledge-card-live-date', text: date });
        }
    }
    window.requestAnimationFrame(syncAll);
    return syncAll;
}
