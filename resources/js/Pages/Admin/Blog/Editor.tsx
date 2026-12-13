import React, { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowLeft,
    ArrowUp,
    CalendarClock,
    Check,
    CheckCircle2,
    Copy,
    Download,
    ImagePlus,
    Link2,
    Monitor,
    Plus,
    Save,
    Smartphone,
    Sparkles,
    Trash2,
    XCircle,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import { ImagePickerWithUpload } from '@/components/ImagePickerWithUpload';
import { BlogChecklistPanel } from '@/components/blog/BlogChecklistPanel';
import { TipTapEditor } from '@/components/blog/TipTapEditor';
import {
    articleToHtmlDocument,
    articleToMarkdown,
    articleToPlainText,
    evaluateSeo,
    slugifyText,
    utcIsoToWibInput,
    validateStrictPublishClient,
    wibInputToIso,
} from '@/lib/seo';
import type { BlogPost, BlogReference, MediaAsset, SharedPageProps } from '@/types';

interface EditorProps {
    post: BlogPost | null;
    categories: { id: number; name_en: string; name_id: string }[];
    mediaImages: MediaAsset[];
    mediaFiles?: MediaAsset[];
    defaultAuthor: string;
    primaryUrl: string;
    aiSeoEnabled: boolean;
    funnelOptions?: Record<string, { label: string; default_min: number; default_max: number }>;
    tonePresets?: string[];
}

interface V2EvalResult {
    score: number;
    grade: string;
    word_count: number;
    keyword_density: number;
    category_scores: Record<string, number>;
    checks: Record<string, { category: string; enabled: boolean; passed: boolean }>;
    suggestions: string[];
}

export default function BlogEditorPage({
    post,
    categories,
    mediaImages,
    mediaFiles = [],
    defaultAuthor,
    primaryUrl,
    aiSeoEnabled,
    tonePresets = ['profesional', 'kasual', 'persuasif', 'edukatif', 'friendly'],
}: EditorProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const prefix = auth.adminPrefix || 'platform';
    const [mediaList, setMediaList] = useState<MediaAsset[]>(mediaImages);

    const [activeLang, setActiveLang] = useState<'en' | 'id'>('en');
    const [serpDevice, setSerpDevice] = useState<'desktop' | 'mobile'>('desktop');
    const [seoTab, setSeoTab] = useState<'v1' | 'v2'>('v1');
    const [slugTouched, setSlugTouched] = useState(Boolean(post));
    const [canonicalTouched, setCanonicalTouched] = useState(Boolean(post?.canonical_url));
    const [aiLoading, setAiLoading] = useState(false);
    const [coverLoading, setCoverLoading] = useState(false);
    const [v2Loading, setV2Loading] = useState(false);
    const [v2Result, setV2Result] = useState<V2EvalResult | null>(null);
    const [publishError, setPublishError] = useState<string | null>(null);
    const [copiedType, setCopiedType] = useState<string | null>(null);

    const form = useForm({
        category_id: (post?.category_id || (categories[0]?.id ?? '')) as number | string,
        series_name: post?.series_name || '',
        series_order: post?.series_order || '',
        funnel: (post?.funnel || 'tofu') as 'tofu' | 'mofu' | 'bofu',
        sector: post?.sector || 'general',
        tone: post?.tone || tonePresets[0] || 'profesional',
        target_words: post?.target_words || 900,
        title_en: post?.title_en || '',
        title_id: post?.title_id || '',
        slug: post?.slug || '',
        excerpt_en: post?.excerpt_en || '',
        excerpt_id: post?.excerpt_id || '',
        content_en: post?.content_en || '<p></p>',
        content_id: post?.content_id || '<p></p>',
        tags: (post?.tags || []).join(', '),
        references_json: (post?.references_json || []) as BlogReference[],
        cover_media_id: post?.cover_media_id || '',
        cover_image_url: post?.cover_image_url || post?.cover?.url || '',
        author_name: post?.author_name || defaultAuthor,
        status: post?.status || 'draft',
        scheduled_at: utcIsoToWibInput(post?.scheduled_at),
        is_featured: Boolean(post?.is_featured),
        focus_keyword_en: post?.focus_keyword_en || '',
        focus_keyword_id: post?.focus_keyword_id || '',
        meta_title_en: post?.meta_title_en || '',
        meta_title_id: post?.meta_title_id || '',
        meta_description_en: post?.meta_description_en || '',
        meta_description_id: post?.meta_description_id || '',
        canonical_url: post?.canonical_url || (post ? `${primaryUrl}/blog/${post.slug}` : ''),
        og_image: post?.og_image || '',
        noindex: Boolean(post?.noindex),
    });

    // Unsaved changes guard (browser close + Inertia navigation)
    useEffect(() => {
        if (!form.isDirty) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        const removeListener = router.on('before', (ev) => {
            if (ev.detail.visit.method !== 'get') return;
            if (!window.confirm('Perubahan artikel belum disimpan. Yakin ingin meninggalkan halaman?')) {
                ev.preventDefault();
            }
        });
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            removeListener();
        };
    }, [form.isDirty]);

    const seoResult = useMemo(
        () =>
            evaluateSeo({
                title: form.data.title_en,
                meta_title: form.data.meta_title_en,
                meta_description: form.data.meta_description_en,
                excerpt: form.data.excerpt_en,
                content: form.data.content_en,
                focus_keyword: form.data.focus_keyword_en,
                image: form.data.cover_image_url,
                canonical_url: form.data.canonical_url || `${primaryUrl}/blog/${form.data.slug || 'draft'}`,
            }),
        [
            form.data.title_en,
            form.data.meta_title_en,
            form.data.meta_description_en,
            form.data.excerpt_en,
            form.data.content_en,
            form.data.focus_keyword_en,
            form.data.cover_image_url,
            form.data.canonical_url,
            form.data.slug,
            primaryUrl,
        ],
    );

    const csrf = () => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

    const runV2Audit = async () => {
        setV2Loading(true);
        const isId = activeLang === 'id';
        try {
            const resp = await fetch(`/${prefix}/blog/evaluate-v2`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({
                    title: isId ? form.data.title_id || form.data.title_en : form.data.title_en,
                    slug: form.data.slug,
                    meta_title: isId ? form.data.meta_title_id || form.data.meta_title_en : form.data.meta_title_en,
                    meta_description: isId ? form.data.meta_description_id || form.data.meta_description_en : form.data.meta_description_en,
                    excerpt: isId ? form.data.excerpt_id || form.data.excerpt_en : form.data.excerpt_en,
                    content: isId ? form.data.content_id : form.data.content_en,
                    focus_keyword: isId ? form.data.focus_keyword_id || form.data.focus_keyword_en : form.data.focus_keyword_en,
                    funnel: form.data.funnel,
                    min_words: form.data.target_words,
                }),
            });
            const d = await resp.json();
            if (d?.evaluation) {
                setV2Result(d.evaluation);
                setSeoTab('v2');
            }
        } finally {
            setV2Loading(false);
        }
    };

    const runAiSeoHelper = async () => {
        const title = activeLang === 'id' ? form.data.title_id || form.data.title_en : form.data.title_en;
        const content = activeLang === 'id' ? form.data.content_id : form.data.content_en;
        if (!title) return;
        setAiLoading(true);
        try {
            const resp = await fetch(`/${prefix}/blog/ai-seo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({
                    title,
                    content,
                    language: activeLang,
                    focus_keyword: activeLang === 'id' ? form.data.focus_keyword_id : form.data.focus_keyword_en,
                }),
            });
            const res = await resp.json();
            if (res.ok && res.data) {
                form.setData((prev) => ({
                    ...prev,
                    ...(activeLang === 'id'
                        ? {
                              focus_keyword_id: res.data.focus_keyword || prev.focus_keyword_id,
                              meta_title_id: res.data.meta_title || prev.meta_title_id,
                              meta_description_id: res.data.meta_description || prev.meta_description_id,
                              excerpt_id: res.data.excerpt || prev.excerpt_id,
                          }
                        : {
                              focus_keyword_en: res.data.focus_keyword || prev.focus_keyword_en,
                              meta_title_en: res.data.meta_title || prev.meta_title_en,
                              meta_description_en: res.data.meta_description || prev.meta_description_en,
                              excerpt_en: res.data.excerpt || prev.excerpt_en,
                              tags: Array.isArray(res.data.tags) ? res.data.tags.join(', ') : prev.tags,
                          }),
                }));
            }
        } finally {
            setAiLoading(false);
        }
    };

    const generateAutoCover = async () => {
        if (!post) return;
        setCoverLoading(true);
        try {
            const resp = await fetch(`/${prefix}/blog/${post.id}/generate-cover`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
            });
            const d = await resp.json();
            if (resp.ok && d?.asset) {
                const asset = d.asset as MediaAsset;
                setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)]);
                form.setData('cover_media_id', asset.id);
                form.setData('cover_image_url', asset.url);
                if (!form.data.og_image) {
                    form.setData('og_image', asset.url);
                }
            }
        } finally {
            setCoverLoading(false);
        }
    };

    const copyContent = (mode: 'html' | 'text') => {
        const html = activeLang === 'id' ? form.data.content_id : form.data.content_en;
        const payload = mode === 'html' ? html : articleToPlainText(html);
        navigator.clipboard?.writeText(payload);
        setCopiedType(mode);
        window.setTimeout(() => setCopiedType(null), 1600);
    };

    const downloadLocal = (format: 'md' | 'html') => {
        const title = activeLang === 'id' ? form.data.title_id || form.data.title_en : form.data.title_en;
        const body = activeLang === 'id' ? form.data.content_id : form.data.content_en;
        const desc = activeLang === 'id' ? form.data.meta_description_id : form.data.meta_description_en;
        const content = format === 'md' ? articleToMarkdown(title, body) : articleToHtmlDocument(title, body, desc);
        const blob = new Blob([content], { type: format === 'md' ? 'text/markdown;charset=utf-8' : 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${form.data.slug || 'article'}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const submit = (targetStatus?: 'draft' | 'published' | 'scheduled' | 'archived') => {
        setPublishError(null);
        const finalStatus = targetStatus || form.data.status;

        const strictErr = validateStrictPublishClient(seoResult, finalStatus);
        if (strictErr) {
            setPublishError(strictErr);
            return;
        }
        if (finalStatus === 'scheduled' && !form.data.scheduled_at) {
            setPublishError('Pilih tanggal & jam tayang (WIB) untuk menjadwalkan artikel.');
            return;
        }

        const tagsArr = form.data.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 8);

        if (finalStatus === 'published' && form.data.scheduled_at) {
            form.setData('scheduled_at', '');
        }

        const cleanReferences = (form.data.references_json || [])
            .map((ref) => ({
                title: (ref.title || '').trim(),
                url: (ref.url || '').trim(),
                source: (ref.source || '').trim() || null,
            }))
            .filter((ref) => ref.title !== '' || ref.url !== '');

        form.transform((d) => ({
            ...d,
            status: finalStatus,
            scheduled_at: finalStatus === 'published' ? null : wibInputToIso(d.scheduled_at),
            tags: tagsArr,
            references_json: cleanReferences,
            canonical_url: d.canonical_url || `${primaryUrl}/blog/${d.slug || slugifyText(d.title_en)}`,
        }));

        if (post) {
            form.put(`/${prefix}/blog/${post.id}`);
        } else {
            form.post(`/${prefix}/blog`);
        }
    };

    const minWordsByFunnel = form.data.funnel === 'bofu' ? 1500 : form.data.funnel === 'mofu' ? 1200 : 800;

    return (
        <AdminLayout title={post ? `Edit Article: ${post.title_en}` : 'Write New Article (11-Check SEO)'}>
            <Head title={post ? 'Edit Article' : 'New Article'} />
            <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link href={`/${prefix}/blog`} className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs">
                        <ArrowLeft className="w-4 h-4 text-brand-blue" /> Back to Articles
                    </Link>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => copyContent('html')} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs" title="Salin HTML Bersih">
                            {copiedType === 'html' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} HTML
                        </button>
                        <button type="button" onClick={() => copyContent('text')} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs" title="Salin Teks Bersih">
                            {copiedType === 'text' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} Text
                        </button>
                        <button type="button" onClick={() => downloadLocal('md')} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs">
                            <Download className="w-3.5 h-3.5" /> .md
                        </button>
                        <button type="button" onClick={() => downloadLocal('html')} className="brutal-btn bg-surface text-ink px-3 py-2 text-xs">
                            <Download className="w-3.5 h-3.5" /> .html
                        </button>
                        {aiSeoEnabled && (
                            <button type="button" onClick={runAiSeoHelper} disabled={aiLoading} className="brutal-btn bg-amber-400 text-slate-950 px-3.5 py-2 text-xs">
                                <Sparkles className="w-4 h-4" /> {aiLoading ? 'Generating SEO...' : '1-Click AI SEO Meta'}
                            </button>
                        )}
                        <button type="button" onClick={() => submit('draft')} disabled={form.processing} className="brutal-btn bg-surface text-ink px-4 py-2 text-xs">
                            <Save className="w-4 h-4 text-brand-blue" /> Save Draft
                        </button>
                        {form.data.scheduled_at && (
                            <button type="button" onClick={() => submit('scheduled')} disabled={form.processing} className="brutal-btn bg-sky-600 text-white px-4 py-2 text-xs">
                                <CalendarClock className="w-4 h-4" /> Schedule
                            </button>
                        )}
                        <button type="button" onClick={() => submit('published')} disabled={form.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">
                            Publish Now
                        </button>
                    </div>
                </div>

                {publishError && (
                    <div className="p-3 border-2 border-slate-950 bg-red-700 text-white text-xs font-bold flex items-center justify-between gap-3">
                        <span>{publishError}</span>
                        <button type="button" onClick={() => setPublishError(null)} className="px-2 py-0.5 border border-white/50 cursor-pointer">OK</button>
                    </div>
                )}

                {Object.keys(form.errors).length > 0 && (
                    <div className="p-3 border-2 border-slate-950 bg-red-700 text-white text-xs font-mono space-y-1">
                        {Object.entries(form.errors).map(([k, msg]) => (
                            <p key={k}>• [{k}] {msg}</p>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left: TipTap Editor & Complete Metadata */}
                    <div className="lg:col-span-8 space-y-5">
                        <BrutalCard className="p-5 space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border-hard pb-3">
                                <div className="flex gap-2">
                                    <button type="button" onClick={() => setActiveLang('en')} className={`brutal-btn px-3 py-1.5 text-xs ${activeLang === 'en' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>English (Primary)</button>
                                    <button type="button" onClick={() => setActiveLang('id')} className={`brutal-btn px-3 py-1.5 text-xs ${activeLang === 'id' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>Bahasa Indonesia</button>
                                </div>
                                <div className="flex items-center gap-2">
                                    <BrutalBadge variant={form.data.funnel === 'bofu' ? 'warning' : form.data.funnel === 'mofu' ? 'blue' : 'sky'}>
                                        {form.data.funnel.toUpperCase()} · {minWordsByFunnel}w+
                                    </BrutalBadge>
                                    <span className="font-mono text-xs font-bold text-ink-muted">{seoResult.word_count} words | {seoResult.reading_time} min</span>
                                </div>
                            </div>

                            {activeLang === 'en' ? (
                                <>
                                    <input
                                        className="brutal-input font-display font-bold text-lg"
                                        placeholder="Article Title (English)..."
                                        value={form.data.title_en}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            form.setData('title_en', val);
                                            if (!slugTouched) {
                                                const s = slugifyText(val);
                                                form.setData('slug', s);
                                                if (!canonicalTouched) {
                                                    form.setData('canonical_url', `${primaryUrl}/blog/${s}`);
                                                }
                                            }
                                        }}
                                    />
                                    <textarea rows={2} className="brutal-input text-sm" placeholder="Excerpt EN (120-250 chars)..." value={form.data.excerpt_en} onChange={(e) => form.setData('excerpt_en', e.target.value)} />
                                </>
                            ) : (
                                <>
                                    <input
                                        className="brutal-input font-display font-bold text-lg"
                                        placeholder="Judul Artikel (Bahasa Indonesia)..."
                                        value={form.data.title_id}
                                        onChange={(e) => form.setData('title_id', e.target.value)}
                                    />
                                    <textarea rows={2} className="brutal-input text-sm" placeholder="Ringkasan ID (120-250 karakter)..." value={form.data.excerpt_id} onChange={(e) => form.setData('excerpt_id', e.target.value)} />
                                </>
                            )}

                            {activeLang === 'en' ? (
                                <TipTapEditor
                                    key="tiptap-en"
                                    content={form.data.content_en}
                                    placeholder="Write engineering deep-dive content in English..."
                                    adminPrefix={prefix}
                                    mediaImages={mediaList}
                                    mediaFiles={mediaFiles}
                                    targetMinWords={Math.max(350, minWordsByFunnel)}
                                    onChange={(html) => form.setData('content_en', html)}
                                    onUploadedImage={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                                />
                            ) : (
                                <TipTapEditor
                                    key="tiptap-id"
                                    content={form.data.content_id}
                                    placeholder="Tulis konten artikel teknis dalam Bahasa Indonesia..."
                                    adminPrefix={prefix}
                                    mediaImages={mediaList}
                                    mediaFiles={mediaFiles}
                                    targetMinWords={Math.max(350, minWordsByFunnel)}
                                    onChange={(html) => form.setData('content_id', html)}
                                    onUploadedImage={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                                />
                            )}
                        </BrutalCard>

                        {/* SEO & Funnel Settings */}
                        <BrutalCard className="p-5 space-y-4">
                            <h2 className="font-display font-bold text-base">SEO Metadata, Funnel &amp; Publishing Settings</h2>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Stage Funnel</label>
                                    <select className="brutal-input text-xs" value={form.data.funnel} onChange={(e) => form.setData('funnel', e.target.value as 'tofu' | 'mofu' | 'bofu')}>
                                        <option value="tofu">TOFU — Edukasi (min 800w)</option>
                                        <option value="mofu">MOFU — Komparasi (min 1200w)</option>
                                        <option value="bofu">BOFU — Konversi (min 1500w)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Tone Preset</label>
                                    <select className="brutal-input text-xs" value={form.data.tone} onChange={(e) => form.setData('tone', e.target.value)}>
                                        {tonePresets.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Status &amp; Jadwal (WIB)</label>
                                    <select className="brutal-input text-xs" value={form.data.status} onChange={(e) => form.setData('status', e.target.value as typeof form.data.status)}>
                                        <option value="draft">Draft</option>
                                        <option value="scheduled">Scheduled (Terjadwal)</option>
                                        <option value="published">Published</option>
                                        <option value="archived">Archived</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Focus Keyword ({activeLang.toUpperCase()})</label>
                                    <input
                                        placeholder="e.g. retrieval augmented generation laravel"
                                        className="brutal-input text-xs"
                                        value={activeLang === 'id' ? form.data.focus_keyword_id : form.data.focus_keyword_en}
                                        onChange={(e) => form.setData(activeLang === 'id' ? 'focus_keyword_id' : 'focus_keyword_en', e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">URL Slug</label>
                                    <input
                                        placeholder="auto-generated-from-title"
                                        className="brutal-input font-mono text-xs"
                                        value={form.data.slug}
                                        onChange={(e) => {
                                            setSlugTouched(true);
                                            form.setData('slug', e.target.value);
                                            if (!canonicalTouched) {
                                                form.setData('canonical_url', `${primaryUrl}/blog/${e.target.value}`);
                                            }
                                        }}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">
                                        Meta Title {activeLang.toUpperCase()} ({(activeLang === 'id' ? form.data.meta_title_id : form.data.meta_title_en).length}/60)
                                    </label>
                                    <input
                                        maxLength={70}
                                        placeholder="SEO title (50-60 characters recommended)"
                                        className="brutal-input text-xs"
                                        value={activeLang === 'id' ? form.data.meta_title_id : form.data.meta_title_en}
                                        onChange={(e) => form.setData(activeLang === 'id' ? 'meta_title_id' : 'meta_title_en', e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Canonical URL</label>
                                    <input
                                        placeholder="https://anggimaulana.my.id/blog/your-slug"
                                        className="brutal-input font-mono text-xs"
                                        value={form.data.canonical_url}
                                        onChange={(e) => {
                                            setCanonicalTouched(true);
                                            form.setData('canonical_url', e.target.value);
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block font-mono text-xs font-bold uppercase mb-1">
                                    Meta Description {activeLang.toUpperCase()} ({(activeLang === 'id' ? form.data.meta_description_id : form.data.meta_description_en).length}/160)
                                </label>
                                <textarea
                                    maxLength={180}
                                    rows={2}
                                    placeholder="Compelling search snippet description (140-160 characters)..."
                                    className="brutal-input text-xs"
                                    value={activeLang === 'id' ? form.data.meta_description_id : form.data.meta_description_en}
                                    onChange={(e) => form.setData(activeLang === 'id' ? 'meta_description_id' : 'meta_description_en', e.target.value)}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Category</label>
                                    <select className="brutal-input text-xs" value={form.data.category_id} onChange={(e) => form.setData('category_id', e.target.value)}>
                                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Tags (comma separated)</label>
                                    <input className="brutal-input text-xs" placeholder="RAG, Laravel, MLOps" value={form.data.tags} onChange={(e) => form.setData('tags', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Schedule Time (WIB)</label>
                                    <input type="datetime-local" className="brutal-input font-mono text-xs" value={form.data.scheduled_at} onChange={(e) => form.setData('scheduled_at', e.target.value)} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Author Name</label>
                                    <input className="brutal-input text-xs" value={form.data.author_name} onChange={(e) => form.setData('author_name', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Series Name (Optional)</label>
                                    <input className="brutal-input text-xs" placeholder="e.g. Production RAG" value={form.data.series_name} onChange={(e) => form.setData('series_name', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Series Order</label>
                                    <input type="number" min={1} className="brutal-input font-mono text-xs" placeholder="1" value={form.data.series_order} onChange={(e) => form.setData('series_order', e.target.value)} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="font-mono text-xs font-bold uppercase">Cover Image (Pick or Upload)</label>
                                        {post && (
                                            <button type="button" onClick={generateAutoCover} disabled={coverLoading} className="font-mono text-[11px] font-bold text-brand-blue hover:underline inline-flex items-center gap-1">
                                                <ImagePlus className="w-3.5 h-3.5" /> {coverLoading ? 'Rendering WebP...' : 'Generate Branded Cover'}
                                            </button>
                                        )}
                                    </div>
                                    <ImagePickerWithUpload
                                        value={form.data.cover_media_id}
                                        fallbackUrl={form.data.cover_image_url}
                                        mediaImages={mediaList}
                                        adminPrefix={prefix}
                                        folder="blog"
                                        locale={locale}
                                        placeholder={locale === 'id' ? 'Pilih gambar sampul artikel...' : 'Select article cover image...'}
                                        onChange={(mediaId, asset) => {
                                            form.setData('cover_media_id', mediaId);
                                            form.setData('cover_image_url', asset?.url || '');
                                        }}
                                        onUploaded={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">OG Image Override (Optional)</label>
                                    <input className="brutal-input font-mono text-xs" placeholder="Defaults to Cover Image or dynamic OG card..." value={form.data.og_image} onChange={(e) => form.setData('og_image', e.target.value)} />
                                </div>
                            </div>

                            {/* References / Referensi (Multi-item) */}
                            <div className="pt-3 border-t border-border-hard/20 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="font-mono text-xs font-bold uppercase inline-flex items-center gap-1.5">
                                        <Link2 className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>References / Sumber Referensi ({form.data.references_json.length})</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            form.setData('references_json', [
                                                ...form.data.references_json,
                                                { title: '', url: '', source: '' },
                                            ])
                                        }
                                        className="px-2.5 py-1 border-2 border-border-hard bg-surface-alt hover:bg-brand-tint font-mono text-[11px] font-bold uppercase inline-flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> Add Reference
                                    </button>
                                </div>

                                {form.data.references_json.length === 0 ? (
                                    <p className="text-[11px] text-ink-soft font-mono">
                                        Belum ada referensi. Klik &ldquo;Add Reference&rdquo; untuk menambahkan 1 atau lebih sumber rujukan (paper, dokumentasi, repo, artikel).
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {form.data.references_json.map((ref, idx) => {
                                            const titleErr = (form.errors as Record<string, string>)[`references_json.${idx}.title`];
                                            const urlErr = (form.errors as Record<string, string>)[`references_json.${idx}.url`];
                                            const srcErr = (form.errors as Record<string, string>)[`references_json.${idx}.source`];
                                            return (
                                                <div key={idx} className="p-2.5 border-2 border-border-hard bg-surface-alt space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-mono text-[10px] font-bold uppercase text-ink-muted">
                                                            Ref #{idx + 1}
                                                        </span>
                                                        <div className="flex items-center gap-1">
                                                            {idx > 0 && (
                                                                <button
                                                                    type="button"
                                                                    title="Move up"
                                                                    onClick={() => {
                                                                        const next = [...form.data.references_json];
                                                                        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                                                        form.setData('references_json', next);
                                                                    }}
                                                                    className="p-1 border border-border-hard bg-surface-card hover:bg-brand-tint"
                                                                >
                                                                    <ArrowUp className="w-3 h-3" />
                                                                </button>
                                                            )}
                                                            {idx < form.data.references_json.length - 1 && (
                                                                <button
                                                                    type="button"
                                                                    title="Move down"
                                                                    onClick={() => {
                                                                        const next = [...form.data.references_json];
                                                                        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                                                        form.setData('references_json', next);
                                                                    }}
                                                                    className="p-1 border border-border-hard bg-surface-card hover:bg-brand-tint"
                                                                >
                                                                    <ArrowDown className="w-3 h-3" />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                title="Remove reference"
                                                                onClick={() =>
                                                                    form.setData(
                                                                        'references_json',
                                                                        form.data.references_json.filter((_, i) => i !== idx),
                                                                    )
                                                                }
                                                                className="p-1 border border-border-hard bg-surface-card text-red-600 hover:bg-red-500/10"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                                        <div className="sm:col-span-5">
                                                            <input
                                                                className="brutal-input text-xs"
                                                                placeholder="Reference title (e.g. Retrieval-Augmented Generation Paper)"
                                                                value={ref.title || ''}
                                                                onChange={(e) => {
                                                                    const next = [...form.data.references_json];
                                                                    next[idx] = { ...next[idx], title: e.target.value };
                                                                    form.setData('references_json', next);
                                                                }}
                                                            />
                                                            {titleErr && <p className="text-[11px] font-mono text-red-600 mt-1">{titleErr}</p>}
                                                        </div>
                                                        <div className="sm:col-span-4">
                                                            <input
                                                                type="url"
                                                                className="brutal-input font-mono text-xs"
                                                                placeholder="https://arxiv.org/abs/..."
                                                                value={ref.url || ''}
                                                                onChange={(e) => {
                                                                    const next = [...form.data.references_json];
                                                                    next[idx] = { ...next[idx], url: e.target.value };
                                                                    form.setData('references_json', next);
                                                                }}
                                                            />
                                                            {urlErr && <p className="text-[11px] font-mono text-red-600 mt-1">{urlErr}</p>}
                                                        </div>
                                                        <div className="sm:col-span-3">
                                                            <input
                                                                className="brutal-input text-xs"
                                                                placeholder="Source (e.g. arXiv, Laravel Docs)"
                                                                value={ref.source || ''}
                                                                onChange={(e) => {
                                                                    const next = [...form.data.references_json];
                                                                    next[idx] = { ...next[idx], source: e.target.value };
                                                                    form.setData('references_json', next);
                                                                }}
                                                            />
                                                            {srcErr && <p className="text-[11px] font-mono text-red-600 mt-1">{srcErr}</p>}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-wrap gap-5 pt-2 border-t border-border-hard/20 text-xs font-mono font-bold">
                                <label className="inline-flex items-center gap-2">
                                    <input type="checkbox" checked={form.data.is_featured} onChange={(e) => form.setData('is_featured', e.target.checked)} className="accent-brand-blue" />
                                    <span>FEATURED ARTICLE</span>
                                </label>
                                <label className="inline-flex items-center gap-2 text-amber-600">
                                    <input type="checkbox" checked={form.data.noindex} onChange={(e) => form.setData('noindex', e.target.checked)} className="accent-brand-blue" />
                                    <span>NOINDEX (EXCLUDE FROM SEARCH)</span>
                                </label>
                            </div>
                        </BrutalCard>
                    </div>

                    {/* Right: Live 11-Indicator Gate + 18-Check Weighted V2 + SERP + Checklist */}
                    <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
                        <BrutalCard className="p-5 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => setSeoTab('v1')} className={`px-2.5 py-1 text-[11px] font-mono font-bold border border-border-hard ${seoTab === 'v1' ? 'bg-brand-blue text-white' : 'bg-surface'}`}>
                                        11-Gate
                                    </button>
                                    <button type="button" onClick={runV2Audit} className={`px-2.5 py-1 text-[11px] font-mono font-bold border border-border-hard ${seoTab === 'v2' ? 'bg-brand-blue text-white' : 'bg-surface'}`}>
                                        {v2Loading ? 'Auditing...' : '18-Check V2'}
                                    </button>
                                </div>
                                {seoTab === 'v1' ? (
                                    <BrutalBadge variant={seoResult.grade === 'good' ? 'success' : seoResult.grade === 'warning' ? 'warning' : 'danger'}>
                                        {seoResult.score}/100 ({seoResult.passed}/11)
                                    </BrutalBadge>
                                ) : (
                                    v2Result && (
                                        <BrutalBadge variant={v2Result.grade === 'good' ? 'success' : v2Result.grade === 'warning' ? 'warning' : 'danger'}>
                                            V2: {v2Result.score}/100
                                        </BrutalBadge>
                                    )
                                )}
                            </div>

                            {seoTab === 'v1' ? (
                                <>
                                    <div className="w-full h-3 bg-surface-alt border-2 border-border-hard">
                                        <div
                                            className={`h-full ${seoResult.grade === 'good' ? 'bg-emerald-600' : seoResult.grade === 'warning' ? 'bg-amber-500' : 'bg-red-600'}`}
                                            style={{ width: `${seoResult.score}%` }}
                                        />
                                    </div>
                                    <div className="space-y-1.5 pt-1 text-xs font-mono">
                                        {Object.entries(seoResult.checks).map(([k, ok]) => (
                                            <div key={k} className="flex items-center justify-between gap-2 py-0.5 border-b border-border-hard/20">
                                                <span className="truncate">{k.replace(/_/g, ' ')}</span>
                                                {ok ? <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /> : <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : v2Result ? (
                                <div className="space-y-2 text-xs font-mono">
                                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                                        {Object.entries(v2Result.category_scores).map(([cat, val]) => (
                                            <div key={cat} className="p-1.5 border border-border-hard bg-surface-alt flex justify-between">
                                                <span className="uppercase">{cat}</span>
                                                <strong>{val}%</strong>
                                            </div>
                                        ))}
                                    </div>
                                    <p className="text-[11px] text-ink-muted">Density: <strong>{v2Result.keyword_density}%</strong> | Words: <strong>{v2Result.word_count}</strong></p>
                                    {v2Result.suggestions.length > 0 && (
                                        <div className="space-y-1 max-h-44 overflow-y-auto pt-1 border-t border-border-hard/20 text-[11px] text-amber-600">
                                            {v2Result.suggestions.map((s, idx) => (
                                                <p key={idx}>• {s}</p>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : null}
                        </BrutalCard>

                        <BlogChecklistPanel
                            seoResult={seoResult}
                            hasCategory={Boolean(form.data.category_id)}
                            hasTags={form.data.tags.trim().length > 0}
                            hasIndonesianTranslation={Boolean(form.data.title_id.trim() && form.data.content_id.replace(/<[^>]*>/g, '').trim())}
                        />

                        {/* Working Desktop / Mobile SERP Preview */}
                        <BrutalCard className="p-5 space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="font-display font-bold text-sm">Google SERP Preview</h2>
                                <div className="flex gap-1">
                                    <button type="button" onClick={() => setSerpDevice('desktop')} className={`p-1.5 border border-border-hard ${serpDevice === 'desktop' ? 'bg-brand-blue text-white' : 'bg-surface'}`} title="Desktop"><Monitor className="w-3.5 h-3.5" /></button>
                                    <button type="button" onClick={() => setSerpDevice('mobile')} className={`p-1.5 border border-border-hard ${serpDevice === 'mobile' ? 'bg-brand-blue text-white' : 'bg-surface'}`} title="Mobile"><Smartphone className="w-3.5 h-3.5" /></button>
                                </div>
                            </div>
                            <div className={`p-3.5 bg-white text-slate-900 border-2 border-border-hard mx-auto transition-all ${serpDevice === 'mobile' ? 'max-w-[300px]' : 'w-full'}`}>
                                <p className="text-[11px] text-slate-600 truncate">
                                    {primaryUrl.replace(/^https?:\/\//, '')} › blog › {form.data.slug || 'slug'}
                                </p>
                                <p className="text-[#1a0dab] font-semibold text-sm leading-snug mt-0.5 line-clamp-2">
                                    {form.data.meta_title_en || form.data.title_en || 'Article Meta Title Preview'}
                                </p>
                                <p className="text-[#4d5156] text-xs mt-1 line-clamp-3">
                                    {form.data.meta_description_en || form.data.excerpt_en || 'Meta description snippet appears here (optimal 140-160 characters).'}
                                </p>
                            </div>
                        </BrutalCard>
                    </div>
                </div>
            </div>
        </AdminLayout>
    );
}
