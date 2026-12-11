import { App, Component, Modal, Notice } from 'obsidian';
import type { HighlightInfo } from '../../types/highlight';
import { t, formatDate } from '../../i18n';
import { normalizeCardPreferences, type CardPreferences } from './preferences';
import { cardContent, createCardDraft, type CardDraft, type CardMode } from './model';
import { buildCardControls } from './controls';
import { renderLiveCardPreview } from './preview';
import { CardRenderError, renderKnowledgeCard, type CardImage } from './render';
import { cleanCardText } from './text';
export interface CardSettingsAccess {
    read: () => unknown;
    save: (preferences: CardPreferences) => Promise<void>;
}
const ERRORS = {
    empty: 'Select or enter some content to make a card.',
    long: 'This card is too long. Select fewer thoughts or shorten the text.',
    fit: 'The text does not fit this size. Choose auto height or a smaller text size.',
    canvas: 'Could not create this image. Please try again.'
};
export class KnowledgeCardModal extends Modal {
    private owner = new Component();
    private previewOwner: Component | null = null;
    private draft: CardDraft;
    private readonly initialDraft: CardDraft;
    private preferences: CardPreferences;
    private mode: CardMode;
    private preview: HTMLElement;
    private status: HTMLElement;
    private meta: HTMLElement;
    private copyButton: HTMLButtonElement;
    private saveButton: HTMLButtonElement;
    private image: CardImage | null = null;
    private imageUrl = '';
    private resizeObserver: ResizeObserver | null = null;
    private syncHeights: (() => void) | null = null;
    private generation = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private saveTimer: ReturnType<typeof setTimeout> | undefined;
    private alive = false;
    private encoding = false;
    private busy = false;
    private dirty = false;
    private readonly date = formatDate(new Date());
    constructor(app: App, highlight: HighlightInfo, private settings?: CardSettingsAccess) {
        super(app);
        this.draft = createCardDraft(highlight);
        this.initialDraft = { quote: this.draft.quote, source: this.draft.source, notes: this.draft.notes.map(note => ({ ...note })) };
        this.mode = !this.draft.quote ? 'notes' : this.draft.notes.length ? 'both' : 'quote';
        this.preferences = { ...normalizeCardPreferences(settings?.read()), format: 'auto' };
    }
    onOpen(): void {
        this.alive = true; this.owner.load();
        this.modalEl.addClass('knowledge-card-modal');
        this.contentEl.addClass('knowledge-card-studio'); this.contentEl.empty();
        const header = this.contentEl.createDiv({ cls: 'knowledge-card-header' });
        const titleGroup = header.createDiv({ cls: 'knowledge-card-title-group' });
        titleGroup.createEl('h2', { text: t('Share knowledge card') });
        this.meta = titleGroup.createDiv({ cls: 'knowledge-card-meta' });
        const workspace = this.contentEl.createDiv({ cls: 'knowledge-card-workspace' });
        const stage = workspace.createDiv({ cls: 'knowledge-card-stage' });
        this.preview = stage.createDiv({ cls: 'knowledge-card-preview' });
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => { this.syncHeights?.(); });
            this.resizeObserver.observe(this.preview);
        }
        const controls = workspace.createDiv({ cls: 'knowledge-card-controls' });
        buildCardControls(controls, {
            owner: this.owner, preferences: this.preferences, mode: this.mode,
            hasQuote: !!this.initialDraft.quote, hasNotes: this.initialDraft.notes.length > 0,
            onMode: mode => {
                if ((mode === 'both' || mode === 'quote') && !cleanCardText(this.draft.quote)) {
                    this.draft.quote = this.initialDraft.quote;
                }
                if ((mode === 'both' || mode === 'notes') && !this.draft.notes.some(note => note.selected && cleanCardText(note.text))) {
                    this.draft.notes = this.initialDraft.notes.map(note => ({ ...note }));
                }
                this.mode = mode;
                this.rebuildPreview();
                this.scheduleExport(80);
            },
            onPreference: (key, value) => {
                this.preferences = { ...normalizeCardPreferences({ ...this.preferences, [key]: value }), format: 'auto' };
                this.dirty = true;
                this.rebuildPreview();
                this.scheduleExport(80);
            }
        });
        const footer = this.contentEl.createDiv({ cls: 'knowledge-card-footer' });
        this.status = footer.createDiv({ cls: 'knowledge-card-status', attr: { role: 'status', 'aria-live': 'polite' } });
        const actions = footer.createDiv({ cls: 'knowledge-card-actions' });
        this.copyButton = actions.createEl('button', { text: t('Copy image') });
        this.saveButton = actions.createEl('button', { cls: 'mod-cta', text: t('Save image') });
        this.owner.registerDomEvent(this.copyButton, 'click', () => { void this.copyImage(); });
        this.owner.registerDomEvent(this.saveButton, 'click', () => this.saveImage());
        this.rebuildPreview();
        this.scheduleExport(0);
        window.requestAnimationFrame(() => {
            if (!this.alive) return;
            const active = this.contentEl.ownerDocument.activeElement;
            if (active instanceof HTMLElement && this.preview.contains(active)) active.blur();
        });
    }
    private rebuildPreview(): void {
        if (this.previewOwner) {
            this.owner.removeChild(this.previewOwner);
            this.previewOwner.unload();
        }
        const previewOwner = new Component();
        this.owner.addChild(previewOwner);
        previewOwner.load();
        this.previewOwner = previewOwner;
        this.syncHeights = renderLiveCardPreview(this.preview, {
            owner: previewOwner,
            draft: this.draft,
            mode: this.mode,
            preferences: this.preferences,
            date: this.date,
            onInput: () => this.scheduleExport(160)
        });
    }
    private ready(): boolean { return this.alive && !!this.image && !this.timer && !this.encoding && !this.busy; }
    private updateActions(): void {
        this.saveButton.disabled = !this.ready();
        const supported = typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';
        this.copyButton.disabled = !this.ready() || !supported;
        this.copyButton.title = supported ? '' : t('Image copying is unavailable here. Use Save image instead.');
    }
    private releaseImage(): void {
        if (this.imageUrl) URL.revokeObjectURL(this.imageUrl);
        if (this.image) { this.image.canvas.width = 0; this.image.canvas.height = 0; }
        this.image = null; this.imageUrl = '';
    }
    private scheduleExport(delay = 120): void {
        const token = ++this.generation;
        clearTimeout(this.timer);
        this.encoding = true;
        this.updateActions();
        this.timer = setTimeout(() => { this.timer = undefined; void this.exportCard(token); }, delay);
    }
    private async exportCard(token: number): Promise<void> {
        try {
            const image = await renderKnowledgeCard(this.contentEl.ownerDocument,
                cardContent(this.draft, this.mode, this.date, t('My thoughts'), t('Highlight')), this.preferences);
            if (!this.alive || token !== this.generation) { image.canvas.width = 0; image.canvas.height = 0; return; }
            const url = URL.createObjectURL(image.blob);
            this.releaseImage(); this.image = image; this.imageUrl = url;
            this.meta.setText(`${image.width} × ${image.height} · ${Math.ceil(image.blob.size / 1024)} KB · PNG`);
            if (this.status.hasClass('is-error')) { this.status.setText(''); this.status.removeClass('is-error'); }
        } catch (error) {
            if (!this.alive || token !== this.generation) return;
            this.releaseImage(); this.meta.setText('');
            const reason = error instanceof CardRenderError ? error.reason : 'canvas';
            this.feedback(t(ERRORS[reason]), true);
            console.error('[HiNote] Knowledge card rendering failed:', error);
        } finally {
            if (this.alive && token === this.generation) { this.encoding = false; this.updateActions(); }
        }
    }
    private async copyImage(): Promise<void> {
        if (!this.ready() || !this.image) return;
        const token = this.generation;
        this.busy = true; this.updateActions();
        try {
            // The image is already encoded; call clipboard.write in the user's click.
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.image.blob })]);
            if (this.alive && token === this.generation) this.feedback(t('Image copied.'));
        } catch {
            if (this.alive && token === this.generation) this.feedback(t('Could not copy the image. Use Save image instead.'), true);
        } finally { if (this.alive) { this.busy = false; this.updateActions(); } }
    }
    private saveImage(): void {
        if (!this.ready()) return;
        this.busy = true; this.updateActions();
        let link: HTMLAnchorElement | undefined;
        try {
            link = this.contentEl.createEl('a', { attr: { href: this.imageUrl, download: `HiNote-card-${Date.now()}.png`, hidden: '' } });
            link.click(); this.feedback(t('Image download started.'));
        } catch { this.feedback(t('Could not save the image. Please try again.'), true); }
        finally {
            link?.remove();
            this.saveTimer = setTimeout(() => { this.busy = false; if (this.alive) this.updateActions(); }, 250);
        }
    }
    private feedback(text: string, error = false): void { this.status.setText(text); this.status.toggleClass('is-error', error); }
    onClose(): void {
        this.alive = false; this.generation++; clearTimeout(this.timer); clearTimeout(this.saveTimer);
        this.resizeObserver?.disconnect(); this.resizeObserver = null; this.syncHeights = null;
        this.owner.unload(); this.releaseImage(); this.contentEl.empty();
        if (this.dirty && this.settings) {
            void this.settings.save(normalizeCardPreferences(this.preferences)).catch(error => {
                console.error('[HiNote] Could not save card appearance:', error);
                new Notice(t('Could not remember card appearance. Your image is unaffected.'));
            });
        }
    }
}
