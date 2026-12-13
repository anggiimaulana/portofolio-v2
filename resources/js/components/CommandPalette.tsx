import React, { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    ArrowRight,
    BookOpen,
    Briefcase,
    Code2,
    FileText,
    FolderKanban,
    GraduationCap,
    HelpCircle,
    Mail,
    Search,
    ShieldCheck,
    X,
} from 'lucide-react';

interface SearchResult {
    type: 'project' | 'blog' | 'skill';
    title: string;
    subtitle: string;
    href: string;
}

export function CommandPalette({
    open,
    onClose,
    locale,
}: {
    open: boolean;
    onClose: () => void;
    locale: 'en' | 'id';
}) {
    const [q, setQ] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [loading, setLoading] = useState(false);

    const quickNav = [
        { label: locale === 'id' ? 'Beranda' : 'Home', href: '/', icon: Code2 },
        { label: locale === 'id' ? 'Proyek & Studi Kasus' : 'Projects & Case Studies', href: '/projects', icon: FolderKanban },
        { label: locale === 'id' ? 'Blog Teknis' : 'Engineering Blog', href: '/blog', icon: BookOpen },
        { label: locale === 'id' ? 'Pengalaman' : 'Experience', href: '/experience', icon: Briefcase },
        { label: locale === 'id' ? 'Pendidikan' : 'Education', href: '/education', icon: GraduationCap },
        { label: locale === 'id' ? 'Sertifikasi' : 'Certifications', href: '/certifications', icon: ShieldCheck },
        { label: locale === 'id' ? 'Keahlian' : 'Skills Matrix', href: '/skills', icon: Code2 },
        { label: 'Curriculum Vitae / Resume', href: '/resume', icon: FileText },
        { label: 'FAQ', href: '/faq', icon: HelpCircle },
        { label: locale === 'id' ? 'Kontak' : 'Contact', href: '/contact', icon: Mail },
    ];

    useEffect(() => {
        if (!open) return;
        const timer = window.setTimeout(() => {
            setLoading(true);
            fetch(`/api/search?q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } })
                .then((r) => r.json())
                .then((d) => setResults(d.results || []))
                .catch(() => setResults([]))
                .finally(() => setLoading(false));
        }, 180);
        return () => window.clearTimeout(timer);
    }, [q, open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const navigate = (href: string) => {
        onClose();
        router.visit(href);
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-950/70 flex items-start justify-center pt-16 px-4"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
        >
            <div
                className="brutal-card w-full max-w-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-center gap-3 px-4 py-3 border-b-2 border-border-hard bg-surface-alt">
                    <Search className="w-5 h-5 text-brand-blue shrink-0" />
                    <input
                        autoFocus
                        type="text"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={
                            locale === 'id'
                                ? 'Cari proyek, artikel blog, keahlian, atau lompat ke halaman...'
                                : 'Search projects, blog articles, skills, or jump to a page...'
                        }
                        className="w-full bg-transparent text-ink font-medium outline-none text-sm"
                    />
                    <button
                        type="button"
                        onClick={onClose}
                        className="brutal-btn bg-red-600 text-white p-1"
                        aria-label="Close search"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="max-h-[65vh] overflow-y-auto p-4 space-y-5">
                    <div>
                        <p className="font-mono text-xs font-bold uppercase text-ink-muted mb-2">
                            {locale === 'id' ? 'Navigasi Cepat' : 'Quick Navigation'}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {quickNav
                                .filter((item) => !q || item.label.toLowerCase().includes(q.toLowerCase()))
                                .map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <button
                                            key={item.href}
                                            type="button"
                                            onClick={() => navigate(item.href)}
                                            className="flex items-center gap-2 px-3 py-2 text-left text-xs font-bold border-2 border-border-hard bg-surface hover:bg-brand-tint transition-colors cursor-pointer"
                                        >
                                            <Icon className="w-4 h-4 text-brand-blue shrink-0" />
                                            <span className="truncate">{item.label}</span>
                                        </button>
                                    );
                                })}
                        </div>
                    </div>

                    <div>
                        <p className="font-mono text-xs font-bold uppercase text-ink-muted mb-2">
                            {loading
                                ? locale === 'id'
                                    ? 'Mencari...'
                                    : 'Searching...'
                                : locale === 'id'
                                  ? 'Proyek, Blog & Keahlian'
                                  : 'Projects, Blog & Skills'}
                        </p>
                        {results.length === 0 ? (
                            <p className="text-xs text-ink-muted py-3">
                                {locale === 'id' ? 'Tidak ada hasil ditemukan.' : 'No matching items found.'}
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {results.map((r, idx) => (
                                    <button
                                        key={`${r.type}-${idx}`}
                                        type="button"
                                        onClick={() => navigate(r.href)}
                                        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 border-2 border-border-hard bg-surface hover:bg-brand-tint text-left cursor-pointer"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase bg-brand-blue text-white">
                                                    {r.type}
                                                </span>
                                                <span className="font-bold text-sm text-ink truncate">{r.title}</span>
                                            </div>
                                            <p className="text-xs font-mono text-ink-muted mt-0.5">{r.subtitle}</p>
                                        </div>
                                        <ArrowRight className="w-4 h-4 text-brand-blue shrink-0" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
