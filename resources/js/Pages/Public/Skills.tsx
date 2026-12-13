import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, Award, Briefcase, FolderKanban } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, BrutalPagination, SectionHeader } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { BRUTAL_TOOLTIP_LABEL_STYLE, BRUTAL_TOOLTIP_STYLE, WrappedRadarTick } from '@/components/ChartHelpers';
import { BrandIcon } from '@/lib/icons';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps, Skill, TaxonomyOption } from '@/types';

interface SkillsProps {
    skills: Paginated<Skill>;
    categories: { id: number; name_en: string; name_id: string; slug: string }[];
    radarData: { domain: string; slug: string; evidence: number; projects: number; certifications: number; count: number }[];
    skillTiers?: TaxonomyOption[];
    filters: { q: string; category: string; tier: string; sort: string; view: 'grid' | 'table'; per_page: number };
}

export default function SkillsPage({ skills, categories, radarData, skillTiers, filters }: SkillsProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const { isLoading, navigate, reset } = useRealtimeFilter('/skills', filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const tiersList: TaxonomyOption[] =
        (skillTiers && skillTiers.length > 0 ? skillTiers : site.taxonomies?.skill_tier) || [];

    const resolveTier = (slug: string) => {
        const found = tiersList.find((t) => t.slug === slug);
        if (found) {
            return {
                label: isId ? found.label_id : found.label_en,
                variant: found.badge_variant || 'sky',
            };
        }
        return { label: slug.toUpperCase(), variant: 'sky' as const };
    };

    const showYears = Boolean(site.show_skill_years);
    const activeFilterCount = [filters.category, filters.tier, filters.sort !== 'evidence' ? filters.sort : ''].filter(Boolean).length;
    const hdr = site.pageHeaders?.skills;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-6">
                <SectionHeader
                    as="h1"
                    eyebrow={
                        hdr
                            ? isId
                                ? hdr.eyebrow_id
                                : hdr.eyebrow_en
                            : isId
                              ? 'MATRIKS KEAHLIAN BERBASIS BUKTI'
                              : 'EVIDENCE-BACKED TECHNICAL MATRIX'
                    }
                    title={
                        hdr
                            ? isId
                                ? hdr.title_id
                                : hdr.title_en
                            : isId
                              ? 'Keahlian & Tech Stack Rekayasa'
                              : 'Technical Skills & Engineering Stack'
                    }
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Tanpa persentase subjektif — setiap teknologi ditautkan langsung ke jumlah proyek, sertifikasi, dan pengalaman nyata.'
                              : 'Zero subjective percentages — every technology is backed by real project, certification, and role counts.'
                    }
                />

                {/* Objective Domain Evidence Radar */}
                <BrutalCard className="p-5">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                        <div className="lg:col-span-5 space-y-2">
                            <BrutalBadge variant="blue">
                                {isId ? 'BUKTI NYATA PER DOMAIN' : 'VERIFIED DOMAIN EVIDENCE'}
                            </BrutalBadge>
                            <h2 className="font-display font-bold text-xl text-ink">
                                {isId ? 'Distribusi Pengalaman Nyata per Domain' : 'Real-World Evidence Across Domains'}
                            </h2>
                            <p className="text-sm text-ink-muted leading-relaxed">
                                {isId
                                    ? 'Grafik menghitung total keterlibatan nyata (Proyek + Sertifikasi + Pengalaman) pada tiap domain teknologi. Klik kategori di bawah untuk menelusuri detailnya.'
                                    : 'Chart aggregates real production evidence (Projects + Certifications + Experiences) across each technical domain. Filter below to inspect matching tools.'}
                            </p>
                            <p className="font-mono text-xs font-bold text-brand-blue pt-1">
                                {skills.total} {isId ? 'teknologi tercatat' : 'technologies indexed'}
                            </p>
                        </div>
                        <div className="lg:col-span-7 h-72 w-full min-w-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <RadarChart
                                    data={radarData}
                                    outerRadius="64%"
                                    margin={{ top: 18, right: 48, bottom: 18, left: 48 }}
                                >
                                    <PolarGrid stroke="rgba(148,163,184,0.45)" />
                                    <PolarAngleAxis dataKey="domain" tick={<WrappedRadarTick />} />
                                    <Tooltip
                                        formatter={(val: unknown) => [
                                            `${val} ${isId ? 'Bukti Nyata' : 'Verified Proofs'}`,
                                            isId ? 'Total Bukti' : 'Total Evidence',
                                        ]}
                                        contentStyle={BRUTAL_TOOLTIP_STYLE}
                                        labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE}
                                    />
                                    <Radar dataKey="evidence" stroke="#1D4ED8" strokeWidth={2.5} fill="#2563EB" fillOpacity={0.35} />
                                </RadarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </BrutalCard>

                {/* Unified 1-Section Control Bar (Search + Filters + Sort + Category Tabs + Per-Page + View Mode) */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari Python, Flutter, Laravel, Docker...' : 'Search Python, Flutter, Laravel, Docker...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val, page: 1 }, false);
                    }}
                    onSearchSubmit={() => navigate({ q, page: 1 }, true)}
                    activeTab={filters.category}
                    onTabChange={(category) => navigate({ category, page: 1 }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua Domain' : 'All Domains' },
                        ...categories.map((c) => ({
                            value: c.slug,
                            label: isId ? c.name_id : c.name_en,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'tier',
                            value: filters.tier,
                            label: isId ? 'Filter tingkat keahlian' : 'Filter by skill tier',
                            onChange: (tier) => navigate({ tier, page: 1 }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Tier Dinamis' : 'All Dynamic Tiers' },
                                ...tiersList.map((t) => ({
                                    value: t.slug,
                                    label: isId ? t.label_id : t.label_en,
                                })),
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: isId ? 'Urutkan keahlian' : 'Sort skills',
                            onChange: (sort) => navigate({ sort, page: 1 }, true),
                            options: [
                                { value: 'evidence', label: isId ? 'Urut: Bukti Terbanyak' : 'Sort: Most Evidence' },
                                { value: 'projects', label: isId ? 'Urut: Proyek Terbanyak' : 'Sort: Most Projects' },
                                ...(showYears ? [{ value: 'years', label: isId ? 'Urut: Lama Pengalaman' : 'Sort: Years Used' }] : []),
                                { value: 'az', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    viewMode={filters.view}
                    onViewModeChange={(view) => navigate({ view, page: 1 }, true)}
                    perPage={filters.per_page}
                    perPageOptions={[12, 18, 24, 48]}
                    onPerPageChange={(per_page) => navigate({ per_page, page: 1 }, true)}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                />

                {/* Results with Context-Aware Neobrutalism Loading Skeletons */}
                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={8} cols={5} /> : <GridCardsSkeleton count={6} cols={3} />
                ) : skills.data.length === 0 ? (
                    <BrutalCard className="p-10 text-center space-y-3">
                        <p className="font-display font-bold text-lg text-ink">
                            {isId ? 'Tidak ada keahlian yang sesuai filter.' : 'No skills matched your current filters.'}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setQ('');
                                reset();
                            }}
                            className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                        >
                            {isId ? 'Reset Filter' : 'Reset Filters'}
                        </button>
                    </BrutalCard>
                ) : filters.view === 'table' ? (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[700px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white border-b-2 border-border-hard font-mono text-xs uppercase">
                                        <th className="px-4 py-3 w-14">No</th>
                                        <th className="px-4 py-3">{isId ? 'Teknologi' : 'Technology'}</th>
                                        <th className="px-4 py-3">{isId ? 'Domain' : 'Domain'}</th>
                                        <th className="px-4 py-3">{isId ? 'Tingkat' : 'Tier'}</th>
                                        <th className="px-4 py-3">{isId ? 'Bukti Nyata' : 'Verified Proof'}</th>
                                        {showYears && <th className="px-4 py-3">{isId ? 'Durasi' : 'Experience'}</th>}
                                        <th className="px-4 py-3 text-right">{isId ? 'Eksplorasi' : 'Explore'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {skills.data.map((sk, idx) => {
                                        const tierMeta = resolveTier(sk.proficiency_tier);
                                        const no = (skills.current_page - 1) * skills.per_page + idx + 1;
                                        return (
                                            <tr key={sk.id} className="border-b-2 border-border-hard hover:bg-surface-alt/70">
                                                <td className="px-4 py-3 font-mono font-bold text-xs text-brand-blue">
                                                    {String(no).padStart(2, '0')}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-2.5">
                                                        <BrandIcon slug={sk.icon_slug} className="w-4 h-4 text-brand-blue shrink-0" />
                                                        <span className="font-display font-bold text-sm" title={sk.name}>
                                                            {sk.name}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs">
                                                    {isId ? sk.category?.name_id : sk.category?.name_en}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <BrutalBadge variant={tierMeta.variant}>{tierMeta.label}</BrutalBadge>
                                                </td>
                                                <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                                                    {sk.projects_count ?? 0} {isId ? 'Proyek' : 'Proj'} | {sk.certifications_count ?? 0}{' '}
                                                    {isId ? 'Sertif' : 'Cert'} | {sk.experiences_count ?? 0} {isId ? 'Peran' : 'Role'}
                                                </td>
                                                {showYears && (
                                                    <td className="px-4 py-3 font-mono text-xs">{sk.years_experience} yr</td>
                                                )}
                                                <td className="px-4 py-3 text-right">
                                                    <Link
                                                        href={`/projects?tech=${sk.slug}`}
                                                        className="font-mono text-xs font-bold text-brand-blue hover:underline inline-flex items-center gap-1"
                                                    >
                                                        <span>{isId ? 'Lihat Proyek' : 'View Projects'}</span>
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
                    <div className="centered-grid-3-sm cg-gap-4">
                        {skills.data.map((sk) => {
                            const tierMeta = resolveTier(sk.proficiency_tier);
                            return (
                                <BrutalCard key={sk.id} hover className="p-5 flex flex-col justify-between gap-4">
                                    {/* Stacked Mobile-Friendly Header: Icon + Full Title on Top, Tier Badge Below so Title NEVER truncates */}
                                    <div className="space-y-2.5">
                                        <div className="flex items-start gap-3">
                                            <div className="w-10 h-10 bg-brand-tint text-brand-blue border-2 border-border-hard flex items-center justify-center shrink-0">
                                                <BrandIcon slug={sk.icon_slug} className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <h3 className="font-display font-bold text-base text-ink leading-snug break-words">
                                                    {sk.name}
                                                </h3>
                                                <p className="text-xs font-mono text-ink-muted leading-snug mt-0.5 break-words">
                                                    {isId ? sk.category?.name_id : sk.category?.name_en}
                                                </p>
                                            </div>
                                        </div>
                                        <div>
                                            <BrutalBadge variant={tierMeta.variant} className="text-[10px]">
                                                {tierMeta.label}
                                            </BrutalBadge>
                                        </div>
                                    </div>

                                    {/* Real Evidence Counters (ZERO subjective %) */}
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        <div className="p-2 border-2 border-border-hard bg-surface-alt">
                                            <p className="font-display font-bold text-base text-ink leading-none">
                                                {sk.projects_count ?? 0}
                                            </p>
                                            <p className="font-mono text-[10px] text-ink-muted uppercase mt-1 inline-flex items-center gap-1">
                                                <FolderKanban className="w-3 h-3 text-brand-blue" />
                                                {isId ? 'Proyek' : 'Proj'}
                                            </p>
                                        </div>
                                        <div className="p-2 border-2 border-border-hard bg-surface-alt">
                                            <p className="font-display font-bold text-base text-ink leading-none">
                                                {sk.certifications_count ?? 0}
                                            </p>
                                            <p className="font-mono text-[10px] text-ink-muted uppercase mt-1 inline-flex items-center gap-1">
                                                <Award className="w-3 h-3 text-brand-blue" />
                                                {isId ? 'Sertif' : 'Cert'}
                                            </p>
                                        </div>
                                        <div className="p-2 border-2 border-border-hard bg-surface-alt">
                                            <p className="font-display font-bold text-base text-ink leading-none">
                                                {sk.experiences_count ?? 0}
                                            </p>
                                            <p className="font-mono text-[10px] text-ink-muted uppercase mt-1 inline-flex items-center gap-1">
                                                <Briefcase className="w-3 h-3 text-brand-blue" />
                                                {isId ? 'Peran' : 'Role'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-2 border-t-2 border-border-hard text-xs font-mono">
                                        {showYears ? (
                                            <span className="text-ink-muted">
                                                {sk.years_experience} {isId ? 'thn pengalaman' : 'yrs hands-on'}
                                            </span>
                                        ) : (
                                            <span />
                                        )}
                                        <Link
                                            href={`/projects?tech=${sk.slug}`}
                                            className="font-bold text-brand-blue hover:underline inline-flex items-center gap-1 ml-auto"
                                        >
                                            <span>{isId ? 'Lihat Proyek' : 'Inspect Projects'}</span>
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </Link>
                                    </div>
                                </BrutalCard>
                            );
                        })}
                    </div>
                )}

                <BrutalPagination paginated={skills} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>
        </PublicLayout>
    );
}
