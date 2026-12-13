import React from 'react';
import { CheckCircle2, ClipboardList, Circle } from 'lucide-react';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import type { SeoEvalResult } from '@/lib/seo';

interface BlogChecklistPanelProps {
    seoResult: SeoEvalResult;
    hasCategory: boolean;
    hasTags: boolean;
    hasIndonesianTranslation: boolean;
}

export function BlogChecklistPanel({
    seoResult,
    hasCategory,
    hasTags,
    hasIndonesianTranslation,
}: BlogChecklistPanelProps) {
    const items = [
        { label: 'Focus keyword minimal 3 karakter', ok: Boolean(seoResult.checks.focus_keyword_present) },
        { label: 'Focus keyword ada di Judul', ok: Boolean(seoResult.checks.keyword_in_title) },
        { label: 'Meta Title 50–60 karakter', ok: Boolean(seoResult.checks.meta_title_length) },
        { label: 'Meta Description 140–160 karakter', ok: Boolean(seoResult.checks.meta_description_length) },
        { label: 'Excerpt 120–250 karakter', ok: Boolean(seoResult.checks.excerpt_length) },
        { label: 'Konten minimal 350 kata', ok: Boolean(seoResult.checks.content_word_count) },
        { label: 'Gambar sampul (Featured Image) terpasang', ok: Boolean(seoResult.checks.has_primary_image) },
        { label: 'Canonical URL valid (http/https)', ok: Boolean(seoResult.checks.canonical_url_valid) },
        { label: 'Kategori & Tags (min 1) terisi', ok: hasCategory && hasTags },
        { label: 'Versi Bahasa Indonesia terisi', ok: hasIndonesianTranslation },
    ];

    const passed = items.filter((i) => i.ok).length;

    return (
        <BrutalCard className="p-5 space-y-3">
            <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm inline-flex items-center gap-1.5">
                    <ClipboardList className="w-4 h-4 text-brand-blue" />
                    <span>Pre-Publish Checklist</span>
                </h2>
                <BrutalBadge variant={passed === items.length ? 'success' : passed >= 7 ? 'warning' : 'danger'}>
                    {passed}/{items.length}
                </BrutalBadge>
            </div>
            <div className="space-y-1.5 text-xs">
                {items.map((item) => (
                    <div key={item.label} className="flex items-center gap-2 py-0.5 border-b border-border-hard/15">
                        {item.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                            <Circle className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        )}
                        <span className={item.ok ? 'text-ink' : 'text-ink-muted'}>{item.label}</span>
                    </div>
                ))}
            </div>
        </BrutalCard>
    );
}
