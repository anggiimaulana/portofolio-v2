import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { Globe, KeyRound, Loader2, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { BrutalBadge, BrutalModal } from '@/components/BrutalUi';
import type { BlogCrawlLog, BlogKeyword } from '@/types';

interface StrategyAndAnalyzerModalProps {
    open: boolean;
    onClose: () => void;
    adminPrefix: string;
    keywords: BlogKeyword[];
    crawlLogs: BlogCrawlLog[];
}

export function StrategyAndAnalyzerModal({
    open,
    onClose,
    adminPrefix,
    keywords,
    crawlLogs,
}: StrategyAndAnalyzerModalProps) {
    const [tab, setTab] = useState<'keywords' | 'analyzer'>('keywords');
    const [suggestTopic, setSuggestTopic] = useState('');
    const [suggestLoading, setSuggestLoading] = useState(false);

    const [targetUrl, setTargetUrl] = useState('');
    const [saveToKb, setSaveToKb] = useState(true);
    const [metaResult, setMetaResult] = useState<Record<string, unknown> | null>(null);
    const [crawlLoading, setCrawlLoading] = useState(false);
    const [analyzerMsg, setAnalyzerMsg] = useState<string | null>(null);

    const kwForm = useForm({
        keyword: '',
        funnel: 'tofu',
        sector: 'general',
        search_volume: 0,
    });

    const csrf = () => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

    const addKeyword = (e: React.FormEvent) => {
        e.preventDefault();
        kwForm.post(`/${adminPrefix}/blog/keywords`, {
            preserveScroll: true,
            onSuccess: () => kwForm.reset('keyword'),
        });
    };

    const runSuggest = async () => {
        if (!suggestTopic.trim()) return;
        setSuggestLoading(true);
        try {
            const resp = await fetch(`/${adminPrefix}/blog/keywords/suggest`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({ topic: suggestTopic.trim(), sector: 'general', count: 6 }),
            });
            if (resp.ok) {
                router.reload({ only: ['keywords'] });
            }
        } finally {
            setSuggestLoading(false);
        }
    };

    const uploadCsv = (file: File) => {
        const fd = new FormData();
        fd.append('file', file);
        router.post(`/${adminPrefix}/blog/keywords/import`, fd, { forceFormData: true, preserveScroll: true });
    };

    const runFetchMeta = async () => {
        if (!targetUrl.trim()) return;
        setCrawlLoading(true);
        setAnalyzerMsg(null);
        try {
            const resp = await fetch(`/${adminPrefix}/blog/analyzer/meta`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({ url: targetUrl.trim() }),
            });
            const data = await resp.json();
            if (!resp.ok || !data.meta) {
                throw new Error(data.message || 'Gagal menganalisis URL.');
            }
            setMetaResult(data.meta);
        } catch (err) {
            setAnalyzerMsg(err instanceof Error ? err.message : 'Error.');
        } finally {
            setCrawlLoading(false);
        }
    };

    const runCrawlAndSummarize = async () => {
        if (!targetUrl.trim()) return;
        setCrawlLoading(true);
        setAnalyzerMsg(null);
        try {
            const resp = await fetch(`/${adminPrefix}/blog/analyzer/crawl`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({ url: targetUrl.trim(), save_to_kb: saveToKb }),
            });
            const data = await resp.json();
            if (!resp.ok) {
                throw new Error(data.log?.error_message || data.message || 'Crawl gagal.');
            }
            setAnalyzerMsg('Berhasil diringkas & dicatat ke Crawl Ledger.');
            router.reload({ only: ['crawlLogs'] });
        } catch (err) {
            setAnalyzerMsg(err instanceof Error ? err.message : 'Crawl gagal.');
        } finally {
            setCrawlLoading(false);
        }
    };

    return (
        <BrutalModal open={open} onClose={onClose} maxWidth="max-w-4xl" title="Content Strategy: Keyword Bank & Website Analyzer">
            <div className="space-y-4 text-xs">
                <div className="flex gap-2">
                    <button type="button" onClick={() => setTab('keywords')} className={`brutal-btn px-3 py-1.5 text-xs ${tab === 'keywords' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>
                        <KeyRound className="w-3.5 h-3.5" /> Bank Keyword ({keywords.length})
                    </button>
                    <button type="button" onClick={() => setTab('analyzer')} className={`brutal-btn px-3 py-1.5 text-xs ${tab === 'analyzer' ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}>
                        <Globe className="w-3.5 h-3.5" /> Website Analyzer &amp; Crawl Ledger ({crawlLogs.length})
                    </button>
                </div>

                {tab === 'keywords' ? (
                    <div className="space-y-3">
                        <form onSubmit={addKeyword} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 border-2 border-border-hard bg-surface-alt">
                            <input
                                className="sm:col-span-5 brutal-input text-xs"
                                placeholder="Tambah focus keyword baru..."
                                value={kwForm.data.keyword}
                                onChange={(e) => kwForm.setData('keyword', e.target.value)}
                                required
                            />
                            <select className="sm:col-span-3 brutal-input text-xs" value={kwForm.data.funnel} onChange={(e) => kwForm.setData('funnel', e.target.value)}>
                                <option value="tofu">TOFU</option>
                                <option value="mofu">MOFU</option>
                                <option value="bofu">BOFU</option>
                            </select>
                            <input
                                className="sm:col-span-2 brutal-input text-xs"
                                placeholder="Sektor"
                                value={kwForm.data.sector}
                                onChange={(e) => kwForm.setData('sector', e.target.value)}
                            />
                            <button type="submit" disabled={kwForm.processing} className="sm:col-span-2 brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                <Plus className="w-3.5 h-3.5" /> Simpan
                            </button>
                        </form>

                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 border-2 border-border-hard bg-surface">
                            <div className="flex flex-1 min-w-[220px] gap-2">
                                <input
                                    className="brutal-input text-xs"
                                    placeholder="Topik seed untuk Suggest Keywords TOFU/MOFU/BOFU..."
                                    value={suggestTopic}
                                    onChange={(e) => setSuggestTopic(e.target.value)}
                                />
                                <button type="button" onClick={runSuggest} disabled={suggestLoading} className="brutal-btn bg-amber-400 text-slate-950 px-3 py-1.5 text-xs shrink-0">
                                    {suggestLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                                    <span>Suggest</span>
                                </button>
                            </div>
                            <label className="brutal-btn bg-surface-alt text-ink px-3 py-1.5 text-xs cursor-pointer">
                                <Upload className="w-3.5 h-3.5 text-brand-blue" />
                                <span>Import CSV</span>
                                <input type="file" accept=".csv,.txt" className="hidden" onChange={(e) => { if (e.target.files?.[0]) uploadCsv(e.target.files[0]); }} />
                            </label>
                        </div>

                        <div className="max-h-64 overflow-y-auto space-y-1.5">
                            {keywords.map((kw) => (
                                <div key={kw.id} className="p-2 border-2 border-border-hard bg-surface flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <span className="font-bold">{kw.keyword}</span>
                                        <span className="ml-2 font-mono text-[10px] text-ink-muted">
                                            [{kw.sector}] · {kw.source} · dipakai {kw.used_count}x
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <BrutalBadge variant={kw.funnel === 'bofu' ? 'warning' : kw.funnel === 'mofu' ? 'blue' : 'sky'}>
                                            {kw.funnel.toUpperCase()}
                                        </BrutalBadge>
                                        <button
                                            type="button"
                                            onClick={() => router.delete(`/${adminPrefix}/blog/keywords/${kw.id}`, { preserveScroll: true })}
                                            className="brutal-btn bg-red-700 text-white p-1"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="p-3 border-2 border-border-hard bg-surface-alt space-y-2">
                            <div className="flex flex-wrap gap-2">
                                <input
                                    className="brutal-input flex-1 font-mono text-xs"
                                    placeholder="https://example.com (SSRF-guarded metadata & crawl)"
                                    value={targetUrl}
                                    onChange={(e) => setTargetUrl(e.target.value)}
                                />
                                <button type="button" disabled={crawlLoading} onClick={runFetchMeta} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">
                                    {crawlLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Scan Meta'}
                                </button>
                                <button type="button" disabled={crawlLoading} onClick={runCrawlAndSummarize} className="brutal-btn bg-brand-blue text-white px-3 py-1.5 text-xs">
                                    Crawl &amp; Summarize
                                </button>
                            </div>
                            <label className="inline-flex items-center gap-2 font-mono font-bold">
                                <input type="checkbox" checked={saveToKb} onChange={(e) => setSaveToKb(e.target.checked)} className="accent-brand-blue" />
                                <span>Simpan ringkasan ke RAG Knowledge Base (Staging)</span>
                            </label>
                            {analyzerMsg && <p className="font-mono font-bold text-brand-blue">{analyzerMsg}</p>}
                        </div>

                        {metaResult && (
                            <div className="p-3 border-2 border-border-hard bg-surface space-y-1 font-mono text-[11px]">
                                <p><strong>Title:</strong> {String(metaResult.title || '-')}</p>
                                <p><strong>Lang:</strong> {String(metaResult.lang || '-')} | <strong>Generator:</strong> {String(metaResult.generator || '-')}</p>
                                <p><strong>Description:</strong> {String(metaResult.description || '-')}</p>
                                <p><strong>Headings (h1-h3):</strong> {Array.isArray(metaResult.headings) ? metaResult.headings.length : 0}</p>
                            </div>
                        )}

                        <div className="max-h-52 overflow-y-auto space-y-1.5">
                            {crawlLogs.map((log) => (
                                <div key={log.id} className="p-2 border-2 border-border-hard bg-surface text-[11px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <strong className="truncate">{log.title || log.url}</strong>
                                        <BrutalBadge variant={log.status === 'ok' ? 'success' : 'danger'}>{log.status}</BrutalBadge>
                                    </div>
                                    <p className="font-mono text-[10px] text-ink-muted truncate">{log.url}</p>
                                    {log.summary && <p className="mt-1 line-clamp-2 text-ink-muted">{log.summary}</p>}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </BrutalModal>
    );
}
