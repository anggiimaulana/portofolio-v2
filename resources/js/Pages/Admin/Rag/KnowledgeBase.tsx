import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { CheckSquare, Database, Eye, Loader2, Play, Plus, RefreshCw, Trash2, UploadCloud, X } from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalConfirmModal, BrutalModal, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps } from '@/types';

interface KbSourceRow {
    id: number;
    source_type: string;
    title: string;
    category: string;
    public_url?: string | null;
    status: 'staging' | 'training' | 'trained' | 'failed' | 'disabled';
    version: number;
    chunks_count: number;
    last_trained_at?: string | null;
    last_error?: string | null;
}

interface KbProps {
    sources: Paginated<KbSourceRow>;
    categories: string[];
    stats: {
        total: number;
        trained: number;
        staging: number;
        auto_cms: number;
        manual: number;
        total_chunks: number;
        vector_embedded: number;
    };
    filters: { q: string; source_type: string; status: string; category: string; sort: string; per_page: number };
}

export default function RagKnowledgeBase({ sources, categories, stats, filters }: KbProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkTraining, setBulkTraining] = useState(false);
    const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const [addOpen, setAddOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{ id: number; title: string } | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [chunksModal, setChunksModal] = useState<{ title: string; chunks: { id: number; chunk_index: number; content: string; token_estimate: number; embedding_dim: number }[] } | null>(null);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/knowledge-base`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    useEffect(() => {
        // Keep only IDs still present on the current page
        const validIds = new Set(sources.data.map((s) => s.id));
        setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    }, [sources.data]);

    const form = useForm({
        title: '',
        category: 'Custom Knowledge',
        public_url: '',
        raw_content: '',
        document: null as File | null,
    });

    const allPageIds = sources.data.map((s) => s.id);
    const allSelected = allPageIds.length > 0 && allPageIds.every((id) => selectedIds.includes(id));

    const toggleSelectAll = () => {
        if (allSelected) {
            setSelectedIds([]);
        } else {
            setSelectedIds(allPageIds);
        }
    };

    const toggleRow = (id: number) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const trainSelected = () => {
        if (selectedIds.length === 0) return;
        setBulkTraining(true);
        router.post(
            `/${prefix}/knowledge-base/train-selected`,
            { source_ids: selectedIds },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBulkTraining(false);
                    setSelectedIds([]);
                },
            },
        );
    };

    const deleteSelected = () => {
        if (selectedIds.length === 0) return;
        setBulkDeleting(true);
        router.post(
            `/${prefix}/knowledge-base/delete-selected`,
            { source_ids: selectedIds },
            {
                preserveScroll: true,
                onFinish: () => {
                    setBulkDeleting(false);
                    setBulkDeleteConfirm(false);
                    setSelectedIds([]);
                },
            },
        );
    };

    const inspectChunks = async (src: KbSourceRow) => {
        const resp = await fetch(`/${prefix}/knowledge-base/${src.id}/chunks`, { headers: { Accept: 'application/json' } });
        if (resp.ok) {
            const d = await resp.json();
            setChunksModal({ title: src.title, chunks: d.chunks || [] });
        }
    };

    const activeFilterCount = [
        filters.source_type,
        filters.status,
        filters.category,
        filters.sort !== 'latest' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <AdminLayout title="RAG Knowledge Base">
            <Head title="RAG Knowledge Base" />
            <div className="space-y-5">
                {/* Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Total Sources</span><p className="font-display font-bold text-2xl">{stats.total}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Trained</span><p className="font-display font-bold text-2xl text-emerald-600">{stats.trained}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Staging (Ready)</span><p className="font-display font-bold text-2xl text-amber-500">{stats.staging}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Auto CMS</span><p className="font-display font-bold text-2xl text-brand-blue">{stats.auto_cms}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Total Chunks</span><p className="font-display font-bold text-2xl">{stats.total_chunks}</p></BrutalCard>
                    <BrutalCard className="p-4"><span className="font-mono text-[10px] uppercase text-ink-muted">Vector Embedded</span><p className="font-display font-bold text-2xl text-brand-blue">{stats.vector_embedded}</p></BrutalCard>
                </div>

                {/* Action Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setAddOpen(true)} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                            <Plus className="w-4 h-4" />
                            <span>{isId ? 'Tambah Dokumen (.md/.pdf) atau Teks' : 'Upload .md / .pdf or Add Manual Text'}</span>
                        </button>
                        <button
                            type="button"
                            disabled={stats.staging === 0}
                            onClick={() => router.post(`/${prefix}/knowledge-base/train-staging`)}
                            className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs disabled:opacity-50"
                        >
                            <Play className="w-4 h-4" />
                            <span>Latih Semua Staging ({stats.staging})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => router.post(`/${prefix}/knowledge-base/sync-cms`)}
                            className="brutal-btn bg-surface text-ink px-4 py-2 text-xs"
                        >
                            <RefreshCw className="w-4 h-4 text-brand-blue" />
                            <span>Sync &amp; Train All CMS Content</span>
                        </button>
                    </div>
                </div>

                {/* Multi-Select Bulk Action Bar */}
                {selectedIds.length > 0 && (
                    <BrutalCard className="p-3.5 bg-brand-tint/60 flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-ink">
                            <CheckSquare className="w-4 h-4 text-brand-blue" />
                            <span>
                                {isId
                                    ? `${selectedIds.length} sumber pengetahuan terpilih`
                                    : `${selectedIds.length} knowledge sources selected`}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={bulkTraining}
                                onClick={trainSelected}
                                className="brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 text-xs disabled:opacity-50"
                            >
                                {bulkTraining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                                <span>{isId ? `Latih Terpilih (${selectedIds.length})` : `Train Selected (${selectedIds.length})`}</span>
                            </button>
                            <button
                                type="button"
                                disabled={bulkTraining || bulkDeleting}
                                onClick={() => setBulkDeleteConfirm(true)}
                                className="brutal-btn bg-red-700 hover:bg-red-800 text-white px-3.5 py-1.5 text-xs disabled:opacity-50"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isId ? `Hapus Terpilih (${selectedIds.length})` : `Delete Selected (${selectedIds.length})`}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedIds([])}
                                className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs"
                            >
                                <X className="w-3.5 h-3.5" />
                                <span>{isId ? 'Batal Pilih' : 'Clear'}</span>
                            </button>
                        </div>
                    </BrutalCard>
                )}

                {/* Unified Filter Toolbar */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari judul, kategori, atau isi dokumen...' : 'Search knowledge title, category, or content...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    selects={[
                        {
                            key: 'source_type',
                            value: filters.source_type,
                            label: 'Origin',
                            onChange: (source_type) => navigate({ source_type }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Sumber' : 'All Origin' },
                                { value: 'auto_cms', label: 'Auto CMS' },
                                { value: 'manual_markdown', label: 'Manual Markdown' },
                                { value: 'manual_text', label: 'Manual Text' },
                                { value: 'manual_pdf', label: 'Manual PDF' },
                            ],
                        },
                        {
                            key: 'status',
                            value: filters.status,
                            label: 'Status',
                            onChange: (status) => navigate({ status }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Status' : 'All Status' },
                                { value: 'staging', label: 'Staging (Siap Latih)' },
                                { value: 'trained', label: 'Trained' },
                                { value: 'failed', label: 'Failed' },
                            ],
                        },
                        {
                            key: 'category',
                            value: filters.category,
                            label: 'Category',
                            onChange: (category) => navigate({ category }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                                ...categories.map((c) => ({ value: c, label: c })),
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'chunks', label: isId ? 'Urut: Chunk Terbanyak' : 'Sort: Most Chunks' },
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
                />

                {/* Numbered Multi-Select Table */}
                {isLoading ? (
                    <DataTableSkeleton rows={8} cols={7} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[860px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-10 text-center">
                                            <input
                                                type="checkbox"
                                                checked={allSelected}
                                                onChange={toggleSelectAll}
                                                aria-label="Select all rows"
                                                className="w-4 h-4 accent-white cursor-pointer"
                                            />
                                        </th>
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">Knowledge Source</th>
                                        <th className="px-3 py-3">Origin / Category</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Chunks / Ver</th>
                                        <th className="px-3 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {sources.data.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="p-8 text-center font-mono text-xs text-ink-muted">
                                                {isId ? 'Tidak ada dokumen Knowledge Base yang sesuai filter.' : 'No Knowledge Base sources matched.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        sources.data.map((src, idx) => {
                                            const checked = selectedIds.includes(src.id);
                                            return (
                                                <tr
                                                    key={src.id}
                                                    className={`border-b-2 border-border-hard text-xs hover:bg-surface-alt/70 ${checked ? 'bg-brand-tint/40' : ''}`}
                                                >
                                                    <td className="px-3 py-2.5 text-center">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleRow(src.id)}
                                                            aria-label={`Select ${src.title}`}
                                                            className="w-4 h-4 accent-brand-blue cursor-pointer"
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String((sources.current_page - 1) * sources.per_page + idx + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <p className="font-display font-bold text-sm">{src.title}</p>
                                                        {src.last_error && <p className="text-[11px] font-mono text-red-600">{src.last_error}</p>}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono">
                                                        <BrutalBadge variant={src.source_type === 'auto_cms' ? 'sky' : 'neutral'}>{src.source_type}</BrutalBadge>
                                                        <span className="ml-2 text-ink-muted">{src.category}</span>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={src.status === 'trained' ? 'success' : src.status === 'staging' ? 'warning' : 'danger'}>
                                                            {src.status === 'staging' ? 'STAGING / SIAP LATIH' : src.status}
                                                        </BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono font-bold">{src.chunks_count} chunks (v{src.version})</td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => router.post(`/${prefix}/knowledge-base/${src.id}/train`)}
                                                                className="brutal-btn bg-emerald-600 text-white px-2.5 py-1 text-xs"
                                                                title="Train / Re-embed"
                                                            >
                                                                <Play className="w-3.5 h-3.5" />
                                                                <span>Latih</span>
                                                            </button>
                                                            <button type="button" onClick={() => inspectChunks(src)} className="brutal-btn bg-surface p-1.5" title="Inspect Chunks"><Eye className="w-3.5 h-3.5 text-brand-blue" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ id: src.id, title: src.title })} className="brutal-btn bg-red-700 text-white p-1.5" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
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

                <BrutalPagination paginated={sources} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            {/* Upload / Manual Text Modal */}
            <BrutalModal open={addOpen} onClose={() => setAddOpen(false)} isDirty={form.isDirty} title="Add Manual Knowledge Base Source">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        form.post(`/${prefix}/knowledge-base`, { forceFormData: true, onSuccess: () => { form.reset(); setAddOpen(false); } });
                    }}
                    className="space-y-4"
                >
                    <p className="text-xs font-mono p-2.5 bg-amber-100 dark:bg-amber-950/70 border-2 border-border-hard">
                        Dokumen manual masuk ke status <strong>Staging / Siap Latih</strong>. Centang satu atau banyak dokumen lalu klik <strong>Latih Terpilih</strong> untuk mengindeks ke Vector DB.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input required className="brutal-input" placeholder="Document Title (e.g. Rate Card & Availability)" value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
                        <input required className="brutal-input" placeholder="Category (e.g. Research, Rates, Bio)" value={form.data.category} onChange={(e) => form.setData('category', e.target.value)} />
                    </div>
                    <input className="brutal-input font-mono text-xs" placeholder="Optional Reference URL (e.g. /projects/citra-ai)" value={form.data.public_url} onChange={(e) => form.setData('public_url', e.target.value)} />
                    <div>
                        <label className="block font-mono text-xs font-bold uppercase mb-1 inline-flex items-center gap-1.5">
                            <UploadCloud className="w-4 h-4 text-brand-blue" /> Upload .md / .txt / .pdf (Optional)
                        </label>
                        <input type="file" accept=".md,.txt,.pdf" onChange={(e) => form.setData('document', e.target.files?.[0] || null)} className="brutal-input text-xs" />
                    </div>
                    <div>
                        <label className="block font-mono text-xs font-bold uppercase mb-1">Or Type / Paste Markdown Text Directly</label>
                        <textarea rows={6} className="brutal-input font-mono text-xs" placeholder="# Additional context about Anggi Maulana..." value={form.data.raw_content} onChange={(e) => form.setData('raw_content', e.target.value)} />
                    </div>
                    <button type="submit" disabled={form.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs">
                        <Database className="w-4 h-4" /> Save to Staging (Siap Latih)
                    </button>
                </form>
            </BrutalModal>

            {/* Chunk Preview Modal */}
            <BrutalModal open={Boolean(chunksModal)} onClose={() => setChunksModal(null)} title={`Indexed Chunks: ${chunksModal?.title || ''}`} maxWidth="max-w-3xl">
                <div className="space-y-3">
                    {chunksModal?.chunks.map((c) => (
                        <div key={c.id} className="p-3.5 border-2 border-border-hard bg-surface-alt space-y-1.5">
                            <div className="flex justify-between font-mono text-[11px] font-bold text-brand-blue">
                                <span>CHUNK #{c.chunk_index + 1}</span>
                                <span>~{c.token_estimate} tokens | Vector Dim: {c.embedding_dim || 'BM25 Hybrid'}</span>
                            </div>
                            <p className="text-xs whitespace-pre-wrap leading-relaxed text-ink">{c.content}</p>
                        </div>
                    ))}
                </div>
            </BrutalModal>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title="Confirm Knowledge Source Deletion"
                message={`Hapus sumber Knowledge Base "${deleteTarget?.title || ''}" beserta seluruh chunk vektornya?`}
                confirmLabel="Yes, Delete Source"
                cancelLabel="Cancel"
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(`/${prefix}/knowledge-base/${deleteTarget.id}`, {
                        preserveScroll: true,
                        onFinish: () => {
                            setDeleting(false);
                            setDeleteTarget(null);
                        },
                    });
                }}
            />

            <BrutalConfirmModal
                open={bulkDeleteConfirm}
                variant="danger"
                title={isId ? 'Hapus Dokumen Terpilih' : 'Delete Selected Sources'}
                message={
                    isId
                        ? `Hapus ${selectedIds.length} dokumen Knowledge Base terpilih beserta seluruh chunk vektornya?`
                        : `Delete ${selectedIds.length} selected Knowledge Base sources and all their vector chunks?`
                }
                confirmLabel={isId ? `Ya, Hapus (${selectedIds.length})` : `Yes, Delete (${selectedIds.length})`}
                cancelLabel={isId ? 'Batal' : 'Cancel'}
                loading={bulkDeleting}
                onCancel={() => setBulkDeleteConfirm(false)}
                onConfirm={deleteSelected}
            />
        </AdminLayout>
    );
}
