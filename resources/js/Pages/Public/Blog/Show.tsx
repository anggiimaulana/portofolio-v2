import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Calendar,
    Clock,
    Compass,
    ExternalLink,
    Eye,
    Link2,
    List,
    MessageSquare,
    Rocket,
    ThumbsUp,
    User,
} from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import { ShareAction } from '@/components/ShareAction';
import { formatArticleContent } from '@/lib/seo';
import type { BlogPost, HubLink, SharedPageProps } from '@/types';

interface BlogShowProps {
    post: BlogPost;
    seriesPosts: { id: number; title_en: string; title_id: string; slug: string; series_order: number }[];
    related: BlogPost[];
    hubLinks?: HubLink[];
    prevPost: { slug: string; title_en: string; title_id: string } | null;
    nextPost: { slug: string; title_en: string; title_id: string } | null;
    giscus: { enabled: boolean; repo: string; repoId: string; category: string; categoryId: string };
}

export default function BlogShow({
    post,
    seriesPosts,
    related,
    hubLinks = [],
    prevPost,
    nextPost,
    giscus,
}: BlogShowProps) {
    const { locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [claps, setClaps] = useState(post.claps_count || 0);
    const giscusRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!giscus.enabled || !giscus.repo || !giscus.repoId || !giscus.categoryId || !giscusRef.current) {
            return;
        }
        const container = giscusRef.current;
        container.innerHTML = '';
        const isDark = document.documentElement.classList.contains('dark');
        const script = document.createElement('script');
        script.src = 'https://giscus.app/client.js';
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.setAttribute('data-repo', giscus.repo);
        script.setAttribute('data-repo-id', giscus.repoId);
        script.setAttribute('data-category', giscus.category || 'General');
        script.setAttribute('data-category-id', giscus.categoryId);
        script.setAttribute('data-mapping', 'pathname');
        script.setAttribute('data-strict', '0');
        script.setAttribute('data-reactions-enabled', '1');
        script.setAttribute('data-emit-metadata', '0');
        script.setAttribute('data-input-position', 'bottom');
        script.setAttribute('data-theme', isDark ? 'dark' : 'light');
        script.setAttribute('data-lang', isId ? 'id' : 'en');
        container.appendChild(script);
    }, [giscus.enabled, giscus.repo, giscus.repoId, giscus.category, giscus.categoryId, post.slug, isId]);

    const rawBody = (isId ? post.content_id || post.content_en : post.content_en || post.content_id) || '';
    const { html: formattedHtml, headings } = useMemo(() => formatArticleContent(rawBody), [rawBody]);

    const handleClap = async () => {
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        const resp = await fetch('/api/engage/clap', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
            body: JSON.stringify({ entity_type: 'blog', entity_id: post.id }),
        });
        if (resp.ok) {
            const d = await resp.json();
            setClaps(d.claps_count);
        }
    };

    const title = isId ? post.title_id : post.title_en;

    return (
        <PublicLayout telemetryEvent="blog_view" telemetryEntityType="blog" telemetryEntityId={post.id}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
                    <Link href="/blog" className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs">
                        <ArrowLeft className="w-4 h-4 text-brand-blue" />
                        <span>{isId ? 'Semua Artikel' : 'All Articles'}</span>
                    </Link>
                    <div className="flex items-center gap-2">
                        <button type="button" onClick={handleClap} className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs">
                            <ThumbsUp className="w-4 h-4 text-brand-blue" />
                            <span>{claps}</span>
                        </button>
                        <ShareAction
                            type="blog"
                            titleEn={post.title_en}
                            titleId={post.title_id}
                            summaryEn={post.excerpt_en}
                            summaryId={post.excerpt_id}
                            author={post.author_name || 'Anggi Maulana'}
                            tags={post.tags || []}
                            urlPath={`/blog/${post.slug}`}
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Main Article Column */}
                    <article className="lg:col-span-8 space-y-6">
                        <BrutalCard className="p-6 sm:p-8 space-y-5">
                            <div className="flex flex-wrap items-center gap-2">
                                {post.category && (
                                    <Link href={`/blog/category/${post.category.slug}`}>
                                        <BrutalBadge variant="blue">{isId ? post.category.name_id : post.category.name_en}</BrutalBadge>
                                    </Link>
                                )}
                                {post.series_name && (
                                    <BrutalBadge variant="warning">
                                        Series: {post.series_name} #{post.series_order}
                                    </BrutalBadge>
                                )}
                            </div>

                            <h1 className="font-display font-bold text-3xl sm:text-4xl text-ink leading-tight">
                                {title}
                            </h1>

                            <p className="text-base text-ink-muted leading-relaxed">
                                {isId ? post.excerpt_id : post.excerpt_en}
                            </p>

                            <div className="flex flex-wrap items-center gap-4 pt-3 border-t-2 border-border-hard font-mono text-xs text-ink-muted">
                                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                                    <User className="w-3.5 h-3.5 text-brand-blue" />
                                    {post.author_name || 'Anggi Maulana'}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                                    {post.published_at?.slice(0, 10)}
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-brand-blue" />
                                    {Math.max(1, Math.ceil((post.word_count || 200) / 200))} min read
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Eye className="w-3.5 h-3.5 text-brand-blue" />
                                    {post.views_count} views
                                </span>
                            </div>

                            {(post.cover?.url || post.cover_image_url) && (
                                <div className="border-2 border-border-hard overflow-hidden bg-surface-alt">
                                    <img
                                        src={post.cover?.url || post.cover_image_url || ''}
                                        alt={title}
                                        className="w-full aspect-[16/9] object-cover"
                                    />
                                </div>
                            )}

                            {/* Rendered & Double-Sanitized Article Content */}
                            <div
                                className="blog-article-content pt-2"
                                dangerouslySetInnerHTML={{ __html: formattedHtml }}
                            />

                            {/* References / Referensi */}
                            {(post.references_json || []).filter((r) => r?.title && r?.url).length > 0 && (
                                <section className="pt-6 border-t-2 border-border-hard space-y-3" aria-label={isId ? 'Referensi Artikel' : 'Article References'}>
                                    <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-2">
                                        <Link2 className="w-4 h-4 text-brand-blue" />
                                        <span>{isId ? 'Referensi & Sumber Rujukan' : 'References & Citations'}</span>
                                    </h2>
                                    <ol className="space-y-2">
                                        {(post.references_json || [])
                                            .filter((r) => r?.title && r?.url)
                                            .map((ref, idx) => (
                                                <li key={`${ref.url}-${idx}`}>
                                                    <a
                                                        href={ref.url}
                                                        target="_blank"
                                                        rel="noopener noreferrer nofollow"
                                                        className="group flex items-start justify-between gap-3 p-3 border-2 border-border-hard bg-surface-alt hover:bg-brand-tint transition-colors"
                                                    >
                                                        <div className="flex items-start gap-3 min-w-0">
                                                            <span className="font-mono text-xs font-bold text-brand-blue shrink-0 mt-0.5">
                                                                {String(idx + 1).padStart(2, '0')}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-sm text-ink-main group-hover:text-brand-blue leading-snug break-words">
                                                                    {ref.title}
                                                                </div>
                                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                                    {ref.source && (
                                                                        <span className="px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase border border-border-hard bg-surface-card text-ink-main">
                                                                            {ref.source}
                                                                        </span>
                                                                    )}
                                                                    <span className="font-mono text-[11px] text-ink-soft truncate max-w-[260px] sm:max-w-[440px]">
                                                                        {ref.url}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <ExternalLink className="w-4 h-4 shrink-0 text-ink-soft group-hover:text-brand-blue mt-0.5" />
                                                    </a>
                                                </li>
                                            ))}
                                    </ol>
                                </section>
                            )}

                            {/* Tags (rel="nofollow" for search crawl budget discipline) */}
                            {(post.tags || []).length > 0 && (
                                <div className="pt-5 border-t-2 border-border-hard flex flex-wrap gap-2">
                                    {post.tags!.map((tag) => (
                                        <Link
                                            key={tag}
                                            href={`/blog?tag=${encodeURIComponent(tag)}`}
                                            rel="nofollow"
                                            className="px-2.5 py-1 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint"
                                        >
                                            #{tag}
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </BrutalCard>

                        {/* Prev / Next Navigation */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {prevPost && (
                                <Link href={`/blog/${prevPost.slug}`} className="brutal-card brutal-card-hover p-4">
                                    <span className="font-mono text-[11px] font-bold text-brand-blue uppercase inline-flex items-center gap-1">
                                        <ArrowLeft className="w-3.5 h-3.5" /> Previous
                                    </span>
                                    <p className="font-display font-bold text-sm text-ink mt-1">
                                        {isId ? prevPost.title_id : prevPost.title_en}
                                    </p>
                                </Link>
                            )}
                            {nextPost && (
                                <Link href={`/blog/${nextPost.slug}`} className="brutal-card brutal-card-hover p-4 sm:text-right">
                                    <span className="font-mono text-[11px] font-bold text-brand-blue uppercase inline-flex items-center gap-1 sm:justify-end">
                                        Next <ArrowRight className="w-3.5 h-3.5" />
                                    </span>
                                    <p className="font-display font-bold text-sm text-ink mt-1">
                                        {isId ? nextPost.title_id : nextPost.title_en}
                                    </p>
                                </Link>
                            )}
                        </div>

                        {/* Funnel-Aware CTA Conversion Box */}
                        <BrutalCard className="p-6 bg-surface-alt flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-brand-blue">
                                    <Rocket className="w-3.5 h-3.5" />
                                    {post.funnel === 'bofu'
                                        ? isId ? 'Siap Implementasi' : 'Ready to Build'
                                        : post.funnel === 'mofu'
                                          ? isId ? 'Evaluasi Arsitektur' : 'Architecture Evaluation'
                                          : isId ? 'Langkah Selanjutnya' : 'Next Engineering Step'}
                                </span>
                                <h2 className="font-display font-bold text-lg text-ink">
                                    {post.funnel === 'bofu'
                                        ? isId ? 'Butuh Arsitektur AI, RAG, atau Sistem Web Produksi?' : 'Need Production AI, RAG, or Fullstack Systems?'
                                        : post.funnel === 'mofu'
                                          ? isId ? 'Bandingkan dengan Studi Kasus Proyek Terbangun' : 'Compare With Real Production Case Studies'
                                          : isId ? 'Jelajahi Blueprint & Studi Kasus Lengkap' : 'Explore Full Engineering Blueprints & Case Studies'}
                                </h2>
                                <p className="text-xs text-ink-muted">
                                    {post.funnel === 'bofu'
                                        ? isId ? 'Diskusikan kebutuhan sistem, audit keamanan OWASP, atau integrasi RAG khusus bisnis Anda.' : 'Discuss system architecture, OWASP hardening, or custom RAG pipelines tailored to your stack.'
                                        : isId ? 'Lihat implementasi nyata pada proyek AI/ML, Flutter Mobile, dan Laravel fullstack.' : 'Inspect shipped production builds across AI/ML, Flutter mobile, and Laravel fullstack systems.'}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2 shrink-0">
                                <Link href={post.funnel === 'bofu' ? '/contact' : '/projects'} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                    <span>{post.funnel === 'bofu' ? (isId ? 'Konsultasi Sekarang' : 'Start a Conversation') : (isId ? 'Lihat Proyek' : 'Explore Projects')}</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </Link>
                                {post.funnel !== 'bofu' && (
                                    <Link href="/contact" className="brutal-btn bg-surface text-ink px-4 py-2 text-xs">
                                        {isId ? 'Kontak' : 'Contact'}
                                    </Link>
                                )}
                            </div>
                        </BrutalCard>

                        {/* Giscus GitHub Discussions Embed */}
                        {giscus.enabled && giscus.repo && (
                            <BrutalCard className="p-6 space-y-4">
                                <h2 className="font-display font-bold text-lg text-ink inline-flex items-center gap-2">
                                    <MessageSquare className="w-5 h-5 text-brand-blue" />
                                    <span>{isId ? 'Diskusi Pembaca (GitHub Discussions)' : 'Reader Discussion (GitHub Discussions)'}</span>
                                </h2>
                                {giscus.repoId && giscus.categoryId ? (
                                    <div ref={giscusRef} className="giscus min-h-[120px]" />
                                ) : (
                                    <p className="text-xs font-mono text-ink-muted">
                                        Giscus repo {giscus.repo} ({giscus.category}) belum memiliki Repo ID / Category ID lengkap di Settings Hub.
                                    </p>
                                )}
                            </BrutalCard>
                        )}
                    </article>

                    {/* Sticky Sidebar: Table of Contents + Series + Related */}
                    <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
                        {headings.length > 0 && (
                            <BrutalCard className="p-5 space-y-3">
                                <h2 className="font-mono text-xs font-bold uppercase text-brand-blue inline-flex items-center gap-1.5">
                                    <List className="w-4 h-4" />
                                    <span>{isId ? 'Navigasi Cepat (Daftar Isi)' : 'Table of Contents'}</span>
                                </h2>
                                <div className="space-y-1.5">
                                    {headings.map((h) => (
                                        <a
                                            key={h.id}
                                            href={`#${h.id}`}
                                            className={`block text-xs font-semibold hover:text-brand-blue py-1 border-l-2 border-border-hard hover:border-brand-blue transition-colors ${
                                                h.level === 3 ? 'pl-5 text-ink-muted' : 'pl-3 text-ink'
                                            }`}
                                        >
                                            {h.text}
                                        </a>
                                    ))}
                                </div>
                            </BrutalCard>
                        )}

                        {seriesPosts.length > 1 && (
                            <BrutalCard className="p-5 space-y-3 bg-surface-alt">
                                <h2 className="font-mono text-xs font-bold uppercase text-brand-blue">
                                    Series: {post.series_name}
                                </h2>
                                <div className="space-y-2">
                                    {seriesPosts.map((sp) => (
                                        <Link
                                            key={sp.id}
                                            href={`/blog/${sp.slug}`}
                                            className={`block p-2.5 text-xs font-bold border-2 border-border-hard ${
                                                sp.id === post.id ? 'bg-brand-blue text-white' : 'bg-surface text-ink hover:bg-brand-tint'
                                            }`}
                                        >
                                            Part {sp.series_order}: {isId ? sp.title_id : sp.title_en}
                                        </Link>
                                    ))}
                                </div>
                            </BrutalCard>
                        )}

                        {hubLinks.length > 0 && (
                            <BrutalCard className="p-5 space-y-3 bg-surface-alt">
                                <h2 className="font-mono text-xs font-bold uppercase text-brand-blue inline-flex items-center gap-1.5">
                                    <Compass className="w-4 h-4" />
                                    <span>{isId ? 'Ekosistem & Solusi Terkait' : 'Explore Portfolio Hubs'}</span>
                                </h2>
                                <div className="space-y-2">
                                    {hubLinks.map((hl) => (
                                        <Link
                                            key={hl.url}
                                            href={hl.url}
                                            className="flex items-center justify-between gap-2 p-2.5 border-2 border-border-hard bg-surface hover:bg-brand-tint text-xs font-bold"
                                        >
                                            <span className="truncate">{isId ? hl.label_id : hl.label_en}</span>
                                            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-brand-tint text-brand-blue border border-border-hard shrink-0">{hl.badge}</span>
                                        </Link>
                                    ))}
                                </div>
                            </BrutalCard>
                        )}

                        {related.length > 0 && (
                            <BrutalCard className="p-5 space-y-3">
                                <h2 className="font-mono text-xs font-bold uppercase text-brand-blue inline-flex items-center gap-1.5">
                                    <BookOpen className="w-4 h-4" />
                                    <span>{isId ? 'Artikel Terkait' : 'Related Articles'}</span>
                                </h2>
                                <div className="space-y-3">
                                    {related.map((rel) => (
                                        <Link
                                            key={rel.id}
                                            href={`/blog/${rel.slug}`}
                                            className="block p-3 border-2 border-border-hard bg-surface hover:bg-brand-tint"
                                        >
                                            <p className="font-display font-bold text-xs text-ink leading-snug">
                                                {isId ? rel.title_id : rel.title_en}
                                            </p>
                                            <p className="font-mono text-[10px] text-ink-muted mt-1">
                                                {Math.max(1, Math.ceil((rel.word_count || 200) / 200))} min read
                                            </p>
                                        </Link>
                                    ))}
                                </div>
                            </BrutalCard>
                        )}
                    </aside>
                </div>
            </div>
        </PublicLayout>
    );
}
