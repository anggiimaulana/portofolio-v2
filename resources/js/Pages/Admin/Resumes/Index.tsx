import React, { useEffect, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Archive,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Download,
    Edit3,
    ExternalLink,
    FileText,
    Loader2,
    Plus,
    Save,
    SlidersHorizontal,
    Trash2,
    XCircle,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import {
    BrutalBadge,
    BrutalCard,
    BrutalConfirmModal,
    BrutalModal,
    BrutalPagination,
    FormField,
} from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { adminText } from '@/lib/adminI18n';
import { syncClientCacheEpoch, useRealtimeFilter } from '@/lib/realtimeCache';
import { focusFirstError, validateSchema } from '@/lib/validation';
import type { MediaAsset, Paginated, ResumeItem, SharedPageProps } from '@/types';

interface ResumeConfig {
    max_active_docs: number;
    default_mode: 'ats' | 'pdf';
    max_experiences: number;
    max_projects: number;
    show_education: boolean;
    show_skills: boolean;
    show_certifications: boolean;
    ats_headline_en: string;
    ats_headline_id: string;
    ats_summary_en: string;
    ats_summary_id: string;
}

export default function AdminResumesIndex({
    resumes,
    pdfAssets,
    resumeConfig,
    filters,
}: {
    resumes: Paginated<ResumeItem>;
    pdfAssets: MediaAsset[];
    resumeConfig: ResumeConfig;
    filters: { q: string; role_focus: string; language: string; sort: string; per_page: number };
}) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const t = adminText(locale);
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [open, setOpen] = useState(false);
    const [studioOpen, setStudioOpen] = useState(true);
    const [editing, setEditing] = useState<ResumeItem | null>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [deleteTarget, setDeleteTarget] = useState<{ url: string; name: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    // ATS & Resume Studio configuration state
    const [studio, setStudio] = useState<ResumeConfig>(resumeConfig);
    const [studioStatus, setStudioStatus] = useState<{ saving?: boolean; ok?: boolean; message?: string }>({});

    useEffect(() => {
        setStudio(resumeConfig);
    }, [resumeConfig]);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/resumes`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const form = useForm({
        title_en: '',
        title_id: '',
        role_focus: 'ai_ml',
        language: 'en',
        version_label: 'v2026.2-EN',
        media_asset_id: '' as string | number,
        pdf_file: null as File | null,
        is_primary: true,
        is_public: true,
        notes: '',
    });

    const saveStudio = async (e: React.FormEvent) => {
        e.preventDefault();
        setStudioStatus({ saving: true });
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        const clampedDocs = Math.max(1, Math.min(10, Number(studio.max_active_docs) || 2));
        const clampedExp = Math.max(1, Math.min(15, Number(studio.max_experiences) || 6));
        const clampedProj = Math.max(1, Math.min(15, Number(studio.max_projects) || 6));

        try {
            const resp = await fetch(`/${prefix}/settings/group/resume`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': csrf,
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    max_active_docs: String(clampedDocs),
                    default_mode: studio.default_mode,
                    max_experiences: String(clampedExp),
                    max_projects: String(clampedProj),
                    show_education: studio.show_education ? '1' : '0',
                    show_skills: studio.show_skills ? '1' : '0',
                    show_certifications: studio.show_certifications ? '1' : '0',
                    ats_headline_en: studio.ats_headline_en.trim(),
                    ats_headline_id: studio.ats_headline_id.trim(),
                    ats_summary_en: studio.ats_summary_en.trim(),
                    ats_summary_id: studio.ats_summary_id.trim(),
                }),
            });
            const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; message?: string; cacheEpoch?: string | number };
            if (!resp.ok || !data.ok) {
                setStudioStatus({
                    ok: false,
                    message: data.message || (isId ? 'Gagal menyimpan konfigurasi Resume Studio.' : 'Failed to save Resume Studio configuration.'),
                });
                return;
            }
            if (data.cacheEpoch !== undefined && data.cacheEpoch !== null) {
                syncClientCacheEpoch(String(data.cacheEpoch));
            }
            setStudio((prev) => ({
                ...prev,
                max_active_docs: clampedDocs,
                max_experiences: clampedExp,
                max_projects: clampedProj,
            }));
            setStudioStatus({
                ok: true,
                message: isId
                    ? 'Pengaturan Resume & ATS Studio berhasil disimpan dan langsung aktif di /resume.'
                    : 'Resume & ATS Studio settings saved and live on /resume.',
            });
        } catch {
            setStudioStatus({
                ok: false,
                message: isId ? 'Koneksi gagal saat menyimpan konfigurasi.' : 'Network error while saving settings.',
            });
        }
    };

    const openCreate = () => {
        setEditing(null);
        setClientErrors({});
        form.reset();
        setOpen(true);
    };

    const openEdit = (r: ResumeItem) => {
        setEditing(r);
        setClientErrors({});
        form.setData({
            title_en: r.title_en,
            title_id: r.title_id,
            role_focus: r.role_focus,
            language: r.language,
            version_label: r.version_label,
            media_asset_id: r.media_asset_id || '',
            pdf_file: null,
            is_primary: Boolean(r.is_primary),
            is_public: Boolean(r.is_public),
            notes: r.notes || '',
        });
        setOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const errs = validateSchema(
            form.data as unknown as Record<string, unknown>,
            {
                title_en: { required: true, maxLength: 140, labelEn: 'Title (EN)', labelId: 'Judul (EN)' },
                title_id: { required: true, maxLength: 140, labelEn: 'Title (ID)', labelId: 'Judul (ID)' },
                version_label: { required: true, maxLength: 40, labelEn: 'Version Label', labelId: 'Label Versi' },
            },
            isId,
        );
        setClientErrors(errs);
        if (Object.keys(errs).length > 0) {
            focusFirstError(errs);
            return;
        }
        if (editing) {
            form.transform((d) => ({ ...d, _method: 'PUT' }));
            form.post(`/${prefix}/resumes/${editing.id}`, {
                forceFormData: true,
                onSuccess: () => {
                    form.reset();
                    setOpen(false);
                },
            });
        } else {
            form.post(`/${prefix}/resumes`, {
                forceFormData: true,
                onSuccess: () => {
                    form.reset();
                    setOpen(false);
                },
            });
        }
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(deleteTarget.url, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    // Determine which public rows appear in Active vs Archive on /resume (when viewing default primary order on page 1 without filters)
    const isDefaultUnfilteredOrder =
        !filters.q && !filters.role_focus && !filters.language && filters.sort === 'primary' && resumes.current_page === 1;
    let publicRank = 0;

    return (
        <AdminLayout title={t.nav.resumes}>
            <Head title={t.nav.resumes} />
            <div className="space-y-5">
                {/* Resume & ATS Studio Configuration Panel */}
                <BrutalCard className="p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 bg-brand-blue text-white border-2 border-border-hard flex items-center justify-center shrink-0">
                                <SlidersHorizontal className="w-4 h-4" />
                            </div>
                            <div>
                                <h2 className="font-display font-bold text-base text-ink">
                                    {isId ? 'Resume & ATS Studio' : 'Resume & ATS Studio'}
                                </h2>
                                <p className="font-mono text-[11px] text-ink-muted">
                                    {isId
                                        ? `CV Publik Aktif: Maks ${studio.max_active_docs} (selebihnya masuk Arsip) | Default: ${studio.default_mode.toUpperCase()}`
                                        : `Active Public CVs: Max ${studio.max_active_docs} (rest Archived) | Default: ${studio.default_mode.toUpperCase()}`}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <a
                                href="/resume"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs"
                            >
                                <ExternalLink className="w-3.5 h-3.5 text-brand-blue" />
                                <span>{isId ? 'Lihat /resume' : 'Preview /resume'}</span>
                            </a>
                            <button
                                type="button"
                                onClick={() => setStudioOpen((v) => !v)}
                                className="brutal-btn bg-surface-alt text-ink px-3 py-1.5 text-xs"
                            >
                                {studioOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                <span>{studioOpen ? (isId ? 'Tutup Studio' : 'Collapse') : isId ? 'Buka Studio' : 'Expand'}</span>
                            </button>
                        </div>
                    </div>

                    {studioOpen && (
                        <form onSubmit={saveStudio} className="space-y-4 pt-3 border-t-2 border-border-hard">
                            {/* Data Sources Info + Quick Edit Links */}
                            <div className="p-3 bg-surface-alt border-2 border-border-hard space-y-2">
                                <p className="text-xs text-ink-muted leading-relaxed">
                                    {isId
                                        ? 'Live ATS Resume menarik data otomatis dari Profil, Pengalaman, Proyek, Pendidikan, Sertifikasi, dan Keahlian. Gunakan Studio ini untuk mengatur jumlah dokumen CV aktif (selebihnya masuk arsip), visibilitas blok ATS, dan teks override khusus ATS.'
                                        : 'Live ATS Resume automatically aggregates Profile, Experience, Projects, Education, Certifications, and Skills. Use this Studio to control active vs archived CV limits, ATS blocks, and ATS-specific bilingual overrides.'}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    <Link href={`/${prefix}/settings?tab=profile`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Profil & Kontak' : 'Edit Profile & Contact'}
                                    </Link>
                                    <Link href={`/${prefix}/journey?tab=experience`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Pengalaman' : 'Edit Experience'}
                                    </Link>
                                    <Link href={`/${prefix}/projects`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Proyek' : 'Edit Projects'}
                                    </Link>
                                    <Link href={`/${prefix}/journey?tab=education`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Pendidikan' : 'Edit Education'}
                                    </Link>
                                    <Link href={`/${prefix}/journey?tab=certifications`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Sertifikasi' : 'Edit Certifications'}
                                    </Link>
                                    <Link href={`/${prefix}/journey?tab=skills`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                        {isId ? 'Edit Keahlian' : 'Edit Skills'}
                                    </Link>
                                </div>
                            </div>

                            {/* Numeric Limits & Default Mode */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <FormField label={isId ? 'Maks Dokumen CV Aktif (1-10)' : 'Max Active Public CVs (1-10)'}>
                                    <input
                                        type="number"
                                        min={1}
                                        max={10}
                                        className="brutal-input text-xs font-mono"
                                        placeholder="2"
                                        value={studio.max_active_docs}
                                        onChange={(e) =>
                                            setStudio((prev) => ({
                                                ...prev,
                                                max_active_docs: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                                            }))
                                        }
                                    />
                                </FormField>
                                <FormField label={isId ? 'Mode Tampilan Default' : 'Default View Mode'}>
                                    <select
                                        className="brutal-input text-xs font-bold"
                                        value={studio.default_mode}
                                        onChange={(e) =>
                                            setStudio((prev) => ({
                                                ...prev,
                                                default_mode: e.target.value === 'pdf' ? 'pdf' : 'ats',
                                            }))
                                        }
                                    >
                                        <option value="ats">{isId ? 'Live ATS Resume (Interaktif)' : 'Live ATS Resume (Interactive)'}</option>
                                        <option value="pdf">{isId ? 'Pratinjau Dokumen PDF' : 'Official PDF Preview'}</option>
                                    </select>
                                </FormField>
                                <FormField label={isId ? 'Maks Pengalaman di ATS (1-15)' : 'Max Experiences in ATS (1-15)'}>
                                    <input
                                        type="number"
                                        min={1}
                                        max={15}
                                        className="brutal-input text-xs font-mono"
                                        placeholder="6"
                                        value={studio.max_experiences}
                                        onChange={(e) =>
                                            setStudio((prev) => ({
                                                ...prev,
                                                max_experiences: Math.max(1, Math.min(15, Number(e.target.value) || 1)),
                                            }))
                                        }
                                    />
                                </FormField>
                                <FormField label={isId ? 'Maks Proyek di ATS (1-15)' : 'Max Projects in ATS (1-15)'}>
                                    <input
                                        type="number"
                                        min={1}
                                        max={15}
                                        className="brutal-input text-xs font-mono"
                                        placeholder="6"
                                        value={studio.max_projects}
                                        onChange={(e) =>
                                            setStudio((prev) => ({
                                                ...prev,
                                                max_projects: Math.max(1, Math.min(15, Number(e.target.value) || 1)),
                                            }))
                                        }
                                    />
                                </FormField>
                            </div>

                            {/* Section Visibility Checkboxes */}
                            <div className="flex flex-wrap items-center gap-5 pt-1">
                                <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={studio.show_education}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, show_education: e.target.checked }))}
                                        className="w-4 h-4 accent-brand-blue"
                                    />
                                    <span>{isId ? 'Tampilkan Pendidikan di ATS' : 'Show Education in ATS'}</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={studio.show_skills}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, show_skills: e.target.checked }))}
                                        className="w-4 h-4 accent-brand-blue"
                                    />
                                    <span>{isId ? 'Tampilkan Keahlian Teknis di ATS' : 'Show Technical Skills in ATS'}</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={studio.show_certifications}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, show_certifications: e.target.checked }))}
                                        className="w-4 h-4 accent-brand-blue"
                                    />
                                    <span>{isId ? 'Tampilkan Sertifikasi di ATS' : 'Show Certifications in ATS'}</span>
                                </label>
                            </div>

                            {/* Optional Bilingual ATS Overrides */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <FormField label="ATS Headline Override (EN)" optionalLabel={t.optional}>
                                    <input
                                        type="text"
                                        className="brutal-input text-xs"
                                        placeholder="Leave blank to use Profile Headline (EN)..."
                                        value={studio.ats_headline_en}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, ats_headline_en: e.target.value }))}
                                    />
                                </FormField>
                                <FormField label="ATS Headline Override (ID)" optionalLabel={t.optional}>
                                    <input
                                        type="text"
                                        className="brutal-input text-xs"
                                        placeholder="Kosongkan untuk memakai Headline (ID) dari Profil..."
                                        value={studio.ats_headline_id}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, ats_headline_id: e.target.value }))}
                                    />
                                </FormField>
                                <FormField label="ATS Professional Summary Override (EN)" optionalLabel={t.optional}>
                                    <textarea
                                        rows={2}
                                        className="brutal-input text-xs"
                                        placeholder="Leave blank to use Profile Bio (EN)..."
                                        value={studio.ats_summary_en}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, ats_summary_en: e.target.value }))}
                                    />
                                </FormField>
                                <FormField label="Ringkasan Profesional ATS Override (ID)" optionalLabel={t.optional}>
                                    <textarea
                                        rows={2}
                                        className="brutal-input text-xs"
                                        placeholder="Kosongkan untuk memakai Bio Profil (ID)..."
                                        value={studio.ats_summary_id}
                                        onChange={(e) => setStudio((prev) => ({ ...prev, ats_summary_id: e.target.value }))}
                                    />
                                </FormField>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <button
                                    type="submit"
                                    disabled={studioStatus.saving}
                                    className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs"
                                >
                                    {studioStatus.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    <span>{studioStatus.saving ? t.saving : isId ? 'Simpan Pengaturan Studio' : 'Save Studio Settings'}</span>
                                </button>
                                {studioStatus.message && (
                                    <span
                                        className={`inline-flex items-center gap-1.5 text-xs font-mono font-bold ${
                                            studioStatus.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                                        }`}
                                    >
                                        {studioStatus.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                        <span>{studioStatus.message}</span>
                                    </span>
                                )}
                            </div>
                        </form>
                    )}
                </BrutalCard>

                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari judul atau versi CV...' : 'Search CV title or version...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    selects={[
                        {
                            key: 'role_focus',
                            value: filters.role_focus,
                            label: 'Role Focus',
                            onChange: (role_focus) => navigate({ role_focus }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Fokus Role' : 'All Role Focus' },
                                { value: 'ai_ml', label: 'AI / Machine Learning' },
                                { value: 'fullstack', label: 'Fullstack Web' },
                                { value: 'mobile', label: 'Mobile Flutter' },
                                { value: 'general', label: 'General SWE' },
                            ],
                        },
                        {
                            key: 'language',
                            value: filters.language,
                            label: 'Language',
                            onChange: (language) => navigate({ language }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Bahasa' : 'All Languages' },
                                { value: 'en', label: 'English (EN)' },
                                { value: 'id', label: 'Indonesian (ID)' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'primary', label: isId ? 'Urut: Utama' : 'Sort: Primary' },
                                { value: 'downloads', label: isId ? 'Urut: Unduhan Terbanyak' : 'Sort: Most Downloaded' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                            ],
                        },
                    ]}
                    perPage={filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={(per_page) => navigate({ per_page }, true)}
                    activeFilterCount={[filters.role_focus, filters.language, filters.sort !== 'primary' ? filters.sort : ''].filter(Boolean).length}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    rightActions={
                        <button type="button" onClick={openCreate} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                            <Plus className="w-4 h-4" />
                            <span>{isId ? 'Tambah / Unggah CV' : 'Upload / Add CV'}</span>
                        </button>
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={5} cols={6} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[700px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">{isId ? 'Versi & Judul' : 'Version & Title'}</th>
                                        <th className="px-3 py-3">Focus / Lang</th>
                                        <th className="px-3 py-3">Downloads</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {resumes.data.map((r, i) => {
                                        let slotState: 'active' | 'archived' | null = null;
                                        if (isDefaultUnfilteredOrder && r.is_public) {
                                            publicRank += 1;
                                            slotState = publicRank <= studio.max_active_docs ? 'active' : 'archived';
                                        }
                                        return (
                                            <tr key={r.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                <td className="px-3 py-3 font-mono font-bold text-brand-blue">
                                                    {String((resumes.current_page - 1) * resumes.per_page + i + 1).padStart(2, '0')}
                                                </td>
                                                <td className="px-3 py-3 max-w-[280px]">
                                                    <p className="font-bold flex items-center gap-2 truncate" title={r.title_en}>
                                                        <FileText className="w-4 h-4 text-brand-blue shrink-0" />
                                                        <span className="truncate">{isId ? r.title_id : r.title_en}</span>
                                                    </p>
                                                    <p className="font-mono text-[11px] text-ink-muted">{r.version_label}</p>
                                                </td>
                                                <td className="px-3 py-3 font-mono uppercase">{r.role_focus} / {r.language}</td>
                                                <td className="px-3 py-3 font-mono font-bold">{r.downloads_count}</td>
                                                <td className="px-3 py-3">
                                                    <div className="flex flex-wrap gap-1">
                                                        {r.is_primary ? (
                                                            <BrutalBadge variant="success">PRIMARY</BrutalBadge>
                                                        ) : (
                                                            <BrutalBadge variant="neutral">VARIANT</BrutalBadge>
                                                        )}
                                                        <BrutalBadge variant={r.is_public ? 'sky' : 'warning'}>
                                                            {r.is_public ? 'PUBLIC' : 'PRIVATE'}
                                                        </BrutalBadge>
                                                        {slotState === 'active' && (
                                                            <BrutalBadge variant="blue">{isId ? 'AKTIF' : 'ACTIVE'}</BrutalBadge>
                                                        )}
                                                        {slotState === 'archived' && (
                                                            <BrutalBadge variant="neutral">
                                                                <span className="inline-flex items-center gap-1">
                                                                    <Archive className="w-3 h-3" />
                                                                    <span>{isId ? 'ARSIP' : 'ARCHIVED'}</span>
                                                                </span>
                                                            </BrutalBadge>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3 text-right">
                                                    <div className="inline-flex gap-1.5">
                                                        <a href={`/resume/${r.id}/download`} className="brutal-btn bg-surface p-1.5" title="Download">
                                                            <Download className="w-3.5 h-3.5 text-brand-blue" />
                                                        </a>
                                                        <button type="button" onClick={() => openEdit(r)} className="brutal-btn bg-surface text-ink p-1.5" title={t.edit}>
                                                            <Edit3 className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/resumes/${r.id}`, name: r.version_label })} className="brutal-btn bg-red-700 text-white p-1.5" title={t.delete}>
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={resumes} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            <BrutalModal open={open} onClose={() => setOpen(false)} isDirty={form.isDirty} locale={locale} title={editing ? `${t.edit}: ${editing.version_label}` : isId ? 'Tambah / Unggah Versi CV' : 'Add / Upload CV Version'}>
                <form onSubmit={submit} noValidate className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="Title (EN)" required requiredLabel={t.required} error={clientErrors.title_en}>
                            <input name="title_en" className="brutal-input text-xs" placeholder="e.g. CV Anggi Maulana — AI/ML Engineer" value={form.data.title_en} onChange={(e) => form.setData('title_en', e.target.value)} />
                        </FormField>
                        <FormField label="Title (ID)" required requiredLabel={t.required} error={clientErrors.title_id}>
                            <input name="title_id" className="brutal-input text-xs" placeholder="Contoh: CV Anggi Maulana — AI/ML Engineer" value={form.data.title_id} onChange={(e) => form.setData('title_id', e.target.value)} />
                        </FormField>
                        <FormField label="Version Label" required requiredLabel={t.required} error={clientErrors.version_label}>
                            <input name="version_label" className="brutal-input text-xs font-mono" placeholder="e.g. v2026.2-EN" value={form.data.version_label} onChange={(e) => form.setData('version_label', e.target.value)} />
                        </FormField>
                        <FormField label="Role Focus" required requiredLabel={t.required}>
                            <select className="brutal-input text-xs font-bold" value={form.data.role_focus} onChange={(e) => form.setData('role_focus', e.target.value)}>
                                <option value="ai_ml">AI / Machine Learning</option>
                                <option value="fullstack">Fullstack Web</option>
                                <option value="mobile">Mobile Flutter</option>
                                <option value="general">General SWE</option>
                            </select>
                        </FormField>
                        <FormField label={isId ? 'Bahasa Dokumen' : 'Document Language'} required requiredLabel={t.required}>
                            <select className="brutal-input text-xs font-bold" value={form.data.language} onChange={(e) => form.setData('language', e.target.value)}>
                                <option value="en">English (EN)</option>
                                <option value="id">Bahasa Indonesia (ID)</option>
                            </select>
                        </FormField>
                        <FormField label={isId ? 'Unggah File PDF (Maks 15MB)' : 'Upload PDF File (Max 15MB)'} optionalLabel={t.optional}>
                            <input type="file" accept="application/pdf" onChange={(e) => form.setData('pdf_file', e.target.files?.[0] || null)} className="brutal-input text-xs" />
                        </FormField>
                    </div>
                    <FormField label={isId ? 'Atau pilih PDF dari Media Library' : 'Or pick existing PDF from Media Library'} optionalLabel={t.optional}>
                        <select className="brutal-input text-xs" value={form.data.media_asset_id} onChange={(e) => form.setData('media_asset_id', e.target.value)}>
                            <option value="">{isId ? 'Pilih PDF yang sudah ada...' : 'Select existing PDF...'}</option>
                            {pdfAssets.map((p) => <option key={p.id} value={p.id}>{p.original_name}</option>)}
                        </select>
                    </FormField>
                    <FormField label={isId ? 'Catatan Versi (Opsional)' : 'Version Notes (Optional)'} optionalLabel={t.optional}>
                        <textarea
                            rows={2}
                            className="brutal-input text-xs"
                            placeholder={isId ? 'Contoh: Versi terbaru fokus AI/ML dan proyek produksi 2026...' : 'e.g. Updated for 2026 AI/ML & production engineering roles...'}
                            value={form.data.notes}
                            onChange={(e) => form.setData('notes', e.target.value)}
                        />
                    </FormField>
                    <div className="flex flex-wrap gap-5 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                            <input type="checkbox" checked={form.data.is_primary} onChange={(e) => form.setData('is_primary', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                            <span>{isId ? 'Jadikan CV Utama di Beranda & Navbar' : 'Set as Primary CV on Homepage & Navbar'}</span>
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                            <input type="checkbox" checked={form.data.is_public} onChange={(e) => form.setData('is_public', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                            <span>{isId ? 'Tampilkan di Halaman Publik /resume' : 'Publish on Public /resume Page'}</span>
                        </label>
                    </div>
                    <button type="submit" disabled={form.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs block">
                        {form.processing ? t.saving : t.save}
                    </button>
                </form>
            </BrutalModal>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title={t.deleteTitle}
                message={t.deleteDesc(deleteTarget?.name)}
                confirmLabel={t.deleteConfirm}
                cancelLabel={t.cancel}
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
            />
        </AdminLayout>
    );
}
