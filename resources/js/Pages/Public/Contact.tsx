import React, { useEffect, useRef, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { Briefcase, Code2, ExternalLink, Mail, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalCard, FormField, SectionHeader } from '@/components/BrutalUi';
import { BrandIcon } from '@/lib/icons';
import { focusFirstError, validateSchema } from '@/lib/validation';
import type { SharedPageProps } from '@/types';

declare global {
    interface Window {
        turnstile?: {
            render: (
                container: HTMLElement,
                options: {
                    sitekey: string;
                    callback?: (token: string) => void;
                    'expired-callback'?: () => void;
                    'error-callback'?: () => void;
                },
            ) => string;
            reset?: (widgetId?: string) => void;
            remove?: (widgetId?: string) => void;
        };
    }
}

export default function ContactPage({
    initialTopic,
    formTimestamp,
}: {
    initialTopic: string;
    formTimestamp: number;
}) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const turnstileBoxRef = useRef<HTMLDivElement | null>(null);
    const turnstileWidgetId = useRef<string | null>(null);
    const turnstileSiteKey = (site.turnstileSiteKey || '').trim();

    const { data, setData, post, processing, errors, reset } = useForm({
        topic: initialTopic || 'job_opportunity',
        name: '',
        email: '',
        company: '',
        budget_or_role: '',
        message: '',
        turnstile_token: '',
        website_url: '', // Honeypot field
        _form_ts: formTimestamp,
    });

    useEffect(() => {
        if (!turnstileSiteKey || !turnstileBoxRef.current) return;

        const mountWidget = () => {
            if (!window.turnstile || !turnstileBoxRef.current) return;
            if (turnstileWidgetId.current) {
                try {
                    window.turnstile.remove?.(turnstileWidgetId.current);
                } catch {}
                turnstileWidgetId.current = null;
            }
            turnstileWidgetId.current = window.turnstile.render(turnstileBoxRef.current, {
                sitekey: turnstileSiteKey,
                callback: (token: string) => {
                    setData('turnstile_token', token);
                    setClientErrors((p) => ({ ...p, turnstile_token: '' }));
                },
                'expired-callback': () => setData('turnstile_token', ''),
                'error-callback': () => setData('turnstile_token', ''),
            });
        };

        if (window.turnstile) {
            mountWidget();
        } else {
            const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile="1"]');
            if (!existing) {
                const script = document.createElement('script');
                script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
                script.async = true;
                script.defer = true;
                script.dataset.turnstile = '1';
                script.onload = mountWidget;
                document.head.appendChild(script);
            } else {
                existing.addEventListener('load', mountWidget, { once: true });
            }
        }

        return () => {
            if (turnstileWidgetId.current && window.turnstile?.remove) {
                try {
                    window.turnstile.remove(turnstileWidgetId.current);
                } catch {}
                turnstileWidgetId.current = null;
            }
        };
    }, [turnstileSiteKey]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const errs = validateSchema(
            data as unknown as Record<string, unknown>,
            {
                name: { required: true, minLength: 2, maxLength: 120, labelEn: 'Full Name', labelId: 'Nama Lengkap' },
                email: { required: true, email: true, maxLength: 160, labelEn: 'Email', labelId: 'Email' },
                company: { maxLength: 140, labelEn: 'Company', labelId: 'Perusahaan' },
                budget_or_role: { maxLength: 120, labelEn: 'Role / Scope', labelId: 'Role / Scope' },
                message: { required: true, minLength: 15, maxLength: 2000, labelEn: 'Message', labelId: 'Pesan' },
            },
            isId,
        );
        if (turnstileSiteKey && !data.turnstile_token) {
            errs.turnstile_token = isId
                ? 'Selesaikan verifikasi Cloudflare Turnstile sebelum mengirim pesan.'
                : 'Please complete the Cloudflare Turnstile verification before sending.';
        }
        setClientErrors(errs);
        if (Object.keys(errs).length > 0) {
            focusFirstError(errs);
            return;
        }
        post('/contact', {
            preserveScroll: true,
            onSuccess: () => {
                setClientErrors({});
                reset('name', 'email', 'company', 'budget_or_role', 'message', 'turnstile_token');
                if (turnstileWidgetId.current) {
                    try {
                        window.turnstile?.reset?.(turnstileWidgetId.current);
                    } catch {}
                }
            },
        });
    };

    const topics = [
        { id: 'job_opportunity', label: isId ? 'Peluang Kerja / HRD' : 'Job / Recruiter', icon: Briefcase },
        { id: 'freelance_project', label: isId ? 'Proyek Freelance' : 'Freelance Project', icon: Code2 },
        { id: 'collaboration', label: isId ? 'Kolaborasi / Speaker' : 'Collaboration', icon: MessageSquare },
        { id: 'general', label: isId ? 'Umum' : 'General', icon: Mail },
    ];

    const contactSocials = site.socials.filter((s) => s.show_in_contact);
    const hdr = site.pageHeaders?.contact;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={hdr ? (isId ? hdr.eyebrow_id : hdr.eyebrow_en) : isId ? 'SALURAN LANGSUNG' : 'DIRECT INQUIRY'}
                    title={hdr ? (isId ? hdr.title_id : hdr.title_en) : isId ? 'Hubungi & Mari Berkolaborasi' : 'Get in Touch & Start a Conversation'}
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Formulir terhubung langsung ke inbox aman dengan proteksi anti-spam berlapis, atau hubungi lewat kanal resmi di samping.'
                              : 'Messages land straight in my private inbox with layered anti-spam protection, or connect directly across my official channels.'
                    }
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Native Protected Contact Form with Client-Side Validation & Char Counters */}
                    <BrutalCard className="lg:col-span-7 p-6 sm:p-8">
                        <form onSubmit={handleSubmit} noValidate className="space-y-5">
                            {/* Honeypot */}
                            <div className="hidden" aria-hidden="true">
                                <input
                                    type="text"
                                    tabIndex={-1}
                                    autoComplete="off"
                                    placeholder="Leave blank"
                                    value={data.website_url}
                                    onChange={(e) => setData('website_url', e.target.value)}
                                />
                            </div>

                            <div>
                                <label className="block font-mono text-xs font-bold uppercase text-ink mb-2">
                                    {isId ? 'Topik Keperluan' : 'Inquiry Topic'}
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {topics.map((t) => {
                                        const Icon = t.icon;
                                        return (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => setData('topic', t.id)}
                                                className={`brutal-btn py-2.5 px-3 text-xs justify-start ${
                                                    data.topic === t.id ? 'bg-brand-blue text-white' : 'bg-surface text-ink'
                                                }`}
                                            >
                                                <Icon className="w-4 h-4 shrink-0" />
                                                <span>{t.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <FormField
                                    label={isId ? 'Nama Lengkap' : 'Full Name'}
                                    required
                                    requiredLabel={isId ? 'Wajib' : 'Req'}
                                    valueLength={data.name.length}
                                    maxLength={120}
                                    error={clientErrors.name || errors.name}
                                >
                                    <input
                                        name="name"
                                        type="text"
                                        maxLength={120}
                                        value={data.name}
                                        onChange={(e) => {
                                            setData('name', e.target.value);
                                            if (clientErrors.name) setClientErrors((p) => ({ ...p, name: '' }));
                                        }}
                                        className="brutal-input"
                                        placeholder={isId ? 'Contoh: Budi Santoso' : 'e.g. Jane Doe'}
                                    />
                                </FormField>
                                <FormField
                                    label="Email"
                                    required
                                    requiredLabel={isId ? 'Wajib' : 'Req'}
                                    valueLength={data.email.length}
                                    maxLength={160}
                                    error={clientErrors.email || errors.email}
                                >
                                    <input
                                        name="email"
                                        type="email"
                                        maxLength={160}
                                        value={data.email}
                                        onChange={(e) => {
                                            setData('email', e.target.value);
                                            if (clientErrors.email) setClientErrors((p) => ({ ...p, email: '' }));
                                        }}
                                        className="brutal-input"
                                        placeholder="jane@company.com"
                                    />
                                </FormField>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <FormField
                                    label={isId ? 'Perusahaan / Institusi' : 'Company / Organization'}
                                    optionalLabel={isId ? 'Opsional' : 'Opt'}
                                    valueLength={data.company.length}
                                    maxLength={140}
                                    error={clientErrors.company || errors.company}
                                >
                                    <input
                                        name="company"
                                        type="text"
                                        maxLength={140}
                                        value={data.company}
                                        onChange={(e) => setData('company', e.target.value)}
                                        className="brutal-input"
                                        placeholder="Google / Startup / University"
                                    />
                                </FormField>
                                <FormField
                                    label={
                                        data.topic === 'job_opportunity'
                                            ? isId ? 'Posisi / Role' : 'Target Role'
                                            : isId ? 'Estimasi Scope / Timeline' : 'Scope / Timeline'
                                    }
                                    optionalLabel={isId ? 'Opsional' : 'Opt'}
                                    valueLength={data.budget_or_role.length}
                                    maxLength={120}
                                    error={clientErrors.budget_or_role}
                                >
                                    <input
                                        name="budget_or_role"
                                        type="text"
                                        maxLength={120}
                                        value={data.budget_or_role}
                                        onChange={(e) => setData('budget_or_role', e.target.value)}
                                        className="brutal-input"
                                        placeholder={data.topic === 'job_opportunity' ? 'ML Engineer / Fullstack' : 'MVP 4 Weeks'}
                                    />
                                </FormField>
                            </div>

                            <FormField
                                label={isId ? 'Pesan Detail' : 'Detailed Message'}
                                required
                                requiredLabel={isId ? 'Wajib' : 'Req'}
                                valueLength={data.message.length}
                                maxLength={2000}
                                error={clientErrors.message || errors.message}
                            >
                                <textarea
                                    name="message"
                                    rows={5}
                                    maxLength={2000}
                                    value={data.message}
                                    onChange={(e) => {
                                        setData('message', e.target.value);
                                        if (clientErrors.message) setClientErrors((p) => ({ ...p, message: '' }));
                                    }}
                                    className="brutal-input"
                                    placeholder={
                                        isId
                                            ? 'Ceritakan kebutuhan peran, proyek, atau jadwal diskusi minimal 15 karakter...'
                                            : 'Share role details, project goals, or preferred interview schedule (min 15 chars)...'
                                    }
                                />
                            </FormField>

                            {turnstileSiteKey && (
                                <div className="space-y-1.5">
                                    <div ref={turnstileBoxRef} />
                                    {(clientErrors.turnstile_token || errors.turnstile_token) && (
                                        <p className="text-xs font-bold text-red-700 dark:text-red-400">
                                            {clientErrors.turnstile_token || errors.turnstile_token}
                                        </p>
                                    )}
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted">
                                    <ShieldCheck className="w-4 h-4 text-brand-blue" />
                                    Rate-limited &amp; Spam Protected
                                </span>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-6 py-3 text-sm"
                                >
                                    <Send className="w-4 h-4" />
                                    <span>{processing ? (isId ? 'Mengirim...' : 'Sending...') : isId ? 'Kirim Pesan' : 'Send Message'}</span>
                                </button>
                            </div>
                        </form>
                    </BrutalCard>

                    {/* 8 Official Social Media & Direct WhatsApp Templates */}
                    <div className="lg:col-span-5 space-y-5">
                        <BrutalCard className="p-6 space-y-4">
                            <h2 className="font-display font-bold text-xl text-ink">
                                {isId ? '8 Kanal Sosial & Teknis Resmi' : '8 Official Social & Engineering Channels'}
                            </h2>
                            <div className="centered-grid-2 cg-gap-3">
                                {contactSocials.map((soc) => (
                                    <a
                                        key={soc.id}
                                        href={`/social/${soc.platform}/go`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="brutal-card brutal-card-hover p-3.5 flex items-center justify-between gap-2.5"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-9 h-9 bg-brand-tint text-brand-blue border-2 border-border-hard flex items-center justify-center shrink-0">
                                                <BrandIcon slug={soc.icon_slug} className="w-4 h-4" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="font-display font-bold text-xs text-ink truncate">{soc.label}</p>
                                                <p className="font-mono text-[10px] text-ink-muted truncate">{soc.handle || soc.platform}</p>
                                            </div>
                                        </div>
                                        <ExternalLink className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                                    </a>
                                ))}
                            </div>
                        </BrutalCard>

                        <BrutalCard className="p-6 bg-surface-alt space-y-3">
                            <h3 className="font-display font-bold text-base text-ink">
                                {isId ? 'Pintasan WhatsApp Cepat' : 'Fast WhatsApp Shortcuts'}
                            </h3>
                            <div className="flex flex-wrap gap-2">
                                <a
                                    href="/social/whatsapp/go?intent=recruiter"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs"
                                >
                                    <BrandIcon slug="whatsapp" className="w-4 h-4" />
                                    <span>{isId ? 'Chat HRD / Recruiter' : 'Recruiter Inquiry'}</span>
                                </a>
                                <a
                                    href="/social/whatsapp/go?intent=client"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs"
                                >
                                    <BrandIcon slug="whatsapp" className="w-4 h-4" />
                                    <span>{isId ? 'Konsultasi Proyek' : 'Project Consultation'}</span>
                                </a>
                            </div>
                        </BrutalCard>
                    </div>
                </div>
            </div>
        </PublicLayout>
    );
}
