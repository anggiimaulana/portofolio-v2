import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, ExternalLink, Eye, ThumbsUp } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, BrutalPagination, SectionHeader } from '@/components/BrutalUi';
import { InlineRichText } from '@/components/ChatRichText';
import { FilterToolbar } from '@/components/FilterToolbar';
import { BrutalImage, DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, Project, SharedPageProps } from '@/types';

interface ProjectsIndexProps {
    projects: Paginated<Project>;
    categories: { id: number; name_en: string; name_id: string; slug: string; projects_count: number }[];
    skills: { id: number; name: string; slug: string }[];
    years: number[];
    filters: {
        q: string;
        category: string;
        tech: string;
        year: string;
        status: string;
        sort: string;
        view: 'grid' | 'table';
        per_page: number;
    };
}

export default function ProjectsIndex({
    projects,
    categories,
    skills,
    years,
    filters,
}: ProjectsIndexProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [searchText, setSearchText] = useState(filters.q || '');
    const { isLoading, navigate, reset } = useRealtimeFilter('/projects', filters);
    const hdr = site.pageHeaders?.projects;

    useEffect(() => {
        setSearchText(filters.q || '');
    }, [filters.q]);

    const applyFilters = (patch: Partial<ProjectsIndexProps['filters']> & { page?: number }) => {
        navigate(patch, true);
    };

    const resetAll = () => {
        setSearchText('');
        reset();
    };

    const activeFilterCount = [
        filters.category,
        filters.tech,
        filters.year,
        filters.status,
        filters.sort !== 'featured' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={hdr ? (isId ? hdr.eyebrow_id : hdr.eyebrow_en) : isId ? 'KATALOG PROYEK' : 'PROJECT ARCHIVE'}
                    title={hdr ? (isId ? hdr.title_id : hdr.title_en) : isId ? 'Proyek & Studi Kasus Rekayasa' : 'Projects & Engineering Case Studies'}
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Filter berdasarkan kategori, teknologi, tahun, atau status untuk menelusuri studi kasus dan sistem yang telah dibangun.'
                              : 'Filter by category, tech stack, year, or status to explore shipped systems and engineering case studies.'
                    }
                />

                {/* Unified 1-Section Control Bar (Tabs + Search + Filters + Sort + View Mode + Reset) */}
                <FilterToolbar
                    locale={locale}
                    searchValue={searchText}
                    searchPlaceholder={isId ? 'Cari judul atau deskripsi proyek...' : 'Search project title or summary...'}
                    onSearchChange={(val) => {
                        setSearchText(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => applyFilters({ q: searchText })}
                    activeTab={filters.category}
                    onTabChange={(category) => applyFilters({ category })}
                    tabs={[
                        { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                        ...categories.map((c) => ({
                            value: c.slug,
                            label: isId ? c.name_id : c.name_en,
                            count: c.projects_count,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'tech',
                            value: filters.tech,
                            label: 'Filter by technology',
                            onChange: (tech) => applyFilters({ tech }),
                            options: [
                                { value: '', label: isId ? 'Semua Tech Stack' : 'All Tech Stack' },
                                ...skills.map((s) => ({ value: s.slug, label: s.name })),
                            ],
                        },
                        {
                            key: 'year',
                            value: filters.year,
                            label: 'Filter by year',
                            onChange: (year) => applyFilters({ year }),
                            options: [
                                { value: '', label: isId ? 'Semua Tahun' : 'All Years' },
                                ...years.map((y) => ({ value: String(y), label: String(y) })),
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort projects',
                            onChange: (sort) => applyFilters({ sort }),
                            options: [
                                { value: 'featured', label: isId ? 'Urut: Unggulan' : 'Sort: Featured' },
                                { value: 'newest', label: isId ? 'Urut: Terbaru' : 'Sort: Newest' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                                { value: 'popular', label: isId ? 'Urut: Terpopuler' : 'Sort: Popular' },
                                { value: 'az', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    viewMode={filters.view}
                    onViewModeChange={(view) => applyFilters({ view, per_page: view === 'table' ? 20 : 12 })}
                    perPage={filters.per_page}
                    perPageOptions={[12, 20, 30]}
                    onPerPageChange={(per_page) => applyFilters({ per_page })}
                    activeFilterCount={activeFilterCount}
                    onReset={resetAll}
                    className="mb-8"
                />

                {/* Results with Loading Skeletons */}
                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={6} cols={6} /> : <GridCardsSkeleton count={6} cols={3} />
                ) : projects.data.length === 0 ? (
                    <BrutalCard className="p-10 text-center space-y-3">
                        <p className="font-display font-bold text-lg text-ink">
                            {isId ? 'Tidak ada proyek yang sesuai filter saat ini.' : 'No projects matched the current filter criteria.'}
                        </p>
                        <button type="button" onClick={resetAll} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                            {isId ? 'Reset Semua Filter' : 'Reset All Filters'}
                        </button>
                    </BrutalCard>
                ) : filters.view === 'table' ? (
                    /* Numbered Data Table View */
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[760px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white border-b-2 border-border-hard font-mono text-xs uppercase">
                                        <th className="px-4 py-3 w-14">No</th>
                                        <th className="px-4 py-3">{isId ? 'Proyek' : 'Project'}</th>
                                        <th className="px-4 py-3">{isId ? 'Kategori' : 'Category'}</th>
                                        <th className="px-4 py-3">Tech Stack</th>
                                        <th className="px-4 py-3">{isId ? 'Tahun' : 'Year'}</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3 text-right">{isId ? 'Aksi' : 'Action'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {projects.data.map((project, idx) => {
                                        const rowNo = (projects.current_page - 1) * projects.per_page + idx + 1;
                                        return (
                                            <tr key={project.id} className="border-b-2 border-border-hard hover:bg-surface-alt/70">
                                                <td className="px-4 py-3.5 font-mono font-bold text-xs text-brand-blue">
                                                    {String(rowNo).padStart(2, '0')}
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <Link href={`/projects/${project.slug}`} className="font-display font-bold text-sm text-ink hover:text-brand-blue">
                                                        {isId ? project.title_id : project.title_en}
                                                    </Link>
                                                    <p className="text-xs text-ink-muted line-clamp-1 mt-0.5">
                                                        <InlineRichText text={isId ? project.summary_id : project.summary_en} />
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(project.categories && project.categories.length > 0
                                                            ? project.categories
                                                            : project.category
                                                              ? [project.category]
                                                              : []
                                                        ).map((cat, cIdx) => (
                                                            <button
                                                                key={cat.id}
                                                                type="button"
                                                                onClick={() => applyFilters({ category: cat.slug })}
                                                                className="cursor-pointer"
                                                            >
                                                                <BrutalBadge variant={cIdx === 0 ? 'sky' : 'neutral'}>
                                                                    {isId ? cat.name_id : cat.name_en}
                                                                </BrutalBadge>
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(project.skills || []).slice(0, 3).map((sk) => (
                                                            <button
                                                                key={sk.id}
                                                                type="button"
                                                                onClick={() => applyFilters({ tech: sk.slug })}
                                                                className="px-1.5 py-0.5 text-[10px] font-mono font-bold border border-border-hard bg-surface hover:bg-brand-tint cursor-pointer"
                                                            >
                                                                {sk.name}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3.5 font-mono text-xs font-bold">{project.year}</td>
                                                <td className="px-4 py-3.5">
                                                    <BrutalBadge variant={project.status === 'production' ? 'success' : 'neutral'}>
                                                        {project.status}
                                                    </BrutalBadge>
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <Link
                                                        href={`/projects/${project.slug}`}
                                                        className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                                                    >
                                                        <span>{isId ? 'Detail' : 'Inspect'}</span>
                                                        <ArrowRight className="w-3.5 h-3.5" />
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
                    /* Grid Cards View */
                    <div className="centered-grid-3">
                        {projects.data.map((project) => (
                            <BrutalCard key={project.id} hover className="flex flex-col overflow-hidden">
                                <Link href={`/projects/${project.slug}`} className="block border-b-2 border-border-hard aspect-[16/10] bg-surface-alt overflow-hidden">
                                    <img
                                        src={project.cover?.url || '/storage/legacy/portfolios/jokiinit.png'}
                                        alt={isId ? project.title_id : project.title_en}
                                        loading="lazy"
                                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                    />
                                </Link>
                                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-2.5">
                                            <div className="flex flex-wrap gap-1">
                                                {(project.categories && project.categories.length > 0
                                                    ? project.categories
                                                    : project.category
                                                      ? [project.category]
                                                      : []
                                                ).map((cat, cIdx) => (
                                                    <button
                                                        key={cat.id}
                                                        type="button"
                                                        onClick={() => applyFilters({ category: cat.slug })}
                                                        className="cursor-pointer"
                                                    >
                                                        <BrutalBadge variant={cIdx === 0 ? 'sky' : 'neutral'}>
                                                            {isId ? cat.name_id : cat.name_en}
                                                        </BrutalBadge>
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="flex items-center gap-2 font-mono text-xs text-ink-muted shrink-0">
                                                <span>{project.year}</span>
                                                <BrutalBadge variant={project.status === 'production' ? 'success' : 'neutral'}>
                                                    {project.status}
                                                </BrutalBadge>
                                            </div>
                                        </div>
                                        <Link href={`/projects/${project.slug}`}>
                                            <h2 className="font-display font-bold text-lg text-ink hover:text-brand-blue leading-snug">
                                                {isId ? project.title_id : project.title_en}
                                            </h2>
                                        </Link>
                                        <p className="mt-2 text-sm text-ink-muted line-clamp-3">
                                            <InlineRichText text={isId ? project.summary_id : project.summary_en} />
                                        </p>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap gap-1.5">
                                            {(project.skills || []).slice(0, 4).map((sk) => (
                                                <button
                                                    key={sk.id}
                                                    type="button"
                                                    onClick={() => applyFilters({ tech: sk.slug })}
                                                    className="px-2 py-0.5 text-[11px] font-mono font-bold border border-border-hard bg-surface-alt hover:bg-brand-tint cursor-pointer"
                                                >
                                                    {sk.name}
                                                </button>
                                            ))}
                                        </div>
                                        <div className="flex items-center justify-between pt-2 border-t-2 border-border-hard">
                                            <div className="flex items-center gap-3 text-xs font-mono text-ink-muted">
                                                <span className="inline-flex items-center gap-1">
                                                    <Eye className="w-3.5 h-3.5 text-brand-blue" />
                                                    {project.views_count}
                                                </span>
                                                <span className="inline-flex items-center gap-1">
                                                    <ThumbsUp className="w-3.5 h-3.5 text-brand-blue" />
                                                    {project.claps_count}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                {(project.links || []).slice(0, 2).map((lnk) => (
                                                    <a
                                                        key={lnk.id}
                                                        href={lnk.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="p-1.5 border-2 border-border-hard bg-surface-alt hover:bg-brand-tint"
                                                        title={lnk.label}
                                                    >
                                                        <ExternalLink className="w-3.5 h-3.5 text-brand-blue" />
                                                    </a>
                                                ))}
                                                <Link
                                                    href={`/projects/${project.slug}`}
                                                    className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                                                >
                                                    <span>{isId ? 'Detail' : 'Case Study'}</span>
                                                    <ArrowRight className="w-3.5 h-3.5" />
                                                </Link>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </BrutalCard>
                        ))}
                    </div>
                )}

                <BrutalPagination
                    paginated={projects}
                    onPageChange={(page) => applyFilters({ page })}
                />
            </div>
        </PublicLayout>
    );
}
