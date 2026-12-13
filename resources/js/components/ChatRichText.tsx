import React from 'react';
import { Link } from '@inertiajs/react';

/**
 * Safe, XSS-free React Markdown / Rich-Text Renderer for AI Chatbot responses.
 * Auto-parses:
 *  - **bold** and *bold*
 *  - _italic_
 *  - __underline__ and <u>underline</u>
 *  - ~~strikethrough~~
 *  - `inline code`
 *  - [label](url) and bare https:// URLs
 *  - Headings (# / ## / ###), bullet lists (- / *), numbered lists (1. / 2.), and blockquotes (>)
 * Zero `dangerouslySetInnerHTML`, zero bullet dots (uses square Neobrutalism markers).
 */

function isSafeHref(href: string): boolean {
    const trimmed = href.trim();
    return (
        trimmed.startsWith('https://') ||
        trimmed.startsWith('http://') ||
        trimmed.startsWith('/') ||
        trimmed.startsWith('mailto:')
    );
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
    const nodes: React.ReactNode[] = [];
    // Order matters: code -> markdown link -> u tag -> highlight ==text== -> double-underscore underline -> double-asterisk bold -> strikethrough -> single-asterisk bold -> single-underscore italic -> bare URL
    const tokenRe =
        /(`[^`\n]+`|\[[^\]]+\]\(([^)\s]+)\)|<u>([\s\S]+?)<\/u>|==([^=\n]+?)==|__([^_\n]+?)__|\*\*([^*\n]+?)\*\*|~~([^~\n]+?)~~|\*([^*\n]+?)\*|(?:^|(?<=[\s([{"']))_([^_\n]+?)_(?=$|[\s.,!?;:)\]}"'])|https?:\/\/[^\s<>)\]]+)/g;

    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let idx = 0;

    while ((match = tokenRe.exec(text)) !== null) {
        if (match.index > lastIndex) {
            nodes.push(text.slice(lastIndex, match.index));
        }

        const full = match[0];
        const k = `${keyPrefix}-${idx++}`;

        if (full.startsWith('`') && full.endsWith('`')) {
            nodes.push(
                <code
                    key={k}
                    className="px-1.5 py-0.5 font-mono text-[0.88em] bg-surface-alt border border-border-hard/40 text-brand-blue dark:text-sky-300"
                >
                    {full.slice(1, -1)}
                </code>,
            );
        } else if (full.startsWith('[')) {
            const labelMatch = full.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
            if (labelMatch && isSafeHref(labelMatch[2])) {
                const [, label, href] = labelMatch;
                if (href.startsWith('/')) {
                    nodes.push(
                        <Link
                            key={k}
                            href={href}
                            className="font-bold text-brand-blue underline decoration-2 underline-offset-2 hover:text-brand-blue-dark"
                        >
                            {label}
                        </Link>,
                    );
                } else {
                    nodes.push(
                        <a
                            key={k}
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-brand-blue underline decoration-2 underline-offset-2 hover:text-brand-blue-dark"
                        >
                            {label}
                        </a>,
                    );
                }
            } else {
                nodes.push(full);
            }
        } else if (match[3] !== undefined) {
            nodes.push(
                <span key={k} className="underline decoration-brand-blue decoration-2 underline-offset-2">
                    {renderInline(match[3], `${k}u`)}
                </span>,
            );
        } else if (match[4] !== undefined) {
            nodes.push(
                <mark
                    key={k}
                    className="px-1 py-0.5 bg-brand-tint text-ink font-bold border-b-2 border-brand-blue"
                >
                    {renderInline(match[4], `${k}hl`)}
                </mark>,
            );
        } else if (match[5] !== undefined) {
            nodes.push(
                <span key={k} className="underline decoration-brand-blue decoration-2 underline-offset-2">
                    {renderInline(match[5], `${k}uu`)}
                </span>,
            );
        } else if (match[6] !== undefined) {
            nodes.push(
                <strong key={k} className="font-extrabold text-ink">
                    {renderInline(match[6], `${k}b`)}
                </strong>,
            );
        } else if (match[7] !== undefined) {
            nodes.push(
                <span key={k} className="line-through opacity-75">
                    {renderInline(match[7], `${k}s`)}
                </span>,
            );
        } else if (match[8] !== undefined) {
            nodes.push(
                <strong key={k} className="font-extrabold text-ink">
                    {renderInline(match[8], `${k}sb`)}
                </strong>,
            );
        } else if (match[9] !== undefined) {
            nodes.push(
                <em key={k} className="italic">
                    {renderInline(match[9], `${k}i`)}
                </em>,
            );
        } else if (full.startsWith('http://') || full.startsWith('https://')) {
            const cleanUrl = full.replace(/[.,!?;:]+$/, '');
            const trailing = full.slice(cleanUrl.length);
            nodes.push(
                <React.Fragment key={k}>
                    <a
                        href={cleanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-brand-blue underline decoration-2 underline-offset-2 break-all"
                    >
                        {cleanUrl}
                    </a>
                    {trailing}
                </React.Fragment>,
            );
        } else {
            nodes.push(full);
        }

        lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < text.length) {
        nodes.push(text.slice(lastIndex));
    }

    return nodes;
}

export function InlineRichText({ text }: { text: string }) {
    if (!text) return null;
    return <>{renderInline(text, 'inl')}</>;
}

export function ChatRichText({ content, className = 'space-y-2 text-sm leading-relaxed break-words' }: { content: string; className?: string }) {
    const normalized = (content || '').replace(/\r\n/g, '\n').trim();
    if (!normalized) return null;

    const lines = normalized.split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (trimmed === '') {
            i++;
            continue;
        }

        // Fenced code block (```lang ... ```)
        if (trimmed.startsWith('```')) {
            const startIdx = i;
            const lang = trimmed.slice(3).trim();
            i++;
            const codeLines: string[] = [];
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i++;
            }
            if (i < lines.length && lines[i].trim().startsWith('```')) {
                i++;
            }
            blocks.push(
                <div key={`code-${startIdx}`} className="border-2 border-border-hard bg-slate-950 text-slate-100 overflow-x-auto">
                    {lang && (
                        <div className="px-3 py-1 border-b border-slate-800 font-mono text-[10px] uppercase tracking-wider text-sky-400">
                            {lang}
                        </div>
                    )}
                    <pre className="p-3 font-mono text-xs leading-relaxed">
                        <code>{codeLines.join('\n')}</code>
                    </pre>
                </div>,
            );
            continue;
        }

        // Headings: ### / ## / #
        const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const cls =
                level === 1
                    ? 'font-display font-bold text-base text-ink pt-1'
                    : level === 2
                      ? 'font-display font-bold text-[15px] text-ink pt-1'
                      : 'font-display font-bold text-sm text-brand-blue pt-0.5';
            blocks.push(
                <p key={`h-${i}`} className={cls}>
                    {renderInline(headingMatch[2], `h-${i}`)}
                </p>,
            );
            i++;
            continue;
        }

        // Unordered list (- item or * item)
        if (/^[-*]\s+/.test(trimmed)) {
            const items: string[] = [];
            const startIdx = i;
            while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
                i++;
            }
            blocks.push(
                <div key={`ul-${startIdx}`} className="space-y-1.5 pl-0.5">
                    {items.map((item, li) => (
                        <div key={li} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 bg-brand-blue border border-border-hard mt-2 shrink-0" />
                            <span className="flex-1 min-w-0 break-words">
                                {renderInline(item, `ul-${startIdx}-${li}`)}
                            </span>
                        </div>
                    ))}
                </div>,
            );
            continue;
        }

        // Ordered list (1. item)
        if (/^\d+\.\s+/.test(trimmed)) {
            const items: { num: string; body: string }[] = [];
            const startIdx = i;
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                const m = lines[i].trim().match(/^(\d+\.)\s+(.*)$/);
                if (m) items.push({ num: m[1], body: m[2] });
                i++;
            }
            blocks.push(
                <div key={`ol-${startIdx}`} className="space-y-1.5 pl-0.5">
                    {items.map((item, li) => (
                        <div key={li} className="flex items-start gap-2">
                            <span className="font-mono text-xs font-bold text-brand-blue mt-0.5 shrink-0">
                                {item.num}
                            </span>
                            <span className="flex-1 min-w-0 break-words">
                                {renderInline(item.body, `ol-${startIdx}-${li}`)}
                            </span>
                        </div>
                    ))}
                </div>,
            );
            continue;
        }

        // Blockquote (> text)
        if (trimmed.startsWith('>')) {
            const quoteLines: string[] = [];
            const startIdx = i;
            while (i < lines.length && lines[i].trim().startsWith('>')) {
                quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
                i++;
            }
            blocks.push(
                <blockquote
                    key={`q-${startIdx}`}
                    className="border-l-2 border-brand-blue pl-2.5 py-0.5 text-ink-muted italic space-y-1"
                >
                    {quoteLines.map((ql, qi) => (
                        <p key={qi}>{renderInline(ql, `q-${startIdx}-${qi}`)}</p>
                    ))}
                </blockquote>,
            );
            continue;
        }

        // Normal paragraph (merge consecutive plain lines)
        const paraLines: string[] = [];
        const startIdx = i;
        while (
            i < lines.length &&
            lines[i].trim() !== '' &&
            !/^(```|#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s?)/.test(lines[i].trim())
        ) {
            paraLines.push(lines[i].trim());
            i++;
        }
        blocks.push(
            <p key={`p-${startIdx}`} className="leading-relaxed break-words">
                {paraLines.map((pl, pi) => (
                    <React.Fragment key={pi}>
                        {pi > 0 && <br />}
                        {renderInline(pl, `p-${startIdx}-${pi}`)}
                    </React.Fragment>
                ))}
            </p>,
        );
    }

    return <div className={className}>{blocks}</div>;
}
