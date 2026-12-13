import React, { useEffect, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertOctagon,
    ArrowLeft,
    Ban,
    Check,
    Clock,
    Compass,
    Copy,
    FileX2,
    Home,
    KeyRound,
    Mail,
    RefreshCw,
    Search,
    ServerCrash,
    ShieldAlert,
    ShieldBan,
    TimerOff,
    Unplug,
    Wrench,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';

interface ErrorPageProps {
    status: number;
    title: string;
    message: string;
    referenceId?: string | null;
    retryAfter?: number | null;
    eta?: string | null;
    requestPath?: string | null;
    popularLinks?: { label: string; href: string }[];
}

interface StatusTheme {
    codeLabel: string;
    badgeEn: string;
    badgeId: string;
    panelBg: string;
    panelText: string;
    accentPill: string;
    tipsEn: string[];
    tipsId: string[];
    icon: React.ComponentType<{ className?: string }>;
    art: 'blueprint' | 'vault' | 'barrier' | 'compass' | 'oneway' | 'hourglass' | 'archive' | 'token' | 'checklist' | 'gauge' | 'server' | 'bridge' | 'maintenance';
}

function getStatusTheme(status: number): StatusTheme {
    switch (status) {
        case 400:
            return {
                codeLabel: 'BAD REQUEST',
                badgeEn: 'MALFORMED PAYLOAD',
                badgeId: 'PERMINTAAN TIDAK VALID',
                panelBg: 'bg-indigo-700',
                panelText: 'text-white',
                accentPill: 'bg-indigo-200 text-slate-950',
                tipsEn: [
                    'Verify the URL query parameters or form inputs before trying again.',
                    'Return to the homepage or previous page to start a clean request.',
                ],
                tipsId: [
                    'Periksa kembali alamat URL atau parameter permintaan yang dikirim.',
                    'Kembali ke beranda atau halaman sebelumnya untuk memulai ulang dengan bersih.',
                ],
                icon: AlertOctagon,
                art: 'blueprint',
            };
        case 401:
            return {
                codeLabel: 'UNAUTHORIZED',
                badgeEn: 'AUTH REQUIRED',
                badgeId: 'AUTENTIKASI DIPERLUKAN',
                panelBg: 'bg-amber-400',
                panelText: 'text-slate-950',
                accentPill: 'bg-slate-950 text-amber-300',
                tipsEn: [
                    'This endpoint requires valid credentials or an active verified session.',
                    'Public portfolio sections remain freely accessible without signing in.',
                ],
                tipsId: [
                    'Halaman ini memerlukan kredensial sah atau sesi terverifikasi yang aktif.',
                    'Seluruh halaman portofolio publik tetap dapat diakses bebas tanpa login.',
                ],
                icon: KeyRound,
                art: 'vault',
            };
        case 403:
            return {
                codeLabel: 'FORBIDDEN',
                badgeEn: 'ACCESS RESTRICTED',
                badgeId: 'AKSES DIBATASI',
                panelBg: 'bg-rose-700',
                panelText: 'text-white',
                accentPill: 'bg-rose-200 text-slate-950',
                tipsEn: [
                    'Your current role or IP policy does not have permission to view this resource.',
                    'If you believe this is a mistake, reach out via the official Contact page.',
                ],
                tipsId: [
                    'Izin akses atau kebijakan keamanan saat ini tidak mengizinkan membuka halaman ini.',
                    'Jika merasa ini kekeliruan, silakan hubungi saya lewat halaman Kontak resmi.',
                ],
                icon: ShieldBan,
                art: 'barrier',
            };
        case 404:
            return {
                codeLabel: 'NOT FOUND',
                badgeEn: 'ROUTE MISSING',
                badgeId: 'HALAMAN TIDAK DITEMUKAN',
                panelBg: 'bg-brand-blue',
                panelText: 'text-white',
                accentPill: 'bg-sky-200 text-slate-950',
                tipsEn: [
                    'The URL may have been mistyped, moved, or archived during a recent update.',
                    'Use the search box below or jump directly to any featured section.',
                ],
                tipsId: [
                    'Alamat URL mungkin salah ketik, dipindahkan, atau sudah diarsipkan.',
                    'Gunakan pencarian cepat di bawah atau pilih salah satu halaman populer.',
                ],
                icon: Compass,
                art: 'compass',
            };
        case 405:
            return {
                codeLabel: 'METHOD NOT ALLOWED',
                badgeEn: 'HTTP VERB BLOCKED',
                badgeId: 'METODE TIDAK DIIZINKAN',
                panelBg: 'bg-purple-700',
                panelText: 'text-white',
                accentPill: 'bg-purple-200 text-slate-950',
                tipsEn: [
                    'This route does not accept the HTTP method used by your browser or client.',
                    'Navigate using the standard site buttons or return to the homepage.',
                ],
                tipsId: [
                    'Rute ini tidak menerima metode HTTP yang dikirim oleh browser atau klien.',
                    'Silakan navigasi melalui tombol resmi situs atau kembali ke beranda.',
                ],
                icon: Ban,
                art: 'oneway',
            };
        case 408:
            return {
                codeLabel: 'REQUEST TIMEOUT',
                badgeEn: 'CONNECTION TIMED OUT',
                badgeId: 'WAKTU KONEKSI HABIS',
                panelBg: 'bg-cyan-700',
                panelText: 'text-white',
                accentPill: 'bg-cyan-200 text-slate-950',
                tipsEn: [
                    'Your connection took too long to complete the request to the server.',
                    'Check your internet stability and retry refreshing the page.',
                ],
                tipsId: [
                    'Koneksi membutuhkan waktu terlalu lama untuk menyelesaikan permintaan ke server.',
                    'Pastikan koneksi internet stabil lalu klik tombol Muat Ulang.',
                ],
                icon: TimerOff,
                art: 'hourglass',
            };
        case 410:
            return {
                codeLabel: 'GONE',
                badgeEn: 'PERMANENTLY REMOVED',
                badgeId: 'KONTEN DIHAPUS PERMANEN',
                panelBg: 'bg-slate-800',
                panelText: 'text-white',
                accentPill: 'bg-slate-200 text-slate-950',
                tipsEn: [
                    'This content has been permanently retired and is no longer available.',
                    'Search below to discover newer projects, articles, or updated resources.',
                ],
                tipsId: [
                    'Konten ini telah dinonaktifkan secara permanen dan tidak lagi tersedia.',
                    'Gunakan pencarian di bawah untuk melihat proyek atau artikel terbaru.',
                ],
                icon: FileX2,
                art: 'archive',
            };
        case 419:
            return {
                codeLabel: 'SESSION EXPIRED',
                badgeEn: 'CSRF TOKEN EXPIRED',
                badgeId: 'SESI KEAMANAN KEDALUWARSA',
                panelBg: 'bg-orange-500',
                panelText: 'text-slate-950',
                accentPill: 'bg-slate-950 text-orange-300',
                tipsEn: [
                    'The page stayed open too long so its security token automatically expired.',
                    'Click Refresh Page below to obtain a fresh security token immediately.',
                ],
                tipsId: [
                    'Halaman terbuka terlalu lama sehingga token keamanan otomatis berakhir.',
                    'Klik Muat Ulang Halaman di bawah untuk mendapatkan token baru yang aman.',
                ],
                icon: ShieldAlert,
                art: 'token',
            };
        case 422:
            return {
                codeLabel: 'UNPROCESSABLE',
                badgeEn: 'VALIDATION FAILED',
                badgeId: 'VALIDASI DATA DITOLAK',
                panelBg: 'bg-fuchsia-700',
                panelText: 'text-white',
                accentPill: 'bg-fuchsia-200 text-slate-950',
                tipsEn: [
                    'One or more submitted fields did not meet the required format or rules.',
                    'Return to the previous form, review highlighted inputs, and resubmit.',
                ],
                tipsId: [
                    'Sebagian data yang dikirim belum memenuhi format atau aturan validasi.',
                    'Kembali ke formulir sebelumnya, periksa kolom yang diminta, lalu kirim ulang.',
                ],
                icon: AlertOctagon,
                art: 'checklist',
            };
        case 429:
            return {
                codeLabel: 'TOO MANY REQUESTS',
                badgeEn: 'RATE LIMIT ACTIVE',
                badgeId: 'BATAS PERMINTAAN AKTIF',
                panelBg: 'bg-yellow-400',
                panelText: 'text-slate-950',
                accentPill: 'bg-slate-950 text-yellow-300',
                tipsEn: [
                    'Automated rate protection paused rapid requests from your network.',
                    'Wait for the cooldown timer below to finish before retrying.',
                ],
                tipsId: [
                    'Proteksi batas kecepatan otomatis menahan permintaan berulang terlalu cepat.',
                    'Tunggu hingga hitungan mundur di bawah selesai sebelum mencoba lagi.',
                ],
                icon: Clock,
                art: 'gauge',
            };
        case 502:
        case 504:
            return {
                codeLabel: status === 502 ? 'BAD GATEWAY' : 'GATEWAY TIMEOUT',
                badgeEn: 'UPSTREAM RELAY ISSUE',
                badgeId: 'GANGGUAN JALUR GATEWAY',
                panelBg: 'bg-red-800',
                panelText: 'text-white',
                accentPill: 'bg-red-200 text-slate-950',
                tipsEn: [
                    'An upstream service or network relay did not respond in time.',
                    'This is usually transient — wait a few seconds and click Try Again.',
                ],
                tipsId: [
                    'Layanan upstream atau jalur gateway sementara belum merespons tepat waktu.',
                    'Gangguan ini biasanya singkat — tunggu beberapa detik lalu klik Coba Lagi.',
                ],
                icon: Unplug,
                art: 'bridge',
            };
        case 503:
            return {
                codeLabel: 'MAINTENANCE',
                badgeEn: 'SYSTEM TUNING',
                badgeId: 'MODE PEMELIHARAAN',
                panelBg: 'bg-sky-600',
                panelText: 'text-white',
                accentPill: 'bg-sky-100 text-slate-950',
                tipsEn: [
                    'Scheduled upgrades or performance tuning are currently underway.',
                    'Your data is safe — check back shortly or refresh to see if we are back live.',
                ],
                tipsId: [
                    'Pembaruan sistem atau optimasi performa sedang berlangsung sementara.',
                    'Semua data tetap aman — coba muat ulang beberapa saat lagi.',
                ],
                icon: Wrench,
                art: 'maintenance',
            };
        default:
            if (status >= 500) {
                return {
                    codeLabel: 'SERVER ERROR',
                    badgeEn: 'INTERNAL FAULT',
                    badgeId: 'GANGGUAN SERVER INTERNAL',
                    panelBg: 'bg-red-700',
                    panelText: 'text-white',
                    accentPill: 'bg-red-200 text-slate-950',
                    tipsEn: [
                        'An unexpected exception occurred and was safely logged with zero data leak.',
                        'Retry in a moment or share the Incident Reference ID via the Contact page.',
                    ],
                    tipsId: [
                        'Terjadi kendala tak terduga dan sudah tercatat otomatis di log insiden aman.',
                        'Coba muat ulang sebentar lagi atau kirim ID Referensi Insiden via Kontak.',
                    ],
                    icon: ServerCrash,
                    art: 'server',
                };
            }
            return {
                codeLabel: 'CLIENT ERROR',
                badgeEn: 'REQUEST NOTICE',
                badgeId: 'PEMBERITAHUAN PERMINTAAN',
                panelBg: 'bg-slate-800',
                panelText: 'text-white',
                accentPill: 'bg-sky-200 text-slate-950',
                tipsEn: [
                    'The request could not be completed in its current state.',
                    'Return to the homepage or try navigating from the main menu.',
                ],
                tipsId: [
                    'Permintaan tidak dapat diselesaikan dalam kondisi saat ini.',
                    'Kembali ke beranda atau navigasi melalui menu utama.',
                ],
                icon: AlertOctagon,
                art: 'blueprint',
            };
    }
}

function StatusArtwork({ art }: { art: StatusTheme['art'] }) {
    switch (art) {
        case 'compass':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="10" y="10" width="160" height="100" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <path d="M10 34H170" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="22" y="19" width="14" height="6" fill="#1D4ED8" stroke="#0F172A" strokeWidth="1.5" />
                    <rect x="42" y="19" width="46" height="6" fill="#DBEAFE" stroke="#0F172A" strokeWidth="1.5" />
                    <path d="M36 92L68 54L96 76L124 48L146 66" stroke="#1D4ED8" strokeWidth="3" strokeDasharray="6 4" />
                    <rect x="116" y="40" width="16" height="16" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
                    <path d="M121 45L127 51M127 45L121 51" stroke="#0F172A" strokeWidth="2.5" />
                </svg>
            );
        case 'barrier':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="14" y="16" width="152" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <path d="M90 28L128 42V66C128 84 111 94 90 100C69 94 52 84 52 66V42L90 28Z" fill="#FFE4E6" stroke="#0F172A" strokeWidth="3" />
                    <path d="M74 52L106 80M106 52L74 80" stroke="#BE123C" strokeWidth="4" strokeLinecap="square" />
                    <rect x="22" y="84" width="24" height="10" fill="#BE123C" stroke="#0F172A" strokeWidth="2" />
                    <rect x="134" y="84" width="24" height="10" fill="#BE123C" stroke="#0F172A" strokeWidth="2" />
                </svg>
            );
        case 'vault':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="18" y="16" width="144" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="64" y="52" width="52" height="38" rx="4" fill="#FDE68A" stroke="#0F172A" strokeWidth="3" />
                    <path d="M76 52V40C76 32.3 82.3 26 90 26C97.7 26 104 32.3 104 40V52" stroke="#0F172A" strokeWidth="3.5" />
                    <rect x="85" y="65" width="10" height="14" fill="#0F172A" />
                    <rect x="28" y="34" width="22" height="8" fill="#0F172A" />
                    <rect x="130" y="34" width="22" height="8" fill="#0F172A" />
                </svg>
            );
        case 'server':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="22" y="14" width="136" height="28" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="22" y="48" width="136" height="28" rx="4" fill="#FEE2E2" stroke="#0F172A" strokeWidth="3" />
                    <rect x="22" y="82" width="136" height="24" rx="4" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="34" y="23" width="16" height="10" fill="#10B981" stroke="#0F172A" strokeWidth="2" />
                    <rect x="34" y="57" width="16" height="10" fill="#DC2626" stroke="#0F172A" strokeWidth="2" />
                    <path d="M84 44L96 60H86L96 76" stroke="#B91C1C" strokeWidth="3.5" strokeLinejoin="miter" />
                    <path d="M118 28H144M118 62H144M118 94H144" stroke="#0F172A" strokeWidth="3" />
                </svg>
            );
        case 'gauge':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="14" y="16" width="152" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <path d="M40 84C40 56 62 34 90 34C118 34 140 56 140 84" stroke="#0F172A" strokeWidth="6" />
                    <path d="M116 42C131 51 140 66 140 84" stroke="#DC2626" strokeWidth="6" />
                    <path d="M90 84L126 52" stroke="#0F172A" strokeWidth="4" />
                    <rect x="82" y="76" width="16" height="16" fill="#FACC15" stroke="#0F172A" strokeWidth="3" />
                </svg>
            );
        case 'token':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="18" y="22" width="144" height="76" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="32" y="38" width="64" height="12" fill="#FFEDD5" stroke="#0F172A" strokeWidth="2" />
                    <rect x="32" y="58" width="94" height="12" fill="#FED7AA" stroke="#0F172A" strokeWidth="2" />
                    <path d="M132 42V76M118 64L132 78L146 64" stroke="#EA580C" strokeWidth="3.5" />
                </svg>
            );
        case 'maintenance':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="14" y="16" width="152" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="26" y="30" width="128" height="16" fill="#E0F2FE" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="26" y="56" width="84" height="14" fill="#0284C7" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="118" y="56" width="36" height="14" fill="#FACC15" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="26" y="78" width="128" height="12" fill="#F1F5F9" stroke="#0F172A" strokeWidth="2" />
                </svg>
            );
        case 'bridge':
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="14" y="18" width="152" height="84" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <rect x="26" y="42" width="38" height="36" fill="#FEE2E2" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="116" y="42" width="38" height="36" fill="#DBEAFE" stroke="#0F172A" strokeWidth="2.5" />
                    <path d="M64 60H82M98 60H116" stroke="#0F172A" strokeWidth="3.5" />
                    <path d="M84 48L96 72M96 48L84 72" stroke="#DC2626" strokeWidth="3.5" />
                </svg>
            );
        default:
            return (
                <svg viewBox="0 0 180 120" className="w-full max-w-[190px] h-auto" fill="none" aria-hidden="true">
                    <rect x="14" y="16" width="152" height="88" rx="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                    <path d="M14 40H166" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="26" y="25" width="32" height="7" fill="#0F172A" />
                    <rect x="28" y="54" width="54" height="34" fill="#E0E7FF" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="94" y="54" width="58" height="14" fill="#FDE68A" stroke="#0F172A" strokeWidth="2.5" />
                    <rect x="94" y="74" width="42" height="14" fill="#F1F5F9" stroke="#0F172A" strokeWidth="2.5" />
                </svg>
            );
    }
}

export default function ErrorPage({
    status,
    title,
    message,
    referenceId,
    retryAfter,
    eta,
    requestPath,
    popularLinks = [],
}: ErrorPageProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [searchQ, setSearchQ] = useState('');
    const [countdown, setCountdown] = useState<number>(retryAfter || 0);
    const [copiedRef, setCopiedRef] = useState(false);

    useEffect(() => {
        if (countdown <= 0) return;
        const t = window.setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
        return () => window.clearInterval(t);
    }, [countdown]);

    const goBack = () => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
            window.history.back();
        } else {
            router.visit('/');
        }
    };

    const copyReference = async () => {
        if (!referenceId) return;
        try {
            await navigator.clipboard.writeText(referenceId);
            setCopiedRef(true);
            window.setTimeout(() => setCopiedRef(false), 2000);
        } catch {
            setCopiedRef(false);
        }
    };

    const theme = getStatusTheme(status);
    const IconComponent = theme.icon;
    const tips = isId ? theme.tipsId : theme.tipsEn;
    const brandMark = site?.profile?.brand_mark || 'ANGGI.DEV';
    const showRefreshButton = [408, 419, 429, 500, 502, 503, 504].includes(status) || status >= 500;
    const showSearchBox = status === 404 || status === 410;
    const initialRetry = Math.max(1, retryAfter || 60);
    const cooldownPct = retryAfter && retryAfter > 0 ? Math.round(((initialRetry - countdown) / initialRetry) * 100) : 100;

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 lg:p-8 bg-canvas text-ink">
            <Head title={`${status} — ${title}`} />

            <div className="brutal-card max-w-4xl w-full overflow-hidden am-page-enter">
                {/* Top Minimal Telemetry Strip */}
                <div className="px-4 sm:px-6 py-3 bg-surface-alt border-b-2 border-border-hard flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <Link href="/" className="font-bold text-brand-blue tracking-wider uppercase hover:underline">
                        {brandMark}
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-ink-muted">
                        {requestPath && (
                            <span className="px-2 py-0.5 bg-surface border border-border-hard truncate max-w-[200px] sm:max-w-[280px]">
                                {requestPath}
                            </span>
                        )}
                        <span className="px-2 py-0.5 bg-slate-950 text-white font-bold uppercase">
                            HTTP {status}
                        </span>
                    </div>
                </div>

                {/* Responsive Split Hero Layout */}
                <div className="grid grid-cols-1 md:grid-cols-12">
                    {/* Left Visual Identity Panel (Unique Color + Bespoke SVG per Status Code) */}
                    <div
                        className={`md:col-span-5 p-6 sm:p-8 flex flex-col items-center justify-between gap-6 border-b-2 md:border-b-0 md:border-r-2 border-border-hard text-center ${theme.panelBg} ${theme.panelText}`}
                    >
                        <div className="w-full flex items-center justify-between gap-2">
                            <span className={`px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider border-2 border-slate-950 ${theme.accentPill}`}>
                                {isId ? theme.badgeId : theme.badgeEn}
                            </span>
                            <div className="p-2 bg-white text-slate-950 border-2 border-slate-950 shrink-0">
                                <IconComponent className="w-5 h-5" />
                            </div>
                        </div>

                        <div className="space-y-4 w-full flex flex-col items-center">
                            <div className="font-display font-extrabold text-6xl sm:text-7xl tracking-tighter leading-none select-none">
                                {status}
                            </div>
                            <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] opacity-90">
                                {theme.codeLabel}
                            </p>
                            <div className="pt-1 w-full flex justify-center">
                                <StatusArtwork art={theme.art} />
                            </div>
                        </div>

                        <div className="w-full pt-3 border-t-2 border-current/25 flex items-center justify-between text-[11px] font-mono font-bold opacity-90">
                            <span>{status >= 500 ? 'SERVER GUARD' : 'ACCESS GUARD'}</span>
                            <span>SAFE RESPONSE</span>
                        </div>
                    </div>

                    {/* Right Content & Recovery Panel */}
                    <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 bg-surface">
                        <div className="space-y-5">
                            <div>
                                <h1 className="font-display font-bold text-2xl sm:text-3xl text-ink leading-tight">
                                    {title}
                                </h1>
                                <p className="mt-2.5 text-sm sm:text-base text-ink-muted leading-relaxed">
                                    {message}
                                </p>
                            </div>

                            {/* Actionable Guidance Checklist */}
                            <div className="p-4 bg-surface-alt border-2 border-border-hard space-y-2">
                                <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-blue">
                                    {isId ? 'Langkah yang Bisa Dilakukan' : 'Recommended Next Steps'}
                                </p>
                                <div className="space-y-1.5">
                                    {tips.map((tip, idx) => (
                                        <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-ink leading-snug">
                                            <span className="mt-1.5 w-2 h-2 bg-brand-blue border border-border-hard shrink-0" />
                                            <span>{tip}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Copyable Incident Reference ID for 5xx */}
                            {referenceId && (
                                <div className="p-3.5 bg-surface-alt border-2 border-border-hard flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span className="text-[10px] font-mono font-bold uppercase text-ink-muted block">
                                            {isId ? 'ID Referensi Insiden' : 'Incident Reference ID'}
                                        </span>
                                        <code className="font-mono font-bold text-sm text-brand-blue">{referenceId}</code>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={copyReference}
                                        className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs"
                                    >
                                        {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-brand-blue" />}
                                        <span>{copiedRef ? (isId ? 'Tersalin' : 'Copied') : isId ? 'Salin ID' : 'Copy ID'}</span>
                                    </button>
                                </div>
                            )}

                            {/* Live Cooldown Bar for 429 */}
                            {status === 429 && (
                                <div className="p-4 bg-amber-100 dark:bg-amber-950/60 border-2 border-border-hard space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs sm:text-sm font-bold text-ink">
                                            {countdown > 0
                                                ? isId
                                                    ? 'Dapat mencoba kembali dalam:'
                                                    : 'Retry available in:'
                                                : isId
                                                  ? 'Cooldown selesai! Kamu bisa memuat ulang sekarang.'
                                                  : 'Cooldown finished! You can retry now.'}
                                        </span>
                                        <span className="font-mono font-bold text-sm sm:text-base px-2.5 py-0.5 bg-slate-950 text-amber-300">
                                            {countdown}s
                                        </span>
                                    </div>
                                    <div className="h-2.5 w-full bg-surface border-2 border-border-hard overflow-hidden">
                                        <div
                                            className="h-full bg-brand-blue transition-all duration-500"
                                            style={{ width: `${Math.min(100, Math.max(4, cooldownPct))}%` }}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Maintenance ETA Banner for 503 */}
                            {status === 503 && eta && (
                                <div className="p-3.5 bg-brand-tint border-2 border-border-hard text-xs sm:text-sm font-mono font-bold text-brand-blue dark:text-sky-200">
                                    {isId ? `Estimasi selesai: ${eta}` : `Estimated completion: ${eta}`}
                                </div>
                            )}

                            {/* Quick Search Box for 404 & 410 */}
                            {showSearchBox && (
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        if (searchQ.trim()) {
                                            router.visit(`/projects?q=${encodeURIComponent(searchQ.trim())}`);
                                        }
                                    }}
                                    className="flex flex-col sm:flex-row gap-2"
                                >
                                    <div className="relative flex-1">
                                        <Search className="w-4 h-4 text-brand-blue absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            value={searchQ}
                                            onChange={(e) => setSearchQ(e.target.value)}
                                            placeholder={
                                                isId
                                                    ? 'Cari proyek, studi kasus, atau teknologi...'
                                                    : 'Search projects, case studies, or technologies...'
                                            }
                                            className="brutal-input pl-9 text-sm"
                                        />
                                    </div>
                                    <button type="submit" className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs shrink-0">
                                        {isId ? 'Cari' : 'Search'}
                                    </button>
                                </form>
                            )}

                            {/* Recovery Action Buttons */}
                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                <Link
                                    href="/"
                                    className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-4 py-2.5 text-xs sm:text-sm"
                                >
                                    <Home className="w-4 h-4" />
                                    <span>{isId ? 'Ke Beranda' : 'Go to Homepage'}</span>
                                </Link>

                                <button
                                    type="button"
                                    onClick={goBack}
                                    className="brutal-btn bg-surface-alt hover:bg-brand-tint text-ink px-4 py-2.5 text-xs sm:text-sm"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    <span>{isId ? 'Kembali' : 'Go Back'}</span>
                                </button>

                                {showRefreshButton && (
                                    <button
                                        type="button"
                                        disabled={status === 429 && countdown > 0}
                                        onClick={() => window.location.reload()}
                                        className="brutal-btn bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs sm:text-sm disabled:opacity-50"
                                    >
                                        <RefreshCw className="w-4 h-4" />
                                        <span>{isId ? 'Muat Ulang' : 'Try Again'}</span>
                                    </button>
                                )}

                                {(status === 403 || status >= 500) && (
                                    <Link
                                        href="/contact"
                                        className="brutal-btn bg-surface text-ink px-4 py-2.5 text-xs sm:text-sm"
                                    >
                                        <Mail className="w-4 h-4 text-brand-blue" />
                                        <span>{isId ? 'Hubungi' : 'Contact'}</span>
                                    </Link>
                                )}
                            </div>
                        </div>

                        {/* Popular Destinations Strip */}
                        {popularLinks.length > 0 && (
                            <div className="pt-4 border-t-2 border-border-hard">
                                <p className="font-mono text-[11px] font-bold uppercase text-ink-muted mb-2.5">
                                    {isId ? 'Jelajahi Halaman Populer' : 'Explore Popular Pages'}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {popularLinks.map((lnk) => (
                                        <Link
                                            key={lnk.href}
                                            href={lnk.href}
                                            className="px-3 py-1.5 text-xs font-bold border-2 border-border-hard bg-surface-alt hover:bg-brand-tint text-ink transition-colors"
                                        >
                                            {lnk.label}
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
