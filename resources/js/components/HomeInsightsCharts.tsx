import React from 'react';
import { router } from '@inertiajs/react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    PolarAngleAxis,
    PolarGrid,
    Radar,
    RadarChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import {
    BRUTAL_TOOLTIP_LABEL_STYLE,
    BRUTAL_TOOLTIP_STYLE,
    BrutalChartLegend,
    WrappedRadarTick,
    WrappedXAxisTick,
} from '@/components/ChartHelpers';

const CHART_BLUES = ['#1D4ED8', '#0284C7', '#2563EB', '#0369A1', '#3B82F6'];

export interface InsightsData {
    categories: { name: string; slug: string; count: number }[];
    skillDomains: { domain: string; slug: string; evidence: number; projects: number; certifications: number; count: number }[];
    timeline: { year: string; projects: number; certifications: number; articles: number }[];
    totals: { projects: number; certifications: number; skills: number; articles: number };
}

export default function HomeInsightsCharts({
    insights,
    isId,
}: {
    insights: InsightsData;
    isId: boolean;
}) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Chart 1: Clickable Project Distribution — Wrapped Labels, Zero Clipping */}
            <BrutalCard className="p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-ink truncate">
                            {isId ? 'Distribusi Proyek' : 'Project Distribution'}
                        </h3>
                        <p className="text-xs font-mono text-ink-muted">
                            {isId ? 'Klik bar untuk filter /projects' : 'Click any bar to filter /projects'}
                        </p>
                    </div>
                    <BrutalBadge variant="sky" className="shrink-0">{insights.totals.projects} TOTAL</BrutalBadge>
                </div>
                <div className="h-64 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={insights.categories} margin={{ top: 10, right: 10, left: -18, bottom: 10 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.35)" />
                            <XAxis dataKey="name" interval={0} height={46} tick={<WrappedXAxisTick />} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--am-ink)' }} />
                            <Tooltip
                                contentStyle={BRUTAL_TOOLTIP_STYLE}
                                labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE}
                                formatter={(val: unknown) => [`${val} ${isId ? 'Proyek' : 'Projects'}`, isId ? 'Jumlah' : 'Count']}
                            />
                            <Bar
                                dataKey="count"
                                cursor="pointer"
                                onClick={(entry) => {
                                    const slug =
                                        (entry as unknown as { slug?: string; payload?: { slug?: string } })?.payload?.slug ||
                                        (entry as unknown as { slug?: string })?.slug;
                                    if (slug) {
                                        router.visit(`/projects?category=${slug}`);
                                    }
                                }}
                            >
                                {insights.categories.map((_, idx) => (
                                    <Cell key={idx} fill={CHART_BLUES[idx % CHART_BLUES.length]} stroke="#0F172A" strokeWidth={2} />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </BrutalCard>

            {/* Chart 2: Objective Skill Domain Evidence — Wrapped 2-Line Labels, Zero Clipping */}
            <BrutalCard className="p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-ink truncate">
                            {isId ? 'Bukti Nyata per Domain' : 'Verified Domain Evidence'}
                        </h3>
                        <p className="text-xs font-mono text-ink-muted">
                            {isId ? 'Proyek + sertifikasi + peran nyata' : 'Projects + certs + roles per domain'}
                        </p>
                    </div>
                    <BrutalBadge variant="sky" className="shrink-0">{insights.totals.skills} SKILLS</BrutalBadge>
                </div>
                <div className="h-64 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <RadarChart
                            data={insights.skillDomains}
                            outerRadius="58%"
                            margin={{ top: 18, right: 44, bottom: 18, left: 44 }}
                        >
                            <PolarGrid stroke="rgba(148,163,184,0.45)" />
                            <PolarAngleAxis dataKey="domain" tick={<WrappedRadarTick />} />
                            <Tooltip
                                contentStyle={BRUTAL_TOOLTIP_STYLE}
                                labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE}
                                formatter={(val: unknown) => [
                                    `${val} ${isId ? 'Bukti Nyata' : 'Verified Proofs'}`,
                                    isId ? 'Total Bukti' : 'Evidence',
                                ]}
                            />
                            <Radar
                                name={isId ? 'Bukti Nyata' : 'Evidence'}
                                dataKey="evidence"
                                stroke="#1D4ED8"
                                strokeWidth={2.5}
                                fill="#2563EB"
                                fillOpacity={0.35}
                            />
                        </RadarChart>
                    </ResponsiveContainer>
                </div>
            </BrutalCard>

            {/* Chart 3: Yearly Engineering Output + Clear Legend */}
            <BrutalCard className="p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-ink truncate">
                            {isId ? 'Pertumbuhan Output' : 'Yearly Output Growth'}
                        </h3>
                        <p className="text-xs font-mono text-ink-muted">
                            {isId ? 'Proyek, sertifikasi & artikel' : 'Projects, certs & articles'}
                        </p>
                    </div>
                    <BrutalBadge variant="blue" className="shrink-0">INTERACTIVE</BrutalBadge>
                </div>
                <div className="h-56 w-full min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={insights.timeline} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.35)" />
                            <XAxis dataKey="year" tick={{ fontSize: 11, fontWeight: 700, fill: 'var(--am-ink)' }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--am-ink)' }} />
                            <Tooltip contentStyle={BRUTAL_TOOLTIP_STYLE} labelStyle={BRUTAL_TOOLTIP_LABEL_STYLE} />
                            <Area type="monotone" dataKey="projects" stackId="1" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.65} name={isId ? 'Proyek' : 'Projects'} />
                            <Area type="monotone" dataKey="certifications" stackId="1" stroke="#0284C7" fill="#38BDF8" fillOpacity={0.55} name={isId ? 'Sertifikasi' : 'Certifications'} />
                            <Area type="monotone" dataKey="articles" stackId="1" stroke="#047857" fill="#10B981" fillOpacity={0.5} name={isId ? 'Artikel' : 'Articles'} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                <BrutalChartLegend
                    items={[
                        { label: isId ? 'Proyek' : 'Projects', color: '#1D4ED8' },
                        { label: isId ? 'Sertifikasi' : 'Certifications', color: '#38BDF8' },
                        { label: isId ? 'Artikel' : 'Articles', color: '#10B981' },
                    ]}
                />
            </BrutalCard>
        </div>
    );
}
