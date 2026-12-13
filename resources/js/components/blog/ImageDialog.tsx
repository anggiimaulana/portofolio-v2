import React, { useState } from 'react';
import { Image as ImageIcon, Link2, Loader2, Upload } from 'lucide-react';
import { BrutalModal } from '@/components/BrutalUi';
import type { MediaAsset } from '@/types';

interface ImageDialogProps {
    open: boolean;
    onClose: () => void;
    adminPrefix: string;
    mediaImages?: MediaAsset[];
    onUploadFile: (file: File) => Promise<string | null>;
    onInsertImage: (src: string, alt: string) => void;
}

/**
 * Client-side 16-byte magic-byte check for PNG/JPEG/GIF/WEBP/HEIC/AVIF.
 */
async function looksLikeImage(file: File): Promise<boolean> {
    const slice = file.slice(0, 16);
    const buf = new Uint8Array(await slice.arrayBuffer());
    if (buf.length < 4) return false;
    // PNG: 89 50 4E 47
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
    // GIF: 47 49 46 38
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return true;
    // WEBP: RIFF....WEBP
    if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46) return true;
    // ISO BMFF (HEIC/AVIF): ....ftyp
    if (buf.length >= 8 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) return true;
    return false;
}

/**
 * Manual data:image/... URI -> File decoder without using fetch() (CSP connect-src safe).
 */
export function dataUriToFile(dataUri: string, baseName = 'pasted-image'): File | null {
    const match = dataUri.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return null;
    const mime = match[1];
    const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], `${baseName}.${ext}`, { type: mime });
}

export function ImageDialog({
    open,
    onClose,
    adminPrefix,
    mediaImages = [],
    onUploadFile,
    onInsertImage,
}: ImageDialogProps) {
    const [tab, setTab] = useState<'upload' | 'url' | 'library'>('upload');
    const [url, setUrl] = useState('');
    const [alt, setAlt] = useState('');
    const [rehost, setRehost] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleFileUpload = async (file: File) => {
        if (file.size > 10 * 1024 * 1024) {
            setError('Ukuran gambar maksimal 10 MB.');
            return;
        }
        if (!(await looksLikeImage(file))) {
            setError('Magic-byte tidak valid. Unggah PNG, JPG, WEBP, GIF, atau HEIC asli.');
            return;
        }
        setError(null);
        setLoading(true);
        try {
            const uploadedUrl = await onUploadFile(file);
            if (uploadedUrl) {
                onInsertImage(uploadedUrl, alt.trim() || file.name);
                onClose();
            } else {
                setError('Gagal mengunggah gambar ke storage.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleUrlSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = url.trim();
        if (!trimmed) return;
        setError(null);
        setLoading(true);
        try {
            if (trimmed.startsWith('data:image/')) {
                const file = dataUriToFile(trimmed);
                if (!file) {
                    setError('Data URI gambar tidak valid.');
                    return;
                }
                const uploadedUrl = await onUploadFile(file);
                if (uploadedUrl) {
                    onInsertImage(uploadedUrl, alt.trim() || 'Embedded image');
                    setUrl('');
                    onClose();
                }
                return;
            }

            if (rehost && /^https?:\/\//i.test(trimmed)) {
                const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
                const resp = await fetch(`/${adminPrefix}/blog/import-image`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
                    body: JSON.stringify({ url: trimmed, folder: 'blog' }),
                });
                const d = await resp.json();
                if (!resp.ok || !d?.asset?.url) {
                    throw new Error(d?.message || 'Gagal re-host gambar eksternal.');
                }
                onInsertImage(d.asset.url, alt.trim() || d.asset.original_name);
                setUrl('');
                onClose();
                return;
            }

            onInsertImage(trimmed, alt.trim() || 'Article image');
            setUrl('');
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal menyisipkan gambar.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <BrutalModal open={open} onClose={onClose} title="Sisipkan Gambar Artikel (WebP Optimizer)">
            <div className="space-y-3 text-xs">
                <div className="flex gap-2">
                    <button type="button" onClick={() => setTab('upload')} className={`brutal-btn px-3 py-1.5 text-xs ${tab === 'upload' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>
                        <Upload className="w-3.5 h-3.5" /> Upload
                    </button>
                    <button type="button" onClick={() => setTab('url')} className={`brutal-btn px-3 py-1.5 text-xs ${tab === 'url' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>
                        <Link2 className="w-3.5 h-3.5" /> URL / Data URI
                    </button>
                    <button type="button" onClick={() => setTab('library')} className={`brutal-btn px-3 py-1.5 text-xs ${tab === 'library' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>
                        <ImageIcon className="w-3.5 h-3.5" /> Media Library ({mediaImages.length})
                    </button>
                </div>

                <div>
                    <label className="block font-mono font-bold uppercase mb-1">Alt Text (SEO Image)</label>
                    <input
                        className="brutal-input text-xs"
                        placeholder="Deskripsi gambar untuk aksesibilitas & Google Image..."
                        value={alt}
                        onChange={(e) => setAlt(e.target.value)}
                    />
                </div>

                {tab === 'upload' && (
                    <label className="block border-2 border-dashed border-brand-blue p-6 text-center cursor-pointer bg-surface-alt hover:bg-brand-tint">
                        {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto mb-1 text-brand-blue" /> : <Upload className="w-5 h-5 mx-auto mb-1 text-brand-blue" />}
                        <span className="font-bold block">
                            {loading ? 'Mengoptimalkan ke WebP...' : 'Pilih gambar (JPG, PNG, WEBP, GIF, HEIC — Maks 10 MB)'}
                        </span>
                        <input
                            type="file"
                            accept="image/*,.heic,.heif"
                            className="hidden"
                            disabled={loading}
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleFileUpload(f);
                            }}
                        />
                    </label>
                )}

                {tab === 'url' && (
                    <form onSubmit={handleUrlSubmit} className="space-y-3">
                        <input
                            className="brutal-input font-mono text-xs"
                            placeholder="https://... atau tempel data:image/png;base64,..."
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            required
                        />
                        <label className="inline-flex items-center gap-2 font-mono font-bold">
                            <input type="checkbox" checked={rehost} onChange={(e) => setRehost(e.target.checked)} className="accent-brand-blue" />
                            <span>Re-host gambar eksternal ke storage sendiri (WebP + bebas blokir CSP)</span>
                        </label>
                        <div className="flex justify-end">
                            <button type="submit" disabled={loading} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                {loading ? 'Memproses...' : 'Sisipkan Gambar'}
                            </button>
                        </div>
                    </form>
                )}

                {tab === 'library' && (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto p-1">
                        {mediaImages.map((img) => (
                            <button
                                key={img.id}
                                type="button"
                                onClick={() => {
                                    onInsertImage(img.url, alt.trim() || img.alt_text_en || img.original_name);
                                    onClose();
                                }}
                                className="border-2 border-border-hard bg-surface hover:border-brand-blue overflow-hidden text-left"
                            >
                                <img src={img.url} alt={img.original_name} className="w-full h-20 object-cover" />
                                <span className="block px-1.5 py-1 font-mono text-[10px] truncate">{img.original_name}</span>
                            </button>
                        ))}
                    </div>
                )}

                {error && <p className="font-mono font-bold text-red-600">{error}</p>}
            </div>
        </BrutalModal>
    );
}
