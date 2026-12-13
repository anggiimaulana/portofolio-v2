import React, { useEffect, useState } from 'react';
import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Info,
    Loader2,
    X,
    XCircle,
} from 'lucide-react';
import type { Paginated } from '@/types';

export function BrutalCard({
    children,
    className = '',
    hover = false,
}: {
    children: React.ReactNode;
    className?: string;
    hover?: boolean;
}) {
    return (
        <div className={`brutal-card ${hover ? 'brutal-card-hover' : ''} ${className}`}>
            {children}
        </div>
    );
}

export function BrutalBadge({
    children,
    variant = 'blue',
    className = '',
}: {
    children: React.ReactNode;
    variant?: 'blue' | 'sky' | 'neutral' | 'success' | 'warning' | 'danger';
    className?: string;
}) {
    const styles: Record<string, string> = {
        blue: 'bg-brand-blue text-white border-border-hard',
        sky: 'bg-brand-tint text-brand-blue dark:text-sky-200 border-border-hard',
        neutral: 'bg-surface-alt text-ink border-border-hard',
        success: 'bg-emerald-700 text-white border-border-hard',
        warning: 'bg-amber-400 text-slate-950 border-border-hard',
        danger: 'bg-red-700 text-white border-border-hard',
    };

    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wide border-2 ${styles[variant] || styles.sky} ${className}`}
        >
            {children}
        </span>
    );
}

export function SectionHeader({
    eyebrow,
    title,
    subtitle,
    actionHref,
    actionLabel,
    as = 'h2',
}: {
    eyebrow?: string | null;
    title: string;
    subtitle?: string | null;
    actionHref?: string;
    actionLabel?: string;
    as?: 'h1' | 'h2';
}) {
    const HeadingTag = as;
    return (
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl min-w-0">
                {eyebrow && (
                    <div className="inline-flex items-center gap-2 px-3 py-1 mb-3 bg-brand-tint border-2 border-border-hard text-brand-blue dark:text-sky-200 font-mono text-xs font-bold uppercase tracking-wider">
                        <span className="w-2 h-2 bg-brand-blue border border-border-hard inline-block shrink-0" />
                        <span className="truncate">{eyebrow}</span>
                    </div>
                )}
                <HeadingTag className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight text-ink">
                    {title}
                </HeadingTag>
                {subtitle && (
                    <p className="mt-2.5 text-sm sm:text-base text-ink-muted leading-relaxed">
                        {subtitle}
                    </p>
                )}
            </div>
            {actionHref && actionLabel && (
                <Link
                    href={actionHref}
                    className="brutal-btn bg-brand-blue text-white px-4 py-2.5 text-sm shrink-0 hover:bg-brand-blue-dark self-start md:self-auto"
                >
                    <span>{actionLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                </Link>
            )}
        </div>
    );
}

export function BrutalConfirmModal({
    open,
    onCancel,
    onConfirm,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'danger',
    loading = false,
}: {
    open: boolean;
    onCancel: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'danger' | 'warning' | 'primary';
    loading?: boolean;
}) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !loading) onCancel();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, loading, onCancel]);

    if (!open) return null;

    const headerStyle =
        variant === 'danger'
            ? 'bg-red-700 text-white'
            : variant === 'warning'
              ? 'bg-amber-400 text-slate-950'
              : 'bg-brand-blue text-white';

    const confirmBtnStyle =
        variant === 'danger'
            ? 'bg-red-700 hover:bg-red-800 text-white'
            : variant === 'warning'
              ? 'bg-amber-400 hover:bg-amber-500 text-slate-950'
              : 'bg-brand-blue hover:bg-brand-blue-dark text-white';

    return (
        <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4"
            onClick={() => !loading && onCancel()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
        >
            <div
                className="brutal-card w-full max-w-md overflow-hidden"
                onClick={(e) => e.stopPropagation()}
            >
                <div className={`px-5 py-3.5 border-b-2 border-border-hard flex items-center justify-between gap-3 ${headerStyle}`}>
                    <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                        <h3 id="confirm-modal-title" className="font-display font-bold text-base truncate">
                            {title}
                        </h3>
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        aria-label="Close confirmation"
                        className="p-1 border-2 border-current/40 hover:bg-black/15 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5 space-y-5 bg-surface text-ink">
                    <p className="text-sm leading-relaxed text-ink">{message}</p>
                    <div className="flex flex-wrap justify-end gap-2.5 pt-2 border-t-2 border-border-hard/30">
                        <button
                            type="button"
                            disabled={loading}
                            onClick={onCancel}
                            className="brutal-btn bg-surface-alt hover:bg-brand-tint text-ink px-4 py-2 text-xs"
                        >
                            {cancelLabel}
                        </button>
                        <button
                            type="button"
                            disabled={loading}
                            onClick={onConfirm}
                            className={`brutal-btn px-4 py-2 text-xs ${confirmBtnStyle}`}
                        >
                            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>{confirmLabel}</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function BrutalModal({
    open,
    onClose,
    title,
    children,
    maxWidth = 'max-w-2xl',
    isDirty = false,
    locale = 'en',
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    maxWidth?: string;
    isDirty?: boolean;
    locale?: string;
}) {
    const [showDirtyConfirm, setShowDirtyConfirm] = useState(false);
    const isId = locale === 'id';

    const requestClose = () => {
        if (isDirty) {
            setShowDirtyConfirm(true);
            return;
        }
        onClose();
    };

    useEffect(() => {
        if (!open) {
            setShowDirtyConfirm(false);
            return;
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !showDirtyConfirm) {
                requestClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, isDirty, showDirtyConfirm]);

    if (!open) return null;

    return (
        <>
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 overflow-y-auto"
                onClick={requestClose}
                role="dialog"
                aria-modal="true"
            >
                <div
                    className={`brutal-card w-full ${maxWidth} max-h-[90dvh] flex flex-col overflow-hidden`}
                    onClick={(e) => e.stopPropagation()}
                >
                    <div className="flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 border-b-2 border-border-hard bg-surface-alt">
                        <h3 className="font-display font-bold text-base sm:text-lg text-ink truncate">{title}</h3>
                        <button
                            type="button"
                            onClick={requestClose}
                            aria-label="Close modal"
                            className="brutal-btn bg-red-700 hover:bg-red-800 text-white p-1.5 shrink-0"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <div className="p-4 sm:p-5 overflow-y-auto">{children}</div>
                </div>
            </div>

            <BrutalConfirmModal
                open={showDirtyConfirm}
                variant="warning"
                title={isId ? 'Perubahan Belum Disimpan' : 'Unsaved Changes'}
                message={
                    isId
                        ? 'Anda sudah mengetik perubahan pada formulir ini. Jika ditutup sekarang, data yang belum disimpan akan hilang. Yakin ingin menutup?'
                        : 'You have unsaved changes in this form. Closing now will discard them. Are you sure you want to close?'
                }
                confirmLabel={isId ? 'Buang & Tutup' : 'Discard & Close'}
                cancelLabel={isId ? 'Lanjut Mengedit' : 'Keep Editing'}
                onCancel={() => setShowDirtyConfirm(false)}
                onConfirm={() => {
                    setShowDirtyConfirm(false);
                    onClose();
                }}
            />
        </>
    );
}

export function FormField({
    label,
    required = false,
    optionalLabel,
    requiredLabel,
    error,
    valueLength,
    maxLength,
    hint,
    children,
}: {
    label: string;
    required?: boolean;
    requiredLabel?: string;
    optionalLabel?: string;
    error?: string | null;
    valueLength?: number;
    maxLength?: number;
    hint?: string;
    children: React.ReactNode;
}) {
    const overLimit = maxLength !== undefined && valueLength !== undefined && valueLength > maxLength;
    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase text-ink flex items-center gap-1.5">
                    <span>{label}</span>
                    <span
                        className={`px-1 py-0.2 text-[9px] border border-border-hard ${
                            required
                                ? 'bg-brand-tint text-brand-blue dark:text-sky-200'
                                : 'bg-surface-alt text-ink-muted'
                        }`}
                    >
                        {required ? requiredLabel || 'REQ' : optionalLabel || 'OPT'}
                    </span>
                </label>
                {maxLength !== undefined && valueLength !== undefined && (
                    <span
                        className={`font-mono text-[10px] font-bold ${
                            overLimit ? 'text-red-600 dark:text-red-400' : 'text-ink-muted'
                        }`}
                    >
                        {valueLength} / {maxLength}
                    </span>
                )}
            </div>
            {children}
            {hint && !error && <p className="text-[11px] text-ink-muted">{hint}</p>}
            {error && (
                <p className="text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{error}</span>
                </p>
            )}
        </div>
    );
}

export function TruncatedText({
    text,
    lines = 2,
    className = '',
}: {
    text?: string | null;
    lines?: 1 | 2 | 3 | 4;
    className?: string;
}) {
    if (!text) return null;
    const clampClass =
        lines === 1
            ? 'truncate'
            : lines === 2
              ? 'line-clamp-2'
              : lines === 3
                ? 'line-clamp-3'
                : 'line-clamp-4';
    return (
        <span className={`${clampClass} ${className}`} title={text}>
            {text}
        </span>
    );
}

export function BrutalPagination<T>({
    paginated,
    onPageChange,
    locale = 'en',
}: {
    paginated: Paginated<T>;
    onPageChange?: (page: number) => void;
    locale?: string;
}) {
    if (!paginated || paginated.last_page <= 1) return null;
    const isId = locale === 'id';

    const pages: number[] = [];
    for (let i = 1; i <= paginated.last_page; i++) {
        if (i === 1 || i === paginated.last_page || Math.abs(i - paginated.current_page) <= 2) {
            pages.push(i);
        }
    }

    return (
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t-2 border-border-hard">
            <div className="font-mono text-xs text-ink-muted">
                {isId
                    ? `Menampilkan ${paginated.from ?? 0}–${paginated.to ?? 0} dari ${paginated.total} data (Hal ${paginated.current_page}/${paginated.last_page})`
                    : `Showing ${paginated.from ?? 0}–${paginated.to ?? 0} of ${paginated.total} items (Page ${paginated.current_page}/${paginated.last_page})`}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                    type="button"
                    disabled={paginated.current_page <= 1}
                    onClick={() => onPageChange?.(paginated.current_page - 1)}
                    className="brutal-btn bg-surface text-ink px-2.5 sm:px-3 py-1.5 text-xs"
                >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{isId ? 'Sebelumnya' : 'Prev'}</span>
                </button>
                {pages.map((p) => (
                    <button
                        key={p}
                        type="button"
                        onClick={() => onPageChange?.(p)}
                        className={`brutal-btn px-2.5 sm:px-3 py-1.5 text-xs font-mono ${
                            p === paginated.current_page
                                ? 'bg-brand-blue text-white'
                                : 'bg-surface hover:bg-brand-tint text-ink'
                        }`}
                    >
                        {p}
                    </button>
                ))}
                <button
                    type="button"
                    disabled={paginated.current_page >= paginated.last_page}
                    onClick={() => onPageChange?.(paginated.current_page + 1)}
                    className="brutal-btn bg-surface text-ink px-2.5 sm:px-3 py-1.5 text-xs"
                >
                    <span>{isId ? 'Berikutnya' : 'Next'}</span>
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

export function FlashToast({
    flash,
}: {
    flash: { success?: string | null; error?: string | null; warning?: string | null; info?: string | null };
}) {
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        setDismissed(false);
        const message = flash.success || flash.error || flash.warning || flash.info;
        if (!message) return;
        const timer = window.setTimeout(() => setDismissed(true), 6500);
        return () => window.clearTimeout(timer);
    }, [flash.success, flash.error, flash.warning, flash.info]);

    if (dismissed) return null;
    const message = flash.success || flash.error || flash.warning || flash.info;
    if (!message) return null;

    const kind = flash.error ? 'error' : flash.warning ? 'warning' : flash.info ? 'info' : 'success';
    // High-contrast explicit Light & Dark styling (never white-on-white!)
    const colors: Record<string, string> = {
        success: 'bg-emerald-700 text-white border-slate-950 dark:bg-emerald-600 dark:text-white dark:border-emerald-200',
        error: 'bg-red-700 text-white border-slate-950 dark:bg-red-600 dark:text-white dark:border-red-200',
        warning: 'bg-amber-400 text-slate-950 border-slate-950 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-100',
        info: 'bg-brand-blue text-white border-slate-950 dark:bg-blue-600 dark:text-white dark:border-blue-200',
    };
    const Icon = kind === 'error' ? XCircle : kind === 'warning' ? AlertTriangle : kind === 'info' ? Info : CheckCircle2;

    return (
        <div className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-[80] no-print" role="status" aria-live="polite">
            <div
                className={`border-2 shadow-[4px_4px_0px_#0F172A] dark:shadow-[4px_4px_0px_#1D4ED8] px-4 py-3 flex items-start gap-3 ${colors[kind]}`}
            >
                <Icon className="w-5 h-5 shrink-0 mt-0.5" />
                <p className="text-sm font-bold leading-snug flex-1">{message}</p>
                <button
                    type="button"
                    onClick={() => setDismissed(true)}
                    className="p-1 border-2 border-current/40 hover:bg-black/15 cursor-pointer shrink-0"
                    aria-label="Dismiss notification"
                >
                    <X className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

/**
 * 5-Layer Verified-Human Telemetry Tracker (Dwell >= 1200ms + Physical Interaction + Heartbeat via sendBeacon).
 */
export function VerifiedHumanTracker({
    eventType,
    entityType,
    entityId,
}: {
    eventType: 'page_view' | 'project_view' | 'blog_view';
    entityType?: 'project' | 'blog';
    entityId?: number;
}) {
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const nav = navigator as Navigator & { webdriver?: boolean };
        if (nav.webdriver || window.outerWidth === 0) return;

        const startedAt = Date.now();
        let interacted = false;
        let sentInitial = false;
        let maxScrollPct = 0;

        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

        const markInteracted = () => {
            interacted = true;
        };

        const onScroll = () => {
            interacted = true;
            const doc = document.documentElement;
            const total = doc.scrollHeight - window.innerHeight;
            if (total > 0) {
                maxScrollPct = Math.max(maxScrollPct, Math.min(100, Math.round((window.scrollY / total) * 100)));
            }
        };

        const sendHit = (type: string) => {
            const payload = {
                event_type: type,
                path: window.location.pathname,
                entity_type: entityType,
                entity_id: entityId,
                dwell_ms: Date.now() - startedAt,
                interacted,
                read_seconds: Math.round((Date.now() - startedAt) / 1000),
                max_scroll_pct: maxScrollPct,
                referrer: document.referrer || '',
            };

            fetch('/api/telemetry/hit', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrf,
                    Accept: 'application/json',
                },
                body: JSON.stringify(payload),
                keepalive: true,
            }).catch(() => {});
        };

        let timer: number | null = null;
        const scheduleHit = () => {
            if (sentInitial || timer !== null) return;
            const remaining = Math.max(0, 1200 - (Date.now() - startedAt));
            timer = window.setTimeout(() => {
                if (!sentInitial && interacted) {
                    sentInitial = true;
                    sendHit(eventType);
                }
            }, remaining);
        };

        const markInteractedAndSchedule = () => {
            markInteracted();
            scheduleHit();
        };

        const onScrollAndSchedule = () => {
            onScroll();
            scheduleHit();
        };

        window.addEventListener('scroll', onScrollAndSchedule, { passive: true });
        window.addEventListener('pointerdown', markInteractedAndSchedule, { passive: true });
        window.addEventListener('keydown', markInteractedAndSchedule, { passive: true });

        const onHide = () => {
            if (sentInitial && Date.now() - startedAt > 5000) {
                sendHit('read_heartbeat');
            }
        };
        window.addEventListener('pagehide', onHide);

        return () => {
            if (timer !== null) window.clearTimeout(timer);
            window.removeEventListener('scroll', onScrollAndSchedule);
            window.removeEventListener('pointerdown', markInteractedAndSchedule);
            window.removeEventListener('keydown', markInteractedAndSchedule);
            window.removeEventListener('pagehide', onHide);
        };
    }, [eventType, entityType, entityId]);

    return null;
}
