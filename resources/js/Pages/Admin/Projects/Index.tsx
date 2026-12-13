import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Check, Edit3, ExternalLink, FolderCog, Plus, Trash2, X } from 'lucide-react';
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
import { SkillPickerWithQuickAdd } from '@/components/SkillPickerWithQuickAdd';
import { ImagePickerWithUpload } from '@/components/ImagePickerWithUpload';
import { MetricsRepeater, ProjectLinksRepeater } from '@/components/DynamicListInput';
import { adminText } from '@/lib/adminI18n';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import { focusFirstError, validateSchema } from '@/lib/validation';
import type { MediaAsset, Paginated, Project, SharedPageProps } from '@/types';

interface ProjectCat {
    id: number;
    name_en: string;
    name_id: string;
    slug: string;
    description_en?: string | null;
    description_id?: string | null;
    sort_order: number;
    is_active: boolean;
    projects_count?: number;
}

interface AdminProjectsProps {
    projects: Paginated<Project>;
    categories: ProjectCat[];
    skills: { id: number; name: string; slug: string; skill_category_id?: number | null }[];
    skillCategories: { id: number; name_en: string; name_id: string }[];
    mediaImages: MediaAsset[];
    filters: { q: string; category: string; status: string; sort: string; per_page: number };
}

export default function AdminProjectsIndex({ projects, categories, skills, skillCategories, mediaImages, filters }: AdminProjectsProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const t = adminText(locale);
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [mediaList, setMediaList] = useState<MediaAsset[]>(mediaImages);
    const [modalOpen, setModalOpen] = useState(false);
    const [catModalOpen, setCatModalOpen] = useState(false);
    const [editing, setEditing] = useState<Project | null>(null);
    const [editingCat, setEditingCat] = useState<ProjectCat | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ url: string; name: string } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [catErrors, setCatErrors] = useState<Record<string, string>>({});

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/projects`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    useEffect(() => {
        setMediaList(mediaImages);
    }, [mediaImages]);

    const form = useForm({
        category_id: '' as string | number,
        category_ids: [] as number[],
        title_en: '',
        title_id: '',
        slug: '',
        summary_en: '',
        summary_id: '',
        role_en: 'Fullstack & ML Engineer',
        role_id: 'Fullstack & ML Engineer',
        client_or_org: '',
        team_size: '',
        year: new Date().getFullYear(),
        status: 'completed' as Project['status'],
        is_featured: false,
        is_published: true,
        cover_media_id: '' as string | number,
        problem_en: '',
        problem_id: '',
        architecture_en: '',
        architecture_id: '',
        challenges_en: '',
        challenges_id: '',
        impact_metrics_json: [] as { label: string; value: string }[],
        body_en: '',
        body_id: '',
        video_embed_url: '',
        live_embed_url: '',
        sort_order: 1,
        skill_ids: [] as number[],
        links: [{ type: 'github', label: 'GitHub Repo', url: '' }] as { type: string; label: string; url: string }[],
    });

    const catForm = useForm({
        name_en: '',
        name_id: '',
        slug: '',
        description_en: '',
        description_id: '',
        sort_order: 1,
        is_active: true,
    });

    const openCreate = () => {
        setEditing(null);
        setClientErrors({});
        form.reset();
        setModalOpen(true);
    };

    const openEdit = (p: Project) => {
        setEditing(p);
        setClientErrors({});
        const initialCatIds =
            (p.categories && p.categories.length > 0
                ? p.categories.map((c) => c.id)
                : p.category_id
                  ? [p.category_id]
                  : []) as number[];
        form.setData({
            category_id: initialCatIds[0] || '',
            category_ids: initialCatIds,
            title_en: p.title_en,
            title_id: p.title_id,
            slug: p.slug,
            summary_en: p.summary_en,
            summary_id: p.summary_id,
            role_en: p.role_en || '',
            role_id: p.role_id || '',
            client_or_org: p.client_or_org || '',
            team_size: p.team_size || '',
            year: p.year,
            status: p.status,
            is_featured: p.is_featured,
            is_published: p.is_published,
            cover_media_id: p.cover_media_id || '',
            problem_en: p.problem_en || '',
            problem_id: p.problem_id || '',
            architecture_en: p.architecture_en || '',
            architecture_id: p.architecture_id || '',
            challenges_en: p.challenges_en || '',
            challenges_id: p.challenges_id || '',
            impact_metrics_json: Array.isArray(p.impact_metrics_json) ? p.impact_metrics_json : [],
            body_en: p.body_en || '',
            body_id: p.body_id || '',
            video_embed_url: p.video_embed_url || '',
            live_embed_url: p.live_embed_url || '',
            sort_order: p.sort_order ?? 1,
            skill_ids: (p.skills || []).map((s) => s.id),
            links:
                (p.links || []).length > 0
                    ? p.links!.map((l) => ({ type: l.type, label: l.label, url: l.url }))
                    : [{ type: 'github', label: 'GitHub Repo', url: '' }],
        });
        setModalOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const errs = validateSchema(
            form.data as unknown as Record<string, unknown>,
            {
                title_en: { required: true, minLength: 3, maxLength: 160, labelEn: 'Title (EN)', labelId: 'Judul (EN)' },
                title_id: { required: true, minLength: 3, maxLength: 160, labelEn: 'Title (ID)', labelId: 'Judul (ID)' },
                slug: { slug: true, maxLength: 180, labelEn: 'Slug', labelId: 'Slug' },
                summary_en: { required: true, minLength: 10, maxLength: 500, labelEn: 'Summary (EN)', labelId: 'Ringkasan (EN)' },
                summary_id: { required: true, minLength: 10, maxLength: 500, labelEn: 'Summary (ID)', labelId: 'Ringkasan (ID)' },
                year: { required: true, minNumber: 2015, maxNumber: 2035, labelEn: 'Year', labelId: 'Tahun' },
            },
            isId,
        );
        setClientErrors(errs);
        if (Object.keys(errs).length > 0) {
            focusFirstError(errs);
            return;
        }
        const cleanedLinks = form.data.links.filter((l) => l.url.trim() !== '');
        const cleanedMetrics = form.data.impact_metrics_json.filter((m) => m.label.trim() !== '' && m.value.trim() !== '');
        form.transform((d) => ({
            ...d,
            category_id: d.category_ids[0] ?? '',
            links: cleanedLinks,
            impact_metrics_json: cleanedMetrics,
        }));
        if (editing) {
            form.put(`/${prefix}/projects/${editing.id}`, { onSuccess: () => setModalOpen(false) });
        } else {
            form.post(`/${prefix}/projects`, { onSuccess: () => setModalOpen(false) });
        }
    };

    const submitCategory = (e: React.FormEvent) => {
        e.preventDefault();
        const errs = validateSchema(
            catForm.data as unknown as Record<string, unknown>,
            {
                name_en: { required: true, minLength: 2, maxLength: 80, labelEn: 'Category Name (EN)', labelId: 'Nama Kategori (EN)' },
                name_id: { required: true, minLength: 2, maxLength: 80, labelEn: 'Category Name (ID)', labelId: 'Nama Kategori (ID)' },
                slug: { slug: true, maxLength: 100, labelEn: 'Slug', labelId: 'Slug' },
            },
            isId,
        );
        setCatErrors(errs);
        if (Object.keys(errs).length > 0) {
            focusFirstError(errs);
            return;
        }
        if (editingCat) {
            catForm.put(`/${prefix}/projects/categories/${editingCat.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    setEditingCat(null);
                    catForm.reset();
                },
            });
        } else {
            catForm.post(`/${prefix}/projects/categories`, {
                preserveScroll: true,
                onSuccess: () => catForm.reset(),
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

    const activeFilterCount = [filters.category, filters.status, filters.sort !== 'order' ? filters.sort : ''].filter(Boolean).length;

    return (
        <AdminLayout title={t.nav.projects}>
            <Head title={t.nav.projects} />
            <div className="space-y-5">
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari judul, slug, atau ringkasan proyek...' : 'Search project title, slug, or summary...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={String(filters.category || '')}
                    onTabChange={(category) => navigate({ category }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                        ...categories.map((c) => ({
                            value: String(c.id),
                            label: isId ? c.name_id : c.name_en,
                            count: c.projects_count,
                        })),
                    ]}
                    selects={[
                        {
                            key: 'status',
                            value: filters.status,
                            label: 'Status',
                            onChange: (status) => navigate({ status }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Status' : 'All Status' },
                                { value: 'production', label: 'Production' },
                                { value: 'completed', label: 'Completed' },
                                { value: 'in_progress', label: 'In Progress' },
                                { value: 'research', label: 'Research' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'order', label: isId ? 'Urut: Prioritas' : 'Sort: Priority' },
                                { value: 'newest', label: isId ? 'Urut: Terbaru' : 'Sort: Newest' },
                                { value: 'views', label: isId ? 'Urut: Views Terbanyak' : 'Sort: Most Viewed' },
                                { value: 'az', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    perPage={filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={(per_page) => navigate({ per_page }, true)}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    rightActions={
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingCat(null);
                                    catForm.reset();
                                    setCatErrors({});
                                    setCatModalOpen(true);
                                }}
                                className="brutal-btn bg-surface-alt hover:bg-brand-tint text-ink px-3 py-2 text-xs"
                            >
                                <FolderCog className="w-4 h-4 text-brand-blue" />
                                <span>{isId ? 'Kategori' : 'Categories'} ({categories.length})</span>
                            </button>
                            <button type="button" onClick={openCreate} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                <Plus className="w-4 h-4" />
                                <span>{isId ? 'Proyek Baru' : 'New Project'}</span>
                            </button>
                        </>
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={8} cols={5} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[760px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">{isId ? 'Judul & Slug' : 'Title & Slug'}</th>
                                        <th className="px-3 py-3">{isId ? 'Kategori' : 'Categories'}</th>
                                        <th className="px-3 py-3">{isId ? 'Tahun' : 'Year'}</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Views</th>
                                        <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {projects.data.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="p-8 text-center text-sm text-ink-muted">
                                                {t.noData}
                                            </td>
                                        </tr>
                                    ) : (
                                        projects.data.map((p, i) => {
                                            const cats = p.categories && p.categories.length > 0 ? p.categories : p.category ? [p.category] : [];
                                            return (
                                                <tr key={p.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String((projects.current_page - 1) * projects.per_page + i + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-2.5 max-w-[280px]">
                                                        <p className="font-display font-bold text-sm truncate" title={isId ? p.title_id : p.title_en}>
                                                            {isId ? p.title_id : p.title_en}{' '}
                                                            {p.is_featured && <BrutalBadge variant="warning" className="ml-1">FEATURED</BrutalBadge>}
                                                        </p>
                                                        <p className="font-mono text-[11px] text-ink-muted truncate">/projects/{p.slug}</p>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap gap-1">
                                                            {cats.length === 0 ? (
                                                                <BrutalBadge variant="neutral">-</BrutalBadge>
                                                            ) : (
                                                                cats.map((c, cIdx) => (
                                                                    <BrutalBadge
                                                                        key={c.id}
                                                                        variant={cIdx === 0 ? 'blue' : 'sky'}
                                                                        className="text-[10px]"
                                                                    >
                                                                        {cIdx === 0 && cats.length > 1 ? '#1 ' : ''}
                                                                        {isId ? c.name_id : c.name_en}
                                                                    </BrutalBadge>
                                                                ))
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono font-bold">{p.year}</td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <BrutalBadge variant={p.is_published ? 'success' : 'warning'}>
                                                                {p.is_published ? 'PUBLISHED' : 'DRAFT'}
                                                            </BrutalBadge>
                                                            <BrutalBadge variant={p.status === 'production' ? 'blue' : p.status === 'completed' ? 'sky' : 'neutral'}>
                                                                {p.status}
                                                            </BrutalBadge>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono">{p.views_count}</td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <a
                                                                href={`/projects/${p.slug}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="brutal-btn bg-surface-alt text-ink p-1.5"
                                                                title="Preview"
                                                            >
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                            </a>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEdit(p)}
                                                                className="brutal-btn bg-surface text-ink p-1.5"
                                                                title={t.edit}
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteTarget({ url: `/${prefix}/projects/${p.id}`, name: p.title_en })}
                                                                className="brutal-btn bg-red-700 text-white p-1.5"
                                                                title={t.delete}
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={projects} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            {/* Project Create / Edit Modal with Unsaved Changes Guard + Client Validation */}
            <BrutalModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                isDirty={form.isDirty}
                locale={locale}
                title={editing ? `${t.edit}: ${editing.title_en}` : isId ? 'Tambah Proyek & Studi Kasus' : 'Create Engineering Project'}
                maxWidth="max-w-4xl"
            >
                <form onSubmit={submit} noValidate className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <FormField label="Title (EN)" required requiredLabel={t.required} valueLength={form.data.title_en.length} maxLength={160} error={clientErrors.title_en || form.errors.title_en}>
                            <input name="title_en" maxLength={160} className="brutal-input text-sm" placeholder="e.g. MyFess IndoBERT Emotion Classifier" value={form.data.title_en} onChange={(e) => form.setData('title_en', e.target.value)} />
                        </FormField>
                        <FormField label="Title (ID)" required requiredLabel={t.required} valueLength={form.data.title_id.length} maxLength={160} error={clientErrors.title_id || form.errors.title_id}>
                            <input name="title_id" maxLength={160} className="brutal-input text-sm" placeholder="Contoh: Klasifikasi Emosi IndoBERT MyFess" value={form.data.title_id} onChange={(e) => form.setData('title_id', e.target.value)} />
                        </FormField>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        <FormField label={isId ? 'Tahun' : 'Year'} required requiredLabel={t.required} error={clientErrors.year || form.errors.year}>
                            <input name="year" type="number" min={2015} max={2035} placeholder="2026" className="brutal-input text-xs font-mono" value={form.data.year} onChange={(e) => form.setData('year', Number(e.target.value))} />
                        </FormField>
                        <FormField label="Status" required requiredLabel={t.required}>
                            <select className="brutal-input text-xs font-bold" value={form.data.status} onChange={(e) => form.setData('status', e.target.value as Project['status'])}>
                                <option value="production">Production</option>
                                <option value="completed">Completed</option>
                                <option value="in_progress">In Progress</option>
                                <option value="research">Research</option>
                            </select>
                        </FormField>
                        <FormField label={isId ? 'Cover Proyek (Pilih atau Upload)' : 'Project Cover (Pick or Upload)'} optionalLabel={t.optional}>
                            <ImagePickerWithUpload
                                value={form.data.cover_media_id}
                                fallbackUrl={editing?.cover?.url}
                                mediaImages={mediaList}
                                adminPrefix={prefix}
                                folder="projects"
                                locale={locale}
                                placeholder={isId ? 'Tanpa cover' : 'No cover'}
                                onChange={(mediaId) => form.setData('cover_media_id', mediaId)}
                                onUploaded={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                            />
                        </FormField>
                    </div>

                    {/* Multi-Category Ordered Picker (#1 = Primary Category for Statistics) */}
                    <div className="p-3.5 border-2 border-border-hard bg-surface-alt space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-mono text-xs font-bold uppercase text-ink">
                                {isId ? 'Kategori Proyek (Bisa Lebih dari 1)' : 'Project Categories (Multi-Select)'}{' '}
                                <span className="text-brand-blue">({form.data.category_ids.length} {isId ? 'dipilih' : 'selected'})</span>
                            </p>
                            <span className="font-mono text-[11px] text-ink-muted">
                                {isId
                                    ? 'Kategori #1 = Kategori Utama untuk statistik & grafik. Semua kategori cocok di filter.'
                                    : 'Category #1 = Primary Category for charts & stats. All selected categories match filters.'}
                            </span>
                        </div>

                        {form.data.category_ids.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 p-2.5 border-2 border-border-hard bg-surface">
                                {form.data.category_ids.map((cid, idx) => {
                                    const cat = categories.find((c) => c.id === cid);
                                    if (!cat) return null;
                                    const move = (dir: -1 | 1) => {
                                        const next = [...form.data.category_ids];
                                        const target = idx + dir;
                                        if (target < 0 || target >= next.length) return;
                                        [next[idx], next[target]] = [next[target], next[idx]];
                                        form.setData('category_ids', next);
                                    };
                                    return (
                                        <span
                                            key={cid}
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border-2 border-border-hard text-xs font-mono font-bold ${
                                                idx === 0 ? 'bg-brand-blue text-white' : 'bg-brand-tint text-ink'
                                            }`}
                                        >
                                            <span>
                                                #{idx + 1} {isId ? cat.name_id : cat.name_en}
                                                {idx === 0 ? (isId ? ' (Utama)' : ' (Primary)') : ''}
                                            </span>
                                            {idx > 0 && (
                                                <button type="button" onClick={() => move(-1)} className="hover:opacity-75" title={isId ? 'Geser ke kiri (prioritas lebih tinggi)' : 'Move left'}>
                                                    <ArrowLeft className="w-3 h-3" />
                                                </button>
                                            )}
                                            {idx < form.data.category_ids.length - 1 && (
                                                <button type="button" onClick={() => move(1)} className="hover:opacity-75" title={isId ? 'Geser ke kanan' : 'Move right'}>
                                                    <ArrowRight className="w-3 h-3" />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => form.setData('category_ids', form.data.category_ids.filter((id) => id !== cid))}
                                                className="hover:opacity-75"
                                                title={isId ? 'Hapus kategori' : 'Remove category'}
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </span>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                            {categories.map((c) => {
                                const selected = form.data.category_ids.includes(c.id);
                                return (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            const next = selected
                                                ? form.data.category_ids.filter((id) => id !== c.id)
                                                : [...form.data.category_ids, c.id];
                                            form.setData('category_ids', next);
                                        }}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono font-bold border-2 border-border-hard cursor-pointer transition-colors ${
                                            selected
                                                ? 'bg-brand-blue text-white'
                                                : 'bg-surface text-ink hover:bg-brand-tint'
                                        }`}
                                    >
                                        {selected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                                        <span>{isId ? c.name_id : c.name_en}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <FormField label="URL Slug" optionalLabel={t.optional} error={clientErrors.slug || form.errors.slug}>
                            <input name="slug" maxLength={180} className="brutal-input text-xs font-mono" placeholder="auto-generated-from-title" value={form.data.slug} onChange={(e) => form.setData('slug', e.target.value)} />
                        </FormField>
                        <FormField label="Role (EN)" optionalLabel={t.optional}>
                            <input name="role_en" placeholder="e.g. Lead AI & Fullstack Engineer" className="brutal-input text-xs" value={form.data.role_en} onChange={(e) => form.setData('role_en', e.target.value)} />
                        </FormField>
                        <FormField label="Role (ID)" optionalLabel={t.optional}>
                            <input name="role_id" placeholder="Contoh: Lead AI & Fullstack Engineer" className="brutal-input text-xs" value={form.data.role_id} onChange={(e) => form.setData('role_id', e.target.value)} />
                        </FormField>
                        <FormField label={isId ? 'Klien / Organisasi' : 'Client / Organization'} optionalLabel={t.optional}>
                            <input name="client_or_org" placeholder="Contoh: PT Aplikasi Dagang Teknologi / PIJAK x IBM" className="brutal-input text-xs" value={form.data.client_or_org} onChange={(e) => form.setData('client_or_org', e.target.value)} />
                        </FormField>
                        <FormField label={isId ? 'Ukuran Tim' : 'Team Size'} optionalLabel={t.optional}>
                            <input name="team_size" placeholder="Contoh: Solo / 4 Engineers" className="brutal-input text-xs" value={form.data.team_size} onChange={(e) => form.setData('team_size', e.target.value)} />
                        </FormField>
                        <FormField label="Sort Order" optionalLabel={t.optional}>
                            <input type="number" min={0} placeholder="1" className="brutal-input text-xs font-mono" value={form.data.sort_order} onChange={(e) => form.setData('sort_order', Number(e.target.value))} />
                        </FormField>
                    </div>

                    <div className="p-2.5 border-2 border-border-hard bg-brand-tint/60 text-[11px] font-mono text-ink">
                        <strong className="text-brand-blue">{isId ? 'Auto-Format Aktif:' : 'Auto-Formatting Active:'}</strong>{' '}
                        {isId
                            ? 'Gunakan *tebal* atau **tebal**, _miring_, __garis bawah__, ~~coret~~, ==sorot==, `kode`, [teks](url), - daftar poin, 1. daftar bernomor, atau > kutipan pada ringkasan, problem, arsitektur, tantangan, & uraian.'
                            : 'Use *bold* or **bold**, _italic_, __underline__, ~~strike~~, ==highlight==, `code`, [label](url), - bullet list, 1. numbered list, or > quote in summary, problem, architecture, challenges & body.'}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <FormField label="Summary (EN)" required requiredLabel={t.required} valueLength={form.data.summary_en.length} maxLength={500} error={clientErrors.summary_en || form.errors.summary_en}>
                            <textarea name="summary_en" rows={3} maxLength={500} placeholder="Concise technical summary of the project..." className="brutal-input text-xs" value={form.data.summary_en} onChange={(e) => form.setData('summary_en', e.target.value)} />
                        </FormField>
                        <FormField label="Summary (ID)" required requiredLabel={t.required} valueLength={form.data.summary_id.length} maxLength={500} error={clientErrors.summary_id || form.errors.summary_id}>
                            <textarea name="summary_id" rows={3} maxLength={500} placeholder="Ringkasan teknis proyek dalam Bahasa Indonesia..." className="brutal-input text-xs" value={form.data.summary_id} onChange={(e) => form.setData('summary_id', e.target.value)} />
                        </FormField>
                        <FormField label="Problem Statement (EN)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="What bottleneck or user problem did this solve?" className="brutal-input text-xs" value={form.data.problem_en} onChange={(e) => form.setData('problem_en', e.target.value)} />
                        </FormField>
                        <FormField label="Problem Statement (ID)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Masalah bisnis atau teknis apa yang diselesaikan proyek ini?" className="brutal-input text-xs" value={form.data.problem_id} onChange={(e) => form.setData('problem_id', e.target.value)} />
                        </FormField>
                        <FormField label="Architecture (EN)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Key system architecture, data pipeline, or deployment choices..." className="brutal-input text-xs" value={form.data.architecture_en} onChange={(e) => form.setData('architecture_en', e.target.value)} />
                        </FormField>
                        <FormField label="Architecture (ID)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Arsitektur sistem, alur data, atau pilihan deployment utama..." className="brutal-input text-xs" value={form.data.architecture_id} onChange={(e) => form.setData('architecture_id', e.target.value)} />
                        </FormField>
                        <FormField label="Challenges & Trade-offs (EN)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Engineering trade-offs, latency limits, or scaling challenges..." className="brutal-input text-xs" value={form.data.challenges_en} onChange={(e) => form.setData('challenges_en', e.target.value)} />
                        </FormField>
                        <FormField label="Tantangan & Trade-offs (ID)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Tantangan teknis dan keputusan rekayasa selama pengembangan..." className="brutal-input text-xs" value={form.data.challenges_id} onChange={(e) => form.setData('challenges_id', e.target.value)} />
                        </FormField>
                    </div>

                    <div className="pt-3 border-t-2 border-border-hard space-y-4">
                        <SkillPickerWithQuickAdd
                            selectedIds={form.data.skill_ids}
                            skills={skills}
                            skillCategories={skillCategories}
                            adminPrefix={prefix}
                            locale={locale}
                            label="Tech Stack"
                            onChange={(ids) => form.setData('skill_ids', ids)}
                        />
                        <MetricsRepeater
                            label={isId ? 'Metrik Dampak (Impact Metrics)' : 'Quantifiable Impact Metrics'}
                            items={form.data.impact_metrics_json}
                            addLabel={isId ? 'Tambah Metrik' : 'Add Metric'}
                            onChange={(next) => form.setData('impact_metrics_json', next)}
                        />
                        <ProjectLinksRepeater
                            label={isId ? 'Tautan Proyek (GitHub / Demo / Play Store / Docs)' : 'Project Links (GitHub / Live Demo / Play Store / Docs)'}
                            items={form.data.links}
                            addLabel={isId ? 'Tambah Tautan' : 'Add Link'}
                            onChange={(next) => form.setData('links', next)}
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t-2 border-border-hard">
                        <FormField label="Video Demo Embed URL" optionalLabel={t.optional}>
                            <input type="url" placeholder="https://www.youtube.com/embed/..." className="brutal-input text-xs font-mono" value={form.data.video_embed_url} onChange={(e) => form.setData('video_embed_url', e.target.value)} />
                        </FormField>
                        <FormField label="Live Preview Embed URL" optionalLabel={t.optional}>
                            <input type="url" placeholder="https://demo.anggimaulana.my.id" className="brutal-input text-xs font-mono" value={form.data.live_embed_url} onChange={(e) => form.setData('live_embed_url', e.target.value)} />
                        </FormField>
                        <FormField label="Extended Case Study Body (EN / HTML)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Optional detailed technical walkthrough or architecture notes..." className="brutal-input text-xs" value={form.data.body_en} onChange={(e) => form.setData('body_en', e.target.value)} />
                        </FormField>
                        <FormField label="Uraian Studi Kasus Lengkap (ID / HTML)" optionalLabel={t.optional}>
                            <textarea rows={2} placeholder="Opsional: uraian teknis mendalam untuk halaman detail proyek..." className="brutal-input text-xs" value={form.data.body_id} onChange={(e) => form.setData('body_id', e.target.value)} />
                        </FormField>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                        <label className="flex items-center gap-2 text-xs font-bold">
                            <input type="checkbox" checked={form.data.is_featured} onChange={(e) => form.setData('is_featured', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                            Featured on Homepage
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold">
                            <input type="checkbox" checked={form.data.is_published} onChange={(e) => form.setData('is_published', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                            Published
                        </label>
                    </div>

                    <div className="flex justify-end gap-2 pt-3 border-t-2 border-border-hard">
                        <button type="submit" disabled={form.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">
                            {form.processing ? t.saving : t.save}
                        </button>
                    </div>
                </form>
            </BrutalModal>

            {/* Dynamic Project Categories CRUD Modal */}
            <BrutalModal
                open={catModalOpen}
                onClose={() => setCatModalOpen(false)}
                isDirty={catForm.isDirty}
                locale={locale}
                title={isId ? 'Kelola Kategori Proyek' : 'Manage Project Categories'}
                maxWidth="max-w-2xl"
            >
                <div className="space-y-5">
                    <form onSubmit={submitCategory} noValidate className="p-4 border-2 border-border-hard bg-surface-alt space-y-3">
                        <p className="font-mono text-xs font-bold uppercase text-brand-blue">
                            {editingCat ? `${t.edit}: ${editingCat.name_en}` : isId ? 'Tambah Kategori Baru' : 'Add New Category'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Name (EN)" required requiredLabel={t.required} valueLength={catForm.data.name_en.length} maxLength={80} error={catErrors.name_en}>
                                <input name="name_en" maxLength={80} placeholder="e.g. AI & Machine Learning" className="brutal-input text-xs" value={catForm.data.name_en} onChange={(e) => catForm.setData('name_en', e.target.value)} />
                            </FormField>
                            <FormField label="Name (ID)" required requiredLabel={t.required} valueLength={catForm.data.name_id.length} maxLength={80} error={catErrors.name_id}>
                                <input name="name_id" maxLength={80} placeholder="Contoh: AI & Machine Learning" className="brutal-input text-xs" value={catForm.data.name_id} onChange={(e) => catForm.setData('name_id', e.target.value)} />
                            </FormField>
                            <FormField label="Slug" optionalLabel={t.optional} error={catErrors.slug}>
                                <input name="slug" maxLength={100} placeholder="ai-machine-learning (auto)" className="brutal-input text-xs font-mono" value={catForm.data.slug} onChange={(e) => catForm.setData('slug', e.target.value)} />
                            </FormField>
                            <FormField label="Sort Order" optionalLabel={t.optional}>
                                <input type="number" min={0} placeholder="1" className="brutal-input text-xs font-mono" value={catForm.data.sort_order} onChange={(e) => catForm.setData('sort_order', Number(e.target.value))} />
                            </FormField>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                            {editingCat && (
                                <button type="button" onClick={() => { setEditingCat(null); catForm.reset(); }} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">
                                    {t.cancel}
                                </button>
                            )}
                            <button type="submit" disabled={catForm.processing} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                {catForm.processing ? t.saving : t.save}
                            </button>
                        </div>
                    </form>

                    <div className="border-2 border-border-hard divide-y-2 divide-border-hard">
                        {categories.map((c, idx) => (
                            <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-surface">
                                <div className="min-w-0">
                                    <p className="font-bold truncate">
                                        <span className="font-mono text-brand-blue mr-2">{String(idx + 1).padStart(2, '0')}</span>
                                        {c.name_en} / {c.name_id}
                                    </p>
                                    <p className="font-mono text-[11px] text-ink-muted">/{c.slug} | {c.projects_count ?? 0} projects</p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditingCat(c);
                                            catForm.setData({
                                                name_en: c.name_en,
                                                name_id: c.name_id,
                                                slug: c.slug,
                                                description_en: c.description_en || '',
                                                description_id: c.description_id || '',
                                                sort_order: c.sort_order,
                                                is_active: c.is_active,
                                            });
                                        }}
                                        className="brutal-btn bg-surface-alt text-ink p-1.5"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteTarget({ url: `/${prefix}/projects/categories/${c.id}`, name: c.name_en })}
                                        className="brutal-btn bg-red-700 text-white p-1.5"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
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
