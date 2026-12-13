import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    Bot,
    CheckCircle2,
    Cloud,
    Database,
    Globe,
    Layout,
    Loader2,
    Mail,
    Palette,
    Play,
    Plus,
    Save,
    Shield,
    Sparkles,
    Trash2,
    User,
    Webhook,
    Wrench,
    XCircle,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import { ImagePickerWithUpload } from '@/components/ImagePickerWithUpload';
import { syncClientCacheEpoch } from '@/lib/realtimeCache';
import type { HeroPhoto, HomepageSection, MediaAsset, PageHeaderConfig, SharedPageProps, SiteProfile } from '@/types';

interface PageHeaderMetaItem {
    key: string;
    route: string;
    label_en: string;
    label_id: string;
}

interface SettingsProps {
    activeTab: string;
    profile: SiteProfile;
    sections: HomepageSection[];
    pageHeaders: Record<string, PageHeaderConfig>;
    pageHeaderMeta: PageHeaderMetaItem[];
    mediaImages: MediaAsset[];
    groups: Record<string, Record<string, string>>;
}

interface SaveStatus {
    saving?: boolean;
    ok?: boolean;
    message?: string;
    savedAt?: string;
}

export default function SettingsIndex({ activeTab, profile, sections, pageHeaders, pageHeaderMeta, mediaImages, groups }: SettingsProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';
    const [tab, setTab] = useState(activeTab || 'profile');
    const [mediaList, setMediaList] = useState<MediaAsset[]>(mediaImages);
    const [testResults, setTestResults] = useState<Record<string, { loading?: boolean; ok?: boolean; message?: string; latency_ms?: number }>>({});
    const [saveStates, setSaveStates] = useState<Record<string, SaveStatus>>({});

    useEffect(() => {
        setMediaList(mediaImages);
    }, [mediaImages]);

    // Profile CMS Form
    const profileForm = useForm({
        full_name: profile?.full_name || '',
        brand_mark: profile?.brand_mark || 'ANGGI.DEV',
        brand_subtitle_en: profile?.brand_subtitle_en || 'AI/ML & Fullstack',
        brand_subtitle_id: profile?.brand_subtitle_id || 'AI/ML & Fullstack',
        headline_en: profile?.headline_en || '',
        headline_id: profile?.headline_id || '',
        subheadline_en: profile?.subheadline_en || '',
        subheadline_id: profile?.subheadline_id || '',
        bio_en: profile?.bio_en || '',
        bio_id: profile?.bio_id || '',
        availability_status: profile?.availability_status || 'available',
        availability_label_en: profile?.availability_label_en || '',
        availability_label_id: profile?.availability_label_id || '',
        location: profile?.location || '',
        email: profile?.email || '',
        phone: profile?.phone || '',
        avatar_media_id: profile?.avatar_media_id || null,
        hero_photos_json: (Array.isArray(profile?.hero_photos_json) ? (profile?.hero_photos_json ?? []) : []) as HeroPhoto[],
        hero_photo_interval_ms: profile?.hero_photo_interval_ms ?? 4500,
        show_hero_stats: profile?.show_hero_stats ?? false,
        hero_stats_json: Array.isArray(profile?.hero_stats_json) ? (profile?.hero_stats_json ?? []) : [],
        primary_cta_json: profile?.primary_cta_json || { label_en: 'Download Resume', label_id: 'Unduh Resume', href: '/resume' },
        secondary_cta_json: profile?.secondary_cta_json || { label_en: 'Explore Projects', label_id: 'Jelajahi Proyek', href: '/projects' },
        meta_defaults_json: {
            title_en: profile?.meta_defaults_json?.title_en || 'Anggi Maulana | Software Engineer',
            title_id: profile?.meta_defaults_json?.title_id || 'Anggi Maulana | Software Engineer',
            description_en: profile?.meta_defaults_json?.description_en || '',
            description_id: profile?.meta_defaults_json?.description_id || '',
        },
        footer_note_en: profile?.footer_note_en || '',
        footer_note_id: profile?.footer_note_id || '',
    });

    const [sectionRows, setSectionRows] = useState<HomepageSection[]>(sections);
    const [headerRows, setHeaderRows] = useState<Record<string, PageHeaderConfig>>(pageHeaders || {});
    const [groupState, setGroupState] = useState<Record<string, Record<string, string>>>(groups);

    useEffect(() => {
        setSectionRows(sections);
    }, [sections]);

    useEffect(() => {
        setHeaderRows(pageHeaders || {});
    }, [pageHeaders]);

    useEffect(() => {
        setGroupState(groups);
    }, [groups]);

    const setGroupField = (group: string, key: string, value: string) => {
        setGroupState((prev) => ({
            ...prev,
            [group]: { ...(prev[group] || {}), [key]: value },
        }));
    };

    const nowStamp = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const putJson = async (key: string, url: string, body: unknown, onSuccess?: (data: Record<string, unknown>) => void) => {
        setSaveStates((prev) => ({ ...prev, [key]: { saving: true } }));
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        try {
            const resp = await fetch(url, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrf,
                    Accept: 'application/json',
                },
                body: JSON.stringify(body),
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok || data.ok === false) {
                const firstErr =
                    data.errors && typeof data.errors === 'object'
                        ? String(Object.values(data.errors as Record<string, string[]>).flat()[0] || '')
                        : '';
                setSaveStates((prev) => ({
                    ...prev,
                    [key]: { saving: false, ok: false, message: firstErr || data.message || `HTTP ${resp.status}: Gagal menyimpan pengaturan.` },
                }));
                return;
            }
            if (typeof data.cacheEpoch === 'string') {
                syncClientCacheEpoch(data.cacheEpoch);
            }
            onSuccess?.(data);
            setSaveStates((prev) => ({
                ...prev,
                [key]: { saving: false, ok: true, message: data.message || 'Tersimpan & langsung diterapkan.', savedAt: nowStamp() },
            }));
            // Refresh shared Inertia site/chatbot props via clean HTTP 200 GET partial reload
            router.reload({ only: ['site', 'chatbot', 'cacheEpoch'] });
        } catch {
            setSaveStates((prev) => ({
                ...prev,
                [key]: { saving: false, ok: false, message: 'Gagal menghubungi server saat menyimpan pengaturan.' },
            }));
        }
    };

    const saveProfile = (e: React.FormEvent) => {
        e.preventDefault();
        putJson('profile', `/${prefix}/settings/profile`, profileForm.data);
    };

    const saveSections = () => {
        putJson('sections', `/${prefix}/settings/sections`, { sections: sectionRows }, (data) => {
            if (Array.isArray(data.sections)) {
                setSectionRows(data.sections as HomepageSection[]);
            }
        });
    };

    const saveGroup = (group: string) => {
        putJson(group, `/${prefix}/settings/group/${group}`, groupState[group] || {}, (data) => {
            if (data.data && typeof data.data === 'object') {
                setGroupState((prev) => ({ ...prev, [group]: data.data as Record<string, string> }));
            }
            if (group === 'theme') {
                const th = (data.data as Record<string, string>) || groupState.theme || {};
                const styleEl = document.getElementById('dynamic-theme-vars');
                if (styleEl) {
                    styleEl.textContent = `:root:not(.dark) { --am-brand-blue: ${th.primary_blue || '#1D4ED8'}; --am-brand-sky: ${th.accent_sky || '#0284C7'}; --am-canvas: ${th.canvas_light || '#F4F7FC'}; }`;
                }
            }
        });
    };

    const runTestConnection = async (target: string, payload: Record<string, unknown> = {}) => {
        setTestResults((prev) => ({ ...prev, [target]: { loading: true } }));
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        try {
            const resp = await fetch(`/${prefix}/settings/test/${target}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
                body: JSON.stringify(payload),
            });
            const data = await resp.json();
            setTestResults((prev) => ({
                ...prev,
                [target]: { loading: false, ok: Boolean(data.ok), message: data.message, latency_ms: data.latency_ms },
            }));
        } catch {
            setTestResults((prev) => ({
                ...prev,
                [target]: { loading: false, ok: false, message: 'Gagal menghubungi endpoint uji koneksi.' },
            }));
        }
    };

    const setHeaderField = (pageKey: string, field: keyof PageHeaderConfig, value: string) => {
        setHeaderRows((prev) => ({
            ...prev,
            [pageKey]: {
                ...(prev[pageKey] || {
                    eyebrow_en: '',
                    eyebrow_id: '',
                    title_en: '',
                    title_id: '',
                    subtitle_en: '',
                    subtitle_id: '',
                }),
                [field]: value,
            },
        }));
    };

    const savePageHeaders = () => {
        const flatPayload: Record<string, string> = {};
        Object.entries(headerRows).forEach(([pageKey, cfg]) => {
            flatPayload[`${pageKey}.eyebrow_en`] = (cfg.eyebrow_en || '').trim();
            flatPayload[`${pageKey}.eyebrow_id`] = (cfg.eyebrow_id || '').trim();
            flatPayload[`${pageKey}.title_en`] = (cfg.title_en || '').trim();
            flatPayload[`${pageKey}.title_id`] = (cfg.title_id || '').trim();
            flatPayload[`${pageKey}.subtitle_en`] = (cfg.subtitle_en || '').trim();
            flatPayload[`${pageKey}.subtitle_id`] = (cfg.subtitle_id || '').trim();
        });
        putJson('page_headers', `/${prefix}/settings/group/page_headers`, flatPayload);
    };

    const tabs = [
        { id: 'profile', label: isId ? 'Profil & Hero' : 'Profile & Hero', icon: User },
        { id: 'sections', label: isId ? 'Susunan Beranda' : 'Homepage Sections', icon: Layout },
        { id: 'page_headers', label: isId ? 'Header Semua Halaman' : 'All Page Headers', icon: Sparkles },
        { id: 'general', label: isId ? 'Umum & Tema' : 'General & Theme', icon: Palette },
        { id: 'r2', label: 'Cloudflare R2', icon: Cloud },
        { id: 'vector_db', label: 'Vector DB & Chatbot', icon: Database },
        { id: 'smtp', label: 'SMTP & Webhook', icon: Mail },
        { id: 'seo', label: 'SEO, AI Helper & Giscus', icon: Globe },
        { id: 'security', label: 'Turnstile & Maintenance', icon: Shield },
    ];

    const renderSaveBanner = (key: string) => {
        const s = saveStates[key];
        if (!s || s.saving || !s.message) return null;
        return (
            <div
                className={`p-3 border-2 border-border-hard text-xs font-mono flex items-center justify-between gap-2 ${
                    s.ok
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-100 dark:bg-red-950/70 text-red-900 dark:text-red-200'
                }`}
            >
                <span className="inline-flex items-center gap-2">
                    {s.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                    <span>{s.message}</span>
                </span>
                {s.savedAt && <span className="text-[10px] opacity-80 shrink-0">HTTP 200 | {s.savedAt}</span>}
            </div>
        );
    };

    const renderTestBanner = (target: string) => {
        const r = testResults[target];
        if (!r || r.loading) return null;
        return (
            <div
                className={`p-3 border-2 border-border-hard text-xs font-mono flex items-center gap-2 ${
                    r.ok
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200'
                        : 'bg-red-100 dark:bg-red-950/70 text-red-900 dark:text-red-200'
                }`}
            >
                {r.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>{r.message}</span>
            </div>
        );
    };

    return (
        <AdminLayout title={isId ? 'Pengaturan Sistem' : 'System Settings'}>
            <Head title={isId ? 'Pengaturan Sistem' : 'System Settings'} />
            <div className="space-y-6">
                {/* Tabs */}
                <div className="flex flex-wrap gap-2">
                    {tabs.map((t) => {
                        const Icon = t.icon;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                    setTab(t.id);
                                    const url = new URL(window.location.href);
                                    url.searchParams.set('tab', t.id);
                                    window.history.replaceState({}, '', url.toString());
                                }}
                                className={`brutal-btn px-3.5 py-2 text-xs ${tab === t.id ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                            >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{t.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* TAB 1: PROFILE & HERO */}
                {tab === 'profile' && (
                    <BrutalCard className="p-6 space-y-5">
                        <h2 className="font-display font-bold text-xl">{isId ? 'Profil & Pengaturan Hero Beranda' : 'Profile & Hero Section Settings'}</h2>
                        <form onSubmit={saveProfile} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Full Name</label>
                                    <input placeholder="e.g. Anggi Maulana" className="brutal-input" value={profileForm.data.full_name} onChange={(e) => profileForm.setData('full_name', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Brand Mark</label>
                                    <input placeholder="e.g. ANGGI.DEV" className="brutal-input" value={profileForm.data.brand_mark} onChange={(e) => profileForm.setData('brand_mark', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Location</label>
                                    <input placeholder="e.g. Indramayu, West Java, Indonesia" className="brutal-input" value={profileForm.data.location} onChange={(e) => profileForm.setData('location', e.target.value)} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Headline (EN)</label>
                                    <input placeholder="e.g. AI/ML & Fullstack Software Engineer" className="brutal-input" value={profileForm.data.headline_en} onChange={(e) => profileForm.setData('headline_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Headline (ID)</label>
                                    <input placeholder="Contoh: AI/ML & Fullstack Software Engineer" className="brutal-input" value={profileForm.data.headline_id} onChange={(e) => profileForm.setData('headline_id', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Subheadline (EN)</label>
                                    <textarea rows={2} placeholder="Short specialization line shown below the headline..." className="brutal-input" value={profileForm.data.subheadline_en} onChange={(e) => profileForm.setData('subheadline_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Subheadline (ID)</label>
                                    <textarea rows={2} placeholder="Baris spesialisasi singkat di bawah headline..." className="brutal-input" value={profileForm.data.subheadline_id} onChange={(e) => profileForm.setData('subheadline_id', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Bio (EN)</label>
                                    <textarea rows={3} placeholder="Concise professional summary for recruiters and clients..." className="brutal-input" value={profileForm.data.bio_en} onChange={(e) => profileForm.setData('bio_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Bio (ID)</label>
                                    <textarea rows={3} placeholder="Ringkasan profesional singkat untuk rekruter dan klien..." className="brutal-input" value={profileForm.data.bio_id} onChange={(e) => profileForm.setData('bio_id', e.target.value)} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Availability Label (EN)</label>
                                    <input placeholder="e.g. Open for Software / ML Engineering Roles" className="brutal-input" value={profileForm.data.availability_label_en} onChange={(e) => profileForm.setData('availability_label_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Availability Label (ID)</label>
                                    <input placeholder="Contoh: Terbuka untuk Peran Software / ML Engineer" className="brutal-input" value={profileForm.data.availability_label_id} onChange={(e) => profileForm.setData('availability_label_id', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Hero Avatar Fallback</label>
                                    <ImagePickerWithUpload
                                        value={profileForm.data.avatar_media_id || ''}
                                        fallbackUrl={profile?.avatar_url}
                                        mediaImages={mediaList}
                                        adminPrefix={prefix}
                                        folder="profile"
                                        locale={locale}
                                        placeholder="Default Portrait Photo"
                                        onChange={(mediaId) => profileForm.setData('avatar_media_id', mediaId ? Number(mediaId) : null)}
                                        onUploaded={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                                    />
                                </div>
                            </div>

                            {/* Brand Subtitle, Homepage Browser Tab Title & Footer Copy */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t-2 border-border-hard/30">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Homepage Browser Title (EN)</label>
                                    <input
                                        className="brutal-input text-xs"
                                        placeholder="Anggi Maulana | Software Engineer"
                                        value={profileForm.data.meta_defaults_json.title_en}
                                        onChange={(e) => profileForm.setData('meta_defaults_json', { ...profileForm.data.meta_defaults_json, title_en: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Homepage Browser Title (ID)</label>
                                    <input
                                        className="brutal-input text-xs"
                                        placeholder="Anggi Maulana | Software Engineer"
                                        value={profileForm.data.meta_defaults_json.title_id}
                                        onChange={(e) => profileForm.setData('meta_defaults_json', { ...profileForm.data.meta_defaults_json, title_id: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Navbar Subtitle (EN)</label>
                                    <input className="brutal-input text-xs" placeholder="AI/ML & Fullstack" value={profileForm.data.brand_subtitle_en} onChange={(e) => profileForm.setData('brand_subtitle_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Navbar Subtitle (ID)</label>
                                    <input className="brutal-input text-xs" placeholder="AI/ML & Fullstack" value={profileForm.data.brand_subtitle_id} onChange={(e) => profileForm.setData('brand_subtitle_id', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Footer Note (EN)</label>
                                    <input className="brutal-input text-xs" placeholder="AI/ML & Fullstack Software Engineering — Indramayu, Indonesia" value={profileForm.data.footer_note_en} onChange={(e) => profileForm.setData('footer_note_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Footer Note (ID)</label>
                                    <input className="brutal-input text-xs" placeholder="Rekayasa Perangkat Lunak AI/ML & Fullstack — Indramayu, Indonesia" value={profileForm.data.footer_note_id} onChange={(e) => profileForm.setData('footer_note_id', e.target.value)} />
                                </div>
                            </div>

                            {/* Rotating Multi-Photo Hero Gallery Manager */}
                            <div className="p-4 border-2 border-border-hard bg-surface-alt space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <h3 className="font-display font-bold text-sm">Hero Multi-Photo Carousel</h3>
                                        <p className="font-mono text-[11px] text-ink-muted">Pilih foto dari Media Library untuk carousel halaman depan beserta posisi fokus framing.</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <label className="font-mono text-[11px] font-bold" title="0 = Manual arrows only">Interval (ms, 0=manual):</label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={20000}
                                            step={500}
                                            placeholder="4500"
                                            value={profileForm.data.hero_photo_interval_ms}
                                            onChange={(e) => profileForm.setData('hero_photo_interval_ms', Number(e.target.value))}
                                            className="brutal-input w-24 py-1 text-xs font-mono"
                                        />
                                        <button
                                            type="button"
                                            onClick={() =>
                                                profileForm.setData('hero_photos_json', [
                                                    ...profileForm.data.hero_photos_json,
                                                    {
                                                        media_id: mediaImages[0]?.id || null,
                                                        url: mediaImages[0]?.url || '',
                                                        focal_point: 'center',
                                                        caption_en: '',
                                                        caption_id: '',
                                                    },
                                                ])
                                            }
                                            className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                                        >
                                            <Plus className="w-3.5 h-3.5" /> Add Photo
                                        </button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    {profileForm.data.hero_photos_json.map((ph, idx) => (
                                        <div key={idx} className="p-2.5 bg-surface border-2 border-border-hard grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                                            <div className="md:col-span-5">
                                                <ImagePickerWithUpload
                                                    value={ph.media_id || ''}
                                                    fallbackUrl={ph.url}
                                                    mediaImages={mediaList}
                                                    adminPrefix={prefix}
                                                    folder="hero"
                                                    locale={locale}
                                                    compact
                                                    placeholder="Select or upload hero photo..."
                                                    onChange={(mid, matched) => {
                                                        const copy = [...profileForm.data.hero_photos_json];
                                                        copy[idx] = {
                                                            ...ph,
                                                            media_id: mid ? Number(mid) : null,
                                                            url: matched?.url || (mid ? ph.url : ''),
                                                        };
                                                        profileForm.setData('hero_photos_json', copy);
                                                    }}
                                                    onUploaded={(asset) => setMediaList((prev) => [asset, ...prev.filter((m) => m.id !== asset.id)])}
                                                />
                                            </div>
                                            <div className="md:col-span-2">
                                                <select
                                                    className="brutal-input py-1.5 text-xs font-bold"
                                                    value={ph.focal_point || 'center'}
                                                    onChange={(e) => {
                                                        const copy = [...profileForm.data.hero_photos_json];
                                                        copy[idx] = { ...ph, focal_point: e.target.value as 'center' | 'top' | 'bottom' };
                                                        profileForm.setData('hero_photos_json', copy);
                                                    }}
                                                >
                                                    <option value="center">Focus: Center</option>
                                                    <option value="top">Focus: Top</option>
                                                    <option value="bottom">Focus: Bottom</option>
                                                </select>
                                            </div>
                                            <div className="md:col-span-4">
                                                <input
                                                    placeholder="Optional photo caption..."
                                                    className="brutal-input py-1.5 text-xs"
                                                    value={ph.caption_en || ''}
                                                    onChange={(e) => {
                                                        const copy = [...profileForm.data.hero_photos_json];
                                                        copy[idx] = { ...ph, caption_en: e.target.value, caption_id: e.target.value };
                                                        profileForm.setData('hero_photos_json', copy);
                                                    }}
                                                />
                                            </div>
                                            <div className="md:col-span-1 flex justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => profileForm.setData('hero_photos_json', profileForm.data.hero_photos_json.filter((_, i) => i !== idx))}
                                                    className="brutal-btn bg-red-700 text-white p-1.5"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Hero CTA Buttons */}
                            <div className="p-4 border-2 border-border-hard bg-surface-alt space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="font-display font-bold text-sm">Hero CTA Buttons &amp; Social Channels</h3>
                                        <p className="font-mono text-[11px] text-ink-muted">
                                            Atur teks &amp; tautan tombol utama/sekunder di Hero. Sosial media Hero diatur di menu Content → Social Links.
                                        </p>
                                    </div>
                                    <a href={`/${prefix}/content`} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">
                                        Manage Hero Socials →
                                    </a>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Primary CTA (EN)</label>
                                        <input
                                            placeholder="e.g. Download Resume"
                                            className="brutal-input py-1.5 text-xs"
                                            value={profileForm.data.primary_cta_json?.label_en || ''}
                                            onChange={(e) => profileForm.setData('primary_cta_json', { ...profileForm.data.primary_cta_json, label_en: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Primary CTA (ID)</label>
                                        <input
                                            placeholder="Contoh: Unduh Resume"
                                            className="brutal-input py-1.5 text-xs"
                                            value={profileForm.data.primary_cta_json?.label_id || ''}
                                            onChange={(e) => profileForm.setData('primary_cta_json', { ...profileForm.data.primary_cta_json, label_id: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Primary CTA URL</label>
                                        <input
                                            placeholder="/resume"
                                            className="brutal-input py-1.5 text-xs font-mono"
                                            value={profileForm.data.primary_cta_json?.href || ''}
                                            onChange={(e) => profileForm.setData('primary_cta_json', { ...profileForm.data.primary_cta_json, href: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Secondary CTA (EN)</label>
                                        <input
                                            placeholder="e.g. Explore Projects"
                                            className="brutal-input py-1.5 text-xs"
                                            value={profileForm.data.secondary_cta_json?.label_en || ''}
                                            onChange={(e) => profileForm.setData('secondary_cta_json', { ...profileForm.data.secondary_cta_json, label_en: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Secondary CTA (ID)</label>
                                        <input
                                            placeholder="Contoh: Jelajahi Proyek"
                                            className="brutal-input py-1.5 text-xs"
                                            value={profileForm.data.secondary_cta_json?.label_id || ''}
                                            onChange={(e) => profileForm.setData('secondary_cta_json', { ...profileForm.data.secondary_cta_json, label_id: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">Secondary CTA URL</label>
                                        <input
                                            placeholder="/projects"
                                            className="brutal-input py-1.5 text-xs font-mono"
                                            value={profileForm.data.secondary_cta_json?.href || ''}
                                            onChange={(e) => profileForm.setData('secondary_cta_json', { ...profileForm.data.secondary_cta_json, href: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Hero KPI Stats Strip */}
                            <div className="p-4 border-2 border-border-hard bg-surface-alt space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <label className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={profileForm.data.show_hero_stats}
                                            onChange={(e) => profileForm.setData('show_hero_stats', e.target.checked)}
                                            className="w-4 h-4 accent-brand-blue"
                                        />
                                        <span>Show Compact KPI Stats Strip Below Hero</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            profileForm.setData('hero_stats_json', [
                                                ...profileForm.data.hero_stats_json,
                                                { label_en: 'Metric', label_id: 'Metrik', value: '0', source: 'projects_count', icon: 'Layers' },
                                            ])
                                        }
                                        className="brutal-btn bg-surface text-ink px-3 py-1 text-xs"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> Add Metric
                                    </button>
                                </div>
                                <div className="space-y-2">
                                    {profileForm.data.hero_stats_json.map((st, idx) => (
                                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                            <input placeholder="Label EN" className="brutal-input sm:col-span-3 py-1.5 text-xs" value={st.label_en} onChange={(e) => { const c = [...profileForm.data.hero_stats_json]; c[idx] = { ...st, label_en: e.target.value }; profileForm.setData('hero_stats_json', c); }} />
                                            <input placeholder="Label ID" className="brutal-input sm:col-span-3 py-1.5 text-xs" value={st.label_id} onChange={(e) => { const c = [...profileForm.data.hero_stats_json]; c[idx] = { ...st, label_id: e.target.value }; profileForm.setData('hero_stats_json', c); }} />
                                            <select
                                                className="brutal-input sm:col-span-3 py-1.5 text-xs font-bold"
                                                value={st.source || 'manual'}
                                                onChange={(e) => { const c = [...profileForm.data.hero_stats_json]; c[idx] = { ...st, source: e.target.value }; profileForm.setData('hero_stats_json', c); }}
                                            >
                                                <option value="projects_count">Live DB: Projects</option>
                                                <option value="certifications_count">Live DB: Certs</option>
                                                <option value="skills_count">Live DB: Skills</option>
                                                <option value="experiences_count">Live DB: Experiences</option>
                                                <option value="articles_count">Live DB: Articles</option>
                                                <option value="cv_downloads">Live DB: CV Downloads</option>
                                                <option value="manual">Custom Value</option>
                                            </select>
                                            <input
                                                placeholder={st.source && st.source !== 'manual' ? 'Auto from DB' : 'Value'}
                                                disabled={Boolean(st.source && st.source !== 'manual')}
                                                className="brutal-input sm:col-span-2 py-1.5 text-xs font-mono font-bold disabled:opacity-60"
                                                value={st.source && st.source !== 'manual' ? 'AUTO' : st.value}
                                                onChange={(e) => { const c = [...profileForm.data.hero_stats_json]; c[idx] = { ...st, value: e.target.value }; profileForm.setData('hero_stats_json', c); }}
                                            />
                                            <button type="button" onClick={() => profileForm.setData('hero_stats_json', profileForm.data.hero_stats_json.filter((_, i) => i !== idx))} className="brutal-btn sm:col-span-1 bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {renderSaveBanner('profile')}

                            <button type="submit" disabled={saveStates.profile?.saving} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs">
                                {saveStates.profile?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.profile?.saving ? 'Menyimpan...' : isId ? 'Simpan Profil & Hero' : 'Save Profile & Hero'}</span>
                            </button>
                        </form>
                    </BrutalCard>
                )}

                {/* TAB 2B: DYNAMIC PAGE HEADERS (ALL PUBLIC PAGES) */}
                {tab === 'page_headers' && (
                    <BrutalCard className="p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="font-display font-bold text-xl">
                                    {isId ? 'Header & Copywriting Semua Halaman Publik' : 'Dynamic Headers for All Public Pages'}
                                </h2>
                                <p className="text-xs font-mono text-ink-muted">
                                    {isId
                                        ? 'Ubah Eyebrow, Judul, dan Subjudul (EN/ID) untuk Blog, Proyek, Pengalaman, Pendidikan, Sertifikasi, Keahlian, Resume, FAQ, dan Kontak.'
                                        : 'Customize Eyebrow, Title, and Subtitle (EN/ID) across Blog, Projects, Experience, Education, Certifications, Skills, Resume, FAQ, and Contact.'}
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={saveStates.page_headers?.saving}
                                onClick={savePageHeaders}
                                className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                            >
                                {saveStates.page_headers?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.page_headers?.saving ? 'Menyimpan...' : isId ? 'Simpan Semua Header' : 'Save All Headers'}</span>
                            </button>
                        </div>

                        {renderSaveBanner('page_headers')}

                        <div className="space-y-4">
                            {(pageHeaderMeta || []).map((meta) => {
                                const row = headerRows[meta.key] || {
                                    eyebrow_en: '',
                                    eyebrow_id: '',
                                    title_en: '',
                                    title_id: '',
                                    subtitle_en: '',
                                    subtitle_id: '',
                                };
                                return (
                                    <div key={meta.key} className="p-4 border-2 border-border-hard bg-surface-alt space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <BrutalBadge variant="blue">{meta.route}</BrutalBadge>
                                                <span className="font-display font-bold text-sm text-ink">
                                                    {isId ? meta.label_id : meta.label_en}
                                                </span>
                                            </div>
                                            <a
                                                href={meta.route}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-mono text-[11px] font-bold text-brand-blue hover:underline"
                                            >
                                                {isId ? 'Buka Halaman →' : 'Open Page →'}
                                            </a>
                                        </div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                            <input
                                                placeholder="Eyebrow (EN)"
                                                className="brutal-input py-1.5 text-xs font-mono"
                                                value={row.eyebrow_en}
                                                onChange={(e) => setHeaderField(meta.key, 'eyebrow_en', e.target.value)}
                                            />
                                            <input
                                                placeholder="Eyebrow (ID)"
                                                className="brutal-input py-1.5 text-xs font-mono"
                                                value={row.eyebrow_id}
                                                onChange={(e) => setHeaderField(meta.key, 'eyebrow_id', e.target.value)}
                                            />
                                            <input
                                                placeholder="Judul Halaman (EN)"
                                                className="brutal-input py-1.5 text-xs font-bold"
                                                value={row.title_en}
                                                onChange={(e) => setHeaderField(meta.key, 'title_en', e.target.value)}
                                            />
                                            <input
                                                placeholder="Judul Halaman (ID)"
                                                className="brutal-input py-1.5 text-xs font-bold"
                                                value={row.title_id}
                                                onChange={(e) => setHeaderField(meta.key, 'title_id', e.target.value)}
                                            />
                                            <textarea
                                                rows={2}
                                                placeholder="Deskripsi / Subjudul (EN)"
                                                className="brutal-input py-1.5 text-xs"
                                                value={row.subtitle_en}
                                                onChange={(e) => setHeaderField(meta.key, 'subtitle_en', e.target.value)}
                                            />
                                            <textarea
                                                rows={2}
                                                placeholder="Deskripsi / Subjudul (ID)"
                                                className="brutal-input py-1.5 text-xs"
                                                value={row.subtitle_id}
                                                onChange={(e) => setHeaderField(meta.key, 'subtitle_id', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </BrutalCard>
                )}

                {/* TAB 2: HOMEPAGE SECTIONS */}
                {tab === 'sections' && (
                    <BrutalCard className="p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="font-display font-bold text-xl">{isId ? 'Pengaturan Section Beranda' : 'Homepage Sections Manager'}</h2>
                                <p className="text-xs font-mono text-ink-muted">Atur urutan, eyebrow, judul, deskripsi (EN/ID), visibilitas, dan jumlah item tiap section.</p>
                            </div>
                            <button
                                type="button"
                                disabled={saveStates.sections?.saving}
                                onClick={saveSections}
                                className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                            >
                                {saveStates.sections?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.sections?.saving ? 'Menyimpan...' : isId ? 'Simpan Susunan' : 'Save Layout'}</span>
                            </button>
                        </div>

                        {renderSaveBanner('sections')}

                        <div className="space-y-3">
                            {sectionRows.map((sec, idx) => (
                                <div key={sec.id} className="p-4 border-2 border-border-hard bg-surface-alt space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-[11px] font-bold uppercase text-ink-muted">Order</span>
                                            <input
                                                type="number"
                                                min={1}
                                                max={50}
                                                placeholder="1"
                                                value={sec.sort_order}
                                                onChange={(e) => {
                                                    const copy = [...sectionRows];
                                                    copy[idx] = { ...sec, sort_order: Number(e.target.value) };
                                                    setSectionRows(copy);
                                                }}
                                                className="brutal-input w-16 py-1 text-xs font-mono text-center"
                                            />
                                            <BrutalBadge variant="blue">{sec.section_key}</BrutalBadge>
                                            {sec.section_key === 'services' && (
                                                <a
                                                    href={`/${prefix}/content?tab=services`}
                                                    className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-[11px]"
                                                >
                                                    {isId ? 'Kelola Data Layanan (Maks 6) →' : 'Manage Capabilities (Max 6) →'}
                                                </a>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-mono text-[11px] font-bold uppercase text-ink-muted">
                                                    {sec.section_key === 'services' ? 'Max (1-6)' : 'Max Items'}
                                                </span>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={sec.section_key === 'services' ? 6 : 12}
                                                    placeholder={sec.section_key === 'services' ? '6' : '3'}
                                                    value={sec.max_items}
                                                    onChange={(e) => {
                                                        const copy = [...sectionRows];
                                                        const cap = sec.section_key === 'services' ? 6 : 12;
                                                        copy[idx] = { ...sec, max_items: Math.min(cap, Math.max(1, Number(e.target.value) || 1)) };
                                                        setSectionRows(copy);
                                                    }}
                                                    className="brutal-input w-16 py-1 text-xs font-mono text-center"
                                                />
                                            </div>
                                            <label className="inline-flex items-center gap-2 text-xs font-mono font-bold cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={sec.is_visible}
                                                    onChange={(e) => {
                                                        const copy = [...sectionRows];
                                                        copy[idx] = { ...sec, is_visible: e.target.checked };
                                                        setSectionRows(copy);
                                                    }}
                                                    className="w-4 h-4 accent-brand-blue"
                                                />
                                                <span>{sec.is_visible ? 'VISIBLE' : 'HIDDEN'}</span>
                                            </label>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                        <input
                                            value={sec.eyebrow_en || ''}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, eyebrow_en: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs font-mono"
                                            placeholder="Eyebrow EN (e.g. FEATURED WORK)"
                                        />
                                        <input
                                            value={sec.eyebrow_id || ''}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, eyebrow_id: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs font-mono"
                                            placeholder="Eyebrow ID (Contoh: KARYA UNGGULAN)"
                                        />
                                        <input
                                            value={sec.title_en}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, title_en: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs font-bold"
                                            placeholder="Section Title (EN)"
                                        />
                                        <input
                                            value={sec.title_id}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, title_id: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs font-bold"
                                            placeholder="Judul Section (ID)"
                                        />
                                        <input
                                            value={sec.subtitle_en || ''}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, subtitle_en: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs"
                                            placeholder="Optional Subtitle (EN)"
                                        />
                                        <input
                                            value={sec.subtitle_id || ''}
                                            onChange={(e) => { const copy = [...sectionRows]; copy[idx] = { ...sec, subtitle_id: e.target.value }; setSectionRows(copy); }}
                                            className="brutal-input py-1.5 text-xs"
                                            placeholder="Subjudul Opsional (ID)"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </BrutalCard>
                )}

                {/* TAB 3: GENERAL & THEME */}
                {tab === 'general' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg">General Site Settings</h2>
                            <div className="space-y-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Site Name</label>
                                    <input placeholder="e.g. Anggi Maulana" className="brutal-input" value={groupState.general?.site_name || ''} onChange={(e) => setGroupField('general', 'site_name', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Tagline (EN)</label>
                                    <input placeholder="e.g. AI/ML & Fullstack Software Engineer" className="brutal-input" value={groupState.general?.tagline_en || ''} onChange={(e) => setGroupField('general', 'tagline_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Tagline (ID)</label>
                                    <input className="brutal-input" placeholder="Contoh: AI/ML & Fullstack Software Engineer" value={groupState.general?.tagline_id || ''} onChange={(e) => setGroupField('general', 'tagline_id', e.target.value)} />
                                </div>
                                <label className="inline-flex items-center gap-2 text-xs font-mono font-bold pt-1 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={groupState.general?.show_skill_years === '1' || groupState.general?.show_skill_years === 'true'}
                                        onChange={(e) => setGroupField('general', 'show_skill_years', e.target.checked ? '1' : '0')}
                                        className="w-4 h-4 accent-brand-blue"
                                    />
                                    <span>Tampilkan Lama Pengalaman (Tahun) pada Kartu Keahlian</span>
                                </label>
                            </div>
                            {renderSaveBanner('general')}
                            <button type="button" disabled={saveStates.general?.saving} onClick={() => saveGroup('general')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                {saveStates.general?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.general?.saving ? 'Menyimpan...' : 'Save General'}</span>
                            </button>
                        </BrutalCard>

                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg">Appearance &amp; Theme Tokens</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Primary Blue</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(groupState.theme?.primary_blue || '') ? groupState.theme?.primary_blue : '#1D4ED8'} onChange={(e) => setGroupField('theme', 'primary_blue', e.target.value)} className="w-10 h-10 border-2 border-border-hard cursor-pointer" />
                                        <input className="brutal-input font-mono text-xs" placeholder="#1D4ED8" value={groupState.theme?.primary_blue || '#1D4ED8'} onChange={(e) => setGroupField('theme', 'primary_blue', e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Accent Sky</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(groupState.theme?.accent_sky || '') ? groupState.theme?.accent_sky : '#0284C7'} onChange={(e) => setGroupField('theme', 'accent_sky', e.target.value)} className="w-10 h-10 border-2 border-border-hard cursor-pointer" />
                                        <input className="brutal-input font-mono text-xs" placeholder="#0284C7" value={groupState.theme?.accent_sky || '#0284C7'} onChange={(e) => setGroupField('theme', 'accent_sky', e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Canvas Light</label>
                                    <div className="flex items-center gap-2">
                                        <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(groupState.theme?.canvas_light || '') ? groupState.theme?.canvas_light : '#F4F7FC'} onChange={(e) => setGroupField('theme', 'canvas_light', e.target.value)} className="w-10 h-10 border-2 border-border-hard cursor-pointer" />
                                        <input className="brutal-input font-mono text-xs" placeholder="#F4F7FC" value={groupState.theme?.canvas_light || '#F4F7FC'} onChange={(e) => setGroupField('theme', 'canvas_light', e.target.value)} />
                                    </div>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Default Theme Mode</label>
                                    <select className="brutal-input text-xs font-bold" value={groupState.theme?.default_mode || 'light'} onChange={(e) => setGroupField('theme', 'default_mode', e.target.value)}>
                                        <option value="light">Light Mode (Default)</option>
                                        <option value="dark">Dark Midnight Navy</option>
                                    </select>
                                </div>
                            </div>
                            {renderSaveBanner('theme')}
                            <button type="button" disabled={saveStates.theme?.saving} onClick={() => saveGroup('theme')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                {saveStates.theme?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.theme?.saving ? 'Menyimpan...' : 'Save Theme'}</span>
                            </button>
                        </BrutalCard>
                    </div>
                )}

                {/* TAB 4: CLOUDFLARE R2 */}
                {tab === 'r2' && (
                    <BrutalCard className="p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="font-display font-bold text-xl">Cloudflare R2 Object Storage &amp; CDN</h2>
                                <p className="text-xs font-mono text-ink-muted">Kredensial tersimpan terenkripsi AES-256. Gunakan Uji Koneksi untuk verifikasi akses bucket &amp; CDN.</p>
                            </div>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input
                                    type="checkbox"
                                    checked={groupState.r2?.enabled === '1'}
                                    onChange={(e) => setGroupField('r2', 'enabled', e.target.checked ? '1' : '0')}
                                    className="w-4 h-4 accent-brand-blue"
                                />
                                <span>ENABLE R2 AS ACTIVE DISK</span>
                            </label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block font-mono text-xs font-bold uppercase mb-1">Access Key ID</label>
                                <input placeholder="e.g. a1b2c3d4e5f6g7h8i9j0..." className="brutal-input font-mono" value={groupState.r2?.access_key_id || ''} onChange={(e) => setGroupField('r2', 'access_key_id', e.target.value)} />
                            </div>
                            <div>
                                <label className="block font-mono text-xs font-bold uppercase mb-1">Secret Access Key (Encrypted)</label>
                                <input type="password" className="brutal-input font-mono" value={groupState.r2?.secret_access_key || ''} onChange={(e) => setGroupField('r2', 'secret_access_key', e.target.value)} placeholder="Kosongkan / biarkan bertanda **** untuk tetap memakai key lama" />
                            </div>
                            <div>
                                <label className="block font-mono text-xs font-bold uppercase mb-1">Bucket Name</label>
                                <input placeholder="e.g. anggi-portfolio-media" className="brutal-input font-mono" value={groupState.r2?.bucket || ''} onChange={(e) => setGroupField('r2', 'bucket', e.target.value)} />
                            </div>
                            <div>
                                <label className="block font-mono text-xs font-bold uppercase mb-1">S3 Endpoint URL</label>
                                <input className="brutal-input font-mono" value={groupState.r2?.endpoint || ''} onChange={(e) => setGroupField('r2', 'endpoint', e.target.value)} placeholder="https://<account_id>.r2.cloudflarestorage.com" />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block font-mono text-xs font-bold uppercase mb-1">Public Custom CDN Domain</label>
                                <input className="brutal-input font-mono" value={groupState.r2?.public_url || ''} onChange={(e) => setGroupField('r2', 'public_url', e.target.value)} placeholder="https://cdn.anggimaulana.my.id" />
                            </div>
                        </div>

                        {renderSaveBanner('r2')}
                        {renderTestBanner('r2')}

                        <div className="flex flex-wrap gap-3">
                            <button type="button" disabled={saveStates.r2?.saving} onClick={() => saveGroup('r2')} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs">
                                {saveStates.r2?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                <span>{saveStates.r2?.saving ? 'Menyimpan...' : 'Save R2 Settings'}</span>
                            </button>
                            <button
                                type="button"
                                disabled={testResults.r2?.loading}
                                onClick={() => runTestConnection('r2', groupState.r2 || {})}
                                className="brutal-btn bg-emerald-600 text-white px-5 py-2.5 text-xs"
                            >
                                {testResults.r2?.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                <span>Test R2 Connection</span>
                            </button>
                        </div>
                    </BrutalCard>
                )}

                {/* TAB 5: VECTOR DB & CHATBOT */}
                {tab === 'vector_db' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                                <Database className="w-5 h-5 text-brand-blue" />
                                <span>Vector Database Engine</span>
                            </h2>
                            <div className="space-y-3">
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Vector Driver</label>
                                    <select className="brutal-input font-mono text-xs" value={groupState.vector_db?.driver || 'mariadb_hybrid'} onChange={(e) => setGroupField('vector_db', 'driver', e.target.value)}>
                                        <option value="mariadb_hybrid">Native Local Vector / Hybrid Search (Default)</option>
                                        <option value="pgvector_rest">PostgreSQL pgvector Cloud (Supabase / Neon REST)</option>
                                        <option value="qdrant">Qdrant Cloud Vector DB</option>
                                        <option value="upstash">Upstash Vector</option>
                                        <option value="pinecone">Pinecone Vector DB</option>
                                    </select>
                                </div>
                                {groupState.vector_db?.driver !== 'mariadb_hybrid' && (
                                    <>
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">Endpoint URL</label>
                                            <input placeholder="https://xxx.qdrant.io atau endpoint vector DB" className="brutal-input font-mono" value={groupState.vector_db?.endpoint || ''} onChange={(e) => setGroupField('vector_db', 'endpoint', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">Collection / Index Name</label>
                                            <input placeholder="portfolio_kb" className="brutal-input font-mono" value={groupState.vector_db?.collection || 'portfolio_kb'} onChange={(e) => setGroupField('vector_db', 'collection', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">API Key (Encrypted)</label>
                                            <input type="password" placeholder="Masukkan API Key Vector DB..." className="brutal-input font-mono" value={groupState.vector_db?.api_key || ''} onChange={(e) => setGroupField('vector_db', 'api_key', e.target.value)} />
                                        </div>
                                    </>
                                )}
                            </div>
                            {renderSaveBanner('vector_db')}
                            {renderTestBanner('vector_db')}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={saveStates.vector_db?.saving} onClick={() => saveGroup('vector_db')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    {saveStates.vector_db?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    <span>Save Vector Config</span>
                                </button>
                                <button type="button" disabled={testResults.vector_db?.loading} onClick={() => runTestConnection('vector_db', groupState.vector_db || {})} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs">
                                    {testResults.vector_db?.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                    <span>Test Vector DB</span>
                                </button>
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                                <Bot className="w-5 h-5 text-brand-blue" />
                                <span>RAG Chatbot Quota &amp; Greeting</span>
                            </h2>
                            <div className="space-y-3">
                                <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                    <input type="checkbox" checked={groupState.chatbot?.enabled === '1'} onChange={(e) => setGroupField('chatbot', 'enabled', e.target.checked ? '1' : '0')} className="w-4 h-4 accent-brand-blue" />
                                    <span>ENABLE PUBLIC FLOATING CHATBOT</span>
                                </label>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Assistant Display Name</label>
                                    <input placeholder="e.g. Anggi AI Assistant" className="brutal-input" value={groupState.chatbot?.bot_name || ''} onChange={(e) => setGroupField('chatbot', 'bot_name', e.target.value)} />
                                </div>
                                <div className="p-3 bg-surface-alt border-2 border-border-hard space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono text-[11px] font-bold uppercase text-brand-blue">
                                            {isId ? 'Batas Penggunaan Non-Admin (Dinamis, Default: 10)' : 'Non-Admin Usage Limit (Dynamic, Default: 10)'}
                                        </span>
                                        <div className="flex flex-wrap gap-1">
                                            {[3, 5, 10, 15, 20].map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() => setGroupField('chatbot', 'max_questions', String(preset))}
                                                    className={`px-2 py-0.5 text-[10px] font-mono font-bold border border-border-hard cursor-pointer ${
                                                        String(groupState.chatbot?.max_questions || '10') === String(preset)
                                                            ? 'bg-brand-blue text-white'
                                                            : 'bg-surface text-ink hover:bg-brand-tint'
                                                    }`}
                                                >
                                                    {preset}{preset === 10 ? ' (Default)' : ''}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">
                                                {isId ? 'Maks Tanya / IP (1-100)' : 'Max Q&A / IP (1-100)'}
                                            </label>
                                            <input type="number" min={1} max={100} placeholder="10" className="brutal-input font-mono" value={groupState.chatbot?.max_questions || '10'} onChange={(e) => setGroupField('chatbot', 'max_questions', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">
                                                {isId ? 'Cooldown (Menit)' : 'Cooldown (Min)'}
                                            </label>
                                            <input type="number" min={1} max={10080} placeholder="360" className="brutal-input font-mono" value={groupState.chatbot?.cooldown_minutes || '360'} onChange={(e) => setGroupField('chatbot', 'cooldown_minutes', e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block font-mono text-xs font-bold uppercase mb-1">
                                                {isId ? 'Cooldown Key AI' : 'Key Cooldown'}
                                            </label>
                                            <input type="number" min={1} max={1440} placeholder="5" className="brutal-input font-mono" value={groupState.chatbot?.key_cooldown_minutes || '5'} onChange={(e) => setGroupField('chatbot', 'key_cooldown_minutes', e.target.value)} />
                                        </div>
                                    </div>
                                    <p className="font-mono text-[11px] text-ink-muted">
                                        {isId
                                            ? `Pengunjung non-admin dibatasi ${groupState.chatbot?.max_questions || '10'} pertanyaan per ${groupState.chatbot?.cooldown_minutes || '360'} menit (${(Number(groupState.chatbot?.cooldown_minutes || 360) / 60).toFixed(1)} jam). Admin login selalu Unlimited.`
                                            : `Guest users are limited to ${groupState.chatbot?.max_questions || '10'} questions per ${groupState.chatbot?.cooldown_minutes || '360'} mins (${(Number(groupState.chatbot?.cooldown_minutes || 360) / 60).toFixed(1)} hrs). Logged-in Admin is always Unlimited.`}
                                    </p>
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Welcome Greeting (EN)</label>
                                    <textarea rows={2} placeholder="Hello! Ask me anything about Anggi Maulana's projects, experience, or availability..." className="brutal-input text-xs" value={groupState.chatbot?.welcome_en || ''} onChange={(e) => setGroupField('chatbot', 'welcome_en', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-xs font-bold uppercase mb-1">Welcome Greeting (ID)</label>
                                    <textarea rows={2} placeholder="Halo! Tanyakan apa saja tentang proyek, pengalaman, sertifikasi, atau kolaborasi dengan Anggi..." className="brutal-input text-xs" value={groupState.chatbot?.welcome_id || ''} onChange={(e) => setGroupField('chatbot', 'welcome_id', e.target.value)} />
                                </div>
                            </div>
                            {renderSaveBanner('chatbot')}
                            {renderTestBanner('chatbot_llm_chain')}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={saveStates.chatbot?.saving} onClick={() => saveGroup('chatbot')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    {saveStates.chatbot?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    <span>Save Chatbot Settings</span>
                                </button>
                                <button type="button" disabled={testResults.chatbot_llm_chain?.loading} onClick={() => runTestConnection('chatbot_llm_chain')} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs">
                                    {testResults.chatbot_llm_chain?.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                    <span>Test LLM Failover Chain</span>
                                </button>
                            </div>
                        </BrutalCard>
                    </div>
                )}

                {/* TAB 6: SMTP & WEBHOOK */}
                {tab === 'smtp' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                                <Mail className="w-5 h-5 text-brand-blue" />
                                <span>SMTP Outbound Email</span>
                            </h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.smtp?.enabled === '1'} onChange={(e) => setGroupField('smtp', 'enabled', e.target.checked ? '1' : '0')} className="w-4 h-4 accent-brand-blue" />
                                <span>ENABLE AUTOMATIC EMAIL NOTIFICATION ON CONTACT SUBMIT</span>
                            </label>
                            <div className="grid grid-cols-2 gap-3">
                                <input className="brutal-input font-mono text-xs" placeholder="SMTP Host (e.g. smtp.hostinger.com)" value={groupState.smtp?.host || ''} onChange={(e) => setGroupField('smtp', 'host', e.target.value)} />
                                <input className="brutal-input font-mono text-xs" placeholder="Port (e.g. 587 / 465)" value={groupState.smtp?.port || '587'} onChange={(e) => setGroupField('smtp', 'port', e.target.value)} />
                                <input className="brutal-input font-mono text-xs" placeholder="SMTP Username / Email" value={groupState.smtp?.username || ''} onChange={(e) => setGroupField('smtp', 'username', e.target.value)} />
                                <input type="password" className="brutal-input font-mono text-xs" placeholder="SMTP Password (Encrypted)" value={groupState.smtp?.password || ''} onChange={(e) => setGroupField('smtp', 'password', e.target.value)} />
                                <input className="brutal-input font-mono text-xs" placeholder="From Address (e.g. noreply@anggimaulana.my.id)" value={groupState.smtp?.from_address || ''} onChange={(e) => setGroupField('smtp', 'from_address', e.target.value)} />
                                <input className="brutal-input font-mono text-xs" placeholder="From Name (e.g. Anggi Maulana)" value={groupState.smtp?.from_name || ''} onChange={(e) => setGroupField('smtp', 'from_name', e.target.value)} />
                                <input className="brutal-input font-mono text-xs col-span-2" placeholder="Notify Destination Email (e.g. anggabos120@gmail.com)" value={groupState.smtp?.notify_to || ''} onChange={(e) => setGroupField('smtp', 'notify_to', e.target.value)} />
                            </div>
                            {renderSaveBanner('smtp')}
                            {renderTestBanner('smtp')}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={saveStates.smtp?.saving} onClick={() => saveGroup('smtp')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    {saveStates.smtp?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    <span>Save SMTP</span>
                                </button>
                                <button type="button" disabled={testResults.smtp?.loading} onClick={() => runTestConnection('smtp', groupState.smtp || {})} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs">
                                    {testResults.smtp?.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                    <span>Send Test Email</span>
                                </button>
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                                <Webhook className="w-5 h-5 text-brand-blue" />
                                <span>Telegram / Discord Webhook</span>
                            </h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.webhook?.enabled === '1'} onChange={(e) => setGroupField('webhook', 'enabled', e.target.checked ? '1' : '0')} className="w-4 h-4 accent-brand-blue" />
                                <span>ENABLE INSTANT INQUIRY WEBHOOK</span>
                            </label>
                            <div className="space-y-3">
                                <select className="brutal-input font-mono text-xs" value={groupState.webhook?.type || 'telegram'} onChange={(e) => setGroupField('webhook', 'type', e.target.value)}>
                                    <option value="telegram">Telegram Bot API</option>
                                    <option value="discord">Discord / Generic JSON Webhook</option>
                                </select>
                                <input className="brutal-input font-mono text-xs" placeholder="https://api.telegram.org/bot.../sendMessage" value={groupState.webhook?.url || ''} onChange={(e) => setGroupField('webhook', 'url', e.target.value)} />
                                <input className="brutal-input font-mono text-xs" placeholder="Chat ID (for Telegram, e.g. 123456789)" value={groupState.webhook?.chat_id || ''} onChange={(e) => setGroupField('webhook', 'chat_id', e.target.value)} />
                            </div>
                            {renderSaveBanner('webhook')}
                            {renderTestBanner('webhook')}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={saveStates.webhook?.saving} onClick={() => saveGroup('webhook')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    {saveStates.webhook?.saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    <span>Save Webhook</span>
                                </button>
                                <button type="button" disabled={testResults.webhook?.loading} onClick={() => runTestConnection('webhook', groupState.webhook || {})} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs">
                                    {testResults.webhook?.loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                                    <span>Send Test Webhook</span>
                                </button>
                            </div>
                        </BrutalCard>
                    </div>
                )}

                {/* TAB 7: SEO, AI SEO HELPER & GISCUS */}
                {tab === 'seo' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2"><Globe className="w-4 h-4 text-brand-blue" /> SEO, Robots &amp; IndexNow</h2>
                            <input className="brutal-input font-mono text-xs" placeholder="Primary URL (e.g. https://anggimaulana.my.id)" value={groupState.seo?.primary_url || ''} onChange={(e) => setGroupField('seo', 'primary_url', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="IndexNow Key (8-64 chars)" value={groupState.seo?.indexnow_key || ''} onChange={(e) => setGroupField('seo', 'indexnow_key', e.target.value)} />
                            <textarea rows={2} className="brutal-input font-mono text-xs" placeholder="Optional extra robots.txt directives (e.g. Crawl-delay: 5)" value={groupState.seo?.custom_robots_extra || ''} onChange={(e) => setGroupField('seo', 'custom_robots_extra', e.target.value)} />
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.seo?.allow_ai_crawlers === '1'} onChange={(e) => setGroupField('seo', 'allow_ai_crawlers', e.target.checked ? '1' : '0')} />
                                <span>Allow AI Crawlers (GPTBot / Claude / Perplexity)</span>
                            </label>
                            {renderSaveBanner('seo')}
                            {renderTestBanner('seo_ping')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.seo?.saving} onClick={() => saveGroup('seo')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    {saveStates.seo?.saving ? 'Saving...' : 'Save'}
                                </button>
                                <button type="button" disabled={testResults.seo_ping?.loading} onClick={() => runTestConnection('seo_ping')} className="brutal-btn bg-emerald-600 text-white px-3 py-1.5 text-xs">Test Ping</button>
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2"><Sparkles className="w-4 h-4 text-brand-blue" /> AI SEO Helper</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.ai_seo?.enabled === '1'} onChange={(e) => setGroupField('ai_seo', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>Enable 1-Click Meta Helper</span>
                            </label>
                            <input className="brutal-input font-mono text-xs" placeholder="OpenAI-Compat Base URL (e.g. https://api.openai.com/v1)" value={groupState.ai_seo?.base_url || ''} onChange={(e) => setGroupField('ai_seo', 'base_url', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="Model (e.g. gpt-4o-mini)" value={groupState.ai_seo?.model || ''} onChange={(e) => setGroupField('ai_seo', 'model', e.target.value)} />
                            <input type="password" className="brutal-input font-mono text-xs" placeholder="API Key (Encrypted)" value={groupState.ai_seo?.api_key || ''} onChange={(e) => setGroupField('ai_seo', 'api_key', e.target.value)} />
                            {renderSaveBanner('ai_seo')}
                            {renderTestBanner('ai_seo')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.ai_seo?.saving} onClick={() => saveGroup('ai_seo')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    {saveStates.ai_seo?.saving ? 'Saving...' : 'Save'}
                                </button>
                                <button type="button" disabled={testResults.ai_seo?.loading} onClick={() => runTestConnection('ai_seo', groupState.ai_seo || {})} className="brutal-btn bg-emerald-600 text-white px-3 py-1.5 text-xs">Test AI</button>
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base">Giscus Discussions</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.giscus?.enabled === '1'} onChange={(e) => setGroupField('giscus', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>Enable Blog Giscus Comments</span>
                            </label>
                            <input className="brutal-input font-mono text-xs" placeholder="GitHub Repo (e.g. anggimaulana/portfolio)" value={groupState.giscus?.repo || ''} onChange={(e) => setGroupField('giscus', 'repo', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="Repo ID (from giscus.app)" value={groupState.giscus?.repo_id || ''} onChange={(e) => setGroupField('giscus', 'repo_id', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="Category Name (e.g. General)" value={groupState.giscus?.category || ''} onChange={(e) => setGroupField('giscus', 'category', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="Category ID (from giscus.app)" value={groupState.giscus?.category_id || ''} onChange={(e) => setGroupField('giscus', 'category_id', e.target.value)} />
                            {renderSaveBanner('giscus')}
                            {renderTestBanner('giscus')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.giscus?.saving} onClick={() => saveGroup('giscus')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    {saveStates.giscus?.saving ? 'Saving...' : 'Save'}
                                </button>
                                <button type="button" disabled={testResults.giscus?.loading} onClick={() => runTestConnection('giscus', groupState.giscus || {})} className="brutal-btn bg-emerald-600 text-white px-3 py-1.5 text-xs">Test Repo</button>
                            </div>
                        </BrutalCard>

                        {/* Google Search Console (GSC) */}
                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2"><Globe className="w-4 h-4 text-brand-blue" /> Google Search Console (GSC)</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.gsc?.enabled === '1'} onChange={(e) => setGroupField('gsc', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>Enable URL Inspection, Indexing API &amp; Opportunity Keywords</span>
                            </label>
                            <input className="brutal-input font-mono text-xs" placeholder="Site URL (e.g. https://anggimaulana.my.id or sc-domain:...)" value={groupState.gsc?.site_url || ''} onChange={(e) => setGroupField('gsc', 'site_url', e.target.value)} />
                            <textarea rows={3} className="brutal-input font-mono text-xs" placeholder="Paste Google Service Account JSON (Encrypted on save)..." value={groupState.gsc?.service_account_json || ''} onChange={(e) => setGroupField('gsc', 'service_account_json', e.target.value)} />
                            {renderSaveBanner('gsc')}
                            {renderTestBanner('gsc')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.gsc?.saving} onClick={() => saveGroup('gsc')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    {saveStates.gsc?.saving ? 'Saving...' : 'Save GSC'}
                                </button>
                                <button type="button" disabled={testResults.gsc?.loading} onClick={() => runTestConnection('gsc', groupState.gsc || {})} className="brutal-btn bg-emerald-600 text-white px-3 py-1.5 text-xs">Test GSC</button>
                            </div>
                        </BrutalCard>

                        {/* Blog Strategy & Funnel (TOFU/MOFU/BOFU) */}
                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base">Blog Funnel (TOFU/MOFU/BOFU) &amp; Voice</h2>
                            <div className="grid grid-cols-3 gap-2">
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">TOFU Min Words</label>
                                    <input type="number" className="brutal-input font-mono text-xs" value={groupState.blog_strategy?.min_words_tofu || '800'} onChange={(e) => setGroupField('blog_strategy', 'min_words_tofu', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">MOFU Min Words</label>
                                    <input type="number" className="brutal-input font-mono text-xs" value={groupState.blog_strategy?.min_words_mofu || '1200'} onChange={(e) => setGroupField('blog_strategy', 'min_words_mofu', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">BOFU Min Words</label>
                                    <input type="number" className="brutal-input font-mono text-xs" value={groupState.blog_strategy?.min_words_bofu || '1500'} onChange={(e) => setGroupField('blog_strategy', 'min_words_bofu', e.target.value)} />
                                </div>
                            </div>
                            <input className="brutal-input text-xs" placeholder="Brand Voice (e.g. Pragmatic, production-tested engineering)" value={groupState.blog_strategy?.brand_voice || ''} onChange={(e) => setGroupField('blog_strategy', 'brand_voice', e.target.value)} />
                            <textarea rows={2} className="brutal-input font-mono text-xs" placeholder='Internal Links Map JSON: [{"keyword":"rag","label":"RAG Projects","url":"/projects"}]' value={groupState.blog_strategy?.internal_links_map || ''} onChange={(e) => setGroupField('blog_strategy', 'internal_links_map', e.target.value)} />
                            {renderSaveBanner('blog_strategy')}
                            <button type="button" disabled={saveStates.blog_strategy?.saving} onClick={() => saveGroup('blog_strategy')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                {saveStates.blog_strategy?.saving ? 'Saving...' : 'Save Funnel Config'}
                            </button>
                        </BrutalCard>

                        {/* 18-Check SEO V2 Thresholds & Weights */}
                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2"><Sparkles className="w-4 h-4 text-brand-blue" /> 18-Check SEO V2 &amp; Auto-Retry</h2>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">Retry Threshold</label>
                                    <input type="number" min={40} max={95} className="brutal-input font-mono text-xs" value={groupState.blog_seo_v2?.retry_threshold || '60'} onChange={(e) => setGroupField('blog_seo_v2', 'retry_threshold', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">Max Retry Loops</label>
                                    <input type="number" min={0} max={3} className="brutal-input font-mono text-xs" value={groupState.blog_seo_v2?.retry_max || '2'} onChange={(e) => setGroupField('blog_seo_v2', 'retry_max', e.target.value)} />
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">Intro Window</label>
                                    <input type="number" min={40} className="brutal-input font-mono text-xs" value={groupState.blog_seo_v2?.first_paragraph_words || '100'} onChange={(e) => setGroupField('blog_seo_v2', 'first_paragraph_words', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">Max Sent/Para</label>
                                    <input type="number" min={2} className="brutal-input font-mono text-xs" value={groupState.blog_seo_v2?.max_sentences_per_paragraph || '4'} onChange={(e) => setGroupField('blog_seo_v2', 'max_sentences_per_paragraph', e.target.value)} />
                                </div>
                                <div>
                                    <label className="block font-mono text-[10px] font-bold uppercase mb-1">H2/H3 Spacing</label>
                                    <input type="number" min={150} className="brutal-input font-mono text-xs" value={groupState.blog_seo_v2?.subheading_every_words || '300'} onChange={(e) => setGroupField('blog_seo_v2', 'subheading_every_words', e.target.value)} />
                                </div>
                            </div>
                            <textarea rows={2} className="brutal-input font-mono text-xs" placeholder='Weights JSON: {"keyword":40,"meta":25,"readability":20,"structure":15}' value={groupState.blog_seo_v2?.category_weights || ''} onChange={(e) => setGroupField('blog_seo_v2', 'category_weights', e.target.value)} />
                            {renderSaveBanner('blog_seo_v2')}
                            <button type="button" disabled={saveStates.blog_seo_v2?.saving} onClick={() => saveGroup('blog_seo_v2')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                {saveStates.blog_seo_v2?.saving ? 'Saving...' : 'Save SEO V2 Rules'}
                            </button>
                        </BrutalCard>

                        {/* External CMS Webhook */}
                        <BrutalCard className="p-5 space-y-3">
                            <h2 className="font-display font-bold text-base inline-flex items-center gap-2"><Webhook className="w-4 h-4 text-brand-blue" /> External CMS Webhook (HMAC-SHA256)</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.blog_webhook?.enabled === '1'} onChange={(e) => setGroupField('blog_webhook', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>Push Published Articles to External CMS</span>
                            </label>
                            <input className="brutal-input font-mono text-xs" placeholder="https://cms.example.com/webhooks/articles" value={groupState.blog_webhook?.url || ''} onChange={(e) => setGroupField('blog_webhook', 'url', e.target.value)} />
                            <input type="password" className="brutal-input font-mono text-xs" placeholder="HMAC-SHA256 Secret Token (Encrypted)" value={groupState.blog_webhook?.secret_token || ''} onChange={(e) => setGroupField('blog_webhook', 'secret_token', e.target.value)} />
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.blog_webhook?.include_content !== '0'} onChange={(e) => setGroupField('blog_webhook', 'include_content', e.target.checked ? '1' : '0')} />
                                <span>Include Full HTML Content &amp; SEO Meta</span>
                            </label>
                            {renderSaveBanner('blog_webhook')}
                            {renderTestBanner('blog_webhook')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.blog_webhook?.saving} onClick={() => saveGroup('blog_webhook')} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    {saveStates.blog_webhook?.saving ? 'Saving...' : 'Save Webhook'}
                                </button>
                                <button type="button" disabled={testResults.blog_webhook?.loading} onClick={() => runTestConnection('blog_webhook', groupState.blog_webhook || {})} className="brutal-btn bg-emerald-600 text-white px-3 py-1.5 text-xs">Test CMS Hook</button>
                            </div>
                        </BrutalCard>
                    </div>
                )}

                {/* TAB 8: TURNSTILE & MAINTENANCE MODE */}
                {tab === 'security' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2"><Shield className="w-5 h-5 text-brand-blue" /> Cloudflare Turnstile</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold">
                                <input type="checkbox" checked={groupState.turnstile?.enabled === '1'} onChange={(e) => setGroupField('turnstile', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>ENABLE TURNSTILE ON CONTACT FORM</span>
                            </label>
                            <input className="brutal-input font-mono text-xs" placeholder="Turnstile Site Key (e.g. 0x4AAAAAAA...)" value={groupState.turnstile?.site_key || ''} onChange={(e) => setGroupField('turnstile', 'site_key', e.target.value)} />
                            <input type="password" className="brutal-input font-mono text-xs" placeholder="Turnstile Secret Key (Encrypted)" value={groupState.turnstile?.secret_key || ''} onChange={(e) => setGroupField('turnstile', 'secret_key', e.target.value)} />
                            {renderSaveBanner('turnstile')}
                            {renderTestBanner('turnstile')}
                            <div className="flex gap-2">
                                <button type="button" disabled={saveStates.turnstile?.saving} onClick={() => saveGroup('turnstile')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    {saveStates.turnstile?.saving ? 'Menyimpan...' : 'Save Turnstile'}
                                </button>
                                <button type="button" disabled={testResults.turnstile?.loading} onClick={() => runTestConnection('turnstile', groupState.turnstile || {})} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs">Test Turnstile</button>
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-lg inline-flex items-center gap-2"><Wrench className="w-5 h-5 text-amber-500" /> Maintenance Mode (HTTP 503)</h2>
                            <label className="inline-flex items-center gap-2 font-mono text-xs font-bold text-red-600">
                                <input type="checkbox" checked={groupState.maintenance?.enabled === '1'} onChange={(e) => setGroupField('maintenance', 'enabled', e.target.checked ? '1' : '0')} />
                                <span>ACTIVATE PUBLIC MAINTENANCE MODE (ADMIN STILL ACCESSIBLE)</span>
                            </label>
                            <input className="brutal-input text-xs" placeholder="Maintenance Message (EN)" value={groupState.maintenance?.message_en || ''} onChange={(e) => setGroupField('maintenance', 'message_en', e.target.value)} />
                            <input className="brutal-input text-xs" placeholder="Pesan Pemeliharaan (ID)" value={groupState.maintenance?.message_id || ''} onChange={(e) => setGroupField('maintenance', 'message_id', e.target.value)} />
                            <input className="brutal-input font-mono text-xs" placeholder="Estimated Completion (e.g. 20:00 WIB)" value={groupState.maintenance?.eta || ''} onChange={(e) => setGroupField('maintenance', 'eta', e.target.value)} />
                            {renderSaveBanner('maintenance')}
                            <button type="button" disabled={saveStates.maintenance?.saving} onClick={() => saveGroup('maintenance')} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                {saveStates.maintenance?.saving ? 'Menyimpan...' : 'Save Maintenance Config'}
                            </button>
                        </BrutalCard>
                    </div>
                )}
            </div>
        </AdminLayout>
    );
}
