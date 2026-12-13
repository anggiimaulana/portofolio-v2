import katex from 'katex';
import 'katex/dist/katex.min.css';
import sanitizeHtml from 'sanitize-html';

export interface SeoEvalInput {
    title: string;
    meta_title: string;
    meta_description: string;
    excerpt: string;
    content: string;
    focus_keyword: string;
    image: string;
    canonical_url: string;
}

export interface SeoEvalResult {
    score: number;
    grade: 'good' | 'warning' | 'poor';
    passed: number;
    total: number;
    word_count: number;
    reading_time: number;
    checks: Record<string, boolean>;
}

export interface TocHeading {
    id: string;
    text: string;
    level: number;
}

export function stripHtml(html: string): string {
    return (html || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+([.,!?:;])/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
}

export function countWords(html: string): number {
    const plain = stripHtml(html);
    if (!plain) return 0;
    return plain
        .split(/\s+/)
        .filter((tok) => /[a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF]/.test(tok)).length;
}

export function slugifyText(input: string): string {
    return (input || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-')
        .replace(/-+/g, '-') || 'section';
}

/**
 * Exact 11-indicator SEO Analyzer (100% parity with PHP SeoAnalyzerService using Math.round).
 */
export function evaluateSeo(input: SeoEvalInput): SeoEvalResult {
    const title = (input.title || '').trim();
    const metaTitle = (input.meta_title || '').trim();
    const metaDesc = (input.meta_description || '').trim();
    const excerpt = (input.excerpt || '').trim();
    const content = input.content || '';
    const focusKeyword = (input.focus_keyword || '').trim();
    const image = (input.image || '').trim();
    const canonical = (input.canonical_url || '').trim();

    const wordCount = countWords(content);
    const hasKeyword = focusKeyword.length >= 3;
    const containsCI = (hay: string, needle: string) =>
        needle !== '' && hay.toLowerCase().includes(needle.toLowerCase());

    let canonicalValid = false;
    if (canonical) {
        try {
            const parsed = new URL(canonical);
            canonicalValid = (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.host);
        } catch {
            canonicalValid = false;
        }
    }

    const checks: Record<string, boolean> = {
        focus_keyword_present: hasKeyword,
        keyword_in_title: hasKeyword && containsCI(title, focusKeyword),
        keyword_in_meta_title: hasKeyword && containsCI(metaTitle, focusKeyword),
        keyword_in_meta_description: hasKeyword && containsCI(metaDesc, focusKeyword),
        keyword_in_excerpt: hasKeyword && containsCI(excerpt, focusKeyword),
        meta_title_length: metaTitle.length >= 50 && metaTitle.length <= 60,
        meta_description_length: metaDesc.length >= 140 && metaDesc.length <= 160,
        excerpt_length: excerpt.length >= 120 && excerpt.length <= 250,
        content_word_count: wordCount >= 350,
        has_primary_image: image !== '',
        canonical_url_valid: canonicalValid,
    };

    const total = Object.keys(checks).length;
    const passed = Object.values(checks).filter(Boolean).length;
    const score = Math.round((passed / total) * 100);
    const grade = score >= 80 ? 'good' : score >= 60 ? 'warning' : 'poor';

    return {
        score,
        grade,
        passed,
        total,
        word_count: wordCount,
        reading_time: Math.max(1, Math.ceil(wordCount / 200)),
        checks,
    };
}

const NAMED_ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    times: '×',
    divide: '÷',
    minus: '-',
    plusmn: '±',
    le: '≤',
    ge: '≥',
    ne: '≠',
    approx: '≈',
    sum: '∑',
    int: '∫',
    prod: '∏',
    infin: '∞',
    radic: '√',
    rarr: '→',
    larr: '←',
    harr: '↔',
    alpha: 'α',
    beta: 'β',
    gamma: 'γ',
    delta: 'δ',
    theta: 'θ',
    lambda: 'λ',
    mu: 'μ',
    pi: 'π',
    sigma: 'σ',
    omega: 'ω',
};

function decodeHtmlEntities(input: string): string {
    let cur = input;
    // Run up to 2 passes to recover double-encoded numeric entities like &amp;#61; -> &#61; -> =
    for (let pass = 0; pass < 2; pass++) {
        const next = cur
            .replace(/&#(\d+);/g, (_m, dec) => {
                const code = Number.parseInt(dec, 10);
                return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
            })
            .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
                const code = Number.parseInt(hex, 16);
                return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
            })
            .replace(/&([a-zA-Z]+);/g, (_m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? _m);
        if (next === cur) break;
        cur = next;
    }
    return cur;
}

function normalizeUnicodeMathToLatex(expr: string): string {
    return expr
        .replace(/×/g, ' \\times ')
        .replace(/÷/g, ' \\div ')
        .replace(/≤/g, ' \\le ')
        .replace(/≥/g, ' \\ge ')
        .replace(/≠/g, ' \\ne ')
        .replace(/≈/g, ' \\approx ')
        .replace(/±/g, ' \\pm ')
        .replace(/∞/g, ' \\infty ')
        .replace(/→/g, ' \\to ')
        .replace(/←/g, ' \\leftarrow ')
        .replace(/↔/g, ' \\leftrightarrow ')
        .replace(/∑/g, ' \\sum ')
        .replace(/∏/g, ' \\prod ')
        .replace(/∫/g, ' \\int ')
        .replace(/√/g, ' \\sqrt ')
        .replace(/α/g, ' \\alpha ')
        .replace(/β/g, ' \\beta ')
        .replace(/γ/g, ' \\gamma ')
        .replace(/δ/g, ' \\delta ')
        .replace(/θ/g, ' \\theta ')
        .replace(/λ/g, ' \\lambda ')
        .replace(/μ/g, ' \\mu ')
        .replace(/π/g, ' \\pi ')
        .replace(/σ/g, ' \\sigma ')
        .replace(/ω/g, ' \\omega ');
}

function wrapHumanWordsInLatex(segment: string): string {
    // Wrap multi-letter words/phrases (e.g. "Skor Akhir", "Cosine Similarity") in \text{...}
    // while leaving single-letter math symbols (x, y, n, i) and numbers untouched.
    return segment.replace(/(?<!\\)\b([A-Za-z][A-Za-z0-9_-]{1,}(?:\s+[A-Za-z][A-Za-z0-9_-]*)*)\b/g, (word) => {
        const lower = word.toLowerCase();
        if (['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'lim', 'min', 'max', 'argmax', 'argmin', 'sum', 'int', 'inf'].includes(lower)) {
            if (lower === 'inf') return '\\infty';
            if (lower === 'argmax') return '\\operatorname*{arg\\,max}';
            if (lower === 'argmin') return '\\operatorname*{arg\\,min}';
            return `\\${lower}`;
        }
        return `\\text{${word}}`;
    });
}

function humanFormulaToLatex(rawExpr: string): string {
    const decoded = decodeHtmlEntities(rawExpr).trim();
    if (!decoded) return '';

    // If the author already wrote LaTeX commands (\frac, \sum, \lim, \int, \sqrt, etc.), honor them directly!
    if (/\\(?:frac|dfrac|tfrac|sum|lim|int|iint|oint|prod|sqrt|left|right|begin|text|mathrm|mathbf|alpha|beta|gamma|theta|sigma|lambda|cdot|times|le|ge|ne|approx|to|infty|partial|nabla)\b/.test(decoded)) {
        return normalizeUnicodeMathToLatex(decoded);
    }

    // Handle plain-text fraction expressions like `LHS = (Numerator ÷ Denominator)` or `LHS = (Numerator) / (Denominator)`
    const parenFrac = decoded.match(/^([^=]+=)\s*\(([^()÷/]+)\s*[÷/]\s*([^()]+)\)$/);
    if (parenFrac) {
        const lhs = wrapHumanWordsInLatex(parenFrac[1].replace(/=$/, '').trim());
        const num = wrapHumanWordsInLatex(parenFrac[2].trim().replace(/\*/g, ' \\times '));
        const den = wrapHumanWordsInLatex(parenFrac[3].trim().replace(/\*/g, ' \\times '));
        return `${lhs} = \\frac{${num}}{${den}}`;
    }

    const dualParenFrac = decoded.match(/^([^=]+=)\s*\(([^()]+)\)\s*[÷/]\s*\(([^()]+)\)$/);
    if (dualParenFrac) {
        const lhs = wrapHumanWordsInLatex(dualParenFrac[1].replace(/=$/, '').trim());
        const num = wrapHumanWordsInLatex(dualParenFrac[2].trim().replace(/\*/g, ' \\times '));
        const den = wrapHumanWordsInLatex(dualParenFrac[3].trim().replace(/\*/g, ' \\times '));
        return `${lhs} = \\frac{${num}}{${den}}`;
    }

    // General plain-text formula (e.g. `Skor Akhir = (0.72 * Cosine Similarity) + (0.28 * Skor Leksikal)`)
    const withOps = normalizeUnicodeMathToLatex(decoded)
        .replace(/<=/g, ' \\le ')
        .replace(/>=/g, ' \\ge ')
        .replace(/!=/g, ' \\ne ')
        .replace(/->/g, ' \\to ')
        .replace(/\*/g, ' \\times ');

    return wrapHumanWordsInLatex(withOps);
}

function renderKatexSafe(latex: string, displayMode: boolean): string {
    try {
        return katex.renderToString(latex, {
            displayMode,
            throwOnError: false,
            strict: false,
            trust: false,
            output: 'htmlAndMathml',
        });
    } catch {
        const safe = latex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `<code>${safe}</code>`;
    }
}

/**
 * Extract all formula blocks & LaTeX math (Rumus/Formula blockquotes, $$...$$, \[...\], \(...\), $...$)
 * BEFORE sanitization and restore them as KaTeX-rendered HTML AFTER sanitizeHtml (trust: false = XSS-safe).
 */
function extractMathPlaceholders(rawHtml: string): { html: string; mathMap: Map<string, string> } {
    const mathMap = new Map<string, string>();
    let idx = 0;

    const register = (latex: string, displayMode: boolean): string => {
        const token = `AMKATECHTOKEN${idx++}END`;
        const rendered = renderKatexSafe(latex, displayMode);
        const wrapped = displayMode
            ? `<div class="blog-formula-card">${rendered}</div>`
            : `<span class="blog-math-inline">${rendered}</span>`;
        mathMap.set(token, wrapped);
        return displayMode ? `<p>${token}</p>` : token;
    };

    // Protect <pre>...</pre> and <code>...</code> (except Rumus/Formula blockquotes handled first) from accidental $ matching
    const codePlaceholders = new Map<string, string>();
    let codeIdx = 0;

    // 1. Upgrade legacy / editor formula blockquotes:
    //    <blockquote><p><strong>Rumus:</strong> <code>...</code></p></blockquote>
    let working = rawHtml.replace(
        /<blockquote>\s*<p>\s*<strong>\s*(?:Rumus|Formula)\s*:?\s*<\/strong>\s*:?\s*<code>([\s\S]*?)<\/code>\s*<\/p>\s*<\/blockquote>/gi,
        (_m, expr: string) => {
            const latex = humanFormulaToLatex(expr);
            return register(latex, true);
        },
    );

    // Also handle formula blockquotes where the formula is plain text (without <code>)
    working = working.replace(
        /<blockquote>\s*<p>\s*<strong>\s*(?:Rumus|Formula)\s*:?\s*<\/strong>\s*:?\s*([^<]+)<\/p>\s*<\/blockquote>/gi,
        (_m, expr: string) => {
            const latex = humanFormulaToLatex(expr);
            return register(latex, true);
        },
    );

    // Temporarily mask <pre>...</pre> and <code>...</code> so code snippets containing $var or $$ aren't treated as math
    working = working.replace(/<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>/gi, (block) => {
        const key = `AMCODEPROTECT${codeIdx++}END`;
        codePlaceholders.set(key, block);
        return key;
    });

    // 2. Display LaTeX math: $$ ... $$ (even when wrapped in <p>...</p>)
    working = working.replace(/(?:<p>\s*)?\$\$([\s\S]+?)\$\$(?:\s*<\/p>)?/g, (_m, expr: string) => {
        const cleaned = decodeHtmlEntities(expr.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[^>]+>/g, '')).trim();
        if (!cleaned) return _m;
        return register(normalizeUnicodeMathToLatex(cleaned), true);
    });

    // 3. Display LaTeX math: \[ ... \]
    working = working.replace(/(?:<p>\s*)?\\\[([\s\S]+?)\\\](?:\s*<\/p>)?/g, (_m, expr: string) => {
        const cleaned = decodeHtmlEntities(expr.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[^>]+>/g, '')).trim();
        if (!cleaned) return _m;
        return register(normalizeUnicodeMathToLatex(cleaned), true);
    });

    // 4. Inline LaTeX math: \( ... \)
    working = working.replace(/\\\(([\s\S]+?)\\\)/g, (_m, expr: string) => {
        const cleaned = decodeHtmlEntities(expr.replace(/<\/?[^>]+>/g, '')).trim();
        if (!cleaned) return _m;
        return register(normalizeUnicodeMathToLatex(cleaned), false);
    });

    // 5. Inline LaTeX math: $ ... $ (strictly avoids currency like $100 or $50/mo)
    working = working.replace(
        /(?<![\\$\d])\$(?!\s)([^$\n<>]+?)(?<!\s)\$(?!\d)/g,
        (full, expr: string) => {
            const trimmed = expr.trim();
            // Skip plain prices / currency ranges (e.g., "100", "25.50", "10 - 20")
            if (/^\d[\d.,\s-]*$/.test(trimmed)) return full;
            const cleaned = decodeHtmlEntities(trimmed);
            return register(normalizeUnicodeMathToLatex(cleaned), false);
        },
    );

    // Restore protected <pre>/<code> blocks
    codePlaceholders.forEach((orig, key) => {
        working = working.replace(key, orig);
    });

    return { html: working, mathMap };
}

/**
 * Render-time Layer-2 Sanitizer + Full KaTeX Math Engine (fractions, sigma, limits, integrals)
 * + TOC Deduplication (Fix #6) + Single Table Wrap (Fix #8).
 */
export function formatArticleContent(rawHtml: string): { html: string; headings: TocHeading[] } {
    if (!rawHtml) return { html: '', headings: [] };

    const { html: withTokens, mathMap } = extractMathPlaceholders(rawHtml);

    const sanitized = sanitizeHtml(withTokens, {
        allowedTags: [
            'p', 'br', 'hr', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's',
            'mark', 'sub', 'sup', 'small', 'ul', 'ol', 'li', 'a', 'img', 'figure',
            'figcaption', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody',
            'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'div', 'span', 'details', 'summary',
        ],
        allowedAttributes: {
            '*': ['id', 'class', 'title', 'data-download', 'data-download-url', 'data-download-title', 'data-download-filename', 'data-download-size', 'data-download-ext', 'data-download-desc'],
            a: ['href', 'target', 'rel', 'title', 'download', 'data-download', 'data-download-style'],
            img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
            th: ['colspan', 'rowspan', 'align', 'colwidth'],
            td: ['colspan', 'rowspan', 'align', 'colwidth'],
            colgroup: ['span'],
            col: ['span', 'width', 'colwidth'],
        },
        allowedSchemes: ['http', 'https', 'mailto', 'tel'],
        allowProtocolRelative: false,
        transformTags: {
            '*': (tagName, attribs) => {
                if (attribs['data-download-url'] && !isSafeDownloadUrlAttr(attribs['data-download-url'])) {
                    delete attribs['data-download-url'];
                }
                return { tagName, attribs };
            },
            col: (tagName, attribs) => {
                if (!attribs.width && attribs.colwidth) {
                    const first = String(attribs.colwidth).split(',')[0]?.trim();
                    if (first && /^\d+$/.test(first)) {
                        attribs.width = first;
                    }
                }
                return { tagName, attribs };
            },
            a: (tagName, attribs) => {
                if (attribs.target === '_blank') {
                    attribs.rel = 'noopener noreferrer';
                }
                if (attribs['data-download-url'] && !isSafeDownloadUrlAttr(attribs['data-download-url'])) {
                    delete attribs['data-download-url'];
                }
                return { tagName, attribs };
            },
        },
    });

    // Fix #6: Deduplicate heading IDs cleanly with frequency map
    const headings: TocHeading[] = [];
    const seenIds = new Map<string, number>();

    const withHeadingIds = sanitized.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi, (_m, lvl, attrs, inner) => {
        const text = stripHtml(inner);
        const base = slugifyText(text);
        const count = (seenIds.get(base) || 0) + 1;
        seenIds.set(base, count);
        const uniqueId = count === 1 ? base : `${base}-${count}`;
        headings.push({ id: uniqueId, text, level: Number(lvl) });
        const cleanedAttrs = (attrs || '').replace(/\sid="[^"]*"/gi, '');
        return `<h${lvl} id="${uniqueId}"${cleanedAttrs}>${inner}</h${lvl}>`;
    });

    // Fix #8: Avoid double-wrapping tables already inside .table-container
    let finalHtml = withHeadingIds.replace(
        /(<div[^>]*class="[^"]*table-container[^"]*"[^>]*>[\s\S]*?<\/div>)|(<table[\s\S]*?<\/table>)/gi,
        (match, existingWrap, bareTable) => {
            if (existingWrap) return existingWrap;
            return `<div class="table-container">${bareTable}</div>`;
        },
    );

    // Restore KaTeX rendered blocks (unwrapping any <p> wrapper around block-level .blog-formula-card)
    mathMap.forEach((renderedHtml, token) => {
        if (renderedHtml.startsWith('<div')) {
            finalHtml = finalHtml.replace(`<p>${token}</p>`, renderedHtml);
        }
        finalHtml = finalHtml.replace(token, renderedHtml);
    });

    return { html: finalHtml, headings };
}

export function isSafeDownloadUrlAttr(raw: string): boolean {
    const val = (raw || '').trim();
    if (!val) return false;
    if (val.startsWith('//')) return false;
    if (val.startsWith('/')) return true;
    try {
        const u = new URL(val);
        return u.protocol === 'http:' || u.protocol === 'https:';
    } catch {
        return false;
    }
}

export function utcIsoToWibInput(iso?: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
    return wib.toISOString().slice(0, 16);
}

export function wibInputToIso(localInput?: string | null): string | null {
    const val = (localInput || '').trim();
    if (!val) return null;
    if (/[zZ]|[+-]\d{2}:\d{2}$/.test(val)) return val;
    const base = val.slice(0, 16);
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(base) ? `${base}:00+07:00` : val;
}

export function formatWibDateTime(iso?: string | null): string {
    const wibInput = utcIsoToWibInput(iso);
    if (!wibInput) return '';
    return `${wibInput.replace('T', ' ')} WIB`;
}

export function validateStrictPublishClient(evalRes: SeoEvalResult, status: string): string | null {
    if (status !== 'published' && status !== 'scheduled') return null;
    if (!evalRes.checks.focus_keyword_present) {
        return 'Focus keyword minimal 3 karakter wajib diisi sebelum publish/jadwal.';
    }
    if (!evalRes.checks.content_word_count) {
        return `Konten artikel minimal 350 kata sebelum publish/jadwal (saat ini ${evalRes.word_count} kata).`;
    }
    if (!evalRes.checks.meta_title_length) {
        return 'Meta Title wajib memiliki panjang 50–60 karakter sebelum publish/jadwal.';
    }
    if (!evalRes.checks.meta_description_length) {
        return 'Meta Description wajib memiliki panjang 140–160 karakter sebelum publish/jadwal.';
    }
    if (!evalRes.checks.excerpt_length) {
        return 'Excerpt wajib memiliki panjang 120–250 karakter sebelum publish/jadwal.';
    }
    if (!evalRes.checks.canonical_url_valid) {
        return 'Canonical URL wajib valid (http/https) sebelum publish/jadwal.';
    }
    return null;
}

export function articleToPlainText(html: string): string {
    return stripHtml(
        (html || '')
            .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
            .replace(/<br\s*\/?>/gi, '\n'),
    );
}

export function articleToHtmlDocument(title: string, bodyHtml: string, description = ''): string {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>${esc(title)}</title>\n  <meta name="description" content="${esc(description)}">\n</head>\n<body>\n  <article>\n    <h1>${esc(title)}</h1>\n    ${bodyHtml}\n  </article>\n</body>\n</html>\n`;
}

export function articleToMarkdown(title: string, html: string): string {
    const md = (html || '')
        .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n\n')
        .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n\n')
        .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n#### $1\n\n')
        .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
        .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
        .replace(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
        .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
        .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n\n')
        .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    return `# ${title}\n\n${md}\n`;
}
