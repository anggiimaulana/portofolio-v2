import React, { useEffect, useMemo, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Check, Copy, ExternalLink, Globe, Link2, RotateCcw, Share2 } from 'lucide-react';
import { BrutalModal } from '@/components/BrutalUi';
import { BrandIcon } from '@/lib/icons';
import type { SharedPageProps } from '@/types';

export type ShareEntityType = 'blog' | 'project' | 'certification' | 'resume' | 'page';

export interface ShareActionProps {
    type: ShareEntityType;
    titleEn: string;
    titleId?: string | null;
    summaryEn?: string | null;
    summaryId?: string | null;
    author?: string | null;
    issuer?: string | null;
    tags?: string[];
    urlPath?: string;
    buttonLabel?: string;
    buttonClassName?: string;
}

function stripRichSyntax(raw: string): string {
    return raw
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/<\/?u>/gi, '')
        .replace(/==([^=]+)==/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/~~([^~]+)~~/g, '$1')
        .replace(/\*([^*\n]+)\*/g, '$1')
        .replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,!?;:])/g, '$1$2')
        .replace(/\s+/g, ' ')
        .trim();
}

function truncateClean(text: string, maxLen: number): string {
    if (text.length <= maxLen) return text;
    const sliced = text.slice(0, maxLen).replace(/\s+\S*$/, '').trim();
    return `${sliced || text.slice(0, maxLen).trim()}...`;
}

function normalizeHashtag(tag: string): string {
    const clean = tag.replace(/[^a-zA-Z0-9]/g, '');
    return clean ? `#${clean}` : '';
}

export function ShareAction({
    type,
    titleEn,
    titleId,
    summaryEn,
    summaryId,
    author = 'Anggi Maulana',
    issuer,
    tags = [],
    urlPath,
    buttonLabel,
    buttonClassName = 'brutal-btn bg-surface text-ink px-3.5 py-2 text-xs',
}: ShareActionProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const ownerName = author || site?.profile?.full_name || 'Anggi Maulana';

    const [open, setOpen] = useState(false);
    const [shareLang, setShareLang] = useState<'id' | 'en'>(isId ? 'id' : 'en');
    const [customCaption, setCustomCaption] = useState('');
    const [feedback, setFeedback] = useState<string | null>(null);
    const [copiedMode, setCopiedMode] = useState<'none' | 'all' | 'url' | 'ig' | 'linkedin'>('none');

    useEffect(() => {
        setShareLang(locale === 'id' ? 'id' : 'en');
    }, [locale]);

    const shareUrl = useMemo(() => {
        if (typeof window === 'undefined') {
            return `https://anggimaulana.my.id${urlPath || ''}?lang=${shareLang}`;
        }
        try {
            const base = urlPath ? new URL(urlPath, window.location.origin) : new URL(window.location.href);
            base.searchParams.set('lang', shareLang);
            return base.toString();
        } catch {
            return window.location.href;
        }
    }, [urlPath, shareLang, open]);

    const shareTitle = useMemo(() => {
        return shareLang === 'id' ? (titleId || titleEn).trim() : (titleEn || titleId || '').trim();
    }, [shareLang, titleEn, titleId]);

    const autoCaption = useMemo(() => {
        const langId = shareLang === 'id';
        const rawSummary = langId ? summaryId || summaryEn || '' : summaryEn || summaryId || '';
        const cleanSummary = truncateClean(stripRichSyntax(rawSummary), 150);

        const cleanTags = tags
            .map((t) => normalizeHashtag(t))
            .filter(Boolean)
            .slice(0, 4);
        const hashtagLine = cleanTags.length > 0 ? cleanTags.join(' ') : '';

        if (type === 'blog') {
            const lines = langId
                ? [
                      `Rekomendasi bacaan menarik: "${shareTitle}"`,
                      cleanSummary,
                      `Ditulis oleh ${ownerName}. Baca artikel selengkapnya di sini:`,
                  ]
                : [
                      `Worth a read: "${shareTitle}"`,
                      cleanSummary,
                      `Written by ${ownerName}. Read the full article here:`,
                  ];
            if (hashtagLine) lines.push(hashtagLine);
            return lines.filter(Boolean).join('\n\n');
        }

        if (type === 'project') {
            const stackText = tags.slice(0, 5).join(', ');
            const lines = langId
                ? [
                      `Cek studi kasus proyek "${shareTitle}" oleh ${ownerName}!`,
                      cleanSummary,
                      stackText ? `Tech Stack: ${stackText}` : '',
                      'Lihat detail arsitektur & hasilnya di sini:',
                  ]
                : [
                      `Check out this project case study: "${shareTitle}" by ${ownerName}!`,
                      cleanSummary,
                      stackText ? `Tech Stack: ${stackText}` : '',
                      'Explore the architecture & results here:',
                  ];
            return lines.filter(Boolean).join('\n\n');
        }

        if (type === 'certification') {
            const lines = langId
                ? [
                      `Sertifikasi terverifikasi: "${shareTitle}"${issuer ? ` dari ${issuer}` : ''} — ${ownerName}.`,
                      cleanSummary,
                      'Lihat kredensial & verifikasi resminya di sini:',
                  ]
                : [
                      `Verified certification: "${shareTitle}"${issuer ? ` by ${issuer}` : ''} — ${ownerName}.`,
                      cleanSummary,
                      'Inspect the verified credential here:',
                  ];
            return lines.filter(Boolean).join('\n\n');
        }

        if (type === 'resume') {
            const lines = langId
                ? [
                      `Resume Interaktif (ATS) & CV PDF Resmi ${ownerName}.`,
                      cleanSummary,
                      'Lihat ringkasan pengalaman atau unduh CV lengkapnya di sini:',
                  ]
                : [
                      `Interactive ATS Resume & Official PDF CV of ${ownerName}.`,
                      cleanSummary,
                      'Explore experience highlights or download the full CV here:',
                  ];
            return lines.filter(Boolean).join('\n\n');
        }

        const lines = langId
            ? [`Lihat "${shareTitle}" di portofolio ${ownerName}:`, cleanSummary]
            : [`Explore "${shareTitle}" on ${ownerName}'s portfolio:`, cleanSummary];
        return lines.filter(Boolean).join('\n\n');
    }, [type, shareLang, shareTitle, summaryEn, summaryId, ownerName, issuer, tags]);

    useEffect(() => {
        setCustomCaption(autoCaption);
    }, [autoCaption]);

    const activeCaption = customCaption.trim() || autoCaption;
    const fullMessageWithUrl = `${activeCaption}\n${shareUrl}`;

    const flashFeedback = (msg: string, mode: 'none' | 'all' | 'url' | 'ig' | 'linkedin') => {
        setFeedback(msg);
        setCopiedMode(mode);
        window.setTimeout(() => {
            setCopiedMode('none');
        }, 2500);
    };

    const copyText = async (text: string, msg: string, mode: 'all' | 'url' | 'ig' | 'linkedin') => {
        try {
            await navigator.clipboard.writeText(text);
            flashFeedback(msg, mode);
        } catch {
            // Fallback textarea copy for older/non-HTTPS contexts
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            flashFeedback(msg, mode);
        }
    };

    const openPopup = (href: string) => {
        window.open(href, '_blank', 'noopener,noreferrer');
    };

    const shareWhatsApp = () => {
        openPopup(`https://wa.me/?text=${encodeURIComponent(fullMessageWithUrl)}`);
    };

    const shareX = () => {
        const xText = truncateClean(activeCaption.replace(/\n+/g, ' '), 220);
        openPopup(
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(shareUrl)}`,
        );
    };

    const shareThreads = () => {
        openPopup(`https://www.threads.net/intent/post?text=${encodeURIComponent(fullMessageWithUrl)}`);
    };

    const shareInstagram = async () => {
        await copyText(
            fullMessageWithUrl,
            isId
                ? 'Caption & link sudah disalin! Tempel langsung ke Instagram Story Link, DM, atau Caption Post.'
                : 'Caption & link copied! Paste directly into Instagram Story Link, DM, or Post Caption.',
            'ig',
        );
    };

    const shareLinkedIn = async () => {
        await copyText(
            fullMessageWithUrl,
            isId
                ? 'Caption disalin & membuka LinkedIn Share — tinggal tempel teksnya di kolom post.'
                : 'Caption copied & opening LinkedIn Share — paste the caption directly into your post.',
            'linkedin',
        );
        openPopup(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`);
    };

    const shareTelegram = () => {
        openPopup(
            `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(activeCaption)}`,
        );
    };

    const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const shareNative = async () => {
        if (!canNativeShare) return;
        try {
            await navigator.share({
                title: shareTitle,
                text: activeCaption,
                url: shareUrl,
            });
        } catch {
            // User cancelled native share sheet
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => {
                    setFeedback(null);
                    setOpen(true);
                }}
                className={buttonClassName}
            >
                <Share2 className="w-4 h-4 text-brand-blue" />
                <span>{buttonLabel || (isId ? 'Bagikan' : 'Share')}</span>
            </button>

            <BrutalModal
                open={open}
                onClose={() => setOpen(false)}
                locale={locale}
                title={isId ? 'Bagikan ke Media Sosial' : 'Share to Social Media'}
                maxWidth="max-w-xl"
            >
                <div className="space-y-4">
                    {/* Share Language Switcher */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-border-hard">
                        <div className="flex items-center gap-2 text-xs font-mono font-bold text-ink-muted">
                            <Globe className="w-4 h-4 text-brand-blue shrink-0" />
                            <span>{isId ? 'Bahasa Teks & Tautan:' : 'Share Language & Link:'}</span>
                        </div>
                        <div className="inline-flex border-2 border-border-hard bg-surface-alt overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setShareLang('id')}
                                className={`px-3 py-1 font-mono text-xs font-bold transition-colors ${
                                    shareLang === 'id' ? 'bg-brand-blue text-white' : 'text-ink hover:bg-surface'
                                }`}
                            >
                                Indonesia (ID)
                            </button>
                            <button
                                type="button"
                                onClick={() => setShareLang('en')}
                                className={`px-3 py-1 font-mono text-xs font-bold border-l-2 border-border-hard transition-colors ${
                                    shareLang === 'en' ? 'bg-brand-blue text-white' : 'text-ink hover:bg-surface'
                                }`}
                            >
                                English (EN)
                            </button>
                        </div>
                    </div>

                    {/* Editable Dynamic Caption Preview */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <label className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-blue">
                                {isId ? 'Pesan Bagikan Otomatis (Bisa Diedit)' : 'Auto-Generated Share Message (Editable)'}
                            </label>
                            {customCaption !== autoCaption && (
                                <button
                                    type="button"
                                    onClick={() => setCustomCaption(autoCaption)}
                                    className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-ink-muted hover:text-brand-blue"
                                >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>{isId ? 'Reset Teks' : 'Reset'}</span>
                                </button>
                            )}
                        </div>
                        <textarea
                            rows={4}
                            value={customCaption}
                            onChange={(e) => setCustomCaption(e.target.value)}
                            placeholder={
                                isId
                                    ? 'Tulis atau sesuaikan kata-kata untuk dibagikan...'
                                    : 'Write or customize your share message...'
                            }
                            className="brutal-input text-xs leading-relaxed"
                        />
                        <div className="flex items-center gap-2 px-2.5 py-1.5 bg-surface-alt border-2 border-border-hard font-mono text-[11px] text-ink-muted truncate">
                            <Link2 className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                            <span className="truncate">{shareUrl}</span>
                        </div>
                    </div>

                    {/* Social Platforms Grid */}
                    <div className="space-y-2">
                        <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            {isId ? 'Pilih Platform' : 'Choose Platform'}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            <button
                                type="button"
                                onClick={shareWhatsApp}
                                className="brutal-btn bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="whatsapp" className="w-4 h-4 shrink-0" />
                                <span>WhatsApp</span>
                            </button>

                            <button
                                type="button"
                                onClick={shareInstagram}
                                className="brutal-btn bg-pink-600 hover:bg-pink-700 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="instagram" className="w-4 h-4 shrink-0" />
                                <span>{copiedMode === 'ig' ? (isId ? 'Tersalin!' : 'Copied!') : 'Instagram'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={shareThreads}
                                className="brutal-btn bg-slate-900 hover:bg-slate-800 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="threads" className="w-4 h-4 shrink-0" />
                                <span>Threads</span>
                            </button>

                            <button
                                type="button"
                                onClick={shareX}
                                className="brutal-btn bg-slate-950 hover:bg-slate-800 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="x" className="w-4 h-4 shrink-0" />
                                <span>X (Twitter)</span>
                            </button>

                            <button
                                type="button"
                                onClick={shareLinkedIn}
                                className="brutal-btn bg-sky-700 hover:bg-sky-800 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="linkedin" className="w-4 h-4 shrink-0" />
                                <span>LinkedIn</span>
                            </button>

                            <button
                                type="button"
                                onClick={shareTelegram}
                                className="brutal-btn bg-sky-500 hover:bg-sky-600 text-white px-3 py-2.5 text-xs justify-start"
                            >
                                <BrandIcon slug="telegram" className="w-4 h-4 shrink-0" />
                                <span>Telegram</span>
                            </button>
                        </div>
                    </div>

                    {/* Inline Feedback Banner (e.g., Instagram copy + direct open link) */}
                    {feedback && (
                        <div className="p-3 border-2 border-border-hard bg-brand-tint text-xs font-medium text-ink flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold text-brand-blue">
                                <Check className="w-4 h-4 shrink-0" />
                                <span>{feedback}</span>
                            </span>
                            {copiedMode === 'ig' && (
                                <a
                                    href="https://www.instagram.com/"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]"
                                >
                                    <span>{isId ? 'Buka Instagram' : 'Open Instagram'}</span>
                                    <ExternalLink className="w-3 h-3" />
                                </a>
                            )}
                        </div>
                    )}

                    {/* Copy Actions & Native OS Share */}
                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t-2 border-border-hard">
                        <button
                            type="button"
                            onClick={() =>
                                copyText(
                                    fullMessageWithUrl,
                                    isId ? 'Teks pesan + link berhasil disalin!' : 'Full caption + link copied!',
                                    'all',
                                )
                            }
                            className="brutal-btn bg-brand-blue text-white px-3.5 py-2 text-xs flex-1"
                        >
                            {copiedMode === 'all' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                            <span>
                                {copiedMode === 'all'
                                    ? isId
                                        ? 'Teks & Link Tersalin'
                                        : 'Caption & Link Copied'
                                    : isId
                                      ? 'Salin Teks + Link'
                                      : 'Copy Text + Link'}
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() =>
                                copyText(
                                    shareUrl,
                                    isId ? 'Tautan URL berhasil disalin!' : 'Link URL copied!',
                                    'url',
                                )
                            }
                            className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs"
                        >
                            {copiedMode === 'url' ? <Check className="w-4 h-4 text-emerald-600" /> : <Link2 className="w-4 h-4 text-brand-blue" />}
                            <span>{copiedMode === 'url' ? (isId ? 'Tersalin' : 'Copied') : isId ? 'Salin Link' : 'Copy Link'}</span>
                        </button>

                        {canNativeShare && (
                            <button
                                type="button"
                                onClick={shareNative}
                                className="brutal-btn bg-surface-alt text-ink px-3.5 py-2 text-xs"
                            >
                                <Share2 className="w-4 h-4 text-brand-blue" />
                                <span>{isId ? 'Lainnya' : 'More'}</span>
                            </button>
                        )}
                    </div>
                </div>
            </BrutalModal>
        </>
    );
}
