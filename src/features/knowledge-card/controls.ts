import { Component } from 'obsidian';
import { t } from '../../i18n';
import { CARD_BACKDROPS, CARD_LAYOUTS, CARD_THEMES, type CardLayoutId, type CardPreferences } from './preferences';
import { CARD_BACKDROP_GRADIENTS, CARD_PALETTES } from './themes';
import type { CardMode } from './model';
interface ControlOptions {
    owner: Component; preferences: CardPreferences; mode: CardMode;
    hasQuote: boolean; hasNotes: boolean;
    onMode: (mode: CardMode) => void;
    onPreference: (key: keyof CardPreferences, value: string | boolean) => void;
}
const THEME_LABELS = { paper: 'Paper', sage: 'Sage', night: 'Midnight', ocean: 'Ocean', rose: 'Rose', sand: 'Sand' };
const LAYOUT_LABELS: Record<CardLayoutId, string> = {
    editorial: 'Reading journal',
    excerpt: 'Modern card',
    letterpress: 'Letterpress',
    notebook: 'Notebook'
};
function buildLayoutWireframe(slot: HTMLElement, layout: CardLayoutId): void {
    const page = slot.createDiv({ cls: `knowledge-card-wireframe is-${layout}` });
    if (layout === 'notebook') {
        page.createDiv({ cls: 'kc-wf-margin' });
        const body = page.createDiv({ cls: 'kc-wf-body' });
        body.createDiv({ cls: 'kc-wf-line is-strong is-w85' });
        body.createDiv({ cls: 'kc-wf-line is-strong is-w65' });
        body.createDiv({ cls: 'kc-wf-gap' });
        body.createDiv({ cls: 'kc-wf-line is-soft is-w80' });
        body.createDiv({ cls: 'kc-wf-line is-soft is-w55' });
        return;
    }
    if (layout === 'excerpt') {
        const body = page.createDiv({ cls: 'kc-wf-body' });
        const top = body.createDiv({ cls: 'kc-wf-bento-top' });
        top.createDiv({ cls: 'kc-wf-bento-chip' });
        top.createDiv({ cls: 'kc-wf-line is-strong is-w55' });
        top.createDiv({ cls: 'kc-wf-bento-pill' });
        body.createDiv({ cls: 'kc-wf-line is-title is-w85' });
        const panel = body.createDiv({ cls: 'kc-wf-bento-box' });
        panel.createDiv({ cls: 'kc-wf-line is-soft is-w80' });
        panel.createDiv({ cls: 'kc-wf-line is-soft is-w55' });
        return;
    }
    if (layout === 'letterpress') {
        const inner = page.createDiv({ cls: 'kc-wf-double-frame' });
        inner.createDiv({ cls: 'kc-wf-line is-title is-w85' });
        inner.createDiv({ cls: 'kc-wf-line is-title is-w60' });
        const divider = inner.createDiv({ cls: 'kc-wf-ornament' });
        divider.createSpan(); divider.createSpan({ cls: 'is-dot' }); divider.createSpan();
        inner.createDiv({ cls: 'kc-wf-line is-soft is-w80' });
        inner.createDiv({ cls: 'kc-wf-line is-soft is-w55' });
        return;
    }
    const body = page.createDiv({ cls: 'kc-wf-body' });
    body.createDiv({ cls: 'kc-wf-eyebrow' });
    body.createDiv({ cls: 'kc-wf-line is-title is-w90' });
    body.createDiv({ cls: 'kc-wf-line is-title is-w65' });
    body.createDiv({ cls: 'kc-wf-accent-bar' });
    body.createDiv({ cls: 'kc-wf-line is-soft is-w85' });
    body.createDiv({ cls: 'kc-wf-line is-soft is-w60' });
}
export function buildCardControls(container: HTMLElement, options: ControlOptions): void {
    const { owner, preferences } = options;
    const listen = (element: HTMLElement, event: 'click' | 'change', action: () => void) => owner.registerDomEvent(element, event, action);
    const design = container.createDiv({ cls: 'knowledge-card-panel' });
    design.createDiv({ cls: 'knowledge-card-control-label', text: t('Layout') });
    const layouts = design.createDiv({ cls: 'knowledge-card-layouts', attr: { role: 'group' } });
    CARD_LAYOUTS.forEach(layout => {
        const button = layouts.createEl('button', { cls: 'knowledge-card-layout', attr: { type: 'button', 'aria-pressed': String(preferences.layout === layout), 'data-layout': layout } });
        const slot = button.createSpan({ cls: 'knowledge-card-layout-thumbnail', attr: { 'aria-hidden': 'true' } });
        buildLayoutWireframe(slot, layout);
        button.createSpan({ text: t(LAYOUT_LABELS[layout]) });
        listen(button, 'click', () => {
            for (const item of Array.from(layouts.querySelectorAll('button'))) item.setAttribute('aria-pressed', String(item === button));
            options.onPreference('layout', layout);
        });
    });
    design.createDiv({ cls: 'knowledge-card-control-label', text: t('Palette') });
    const themes = design.createDiv({ cls: 'knowledge-card-themes', attr: { role: 'group' } });
    for (const theme of CARD_THEMES) {
        const button = themes.createEl('button', { cls: 'knowledge-card-theme', attr: { type: 'button', 'aria-pressed': String(preferences.theme === theme), 'data-theme': theme } });
        button.createSpan({ cls: 'knowledge-card-swatch' }).setCssProps({ background: CARD_PALETTES[theme].background, 'border-color': CARD_PALETTES[theme].accent });
        button.createSpan({ text: t(THEME_LABELS[theme]) });
        listen(button, 'click', () => {
            for (const item of Array.from(themes.querySelectorAll('button'))) item.setAttribute('aria-pressed', String(item === button));
            options.onPreference('theme', theme);
        });
    }
    design.createDiv({ cls: 'knowledge-card-control-label', text: t('Background') });
    const backdrops = design.createDiv({ cls: 'knowledge-card-backdrops', attr: { role: 'group' } });
    for (const backdrop of CARD_BACKDROPS) {
        const button = backdrops.createEl('button', {
            cls: backdrop === 'none' ? 'knowledge-card-backdrop is-none' : 'knowledge-card-backdrop',
            attr: { type: 'button', 'aria-pressed': String(preferences.backdrop === backdrop), 'data-backdrop': backdrop }
        });
        if (backdrop !== 'none') {
            const [start, end] = CARD_BACKDROP_GRADIENTS[backdrop];
            button.setCssProps({ background: `linear-gradient(135deg, ${start}, ${end})` });
        }
        listen(button, 'click', () => {
            for (const item of Array.from(backdrops.querySelectorAll('button'))) item.setAttribute('aria-pressed', String(item === button));
            options.onPreference('backdrop', backdrop);
        });
    }
    const select = (parent: HTMLElement, setting: string, label: string, value: string, values: [string, string, boolean?][], changed: (value: string) => void) => {
        const row = parent.createEl('label', { cls: 'knowledge-card-field' }); row.createSpan({ text: label });
        const input = row.createEl('select', { attr: { 'data-setting': setting } });
        for (const [id, text, disabled] of values) { const option = input.createEl('option', { value: id, text }); option.disabled = !!disabled; }
        input.value = value; listen(input, 'change', () => changed(input.value));
    };
    select(design, 'mode', t('Card content'), options.mode, [
        ['both', t('Highlight and thoughts'), !options.hasQuote || !options.hasNotes],
        ['quote', t('Highlight only'), !options.hasQuote],
        ['notes', t('Thoughts only'), !options.hasNotes]
    ], value => options.onMode(value as CardMode));
    select(design, 'fontSize', t('Text size'), preferences.fontSize, [['small', t('Small')], ['medium', t('Medium')], ['large', t('Large')]], value => options.onPreference('fontSize', value));
    for (const [key, text] of [['showSource', t('Show source')], ['showDate', t('Show export date')]] as const) {
        const row = design.createEl('label', { cls: 'knowledge-card-toggle' }); row.createSpan({ text });
        const input = row.createEl('input', { type: 'checkbox', attr: { 'data-setting': key } }); input.checked = preferences[key];
        listen(input, 'change', () => options.onPreference(key, input.checked));
    }
}
