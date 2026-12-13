import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import type { MediaAsset } from '@/types';

interface ImagePickerWithUploadProps {
    value: number | string | null | undefined;
    fallbackUrl?: string | null;
    mediaImages: MediaAsset[];
    adminPrefix: string;
    folder?: string;
    locale?: string;
    placeholder?: string;
    compact?: boolean;
    onChange: (mediaId: number | '', asset?: MediaAsset | null) => void;
    onUploaded?: (asset: MediaAsset) => void;
}

/**
 * Reusable inline Image Picker + Direct Upload component.
 * Lets Admin pick an existing image from Media Library OR upload a brand-new
 * image directly from the form input (automatically stored in Media Library & selected).
 */
export function ImagePickerWithUpload({
    value,
    fallbackUrl,
    mediaImages,
    adminPrefix,
    folder = 'uploads',
    locale = 'en',
    placeholder,
    compact = false,
    onChange,
    onUploaded,
}: ImagePickerWithUploadProps) {
    const isId = locale === 'id';
    const fileRef = useRef<HTMLInputElement | null>(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [localUploaded, setLocalUploaded] = useState<MediaAsset[]>([]);

    const mergedImages = React.useMemo(() => {
        const map = new Map<number, MediaAsset>();
        for (const item of localUploaded) {
            map.set(item.id, item);
        }
        for (const item of mediaImages) {
            if (!map.has(item.id)) {
                map.set(item.id, item);
            }
        }
        return Array.from(map.values());
    }, [localUploaded, mediaImages]);

    const numericVal = value !== '' && value !== null && value !== undefined ? Number(value) : null;
    const selectedAsset = numericVal ? mergedImages.find((m) => m.id === numericVal) || null : null;
    const previewUrl = selectedAsset?.url || fallbackUrl || '';

    const handleFileSelect = async (file: File) => {
        if (!file.type.startsWith('image/')) {
            setError(isId ? 'Hanya file gambar (PNG, JPG, WebP, GIF, SVG) yang diizinkan.' : 'Only image files (PNG, JPG, WebP, GIF, SVG) are allowed.');
            return;
        }
        setError(null);
        setUploading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            fd.append('folder', folder);
            fd.append('visibility', 'public');
            const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
            const resp = await fetch(`/${adminPrefix}/media/upload`, {
                method: 'POST',
                headers: {
                    'X-CSRF-TOKEN': csrf,
                    Accept: 'application/json',
                },
                body: fd,
            });
            const data = await resp.json();
            if (!resp.ok || !data?.ok || !data?.asset) {
                throw new Error(data?.message || (isId ? 'Gagal mengunggah foto.' : 'Failed to upload image.'));
            }
            const asset = data.asset as MediaAsset;
            setLocalUploaded((prev) => [asset, ...prev.filter((i) => i.id !== asset.id)]);
            onUploaded?.(asset);
            onChange(asset.id, asset);
        } catch (err) {
            setError(err instanceof Error ? err.message : isId ? 'Gagal mengunggah gambar.' : 'Image upload failed.');
        } finally {
            setUploading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    return (
        <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
                {previewUrl ? (
                    <div className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} border-2 border-border-hard bg-surface-alt overflow-hidden shrink-0`}>
                        <img src={previewUrl} alt={selectedAsset?.original_name || 'Preview'} className="w-full h-full object-cover" />
                    </div>
                ) : (
                    <div className={`${compact ? 'w-8 h-8' : 'w-10 h-10'} border-2 border-dashed border-border-hard/50 bg-surface-alt flex items-center justify-center shrink-0 text-ink-muted`}>
                        <ImageIcon className="w-4 h-4" />
                    </div>
                )}

                <select
                    className={`brutal-input flex-1 min-w-0 ${compact ? 'py-1.5 text-xs' : 'text-xs'}`}
                    value={numericVal || ''}
                    onChange={(e) => {
                        const nextId = e.target.value ? Number(e.target.value) : '';
                        const found = nextId ? mergedImages.find((m) => m.id === nextId) || null : null;
                        onChange(nextId, found);
                    }}
                >
                    <option value="">{placeholder || (isId ? 'Pilih dari Media Library...' : 'Select from Media Library...')}</option>
                    {mergedImages.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.original_name}
                        </option>
                    ))}
                </select>

                <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileSelect(f);
                    }}
                />

                <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    title={isId ? 'Upload foto langsung (otomatis tersimpan ke Media Library)' : 'Upload image directly (saved to Media Library)'}
                    className={`brutal-btn bg-brand-blue text-white shrink-0 ${compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'}`}
                >
                    {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>{uploading ? (isId ? 'Unggah...' : 'Uploading...') : 'Upload'}</span>
                </button>

                {(numericVal || fallbackUrl) && (
                    <button
                        type="button"
                        onClick={() => onChange('', null)}
                        title={isId ? 'Hapus pilihan gambar' : 'Clear selected image'}
                        className="brutal-btn bg-surface text-ink p-1.5 shrink-0"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>

            {error && <p className="font-mono text-[11px] font-bold text-red-600">{error}</p>}
        </div>
    );
}
