import React, { useEffect, useRef, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import {
    Bot,
    Clock,
    ExternalLink,
    Loader2,
    MessageSquare,
    Send,
    ShieldAlert,
    Sparkles,
    ThumbsDown,
    ThumbsUp,
    X,
} from 'lucide-react';
import type { SharedPageProps } from '@/types';
import { ChatbotTypingSkeleton } from '@/components/BrutalSkeleton';
import { ChatRichText } from '@/components/ChatRichText';

interface Citation {
    title: string;
    category: string;
    url?: string | null;
    score?: number;
}

interface ChatItem {
    id: string;
    message_id?: number;
    role: 'user' | 'assistant';
    content: string;
    citations?: Citation[];
    guardrail_triggered?: boolean;
    feedback?: 'up' | 'down' | null;
}

interface QuotaState {
    unlimited: boolean;
    allowed: boolean;
    max_questions: number;
    questions_used: number;
    remaining: number;
    cooldown_minutes: number;
    cooldown_remaining_seconds: number;
}

function formatCountdown(totalSec: number): string {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function ChatbotWidget() {
    const { chatbot, locale } = usePage<SharedPageProps>().props;
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [streaming, setStreaming] = useState(false);
    const [sessionToken, setSessionToken] = useState<string | null>(null);
    const [feedbackOpenId, setFeedbackOpenId] = useState<number | null>(null);
    const [feedbackReason, setFeedbackReason] = useState('');
    const [quota, setQuota] = useState<QuotaState>({
        unlimited: chatbot.admin_unlimited,
        allowed: true,
        max_questions: chatbot.max_questions,
        questions_used: 0,
        remaining: chatbot.max_questions,
        cooldown_minutes: chatbot.cooldown_minutes,
        cooldown_remaining_seconds: 0,
    });
    const [messages, setMessages] = useState<ChatItem[]>([
        {
            id: 'welcome',
            role: 'assistant',
            content: locale === 'id' ? chatbot.welcome_id : chatbot.welcome_en,
        },
    ]);

    const scrollRef = useRef<HTMLDivElement | null>(null);
    const inFlightRef = useRef(false);

    useEffect(() => {
        if (!open) return;
        fetch('/api/chatbot/status', { headers: { Accept: 'application/json' } })
            .then((r) => r.json())
            .then((d) => {
                if (d.quota) setQuota(d.quota);
            })
            .catch(() => {});
    }, [open]);

    // Live countdown tick every second when IP quota cooldown is active
    useEffect(() => {
        if (quota.unlimited || quota.cooldown_remaining_seconds <= 0) return;
        const timer = window.setInterval(() => {
            setQuota((prev) => {
                const next = Math.max(0, prev.cooldown_remaining_seconds - 1);
                return {
                    ...prev,
                    cooldown_remaining_seconds: next,
                    allowed: next === 0 ? true : prev.allowed,
                    remaining: next === 0 ? prev.max_questions : prev.remaining,
                };
            });
        }, 1000);
        return () => window.clearInterval(timer);
    }, [quota.unlimited, quota.cooldown_remaining_seconds]);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, open]);

    if (!chatbot.enabled && !chatbot.admin_unlimited) return null;

    const sendQuestion = async (textOverride?: string) => {
        const question = (textOverride ?? input).trim();
        if (!question || streaming || inFlightRef.current) return;
        if (!quota.unlimited && !quota.allowed) return;

        inFlightRef.current = true;
        setInput('');
        const userId = `u-${Date.now()}`;
        const botId = `a-${Date.now()}`;
        setMessages((prev) => [
            ...prev,
            { id: userId, role: 'user', content: question },
            { id: botId, role: 'assistant', content: '' },
        ]);
        setStreaming(true);

        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

        try {
            const resp = await fetch('/api/chatbot/stream', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrf,
                    Accept: 'text/event-stream',
                },
                body: JSON.stringify({
                    message: question,
                    session_token: sessionToken,
                }),
            });

            if (resp.status === 429) {
                const err = await resp.json().catch(() => ({}));
                if (err.quota) setQuota(err.quota);
                setMessages((prev) =>
                    prev.map((m) =>
                        m.id === botId
                            ? {
                                  ...m,
                                  content:
                                      err.message ||
                                      (locale === 'id'
                                          ? 'Batas pertanyaan tercapai. Silakan tunggu hingga cooldown berakhir.'
                                          : 'Question limit reached. Please wait for the cooldown timer to finish.'),
                              }
                            : m,
                    ),
                );
                return;
            }

            if (!resp.ok || !resp.body) {
                throw new Error('Stream unavailable');
            }

            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });

                const blocks = buffer.split('\n\n');
                buffer = blocks.pop() || '';

                for (const block of blocks) {
                    const lines = block.split('\n');
                    let eventName = 'message';
                    let dataStr = '';
                    for (const line of lines) {
                        if (line.startsWith('event:')) eventName = line.slice(6).trim();
                        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
                    }
                    if (!dataStr) continue;
                    try {
                        const payload = JSON.parse(dataStr);
                        if (eventName === 'quota' && payload.quota) {
                            setQuota(payload.quota);
                        } else if (eventName === 'token' && payload.delta) {
                            setMessages((prev) =>
                                prev.map((m) => (m.id === botId ? { ...m, content: m.content + payload.delta } : m)),
                            );
                        } else if (eventName === 'done') {
                            if (payload.session_token) setSessionToken(payload.session_token);
                            if (payload.quota) setQuota(payload.quota);
                            setMessages((prev) =>
                                prev.map((m) =>
                                    m.id === botId
                                        ? {
                                              ...m,
                                              message_id: payload.message_id,
                                              citations: payload.citations || [],
                                              guardrail_triggered: Boolean(payload.guardrail_triggered),
                                          }
                                        : m,
                                ),
                            );
                        }
                    } catch {
                        // Ignore partial JSON frames
                    }
                }
            }
        } catch {
            setMessages((prev) =>
                prev.map((m) =>
                    m.id === botId
                        ? {
                              ...m,
                              content:
                                  locale === 'id'
                                      ? 'Koneksi sementara terputus. Silakan coba kirim ulang pertanyaan Anda.'
                                      : 'Connection interrupted. Please try sending your question again.',
                          }
                        : m,
                ),
            );
        } finally {
            inFlightRef.current = false;
            setStreaming(false);
        }
    };

    const submitFeedback = async (messageId: number, feedback: 'up' | 'down', reason?: string) => {
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        setMessages((prev) => prev.map((m) => (m.message_id === messageId ? { ...m, feedback } : m)));
        setFeedbackOpenId(null);
        setFeedbackReason('');

        await fetch('/api/chatbot/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf, Accept: 'application/json' },
            body: JSON.stringify({
                message_id: messageId,
                session_token: sessionToken || '',
                feedback,
                reason,
            }),
        }).catch(() => {});
    };

    const suggestions = locale === 'id' ? chatbot.suggested_id : chatbot.suggested_en;

    return (
        <div className="fixed bottom-5 right-5 z-40 no-print">
            {!open ? (
                <button
                    type="button"
                    onClick={() => setOpen(true)}
                    className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-4 py-3 text-sm"
                    aria-label={`${chatbot.bot_name} — ${locale === 'id' ? 'Buka Asisten AI Portofolio' : 'Open AI Portfolio Assistant'}`}
                >
                    <Bot className="w-5 h-5" />
                    <span className="hidden sm:inline">{chatbot.bot_name}</span>
                    <Sparkles className="w-4 h-4" />
                </button>
            ) : (
                <div className="brutal-card w-[calc(100vw-2.5rem)] sm:w-[410px] h-[560px] max-h-[82vh] flex flex-col overflow-hidden">
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 px-4 py-3 bg-brand-blue text-white border-b-2 border-border-hard">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="p-1.5 bg-white text-brand-blue border-2 border-slate-950">
                                <Bot className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <h3 className="font-display font-bold text-sm leading-tight truncate">
                                    {chatbot.bot_name}
                                </h3>
                                <p className="text-[11px] font-mono text-blue-100">
                                    {quota.unlimited
                                        ? 'ADMIN MODE: UNLIMITED'
                                        : locale === 'id'
                                          ? `RAG AI | Sisa ${quota.remaining}/${quota.max_questions} tanya`
                                          : `RAG AI | ${quota.remaining}/${quota.max_questions} questions left`}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            className="brutal-btn bg-red-600 hover:bg-red-700 text-white p-1.5"
                            aria-label="Close AI Assistant"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Messages */}
                    <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-canvas">
                        {messages.map((m) => (
                            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                                <div
                                    className={`max-w-[88%] px-3.5 py-2.5 text-sm leading-relaxed border-2 border-border-hard ${
                                        m.role === 'user'
                                            ? 'bg-brand-blue text-white font-medium'
                                            : 'bg-surface text-ink'
                                    }`}
                                >
                                    {m.guardrail_triggered && (
                                        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 mb-1.5 pb-1 border-b border-border-hard/30">
                                            <ShieldAlert className="w-3.5 h-3.5" />
                                            <span>SCOPE GUARDRAIL ACTIVE</span>
                                        </div>
                                    )}
                                    {m.role === 'user' ? (
                                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                                    ) : m.content ? (
                                        <ChatRichText content={m.content} />
                                    ) : (
                                        <ChatbotTypingSkeleton
                                            label={locale === 'id' ? 'Mencari di Knowledge Base RAG...' : 'Searching RAG Knowledge Base...'}
                                        />
                                    )}

                                    {m.citations && m.citations.length > 0 && (
                                        <div className="mt-2.5 pt-2 border-t border-border-hard/30 flex flex-wrap gap-1.5">
                                            {m.citations.map((c, idx) =>
                                                c.url ? (
                                                    <Link
                                                        key={idx}
                                                        href={c.url}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-bold bg-brand-tint text-brand-blue dark:text-sky-200 border border-border-hard hover:underline"
                                                    >
                                                        <span>{c.title}</span>
                                                        <ExternalLink className="w-3 h-3" />
                                                    </Link>
                                                ) : (
                                                    <span
                                                        key={idx}
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono bg-surface-alt border border-border-hard"
                                                    >
                                                        {c.title}
                                                    </span>
                                                ),
                                            )}
                                        </div>
                                    )}

                                    {m.role === 'assistant' && m.message_id && (
                                        <div className="mt-2 pt-1.5 border-t border-border-hard/20 flex items-center justify-between gap-2">
                                            <span className="text-[10px] font-mono text-ink-muted">
                                                {locale === 'id' ? 'Apakah membantu?' : 'Was this helpful?'}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => submitFeedback(m.message_id!, 'up')}
                                                    className={`p-1 border border-border-hard cursor-pointer ${
                                                        m.feedback === 'up' ? 'bg-emerald-600 text-white' : 'bg-surface hover:bg-brand-tint'
                                                    }`}
                                                    aria-label="Helpful"
                                                >
                                                    <ThumbsUp className="w-3 h-3" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFeedbackOpenId(m.message_id!);
                                                        submitFeedback(m.message_id!, 'down');
                                                    }}
                                                    className={`p-1 border border-border-hard cursor-pointer ${
                                                        m.feedback === 'down' ? 'bg-red-600 text-white' : 'bg-surface hover:bg-red-100'
                                                    }`}
                                                    aria-label="Not helpful"
                                                >
                                                    <ThumbsDown className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                        {messages.length === 1 && suggestions.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                                <p className="text-[11px] font-mono font-bold uppercase text-ink-muted">
                                    {locale === 'id' ? 'Contoh Pertanyaan' : 'Suggested Questions'}
                                </p>
                                {suggestions.map((s, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        disabled={streaming}
                                        onClick={() => sendQuestion(s)}
                                        className="w-full text-left px-3 py-2 text-xs font-semibold border-2 border-border-hard bg-surface hover:bg-brand-tint flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        <MessageSquare className="w-3.5 h-3.5 text-brand-blue shrink-0" />
                                        <span>{s}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Cooldown Banner if IP Quota Exhausted */}
                    {!quota.unlimited && !quota.allowed && (
                        <div className="px-3.5 py-2.5 bg-amber-100 dark:bg-amber-950/80 border-t-2 border-border-hard text-xs">
                            <div className="flex items-center justify-between gap-2 font-mono font-bold text-amber-900 dark:text-amber-200">
                                <span className="inline-flex items-center gap-1.5">
                                    <Clock className="w-4 h-4" />
                                    {locale === 'id' ? 'Cooldown Aktif:' : 'Cooldown Active:'}
                                </span>
                                <span className="px-2 py-0.5 bg-slate-950 text-amber-300">
                                    {formatCountdown(quota.cooldown_remaining_seconds)}
                                </span>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                                <span className="text-slate-800 dark:text-slate-200">
                                    {locale === 'id' ? 'Butuh diskusi cepat?' : 'Need direct discussion?'}
                                </span>
                                <Link href="/contact" className="font-bold text-brand-blue underline">
                                    {locale === 'id' ? 'Hubungi Anggi' : 'Contact Anggi'}
                                </Link>
                            </div>
                        </div>
                    )}

                    {/* Optional negative feedback reason input */}
                    {feedbackOpenId && (
                        <div className="px-3 py-2 bg-surface-alt border-t-2 border-border-hard flex items-center gap-2">
                            <input
                                type="text"
                                value={feedbackReason}
                                onChange={(e) => setFeedbackReason(e.target.value)}
                                placeholder={locale === 'id' ? 'Alasan singkat (opsional)...' : 'Brief reason (optional)...'}
                                className="brutal-input py-1 text-xs"
                            />
                            <button
                                type="button"
                                onClick={() => submitFeedback(feedbackOpenId, 'down', feedbackReason)}
                                className="brutal-btn bg-brand-blue text-white px-2.5 py-1 text-xs"
                            >
                                Save
                            </button>
                        </div>
                    )}

                    {/* Active Thinking / Typing Lock Banner */}
                    {streaming && (
                        <div className="px-3.5 py-1.5 bg-brand-tint border-t-2 border-border-hard flex items-center gap-2 text-[11px] font-mono font-bold text-brand-blue dark:text-sky-200">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span>
                                {locale === 'id'
                                    ? 'AI sedang berpikir & mengetik — tunggu selesai sebelum mengirim pesan lagi...'
                                    : 'AI is thinking & typing — please wait before sending another message...'}
                            </span>
                        </div>
                    )}

                    {/* Input */}
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (streaming || inFlightRef.current) return;
                            sendQuestion();
                        }}
                        className="p-3 bg-surface border-t-2 border-border-hard flex items-center gap-2"
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => {
                                if (!streaming) setInput(e.target.value);
                            }}
                            disabled={streaming || (!quota.unlimited && !quota.allowed)}
                            readOnly={streaming}
                            placeholder={
                                streaming
                                    ? locale === 'id'
                                        ? 'Sedang memproses jawaban RAG...'
                                        : 'Generating RAG response...'
                                    : locale === 'id'
                                      ? 'Tanya tentang proyek, pengalaman, CV...'
                                      : 'Ask about projects, experience, resume...'
                            }
                            className="brutal-input py-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                        <button
                            type="submit"
                            disabled={streaming || !input.trim() || (!quota.unlimited && !quota.allowed)}
                            className="brutal-btn bg-brand-blue text-white p-2.5 shrink-0 disabled:opacity-50"
                            aria-label="Send message"
                        >
                            {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}
