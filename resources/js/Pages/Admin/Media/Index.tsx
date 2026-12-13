import React, { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import {
    Check,
    Copy,
    Download,
    Eye,
    FileText,
    Lock,
    Trash2,
    UploadCloud,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalConfirmModal, BrutalModal, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { MediaAsset, Paginated, SharedPageProps } from '@/types';

interface MediaProps {
    assets: Paginated<MediaAsset>;
    folders: string[];
    activeDisk: string;
    stats: { total_files: number; total_bytes: number; images_count: number; r2_count: number };
    filters: { q: string; folder: string; type: string; visibility: string; sort: string; view: 'grid' | 'table'; per_page: number };
}

function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MediaLibraryIndex({ assets, folders, activeDisk, stats, filters }: MediaProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [uploadFolder, setUploadFolder] = useState('uploads');
    const [uploadVis, setUploadVis] = useState<'public' | 'private'>('public');
    const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
    const [textPreview, setTextPreview] = useState<string>('');
    const [copiedId, setCopiedId] = useState<number | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [uploading, setUploading] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/media`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const handleUpload = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        setUploading(true);
        const fd = new FormData();
        Array.from(fileList).forEach((f) => fd.append('files[]', f));
        fd.append('folder', uploadFolder);
        fd.append('visibility', uploadVis);
        router.post(`/${prefix}/media/upload`, fd, {
            forceFormData: true,
            onFinish: () => setUploading(false),
        });
    };

    const copyUrl = (asset: MediaAsset) => {
        const target = asset.visibility === 'private' && asset.signed_url ? asset.signed_url : asset.url;
        const absolute = target.startsWith('http') ? target : `${window.location.origin}${target}`;
        navigator.clipboard?.writeText(absolute);
        setCopiedId(asset.id);
        window.setTimeout(() => setCopiedId(null), 1800);
    };

    const openPreview = async (asset: MediaAsset) => {
        setPreviewAsset(asset);
        setTextPreview('');
        if (['md', 'txt', 'json', 'csv', 'yaml', 'yml'].includes(asset.extension)) {
            const resp = await fetch(`/${prefix}/media/${asset.id}/preview-text`, { headers: { Accept: 'application/json' } });
            if (resp.ok) {
                const d = await resp.json();
                setTextPreview(d.content || '');
            }
        }
    };

    const activeFilterCount = [
        filters.type,
        filters.folder,
        filters.visibility,
        filters.sort !== 'latest' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <AdminLayout title={isId ? 'Pustaka Media' : 'Media Library'}>
            <Head title="Media Library" />
            <div className="space-y-5">
                {/* Stats & Upload Strip */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                        <BrutalCard className="p-4">
                            <p className="font-mono text-[11px] uppercase text-ink-muted">Active Storage</p>
                            <p className="font-display font-bold text-xl text-brand-blue mt-1">{activeDisk.toUpperCase()}</p>
                        </BrutalCard>
                        <BrutalCard className="p-4">
                            <p className="font-mono text-[11px] uppercase text-ink-muted">Total Files</p>
                            <p className="font-display font-bold text-xl mt-1">{stats.total_files}</p>
                        </BrutalCard>
                        <BrutalCard className="p-4">
                            <p className="font-mono text-[11px] uppercase text-ink-muted">Total Size</p>
                            <p className="font-display font-bold text-xl mt-1">{formatSize(stats.total_bytes)}</p>
                        </BrutalCard>
                        <BrutalCard className="p-4">
                            <p className="font-mono text-[11px] uppercase text-ink-muted">R2 Objects</p>
                            <p className="font-display font-bold text-xl mt-1">{stats.r2_count}</p>
                        </BrutalCard>
                    </div>

                    <BrutalCard className="lg:col-span-7 p-5 flex flex-col justify-between gap-3 bg-surface-alt">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2">
                                <UploadCloud className="w-5 h-5 text-brand-blue" />
                                <span>{isId ? 'Unggah Berkas Media' : 'Upload Media Assets'}</span>
                            </h2>
                            <div className="flex items-center gap-2">
                                <input
                                    value={uploadFolder}
                                    onChange={(e) => setUploadFolder(e.target.value)}
                                    className="brutal-input w-28 py-1 text-xs font-mono"
                                    placeholder="Folder (e.g. uploads)"
                                />
                                <select
                                    value={uploadVis}
                                    onChange={(e) => setUploadVis(e.target.value as 'public' | 'private')}
                                    className="brutal-input w-28 py-1 text-xs font-mono font-bold"
                                >
                                    <option value="public">Public CDN</option>
                                    <option value="private">Private Signed</option>
                                </select>
                            </div>
                        </div>
                        <label className="border-2 border-dashed border-brand-blue bg-surface p-5 text-center cursor-pointer hover:bg-brand-tint transition-colors">
                            <input
                                type="file"
                                multiple
                                className="hidden"
                                onChange={(e) => handleUpload(e.target.files)}
                                disabled={uploading}
                            />
                            <p className="font-display font-bold text-sm text-ink">
                                {uploading ? 'Uploading & Optimizing...' : 'Click to select images, PDFs, Markdown, or archives (max 25MB)'}
                            </p>
                            <p className="font-mono text-[11px] text-ink-muted mt-1">
                                Images are automatically optimized with EXIF metadata removed
                            </p>
                        </label>
                    </BrutalCard>
                </div>

                {/* Unified Filter Toolbar */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari nama berkas atau teks alt...' : 'Search filename or alt text...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    selects={[
                        {
                            key: 'type',
                            value: filters.type,
                            label: 'Type',
                            onChange: (type) => navigate({ type }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Tipe' : 'All Types' },
                                { value: 'image', label: 'Images' },
                                { value: 'pdf', label: 'PDFs' },
                                { value: 'doc', label: 'Markdown / Docs' },
                                { value: 'video', label: 'Video' },
                                { value: 'archive', label: 'Archives' },
                            ],
                        },
                        {
                            key: 'folder',
                            value: filters.folder,
                            label: 'Folder',
                            onChange: (folder) => navigate({ folder }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Folder' : 'All Folders' },
                                ...folders.map((f) => ({ value: f, label: f })),
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort || 'latest',
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'largest', label: isId ? 'Urut: Terbesar' : 'Sort: Largest' },
                                { value: 'name', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    viewMode={filters.view}
                    onViewModeChange={(view) => navigate({ view }, true)}
                    perPage={filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={(per_page) => navigate({ per_page }, true)}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                />

                {/* Grid or Numbered Table */}
                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={8} cols={6} /> : <GridCardsSkeleton count={6} cols={3} />
                ) : filters.view === 'table' ? (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[780px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">File</th>
                                        <th className="px-3 py-3">Folder / Disk</th>
                                        <th className="px-3 py-3">Size</th>
                                        <th className="px-3 py-3">Usages</th>
                                        <th className="px-3 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {assets.data.map((a, idx) => (
                                        <tr key={a.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                            <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                {String((assets.current_page - 1) * assets.per_page + idx + 1).padStart(2, '0')}
                                            </td>
                                            <td className="px-3 py-2.5 font-bold">
                                                {a.original_name}
                                                {a.visibility === 'private' && <BrutalBadge variant="warning" className="ml-2"><Lock className="w-3 h-3" />PRIVATE</BrutalBadge>}
                                            </td>
                                            <td className="px-3 py-2.5 font-mono">{a.folder} ({a.disk})</td>
                                            <td className="px-3 py-2.5 font-mono">{formatSize(a.size_bytes)}</td>
                                            <td className="px-3 py-2.5 font-mono">
                                                {(a.usages || []).length > 0 ? a.usages!.map((u) => `${u.module}(${u.count})`).join(', ') : 'Unused'}
                                            </td>
                                            <td className="px-3 py-2.5 text-right">
                                                <div className="inline-flex gap-1.5">
                                                    <button type="button" onClick={() => openPreview(a)} className="brutal-btn bg-surface p-1.5" title="Preview"><Eye className="w-3.5 h-3.5 text-brand-blue" /></button>
                                                    <button type="button" onClick={() => copyUrl(a)} className="brutal-btn bg-surface p-1.5" title="Copy Link">{copiedId === a.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-blue" />}</button>
                                                    <a href={`/${prefix}/media/${a.id}/download`} className="brutal-btn bg-surface p-1.5" title="Download"><Download className="w-3.5 h-3.5 text-brand-blue" /></a>
                                                    <button type="button" onClick={() => setDeleteTarget(a)} className="brutal-btn bg-red-700 text-white p-1.5" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                ) : (
                    <div className="centered-grid-6 cg-gap-4">
                        {assets.data.map((a) => (
                            <BrutalCard key={a.id} hover className="flex flex-col overflow-hidden">
                                <button type="button" onClick={() => openPreview(a)} className="aspect-square bg-surface-alt border-b-2 border-border-hard flex items-center justify-center overflow-hidden cursor-pointer relative">
                                    {a.mime_type.startsWith('image/') ? (
                                        <img src={a.visibility === 'private' ? a.signed_url || a.url : a.url} alt={a.original_name} loading="lazy" className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="text-center p-2">
                                            <FileText className="w-8 h-8 text-brand-blue mx-auto" />
                                            <span className="font-mono text-xs font-bold uppercase block mt-1">.{a.extension}</span>
                                        </div>
                                    )}
                                    {a.visibility === 'private' && (
                                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 bg-amber-500 text-slate-950 font-mono text-[9px] font-bold">PRIVATE</span>
                                    )}
                                </button>
                                <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                                    <div>
                                        <p className="font-bold text-xs truncate" title={a.original_name}>{a.original_name}</p>
                                        <p className="font-mono text-[10px] text-ink-muted">{formatSize(a.size_bytes)} | {a.extension.toUpperCase()}</p>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button type="button" onClick={() => openPreview(a)} className="brutal-btn flex-1 bg-surface py-1 text-[10px]" title="Preview"><Eye className="w-3 h-3" /></button>
                                        <button type="button" onClick={() => copyUrl(a)} className="brutal-btn flex-1 bg-surface py-1 text-[10px]" title="Copy URL">{copiedId === a.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}</button>
                                        <a href={`/${prefix}/media/${a.id}/download`} className="brutal-btn flex-1 bg-surface py-1 text-[10px]" title="Download"><Download className="w-3 h-3" /></a>
                                    </div>
                                </div>
                            </BrutalCard>
                        ))}
                    </div>
                )}

                <BrutalPagination paginated={assets} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            {/* Rich Preview Modal */}
            <BrutalModal open={Boolean(previewAsset)} onClose={() => setPreviewAsset(null)} title={previewAsset?.original_name || 'Media Preview'} maxWidth="max-w-3xl">
                {previewAsset && (
                    <div className="space-y-4">
                        {previewAsset.mime_type.startsWith('image/') && (
                            <img src={previewAsset.visibility === 'private' ? previewAsset.signed_url || previewAsset.url : previewAsset.url} alt={previewAsset.original_name} className="w-full max-h-[50vh] object-contain border-2 border-border-hard bg-surface-alt" />
                        )}
                        {previewAsset.extension === 'pdf' && (
                            <iframe src={previewAsset.visibility === 'private' ? previewAsset.signed_url || previewAsset.url : previewAsset.url} title={previewAsset.original_name} className="w-full h-[55vh] border-2 border-border-hard" />
                        )}
                        {textPreview && (
                            <pre className="p-4 bg-slate-950 text-slate-100 font-mono text-xs overflow-auto max-h-[45vh] border-2 border-border-hard">{textPreview}</pre>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                            <div className="p-2 border border-border-hard bg-surface-alt"><span className="text-ink-muted block">Disk</span><strong>{previewAsset.disk}</strong></div>
                            <div className="p-2 border border-border-hard bg-surface-alt"><span className="text-ink-muted block">Size</span><strong>{formatSize(previewAsset.size_bytes)}</strong></div>
                            <div className="p-2 border border-border-hard bg-surface-alt"><span className="text-ink-muted block">Visibility</span><strong>{previewAsset.visibility}</strong></div>
                            <div className="p-2 border border-border-hard bg-surface-alt"><span className="text-ink-muted block">Usages</span><strong>{(previewAsset.usages || []).length}</strong></div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-border-hard">
                            <div className="flex gap-2">
                                <button type="button" onClick={() => copyUrl(previewAsset)} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>{copiedId === previewAsset.id ? 'Copied!' : 'Copy CDN Link'}</span>
                                </button>
                                <a href={`/${prefix}/media/${previewAsset.id}/download`} className="brutal-btn bg-surface text-ink px-4 py-2 text-xs">
                                    <Download className="w-3.5 h-3.5 text-brand-blue" />
                                    <span>Download</span>
                                </a>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(previewAsset)}
                                className="brutal-btn bg-red-700 text-white px-4 py-2 text-xs"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete File</span>
                            </button>
                        </div>
                    </div>
                )}
            </BrutalModal>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title="Confirm Permanent File Deletion"
                message={`File "${deleteTarget?.original_name || ''}" akan dihapus permanen dari storage/R2. Lanjutkan?`}
                confirmLabel="Yes, Delete File"
                cancelLabel="Cancel"
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(`/${prefix}/media/${deleteTarget.id}`, {
                        preserveScroll: true,
                        onFinish: () => {
                            setDeleting(false);
                            if (previewAsset?.id === deleteTarget.id) setPreviewAsset(null);
                            setDeleteTarget(null);
                        },
                    });
                }}
            />
        </AdminLayout>
    );
}
