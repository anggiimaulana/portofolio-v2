import React, { useEffect, useMemo, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import * as QRCodeLib from 'qrcode';
import {
    Check,
    Copy,
    KeyRound,
    Laptop,
    LogOut,
    RefreshCw,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    X,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalConfirmModal, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps } from '@/types';

interface SessionRow {
    id: string;
    ip_address: string;
    user_agent: string;
    last_activity: string;
    is_current: boolean;
}

interface SecurityProfileProps {
    user: { name: string; email: string; two_factor_enabled: boolean; last_login_at?: string; last_login_ip?: string };
    sessions: Paginated<SessionRow>;
    otherSessionsCount: number;
    filters: { q: string; filter: string; sort: string; per_page: number };
    pending2fa: { secret: string; otpauth_url: string } | null;
    recoveryCodes: string[] | null;
}

export default function SecurityProfile({
    user,
    sessions,
    otherSessionsCount,
    filters,
    pending2fa,
    recoveryCodes,
}: SecurityProfileProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [qrDataUrl, setQrDataUrl] = useState<string>('');
    const [copiedSecret, setCopiedSecret] = useState(false);
    const [refreshing2fa, setRefreshing2fa] = useState(false);
    const [refreshingSessions, setRefreshingSessions] = useState(false);
    const [confirmAction, setConfirmAction] = useState<
        | { type: 'logout' }
        | { type: 'revoke_one'; id: string; ip: string }
        | { type: 'revoke_others' }
        | null
    >(null);
    const [actionLoading, setActionLoading] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/security`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    // Resolve ESM/CJS interop safely across Vite/Rolldown builds
    const qrApi = (QRCodeLib as unknown as { default?: typeof QRCodeLib }).default || QRCodeLib;

    // Synchronous pure-React SVG matrix fallback (zero canvas dependency, guaranteed scannable)
    const qrMatrix = useMemo(() => {
        if (!pending2fa?.otpauth_url) return null;
        try {
            const qr = qrApi.create(pending2fa.otpauth_url, { errorCorrectionLevel: 'M' });
            const size = qr.modules.size;
            const cells: { x: number; y: number }[] = [];
            for (let y = 0; y < size; y++) {
                for (let x = 0; x < size; x++) {
                    if (qr.modules.get(x, y)) {
                        cells.push({ x, y });
                    }
                }
            }
            return { size, cells };
        } catch {
            return null;
        }
    }, [pending2fa?.otpauth_url]);

    useEffect(() => {
        let active = true;
        if (!pending2fa?.otpauth_url) {
            setQrDataUrl('');
            return;
        }
        if (typeof qrApi.toDataURL === 'function') {
            qrApi
                .toDataURL(pending2fa.otpauth_url, {
                    width: 220,
                    margin: 2,
                    errorCorrectionLevel: 'M',
                    color: { dark: '#0f172a', light: '#ffffff' },
                })
                .then((url) => {
                    if (active) setQrDataUrl(url);
                })
                .catch(() => {
                    if (active) setQrDataUrl('');
                });
        }
        return () => {
            active = false;
        };
    }, [pending2fa?.otpauth_url]);

    const pwForm = useForm({ current_password: '', password: '', password_confirmation: '' });
    const confirm2fa = useForm({ code: '' });
    const disable2fa = useForm({ password: '' });
    const regenCodesForm = useForm({ password: '' });

    const initOrRefresh2fa = () => {
        setRefreshing2fa(true);
        router.post(
            `/${prefix}/security/2fa/init`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setRefreshing2fa(false),
            },
        );
    };

    const copySecret = () => {
        if (!pending2fa?.secret) return;
        navigator.clipboard?.writeText(pending2fa.secret);
        setCopiedSecret(true);
        window.setTimeout(() => setCopiedSecret(false), 1800);
    };

    const refreshSessions = () => {
        setRefreshingSessions(true);
        router.reload({
            only: ['sessions', 'otherSessionsCount'],
            onFinish: () => setRefreshingSessions(false),
        });
    };

    const executeConfirmedAction = () => {
        if (!confirmAction) return;
        setActionLoading(true);
        if (confirmAction.type === 'logout') {
            router.post(`/${prefix}/logout`, {}, { onFinish: () => { setActionLoading(false); setConfirmAction(null); } });
        } else if (confirmAction.type === 'revoke_one') {
            router.delete(`/${prefix}/security/sessions/${confirmAction.id}`, {
                preserveScroll: true,
                onFinish: () => { setActionLoading(false); setConfirmAction(null); },
            });
        } else {
            router.delete(`/${prefix}/security/sessions/others`, {
                preserveScroll: true,
                onFinish: () => { setActionLoading(false); setConfirmAction(null); },
            });
        }
    };

    const activeFilterCount = [filters.filter, filters.sort !== 'latest' ? filters.sort : ''].filter(Boolean).length;

    return (
        <AdminLayout title={isId ? 'Keamanan Akun & Sesi Aktif' : 'Security & Active Sessions'}>
            <Head title="Security & Sessions" />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 2FA TOTP Card */}
                <BrutalCard className="p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                            <ShieldCheck className="w-5 h-5 text-brand-blue" />
                            <span>Two-Factor Authentication (TOTP)</span>
                        </h2>
                        <BrutalBadge variant={user.two_factor_enabled ? 'success' : 'warning'}>
                            {user.two_factor_enabled ? 'ENABLED' : 'NOT ENABLED'}
                        </BrutalBadge>
                    </div>

                    <p className="text-xs text-ink-muted leading-relaxed">
                        {isId
                            ? 'Lapisan keamanan tambahan saat login admin menggunakan kode 6 digit yang berganti tiap 30 detik dari aplikasi Google Authenticator, Authy, 1Password, atau Microsoft Authenticator.'
                            : 'Adds a second login verification layer using 6-digit rotating codes (every 30 seconds) from Google Authenticator, Authy, 1Password, or Microsoft Authenticator.'}
                    </p>

                    {recoveryCodes && (
                        <div className="p-4 bg-amber-100 dark:bg-amber-950/70 border-2 border-border-hard space-y-2">
                            <p className="font-mono text-xs font-bold uppercase text-amber-900 dark:text-amber-200">
                                {isId ? 'Simpan 8 Recovery Codes Anda Sekarang (Hanya Tampil Sekali):' : 'Save Your 8 Recovery Codes Now (Shown Once):'}
                            </p>
                            <div className="grid grid-cols-2 gap-2 font-mono text-xs font-bold">
                                {recoveryCodes.map((c) => (
                                    <code key={c} className="px-2 py-1 bg-surface border border-border-hard">{c}</code>
                                ))}
                            </div>
                        </div>
                    )}

                    {!user.two_factor_enabled && !pending2fa && (
                        <div className="space-y-3 pt-1">
                            <button
                                type="button"
                                disabled={refreshing2fa}
                                onClick={initOrRefresh2fa}
                                className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs disabled:opacity-50"
                            >
                                <ShieldCheck className="w-4 h-4" />
                                <span>{isId ? 'Mulai Setup 2FA & Buat QR Code' : 'Start 2FA Setup & Generate QR Code'}</span>
                            </button>
                        </div>
                    )}

                    {pending2fa && !user.two_factor_enabled && (
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                confirm2fa.post(`/${prefix}/security/2fa/confirm`, { preserveScroll: true });
                            }}
                            className="space-y-4 p-4 bg-surface-alt border-2 border-border-hard"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-mono font-bold uppercase text-brand-blue">
                                    {isId ? 'Langkah 1: Scan QR Code di Aplikasi Authenticator' : 'Step 1: Scan QR Code in Authenticator App'}
                                </p>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={refreshing2fa}
                                        onClick={initOrRefresh2fa}
                                        className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]"
                                        title={isId ? 'Buat ulang Secret & QR Code baru' : 'Regenerate fresh Secret & QR Code'}
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 text-brand-blue ${refreshing2fa ? 'animate-spin' : ''}`} />
                                        <span>{isId ? 'Refresh QR / Secret' : 'Refresh QR / Secret'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => router.post(`/${prefix}/security/2fa/cancel`, {}, { preserveScroll: true })}
                                        className="brutal-btn bg-surface text-red-700 px-2.5 py-1 text-[11px]"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                        <span>{isId ? 'Batal' : 'Cancel'}</span>
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row items-center gap-4">
                                {(qrDataUrl || qrMatrix) && (
                                    <div className="p-3 bg-white border-2 border-border-hard shrink-0 flex flex-col items-center gap-1.5">
                                        {qrDataUrl ? (
                                            <img
                                                src={qrDataUrl}
                                                alt="2FA Authenticator QR Code"
                                                width={192}
                                                height={192}
                                                className="w-48 h-48 block"
                                                style={{ imageRendering: 'pixelated' }}
                                            />
                                        ) : qrMatrix ? (
                                            <svg
                                                viewBox={`0 0 ${qrMatrix.size + 4} ${qrMatrix.size + 4}`}
                                                width={192}
                                                height={192}
                                                className="w-48 h-48 block"
                                                shapeRendering="crispEdges"
                                                role="img"
                                                aria-label="2FA Authenticator QR Code"
                                            >
                                                <rect x={0} y={0} width={qrMatrix.size + 4} height={qrMatrix.size + 4} fill="#ffffff" />
                                                {qrMatrix.cells.map((c, idx) => (
                                                    <rect key={idx} x={c.x + 2} y={c.y + 2} width={1} height={1} fill="#0f172a" />
                                                ))}
                                            </svg>
                                        ) : null}
                                        <span className="font-mono text-[10px] font-bold text-slate-600 uppercase">
                                            {isId ? 'Scan via Authenticator' : 'Scan in Authenticator'}
                                        </span>
                                    </div>
                                )}
                                <div className="space-y-2 flex-1 min-w-0 w-full">
                                    <p className="text-[11px] font-mono text-ink-muted">
                                        {isId ? 'Atau salin kode setup manual (Base32):' : 'Or enter this manual setup key (Base32):'}
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <code className="flex-1 p-2 bg-surface border-2 border-border-hard font-mono text-xs font-bold break-all">
                                            {pending2fa.secret}
                                        </code>
                                        <button type="button" onClick={copySecret} className="brutal-btn bg-surface p-2 shrink-0" title="Copy Secret">
                                            {copiedSecret ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-brand-blue" />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5 pt-2 border-t-2 border-border-hard/40">
                                <p className="text-xs font-mono font-bold uppercase text-brand-blue">
                                    {isId ? 'Langkah 2: Verifikasi Kode 6 Digit' : 'Step 2: Confirm 6-Digit Code'}
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        value={confirm2fa.data.code}
                                        onChange={(e) => confirm2fa.setData('code', e.target.value.replace(/\D/g, ''))}
                                        className="brutal-input font-mono"
                                        placeholder={isId ? 'Masukkan 6 digit kode OTP (mis. 482910)' : 'Enter 6-digit OTP code (e.g. 482910)'}
                                    />
                                    <button type="submit" disabled={confirm2fa.processing} className="brutal-btn bg-emerald-600 text-white px-4 py-2 text-xs shrink-0">
                                        {isId ? 'Konfirmasi' : 'Confirm'}
                                    </button>
                                </div>
                                {confirm2fa.errors.code && <p className="text-xs text-red-600 font-bold">{confirm2fa.errors.code}</p>}
                            </div>
                        </form>
                    )}

                    {user.two_factor_enabled && (
                        <div className="space-y-4 pt-2 border-t-2 border-border-hard">
                            {/* Regenerate Recovery Codes */}
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    regenCodesForm.post(`/${prefix}/security/2fa/recovery-codes`, {
                                        preserveScroll: true,
                                        onSuccess: () => regenCodesForm.reset(),
                                    });
                                }}
                                className="space-y-2"
                            >
                                <p className="text-xs font-mono font-bold uppercase text-brand-blue">
                                    {isId ? 'Buat Ulang 8 Recovery Codes Baru' : 'Regenerate 8 Recovery Codes'}
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        type="password"
                                        value={regenCodesForm.data.password}
                                        onChange={(e) => regenCodesForm.setData('password', e.target.value)}
                                        className="brutal-input text-xs"
                                        placeholder={isId ? 'Konfirmasi password saat ini...' : 'Confirm current password...'}
                                    />
                                    <button type="submit" disabled={regenCodesForm.processing} className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs shrink-0">
                                        <RefreshCw className="w-3.5 h-3.5 text-brand-blue" />
                                        <span>{isId ? 'Buat Ulang' : 'Regenerate'}</span>
                                    </button>
                                </div>
                                {(regenCodesForm.errors as Record<string, string>).regen_password && (
                                    <p className="text-xs text-red-600 font-bold">{(regenCodesForm.errors as Record<string, string>).regen_password}</p>
                                )}
                            </form>

                            {/* Disable 2FA */}
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    disable2fa.post(`/${prefix}/security/2fa/disable`, {
                                        preserveScroll: true,
                                        onSuccess: () => disable2fa.reset(),
                                    });
                                }}
                                className="space-y-2 pt-3 border-t border-border-hard/30"
                            >
                                <p className="text-xs text-ink-muted inline-flex items-center gap-1.5">
                                    <ShieldAlert className="w-4 h-4 text-red-600" />
                                    <span>{isId ? 'Masukkan password untuk menonaktifkan 2FA:' : 'Enter your password to disable 2FA:'}</span>
                                </p>
                                <div className="flex gap-2">
                                    <input
                                        type="password"
                                        value={disable2fa.data.password}
                                        onChange={(e) => disable2fa.setData('password', e.target.value)}
                                        className="brutal-input text-xs"
                                        placeholder={isId ? 'Masukkan password saat ini...' : 'Enter current password...'}
                                    />
                                    <button type="submit" disabled={disable2fa.processing} className="brutal-btn bg-red-600 text-white px-4 py-2 text-xs shrink-0">
                                        {isId ? 'Nonaktifkan 2FA' : 'Disable 2FA'}
                                    </button>
                                </div>
                                {disable2fa.errors.password && <p className="text-xs text-red-600 font-bold">{disable2fa.errors.password}</p>}
                            </form>
                        </div>
                    )}
                </BrutalCard>

                {/* Change Password */}
                <BrutalCard className="p-6 space-y-4">
                    <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                        <KeyRound className="w-5 h-5 text-brand-blue" />
                        <span>{isId ? 'Ubah Password Akun' : 'Update Account Password'}</span>
                    </h2>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            pwForm.post(`/${prefix}/security/password`, { onSuccess: () => pwForm.reset() });
                        }}
                        className="space-y-3"
                    >
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">{isId ? 'Password Saat Ini' : 'Current Password'}</label>
                            <input
                                type="password"
                                required
                                placeholder={isId ? 'Masukkan password Anda saat ini...' : 'Enter your current password...'}
                                value={pwForm.data.current_password}
                                onChange={(e) => pwForm.setData('current_password', e.target.value)}
                                className="brutal-input"
                            />
                            {pwForm.errors.current_password && <p className="text-xs text-red-600 font-bold mt-1">{pwForm.errors.current_password}</p>}
                        </div>
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">{isId ? 'Password Baru (min. 10 karakter)' : 'New Password (min 10 chars)'}</label>
                            <input
                                type="password"
                                required
                                placeholder={isId ? 'Minimal 10 karakter kombinasi huruf, angka & simbol...' : 'Minimum 10 characters with letters, numbers & symbols...'}
                                value={pwForm.data.password}
                                onChange={(e) => pwForm.setData('password', e.target.value)}
                                className="brutal-input"
                            />
                            {pwForm.errors.password && <p className="text-xs text-red-600 font-bold mt-1">{pwForm.errors.password}</p>}
                        </div>
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">{isId ? 'Konfirmasi Password Baru' : 'Confirm New Password'}</label>
                            <input
                                type="password"
                                required
                                placeholder={isId ? 'Ketik ulang password baru...' : 'Re-enter your new password...'}
                                value={pwForm.data.password_confirmation}
                                onChange={(e) => pwForm.setData('password_confirmation', e.target.value)}
                                className="brutal-input"
                            />
                        </div>
                        <button type="submit" disabled={pwForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs">
                            {isId ? 'Perbarui Password' : 'Update Password'}
                        </button>
                    </form>
                </BrutalCard>

                {/* Active Sessions Manager */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="font-display font-bold text-lg inline-flex items-center gap-2">
                            <Laptop className="w-5 h-5 text-brand-blue" />
                            <span>
                                {isId ? `Sesi Admin Aktif (${sessions.total})` : `Active Admin Sessions (${sessions.total})`}
                            </span>
                        </h2>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                disabled={refreshingSessions}
                                onClick={refreshSessions}
                                className="brutal-btn bg-surface text-ink px-3.5 py-1.5 text-xs"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 text-brand-blue ${refreshingSessions ? 'animate-spin' : ''}`} />
                                <span>{isId ? 'Refresh Sesi' : 'Refresh Sessions'}</span>
                            </button>
                            <button
                                type="button"
                                disabled={otherSessionsCount === 0}
                                onClick={() => setConfirmAction({ type: 'revoke_others' })}
                                className="brutal-btn bg-red-700 text-white px-3.5 py-1.5 text-xs disabled:opacity-50"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>
                                    {isId ? `Cabut Semua Sesi Lain (${otherSessionsCount})` : `Revoke All Other Sessions (${otherSessionsCount})`}
                                </span>
                            </button>
                        </div>
                    </div>

                    <FilterToolbar
                        locale={locale}
                        searchValue={q}
                        searchPlaceholder={isId ? 'Cari alamat IP atau browser / perangkat...' : 'Search IP address or browser / device...'}
                        onSearchChange={(val) => {
                            setQ(val);
                            navigate({ q: val }, false);
                        }}
                        onSearchSubmit={() => navigate({ q }, true)}
                        selects={[
                            {
                                key: 'filter',
                                value: filters.filter,
                                label: 'Session Type',
                                onChange: (filter) => navigate({ filter }, true),
                                options: [
                                    { value: '', label: isId ? 'Semua Sesi' : 'All Sessions' },
                                    { value: 'current', label: isId ? 'Sesi Saat Ini' : 'Current Device' },
                                    { value: 'other', label: isId ? 'Perangkat Lain' : 'Other Devices' },
                                ],
                            },
                            {
                                key: 'sort',
                                value: filters.sort,
                                label: 'Sort',
                                onChange: (sort) => navigate({ sort }, true),
                                options: [
                                    { value: 'latest', label: isId ? 'Urut: Aktivitas Terbaru' : 'Sort: Latest Activity' },
                                    { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                                    { value: 'ip', label: 'Sort: IP Address' },
                                ],
                            },
                        ]}
                        perPage={filters.per_page}
                        perPageOptions={[10, 20, 30, 50]}
                        onPerPageChange={(per_page) => navigate({ per_page }, true)}
                        activeFilterCount={activeFilterCount}
                        onReset={() => {
                            setQ('');
                            reset();
                        }}
                    />

                    {isLoading ? (
                        <DataTableSkeleton rows={5} cols={5} />
                    ) : (
                        <BrutalCard className="overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse min-w-[680px]">
                                    <thead>
                                        <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                            <th className="px-3 py-2.5 w-12">No</th>
                                            <th className="px-3 py-2.5">IP Address</th>
                                            <th className="px-3 py-2.5">Browser / Device</th>
                                            <th className="px-3 py-2.5">Last Activity</th>
                                            <th className="px-3 py-2.5 text-right">{isId ? 'Aksi' : 'Action'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sessions.data.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="p-8 text-center font-mono text-xs text-ink-muted">
                                                    {isId ? 'Tidak ada sesi yang sesuai filter.' : 'No active sessions matched.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            sessions.data.map((s, i) => (
                                                <tr key={s.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String((sessions.current_page - 1) * sessions.per_page + i + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono font-bold">
                                                        {s.ip_address}{' '}
                                                        {s.is_current && <BrutalBadge variant="success" className="ml-1">CURRENT</BrutalBadge>}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-ink-muted truncate max-w-xs" title={s.user_agent}>
                                                        {s.user_agent}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono">{s.last_activity}</td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        {s.is_current ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmAction({ type: 'logout' })}
                                                                className="brutal-btn bg-surface hover:bg-red-700 hover:text-white text-red-700 px-2.5 py-1 text-xs"
                                                            >
                                                                <LogOut className="w-3.5 h-3.5" />
                                                                <span>Logout</span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmAction({ type: 'revoke_one', id: s.id, ip: s.ip_address })}
                                                                className="brutal-btn bg-red-600 text-white px-2.5 py-1 text-xs"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                                <span>Revoke</span>
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </BrutalCard>
                    )}

                    <BrutalPagination paginated={sessions} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
                </div>
            </div>

            <BrutalConfirmModal
                open={Boolean(confirmAction)}
                variant="danger"
                title={
                    confirmAction?.type === 'logout'
                        ? isId ? 'Konfirmasi Logout' : 'Confirm Logout'
                        : confirmAction?.type === 'revoke_others'
                          ? isId ? 'Cabut Semua Sesi Perangkat Lain' : 'Revoke All Other Sessions'
                          : isId ? 'Cabut Sesi Perangkat' : 'Revoke Session'
                }
                message={
                    confirmAction?.type === 'logout'
                        ? isId
                            ? 'Akhiri sesi admin saat ini dan keluar dari dashboard?'
                            : 'End your current admin session and sign out?'
                        : confirmAction?.type === 'revoke_others'
                          ? isId
                              ? `Cabut seluruh ${otherSessionsCount} sesi perangkat lain? Perangkat tersebut harus login ulang.`
                              : `Revoke all ${otherSessionsCount} other device sessions? They will need to sign in again.`
                          : isId
                            ? `Cabut sesi aktif dari IP ${confirmAction?.ip || ''}?`
                            : `Revoke active session from IP ${confirmAction?.ip || ''}?`
                }
                confirmLabel={confirmAction?.type === 'logout' ? 'Logout' : isId ? 'Ya, Cabut' : 'Yes, Revoke'}
                cancelLabel={isId ? 'Batal' : 'Cancel'}
                loading={actionLoading}
                onCancel={() => setConfirmAction(null)}
                onConfirm={executeConfirmedAction}
            />
        </AdminLayout>
    );
}
