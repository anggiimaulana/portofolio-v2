import React from 'react';
import { countWords, stripHtml } from '@/lib/seo';

interface WordCountBarProps {
    html: string;
    targetMinWords?: number;
}

export function WordCountBar({ html, targetMinWords = 350 }: WordCountBarProps) {
    const plain = stripHtml(html);
    const words = countWords(html);
    const chars = plain.length;
    const readMin = Math.max(1, Math.ceil(words / 200));
    const ok = words >= targetMinWords;

    return (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-2 border-t-0 border-border-hard bg-surface-alt font-mono text-[11px]">
            <div className="flex items-center gap-3 text-ink-muted">
                <span><strong className="text-ink">{words}</strong> kata</span>
                <span><strong className="text-ink">{chars}</strong> karakter</span>
                <span>~<strong className="text-ink">{readMin}</strong> menit baca</span>
            </div>
            <span className={`font-bold ${ok ? 'text-emerald-600' : 'text-amber-600'}`}>
                Target: min {targetMinWords} kata {ok ? '✓' : `(${targetMinWords - words} lagi)`}
            </span>
        </div>
    );
}
