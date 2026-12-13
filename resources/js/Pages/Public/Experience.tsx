import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { Briefcase, Calendar, ExternalLink, MapPin } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, BrutalPagination, SectionHeader } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Experience, Paginated, SharedPageProps } from '@/types';

interface ExperienceProps {
    experiences: Paginated<Experience>;
    types: Record<string, number>;
    filters: {
        q: string;
        type: string;
        status: string;
        sort: string;
        view: 'timeline' | 'table';
        perPage: number;
    };
}

export default function ExperiencePage({ experiences, types, filters }: ExperienceProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const { isLoading, navigate, reset } = useRealtimeFilter('/experience', filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const apply = (patch: Record<string, string | number>) => {
        navigate(patch, true);
    };

    const dynamicTypes = site.taxonomies?.experience_type || [];
    const resolveTypeLabel = (slug: string) => {
        const found = dynamicTypes.find((t) => t.slug === slug);
        if (found) return isId ? found.label_id : found.label_en;
        return slug;
    };
    const typeLabels: Record<string, string> = Object.fromEntries(
        Object.keys(types).map((k) => [k, resolveTypeLabel(k)]),
    );

    const activeFilterCount = [filters.type, filters.status, filters.sort !== 'latest' ? filters.sort : ''].filter(Boolean).length;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={site.pageHeaders?.experience ? (isId ? site.pageHeaders.experience.eyebrow_id : site.pageHeaders.experience.eyebrow_en) : isId ? 'REKAM JEJAK' : 'CAREER & TRAINING'}
                    title={site.pageHeaders?.experience ? (isId ? site.pageHeaders.experience.title_id : site.pageHeaders.experience.title_en) : isId ? 'Pengalaman, Magang & Pelatihan' : 'Experience, Internships & Training'}
                    subtitle={
                        site.pageHeaders?.experience
                            ? isId
                                ? site.pageHeaders.experience.subtitle_id
                                : site.pageHeaders.experience.subtitle_en
                            : isId
                              ? 'Rangkuman perjalanan karier, magang industri, program akselerasi, dan kepemimpinan.'
                              : 'Complete record of industry internships, intensive programs, community leadership, and builds.'
                    }
                    actionHref="/resume"
                    actionLabel={isId ? 'Buka Versi Resume ATS' : 'Open ATS Resume'}
                />

                {/* Unified 1-Section Control Bar */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari posisi, instansi, atau deskripsi...' : 'Search role, organization, or summary...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => apply({ q })}
                    activeTab={filters.type}
                    onTabChange={(type) => apply({ type })}
                    tabs={[
                        { value: '', label: isId ? 'Semua Tipe' : 'All Types' },
                        ...Object.entries(types).map(([t, count]) => ({
                            value: t,
                            label: typeLabels[t] || t,
                            count,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'status',
                            value: filters.status,
                            label: isId ? 'Filter status' : 'Filter status',
                            onChange: (status) => apply({ status }),
                            options: [
                                { value: '', label: isId ? 'Semua Status' : 'All Status' },
                                { value: 'current', label: isId ? 'Sedang Berjalan' : 'Ongoing / Present' },
                                { value: 'completed', label: isId ? 'Selesai' : 'Completed' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: isId ? 'Urutkan pengalaman' : 'Sort experience',
                            onChange: (sort) => apply({ sort }),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest First' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest First' },
                                { value: 'order', label: isId ? 'Urut: Prioritas' : 'Sort: Priority Order' },
                            ],
                        },
                    ]}
                    viewMode={filters.view === 'table' ? 'table' : 'grid'}
                    onViewModeChange={(mode) => apply({ view: mode === 'table' ? 'table' : 'timeline' })}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    className="mb-8"
                />

                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={6} cols={5} /> : <GridCardsSkeleton count={4} cols={1} />
                ) : (
                <>

                {filters.view === 'table' ? (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[760px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white border-b-2 border-border-hard font-mono text-xs uppercase">
                                        <th className="px-4 py-3 w-14">No</th>
                                        <th className="px-4 py-3">{isId ? 'Peran & Instansi' : 'Role & Organization'}</th>
                                        <th className="px-4 py-3">{isId ? 'Tipe' : 'Type'}</th>
                                        <th className="px-4 py-3">{isId ? 'Periode' : 'Period'}</th>
                                        <th className="px-4 py-3">{isId ? 'Keahlian' : 'Skills'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {experiences.data.map((exp, idx) => {
                                        const no = (experiences.current_page - 1) * experiences.per_page + idx + 1;
                                        return (
                                            <tr key={exp.id} className="border-b-2 border-border-hard hover:bg-surface-alt/70">
                                                <td className="px-4 py-3 font-mono font-bold text-xs text-brand-blue">
                                                    {String(no).padStart(2, '0')}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <p className="font-display font-bold text-sm text-ink">
                                                        {isId ? exp.role_id : exp.role_en}
                                                    </p>
                                                    <p className="text-xs font-bold text-brand-blue">{exp.organization}</p>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <BrutalBadge variant={exp.is_current ? 'success' : 'sky'}>
                                                        {typeLabels[exp.type] || exp.type}
                                                    </BrutalBadge>
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs">
                                                    {exp.started_at?.slice(0, 7)} — {exp.is_current ? (isId ? 'Sekarang' : 'Present') : exp.ended_at?.slice(0, 7)}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(exp.skills || []).map((sk) => (
                                                            <Link
                                                                key={sk.id}
                                                                href={`/projects?tech=${sk.slug}`}
                                                                className="px-2 py-0.5 text-[10px] font-mono font-bold border border-border-hard bg-surface hover:bg-brand-tint"
                                                            >
                                                                {sk.name}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                ) : (
                    <div className="space-y-5 border-l-4 border-brand-blue pl-5 sm:pl-7">
                        {experiences.data.map((exp, idx) => (
                            <BrutalCard key={exp.id} hover className="p-6 relative">
                                <span className="absolute -left-[34px] sm:-left-[42px] top-6 w-6 h-6 bg-brand-blue text-white border-2 border-border-hard font-mono text-[10px] font-bold flex items-center justify-center">
                                    {(experiences.current_page - 1) * experiences.per_page + idx + 1}
                                </span>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <BrutalBadge variant={exp.is_current ? 'success' : 'blue'}>
                                            <Briefcase className="w-3 h-3" />
                                            {typeLabels[exp.type] || exp.type}
                                        </BrutalBadge>
                                        <BrutalBadge variant="neutral">{exp.employment_mode}</BrutalBadge>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-bold text-ink-muted">
                                        <span className="inline-flex items-center gap-1">
                                            <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                                            {exp.started_at?.slice(0, 7)} — {exp.is_current ? (isId ? 'Sekarang' : 'Present') : exp.ended_at?.slice(0, 7)}
                                        </span>
                                        {exp.location && (
                                            <span className="inline-flex items-center gap-1">
                                                <MapPin className="w-3.5 h-3.5 text-brand-blue" />
                                                {exp.location}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <h2 className="font-display font-bold text-xl text-ink">
                                    {isId ? exp.role_id : exp.role_en}
                                </h2>
                                <p className="text-sm font-bold text-brand-blue mt-0.5">{exp.organization}</p>
                                <p className="mt-2.5 text-sm text-ink-muted leading-relaxed">
                                    {isId ? exp.summary_id : exp.summary_en}
                                </p>

                                {(isId ? exp.achievements_id : exp.achievements_en)?.length ? (
                                    <div className="mt-4 pt-4 border-t-2 border-border-hard space-y-2">
                                        <p className="font-mono text-[11px] font-bold uppercase text-ink-muted">
                                            {isId ? 'Pencapaian & Kontribusi Utama' : 'Key Achievements & Impact'}
                                        </p>
                                        {(isId ? exp.achievements_id : exp.achievements_en)!.map((a, i) => (
                                            <div key={i} className="flex items-start gap-2.5 text-sm text-ink">
                                                <span className="w-2 h-2 bg-brand-blue border border-border-hard mt-1.5 shrink-0" />
                                                <span>{a}</span>
                                            </div>
                                        ))}
                                    </div>
                                ) : null}

                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {(exp.skills || []).map((sk) => (
                                            <Link
                                                key={sk.id}
                                                href={`/projects?tech=${sk.slug}`}
                                                className="px-2.5 py-1 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint"
                                            >
                                                {sk.name}
                                            </Link>
                                        ))}
                                    </div>
                                    {exp.proof_url && (
                                        <a
                                            href={exp.proof_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                                        >
                                            <span>{isId ? 'Lihat Bukti' : 'View Proof'}</span>
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                    )}
                                </div>
                            </BrutalCard>
                        ))}
                    </div>
                )}

                <BrutalPagination
                    paginated={experiences}
                    locale={locale}
                    onPageChange={(page) => apply({ page })}
                />
                </>
                )}
            </div>
        </PublicLayout>
    );
}
