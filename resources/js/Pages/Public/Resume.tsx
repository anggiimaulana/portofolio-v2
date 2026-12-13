import React, { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Archive, ChevronDown, ChevronUp, Download, Eye, FileText, Globe, Printer, SlidersHorizontal } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, SectionHeader } from '@/components/BrutalUi';
import { InlineRichText } from '@/components/ChatRichText';
import { ShareAction } from '@/components/ShareAction';
import type {
    Certification,
    Education,
    Experience,
    Project,
    ResumeItem,
    SharedPageProps,
    SiteProfile,
    Skill,
} from '@/types';

interface ResumeConfig {
    max_active_docs: number;
    default_mode: 'ats' | 'pdf';
    show_education: boolean;
    show_skills: boolean;
    show_certifications: boolean;
    ats_headline_en: string;
    ats_headline_id: string;
    ats_summary_en: string;
    ats_summary_id: string;
}

interface ResumeProps {
    resumes: ResumeItem[];
    activeResume: ResumeItem | null;
    resumeConfig: ResumeConfig;
    liveAts: {
        profile: SiteProfile | null;
        experiences: Experience[];
        educations: Education[];
        projects: Project[];
        certifications: Certification[];
        skillCategories: { id: number; name_en: string; name_id: string; skills: Skill[] }[];
    };
}

const ROLE_FOCUS_LABELS: Record<string, { en: string; id: string }> = {
    ai_ml: { en: 'AI / Machine Learning', id: 'AI / Machine Learning' },
    fullstack: { en: 'Fullstack Web', id: 'Fullstack Web' },
    mobile: { en: 'Mobile Flutter', id: 'Mobile Flutter' },
    general: { en: 'General SWE', id: 'Software Engineer Umum' },
};

export default function ResumePage({ resumes, activeResume, resumeConfig, liveAts }: ResumeProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';

    const hasVersionParam =
        typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('version');
    const initialMode: 'ats' | 'pdf' =
        hasVersionParam && activeResume?.media
            ? 'pdf'
            : resumeConfig?.default_mode === 'pdf' && activeResume?.media
              ? 'pdf'
              : 'ats';

    const [mode, setMode] = useState<'ats' | 'pdf'>(initialMode);
    const [selectedResume, setSelectedResume] = useState<ResumeItem | null>(activeResume ?? resumes[0] ?? null);
    const [atsLang, setAtsLang] = useState<'en' | 'id'>(isId ? 'id' : 'en');
    const [showArchived, setShowArchived] = useState(false);
    const [controlsOpen, setControlsOpen] = useState(false);
    const hdr = site.pageHeaders?.resume;

    useEffect(() => {
        setAtsLang(locale === 'id' ? 'id' : 'en');
    }, [locale]);

    useEffect(() => {
        setSelectedResume(activeResume ?? resumes[0] ?? null);
    }, [activeResume, resumes]);

    const maxActiveDocs = Math.max(1, Math.min(10, resumeConfig?.max_active_docs || 2));
    const activeDocs = resumes.slice(0, maxActiveDocs);
    const archivedDocs = resumes.slice(maxActiveDocs);

    const atsIsId = atsLang === 'id';
    const atsHeadline = atsIsId
        ? resumeConfig?.ats_headline_id || liveAts.profile?.headline_id || liveAts.profile?.headline_en || ''
        : resumeConfig?.ats_headline_en || liveAts.profile?.headline_en || liveAts.profile?.headline_id || '';
    const atsSummary = atsIsId
        ? resumeConfig?.ats_summary_id || liveAts.profile?.bio_id || liveAts.profile?.bio_en || ''
        : resumeConfig?.ats_summary_en || liveAts.profile?.bio_en || liveAts.profile?.bio_id || '';

    const showEducation = resumeConfig?.show_education !== false;
    const showSkills = resumeConfig?.show_skills !== false;
    const showCertifications = Boolean(resumeConfig?.show_certifications) && liveAts.certifications.length > 0;

    const previewDocument = (doc: ResumeItem) => {
        setSelectedResume(doc);
        setMode('pdf');
    };

    const roleLabel = (focus: string) => {
        const entry = ROLE_FOCUS_LABELS[focus];
        if (!entry) return focus.toUpperCase();
        return isId ? entry.id : entry.en;
    };

    const renderDocCard = (doc: ResumeItem, archived: boolean) => {
        const isSelected = selectedResume?.id === doc.id && mode === 'pdf';
        const title = isId ? doc.title_id || doc.title_en : doc.title_en || doc.title_id;
        return (
            <BrutalCard
                key={doc.id}
                className={`p-4 flex flex-col justify-between gap-3 ${
                    archived ? 'bg-surface-alt/70 opacity-95' : 'bg-surface'
                } ${isSelected ? 'ring-2 ring-brand-blue' : ''}`}
            >
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {doc.is_primary ? (
                                <BrutalBadge variant="success">{isId ? 'CV UTAMA' : 'PRIMARY CV'}</BrutalBadge>
                            ) : archived ? (
                                <BrutalBadge variant="neutral">{isId ? 'ARSIP' : 'ARCHIVED'}</BrutalBadge>
                            ) : (
                                <BrutalBadge variant="sky">{isId ? 'AKTIF' : 'ACTIVE'}</BrutalBadge>
                            )}
                            <BrutalBadge variant="blue">{doc.version_label}</BrutalBadge>
                            <BrutalBadge variant="neutral">{doc.language.toUpperCase()}</BrutalBadge>
                        </div>
                        <span className="font-mono text-[11px] text-ink-muted">
                            {doc.downloads_count} {isId ? 'unduhan' : 'downloads'}
                        </span>
                    </div>
                    <div>
                        <h2 className="font-display font-bold text-sm sm:text-base text-ink leading-snug">{title}</h2>
                        <p className="font-mono text-[11px] text-brand-blue mt-0.5">{roleLabel(doc.role_focus)}</p>
                    </div>
                    {doc.notes && <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">{doc.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-border-hard">
                    {doc.media && (
                        <button
                            type="button"
                            onClick={() => previewDocument(doc)}
                            className={`brutal-btn px-3 py-1.5 text-xs ${
                                isSelected ? 'bg-brand-blue text-white' : 'bg-surface text-ink'
                            }`}
                        >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isId ? 'Pratinjau PDF' : 'Preview PDF'}</span>
                        </button>
                    )}
                    <a
                        href={`/resume/${doc.id}/download`}
                        className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isId ? 'Unduh PDF' : 'Download PDF'}</span>
                    </a>
                </div>
            </BrutalCard>
        );
    };

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
                <div className="no-print space-y-6">
                    <SectionHeader
                        as="h1"
                        eyebrow={
                            hdr
                                ? isId
                                    ? hdr.eyebrow_id
                                    : hdr.eyebrow_en
                                : isId
                                  ? 'DAFTAR RIWAYAT HIDUP & ATS'
                                  : 'CURRICULUM VITAE & ATS'
                        }
                        title={
                            hdr
                                ? isId
                                    ? hdr.title_id
                                    : hdr.title_en
                                : isId
                                  ? 'Resume Interaktif & Dokumen PDF Resmi'
                                  : 'Interactive ATS Resume & Official PDF Documents'
                        }
                        subtitle={
                            hdr
                                ? isId
                                    ? hdr.subtitle_id
                                    : hdr.subtitle_en
                                : isId
                                  ? 'Unduh dokumen CV PDF resmi atau cetak langsung versi ATS yang tersinkronisasi otomatis dalam Bahasa Indonesia maupun Bahasa Inggris.'
                                  : 'Download official PDF resume documents or export the live ATS-friendly resume generated directly from verified portfolio data.'
                        }
                    />

                    {/* Active Official CV Documents + Collapsible Archive */}
                    {resumes.length > 0 && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue">
                                        {isId
                                            ? `Dokumen CV Aktif (${activeDocs.length})`
                                            : `Active CV Documents (${activeDocs.length})`}
                                    </span>
                                    {archivedDocs.length > 0 && (
                                        <BrutalBadge variant="neutral">
                                            {isId ? `+${archivedDocs.length} Arsip` : `+${archivedDocs.length} Archived`}
                                        </BrutalBadge>
                                    )}
                                </div>
                                {archivedDocs.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setShowArchived((v) => !v)}
                                        className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs"
                                    >
                                        <Archive className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>
                                            {showArchived
                                                ? isId
                                                    ? `Sembunyikan Arsip (${archivedDocs.length})`
                                                    : `Hide Archive (${archivedDocs.length})`
                                                : isId
                                                  ? `Tampilkan Versi Arsip (${archivedDocs.length})`
                                                  : `Show Archived Versions (${archivedDocs.length})`}
                                        </span>
                                        {showArchived ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                    </button>
                                )}
                            </div>

                            <div className={`grid grid-cols-1 ${activeDocs.length > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
                                {activeDocs.map((doc) => renderDocCard(doc, false))}
                            </div>

                            {showArchived && archivedDocs.length > 0 && (
                                <div className="pt-3 border-t-2 border-dashed border-border-hard space-y-3">
                                    <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-muted flex items-center gap-2">
                                        <Archive className="w-3.5 h-3.5" />
                                        <span>
                                            {isId
                                                ? `Arsip Versi CV Sebelumnya (${archivedDocs.length})`
                                                : `Archived CV Versions (${archivedDocs.length})`}
                                        </span>
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {archivedDocs.map((doc) => renderDocCard(doc, true))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Dual-Mode Switcher, Language Consistency Toggle & Print Controls (Collapsible on Mobile matching FilterToolbar) */}
                    <BrutalCard className="p-3.5 sm:p-4 space-y-3">
                        {/* Compact Mobile Header Row with Collapsible Filter/Controls Button */}
                        <div className="flex md:hidden items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-brand-blue truncate">
                                {mode === 'ats'
                                    ? `Live ATS (${atsLang.toUpperCase()})`
                                    : `PDF: ${selectedResume?.version_label || 'Preview'}`}
                            </span>
                            <button
                                type="button"
                                onClick={() => setControlsOpen((v) => !v)}
                                aria-expanded={controlsOpen}
                                className={`brutal-btn px-3 py-2 text-xs shrink-0 ${
                                    controlsOpen ? 'bg-brand-blue text-white' : 'bg-surface-alt text-ink'
                                }`}
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>{isId ? 'Kontrol & Opsi' : 'Controls & Options'}</span>
                                {controlsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                        </div>

                        <div
                            className={`${
                                controlsOpen ? 'flex' : 'hidden'
                            } md:flex flex-wrap items-center justify-between gap-3 pt-3 md:pt-0 border-t-2 border-border-hard/30 md:border-t-0`}
                        >
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setMode('ats')}
                                className={`brutal-btn px-4 py-2 text-xs ${mode === 'ats' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                            >
                                <FileText className="w-4 h-4" />
                                <span>{isId ? 'Live ATS Resume' : 'Live ATS Resume'}</span>
                            </button>
                            {resumes.some((r) => Boolean(r.media)) && (
                                <button
                                    type="button"
                                    onClick={() => setMode('pdf')}
                                    className={`brutal-btn px-4 py-2 text-xs ${mode === 'pdf' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                                >
                                    <Eye className="w-4 h-4" />
                                    <span>
                                        {isId
                                            ? `Pratinjau PDF (${activeDocs.length} Aktif${archivedDocs.length ? ` / ${resumes.length} Total` : ''})`
                                            : `PDF Preview (${activeDocs.length} Active${archivedDocs.length ? ` / ${resumes.length} Total` : ''})`}
                                    </span>
                                </button>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {mode === 'ats' && (
                                <div className="inline-flex items-center border-2 border-border-hard bg-surface-alt overflow-hidden">
                                    <span className="px-2.5 py-1.5 font-mono text-[11px] font-bold text-ink-muted inline-flex items-center gap-1 border-r-2 border-border-hard">
                                        <Globe className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>{isId ? 'Bahasa ATS' : 'ATS Lang'}</span>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setAtsLang('id')}
                                        className={`px-2.5 py-1.5 font-mono text-[11px] font-bold transition-colors ${
                                            atsLang === 'id' ? 'bg-brand-blue text-white' : 'text-ink hover:bg-surface'
                                        }`}
                                    >
                                        ID
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAtsLang('en')}
                                        className={`px-2.5 py-1.5 font-mono text-[11px] font-bold border-l-2 border-border-hard transition-colors ${
                                            atsLang === 'en' ? 'bg-brand-blue text-white' : 'text-ink hover:bg-surface'
                                        }`}
                                    >
                                        EN
                                    </button>
                                </div>
                            )}

                            {mode === 'pdf' && resumes.length > 1 && (
                                <select
                                    value={selectedResume?.id || ''}
                                    onChange={(e) => {
                                        const found = resumes.find((r) => String(r.id) === e.target.value);
                                        if (found) setSelectedResume(found);
                                    }}
                                    className="brutal-input w-auto py-2 text-xs font-bold"
                                >
                                    <optgroup label={isId ? 'Dokumen Aktif' : 'Active Documents'}>
                                        {activeDocs.map((r) => (
                                            <option key={r.id} value={r.id}>
                                                {r.version_label} — {isId ? r.title_id || r.title_en : r.title_en || r.title_id}
                                            </option>
                                        ))}
                                    </optgroup>
                                    {archivedDocs.length > 0 && (
                                        <optgroup label={isId ? 'Arsip Versi Sebelumnya' : 'Archived Versions'}>
                                            {archivedDocs.map((r) => (
                                                <option key={r.id} value={r.id}>
                                                    [Arsip] {r.version_label} — {isId ? r.title_id || r.title_en : r.title_en || r.title_id}
                                                </option>
                                            ))}
                                        </optgroup>
                                    )}
                                </select>
                            )}

                            {selectedResume && (
                                <a
                                    href={`/resume/${selectedResume.id}/download`}
                                    className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                                >
                                    <Download className="w-4 h-4" />
                                    <span>
                                        {isId ? 'Unduh PDF' : 'Download PDF'} ({selectedResume.downloads_count})
                                    </span>
                                </a>
                            )}

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="brutal-btn bg-surface-alt text-ink px-4 py-2 text-xs"
                            >
                                <Printer className="w-4 h-4 text-brand-blue" />
                                <span>{isId ? 'Cetak / Export ATS PDF' : 'Print / Export ATS PDF'}</span>
                            </button>

                            <ShareAction
                                type="resume"
                                titleEn={`Resume & CV — ${liveAts.profile?.full_name || 'Anggi Maulana'}`}
                                titleId={`Resume & CV — ${liveAts.profile?.full_name || 'Anggi Maulana'}`}
                                summaryEn={resumeConfig?.ats_headline_en || liveAts.profile?.headline_en || ''}
                                summaryId={resumeConfig?.ats_headline_id || liveAts.profile?.headline_id || ''}
                                author={liveAts.profile?.full_name || 'Anggi Maulana'}
                                urlPath="/resume"
                                buttonClassName="brutal-btn bg-surface text-ink px-4 py-2 text-xs"
                            />
                        </div>
                        </div>
                    </BrutalCard>
                </div>

                {mode === 'pdf' && selectedResume?.media ? (
                    <BrutalCard className="p-4 space-y-4 no-print">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="font-display font-bold text-lg text-ink">
                                    {isId ? selectedResume.title_id || selectedResume.title_en : selectedResume.title_en || selectedResume.title_id}
                                </h2>
                                <p className="font-mono text-xs text-ink-muted">
                                    {isId ? 'Versi' : 'Version'} {selectedResume.version_label} | {isId ? 'Fokus' : 'Focus'}:{' '}
                                    {roleLabel(selectedResume.role_focus)} | {isId ? 'Bahasa' : 'Language'}:{' '}
                                    {selectedResume.language.toUpperCase()} | {isId ? 'Unduhan' : 'Downloads'}: {selectedResume.downloads_count}
                                </p>
                            </div>
                            <BrutalBadge variant={selectedResume.is_primary ? 'success' : 'sky'}>
                                {selectedResume.is_primary ? (isId ? 'CV UTAMA' : 'PRIMARY CV') : isId ? 'VARIAN' : 'VARIANT'}
                            </BrutalBadge>
                        </div>
                        <iframe
                            src={selectedResume.media.url}
                            title={isId ? selectedResume.title_id || selectedResume.title_en : selectedResume.title_en}
                            className="w-full h-[78vh] border-2 border-border-hard bg-white"
                        />
                    </BrutalCard>
                ) : (
                    /* Clean Monochrome-Ready ATS Resume Sheet — 100% Language Consistent (Pure ID or Pure EN) */
                    <BrutalCard className="ats-print-sheet p-6 sm:p-10 bg-white dark:bg-surface text-slate-950 dark:text-ink space-y-7">
                        {/* Header */}
                        <div className="border-b-2 border-slate-900 dark:border-border-hard pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                            <div>
                                <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight">
                                    {liveAts.profile?.full_name || 'Anggi Maulana'}
                                </h2>
                                <p className="font-bold text-brand-blue text-base mt-1">{atsHeadline}</p>
                            </div>
                            <div className="text-xs font-mono space-y-1 sm:text-right">
                                {liveAts.profile?.location && <p>{liveAts.profile.location}</p>}
                                {liveAts.profile?.email && <p>{liveAts.profile.email}</p>}
                                {liveAts.profile?.phone && <p>{liveAts.profile.phone}</p>}
                                <p>anggimaulana.my.id</p>
                            </div>
                        </div>

                        {/* Summary */}
                        {atsSummary && (
                            <div>
                                <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-2">
                                    {atsIsId ? 'RINGKASAN PROFESIONAL' : 'PROFESSIONAL SUMMARY'}
                                </h3>
                                <p className="text-sm leading-relaxed">
                                    <InlineRichText text={atsSummary} />
                                </p>
                            </div>
                        )}

                        {/* Experience */}
                        {liveAts.experiences.length > 0 && (
                            <div>
                                <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-3">
                                    {atsIsId ? 'PENGALAMAN & KEPEMIMPINAN' : 'EXPERIENCE & LEADERSHIP'}
                                </h3>
                                <div className="space-y-4">
                                    {liveAts.experiences.map((exp) => {
                                        const role = atsIsId ? exp.role_id || exp.role_en : exp.role_en || exp.role_id;
                                        const summary = atsIsId ? exp.summary_id || exp.summary_en : exp.summary_en || exp.summary_id;
                                        const achievements = atsIsId
                                            ? exp.achievements_id?.length
                                                ? exp.achievements_id
                                                : exp.achievements_en || []
                                            : exp.achievements_en?.length
                                              ? exp.achievements_en
                                              : exp.achievements_id || [];
                                        return (
                                            <div key={exp.id}>
                                                <div className="flex flex-wrap justify-between gap-2">
                                                    <h4 className="font-bold text-sm">
                                                        {role} — <span className="text-brand-blue">{exp.organization}</span>
                                                    </h4>
                                                    <span className="font-mono text-xs">
                                                        {exp.started_at?.slice(0, 7)} –{' '}
                                                        {exp.is_current ? (atsIsId ? 'Sekarang' : 'Present') : exp.ended_at?.slice(0, 7)}
                                                    </span>
                                                </div>
                                                {summary && <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{summary}</p>}
                                                {achievements.length > 0 && (
                                                    <div className="mt-1.5 space-y-1 pl-3 border-l-2 border-brand-blue">
                                                        {achievements.map((a, i) => (
                                                            <p key={i} className="text-xs leading-snug">
                                                                {a}
                                                            </p>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Selected Projects */}
                        {liveAts.projects.length > 0 && (
                            <div>
                                <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-3">
                                    {atsIsId ? 'PROYEK REKAYASA PILIHAN' : 'SELECTED ENGINEERING PROJECTS'}
                                </h3>
                                <div className="space-y-3">
                                    {liveAts.projects.map((p) => {
                                        const title = atsIsId ? p.title_id || p.title_en : p.title_en || p.title_id;
                                        const summary = atsIsId ? p.summary_id || p.summary_en : p.summary_en || p.summary_id;
                                        return (
                                            <div key={p.id}>
                                                <div className="flex justify-between gap-2">
                                                    <h4 className="font-bold text-sm">{title}</h4>
                                                    <span className="font-mono text-xs">{p.year}</span>
                                                </div>
                                                {summary && (
                                                    <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                                                        <InlineRichText text={summary} />
                                                    </p>
                                                )}
                                                {(p.skills || []).length > 0 && (
                                                    <p className="font-mono text-[11px] text-brand-blue mt-0.5">
                                                        {atsIsId ? 'Teknologi:' : 'Stack:'} {(p.skills || []).map((s) => s.name).join(', ')}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Education & Skills */}
                        {(showEducation || showSkills) && (
                            <div className={`grid grid-cols-1 ${showEducation && showSkills ? 'md:grid-cols-2' : ''} gap-6`}>
                                {showEducation && liveAts.educations.length > 0 && (
                                    <div>
                                        <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-3">
                                            {atsIsId ? 'PENDIDIKAN' : 'EDUCATION'}
                                        </h3>
                                        <div className="space-y-3">
                                            {liveAts.educations.map((edu) => {
                                                const gpaLabel =
                                                    edu.show_gpa && edu.gpa
                                                        ? edu.gpa.includes('/') || !edu.gpa_max
                                                            ? edu.gpa
                                                            : `${edu.gpa}/${edu.gpa_max}`
                                                        : null;
                                                const degree = atsIsId ? edu.degree_id || edu.degree_en : edu.degree_en || edu.degree_id;
                                                const field = atsIsId ? edu.field_id || edu.field_en : edu.field_en || edu.field_id;
                                                const desc = atsIsId
                                                    ? edu.description_id || edu.description_en
                                                    : edu.description_en || edu.description_id;
                                                return (
                                                    <div key={edu.id}>
                                                        <p className="font-bold text-sm">{edu.institution}</p>
                                                        <p className="text-xs">
                                                            {degree} — {field}
                                                        </p>
                                                        <p className="font-mono text-[11px] text-ink-muted">
                                                            {edu.started_at?.slice(0, 4)} –{' '}
                                                            {edu.is_current ? (atsIsId ? 'Sekarang' : 'Present') : edu.ended_at?.slice(0, 4)}
                                                            {gpaLabel ? ` | ${atsIsId ? 'IPK' : 'GPA'}: ${gpaLabel}` : ''}
                                                        </p>
                                                        {desc && <p className="text-xs text-ink-muted mt-0.5 line-clamp-2">{desc}</p>}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {showSkills && liveAts.skillCategories.length > 0 && (
                                    <div>
                                        <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-3">
                                            {atsIsId ? 'KEAHLIAN TEKNIS' : 'TECHNICAL SKILLS'}
                                        </h3>
                                        <div className="space-y-2 text-xs">
                                            {liveAts.skillCategories
                                                .filter((cat) => (cat.skills || []).length > 0)
                                                .map((cat) => (
                                                    <p key={cat.id}>
                                                        <strong className="font-mono">
                                                            {atsIsId ? cat.name_id || cat.name_en : cat.name_en || cat.name_id}:
                                                        </strong>{' '}
                                                        {cat.skills.map((s) => s.name).join(', ')}
                                                    </p>
                                                ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Optional Verified Certifications */}
                        {showCertifications && (
                            <div>
                                <h3 className="font-mono text-xs font-bold uppercase tracking-widest text-brand-blue border-b border-slate-300 dark:border-border-hard pb-1 mb-3">
                                    {atsIsId ? 'SERTIFIKASI TERVERIFIKASI' : 'VERIFIED CERTIFICATIONS'}
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                    {liveAts.certifications.map((cert) => (
                                        <div key={cert.id} className="flex items-start justify-between gap-2">
                                            <div>
                                                <p className="font-bold">{atsIsId ? cert.title_id || cert.title_en : cert.title_en || cert.title_id}</p>
                                                <p className="text-ink-muted">{cert.issuer}</p>
                                            </div>
                                            {cert.issued_at && <span className="font-mono text-[11px] shrink-0">{cert.issued_at.slice(0, 7)}</span>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </BrutalCard>
                )}
            </div>
        </PublicLayout>
    );
}
