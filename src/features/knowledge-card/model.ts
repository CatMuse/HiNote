import { isFileComment, type HighlightInfo } from '../../types/highlight';
export type CardMode = 'quote' | 'both' | 'notes';
export interface CardDraft {
    quote: string;
    source: string;
    notes: { text: string; selected: boolean }[];
}
export interface CardContent { quote: string; notes: string[]; source: string; date: string; notesLabel: string; quoteLabel: string; }
export function createCardDraft(highlight: HighlightInfo): CardDraft {
    return {
        quote: isFileComment(highlight) ? '' : highlight.text || '',
        source: highlight.fileName || highlight.filePath?.split('/').pop()?.replace(/\.md$/, '') || '',
        notes: (highlight.comments || []).map(note => ({ text: note.content, selected: true }))
    };
}
export function cardContent(draft: CardDraft, mode: CardMode, date: string, notesLabel: string, quoteLabel = ''): CardContent {
    return {
        quote: mode === 'notes' ? '' : draft.quote,
        notes: mode === 'quote' ? [] : draft.notes.filter(note => note.selected).map(note => note.text),
        source: draft.source, date, notesLabel, quoteLabel
    };
}
