import { cleanCardText } from './text';

export interface MarkdownRun {
    text: string;
    bold?: boolean;
    italic?: boolean;
    strike?: boolean;
    code?: boolean;
    mark?: boolean;
}

interface GraphemeSegment { segment: string; }
interface Segmenter { segment(value: string): Iterable<GraphemeSegment>; }
const SegmenterClass = (Intl as unknown as { Segmenter?: new(locale?: string, options?: { granularity: string }) => Segmenter }).Segmenter;
const segmenter = SegmenterClass ? new SegmenterClass(undefined, { granularity: 'grapheme' }) : null;
const CLOSING = /^[，。！？；：、）》】」』〉〕］｝”’…,.!?;:%]/;
const OPENING = '（《【「『〈〔［｛“‘([';

function graphemes(value: string): string[] {
    return segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);
}

function sameStyle(a: MarkdownRun, b: MarkdownRun): boolean {
    return !!a.bold === !!b.bold
        && !!a.italic === !!b.italic
        && !!a.strike === !!b.strike
        && !!a.code === !!b.code
        && !!a.mark === !!b.mark;
}

function mergeRuns(runs: MarkdownRun[]): MarkdownRun[] {
    const merged: MarkdownRun[] = [];
    for (const run of runs) {
        if (!run.text) continue;
        const prev = merged[merged.length - 1];
        if (prev && sameStyle(prev, run)) {
            prev.text += run.text;
        } else {
            merged.push({ ...run });
        }
    }
    return merged;
}

function findClosing(text: string, marker: string, from: number): number {
    let idx = text.indexOf(marker, from);
    while (idx !== -1) {
        if (idx > from && text[idx - 1] !== '\\') return idx;
        idx = text.indexOf(marker, idx + 1);
    }
    return -1;
}

function parseInline(text: string, inherited: Omit<MarkdownRun, 'text'> = {}): MarkdownRun[] {
    const runs: MarkdownRun[] = [];
    let buffer = '';
    const flush = () => {
        if (buffer) {
            runs.push({ text: buffer, ...inherited });
            buffer = '';
        }
    };
    let i = 0;
    while (i < text.length) {
        const ch = text[i];
        // Backslash escape for Markdown punctuation
        if (ch === '\\' && i + 1 < text.length && '*_~`=[]\\'.includes(text[i + 1])) {
            buffer += text[i + 1];
            i += 2;
            continue;
        }
        // Inline code: `code`
        if (ch === '`') {
            const end = text.indexOf('`', i + 1);
            if (end > i + 1) {
                flush();
                runs.push({ text: text.slice(i + 1, end), ...inherited, code: true });
                i = end + 1;
                continue;
            }
        }
        // Wikilink: [[target|alias]] or [[target]]
        if (ch === '[' && text[i + 1] === '[') {
            const end = text.indexOf(']]', i + 2);
            if (end > i + 2) {
                const raw = text.slice(i + 2, end);
                const pipe = raw.indexOf('|');
                const label = pipe !== -1 ? raw.slice(pipe + 1) : (raw.split('#')[0] || raw);
                buffer += label;
                i = end + 2;
                continue;
            }
        }
        // Markdown link: [label](url)
        if (ch === '[') {
            const closeBracket = text.indexOf(']', i + 1);
            if (closeBracket > i + 1 && text[closeBracket + 1] === '(') {
                const closeParen = text.indexOf(')', closeBracket + 2);
                if (closeParen > closeBracket + 2) {
                    flush();
                    runs.push(...parseInline(text.slice(i + 1, closeBracket), inherited));
                    i = closeParen + 1;
                    continue;
                }
            }
        }
        // Bold + Italic: ***text*** or ___text___
        if ((text.startsWith('***', i) || text.startsWith('___', i))) {
            const marker = text.slice(i, i + 3);
            const end = findClosing(text, marker, i + 3);
            if (end !== -1) {
                flush();
                runs.push(...parseInline(text.slice(i + 3, end), { ...inherited, bold: true, italic: true }));
                i = end + 3;
                continue;
            }
        }
        // Bold: **text** or __text__
        if (text.startsWith('**', i) || text.startsWith('__', i)) {
            const marker = text.slice(i, i + 2);
            const end = findClosing(text, marker, i + 2);
            if (end !== -1) {
                flush();
                runs.push(...parseInline(text.slice(i + 2, end), { ...inherited, bold: true }));
                i = end + 2;
                continue;
            }
        }
        // Highlight: ==text==
        if (text.startsWith('==', i)) {
            const end = findClosing(text, '==', i + 2);
            if (end !== -1) {
                flush();
                runs.push(...parseInline(text.slice(i + 2, end), { ...inherited, mark: true }));
                i = end + 2;
                continue;
            }
        }
        // Strikethrough: ~~text~~
        if (text.startsWith('~~', i)) {
            const end = findClosing(text, '~~', i + 2);
            if (end !== -1) {
                flush();
                runs.push(...parseInline(text.slice(i + 2, end), { ...inherited, strike: true }));
                i = end + 2;
                continue;
            }
        }
        // Italic: *text* (single asterisk, not followed by whitespace)
        if (ch === '*' && text[i + 1] && text[i + 1] !== '*' && !/\s/.test(text[i + 1])) {
            const end = findClosing(text, '*', i + 1);
            if (end !== -1 && !/\s/.test(text[end - 1])) {
                flush();
                runs.push(...parseInline(text.slice(i + 1, end), { ...inherited, italic: true }));
                i = end + 1;
                continue;
            }
        }
        buffer += ch;
        i++;
    }
    flush();
    return mergeRuns(runs);
}

/** Parse a single paragraph line of Markdown into styled inline runs. */
export function parseMarkdownParagraph(paragraph: string): MarkdownRun[] {
    if (!paragraph) return [];
    let body = paragraph;
    const inherited: Omit<MarkdownRun, 'text'> = {};
    // Strip leading blockquote marker
    body = body.replace(/^>\s?/, '');
    // Headings: ### Title -> bold line
    const heading = body.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
        body = heading[1];
        inherited.bold = true;
    } else {
        // Task list items
        const task = body.match(/^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/);
        if (task) {
            body = `${task[1]}${task[2].toLowerCase() === 'x' ? '☑ ' : '☐ '}${task[3]}`;
        } else {
            // Unordered list items
            const bullet = body.match(/^(\s*)[-*+]\s+(.*)$/);
            if (bullet) body = `${bullet[1]}• ${bullet[2]}`;
        }
    }
    return parseInline(body, inherited);
}

interface StyledAtom {
    text: string;
    style: Omit<MarkdownRun, 'text'>;
}

function measureRunsWidth(runs: MarkdownRun[], measure: (text: string, run: MarkdownRun) => number): number {
    let total = 0;
    for (const run of runs) {
        total += measure(run.text, run);
        if (run.code) total += 8;
    }
    return total;
}

function trimLineEnd(runs: MarkdownRun[]): MarkdownRun[] {
    const copy = runs.map(run => ({ ...run }));
    while (copy.length) {
        const last = copy[copy.length - 1];
        const trimmed = last.text.trimEnd();
        if (trimmed) {
            last.text = trimmed;
            break;
        }
        copy.pop();
    }
    return mergeRuns(copy);
}

/** Wrap Markdown text into visual lines of styled runs using real per-style width measurements. */
export function wrapMarkdownText(
    text: string,
    width: number,
    measure: (text: string, run: MarkdownRun) => number
): MarkdownRun[][] {
    const result: MarkdownRun[][] = [];
    for (const paragraph of cleanCardText(text).split('\n')) {
        const runs = parseMarkdownParagraph(paragraph);
        if (!runs.length) {
            result.push([]);
            continue;
        }
        let line: StyledAtom[] = [];
        const currentRuns = (): MarkdownRun[] => mergeRuns(line.map(atom => ({ text: atom.text, ...atom.style })));
        const currentWidth = (): number => measureRunsWidth(currentRuns(), measure);
        const wouldFit = (extra: StyledAtom): boolean => {
            const candidate = mergeRuns([...line, extra].map(atom => ({ text: atom.text, ...atom.style })));
            return measureRunsWidth(candidate, measure) <= width;
        };
        const breakLine = (nextChar: string) => {
            // Trim trailing spaces
            while (line.length && !line[line.length - 1].text.trim()) line.pop();
            let cut = line.length;
            if (CLOSING.test(nextChar) && cut > 1) cut--;
            while (cut > 0 && OPENING.includes(line[cut - 1].text)) cut--;
            const head = line.slice(0, cut);
            const carry = line.slice(cut);
            if (cut > 0 && carry.length) {
                const carryRuns = mergeRuns(carry.map(atom => ({ text: atom.text, ...atom.style })));
                if (measureRunsWidth(carryRuns, measure) + measure(nextChar, carryRuns[carryRuns.length - 1]) <= width) {
                    result.push(trimLineEnd(head.map(atom => ({ text: atom.text, ...atom.style }))));
                    line = carry;
                    return;
                }
            }
            if (line.length) result.push(trimLineEnd(line.map(atom => ({ text: atom.text, ...atom.style }))));
            line = [];
        };

        for (const run of runs) {
            const style: Omit<MarkdownRun, 'text'> = {
                bold: run.bold,
                italic: run.italic,
                strike: run.strike,
                code: run.code,
                mark: run.mark
            };
            const tokens = run.text.match(/\S+|[\t ]+/g) || [];
            for (const token of tokens) {
                const parts = graphemes(token);
                if (wouldFit({ text: token, style })) {
                    for (const part of parts) line.push({ text: part, style });
                    continue;
                }
                if (line.length) breakLine(parts[0] || '');
                if (!token.trim()) continue;
                if (wouldFit({ text: token, style })) {
                    for (const part of parts) line.push({ text: part, style });
                    continue;
                }
                for (const part of parts) {
                    if (line.length && !wouldFit({ text: part, style })) breakLine(part);
                    line.push({ text: part, style });
                }
            }
        }
        result.push(currentWidth() > 0 ? trimLineEnd(currentRuns()) : []);
    }
    return result;
}

/** Render Markdown text safely into a DOM element using Obsidian's DOM helpers (no innerHTML). */
export function renderMarkdownToElement(container: HTMLElement, text: string): void {
    container.empty();
    const paragraphs = text.replace(/\r\n?/g, '\n').split('\n');
    paragraphs.forEach((paragraph, index) => {
        if (index > 0) container.createEl('br');
        const runs = parseMarkdownParagraph(paragraph);
        for (const run of runs) {
            let cls = '';
            if (run.bold) cls += ' is-md-bold';
            if (run.italic) cls += ' is-md-italic';
            if (run.strike) cls += ' is-md-strike';
            if (run.code) cls += ' is-md-code';
            if (run.mark) cls += ' is-md-mark';
            if (cls) {
                container.createSpan({ cls: cls.trim(), text: run.text });
            } else {
                container.appendText(run.text);
            }
        }
    });
}
