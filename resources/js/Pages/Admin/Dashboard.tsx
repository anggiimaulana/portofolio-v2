import React, { useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    BookOpen,
    Bot,
    Database,
    Download,
    FolderKanban,
    Globe,
    Image,
    Inbox,
    MousePointerClick,
    RefreshCw,
    ThumbsUp,
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { BRUTAL_TOOLTIP_LABEL_STYLE, BRUTAL_TOOLTIP_STYLE, BrutalChartLegend } from '@/components/ChartHelpers';
import type { SharedPageProps } from '@/types';

interface DashboardProps {
    kpis: Record<string, number>;
    rangeDays: number;
    trafficSeries: { date: string; views: number; downloads: number; socials: number }[];
    deviceBreakdown: { name: string; value: number }[];
    topReferrers: { domain: string; count: number }[];
    topProjects: { id: number; title_en: string; title_id: string; slug: string; views_count: number; claps_count: number; year: number }[];
    topBlogs: { id: number; title_en: string; title_id: string; slug: string; views_count: number; seo_score: number; claps_count: number }[];
    recentMessages: { id: number; name: string; email: string; topic: string; status: string; created_at: string }[];
    recentAdminLogs: { id: number; action: string; summary: string; ip_address: string; created_at: string }[];
}

export default function AdminDashboard({
    kpis,
    rangeDays,
    trafficSeries,
    deviceBreakdown,
    topReferrers,
    topProjects,
    topBlogs,
    recentMessages,
    recentAdminLogs,
}: DashboardProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';
    const [loadingRange, setLoadingRange] = useState(false);

    const switchRange = (days: number) => {
        setLoadingRange(true);
        router.get(
            `/${prefix}/dashboard`,
            { days },
            { preserveState: true, preserveScroll: true, onFinish: () => setLoadingRange(false) },
        );
    };

    const kpiCards = [
        { label: isId ? 'Proyek' : 'Projects', value: kpis.projects_total ?? 0, sub: `${kpis.projects_views ?? 0} views`, icon: FolderKanban, href: `/${prefix}/projects` },
        { label: isId ? 'Blog Tayang' : 'Published Blogs', value: kpis.blogs_published ?? 0, sub: `Avg SEO ${kpis.blogs_avg_seo ?? 0}/100`, icon: BookOpen, href: `/${prefix}/blog` },
        { label: isId ? 'Unduhan CV' : 'CV Downloads', value: kpis.cv_downloads ?? 0, sub: isId ? 'Hit PDF real' : 'Real PDF hits', icon: Download, href: `/${prefix}/resumes` },
        { label: isId ? 'Klik Sosmed' : 'Social Clicks', value: kpis.social_clicks ?? 0, sub: isId ? 'Lintas 8 kanal' : 'Across 8 channels', icon: MousePointerClick, href: `/${prefix}/content?tab=socials` },
        { label: isId ? 'Pesan Belum Dibaca' : 'Unread Inquiries', value: kpis.unread_messages ?? 0, sub: 'Native Inbox', icon: Inbox, href: `/${prefix}/inbox` },
        { label: 'RAG KB Sources', value: kpis.kb_trained ?? 0, sub: `${kpis.kb_staging ?? 0} staging`, icon: Database, href: `/${prefix}/knowledge-base` },
        { label: 'Chatbot Q&A', value: kpis.chat_messages_total ?? 0, sub: `${kpis.chat_thumbs_up ?? 0} up / ${kpis.chat_thumbs_down ?? 0} down`, icon: Bot, href: `/${prefix}/chatbot/playground` },
        { label: isId ? 'Aset Media' : 'Media Assets', value: kpis.media_total ?? 0, sub: `${kpis.unresolved_errors ?? 0} ${isId ? 'error terbuka' : 'open errors'}`, icon: (kpis.unresolved_errors ?? 0) > 0 ? AlertTriangle : Image, href: (kpis.unresolved_errors ?? 0) > 0 ? `/${prefix}/logs?tab=errors` : `/${prefix}/media` },
    ];

    const hasRealTraffic = (kpis.events_in_range ?? 0) > 0;

    return (
        <AdminLayout title="Command Center">
            <Head title="Admin Command Center" />
            <div className="space-y-6">
                {/* Quick Ops & Real Date Range Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <BrutalBadge variant="success">100% REAL DB TELEMETRY</BrutalBadge>
                        <div className="inline-flex items-center gap-1">
                            {[7, 14, 30].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => switchRange(d)}
                                    className={`brutal-btn px-2.5 py-1 text-xs font-mono ${
                                        rangeDays === d ? 'bg-brand-blue text-white' : 'bg-surface text-ink'
                                    }`}
                                >
                                    {d}D
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={() => router.post(`/${prefix}/knowledge-base/sync-cms`)}
                            className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs"
                        >
                            <Database className="w-3.5 h-3.5 text-brand-blue" />
                            <span>{isId ? 'Sinkron CMS ke RAG KB' : 'Sync CMS to RAG KB'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => router.post(`/${prefix}/cache/clear`)}
                            className="brutal-btn bg-brand-blue text-white px-3.5 py-2 text-xs"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>{isId ? 'Bersihkan Cache Realtime' : 'Clear Realtime Cache'}</span>
                        </button>
                    </div>
                </div>

                {/* KPI Strip (All Real DB Counts, Default 0) */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {kpiCards.map((c) => {
                        const Icon = c.icon;
                        return (
                            <Link key={c.label} href={c.href} className="brutal-card brutal-card-hover p-4 block cursor-pointer">
                                <div className="flex items-center justify-between mb-2 gap-2">
                                    <span className="font-mono text-[11px] font-bold uppercase text-ink-muted truncate">{c.label}</span>
                                    <Icon className="w-4 h-4 text-brand-blue shrink-0" />
                                </div>
                                <p className="font-display font-bold text-2xl sm:text-3xl text-ink">{c.value}</p>
                                <p className="font-mono text-[11px] text-brand-blue font-bold mt-1 truncate">{c.sub}</p>
                            </Link>
                        );
                    })}
                </div>

                {/* Interactive Real-Data Charts */}
                {loadingRange ? (
                    <DataTableSkeleton rows={4} cols={4} />
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                        <BrutalCard className="lg:col-span-8 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div>
                                    <h2 className="font-display font-bold text-base text-ink">
                                        {isId ? `Aktivitas Verified-Human (${rangeDays} Hari)` : `${rangeDays}-Day Verified-Human Activity`}
                                    </h2>
                                    <p className="text-xs font-mono text-ink-muted">
                                        {hasRealTraffic
                                            ? `${kpis.events_in_range} ${isId ? 'event nyata tercatat (bot difilter)' : 'real verified events recorded (bots filtered)'}`
                                            : isId
                                              ? 'Default 0 — belum ada trafik Verified-Human pada rentang ini.'
                                              : 'Default 0 — no Verified-Human traffic recorded in this range yet.'}
                                    </p>
                                </div>
                                <BrutalBadge variant={hasRealTraffic ? 'blue' : 'neutral'}>
                                    {kpis.events_in_range ?? 0} EVENTS
                                </BrutalBadge>
                            </div>
                            <div className="h-60 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={trafficSeries} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.35)" />
                                        <XAxis dataKey="date" tick={{ fontSize: 11, fontWeight: 700, fill: 'var(--am-ink)' }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--am-ink)' }} />
                                        <Tooltip contentStyle={BRUTAL_TOOLTIP_STYLE} labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE} />
                                        <Area type="monotone" dataKey="views" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.35} name="Views" />
                                        <Area type="monotone" dataKey="downloads" stroke="#059669" fill="#059669" fillOpacity={0.4} name="CV Downloads" />
                                        <Area type="monotone" dataKey="socials" stroke="#0284C7" fill="#38BDF8" fillOpacity={0.35} name="Social Clicks" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                            <BrutalChartLegend
                                items={[
                                    { label: 'Views', color: '#1D4ED8' },
                                    { label: 'CV Downloads', color: '#059669' },
                                    { label: 'Social Clicks', color: '#38BDF8' },
                                ]}
                            />
                        </BrutalCard>

                        <BrutalCard className="lg:col-span-4 p-5">
                            <h2 className="font-display font-bold text-base text-ink mb-1">
                                {isId ? 'Perangkat Pengunjung' : 'Visitor Devices'}
                            </h2>
                            <p className="text-xs font-mono text-ink-muted mb-4">
                                {hasRealTraffic
                                    ? isId ? 'Distribusi sesi nyata' : 'Real Verified-Human breakdown'
                                    : isId ? 'Default 0 (menunggu sesi nyata)' : 'Default 0 (awaiting real sessions)'}
                            </p>
                            <div className="h-60 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={deviceBreakdown} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.35)" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: 700, fill: 'var(--am-ink)' }} />
                                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--am-ink)' }} />
                                        <Tooltip contentStyle={BRUTAL_TOOLTIP_STYLE} labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE} />
                                        <Bar dataKey="value" fill="#1D4ED8" stroke="#0F172A" strokeWidth={2} name={isId ? 'Sesi' : 'Sessions'} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </BrutalCard>
                    </div>
                )}

                {/* Top Content & Recent Real Feeds */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <BrutalCard className="p-5 space-y-3">
                        <h2 className="font-display font-bold text-base text-ink">
                            {isId ? 'Performa Proyek & Artikel (Real Views)' : 'Top Performing Projects & Articles (Real Views)'}
                        </h2>
                        <div className="space-y-2">
                            {topProjects.map((p, idx) => (
                                <div key={p.id} className="flex items-center justify-between p-2.5 border-2 border-border-hard bg-surface-alt text-xs gap-2">
                                    <span className="font-bold truncate">
                                        {String(idx + 1).padStart(2, '0')}. {isId ? p.title_id : p.title_en}
                                    </span>
                                    <span className="font-mono font-bold text-brand-blue shrink-0 inline-flex items-center gap-2">
                                        <span>{p.views_count} views</span>
                                        <ThumbsUp className="w-3 h-3" /> {p.claps_count}
                                    </span>
                                </div>
                            ))}
                        </div>
                        <div className="pt-2 border-t-2 border-border-hard space-y-2">
                            {topBlogs.map((b) => (
                                <div key={b.id} className="flex items-center justify-between p-2.5 border-2 border-border-hard bg-surface text-xs gap-2">
                                    <span className="font-bold truncate">{isId ? b.title_id : b.title_en}</span>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <BrutalBadge variant={b.seo_score >= 80 ? 'success' : 'warning'}>SEO {b.seo_score}</BrutalBadge>
                                        <span className="font-mono">{b.views_count}v</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </BrutalCard>

                    <BrutalCard className="p-5 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="font-display font-bold text-base text-ink">
                                {isId ? 'Pesan Masuk, Referrer & Audit Admin' : 'Recent Inquiries, Referrers & Admin Audit'}
                            </h2>
                            <Link href={`/${prefix}/logs`} className="font-mono text-xs font-bold text-brand-blue hover:underline">
                                {isId ? 'Semua Log' : 'All Logs'}
                            </Link>
                        </div>

                        {topReferrers.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pb-2 border-b-2 border-border-hard/40">
                                {topReferrers.map((r) => (
                                    <BrutalBadge key={r.domain} variant="sky">
                                        <Globe className="w-3 h-3" /> {r.domain} ({r.count})
                                    </BrutalBadge>
                                ))}
                            </div>
                        )}

                        {recentMessages.length === 0 ? (
                            <p className="text-xs font-mono text-ink-muted">
                                {isId ? 'Belum ada pesan masuk (0).' : 'No contact inquiries yet (0).'}
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {recentMessages.map((m) => (
                                    <div key={m.id} className="p-2.5 border-2 border-border-hard bg-surface-alt flex items-center justify-between text-xs gap-2">
                                        <div className="min-w-0">
                                            <p className="font-bold truncate">{m.name} ({m.email})</p>
                                            <p className="font-mono text-[10px] text-ink-muted">{m.topic}</p>
                                        </div>
                                        <BrutalBadge variant={m.status === 'unread' ? 'warning' : 'success'}>{m.status}</BrutalBadge>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="pt-3 border-t-2 border-border-hard space-y-1.5">
                            <p className="font-mono text-[10px] font-bold uppercase text-ink-muted">
                                {isId ? 'Audit Admin Terbaru' : 'Latest Admin Audit'}
                            </p>
                            {recentAdminLogs.length === 0 ? (
                                <p className="text-xs font-mono text-ink-muted">
                                    {isId ? 'Belum ada catatan audit (0).' : 'No audit logs yet (0).'}
                                </p>
                            ) : (
                                recentAdminLogs.map((l) => (
                                    <div key={l.id} className="flex items-center justify-between text-xs py-1 border-b border-border-hard/30 gap-2">
                                        <span className="truncate">
                                            <strong className="font-mono text-brand-blue">[{l.action}]</strong> {l.summary}
                                        </span>
                                        <span className="font-mono text-[10px] text-ink-muted shrink-0">{l.created_at?.slice(5, 16)}</span>
                                    </div>
                                ))
                            )}
                        </div>
                    </BrutalCard>
                </div>
            </div>
        </AdminLayout>
    );
}
