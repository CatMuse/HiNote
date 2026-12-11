import { Component } from 'obsidian';
import { t } from '../../i18n';
import type { CardDraft, CardMode } from './model';
import type { CardPreferences } from './preferences';
import { CARD_BACKDROP_GRADIENTS, CARD_PALETTES } from './themes';
import { CARD_SANS_FONT, CARD_SERIF_FONT } from './layout';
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
    const showQuote = mode !== 'notes' && (!!draft.quote || mode === 'quote');
    const noteEntries = mode === 'quote'
        ? []
        : draft.notes.map((note, index) => ({ note, index })).filter(item => item.note.selected);
    const frame = container.createDiv({ cls: backdrop ? 'knowledge-card-live-frame is-framed' : 'knowledge-card-live-frame' });
    frame.setCssProps({
        '--kc-lw': String(logicalWidth),
        '--kc-bg': palette.background,
        '--kc-end': palette.end,
        '--kc-ink': palette.ink,
        '--kc-secondary': palette.secondary,
        '--kc-accent': palette.accent,
        '--kc-rule': palette.rule,
        '--kc-serif': CARD_SERIF_FONT,
        '--kc-sans': CARD_SANS_FONT,
        '--kc-quote-fs': String(isNotebook ? size - 1 : size + 1),
        '--kc-quote-lh': String(isNotebook ? Math.ceil(size * 1.65 / 8) * 8 : (size + 1) * 1.7),
        '--kc-note-fs': String(isNotebook ? size - 4 : showQuote ? size - 5 : size),
        '--kc-note-lh': String(isNotebook ? Math.ceil((size - 4) * 1.8 / 8) * 8 : (showQuote ? size - 5 : size) * 1.75)
    });
    if (backdrop) {
        frame.setCssProps({ background: `linear-gradient(135deg, ${backdrop[0]}, ${backdrop[1]})` });
    }
    const card = frame.createDiv({ cls: `knowledge-card-live-card is-${preferences.layout}` });
    const textareas: HTMLTextAreaElement[] = [];
    const syncTextarea = (field: HTMLTextAreaElement) => {
        field.setCssProps({ height: '0px' });
        field.setCssProps({ height: `${field.scrollHeight}px` });
    };
    const syncAll = () => { textareas.forEach(syncTextarea); };
    const createArea = (parent: HTMLElement, cls: string, value: string, onValue: (next: string) => void) => {
        const field = parent.createEl('textarea', {
            cls: `knowledge-card-live-input ${cls}`,
            attr: { rows: '1', maxlength: '16000', dir: 'auto', spellcheck: 'false' }
        });
        field.value = value;
        textareas.push(field);
        owner.registerDomEvent(field, 'input', () => {
            onValue(field.value);
            syncTextarea(field);
            onInput();
        });
        return field;
    };
    if (showQuote) {
        card.createDiv({ cls: 'knowledge-card-live-label', text: t('Highlight') });
        createArea(card, 'is-quote', draft.quote, value => { draft.quote = value; });
    }
    if (noteEntries.length) {
        if (showQuote && !isNotebook) {
            card.createDiv({ cls: 'knowledge-card-live-divider' });
        }
        const notesSection = card.createDiv({ cls: showQuote ? 'knowledge-card-live-notes has-quote' : 'knowledge-card-live-notes' });
        notesSection.createDiv({ cls: 'knowledge-card-live-label', text: t('My thoughts') });
        noteEntries.forEach((entry, visualIndex) => {
            const item = notesSection.createDiv({ cls: 'knowledge-card-live-note-item' });
            if (isNotebook) {
                item.createSpan({ cls: 'knowledge-card-live-note-num', text: String(visualIndex + 1).padStart(2, '0') });
            }
            createArea(item, 'is-note', entry.note.text, value => { draft.notes[entry.index].text = value; });
        });
    }
    if (preferences.showSource || preferences.showDate) {
        const footer = card.createDiv({ cls: 'knowledge-card-live-footer' });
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
