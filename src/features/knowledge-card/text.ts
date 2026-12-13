/** Preserve explicit newlines, CJK and composed emoji; no HTML or Markdown execution. */
export function cleanCardText(text: string): string {
    return Array.from(text.replace(/\r\n?/g, '\n')).filter(character => {
        const code = character.charCodeAt(0);
        return (code >= 32 && code !== 127) || code === 9 || code === 10;
    }).join('').trim();
}
interface GraphemeSegment { segment: string; }
interface Segmenter { segment(value: string): Iterable<GraphemeSegment>; }
const SegmenterClass = (Intl as unknown as { Segmenter?: new(locale?: string, options?: { granularity: string }) => Segmenter }).Segmenter;
const segmenter = SegmenterClass ? new SegmenterClass(undefined, { granularity: 'grapheme' }) : null;
function graphemes(value: string): string[] {
    return segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);
}
const CLOSING = /^[，。！？；：、）》】」』〉〕］｝”’…,.!?;:%]/;
const OPENING = '（《【「『〈〔［｛“‘([';
export function wrapCardText(text: string, width: number, measure: (text: string) => number): string[] {
    const lines: string[] = [];
    for (const paragraph of cleanCardText(text).split('\n')) {
        let line = '';
        const breakLine = (next: string) => {
            const parts = graphemes(line.trimEnd());
            let cut = parts.length;
            if (CLOSING.test(next) && cut > 1) cut--;
            while (cut > 0 && OPENING.includes(parts[cut - 1])) cut--;
            const carry = parts.slice(cut).join('');
            if (cut > 0 && carry && measure(carry + next) <= width) {
                lines.push(parts.slice(0, cut).join('')); line = carry;
            } else {
                if (line.trim()) lines.push(line.trimEnd());
                line = '';
            }
        };
        for (const token of paragraph.match(/\S+|[\t ]+/g) || []) {
            if (measure(line + token) <= width) { line += token; continue; }
            const parts = graphemes(token);
            breakLine(parts[0] || '');
            if (!token.trim()) continue;
            if (measure(line + token) <= width) { line += token; continue; }
            for (const part of parts) {
                if (line && measure(line + part) > width) breakLine(part);
                line += part;
            }
        }
        lines.push(line.trimEnd());
    }
    return lines;
}
/** Balance short display quotes so the last line is not a stranded word or punctuation. */
export function balanceCardText(text: string, width: number, measure: (text: string) => number): string[] {
    const original = wrapCardText(text, width, measure);
    if (text.includes('\n') || original.length < 2 || original.length > 4) return original;
    let low = width / original.length, high = width;
    for (let attempt = 0; attempt < 12; attempt++) {
        const middle = (low + high) / 2;
        if (wrapCardText(text, middle, measure).length > original.length) low = middle;
        else high = middle;
    }
    return wrapCardText(text, Math.min(width, Math.ceil(high) + 1), measure);
}
