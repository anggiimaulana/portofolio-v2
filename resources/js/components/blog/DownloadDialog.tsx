import React, { useState } from 'react';
import { FileDown, Loader2, Upload } from 'lucide-react';
import { BrutalModal } from '@/components/BrutalUi';
import { isSafeDownloadUrlAttr } from '@/lib/seo';
import type { MediaAsset } from '@/types';
import type { DownloadCardAttrs } from './DownloadExtensions';

interface DownloadDialogProps {
    open: boolean;
    onClose: () => void;
    adminPrefix: string;
    mediaFiles?: MediaAsset[];
    onInsertCard: (attrs: DownloadCardAttrs) => void;
    onInsertInline: (url: string, label: string, filename: string, style: 'link' | 'button') => void;
}

function formatBytes(bytes: number): string {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DownloadDialog({
    open,
    onClose,
    adminPrefix,
    mediaFiles = [],
    onInsertCard,
    onInsertInline,
}: DownloadDialogProps) {
    const [mode, setMode] = useState<'card' | 'inline-link' | 'inline-button'>('card');
    const [url, setUrl] = useState('');
    const [title, setTitle] = useState('');
    const [filename, setFilename] = useState('');
    const [size, setSize] = useState('');
    const [ext, setExt] = useState('PDF');
    const [desc, setDesc] = useState('');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleUpload = async (file: File) => {
        if (file.size > 25 * 1024 * 1024) {
            setError('Ukuran file maksimal 25 MB.');
            return;
        }
        setError(null);
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', 'downloads');
            fd.append('visibility', 'public');
            const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
            const resp = await fetch(`/${adminPrefix}/media/upload`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
                body: fd,
            });
            const data = await resp.json();
            if (!resp.ok || !data?.asset) {
                throw new Error(data?.message || 'Gagal mengunggah file lampiran.');
            }
            const asset = data.asset as MediaAsset;
            const dlUrl = `/public-files/${asset.id}?download=1&filename=${encodeURIComponent(asset.original_name)}`;
            setUrl(dlUrl);
            setFilename(asset.original_name);
            setSize(formatBytes(asset.size_bytes));
            setExt((asset.extension || 'FILE').toUpperCase());
            if (!title) {
                setTitle(asset.original_name.replace(/\.[^.]+$/, ''));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Upload gagal.');
        } finally {
            setUploading(false);
        }
    };

    const handlePickExisting = (assetId: string) => {
        const found = mediaFiles.find((m) => String(m.id) === assetId);
        if (!found) return;
        setUrl(`/public-files/${found.id}?download=1&filename=${encodeURIComponent(found.original_name)}`);
        setFilename(found.original_name);
        setSize(formatBytes(found.size_bytes));
        setExt((found.extension || 'FILE').toUpperCase());
        if (!title) {
            setTitle(found.original_name.replace(/\.[^.]+$/, ''));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isSafeDownloadUrlAttr(url)) {
            setError('URL unduhan wajib diawali https://, http://, atau path relatif /...');
            return;
        }
        const safeTitle = title.trim() || filename.trim() || 'Unduh Dokumen';
        if (mode === 'card') {
            onInsertCard({
                url: url.trim(),
                title: safeTitle,
                filename: filename.trim() || 'file',
                size: size.trim(),
                ext: (ext.trim() || 'FILE').toUpperCase(),
                desc: desc.trim(),
            });
        } else {
            onInsertInline(
                url.trim(),
                safeTitle,
                filename.trim(),
                mode === 'inline-button' ? 'button' : 'link',
            );
        }
        setUrl('');
        setTitle('');
        setFilename('');
        setSize('');
        setDesc('');
        setError(null);
        onClose();
    };

    return (
        <BrutalModal open={open} onClose={onClose} title="Sisipkan Kartu / Tautan Unduhan">
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                    <label className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs cursor-pointer">
                        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        <span>{uploading ? 'Mengunggah...' : 'Upload File (Maks 25 MB)'}</span>
                        <input
                            type="file"
                            className="hidden"
                            disabled={uploading}
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUpload(f);
                            }}
                        />
                    </label>

                    {mediaFiles.length > 0 && (
                        <select
                            className="brutal-input flex-1 text-xs"
                            defaultValue=""
                            onChange={(e) => handlePickExisting(e.target.value)}
                        >
                            <option value="">Atau pilih file dari Media Library...</option>
                            {mediaFiles.map((f) => (
                                <option key={f.id} value={f.id}>
                                    {f.original_name} ({f.extension.toUpperCase()})
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                    {(['card', 'inline-link', 'inline-button'] as const).map((m) => (
                        <button
                            key={m}
                            type="button"
                            onClick={() => setMode(m)}
                            className={`brutal-btn px-2 py-1.5 text-[11px] ${mode === m ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                        >
                            {m === 'card' ? 'Download Card' : m === 'inline-link' ? 'Inline Link ↓' : 'Inline Pill Button'}
                        </button>
                    ))}
                </div>

                <div>
                    <label className="block font-mono font-bold uppercase mb-1">URL File Unduhan</label>
                    <input
                        className="brutal-input font-mono text-xs"
                        placeholder="/public-files/1?download=1&filename=guide.pdf"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        required
                    />
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <div>
                        <label className="block font-mono font-bold uppercase mb-1">Judul / Label Tombol</label>
                        <input
                            className="brutal-input text-xs"
                            placeholder="Contoh: Template Checklist Audit"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            required
                        />
                    </div>
                    <div>
                        <label className="block font-mono font-bold uppercase mb-1">Nama File</label>
                        <input
                            className="brutal-input font-mono text-xs"
                            placeholder="checklist-audit.pdf"
                            value={filename}
                            onChange={(e) => setFilename(e.target.value)}
                        />
                    </div>
                </div>

                {mode === 'card' && (
                    <div className="grid grid-cols-3 gap-2">
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Ekstensi Badge</label>
                            <input
                                className="brutal-input font-mono text-xs uppercase"
                                placeholder="PDF"
                                value={ext}
                                onChange={(e) => setExt(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Ukuran File</label>
                            <input
                                className="brutal-input font-mono text-xs"
                                placeholder="1.4 MB"
                                value={size}
                                onChange={(e) => setSize(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Deskripsi Singkat</label>
                            <input
                                className="brutal-input text-xs"
                                placeholder="Siap cetak & pakai"
                                value={desc}
                                onChange={(e) => setDesc(e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {error && <p className="font-mono font-bold text-red-600">{error}</p>}

                <div className="flex justify-end gap-2 pt-2">
                    <button type="button" onClick={onClose} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">
                        Batal
                    </button>
                    <button type="submit" className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                        <FileDown className="w-3.5 h-3.5" /> Sisipkan ke Artikel
                    </button>
                </div>
            </form>
        </BrutalModal>
    );
}
