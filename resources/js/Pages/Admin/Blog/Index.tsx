import React, { useEffect, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    CalendarClock,
    Download,
    Edit3,
    ExternalLink,
    FolderPlus,
    Globe,
    Plus,
    Radio,
    RefreshCw,
    Trash2,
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
import { BulkGenerateScheduleModal } from '@/components/blog/BulkGenerateScheduleModal';
import { StrategyAndAnalyzerModal } from '@/components/blog/StrategyAndAnalyzerModal';
import { adminText } from '@/lib/adminI18n';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import { formatWibDateTime } from '@/lib/seo';
import { validateSchema } from '@/lib/validation';
import type { BlogBatch, BlogCrawlLog, BlogKeyword, BlogPost, Paginated, SharedPageProps } from '@/types';

interface BlogCat {
    id: number;
    name_en: string;
    name_id: string;
    slug: string;
    description_en?: string;
    description_id?: string;
    meta_title_en?: string;
    meta_title_id?: string;
    meta_description_en?: string;
    meta_description_id?: string;
    canonical_url?: string;
    og_image?: string;
    is_active?: boolean;
    posts_count: number;
}

interface AdminBlogProps {
    posts: Paginated<BlogPost>;
    categories: BlogCat[];
    batches?: BlogBatch[];
    keywords?: BlogKeyword[];
    crawlLogs?: BlogCrawlLog[];
    gscConfigured?: boolean;
    tonePresets?: string[];
    stats: {
        total: number;
        published: number;
        scheduled: number;
        generating?: number;
        draft: number;
        failed?: number;
        avg_seo: number;
    };
    filters: { q: string; status: string; funnel?: string; category_id: string; seo_grade: string; sort: string; per_page: number };
}

export default function AdminBlogIndex({
    posts,
    categories,
    batches = [],
    keywords = [],
    crawlLogs = [],
    gscConfigured = false,
    tonePresets = ['profesional', 'kasual', 'persuasif', 'edukatif', 'friendly'],
    stats,
    filters,
}: AdminBlogProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const t = adminText(locale);
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [catModal, setCatModal] = useState(false);
    const [batchModal, setBatchModal] = useState(false);
    const [strategyModal, setStrategyModal] = useState(false);
    const [editingCat, setEditingCat] = useState<BlogCat | null>(null);
    const [catErrors, setCatErrors] = useState<Record<string, string>>({});
    const [pingNotice, setPingNotice] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ url: string; name: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/blog`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const catForm = useForm({
        name_en: '',
        name_id: '',
        slug: '',
        description_en: '',
        description_id: '',
        meta_title_en: '',
        meta_title_id: '',
        meta_description_en: '',
        meta_description_id: '',
        canonical_url: '',
        og_image: '',
        is_active: true,
    });

    const pingPost = async (id: number) => {
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        const resp = await fetch(`/${prefix}/blog/${id}/ping`, {
            method: 'POST',
            headers: { 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
        });
        const d = await resp.json();
        setPingNotice(d.message || JSON.stringify(d.results || d));
        router.reload({ only: ['posts'] });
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

    return (
        <AdminLayout title={t.nav.blog}>
            <Head title={t.nav.blog} />
            <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Total</span><p className="font-display font-bold text-2xl">{stats.total}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Published</span><p className="font-display font-bold text-2xl text-emerald-600">{stats.published}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Scheduled</span><p className="font-display font-bold text-2xl text-brand-blue">{stats.scheduled}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Generating</span><p className="font-display font-bold text-2xl text-sky-600">{stats.generating ?? 0}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Draft / Fail</span><p className="font-display font-bold text-2xl text-amber-500">{stats.draft} / {stats.failed ?? 0}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[11px] uppercase text-ink-muted">Avg SEO</span><p className="font-display font-bold text-2xl text-brand-blue">{stats.avg_seo}/100</p></BrutalCard>
                </div>

                {pingNotice && (
                    <BrutalCard className="p-3 bg-brand-tint text-ink flex items-center justify-between gap-3 text-xs font-mono">
                        <span>{pingNotice}</span>
                        <button type="button" onClick={() => setPingNotice(null)} className="brutal-btn bg-surface text-ink px-2 py-0.5 text-[11px]">OK</button>
                    </BrutalCard>
                )}

                {batches.length > 0 && (
                    <BrutalCard className="p-4 space-y-2 bg-surface-alt">
                        <div className="flex items-center justify-between">
                            <h2 className="font-mono text-xs font-bold uppercase text-brand-blue">Antrean Drip Batch Terbaru</h2>
                            <a href={`/${prefix}/blog/export/csv`} className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]">
                                <Download className="w-3.5 h-3.5" /> Export All CSV
                            </a>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {batches.slice(0, 4).map((b) => (
                                <div key={b.id} className="p-2.5 border-2 border-border-hard bg-surface flex items-center justify-between gap-2 text-xs">
                                    <div className="min-w-0">
                                        <strong className="font-mono">Batch #{b.id} [{b.funnel.toUpperCase()}]</strong>
                                        <span className="ml-2 font-mono text-[11px] text-ink-muted">
                                            {b.completed_articles}/{b.total_articles} selesai · {b.cadence} ({b.publish_time_wib} WIB)
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <BrutalBadge variant={b.status === 'completed' ? 'success' : b.status === 'failed' ? 'danger' : 'blue'}>{b.status}</BrutalBadge>
                                        {b.completed_articles + b.failed_articles < b.total_articles && (
                                            <button
                                                type="button"
                                                onClick={() => router.post(`/${prefix}/blog/batches/${b.id}/compose-now`, {}, { preserveScroll: true })}
                                                className="brutal-btn bg-brand-blue text-white px-2 py-1 text-[10px]"
                                            >
                                                Compose Now
                                            </button>
                                        )}
                                        <a href={`/${prefix}/blog/batches/${b.id}/export?format=markdown`} className="brutal-btn bg-surface-alt text-ink px-2 py-1 text-[10px]">
                                            ZIP
                                        </a>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </BrutalCard>
                )}

                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari judul atau slug artikel...' : 'Search article title or slug...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={filters.category_id}
                    onTabChange={(category_id) => navigate({ category_id }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                        ...categories.map((c) => ({ value: String(c.id), label: isId ? c.name_id : c.name_en, count: c.posts_count })),
                    ]}
                    selects={[
                        {
                            key: 'status',
                            value: filters.status,
                            label: 'Status',
                            onChange: (status) => navigate({ status }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Status' : 'All Status' },
                                { value: 'published', label: 'Published' },
                                { value: 'scheduled', label: 'Scheduled' },
                                { value: 'generating', label: 'Generating' },
                                { value: 'draft', label: 'Draft' },
                                { value: 'failed', label: 'Failed' },
                            ],
                        },
                        {
                            key: 'funnel',
                            value: filters.funnel || '',
                            label: 'Funnel',
                            onChange: (funnel) => navigate({ funnel }, true),
                            options: [
                                { value: '', label: 'All Funnels' },
                                { value: 'tofu', label: 'TOFU' },
                                { value: 'mofu', label: 'MOFU' },
                                { value: 'bofu', label: 'BOFU' },
                            ],
                        },
                        {
                            key: 'seo_grade',
                            value: filters.seo_grade,
                            label: 'SEO Score',
                            onChange: (seo_grade) => navigate({ seo_grade }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Skor SEO' : 'All SEO Scores' },
                                { value: 'good', label: 'Good (80+)' },
                                { value: 'warning', label: 'Needs Work (60-79)' },
                                { value: 'poor', label: 'Low (<60)' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'seo', label: isId ? 'Urut: SEO Tertinggi' : 'Sort: Highest SEO' },
                                { value: 'views', label: isId ? 'Urut: Terpopuler' : 'Sort: Most Viewed' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                            ],
                        },
                    ]}
                    perPage={filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={(per_page) => navigate({ per_page }, true)}
                    activeFilterCount={[filters.category_id, filters.status, filters.funnel, filters.seo_grade, filters.sort !== 'latest' ? filters.sort : ''].filter(Boolean).length}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    rightActions={
                        <>
                            <button type="button" onClick={() => setStrategyModal(true)} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs">
                                <Globe className="w-4 h-4 text-brand-blue" />
                                <span>Keywords &amp; Analyzer</span>
                            </button>
                            <button type="button" onClick={() => setBatchModal(true)} className="brutal-btn bg-amber-400 text-slate-950 px-3 py-2 text-xs">
                                <CalendarClock className="w-4 h-4" />
                                <span>Drip Batch</span>
                            </button>
                            <button type="button" onClick={() => { setEditingCat(null); catForm.reset(); setCatModal(true); }} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs">
                                <FolderPlus className="w-4 h-4 text-brand-blue" />
                                <span>{isId ? 'Kategori' : 'Categories'} ({categories.length})</span>
                            </button>
                            <Link href={`/${prefix}/blog/create`} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                <Plus className="w-4 h-4" />
                                <span>{isId ? 'Tulis Artikel' : 'Write Article'}</span>
                            </Link>
                        </>
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={6} cols={5} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[880px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">{isId ? 'Artikel & Kategori' : 'Article & Category'}</th>
                                        <th className="px-3 py-3">Status / Funnel</th>
                                        <th className="px-3 py-3">11-Check SEO</th>
                                        <th className="px-3 py-3">GSC Index</th>
                                        <th className="px-3 py-3">Words / Views</th>
                                        <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {posts.data.map((p, idx) => (
                                        <tr key={p.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                            <td className="px-3 py-3 font-mono font-bold text-brand-blue">
                                                {String((posts.current_page - 1) * posts.per_page + idx + 1).padStart(2, '0')}
                                            </td>
                                            <td className="px-3 py-3 max-w-[320px]">
                                                <Link href={`/${prefix}/blog/${p.id}/edit`} className="font-display font-bold text-sm hover:text-brand-blue block truncate" title={p.title_en}>
                                                    {isId ? p.title_id : p.title_en}
                                                </Link>
                                                <p className="font-mono text-[11px] text-ink-muted truncate">/blog/{p.slug} | {p.category?.name_en || 'Uncategorized'}</p>
                                                {p.scheduled_at && p.status === 'scheduled' && (
                                                    <p className="font-mono text-[10px] text-brand-blue">Tayang: {formatWibDateTime(p.scheduled_at)}</p>
                                                )}
                                                {p.generation_error && p.status === 'failed' && (
                                                    <p className="font-mono text-[10px] text-red-600 truncate" title={p.generation_error}>{p.generation_error}</p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 space-x-1">
                                                <BrutalBadge variant={p.status === 'published' ? 'success' : p.status === 'scheduled' ? 'blue' : p.status === 'failed' ? 'danger' : 'warning'}>{p.status}</BrutalBadge>
                                                {p.funnel && <BrutalBadge variant="sky">{p.funnel.toUpperCase()}</BrutalBadge>}
                                            </td>
                                            <td className="px-3 py-3">
                                                <BrutalBadge variant={p.seo_score >= 80 ? 'success' : p.seo_score >= 60 ? 'warning' : 'danger'}>
                                                    {p.seo_score}/100
                                                </BrutalBadge>
                                            </td>
                                            <td className="px-3 py-3 font-mono text-[11px]">
                                                <BrutalBadge variant={p.gsc_index_status === 'indexed' ? 'success' : p.gsc_index_status === 'not_indexed' ? 'danger' : 'neutral'}>
                                                    {p.gsc_index_status || 'unchecked'}
                                                </BrutalBadge>
                                            </td>
                                            <td className="px-3 py-3 font-mono">{p.word_count}w | {p.views_count}v</td>
                                            <td className="px-3 py-3 text-right">
                                                <div className="inline-flex gap-1.5">
                                                    {p.status === 'failed' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => router.post(`/${prefix}/blog/${p.id}/retry`, {}, { preserveScroll: true })}
                                                            className="brutal-btn bg-amber-400 text-slate-950 p-1.5"
                                                            title="Retry Generate"
                                                        >
                                                            <RefreshCw className="w-3.5 h-3.5" />
                                                        </button>
                                                    )}
                                                    {p.status === 'published' && (
                                                        <>
                                                            <a href={`/blog/${p.slug}`} target="_blank" rel="noreferrer" className="brutal-btn bg-surface p-1.5" title="View Live"><ExternalLink className="w-3.5 h-3.5 text-brand-blue" /></a>
                                                            <button type="button" onClick={() => pingPost(p.id)} className="brutal-btn bg-surface px-2 py-1 text-[10px] font-mono font-bold text-emerald-700 inline-flex items-center gap-1" title="Cek GSC / Kirim WebSub & IndexNow">
                                                                <Radio className="w-3.5 h-3.5" /> Cek/Kirim
                                                            </button>
                                                        </>
                                                    )}
                                                    <a href={`/${prefix}/blog/${p.id}/export?format=markdown`} className="brutal-btn bg-surface p-1.5" title="Download Markdown"><Download className="w-3.5 h-3.5" /></a>
                                                    <Link href={`/${prefix}/blog/${p.id}/edit`} className="brutal-btn bg-surface p-1.5" title={t.edit}><Edit3 className="w-3.5 h-3.5 text-brand-blue" /></Link>
                                                    <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/blog/${p.id}`, name: p.title_en })} className="brutal-btn bg-red-700 text-white p-1.5" title={t.delete}><Trash2 className="w-3.5 h-3.5" /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={posts} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            <BulkGenerateScheduleModal
                open={batchModal}
                onClose={() => setBatchModal(false)}
                adminPrefix={prefix}
                categories={categories}
                tonePresets={tonePresets}
                gscConfigured={gscConfigured}
            />

            <StrategyAndAnalyzerModal
                open={strategyModal}
                onClose={() => setStrategyModal(false)}
                adminPrefix={prefix}
                keywords={keywords}
                crawlLogs={crawlLogs}
            />

            <BrutalModal open={catModal} onClose={() => setCatModal(false)} isDirty={catForm.isDirty} locale={locale} maxWidth="max-w-3xl" title={isId ? 'Kategori Blog & Metadata SEO' : 'Blog Categories & SEO Metadata'}>
                <div className="space-y-4">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(catForm.data as unknown as Record<string, unknown>, {
                                name_en: { required: true, maxLength: 80, labelEn: 'Name (EN)', labelId: 'Nama (EN)' },
                                name_id: { required: true, maxLength: 80, labelEn: 'Name (ID)', labelId: 'Nama (ID)' },
                            }, isId);
                            setCatErrors(errs);
                            if (Object.keys(errs).length > 0) return;
                            const url = editingCat ? `/${prefix}/blog/categories/${editingCat.id}` : `/${prefix}/blog/categories`;
                            (editingCat ? catForm.put : catForm.post)(url, {
                                preserveScroll: true,
                                onSuccess: () => {
                                    setEditingCat(null);
                                    catForm.reset();
                                },
                            });
                        }}
                        noValidate
                        className="space-y-2.5 p-3 border-2 border-border-hard bg-surface-alt"
                    >
                        <p className="font-mono text-xs font-bold uppercase text-brand-blue">
                            {editingCat ? `${t.edit}: ${editingCat.name_en}` : isId ? 'Tambah Kategori Blog' : 'Create Blog Category'}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <FormField label="Name (EN)" required requiredLabel={t.required} error={catErrors.name_en}>
                                <input className="brutal-input text-xs" placeholder="e.g. AI Engineering" value={catForm.data.name_en} onChange={(e) => catForm.setData('name_en', e.target.value)} />
                            </FormField>
                            <FormField label="Name (ID)" required requiredLabel={t.required} error={catErrors.name_id}>
                                <input className="brutal-input text-xs" placeholder="Contoh: Rekayasa AI" value={catForm.data.name_id} onChange={(e) => catForm.setData('name_id', e.target.value)} />
                            </FormField>
                            <FormField label="Slug" optionalLabel={t.optional}>
                                <input className="brutal-input font-mono text-xs" placeholder="auto-from-name" value={catForm.data.slug} onChange={(e) => catForm.setData('slug', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <FormField label="Description (EN)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.description_en} onChange={(e) => catForm.setData('description_en', e.target.value)} />
                            </FormField>
                            <FormField label="Description (ID)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.description_id} onChange={(e) => catForm.setData('description_id', e.target.value)} />
                            </FormField>
                            <FormField label="Meta Title (EN)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.meta_title_en} onChange={(e) => catForm.setData('meta_title_en', e.target.value)} />
                            </FormField>
                            <FormField label="Meta Title (ID)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.meta_title_id} onChange={(e) => catForm.setData('meta_title_id', e.target.value)} />
                            </FormField>
                            <FormField label="Meta Description (EN)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.meta_description_en} onChange={(e) => catForm.setData('meta_description_en', e.target.value)} />
                            </FormField>
                            <FormField label="Meta Description (ID)" optionalLabel={t.optional}>
                                <input className="brutal-input text-xs" value={catForm.data.meta_description_id} onChange={(e) => catForm.setData('meta_description_id', e.target.value)} />
                            </FormField>
                            <FormField label="Canonical URL" optionalLabel={t.optional}>
                                <input className="brutal-input font-mono text-xs" placeholder="https://..." value={catForm.data.canonical_url} onChange={(e) => catForm.setData('canonical_url', e.target.value)} />
                            </FormField>
                            <FormField label="OG Image URL" optionalLabel={t.optional}>
                                <input className="brutal-input font-mono text-xs" placeholder="https://..." value={catForm.data.og_image} onChange={(e) => catForm.setData('og_image', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={catForm.data.is_active} onChange={(e) => catForm.setData('is_active', e.target.checked)} className="accent-brand-blue" />
                                <span>Active Category</span>
                            </label>
                            <div className="flex gap-2">
                                {editingCat && (
                                    <button type="button" onClick={() => { setEditingCat(null); catForm.reset(); }} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">{t.cancel}</button>
                                )}
                                <button type="submit" disabled={catForm.processing} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                    {editingCat ? t.save : t.addNew}
                                </button>
                            </div>
                        </div>
                    </form>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                        {categories.map((c) => (
                            <div key={c.id} className="p-3 border-2 border-border-hard flex items-center justify-between text-xs bg-surface">
                                <div className="min-w-0">
                                    <strong className="truncate block">{c.name_en} / {c.name_id} ({c.posts_count} posts)</strong>
                                    <span className="block font-mono text-[10px] text-ink-muted truncate">/{c.slug} · SEO Title: {c.meta_title_en || 'Auto'}</span>
                                </div>
                                <div className="flex gap-1.5 shrink-0">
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
                                                meta_title_en: c.meta_title_en || '',
                                                meta_title_id: c.meta_title_id || '',
                                                meta_description_en: c.meta_description_en || '',
                                                meta_description_id: c.meta_description_id || '',
                                                canonical_url: c.canonical_url || '',
                                                og_image: c.og_image || '',
                                                is_active: c.is_active ?? true,
                                            });
                                        }}
                                        className="brutal-btn bg-surface-alt text-ink p-1.5"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/blog/categories/${c.id}`, name: c.name_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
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
