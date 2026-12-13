import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    Activity,
    BookOpen,
    Bot,
    Briefcase,
    Database,
    ExternalLink,
    FileText,
    FolderKanban,
    Globe,
    Image,
    Inbox,
    KeyRound,
    LayoutDashboard,
    LogOut,
    Menu,
    Moon,
    Settings,
    Shield,
    Sliders,
    Sparkles,
    Sun,
    Terminal,
    X,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { BrutalConfirmModal, FlashToast } from '@/components/BrutalUi';
import { adminText } from '@/lib/adminI18n';
import { syncClientCacheEpoch, useGlobalRouteLoading } from '@/lib/realtimeCache';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';

const AdminShellContext = createContext<{ setDynamicTitle: (t: string) => void } | null>(null);

export function AdminLayout({
    title,
    children,
}: {
    title?: string;
    children: React.ReactNode;
}) {
    const parentShell = useContext(AdminShellContext);

    // If mounted inside the persistent AdminShell, simply sync header title & render children without remounting sidebar!
    useEffect(() => {
        if (parentShell && title) {
            parentShell.setDynamicTitle(title);
        }
    }, [parentShell, title]);

    if (parentShell) {
        return <>{children}</>;
    }

    return <AdminPersistentShell initialTitle={title}>{children}</AdminPersistentShell>;
}

function AdminPersistentShell({
    initialTitle,
    children,
}: {
    initialTitle?: string;
    children: React.ReactNode;
}) {
    const page = usePage<SharedPageProps & { seo?: { title?: string } }>();
    const { auth, flash, locale, cacheEpoch, seo, site } = page.props;
    const t = adminText(locale);
    const prefix = auth.adminPrefix || 'platform';
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [isDark, setIsDark] = useState(false);
    const [logoutModalOpen, setLogoutModalOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [dynamicTitle, setDynamicTitle] = useState(initialTitle || '');
    const isRouteLoading = useGlobalRouteLoading();

    useEffect(() => {
        syncClientCacheEpoch(cacheEpoch);
    }, [cacheEpoch]);

    useEffect(() => {
        const theme = site?.theme;
        if (!theme) return;
        const styleEl = document.getElementById('dynamic-theme-vars');
        if (styleEl) {
            styleEl.textContent = `:root:not(.dark) { --am-brand-blue: ${theme.primary_blue || '#1D4ED8'}; --am-brand-sky: ${theme.accent_sky || '#0284C7'}; --am-canvas: ${theme.canvas_light || '#F4F7FC'}; }`;
        }
    }, [site?.theme?.primary_blue, site?.theme?.accent_sky, site?.theme?.canvas_light]);

    useEffect(() => {
        setIsDark(document.documentElement.classList.contains('dark'));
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
        router.visit(url.pathname + url.search, { preserveScroll: true, preserveState: true });
    };

    const currentPath = page.url.split('?')[0];
    const resolvedTitle = dynamicTitle || initialTitle || seo?.title || t.consoleTitle;

    const navGroups = [
        {
            heading: t.groups.overview,
            items: [
                { label: t.nav.dashboard, href: `/${prefix}/dashboard`, icon: LayoutDashboard },
                { label: t.nav.inbox, href: `/${prefix}/inbox`, icon: Inbox },
                { label: t.nav.logs, href: `/${prefix}/logs`, icon: Activity },
            ],
        },
        {
            heading: t.groups.cms,
            items: [
                { label: t.nav.projects, href: `/${prefix}/projects`, icon: FolderKanban },
                { label: t.nav.blog, href: `/${prefix}/blog`, icon: BookOpen },
                { label: t.nav.journey, href: `/${prefix}/journey`, icon: Briefcase },
                { label: t.nav.resumes, href: `/${prefix}/resumes`, icon: FileText },
                { label: t.nav.content, href: `/${prefix}/content`, icon: Sparkles },
                { label: t.nav.media, href: `/${prefix}/media`, icon: Image },
            ],
        },
        {
            heading: t.groups.rag,
            items: [
                { label: t.nav.kb, href: `/${prefix}/knowledge-base`, icon: Database },
                { label: t.nav.keys, href: `/${prefix}/chatbot/keys`, icon: KeyRound },
                { label: t.nav.prompts, href: `/${prefix}/chatbot/prompts`, icon: Sliders },
                { label: t.nav.playground, href: `/${prefix}/chatbot/playground`, icon: Bot },
            ],
        },
        {
            heading: t.groups.system,
            items: [
                { label: t.nav.settings, href: `/${prefix}/settings`, icon: Settings },
                { label: t.nav.security, href: `/${prefix}/security`, icon: Shield },
            ],
        },
    ];

    const confirmLogout = () => {
        setLoggingOut(true);
        router.post(`/${prefix}/logout`, {}, { onFinish: () => setLoggingOut(false) });
    };

    return (
        <AdminShellContext.Provider value={{ setDynamicTitle }}>
        <div className="min-h-screen flex bg-canvas text-ink overflow-x-clip">
            {/* Mobile Backdrop */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden cursor-pointer"
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Persistent Stationary Sidebar (diem saat navigasi & refresh konten) */}
            <aside
                className={`fixed inset-y-0 left-0 z-40 w-68 shrink-0 bg-surface border-r-2 border-border-hard flex flex-col transform transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
                    sidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="h-16 px-4 border-b-2 border-border-hard flex items-center justify-between bg-brand-blue text-white shrink-0">
                    <Link href={`/${prefix}/dashboard`} className="flex items-center gap-2.5 min-w-0">
                        <div className="p-1.5 bg-white text-brand-blue border-2 border-slate-950 shrink-0">
                            <Terminal className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <span className="font-display font-bold text-sm block leading-none truncate">
                                {t.consoleTitle}
                            </span>
                            <span className="font-mono text-[10px] text-blue-100 uppercase block truncate mt-0.5">
                                {site?.name || 'Anggi Maulana'}
                            </span>
                        </div>
                    </Link>
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(false)}
                        aria-label="Close sidebar"
                        className="lg:hidden p-1 bg-red-700 text-white border-2 border-slate-950 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <nav className="flex-1 overflow-y-auto p-3 space-y-5">
                    {navGroups.map((group) => (
                        <div key={group.heading}>
                            <p className="px-2.5 mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                                {group.heading}
                            </p>
                            <div className="space-y-1">
                                {group.items.map((item) => {
                                    const Icon = item.icon;
                                    const active =
                                        currentPath === item.href || currentPath.startsWith(item.href + '/');
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            preserveScroll={false}
                                            onClick={() => setSidebarOpen(false)}
                                            className={`flex items-center gap-2.5 px-3 py-2 text-xs font-bold border-2 transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-brand-blue text-white border-border-hard shadow-[2px_2px_0px_var(--am-shadow-color)]'
                                                    : 'border-transparent text-ink hover:border-border-hard hover:bg-brand-tint'
                                            }`}
                                        >
                                            <Icon className="w-4 h-4 shrink-0" />
                                            <span className="truncate">{item.label}</span>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                <div className="p-3 border-t-2 border-border-hard bg-surface-alt space-y-2 shrink-0">
                    <div className="text-xs min-w-0">
                        <p className="font-bold text-ink truncate">{auth.user?.name}</p>
                        <p className="font-mono text-[11px] text-ink-muted truncate">{auth.user?.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <a
                            href="/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="brutal-btn flex-1 bg-surface text-ink py-1.5 text-xs"
                        >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{t.publicSite}</span>
                        </a>
                        <button
                            type="button"
                            onClick={() => setLogoutModalOpen(true)}
                            className="brutal-btn bg-red-700 hover:bg-red-800 text-white px-3 py-1.5 text-xs"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>{t.logoutBtn}</span>
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="sticky top-0 z-30 h-16 px-3 sm:px-6 bg-surface border-b-2 border-border-hard flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen(true)}
                            aria-label="Open menu"
                            className="lg:hidden p-1.5 border-2 border-border-hard bg-surface-alt hover:bg-brand-tint cursor-pointer shrink-0"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        <h1 className="font-display font-bold text-base sm:text-xl truncate text-ink">
                            {resolvedTitle}
                        </h1>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={toggleLocale}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint text-ink cursor-pointer"
                            title={locale === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia'}
                        >
                            <Globe className="w-3.5 h-3.5 text-brand-blue" />
                            <span>{locale.toUpperCase()}</span>
                        </button>
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="p-2 border-2 border-border-hard bg-surface-alt hover:bg-brand-tint cursor-pointer"
                            aria-label="Toggle theme"
                        >
                            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-brand-blue" />}
                        </button>
                    </div>
                </header>

                <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto min-w-0 relative">
                    {isRouteLoading && (
                        <div className="mb-4">
                            <DataTableSkeleton rows={4} cols={4} />
                        </div>
                    )}
                    <div className={isRouteLoading ? 'opacity-50 pointer-events-none transition-opacity' : ''}>
                        {children}
                    </div>
                </main>
            </div>

            <BrutalConfirmModal
                open={logoutModalOpen}
                variant="danger"
                title={t.logoutTitle}
                message={t.logoutDesc}
                confirmLabel={t.logoutConfirm}
                cancelLabel={t.cancel}
                loading={loggingOut}
                onCancel={() => setLogoutModalOpen(false)}
                onConfirm={confirmLogout}
            />

            <FlashToast flash={flash} />
        </div>
        </AdminShellContext.Provider>
    );
}

/**
 * Helper to attach Inertia Persistent Layout on Admin pages so the Sidebar
 * stays 100% stationary across navigation & content refresh without remounting!
 */
export function persistentAdminLayout(page: React.ReactElement) {
    return <AdminLayout>{page}</AdminLayout>;
}
