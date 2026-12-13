import React, { useEffect, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    ChevronDown,
    FileText,
    Globe,
    Menu,
    Moon,
    Search,
    Sun,
    Terminal,
    X,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { BrandIcon } from '@/lib/icons';
import { FlashToast, VerifiedHumanTracker } from '@/components/BrutalUi';
import { CommandPalette } from '@/components/CommandPalette';
import { ChatbotWidget } from '@/components/ChatbotWidget';
import { syncClientCacheEpoch, useGlobalRouteLoading } from '@/lib/realtimeCache';

export function PublicLayout({
    children,
    telemetryEvent = 'page_view',
    telemetryEntityType,
    telemetryEntityId,
}: {
    children: React.ReactNode;
    telemetryEvent?: 'page_view' | 'project_view' | 'blog_view';
    telemetryEntityType?: 'project' | 'blog';
    telemetryEntityId?: number;
}) {
    const page = usePage<SharedPageProps & { seo?: { title?: string; description?: string } }>();
    const { locale, site, flash, auth, cacheEpoch, seo } = page.props;
    const pageUrl = page.url || '/';
    const resolvedPageTitle =
        seo?.title?.trim() || `${site.name || 'Anggi Maulana'} | Software Engineer`;
    const [mobileOpen, setMobileOpen] = useState(false);
    const [journeyOpen, setJourneyOpen] = useState(false);
    const [cmdOpen, setCmdOpen] = useState(false);
    const [isDark, setIsDark] = useState(false);
    const isRouteLoading = useGlobalRouteLoading();
    const mainRef = useRef<HTMLElement | null>(null);
    const scrollBarRef = useRef<HTMLDivElement | null>(null);

    // Zero-reflow GPU scroll reading progress bar (passive scroll + rAF, zero synchronous mount reflow)
    useEffect(() => {
        if (typeof window === 'undefined') return;
        let rafId = 0;
        const updateProgress = () => {
            rafId = 0;
            const el = scrollBarRef.current;
            if (!el) return;
            const docH = document.documentElement.scrollHeight - window.innerHeight;
            const ratio = docH > 20 ? Math.min(1, Math.max(0, window.scrollY / docH)) : 0;
            el.style.transform = `scaleX(${ratio})`;
        };
        const onScroll = () => {
            if (!rafId) rafId = window.requestAnimationFrame(updateProgress);
        };
        rafId = window.requestAnimationFrame(updateProgress);
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            if (rafId) window.cancelAnimationFrame(rafId);
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
        };
    }, [pageUrl]);

    // Batched-read/write GPU scroll-reveal across all public pages (zero interleaved forced reflow)
    useEffect(() => {
        if (typeof window === 'undefined' || !mainRef.current) return;
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduced || typeof IntersectionObserver === 'undefined') return;

        let observer: IntersectionObserver | null = null;
        let pending: HTMLElement[] = [];

        const rafId = window.requestAnimationFrame(() => {
            const root = mainRef.current;
            if (!root) return;
            const targets = Array.from(root.querySelectorAll<HTMLElement>('.brutal-card, [data-reveal], section h2')).filter(
                (el) => !el.closest('[role="dialog"]') && !el.closest('header') && !el.closest('footer'),
            );

            const viewH = window.innerHeight || 800;
            // Pure READ phase (collect all getBoundingClientRect before any DOM write)
            const tops = targets.map((el) => el.getBoundingClientRect().top);

            // Pure WRITE phase
            pending = [];
            targets.forEach((el, idx) => {
                if (tops[idx] < viewH * 0.94) {
                    el.removeAttribute('data-am-reveal');
                    return;
                }
                const delayMs = (idx % 4) * 45;
                el.style.setProperty('--am-delay', `${delayMs}ms`);
                el.setAttribute('data-am-reveal', 'pending');
                pending.push(el);
            });

            if (pending.length === 0) return;

            observer = new IntersectionObserver(
                (entries) => {
                    for (const entry of entries) {
                        if (entry.isIntersecting) {
                            const target = entry.target as HTMLElement;
                            target.setAttribute('data-am-reveal', 'visible');
                            observer?.unobserve(target);
                        }
                    }
                },
                { threshold: 0.05, rootMargin: '0px 0px -24px 0px' },
            );

            pending.forEach((el) => observer?.observe(el));
        });

        return () => {
            window.cancelAnimationFrame(rafId);
            observer?.disconnect();
            pending.forEach((el) => {
                if (el.getAttribute('data-am-reveal') === 'pending') {
                    el.setAttribute('data-am-reveal', 'visible');
                }
            });
        };
    }, [pageUrl]);

    // Sync server realtime cacheEpoch + live theme CSS variables dynamically
    useEffect(() => {
        syncClientCacheEpoch(cacheEpoch);
    }, [cacheEpoch]);

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const styleEl = document.getElementById('dynamic-theme-vars');
        if (styleEl && site.theme) {
            const hexOk = (v?: string, fallback = '#1D4ED8') =>
                v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
            styleEl.textContent = `:root:not(.dark){--am-brand-blue:${hexOk(site.theme.primary_blue, '#1D4ED8')};--am-brand-sky:${hexOk(site.theme.accent_sky, '#0284C7')};--am-canvas:${hexOk(site.theme.canvas_light, '#F4F7FC')};}`;
        }
    }, [site.theme]);

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setCmdOpen((v) => !v);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const toggleTheme = () => {
        const next = !isDark;
        setIsDark(next);
        document.documentElement.classList.toggle('dark', next);
        try {
            localStorage.setItem('am_theme', next ? 'dark' : 'light');
        } catch {}
    };

    const toggleLocale = () => {
        const next = locale === 'en' ? 'id' : 'en';
        const url = new URL(window.location.href);
        url.searchParams.set('lang', next);
        router.visit(url.pathname + url.search, { preserveScroll: true, preserveState: false });
    };

    const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
    const isActive = (path: string) => (path === '/' ? currentPath === '/' : currentPath.startsWith(path));

    const journeyItems = [
        { label: locale === 'id' ? 'Pengalaman & Pelatihan' : 'Experience & Training', href: '/experience' },
        { label: locale === 'id' ? 'Pendidikan' : 'Education', href: '/education' },
        { label: locale === 'id' ? 'Sertifikasi' : 'Certifications', href: '/certifications' },
        { label: locale === 'id' ? 'Keahlian & Tech Stack' : 'Skills & Tech Stack', href: '/skills' },
    ];

    const footerSocials = site.socials.filter((s) => s.show_in_footer);
    const brandSubtitle =
        locale === 'id'
            ? site.profile?.brand_subtitle_id || 'AI/ML & Fullstack'
            : site.profile?.brand_subtitle_en || 'AI/ML & Fullstack';
    const footerNote =
        locale === 'id'
            ? site.profile?.footer_note_id || 'Rekayasa Perangkat Lunak AI/ML & Fullstack — Indramayu, Indonesia'
            : site.profile?.footer_note_en || 'AI/ML & Fullstack Software Engineering — Indramayu, Indonesia';

    return (
        <div className="min-h-screen flex flex-col overflow-x-clip">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[90] brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
            >
                {locale === 'id' ? 'Lewati ke konten utama' : 'Skip to main content'}
            </a>
            <Head title={resolvedPageTitle} />
            <VerifiedHumanTracker
                eventType={telemetryEvent}
                entityType={telemetryEntityType}
                entityId={telemetryEntityId}
            />

            {/* Sticky Neobrutalism Top Navbar — Compact Mobile Bar (<768px) guarantees ZERO overflow */}
            <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-xs border-b-2 border-border-hard no-print">
                <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 min-w-0">
                    {/* Brand Mark */}
                    <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group min-w-0 shrink">
                        <div className="w-9 h-9 bg-brand-blue text-white border-2 border-border-hard shadow-[2px_2px_0px_var(--am-shadow-color)] flex items-center justify-center shrink-0 group-hover:translate-x-[1px] group-hover:translate-y-[1px] transition-transform">
                            <Terminal className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <span className="font-display font-bold text-sm sm:text-base tracking-tight block leading-none text-ink truncate">
                                {site.profile?.brand_mark || 'ANGGI.DEV'}
                            </span>
                            <span className="font-mono text-[10px] text-brand-blue font-bold uppercase tracking-wider block truncate mt-0.5">
                                {brandSubtitle}
                            </span>
                        </div>
                    </Link>

                    {/* Desktop Nav (>=1024px) */}
                    <nav className="hidden lg:flex items-center gap-1" aria-label="Primary Navigation">
                        <Link
                            href="/"
                            className={`px-3 py-1.5 text-sm font-bold border-2 transition-colors cursor-pointer ${
                                isActive('/')
                                    ? 'bg-brand-blue text-white border-border-hard'
                                    : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                            }`}
                        >
                            {locale === 'id' ? 'Beranda' : 'Home'}
                        </Link>
                        <Link
                            href="/projects"
                            className={`px-3 py-1.5 text-sm font-bold border-2 transition-colors cursor-pointer ${
                                isActive('/projects')
                                    ? 'bg-brand-blue text-white border-border-hard'
                                    : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                            }`}
                        >
                            {locale === 'id' ? 'Proyek' : 'Projects'}
                        </Link>

                        {/* Journey Dropdown */}
                        <div
                            className="relative"
                            onMouseEnter={() => setJourneyOpen(true)}
                            onMouseLeave={() => setJourneyOpen(false)}
                        >
                            <button
                                type="button"
                                onClick={() => setJourneyOpen((v) => !v)}
                                aria-expanded={journeyOpen}
                                aria-haspopup="true"
                                className={`px-3 py-1.5 text-sm font-bold border-2 inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                    ['/experience', '/education', '/certifications', '/skills'].some((p) => isActive(p))
                                        ? 'bg-brand-blue text-white border-border-hard'
                                        : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                                }`}
                            >
                                <span>{locale === 'id' ? 'Perjalanan' : 'Journey'}</span>
                                <ChevronDown className="w-4 h-4" />
                            </button>
                            {journeyOpen && (
                                <div className="absolute left-0 top-full pt-1.5 w-60 z-40 am-dropdown-in">
                                    <div className="brutal-card p-1.5 space-y-1">
                                        {journeyItems.map((item) => (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                onClick={() => setJourneyOpen(false)}
                                                className={`block px-3 py-2 text-xs font-bold border-2 cursor-pointer ${
                                                    isActive(item.href)
                                                        ? 'bg-brand-blue text-white border-border-hard'
                                                        : 'border-transparent hover:border-border-hard hover:bg-brand-tint text-ink'
                                                }`}
                                            >
                                                {item.label}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <Link
                            href="/blog"
                            className={`px-3 py-1.5 text-sm font-bold border-2 transition-colors cursor-pointer ${
                                isActive('/blog')
                                    ? 'bg-brand-blue text-white border-border-hard'
                                    : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                            }`}
                        >
                            Blog
                        </Link>
                        <Link
                            href="/faq"
                            className={`px-3 py-1.5 text-sm font-bold border-2 transition-colors cursor-pointer ${
                                isActive('/faq')
                                    ? 'bg-brand-blue text-white border-border-hard'
                                    : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                            }`}
                        >
                            FAQ
                        </Link>
                    </nav>

                    {/* Right Utility & CTA Controls — Mobile (<768px) shows ONLY Theme + Hamburger! */}
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setCmdOpen(true)}
                            className="hidden md:inline-flex items-center gap-2 px-2.5 py-1.5 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint text-ink cursor-pointer"
                            title="Quick Search (Ctrl+K)"
                        >
                            <Search className="w-3.5 h-3.5 text-brand-blue" />
                            <span>Ctrl+K</span>
                        </button>

                        <button
                            type="button"
                            onClick={toggleLocale}
                            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-bold border-2 border-border-hard bg-surface hover:bg-brand-tint text-ink cursor-pointer"
                            aria-label={`${locale.toUpperCase()} — ${locale === 'id' ? 'Ganti bahasa' : 'Toggle language'}`}
                        >
                            <Globe className="w-3.5 h-3.5 text-brand-blue" />
                            <span>{locale.toUpperCase()}</span>
                        </button>

                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="p-2 border-2 border-border-hard bg-surface hover:bg-brand-tint text-ink cursor-pointer"
                            aria-label="Toggle dark mode"
                            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        >
                            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-brand-blue" />}
                        </button>

                        <Link
                            href="/resume"
                            className="hidden md:inline-flex brutal-btn bg-surface text-ink px-3 py-1.5 text-xs"
                        >
                            <FileText className="w-3.5 h-3.5 text-brand-blue" />
                            <span>CV</span>
                        </Link>

                        <Link
                            href="/contact"
                            className="hidden md:inline-flex brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-3.5 py-1.5 text-xs"
                        >
                            <span>{locale === 'id' ? 'Kontak' : 'Contact'}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>

                        {auth.user && auth.adminPrefix && (
                            <Link
                                href={`/${auth.adminPrefix}/dashboard`}
                                className="hidden xl:inline-flex brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs"
                            >
                                Console
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={() => setMobileOpen((v) => !v)}
                            className="lg:hidden p-2 border-2 border-border-hard bg-surface hover:bg-brand-tint text-ink cursor-pointer"
                            aria-label="Toggle menu"
                            aria-expanded={mobileOpen}
                        >
                            {mobileOpen ? <X className="w-5 h-5 text-red-600" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div>

                {/* Mobile & Tablet Drawer (<1024px) */}
                {mobileOpen && (
                    <div className="lg:hidden border-t-2 border-border-hard bg-surface px-4 py-4 space-y-3 max-h-[calc(100dvh-4rem)] overflow-y-auto">
                        {/* Quick Utilities Row inside Mobile Drawer */}
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileOpen(false);
                                    setCmdOpen(true);
                                }}
                                className="brutal-btn bg-surface-alt text-ink py-2 px-3 text-xs justify-start"
                            >
                                <Search className="w-3.5 h-3.5 text-brand-blue" />
                                <span>{locale === 'id' ? 'Pencarian Cepat' : 'Quick Search'}</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setMobileOpen(false);
                                    toggleLocale();
                                }}
                                className="brutal-btn bg-surface-alt text-ink py-2 px-3 text-xs justify-start"
                            >
                                <Globe className="w-3.5 h-3.5 text-brand-blue" />
                                <span>{locale === 'id' ? 'Bahasa: ID → EN' : 'Language: EN → ID'}</span>
                            </button>
                        </div>

                        <div className="space-y-1.5">
                            {[
                                { label: locale === 'id' ? 'Beranda' : 'Home', href: '/' },
                                { label: locale === 'id' ? 'Proyek' : 'Projects', href: '/projects' },
                                ...journeyItems,
                                { label: 'Blog', href: '/blog' },
                                { label: 'FAQ', href: '/faq' },
                            ].map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileOpen(false)}
                                    className={`block px-3.5 py-2.5 text-sm font-bold border-2 border-border-hard cursor-pointer ${
                                        isActive(item.href) ? 'bg-brand-blue text-white' : 'bg-surface-alt text-ink'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            ))}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t-2 border-border-hard/30">
                            <Link
                                href="/resume"
                                onClick={() => setMobileOpen(false)}
                                className="brutal-btn bg-surface text-ink py-2.5 text-xs"
                            >
                                <FileText className="w-3.5 h-3.5 text-brand-blue" />
                                <span>{locale === 'id' ? 'Unduh CV' : 'Resume / CV'}</span>
                            </Link>
                            <Link
                                href="/contact"
                                onClick={() => setMobileOpen(false)}
                                className="brutal-btn bg-brand-blue text-white py-2.5 text-xs"
                            >
                                <span>{locale === 'id' ? 'Kontak' : 'Contact'}</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {auth.user && auth.adminPrefix && (
                            <Link
                                href={`/${auth.adminPrefix}/dashboard`}
                                onClick={() => setMobileOpen(false)}
                                className="brutal-btn w-full bg-emerald-700 text-white py-2.5 text-xs"
                            >
                                Open Admin Console
                            </Link>
                        )}
                    </div>
                )}
                <div ref={scrollBarRef} className="am-scroll-progress no-print" aria-hidden="true" />
            </header>

            <main id="main-content" ref={mainRef} key={pageUrl.split('?')[0]} className="flex-1 min-w-0 relative am-page-enter">
                {isRouteLoading && (
                    <div className="fixed top-16 left-0 right-0 z-40 h-1 bg-brand-tint overflow-hidden pointer-events-none">
                        <div className="h-full w-1/2 bg-brand-blue animate-pulse" />
                    </div>
                )}
                {children}
            </main>

            {/* Footer */}
            <footer className="mt-20 border-t-2 border-border-hard bg-surface no-print">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
                        <div className="md:col-span-5 space-y-3">
                            <div className="inline-flex items-center gap-2.5">
                                <div className="w-9 h-9 bg-brand-blue text-white border-2 border-border-hard flex items-center justify-center shrink-0">
                                    <Terminal className="w-5 h-5" />
                                </div>
                                <span className="font-display font-bold text-xl text-ink">
                                    {site.profile?.full_name || site.name}
                                </span>
                            </div>
                            <p className="text-sm text-ink-muted leading-relaxed max-w-md">
                                {locale === 'id' ? site.profile?.subheadline_id : site.profile?.subheadline_en}
                            </p>
                            <div className="flex flex-wrap gap-2 pt-2">
                                {footerSocials.map((soc) => (
                                    <a
                                        key={soc.id}
                                        href={`/social/${soc.platform}/go`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={soc.label}
                                        aria-label={soc.label}
                                        className="brutal-btn bg-surface-alt hover:bg-brand-blue hover:text-white text-ink p-2"
                                    >
                                        <BrandIcon slug={soc.icon_slug} className="w-4 h-4" />
                                    </a>
                                ))}
                            </div>
                        </div>

                        <div className="md:col-span-3 space-y-2">
                            <h2 className="font-mono text-xs font-bold uppercase text-brand-blue tracking-wider mb-3">
                                {locale === 'id' ? 'Eksplorasi' : 'Explore'}
                            </h2>
                            <div className="grid grid-cols-1 gap-1.5 text-sm font-semibold">
                                <Link href="/projects" className="hover:text-brand-blue">
                                    {locale === 'id' ? 'Proyek' : 'Projects'} ({site.navStats.projects})
                                </Link>
                                <Link href="/blog" className="hover:text-brand-blue">
                                    {locale === 'id' ? 'Blog Teknis' : 'Engineering Blog'} ({site.navStats.blogs})
                                </Link>
                                <Link href="/certifications" className="hover:text-brand-blue">
                                    {locale === 'id' ? 'Sertifikasi' : 'Certifications'} ({site.navStats.certifications})
                                </Link>
                                <Link href="/resume" className="hover:text-brand-blue">
                                    Curriculum Vitae / ATS
                                </Link>
                            </div>
                        </div>

                        <div className="md:col-span-4 space-y-2">
                            <h2 className="font-mono text-xs font-bold uppercase text-brand-blue tracking-wider mb-3">
                                {locale === 'id' ? 'Perjalanan & Kontak' : 'Journey & Direct'}
                            </h2>
                            <div className="grid grid-cols-2 gap-1.5 text-sm font-semibold">
                                <Link href="/experience" className="hover:text-brand-blue">{locale === 'id' ? 'Pengalaman' : 'Experience'}</Link>
                                <Link href="/education" className="hover:text-brand-blue">{locale === 'id' ? 'Pendidikan' : 'Education'}</Link>
                                <Link href="/skills" className="hover:text-brand-blue">{locale === 'id' ? 'Keahlian' : 'Skills Matrix'}</Link>
                                <Link href="/faq" className="hover:text-brand-blue">FAQ</Link>
                                <Link href="/contact" className="hover:text-brand-blue">{locale === 'id' ? 'Formulir Kontak' : 'Contact Form'}</Link>
                                <Link href="/resume" className="hover:text-brand-blue">{locale === 'id' ? 'Unduh CV' : 'Resume / CV'}</Link>
                            </div>
                        </div>
                    </div>

                    <div className="mt-10 pt-6 border-t-2 border-border-hard flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-ink-muted">
                        <p>© {new Date().getFullYear()} {site.profile?.full_name || 'Anggi Maulana'}. All rights reserved.</p>
                        <p>{footerNote}</p>
                    </div>
                </div>
            </footer>

            <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} locale={locale} />
            <ChatbotWidget />
            <FlashToast flash={flash} />
        </div>
    );
}
