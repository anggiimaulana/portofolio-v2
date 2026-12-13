import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, BookOpen, Clock, Eye } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, BrutalPagination, SectionHeader } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { BlogPost, Paginated, SharedPageProps } from '@/types';

interface BlogIndexProps {
    posts: Paginated<BlogPost>;
    categories: { id: number; name_en: string; name_id: string; slug: string; posts_count: number }[];
    activeCategory: { id: number; name_en: string; name_id: string; slug: string; description_en?: string; description_id?: string } | null;
    filters: { q: string; category: string; tag: string; sort: string; view: 'grid' | 'table'; per_page: number };
}

export default function BlogIndex({ posts, categories, activeCategory, filters }: BlogIndexProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const { isLoading, navigate, reset } = useRealtimeFilter('/blog', filters);
    const hdr = site.pageHeaders?.blog;

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const apply = (patch: Record<string, string | number>) => {
        navigate(patch, true);
    };

    const activeFilterCount = [filters.category, filters.tag, filters.sort !== 'latest' ? filters.sort : ''].filter(Boolean).length;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={
                        hdr
                            ? isId
                                ? hdr.eyebrow_id
                                : hdr.eyebrow_en
                            : isId
                              ? 'JURNAL REKAYASA & ARTIKEL'
                              : 'ENGINEERING JOURNAL & INSIGHTS'
                    }
                    title={
                        activeCategory
                            ? isId
                                ? activeCategory.name_id
                                : activeCategory.name_en
                            : hdr
                              ? isId
                                  ? hdr.title_id
                                  : hdr.title_en
                              : isId
                                ? 'Artikel Teknis & Catatan Rekayasa'
                                : 'Technical Writing & Engineering Notes'
                    }
                    subtitle={
                        activeCategory
                            ? isId
                                ? activeCategory.description_id
                                : activeCategory.description_en
                            : hdr
                              ? isId
                                  ? hdr.subtitle_id
                                  : hdr.subtitle_en
                              : isId
                                ? 'Catatan rekayasa produksi, bedah arsitektur sistem, dan wawasan teknologi terbaru.'
                                : 'Production engineering notes, system architecture breakdowns, and applied AI insights.'
                    }
                />

                {/* Unified 1-Section Control Bar (Category Tabs + Search + Sort + Per-Page + View Mode) */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari topik, teknologi, atau judul artikel...' : 'Search topic, keyword, or article title...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => apply({ q })}
                    activeTab={filters.category}
                    onTabChange={(category) => apply({ category })}
                    tabs={[
                        { value: '', label: isId ? 'Semua Artikel' : 'All Articles' },
                        ...categories.map((cat) => ({
                            value: cat.slug,
                            label: isId ? cat.name_id : cat.name_en,
                            count: cat.posts_count,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: isId ? 'Urutkan artikel' : 'Sort articles',
                            onChange: (sort) => apply({ sort }),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'popular', label: isId ? 'Urut: Terpopuler' : 'Sort: Most Read' },
                                { value: 'reading_time', label: isId ? 'Urut: Artikel Terpanjang' : 'Sort: Longest Read' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                            ],
                        },
                    ]}
                    viewMode={filters.view}
                    onViewModeChange={(view) => apply({ view })}
                    perPage={filters.per_page}
                    onPerPageChange={(per_page) => apply({ per_page })}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    className="mb-8"
                />

                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={6} cols={5} /> : <GridCardsSkeleton count={6} cols={3} />
                ) : filters.view === 'table' ? (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[720px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white border-b-2 border-border-hard font-mono text-xs uppercase">
                                        <th className="px-4 py-3 w-14">No</th>
                                        <th className="px-4 py-3">{isId ? 'Judul Artikel' : 'Article Title'}</th>
                                        <th className="px-4 py-3">{isId ? 'Kategori' : 'Category'}</th>
                                        <th className="px-4 py-3">{isId ? 'Baca' : 'Read'}</th>
                                        <th className="px-4 py-3">Views</th>
                                        <th className="px-4 py-3 text-right">{isId ? 'Aksi' : 'Read'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {posts.data.map((p, idx) => {
                                        const no = (posts.current_page - 1) * posts.per_page + idx + 1;
                                        return (
                                            <tr key={p.id} className="border-b-2 border-border-hard hover:bg-surface-alt/70">
                                                <td className="px-4 py-3 font-mono font-bold text-xs text-brand-blue">{String(no).padStart(2, '0')}</td>
                                                <td className="px-4 py-3">
                                                    <Link href={`/blog/${p.slug}`} className="font-display font-bold text-sm text-ink hover:text-brand-blue">
                                                        {isId ? p.title_id : p.title_en}
                                                    </Link>
                                                    <p className="text-xs text-ink-muted line-clamp-1">{isId ? p.excerpt_id : p.excerpt_en}</p>
                                                </td>
                                                <td className="px-4 py-3"><BrutalBadge variant="sky">{isId ? p.category?.name_id : p.category?.name_en}</BrutalBadge></td>
                                                <td className="px-4 py-3 font-mono text-xs">{Math.max(1, Math.ceil((p.word_count || 200) / 200))} min</td>
                                                <td className="px-4 py-3 font-mono text-xs">{p.views_count}</td>
                                                <td className="px-4 py-3 text-right">
                                                    <Link href={`/blog/${p.slug}`} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                                        {isId ? 'Baca' : 'Read'}
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                ) : (
                    <div className="centered-grid-3">
                        {posts.data.map((p) => (
                            <BrutalCard key={p.id} hover className="flex flex-col overflow-hidden">
                                <Link href={`/blog/${p.slug}`} className="block aspect-[16/9] border-b-2 border-border-hard bg-surface-alt overflow-hidden">
                                    <img
                                        src={p.cover?.url || p.cover_image_url || '/storage/legacy/portfolios/rag-llm.png'}
                                        alt={isId ? p.title_id : p.title_en}
                                        loading="lazy"
                                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                    />
                                </Link>
                                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2.5">
                                            <BrutalBadge variant="sky">{isId ? p.category?.name_id : p.category?.name_en}</BrutalBadge>
                                            <span className="font-mono text-xs text-ink-muted inline-flex items-center gap-1">
                                                <Clock className="w-3.5 h-3.5 text-brand-blue" />
                                                {Math.max(1, Math.ceil((p.word_count || 200) / 200))} min
                                            </span>
                                        </div>
                                        <Link href={`/blog/${p.slug}`}>
                                            <h2 className="font-display font-bold text-lg text-ink hover:text-brand-blue leading-snug">
                                                {isId ? p.title_id : p.title_en}
                                            </h2>
                                        </Link>
                                        <p className="mt-2 text-sm text-ink-muted line-clamp-3">{isId ? p.excerpt_id : p.excerpt_en}</p>
                                    </div>
                                    <div className="flex items-center justify-between pt-3 border-t-2 border-border-hard">
                                        <span className="font-mono text-xs text-ink-muted inline-flex items-center gap-1">
                                            <Eye className="w-3.5 h-3.5 text-brand-blue" />
                                            {p.views_count}
                                        </span>
                                        <Link href={`/blog/${p.slug}`} className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-brand-blue hover:underline">
                                            <BookOpen className="w-3.5 h-3.5" />
                                            <span>{isId ? 'Baca Artikel' : 'Read Article'}</span>
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </Link>
                                    </div>
                                </div>
                            </BrutalCard>
                        ))}
                    </div>
                )}

                <BrutalPagination paginated={posts} onPageChange={(page) => apply({ page })} />
            </div>
        </PublicLayout>
    );
}
