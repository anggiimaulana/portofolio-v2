function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function sanitizeHref(rawUrl: string): string | null {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.startsWith('//')) return null;
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
    try {
        const parsed = new URL(trimmed);
        if (['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) {
            return trimmed;
        }
    } catch {
        return null;
    }
    return null;
}

function renderInlineMarkdown(raw: string): string {
    const codeTokens: string[] = [];
    let working = raw.replace(/`([^`\n]+)`/g, (_m, code: string) => {
        const idx = codeTokens.length;
        codeTokens.push(`<code>${escapeHtml(code)}</code>`);
        return `@@AMINLINE_CODE_${idx}@@`;
    });

    working = escapeHtml(working);

    working = working.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (full, label: string, url: string) => {
        const safeUrl = sanitizeHref(url.replace(/&amp;/g, '&'));
        if (!safeUrl) return full;
        const escapedUrl = safeUrl.replace(/"/g, '&quot;');
        return `<a href="${escapedUrl}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    working = working.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    working = working.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    working = working.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    working = working.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, '$1<em>$2</em>');
    working = working.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');

    codeTokens.forEach((html, idx) => {
        working = working.replace(`@@AMINLINE_CODE_${idx}@@`, html);
    });

    return working;
}

function splitTableRow(line: string): string[] {
    const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return trimmed.split('|').map((c) => c.trim());
}

function isTableSeparatorLine(line: string): boolean {
    const t = line.trim();
    if (!t.includes('|') && !t.includes('-')) return false;
    const cells = splitTableRow(t);
    return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function looksLikeMarkdown(text: string): boolean {
    const normalized = (text || '').replace(/\r\n?/g, '\n').trim();
    if (!normalized) return false;

    const lines = normalized.split('\n');
    let blockSignals = 0;

    if (lines.some((l) => /^#{1,4}\s+\S/.test(l.trim()))) blockSignals += 2;
    if (lines.some((l) => /^```/.test(l.trim()))) blockSignals += 2;
    if (lines.some((l) => /^>\s+\S/.test(l.trim()))) blockSignals += 1;
    if (lines.filter((l) => /^[-*+]\s+\S/.test(l.trim())).length >= 2) blockSignals += 2;
    if (lines.filter((l) => /^\d+\.\s+\S/.test(l.trim())).length >= 2) blockSignals += 2;

    for (let i = 0; i < lines.length - 1; i++) {
        if (lines[i].includes('|') && isTableSeparatorLine(lines[i + 1])) {
            blockSignals += 3;
            break;
        }
    }

    let inlineSignals = 0;
    if (/\*\*[^*\n]{2,}\*\*/.test(normalized)) inlineSignals += 1;
    if (/`[^`\n]{2,}`/.test(normalized)) inlineSignals += 1;
    if (/\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/.test(normalized)) inlineSignals += 1;

    return blockSignals >= 2 || (blockSignals >= 1 && inlineSignals >= 1) || inlineSignals >= 2;
}

export function markdownToHtml(markdown: string): string {
    const lines = (markdown || '').replace(/\r\n?/g, '\n').split('\n');
    const out: string[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i++;
            continue;
        }

        // Fenced code block
        if (/^```/.test(trimmed)) {
            const codeLines: string[] = [];
            i++;
            while (i < lines.length && !/^```/.test(lines[i].trim())) {
                codeLines.push(lines[i]);
                i++;
            }
            if (i < lines.length) i++;
            out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
            continue;
        }

        // Headings (# .. ####) — demote # to <h2> to preserve single page H1
        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+?)\s*#*$/);
        if (headingMatch) {
            const level = Math.max(2, Math.min(4, headingMatch[1].length));
            out.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
            i++;
            continue;
        }

        // Horizontal rule
        if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
            out.push('<hr>');
            i++;
            continue;
        }

        // GFM Table
        if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1])) {
            const headers = splitTableRow(trimmed);
            i += 2;
            const bodyRows: string[][] = [];
            while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
                bodyRows.push(splitTableRow(lines[i]));
                i++;
            }
            const thHtml = headers.map((h) => `<th>${renderInlineMarkdown(h)}</th>`).join('');
            const tbHtml = bodyRows
                .map((row) => {
                    const cells = headers.map((_, colIdx) => `<td>${renderInlineMarkdown(row[colIdx] ?? '')}</td>`).join('');
                    return `<tr>${cells}</tr>`;
                })
                .join('');
            out.push(`<table><thead><tr>${thHtml}</tr></thead><tbody>${tbHtml}</tbody></table>`);
            continue;
        }

        // Blockquote
        if (/^>\s?/.test(trimmed)) {
            const quoteLines: string[] = [];
            while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            out.push(`<blockquote><p>${renderInlineMarkdown(quoteLines.join(' '))}</p></blockquote>`);
            continue;
        }

        // Unordered list
        if (/^[-*+]\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
                items.push(`<li><p>${renderInlineMarkdown(lines[i].trim().replace(/^[-*+]\s+/, ''))}</p></li>`);
                i++;
            }
            out.push(`<ul>${items.join('')}</ul>`);
            continue;
        }

        // Ordered list
        if (/^\d+\.\s+/.test(trimmed)) {
            const items: string[] = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                items.push(`<li><p>${renderInlineMarkdown(lines[i].trim().replace(/^\d+\.\s+/, ''))}</p></li>`);
                i++;
            }
            out.push(`<ol>${items.join('')}</ol>`);
            continue;
        }

        // Paragraph
        const paraLines: string[] = [trimmed];
        i++;
        while (
            i < lines.length
            && lines[i].trim() !== ''
            && !/^(?:#{1,4}\s|```|>|[-*+]\s|\d+\.\s|(?:---+|\*\*\*+|___+)$)/.test(lines[i].trim())
            && !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
        ) {
            paraLines.push(lines[i].trim());
            i++;
        }
        out.push(`<p>${renderInlineMarkdown(paraLines.join(' '))}</p>`);
    }

    return out.join('');
}

export function extractMarkdownLinesFromParagraphHtml(html: string): string {
    const withBreaks = (html || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
        .replace(/<\/?(?:p|div)[^>]*>/gi, '\n')
        .replace(/<[^>]+>/g, '');

    if (typeof document !== 'undefined') {
        const ta = document.createElement('textarea');
        ta.innerHTML = withBreaks;
        return ta.value.replace(/\n{3,}/g, '\n\n').trim();
    }

    return withBreaks
        .replace(/&#96;/g, '`')
        .replace(/&#64;/g, '@')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#0*39;/g, "'")
        .trim();
}
