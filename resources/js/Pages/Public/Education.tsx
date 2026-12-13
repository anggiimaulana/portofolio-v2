import React, { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { Award, BookOpen, Calendar, ExternalLink, GraduationCap, MapPin, Search } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, SectionHeader } from '@/components/BrutalUi';
import type { Education, SharedPageProps } from '@/types';

export default function EducationPage({
    educations,
    filters,
}: {
    educations: Education[];
    filters: { q: string; sort: string };
}) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const [expandedDesc, setExpandedDesc] = useState<Record<number, boolean>>({});
    const hdr = site.pageHeaders?.education;

    const formatGpa = (edu: Education) => {
        if (!edu.show_gpa || !edu.gpa) return null;
        return edu.gpa.includes('/') || !edu.gpa_max ? edu.gpa : `${edu.gpa}/${edu.gpa_max}`;
    };

    const apply = (patch: Record<string, string>) => {
        router.get('/education', { ...filters, ...patch }, { preserveState: true });
    };

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={hdr ? (isId ? hdr.eyebrow_id : hdr.eyebrow_en) : isId ? 'LATAR BELAKANG AKADEMIK' : 'ACADEMIC BACKGROUND'}
                    title={hdr ? (isId ? hdr.title_id : hdr.title_en) : isId ? 'Pendidikan Formal & Mata Kuliah Inti' : 'Formal Education & Core Coursework'}
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Fondasi akademik di bidang Sistem Informasi Kota Cerdas, rekayasa sistem, dan pemecahan masalah teknis.'
                              : 'Academic foundation in Smart City Information Systems, software engineering, and applied machine learning.'
                    }
                    actionHref="/certifications"
                    actionLabel={isId ? 'Lihat Sertifikasi' : 'View Certifications'}
                />

                <BrutalCard className="p-4 mb-8 flex flex-col sm:flex-row gap-3">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            apply({ q });
                        }}
                        className="flex-1 flex gap-2"
                    >
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-brand-blue absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={isId ? 'Cari institusi atau jurusan...' : 'Search institution or major...'}
                                className="brutal-input pl-9 py-2 text-sm"
                            />
                        </div>
                        <button type="submit" className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                            {isId ? 'Cari' : 'Go'}
                        </button>
                    </form>
                    <select
                        value={filters.sort}
                        onChange={(e) => apply({ sort: e.target.value })}
                        className="brutal-input sm:w-48 py-2 text-xs font-bold"
                    >
                        <option value="latest">{isId ? 'Urut: Terbaru' : 'Sort: Latest First'}</option>
                        <option value="oldest">{isId ? 'Urut: Terlama' : 'Sort: Oldest First'}</option>
                    </select>
                </BrutalCard>

                <div className="space-y-5 border-l-4 border-brand-blue pl-5 sm:pl-7">
                    {educations.map((edu, idx) => {
                        const gpaLabel = formatGpa(edu);
                        const desc = (isId ? edu.description_id : edu.description_en) || edu.description_en || edu.description_id || '';
                        const isExpanded = Boolean(expandedDesc[edu.id]);
                        return (
                        <BrutalCard key={edu.id} hover className="p-6 sm:p-7 relative space-y-4">
                            <span className="absolute -left-[34px] sm:-left-[42px] top-6 w-6 h-6 bg-brand-blue text-white border-2 border-border-hard font-mono text-[10px] font-bold flex items-center justify-center">
                                {idx + 1}
                            </span>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <BrutalBadge variant={edu.is_current ? 'success' : 'blue'}>
                                        <GraduationCap className="w-3.5 h-3.5" />
                                        {edu.is_current ? (isId ? 'Aktif' : 'Current') : (isId ? 'Lulus' : 'Graduated')}
                                    </BrutalBadge>
                                    {gpaLabel && (
                                        <BrutalBadge variant="sky">
                                            {isId ? `IPK ${gpaLabel}` : `GPA ${gpaLabel}`}
                                        </BrutalBadge>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center gap-3 font-mono text-xs font-bold text-ink-muted">
                                    <span className="inline-flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                                        {edu.started_at?.slice(0, 4)} — {edu.is_current ? (isId ? 'Sekarang' : 'Present') : edu.ended_at?.slice(0, 4)}
                                    </span>
                                    {edu.location && (
                                        <span className="inline-flex items-center gap-1">
                                            <MapPin className="w-3.5 h-3.5 text-brand-blue" />
                                            {edu.location}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                    <h2 className="font-display font-bold text-xl sm:text-2xl text-ink">{edu.institution}</h2>
                                    <p className="text-base font-bold text-brand-blue mt-1">
                                        {isId ? `${edu.degree_id} — ${edu.field_id}` : `${edu.degree_en} — ${edu.field_en}`}
                                    </p>
                                </div>
                                {edu.project_url && (
                                    <a
                                        href={edu.project_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs shrink-0"
                                    >
                                        <span>{isId ? 'Proyek Akhir' : 'Capstone / Thesis'}</span>
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                )}
                            </div>

                            {desc && (
                                <div>
                                    <p className={`text-sm text-ink-muted leading-relaxed ${isExpanded ? '' : 'line-clamp-4'}`}>
                                        {desc}
                                    </p>
                                    {desc.length > 240 && (
                                        <button
                                            type="button"
                                            onClick={() => setExpandedDesc((prev) => ({ ...prev, [edu.id]: !isExpanded }))}
                                            className="mt-1 font-mono text-xs font-bold text-brand-blue hover:underline cursor-pointer"
                                        >
                                            {isExpanded
                                                ? isId ? 'Tampilkan lebih ringkas' : 'Show less'
                                                : isId ? 'Baca selengkapnya' : 'Read more'}
                                        </button>
                                    )}
                                </div>
                            )}

                            {(isId ? edu.coursework_id : edu.coursework_en)?.length ? (
                                <div className="pt-4 border-t-2 border-border-hard">
                                    <p className="font-mono text-xs font-bold uppercase text-ink-muted mb-2.5 inline-flex items-center gap-1.5">
                                        <BookOpen className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>{isId ? 'Mata Kuliah & Fokus Relevan' : 'Relevant Coursework'}</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {(isId ? edu.coursework_id : edu.coursework_en)!.map((c, i) => (
                                            <span key={i} className="px-3 py-1 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt">
                                                {c}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : null}

                            {(isId ? edu.achievements_id : edu.achievements_en)?.length ? (
                                <div className="pt-4 border-t-2 border-border-hard space-y-2">
                                    <p className="font-mono text-xs font-bold uppercase text-ink-muted inline-flex items-center gap-1.5">
                                        <Award className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>{isId ? 'Aktivitas & Prestasi Akademik' : 'Academic Highlights'}</span>
                                    </p>
                                    {(isId ? edu.achievements_id : edu.achievements_en)!.map((a, i) => (
                                        <div key={i} className="flex items-start gap-2.5 text-sm text-ink">
                                            <span className="w-2 h-2 bg-brand-blue border border-border-hard mt-1.5 shrink-0" />
                                            <span>{a}</span>
                                        </div>
                                    ))}
                                </div>
                            ) : null}
                        </BrutalCard>
                        );
                    })}
                </div>
            </div>
        </PublicLayout>
    );
}
