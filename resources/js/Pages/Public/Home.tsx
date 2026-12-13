import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ArrowUpRight,
    Award,
    BookOpen,
    Briefcase,
    Calendar,
    CheckSquare,
    ChevronLeft,
    ChevronRight,
    Clock,
    ExternalLink,
    FileText,
    GraduationCap,
    HelpCircle,
    MapPin,
    Quote,
    ShieldCheck,
    Trophy,
} from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, SectionHeader } from '@/components/BrutalUi';
import { InlineRichText } from '@/components/ChatRichText';
import type { InsightsData } from '@/components/HomeInsightsCharts';
import { BrandIcon, ServiceIcon } from '@/lib/icons';

const LazyHomeInsightsCharts = React.lazy(() => import('@/components/HomeInsightsCharts'));
import type {
    BlogPost,
    Certification,
    Education,
    Experience,
    FaqItem,
    HeroPhoto,
    HomepageSection,
    Project,
    SharedPageProps,
    Skill,
} from '@/types';

interface HomeProps {
    sections: HomepageSection[];
    services: {
        id: number;
        title_en: string;
        title_id: string;
        description_en: string;
        description_id: string;
        icon_name: string;
        highlights_en?: string[];
        highlights_id?: string[];
    }[];
    featuredProjects: Project[];
    experiences: Experience[];
    educations: Education[];
    coreSkills: Skill[];
    certifications: Certification[];
    latestBlogs: BlogPost[];
    testimonials: {
        id: number;
        author_name: string;
        author_role: string;
        author_company?: string | null;
        quote_en: string;
        quote_id: string;
        linkedin_url?: string | null;
    }[];
    achievements: {
        id: number;
        title_en: string;
        title_id: string;
        issuer: string;
        category: string;
        description_en?: string | null;
        description_id?: string | null;
        achieved_at?: string | null;
    }[];
    faqs: FaqItem[];
    insights: {
        categories: { name: string; slug: string; count: number }[];
        skillDomains: { domain: string; slug: string; evidence: number; projects: number; certifications: number; count: number }[];
        timeline: { year: string; projects: number; certifications: number; articles: number }[];
        totals: { projects: number; certifications: number; skills: number; articles: number };
    };
}

/**
 * Isolated memoized Hero Photo Carousel:
 * - Renders ONLY the active slide <img> so hidden slides NEVER compete with LCP on initial load
 * - Deferred background preloading of secondary slides occurs strictly after idle / interaction
 * - Pagination dots guarantee >= 24x24px WCAG 2.2 touch targets
 */
const HeroPhotoCarousel = React.memo(function HeroPhotoCarousel({
    photos,
    intervalMs,
    location,
    fallbackName,
    isId,
}: {
    photos: HeroPhoto[];
    intervalMs: number;
    location?: string;
    fallbackName: string;
    isId: boolean;
}) {
    const [photoIdx, setPhotoIdx] = useState(0);
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        if (photos.length <= 1 || paused || intervalMs <= 0) return;
        const safeMs = Math.max(2500, intervalMs);
        const timer = window.setInterval(() => {
            if (typeof document !== 'undefined' && document.hidden) return;
            setPhotoIdx((prev) => (prev + 1) % photos.length);
        }, safeMs);
        return () => window.clearInterval(timer);
    }, [photos.length, paused, intervalMs]);

    // Preload next carousel image gently after initial paint/idle so transitions feel instant without blocking LCP
    useEffect(() => {
        if (photos.length <= 1 || typeof window === 'undefined') return;
        const nextIdx = (photoIdx + 1) % photos.length;
        const nextUrl = photos[nextIdx]?.url;
        if (!nextUrl) return;
        const timer = window.setTimeout(() => {
            const img = new Image();
            img.decoding = 'async';
            img.src = nextUrl;
        }, photoIdx === 0 ? 2200 : 100);
        return () => window.clearTimeout(timer);
    }, [photoIdx, photos]);

    const activeIndex = photoIdx % photos.length;
    const activePhoto = photos[activeIndex] || photos[0];
    const posClass =
        activePhoto.focal_point === 'top'
            ? 'object-top'
            : activePhoto.focal_point === 'bottom'
              ? 'object-bottom'
              : 'object-center';

    return (
        <BrutalCard className="p-2.5 bg-surface max-w-[290px] sm:max-w-[330px] mx-auto lg:ml-auto lg:mr-0">
            <div
                className="relative border-2 border-border-hard overflow-hidden aspect-square bg-surface-alt"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
            >
                <img
                    src={activePhoto.url}
                    alt={(isId ? activePhoto.caption_id : activePhoto.caption_en) || fallbackName}
                    width={330}
                    height={330}
                    loading="eager"
                    fetchPriority={activeIndex === 0 ? 'high' : 'auto'}
                    decoding="async"
                    className={`w-full h-full object-cover ${posClass} transition-opacity duration-300`}
                />
                {photos.length > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={() => setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)}
                            aria-label={isId ? 'Foto sebelumnya' : 'Previous photo'}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 min-w-8 min-h-8 inline-flex items-center justify-center bg-surface/95 hover:bg-brand-blue hover:text-white text-ink border-2 border-border-hard cursor-pointer transition-colors"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                            aria-label={isId ? 'Foto berikutnya' : 'Next photo'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 min-w-8 min-h-8 inline-flex items-center justify-center bg-surface/95 hover:bg-brand-blue hover:text-white text-ink border-2 border-border-hard cursor-pointer transition-colors"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </>
                )}
            </div>

            {/* Dedicated Bar Below Photo (never overlaps face!) */}
            <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-ink min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                    <span className="truncate">{location}</span>
                </div>
                {photos.length > 1 ? (
                    <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Photo selector">
                        {photos.map((_, idx) => (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => setPhotoIdx(idx)}
                                aria-label={`Photo ${idx + 1}`}
                                aria-pressed={idx === activeIndex}
                                className="min-w-7 min-h-6 inline-flex items-center justify-center cursor-pointer"
                            >
                                <span
                                    className={`block h-2.5 border-2 border-border-hard transition-all ${
                                        idx === activeIndex
                                            ? 'w-5 bg-brand-blue'
                                            : 'w-2.5 bg-surface-alt hover:bg-brand-tint'
                                    }`}
                                />
                            </button>
                        ))}
                    </div>
                ) : (
                    <BrutalBadge variant="blue">VERIFIED</BrutalBadge>
                )}
            </div>
        </BrutalCard>
    );
});

function InsightsChartsDeferred({ insights, isId }: { insights: InsightsData; isId: boolean }) {
    const [shouldMount, setShouldMount] = useState(false);
    const holderRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (shouldMount) return;
        const el = holderRef.current;
        if (!el || typeof IntersectionObserver === 'undefined') {
            setShouldMount(true);
            return;
        }
        const obs = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setShouldMount(true);
                    obs.disconnect();
                }
            },
            { threshold: 0.01, rootMargin: '0px' },
        );
        obs.observe(el);
        return () => obs.disconnect();
    }, [shouldMount]);

    const fallbackGrid = (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6" role="status" aria-busy="true" aria-label={isId ? 'Memuat grafik analisis' : 'Loading insight charts'}>
            {[0, 1, 2].map((i) => (
                <div key={i} className="brutal-card p-5 h-[338px] bg-surface animate-pulse" />
            ))}
        </div>
    );

    return (
        <div ref={holderRef} className="min-h-[338px]">
            {shouldMount ? <Suspense fallback={fallbackGrid}><LazyHomeInsightsCharts insights={insights} isId={isId} /></Suspense> : fallbackGrid}
        </div>
    );
}

export default function Home({
    sections,
    services,
    featuredProjects,
    experiences,
    educations,
    coreSkills,
    certifications,
    latestBlogs,
    testimonials,
    achievements,
    faqs,
    insights,
}: HomeProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const profile = site.profile;
    const isId = locale === 'id';

    const rawHeroPhotos = profile?.hero_photos_json;
    const heroPhotos: HeroPhoto[] =
        Array.isArray(rawHeroPhotos) && rawHeroPhotos.length > 0
            ? rawHeroPhotos
            : [
                  {
                      url: profile?.avatar_url || '/storage/legacy/mydiri/anggi.png',
                      focal_point: 'top',
                      caption_en: profile?.full_name || 'Anggi Maulana',
                      caption_id: profile?.full_name || 'Anggi Maulana',
                  },
              ];

    const heroSocials = (site.socials || []).filter((s) => s.show_in_hero);

    const skillTiers = site.taxonomies?.skill_tier || [];
    const resolveTier = (slug: string) => {
        const found = skillTiers.find((t) => t.slug === slug);
        return found ? (isId ? found.label_id : found.label_en) : slug;
    };

    const renderSection = (sec: HomepageSection) => {
        const eyebrow = isId ? sec.eyebrow_id : sec.eyebrow_en;
        const title = isId ? sec.title_id : sec.title_en;
        const subtitle = isId ? sec.subtitle_id : sec.subtitle_en;

        switch (sec.section_key) {
            case 'hero': {
                const heroBio = isId ? profile?.bio_id : profile?.bio_en;
                const heroTagline = isId ? profile?.subheadline_id : profile?.subheadline_en;
                return (
                    <section key={sec.id} className="min-h-[calc(100svh-4rem)] flex items-center py-8 sm:py-10">
                        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6">
                            {/* Full-Viewport Executive Hero: Tagline + Readable Bio + 2 CTAs + Socials + Compact Portrait */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                                {/* Left Column: Positioning, Dynamic Tagline, Readable Bio, CTAs & Social Row */}
                                <div className="lg:col-span-7 space-y-4 sm:space-y-5 min-w-0">
                                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-emerald-700 text-white border-2 border-border-hard shadow-[3px_3px_0px_var(--am-shadow-color)] font-mono text-xs font-bold uppercase tracking-wide max-w-full">
                                        <CheckSquare className="w-4 h-4 shrink-0" />
                                        <span className="truncate">
                                            {isId ? profile?.availability_label_id : profile?.availability_label_en}
                                        </span>
                                    </div>

                                    <div className="space-y-2.5">
                                        <p className="font-mono text-sm font-bold text-brand-blue uppercase tracking-wider">
                                            {profile?.full_name || 'Anggi Maulana'}
                                        </p>
                                        <h1 className="font-display font-bold text-3xl sm:text-5xl lg:text-[3.15rem] tracking-tight text-ink leading-[1.08]">
                                            {isId ? profile?.headline_id : profile?.headline_en}
                                        </h1>
                                        {heroTagline && (
                                            <p className="font-mono text-xs sm:text-sm font-bold text-brand-blue leading-relaxed">
                                                {heroTagline}
                                            </p>
                                        )}
                                    </div>

                                    {heroBio && (
                                        <div className="border-l-4 border-brand-blue border-y border-r border-border-hard/20 bg-surface/90 px-5 sm:px-6 py-4 max-w-2xl">
                                            <p className="text-[15px] sm:text-base text-ink leading-[1.75]">
                                                {heroBio}
                                            </p>
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-3 pt-1">
                                        <Link
                                            href={profile?.primary_cta_json?.href || '/resume'}
                                            className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-5 py-3 text-sm"
                                        >
                                            <FileText className="w-4 h-4" />
                                            <span>
                                                {isId
                                                    ? profile?.primary_cta_json?.label_id || 'Unduh Resume'
                                                    : profile?.primary_cta_json?.label_en || 'Download Resume'}
                                            </span>
                                        </Link>
                                        <Link
                                            href={profile?.secondary_cta_json?.href || '/projects'}
                                            className="brutal-btn bg-surface hover:bg-brand-tint text-ink px-5 py-3 text-sm"
                                        >
                                            <span>
                                                {isId
                                                    ? profile?.secondary_cta_json?.label_id || 'Jelajahi Proyek'
                                                    : profile?.secondary_cta_json?.label_en || 'Explore Projects'}
                                            </span>
                                            <ArrowRight className="w-4 h-4 text-brand-blue" />
                                        </Link>
                                    </div>

                                    {/* Dynamic Social Channels Row below CTAs */}
                                    {heroSocials.length > 0 && (
                                        <div className="pt-1 space-y-2">
                                            <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                                                {isId ? 'Terhubung & Profil Resmi' : 'Connect & Official Profiles'}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {heroSocials.map((soc) => (
                                                    <a
                                                        key={soc.id}
                                                        href={`/social/${soc.platform}/go`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        title={soc.handle ? `${soc.label} (${soc.handle})` : soc.label}
                                                        className="brutal-btn bg-surface hover:bg-brand-blue hover:text-white text-ink px-3 py-1.5 text-xs"
                                                    >
                                                        <BrandIcon slug={soc.icon_slug} className="w-3.5 h-3.5 shrink-0" />
                                                        <span>{soc.label}</span>
                                                    </a>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Right Column: Compact Isolated Zero-Flicker Rotating Multi-Photo Frame */}
                                <div className="lg:col-span-5">
                                    <HeroPhotoCarousel
                                        photos={heroPhotos}
                                        intervalMs={Number(profile?.hero_photo_interval_ms ?? 4500)}
                                        location={profile?.location}
                                        fallbackName={profile?.full_name || 'Anggi Maulana'}
                                        isId={isId}
                                    />
                                </div>
                            </div>

                            {/* Optional KPI Strip — OFF by default; configurable anytime via Admin -> Settings -> Profile */}
                            {profile?.show_hero_stats === true &&
                                Array.isArray(profile?.hero_stats_json) &&
                                profile.hero_stats_json.length > 0 && (
                                    <div className="centered-grid-4 cg-gap-3 mt-8">
                                        {profile.hero_stats_json.map((st, idx) => (
                                            <BrutalCard key={idx} hover className="px-4 py-3.5 flex items-center justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="font-mono text-[11px] font-bold uppercase text-ink-muted truncate">
                                                        {isId ? st.label_id : st.label_en}
                                                    </p>
                                                    <p className="font-display font-bold text-xl sm:text-2xl text-ink mt-0.5 truncate">
                                                        {st.value}
                                                    </p>
                                                </div>
                                                <div className="w-9 h-9 bg-brand-tint text-brand-blue border-2 border-border-hard flex items-center justify-center shrink-0">
                                                    <ServiceIcon name={st.icon} className="w-4 h-4" />
                                                </div>
                                            </BrutalCard>
                                        ))}
                                    </div>
                                )}
                        </div>
                    </section>
                );
            }

            case 'insights':
                return (
                    <section key={sec.id} className="py-14 border-y-2 border-border-hard bg-surface/70">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/skills"
                                actionLabel={isId ? 'Lihat Matriks Keahlian' : 'Inspect Skills Matrix'}
                            />
                            <InsightsChartsDeferred insights={insights} isId={isId} />
                        </div>
                    </section>
                );

            case 'services': {
                if (services.length === 0) return null;
                return (
                    <section key={sec.id} className="py-16">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
                            <div className="centered-grid-3">
                                {services.map((svc, idx) => {
                                    const highlights = ((isId ? svc.highlights_id : svc.highlights_en) || []).filter(Boolean);
                                    return (
                                        <BrutalCard key={svc.id} hover className="p-6 flex flex-col justify-between">
                                            <div>
                                                <div className="flex items-center justify-between mb-4">
                                                    <div className="w-12 h-12 bg-brand-blue text-white border-2 border-border-hard shadow-[3px_3px_0px_var(--am-shadow-color)] flex items-center justify-center">
                                                        <ServiceIcon name={svc.icon_name} className="w-6 h-6" />
                                                    </div>
                                                    <span className="font-mono font-bold text-xs text-ink-muted">
                                                        {String(idx + 1).padStart(2, '0')}
                                                    </span>
                                                </div>
                                                <h3 className="font-display font-bold text-xl text-ink mb-2">
                                                    {isId ? svc.title_id : svc.title_en}
                                                </h3>
                                                <p className="text-sm text-ink-muted leading-relaxed">
                                                    {isId ? svc.description_id : svc.description_en}
                                                </p>
                                            </div>
                                            {highlights.length > 0 && (
                                                <div className="mt-5 pt-4 border-t-2 border-border-hard space-y-1.5">
                                                    {highlights.map((h, i) => (
                                                        <div key={i} className="flex items-center gap-2 text-xs font-mono font-bold text-ink">
                                                            <span className="w-2 h-2 bg-brand-blue border border-border-hard shrink-0" />
                                                            <span>{h}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </BrutalCard>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                );
            }

            case 'projects':
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard bg-surface/60">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/projects"
                                actionLabel={isId ? `Selengkapnya (${insights.totals.projects} Proyek)` : `View All ${insights.totals.projects} Projects`}
                            />
                            <div className="centered-grid-3">
                                {featuredProjects.map((project) => (
                                    <BrutalCard key={project.id} hover className="flex flex-col overflow-hidden">
                                        <Link href={`/projects/${project.slug}`} className="block border-b-2 border-border-hard aspect-[16/10] bg-surface-alt overflow-hidden">
                                            <img
                                                src={project.cover?.url || '/storage/legacy/portfolios/jokiinit.png'}
                                                alt={isId ? project.title_id : project.title_en}
                                                width={480}
                                                height={300}
                                                loading="lazy"
                                                decoding="async"
                                                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                            />
                                        </Link>
                                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                            <div>
                                                <div className="flex items-start justify-between gap-2 mb-2.5">
                                                    <div className="flex flex-wrap gap-1">
                                                        {(project.categories && project.categories.length > 0
                                                            ? project.categories
                                                            : project.category
                                                              ? [project.category]
                                                              : []
                                                        ).map((cat, cIdx) => (
                                                            <BrutalBadge key={cat.id} variant={cIdx === 0 ? 'sky' : 'neutral'}>
                                                                {isId ? cat.name_id : cat.name_en}
                                                            </BrutalBadge>
                                                        ))}
                                                    </div>
                                                    <span className="font-mono text-xs font-bold text-ink-muted shrink-0">{project.year}</span>
                                                </div>
                                                <Link href={`/projects/${project.slug}`}>
                                                    <h3 className="font-display font-bold text-lg text-ink hover:text-brand-blue leading-snug">
                                                        {isId ? project.title_id : project.title_en}
                                                    </h3>
                                                </Link>
                                                <p className="mt-2 text-sm text-ink-muted line-clamp-3">
                                                    <InlineRichText text={isId ? project.summary_id : project.summary_en} />
                                                </p>
                                            </div>
                                            <div className="space-y-3">
                                                <div className="flex flex-wrap gap-1.5">
                                                    {(project.skills || []).slice(0, 4).map((sk) => (
                                                        <Link
                                                            key={sk.id}
                                                            href={`/projects?tech=${sk.slug}`}
                                                            className="px-2 py-0.5 text-[11px] font-mono font-bold border border-border-hard bg-surface-alt hover:bg-brand-tint"
                                                        >
                                                            {sk.name}
                                                        </Link>
                                                    ))}
                                                </div>
                                                <Link
                                                    href={`/projects/${project.slug}`}
                                                    className="brutal-btn w-full bg-brand-blue text-white py-2 text-xs"
                                                >
                                                    <span>{isId ? 'Baca Studi Kasus' : 'Read Case Study'}</span>
                                                    <ArrowRight className="w-3.5 h-3.5" />
                                                </Link>
                                            </div>
                                        </div>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'experience':
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/experience"
                                actionLabel={isId ? 'Selengkapnya Pengalaman' : 'Full Experience Timeline'}
                            />
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                <div className="lg:col-span-8 space-y-4">
                                    {experiences.map((exp) => (
                                        <BrutalCard key={exp.id} hover className="p-5">
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                <BrutalBadge variant={exp.is_current ? 'success' : 'sky'}>
                                                    <Briefcase className="w-3 h-3" />
                                                    {exp.type}
                                                </BrutalBadge>
                                                <span className="font-mono text-xs font-bold text-ink-muted inline-flex items-center gap-1.5">
                                                    <Calendar className="w-3.5 h-3.5 text-brand-blue" />
                                                    {exp.started_at?.slice(0, 7)} — {exp.is_current ? (isId ? 'Sekarang' : 'Present') : exp.ended_at?.slice(0, 7)}
                                                </span>
                                            </div>
                                            <h3 className="font-display font-bold text-lg text-ink">
                                                {isId ? exp.role_id : exp.role_en}
                                            </h3>
                                            <p className="text-sm font-bold text-brand-blue">{exp.organization}</p>
                                            <p className="mt-2 text-sm text-ink-muted">{isId ? exp.summary_id : exp.summary_en}</p>
                                        </BrutalCard>
                                    ))}
                                </div>
                                <div className="lg:col-span-4 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-display font-bold text-lg inline-flex items-center gap-2">
                                            <GraduationCap className="w-5 h-5 text-brand-blue" />
                                            <span>{isId ? 'Pendidikan' : 'Education'}</span>
                                        </h3>
                                        <Link href="/education" className="text-xs font-mono font-bold text-brand-blue hover:underline">
                                            {isId ? 'Detail' : 'Details'}
                                        </Link>
                                    </div>
                                    {educations.map((edu) => {
                                        const gpaLabel =
                                            edu.show_gpa && edu.gpa
                                                ? edu.gpa.includes('/') || !edu.gpa_max
                                                    ? edu.gpa
                                                    : `${edu.gpa}/${edu.gpa_max}`
                                                : null;
                                        const desc = (isId ? edu.description_id : edu.description_en) || edu.description_en || edu.description_id || '';
                                        return (
                                            <BrutalCard key={edu.id} className="p-5 space-y-1.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="font-mono text-xs font-bold text-brand-blue">
                                                        {edu.started_at?.slice(0, 4)} — {edu.is_current ? (isId ? 'Sekarang' : 'Present') : edu.ended_at?.slice(0, 4)}
                                                    </span>
                                                    {gpaLabel && (
                                                        <BrutalBadge variant="sky" className="text-[10px]">
                                                            {isId ? `IPK ${gpaLabel}` : `GPA ${gpaLabel}`}
                                                        </BrutalBadge>
                                                    )}
                                                </div>
                                                <h4 className="font-display font-bold text-base text-ink">{edu.institution}</h4>
                                                <p className="text-sm font-semibold text-ink-muted">
                                                    {isId ? `${edu.degree_id} — ${edu.field_id}` : `${edu.degree_en} — ${edu.field_en}`}
                                                </p>
                                                {desc && (
                                                    <p className="text-xs text-ink-muted leading-relaxed line-clamp-2 pt-0.5">
                                                        {desc}
                                                    </p>
                                                )}
                                            </BrutalCard>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </section>
                );

            case 'skills':
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard bg-surface/60">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/skills"
                                actionLabel={isId ? `Semua Keahlian (${insights.totals.skills})` : `All ${insights.totals.skills} Skills`}
                            />
                            <div className="centered-grid-4 cg-gap-sm">
                                {coreSkills.map((sk) => (
                                    <Link
                                        key={sk.id}
                                        href={`/projects?tech=${sk.slug}`}
                                        className="brutal-card brutal-card-hover p-4 flex items-center justify-between gap-3 cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-9 h-9 bg-brand-tint text-brand-blue border-2 border-border-hard flex items-center justify-center shrink-0">
                                                <BrandIcon slug={sk.icon_slug} className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-display font-bold text-sm text-ink truncate" title={sk.name}>
                                                    {sk.name}
                                                </p>
                                                <p className="font-mono text-[10px] text-ink-muted uppercase truncate">
                                                    {resolveTier(sk.proficiency_tier)}
                                                </p>
                                            </div>
                                        </div>
                                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 bg-surface-alt border border-border-hard text-brand-blue shrink-0">
                                            {sk.projects_count ?? 0} {isId ? 'Proyek' : 'Proj'}
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'certifications':
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/certifications"
                                actionLabel={isId ? `Semua Sertifikasi (${insights.totals.certifications})` : `All ${insights.totals.certifications} Certifications`}
                            />
                            <div className="centered-grid-3">
                                {certifications.map((cert) => (
                                    <BrutalCard key={cert.id} hover className="flex flex-col overflow-hidden">
                                        <Link href={`/certifications?cert=${cert.slug}`} className="block aspect-[16/10] border-b-2 border-border-hard bg-surface-alt overflow-hidden">
                                            <img
                                                src={cert.image?.url || '/storage/legacy/certification/ml-terapan.png'}
                                                alt={isId ? cert.title_id : cert.title_en}
                                                width={480}
                                                height={300}
                                                loading="lazy"
                                                decoding="async"
                                                className="w-full h-full object-cover"
                                            />
                                        </Link>
                                        <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <BrutalBadge variant="blue">
                                                        <ShieldCheck className="w-3 h-3" />
                                                        {cert.category}
                                                    </BrutalBadge>
                                                    <span className="font-mono text-xs text-ink-muted">{cert.issuer}</span>
                                                </div>
                                                <h3 className="font-display font-bold text-base text-ink leading-snug">
                                                    {isId ? cert.title_id : cert.title_en}
                                                </h3>
                                            </div>
                                            <div className="flex items-center gap-2 pt-2">
                                                <Link
                                                    href={`/certifications?cert=${cert.slug}`}
                                                    className="brutal-btn flex-1 bg-surface-alt text-ink py-1.5 text-xs"
                                                >
                                                    <Award className="w-3.5 h-3.5 text-brand-blue" />
                                                    <span>{isId ? 'Pratinjau' : 'Inspect'}</span>
                                                </Link>
                                                {cert.credential_url && (
                                                    <a
                                                        href={cert.credential_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs"
                                                    >
                                                        <span>Verify</span>
                                                        <ExternalLink className="w-3.5 h-3.5" />
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'blog':
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard bg-surface/60">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/blog"
                                actionLabel={isId ? 'Selengkapnya Artikel Blog' : 'Read All Articles'}
                            />
                            <div className="centered-grid-3">
                                {latestBlogs.map((post) => (
                                    <BrutalCard key={post.id} hover className="flex flex-col overflow-hidden">
                                        <Link href={`/blog/${post.slug}`} className="block aspect-[16/9] border-b-2 border-border-hard bg-surface-alt overflow-hidden">
                                            <img
                                                src={post.cover?.url || post.cover_image_url || '/storage/legacy/portfolios/rag-llm.png'}
                                                alt={isId ? post.title_id : post.title_en}
                                                width={480}
                                                height={270}
                                                loading="lazy"
                                                decoding="async"
                                                className="w-full h-full object-cover"
                                            />
                                        </Link>
                                        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <BrutalBadge variant="sky">
                                                        {isId ? post.category?.name_id : post.category?.name_en}
                                                    </BrutalBadge>
                                                    <span className="font-mono text-xs text-ink-muted inline-flex items-center gap-1">
                                                        <Clock className="w-3.5 h-3.5 text-brand-blue" />
                                                        {Math.max(1, Math.ceil((post.word_count || 200) / 200))} min
                                                    </span>
                                                </div>
                                                <Link href={`/blog/${post.slug}`}>
                                                    <h3 className="font-display font-bold text-lg text-ink hover:text-brand-blue leading-snug">
                                                        {isId ? post.title_id : post.title_en}
                                                    </h3>
                                                </Link>
                                                <p className="mt-2 text-sm text-ink-muted line-clamp-3">
                                                    {isId ? post.excerpt_id : post.excerpt_en}
                                                </p>
                                            </div>
                                            <Link
                                                href={`/blog/${post.slug}`}
                                                className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-brand-blue hover:underline"
                                            >
                                                <BookOpen className="w-3.5 h-3.5" />
                                                <span>{isId ? 'Baca Selengkapnya' : 'Read Full Article'}</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        </div>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'testimonials':
                if (testimonials.length === 0) return null;
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
                            <div className="centered-grid-3">
                                {testimonials.map((t) => (
                                    <BrutalCard key={t.id} className="p-6 flex flex-col justify-between gap-4">
                                        <div>
                                            <Quote className="w-7 h-7 text-brand-blue mb-3" />
                                            <p className="text-sm text-ink leading-relaxed">
                                                "{isId ? t.quote_id : t.quote_en}"
                                            </p>
                                        </div>
                                        <div className="pt-3 border-t-2 border-border-hard">
                                            <p className="font-display font-bold text-sm text-ink">{t.author_name}</p>
                                            <p className="font-mono text-xs text-ink-muted">
                                                {t.author_role}{t.author_company ? ` | ${t.author_company}` : ''}
                                            </p>
                                        </div>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'achievements':
                if (achievements.length === 0) return null;
                return (
                    <section key={sec.id} className="py-14 border-t-2 border-border-hard bg-surface/60">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
                            <div className="centered-grid-3">
                                {achievements.map((a) => (
                                    <BrutalCard key={a.id} hover className="p-5 space-y-2.5">
                                        <div className="flex items-center justify-between">
                                            <BrutalBadge variant="warning">
                                                <Trophy className="w-3 h-3" />
                                                {a.category}
                                            </BrutalBadge>
                                            <span className="font-mono text-xs text-ink-muted">{a.achieved_at?.slice(0, 4)}</span>
                                        </div>
                                        <h3 className="font-display font-bold text-base text-ink">
                                            {isId ? a.title_id : a.title_en}
                                        </h3>
                                        <p className="text-xs font-bold text-brand-blue">{a.issuer}</p>
                                        <p className="text-sm text-ink-muted">{isId ? a.description_id : a.description_en}</p>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'faq':
                if (faqs.length === 0) return null;
                return (
                    <section key={sec.id} className="py-16 border-t-2 border-border-hard">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <SectionHeader
                                eyebrow={eyebrow}
                                title={title}
                                subtitle={subtitle}
                                actionHref="/faq"
                                actionLabel={isId ? 'Semua FAQ' : 'View All FAQs'}
                            />
                            <div className="centered-grid-3">
                                {faqs.map((faq) => (
                                    <BrutalCard key={faq.id} hover className="p-5 flex flex-col justify-between gap-3">
                                        <div>
                                            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-brand-blue mb-2">
                                                <HelpCircle className="w-4 h-4" />
                                                <span>{isId ? faq.category?.name_id : faq.category?.name_en}</span>
                                            </div>
                                            <h3 className="font-display font-bold text-base text-ink leading-snug">
                                                {isId ? faq.question_id : faq.question_en}
                                            </h3>
                                            <p className="mt-2 text-sm text-ink-muted line-clamp-4">
                                                {isId ? faq.answer_id : faq.answer_en}
                                            </p>
                                        </div>
                                        <Link
                                            href={`/faq?open=${faq.slug}`}
                                            className="font-mono text-xs font-bold text-brand-blue hover:underline inline-flex items-center gap-1"
                                        >
                                            <span>{isId ? 'Baca detail' : 'Read answer'}</span>
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </Link>
                                    </BrutalCard>
                                ))}
                            </div>
                        </div>
                    </section>
                );

            case 'contact_cta':
                return (
                    <section key={sec.id} className="pt-14 pb-6">
                        <div className="max-w-7xl mx-auto px-4 sm:px-6">
                            <BrutalCard className="p-6 sm:p-10 bg-brand-blue dark:bg-blue-800 text-white">
                                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                                    <div className="lg:col-span-8 space-y-3">
                                        <span className="inline-block px-3 py-1 bg-slate-950 text-sky-300 border-2 border-slate-950 font-mono text-xs font-bold uppercase">
                                            {eyebrow || 'DIRECT CHANNEL'}
                                        </span>
                                        <h2 className="font-display font-bold text-2xl sm:text-4xl leading-tight text-white">
                                            {title}
                                        </h2>
                                        <p className="text-blue-50 text-sm sm:text-base max-w-2xl leading-relaxed">{subtitle}</p>
                                    </div>
                                    <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
                                        <Link
                                            href="/contact"
                                            className="brutal-btn bg-white hover:bg-blue-50 text-slate-950 px-5 py-3 text-sm"
                                        >
                                            <span>{isId ? 'Kirim Pesan' : 'Send Inquiry'}</span>
                                            <ArrowUpRight className="w-4 h-4" />
                                        </Link>
                                        <Link
                                            href="/resume"
                                            className="brutal-btn bg-slate-950 hover:bg-slate-900 text-white px-5 py-3 text-sm"
                                        >
                                            <FileText className="w-4 h-4" />
                                            <span>{isId ? 'Lihat CV' : 'Inspect CV'}</span>
                                        </Link>
                                    </div>
                                </div>
                            </BrutalCard>
                        </div>
                    </section>
                );

            default:
                return null;
        }
    };

    return (
        <PublicLayout telemetryEvent="page_view">
            {sections.map((sec) => renderSection(sec))}
        </PublicLayout>
    );
}
