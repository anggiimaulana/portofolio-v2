import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ChevronDown, HelpCircle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, SectionHeader } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { FaqItem, SharedPageProps } from '@/types';

export default function FaqPage({
    faqs,
    categories,
    filters,
}: {
    faqs: FaqItem[];
    categories: { id: number; name_en: string; name_id: string; slug: string; faqs_count?: number }[];
    filters: { q: string; category: string; sort?: string; open: string };
}) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const [openSlug, setOpenSlug] = useState<string>(filters.open || faqs[0]?.slug || '');
    const [votes, setVotes] = useState<Record<number, { yes: number; no: number; voted?: boolean }>>({});
    const { isLoading, navigate, reset } = useRealtimeFilter('/faq', filters);
    const hdr = site.pageHeaders?.faq;

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const toggleItem = (slug: string) => {
        const next = openSlug === slug ? '' : slug;
        setOpenSlug(next);
        const url = new URL(window.location.href);
        if (next) url.searchParams.set('open', next);
        else url.searchParams.delete('open');
        window.history.replaceState({}, '', url.toString());
    };

    const voteHelpful = async (faq: FaqItem, vote: 'yes' | 'no') => {
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        const resp = await fetch(`/api/engage/faq/${faq.id}/helpful`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
            body: JSON.stringify({ vote }),
        });
        if (resp.ok) {
            const d = await resp.json();
            setVotes((prev) => ({ ...prev, [faq.id]: { yes: d.helpful_yes, no: d.helpful_no, voted: true } }));
        }
    };

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
                <SectionHeader
                    as="h1"
                    eyebrow={hdr ? (isId ? hdr.eyebrow_id : hdr.eyebrow_en) : 'FAQ & HIRING INFO'}
                    title={hdr ? (isId ? hdr.title_id : hdr.title_en) : isId ? 'Pertanyaan yang Sering Diajukan' : 'Frequently Asked Questions'}
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Informasi cepat untuk HRD, tech recruiter, dan calon klien proyek.'
                              : 'Direct answers for tech recruiters, hiring managers, and prospective engineering clients.'
                    }
                    actionHref="/contact"
                    actionLabel={isId ? 'Tanya Langsung' : 'Ask Directly'}
                />

                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari pertanyaan atau topik...' : 'Search questions or topics...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={filters.category}
                    onTabChange={(category) => navigate({ category }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua Topik' : 'All Topics', count: categories.reduce((acc, c) => acc + (c.faqs_count ?? 0), 0) || undefined },
                        ...categories.map((c) => ({
                            value: c.slug,
                            label: isId ? c.name_id : c.name_en,
                            count: c.faqs_count,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'sort',
                            value: filters.sort || 'default',
                            label: isId ? 'Urutkan' : 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'default', label: isId ? 'Urut: Prioritas' : 'Sort: Priority' },
                                { value: 'helpful', label: isId ? 'Urut: Paling Membantu' : 'Sort: Most Helpful' },
                                { value: 'az', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    activeFilterCount={[filters.category, filters.sort && filters.sort !== 'default' ? filters.sort : ''].filter(Boolean).length}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                />

                {isLoading ? (
                    <GridCardsSkeleton count={4} cols={1} />
                ) : (
                <div className="space-y-3.5">
                    {faqs.map((faq) => {
                        const isOpen = openSlug === faq.slug;
                        const v = votes[faq.id] || { yes: faq.helpful_yes, no: faq.helpful_no };
                        return (
                            <BrutalCard key={faq.id} className="overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => toggleItem(faq.slug)}
                                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-surface-alt cursor-pointer"
                                    aria-expanded={isOpen}
                                >
                                    <div className="space-y-1">
                                        {faq.category && (
                                            <BrutalBadge variant="sky">
                                                <HelpCircle className="w-3 h-3" />
                                                {isId ? faq.category.name_id : faq.category.name_en}
                                            </BrutalBadge>
                                        )}
                                        <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                                            {isId ? faq.question_id : faq.question_en}
                                        </h2>
                                    </div>
                                    <ChevronDown className={`w-5 h-5 text-brand-blue shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {isOpen && (
                                    <div className="px-5 pb-5 pt-2 border-t-2 border-border-hard bg-surface-alt/50 space-y-4">
                                        <p className="text-sm sm:text-base text-ink leading-relaxed">
                                            {isId ? faq.answer_id : faq.answer_en}
                                        </p>
                                        <div className="flex items-center justify-between pt-3 border-t border-border-hard/40 text-xs font-mono">
                                            <span className="text-ink-muted">
                                                {isId ? 'Apakah jawaban ini membantu?' : 'Was this answer helpful?'}
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={v.voted}
                                                    onClick={() => voteHelpful(faq, 'yes')}
                                                    className="brutal-btn bg-surface text-ink px-2.5 py-1 text-xs"
                                                >
                                                    <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
                                                    <span>{v.yes}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={v.voted}
                                                    onClick={() => voteHelpful(faq, 'no')}
                                                    className="brutal-btn bg-surface text-ink px-2.5 py-1 text-xs"
                                                >
                                                    <ThumbsDown className="w-3.5 h-3.5 text-red-600" />
                                                    <span>{v.no}</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </BrutalCard>
                        );
                    })}
                </div>
                )}

                <BrutalCard className="p-6 bg-brand-tint flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                        <h3 className="font-display font-bold text-lg text-ink">
                            {isId ? 'Masih punya pertanyaan spesifik?' : 'Still have a specific question?'}
                        </h3>
                        <p className="text-sm text-ink-muted">
                            {isId ? 'Gunakan AI Assistant di pojok kanan bawah atau kirim pesan langsung.' : 'Use the AI Portfolio Assistant in the bottom corner or send a direct message.'}
                        </p>
                    </div>
                    <Link href="/contact" className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs shrink-0">
                        {isId ? 'Buka Halaman Kontak' : 'Go to Contact Page'}
                    </Link>
                </BrutalCard>
            </div>
        </PublicLayout>
    );
}
