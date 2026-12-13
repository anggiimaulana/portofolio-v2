import React, { useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Cpu,
    ExternalLink,
    Eye,
    Layers,
    ShieldAlert,
    Target,
    ThumbsUp,
    Users,
} from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import { ChatRichText, InlineRichText } from '@/components/ChatRichText';
import { ShareAction } from '@/components/ShareAction';
import { BrandIcon } from '@/lib/icons';
import { formatArticleContent } from '@/lib/seo';
import type { BlogPost, Project, SharedPageProps } from '@/types';

export default function ProjectShow({
    project,
    related,
    relatedArticles = [],
}: {
    project: Project;
    related: Project[];
    relatedArticles?: BlogPost[];
}) {
    const { locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [claps, setClaps] = useState(project.claps_count || 0);
    const [clapped, setClapped] = useState(false);

    const handleClap = async () => {
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        const resp = await fetch('/api/engage/clap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
            body: JSON.stringify({ entity_type: 'project', entity_id: project.id }),
        });
        if (resp.ok) {
            const data = await resp.json();
            setClaps(data.claps_count);
            setClapped(true);
        }
    };

    const title = isId ? project.title_id : project.title_en;
    const summary = isId ? project.summary_id : project.summary_en;

    return (
        <PublicLayout telemetryEvent="project_view" telemetryEntityType="project" telemetryEntityId={project.id}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link href="/projects" className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs">
                        <ArrowLeft className="w-4 h-4 text-brand-blue" />
                        <span>{isId ? 'Kembali ke Daftar Proyek' : 'Back to All Projects'}</span>
                    </Link>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleClap}
                            className={`brutal-btn px-3.5 py-2 text-xs ${
                                clapped ? 'bg-emerald-700 text-white' : 'bg-surface text-ink'
                            }`}
                        >
                            <ThumbsUp className="w-4 h-4" />
                            <span>{claps}</span>
                        </button>
                        <ShareAction
                            type="project"
                            titleEn={project.title_en}
                            titleId={project.title_id}
                            summaryEn={project.summary_en}
                            summaryId={project.summary_id}
                            tags={(project.skills || []).map((s) => s.name)}
                            urlPath={`/projects/${project.slug}`}
                        />
                    </div>
                </div>

                {/* Case Study Header */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    <div className="lg:col-span-7 space-y-5">
                        <div className="flex flex-wrap items-center gap-2">
                            {(project.categories && project.categories.length > 0
                                ? project.categories
                                : project.category
                                  ? [project.category]
                                  : []
                            ).map((cat, cIdx) => (
                                <Link key={cat.id} href={`/projects?category=${cat.slug}`}>
                                    <BrutalBadge variant={cIdx === 0 ? 'blue' : 'sky'}>
                                        {isId ? cat.name_id : cat.name_en}
                                    </BrutalBadge>
                                </Link>
                            ))}
                            <BrutalBadge variant={project.status === 'production' ? 'success' : 'neutral'}>
                                {project.status}
                            </BrutalBadge>
                            <span className="font-mono text-xs font-bold text-ink-muted inline-flex items-center gap-1">
                                <Eye className="w-3.5 h-3.5 text-brand-blue" />
                                {project.views_count} views
                            </span>
                        </div>

                        <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-ink leading-tight">
                            {title}
                        </h1>
                        <ChatRichText
                            content={summary}
                            className="space-y-2 text-base sm:text-lg text-ink-muted leading-relaxed break-words"
                        />

                        {/* External Links */}
                        <div className="flex flex-wrap gap-2.5 pt-2">
                            {(project.links || []).map((lnk) => (
                                <a
                                    key={lnk.id}
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`brutal-btn px-4 py-2.5 text-xs ${
                                        lnk.type === 'live_demo'
                                            ? 'bg-brand-blue text-white'
                                            : 'bg-surface text-ink'
                                    }`}
                                >
                                    {lnk.type === 'github' || lnk.type === 'huggingface' || lnk.type === 'kaggle' ? (
                                        <BrandIcon slug={lnk.type} className="w-4 h-4" />
                                    ) : (
                                        <ExternalLink className="w-4 h-4" />
                                    )}
                                    <span>{lnk.label}</span>
                                </a>
                            ))}
                        </div>
                    </div>

                    <div className="lg:col-span-5">
                        <BrutalCard className="p-2.5 overflow-hidden">
                            <img
                                src={project.cover?.url || '/storage/legacy/portfolios/jokiinit.png'}
                                alt={title}
                                className="w-full aspect-[16/10] object-cover border-2 border-border-hard"
                            />
                        </BrutalCard>
                    </div>
                </div>

                {/* Metadata & Quantifiable Impact Metrics */}
                {(() => {
                    const metrics = (project.impact_metrics_json || []).filter((m) => m.label && m.value);
                    const hasMetrics = metrics.length > 0;
                    const problemText = isId ? project.problem_id || project.problem_en || '' : project.problem_en || project.problem_id || '';
                    const archText = isId ? project.architecture_id || project.architecture_en || '' : project.architecture_en || project.architecture_id || '';
                    const challengeText = isId ? project.challenges_id || project.challenges_en || '' : project.challenges_en || project.challenges_id || '';
                    const deepDiveCards = [
                        problemText
                            ? {
                                  key: 'problem',
                                  icon: <Target className="w-4 h-4" />,
                                  heading: isId ? '01 / Masalah Bisnis & Teknis' : '01 / Problem Statement',
                                  body: problemText,
                              }
                            : null,
                        archText
                            ? {
                                  key: 'arch',
                                  icon: <Cpu className="w-4 h-4" />,
                                  heading: isId ? '02 / Arsitektur & Solusi' : '02 / System Architecture',
                                  body: archText,
                              }
                            : null,
                        challengeText
                            ? {
                                  key: 'challenges',
                                  icon: <ShieldAlert className="w-4 h-4" />,
                                  heading: isId ? '03 / Tantangan & Trade-offs' : '03 / Challenges & Trade-offs',
                                  body: challengeText,
                              }
                            : null,
                    ].filter(Boolean) as { key: string; icon: React.ReactNode; heading: string; body: string }[];

                    return (
                        <>
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                                <BrutalCard className={`${hasMetrics ? 'md:col-span-5' : 'md:col-span-12'} p-5 space-y-3`}>
                                    <h2 className="font-mono text-xs font-bold uppercase text-brand-blue">
                                        {isId ? 'Profil Proyek' : 'Project Metadata'}
                                    </h2>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                                        <div>
                                            <p className="font-mono text-[11px] text-ink-muted uppercase">{isId ? 'Peran' : 'Role'}</p>
                                            <p className="font-bold text-ink">{(isId ? project.role_id : project.role_en) || 'Engineer'}</p>
                                        </div>
                                        <div>
                                            <p className="font-mono text-[11px] text-ink-muted uppercase">{isId ? 'Tahun' : 'Year'}</p>
                                            <p className="font-bold font-mono text-ink">{project.year}</p>
                                        </div>
                                        {project.client_or_org && (
                                            <div>
                                                <p className="font-mono text-[11px] text-ink-muted uppercase">{isId ? 'Organisasi' : 'Organization'}</p>
                                                <p className="font-bold text-ink">{project.client_or_org}</p>
                                            </div>
                                        )}
                                        {project.team_size && (
                                            <div>
                                                <p className="font-mono text-[11px] text-ink-muted uppercase inline-flex items-center gap-1">
                                                    <Users className="w-3 h-3" /> Team
                                                </p>
                                                <p className="font-bold text-ink">{project.team_size}</p>
                                            </div>
                                        )}
                                    </div>
                                    {(project.skills || []).length > 0 && (
                                        <div className="pt-3 border-t-2 border-border-hard">
                                            <p className="font-mono text-[11px] text-ink-muted uppercase mb-2">Tech Stack</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {(project.skills || []).map((sk) => (
                                                    <Link
                                                        key={sk.id}
                                                        href={`/projects?tech=${sk.slug}`}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint"
                                                    >
                                                        <BrandIcon slug={sk.icon_slug} className="w-3.5 h-3.5 text-brand-blue" />
                                                        <span>{sk.name}</span>
                                                    </Link>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </BrutalCard>

                                {hasMetrics && (
                                    <div className="md:col-span-7 centered-grid-3-sm cg-gap-4">
                                        {metrics.map((metric, idx) => (
                                            <BrutalCard key={idx} className="p-5 flex flex-col justify-between bg-surface-alt">
                                                <span className="font-mono text-xs font-bold uppercase text-brand-blue">
                                                    {metric.label}
                                                </span>
                                                <span className="font-display font-bold text-2xl sm:text-3xl text-ink mt-3">
                                                    {metric.value}
                                                </span>
                                            </BrutalCard>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {deepDiveCards.length > 0 && (
                                <div
                                    className={`grid grid-cols-1 gap-6 ${
                                        deepDiveCards.length === 3
                                            ? 'lg:grid-cols-3'
                                            : deepDiveCards.length === 2
                                              ? 'lg:grid-cols-2'
                                              : ''
                                    }`}
                                >
                                    {deepDiveCards.map((card) => (
                                        <BrutalCard key={card.key} className="p-6 space-y-3">
                                            <div className="inline-flex items-center gap-2 text-brand-blue font-mono text-xs font-bold uppercase">
                                                {card.icon}
                                                <span>{card.heading}</span>
                                            </div>
                                            <ChatRichText
                                                content={card.body}
                                                className="space-y-2.5 text-sm text-ink leading-relaxed break-words"
                                            />
                                        </BrutalCard>
                                    ))}
                                </div>
                            )}
                        </>
                    );
                })()}

                {(() => {
                    const rawBody = ((isId ? project.body_id : project.body_en) || '').trim();
                    if (!rawBody) return null;
                    const looksLikeHtml = /<(p|div|h[1-6]|ul|ol|li|strong|em|pre|blockquote|table|img|br)\b/i.test(rawBody);
                    const safeProjectHtml = looksLikeHtml ? formatArticleContent(rawBody).html : '';
                    return (
                        <BrutalCard className="p-6 sm:p-8">
                            {looksLikeHtml ? (
                                <div className="blog-article-content" dangerouslySetInnerHTML={{ __html: safeProjectHtml }} />
                            ) : (
                                <ChatRichText
                                    content={rawBody}
                                    className="space-y-3 text-[15px] text-ink leading-relaxed break-words"
                                />
                            )}
                        </BrutalCard>
                    );
                })()}

                {/* Related Projects */}
                {related.length > 0 && (
                    <div className="pt-8 border-t-2 border-border-hard">
                        <h2 className="font-display font-bold text-2xl text-ink mb-5 inline-flex items-center gap-2">
                            <Layers className="w-6 h-6 text-brand-blue" />
                            <span>{isId ? 'Proyek Terkait Lainnya' : 'Related Engineering Projects'}</span>
                        </h2>
                        <div className="centered-grid-3 cg-gap-5">
                            {related.map((rel) => (
                                <BrutalCard key={rel.id} hover className="p-4 flex flex-col justify-between gap-3">
                                    <div>
                                        <span className="font-mono text-xs text-brand-blue font-bold">{rel.year}</span>
                                        <h3 className="font-display font-bold text-base text-ink mt-1">
                                            {isId ? rel.title_id : rel.title_en}
                                        </h3>
                                        <p className="text-xs text-ink-muted line-clamp-2 mt-1.5">
                                            <InlineRichText text={isId ? rel.summary_id : rel.summary_en} />
                                        </p>
                                    </div>
                                    <Link
                                        href={`/projects/${rel.slug}`}
                                        className="font-mono text-xs font-bold text-brand-blue hover:underline inline-flex items-center gap-1"
                                    >
                                        <span>{isId ? 'Lihat Studi Kasus' : 'Read Case Study'}</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                </BrutalCard>
                            ))}
                        </div>
                    </div>
                )}

                {/* Bidirectional Hub-and-Spoke: Related Engineering Blog Articles */}
                {relatedArticles.length > 0 && (
                    <div className="pt-8 border-t-2 border-border-hard">
                        <h2 className="font-display font-bold text-2xl text-ink mb-5 inline-flex items-center gap-2">
                            <Layers className="w-6 h-6 text-brand-blue" />
                            <span>{isId ? 'Artikel Teknis Terkait' : 'Related Engineering Articles'}</span>
                        </h2>
                        <div className="centered-grid-3 cg-gap-5">
                            {relatedArticles.map((art) => (
                                <BrutalCard key={art.id} hover className="p-4 flex flex-col justify-between gap-3">
                                    <div>
                                        <span className="font-mono text-xs text-brand-blue font-bold">
                                            {Math.max(1, Math.ceil((art.word_count || 200) / 200))} min read
                                        </span>
                                        <h3 className="font-display font-bold text-base text-ink mt-1">
                                            {isId ? art.title_id : art.title_en}
                                        </h3>
                                        <p className="text-xs text-ink-muted line-clamp-2 mt-1.5">
                                            {isId ? art.excerpt_id : art.excerpt_en}
                                        </p>
                                    </div>
                                    <Link
                                        href={`/blog/${art.slug}`}
                                        className="font-mono text-xs font-bold text-brand-blue hover:underline inline-flex items-center gap-1"
                                    >
                                        <span>{isId ? 'Baca Artikel' : 'Read Article'}</span>
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                </BrutalCard>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </PublicLayout>
    );
}
