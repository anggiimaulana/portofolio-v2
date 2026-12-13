import React, { useState } from 'react';
import { router } from '@inertiajs/react';
import { AlertTriangle, CalendarClock, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { BrutalBadge, BrutalModal } from '@/components/BrutalUi';

interface PlanItem {
    seq: number;
    title: string;
    focus_keyword: string;
    slug: string;
    funnel: 'tofu' | 'mofu' | 'bofu';
    sector: string;
    scheduled_at_wib: string;
    scheduled_at_iso: string;
    cannibal_warning?: string | null;
}

interface BulkGenerateScheduleModalProps {
    open: boolean;
    onClose: () => void;
    adminPrefix: string;
    categories: { id: number; name_en: string }[];
    tonePresets: string[];
    gscConfigured: boolean;
}

export function BulkGenerateScheduleModal({
    open,
    onClose,
    adminPrefix,
    categories,
    tonePresets,
    gscConfigured,
}: BulkGenerateScheduleModalProps) {
    const [step, setStep] = useState<1 | 2>(1);
    const [quantity, setQuantity] = useState<5 | 10 | 15>(5);
    const [sourceMode, setSourceMode] = useState<'ai_mix' | 'sector' | 'gsc_keywords' | 'manual_list'>('ai_mix');
    const [funnel, setFunnel] = useState<'tofu' | 'mofu' | 'bofu'>('tofu');
    const [sector, setSector] = useState('general');
    const [tone, setTone] = useState(tonePresets[0] || 'profesional');
    const [cadence, setCadence] = useState<'daily' | '3x_week' | '2x_week'>('3x_week');
    const [publishTimeWib, setPublishTimeWib] = useState('08:30');
    const [targetWords, setTargetWords] = useState(900);
    const [categoryId, setCategoryId] = useState<number | string>(categories[0]?.id ?? '');
    const [contextMode, setContextMode] = useState<'projects' | 'knowledge_base' | 'manual' | 'crawl_url' | 'none'>('projects');
    const [contextText, setContextText] = useState('');
    const [crawlUrl, setCrawlUrl] = useState('');
    const [manualText, setManualText] = useState('');
    const [generateImage, setGenerateImage] = useState(true);
    const [composeImmediately, setComposeImmediately] = useState(false);

    const [items, setItems] = useState<PlanItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const csrf = () => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

    const runPreview = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            const manualTopics = manualText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 15);
            const qty = sourceMode === 'manual_list' ? Math.max(1, Math.min(15, manualTopics.length || 1)) : quantity;

            const resp = await fetch(`/${adminPrefix}/blog/batches/preview`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({
                    quantity: qty,
                    source_mode: sourceMode,
                    funnel,
                    sector,
                    cadence,
                    publish_time_wib: publishTimeWib,
                    start_date: 'auto',
                    manual_topics: manualTopics,
                }),
            });
            const data = await resp.json();
            if (!resp.ok || !data?.items) {
                throw new Error(data?.message || 'Gagal menyusun rencana jadwal batch.');
            }
            setItems(data.items);
            setStep(2);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Preview gagal.');
        } finally {
            setLoading(false);
        }
    };

    const commitBatch = async () => {
        if (items.length === 0) return;
        setError(null);
        setLoading(true);
        try {
            const resp = await fetch(`/${adminPrefix}/blog/batches`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf(), Accept: 'application/json' },
                body: JSON.stringify({
                    source_mode: sourceMode,
                    funnel,
                    sector,
                    tone,
                    language: 'en',
                    target_words: targetWords,
                    cadence,
                    publish_time_wib: publishTimeWib,
                    start_date: 'auto',
                    category_id: categoryId || null,
                    context_mode: contextMode,
                    context_text: contextText,
                    crawl_url: crawlUrl || null,
                    generate_image: generateImage,
                    compose_immediately: composeImmediately,
                    items: items.map((it) => ({
                        ...it,
                        scheduled_at_iso: it.scheduled_at_wib
                            ? `${it.scheduled_at_wib.slice(0, 16)}:00+07:00`
                            : it.scheduled_at_iso,
                    })),
                }),
            });
            const data = await resp.json();
            if (!resp.ok) {
                throw new Error(data?.message || 'Gagal menyimpan batch jadwal.');
            }
            setStep(1);
            setItems([]);
            onClose();
            router.reload();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Gagal commit batch.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <BrutalModal
            open={open}
            onClose={onClose}
            maxWidth="max-w-4xl"
            title={step === 1 ? 'Drip Scheduler & Batch Generator (Step 1/2)' : `Tinjau & Edit Jadwal WIB (Step 2/2 — ${items.length} Artikel)`}
        >
            {step === 1 ? (
                <form onSubmit={runPreview} className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Kuantitas Batch</label>
                            <div className="flex gap-1.5">
                                {([5, 10, 15] as const).map((q) => (
                                    <button
                                        key={q}
                                        type="button"
                                        onClick={() => setQuantity(q)}
                                        className={`brutal-btn flex-1 py-1.5 text-xs ${quantity === q ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                                    >
                                        {q}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Stage Funnel</label>
                            <select className="brutal-input text-xs" value={funnel} onChange={(e) => setFunnel(e.target.value as 'tofu' | 'mofu' | 'bofu')}>
                                <option value="tofu">TOFU (Edukasi, min 800w)</option>
                                <option value="mofu">MOFU (Komparasi, min 1200w)</option>
                                <option value="bofu">BOFU (Konversi, min 1500w)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Sumber Topik</label>
                            <select className="brutal-input text-xs" value={sourceMode} onChange={(e) => setSourceMode(e.target.value as typeof sourceMode)}>
                                <option value="ai_mix">AI Mix (Lintas Sektor)</option>
                                <option value="sector">Fokus 1 Sektor</option>
                                <option value="gsc_keywords">GSC Opportunity Keywords {gscConfigured ? '(Aktif)' : '(Fallback Bank)'}</option>
                                <option value="manual_list">Manual List (1 baris = 1 topik)</option>
                            </select>
                        </div>
                    </div>

                    {sourceMode === 'manual_list' && (
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Daftar Topik Manual (Maks 15 Baris)</label>
                            <textarea
                                rows={4}
                                className="brutal-input font-mono text-xs"
                                placeholder={"Hybrid RAG Architecture with Laravel\nZero-Downtime Vector Sync in MariaDB"}
                                value={manualText}
                                onChange={(e) => setManualText(e.target.value)}
                                required
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Pola Cadence</label>
                            <select className="brutal-input text-xs" value={cadence} onChange={(e) => setCadence(e.target.value as typeof cadence)}>
                                <option value="daily">Daily (Setiap Hari)</option>
                                <option value="3x_week">3x/Minggu (Sen/Rab/Jum)</option>
                                <option value="2x_week">2x/Minggu (Sel/Kam)</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Jam Tayang (WIB)</label>
                            <input type="time" className="brutal-input font-mono text-xs" value={publishTimeWib} onChange={(e) => setPublishTimeWib(e.target.value)} />
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Target Kata</label>
                            <select className="brutal-input text-xs" value={targetWords} onChange={(e) => setTargetWords(Number(e.target.value))}>
                                <option value={800}>800 kata</option>
                                <option value={1000}>1.000 kata</option>
                                <option value={1300}>1.300 kata</option>
                                <option value={1500}>1.500 kata</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Tone Preset</label>
                            <select className="brutal-input text-xs" value={tone} onChange={(e) => setTone(e.target.value)}>
                                {tonePresets.map((tp) => <option key={tp} value={tp}>{tp}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Kategori Default</label>
                            <select className="brutal-input text-xs" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                                {categories.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Sektor</label>
                            <select className="brutal-input text-xs" value={sector} onChange={(e) => setSector(e.target.value)}>
                                <option value="general">General Engineering</option>
                                <option value="ai_ml">AI / ML &amp; RAG</option>
                                <option value="services">Consulting &amp; Services</option>
                                <option value="retail">Retail &amp; SaaS</option>
                                <option value="healthcare">Healthcare Tech</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono font-bold uppercase mb-1">Context Grounding</label>
                            <select className="brutal-input text-xs" value={contextMode} onChange={(e) => setContextMode(e.target.value as typeof contextMode)}>
                                <option value="projects">Portfolio Projects</option>
                                <option value="knowledge_base">RAG Knowledge Base</option>
                                <option value="manual">Manual Context</option>
                                <option value="crawl_url">Crawl Target URL</option>
                                <option value="none">Tanpa Context</option>
                            </select>
                        </div>
                    </div>

                    {contextMode === 'manual' && (
                        <textarea rows={2} className="brutal-input text-xs" placeholder="Tulis konteks produk/keahlian bisnis..." value={contextText} onChange={(e) => setContextText(e.target.value)} />
                    )}
                    {contextMode === 'crawl_url' && (
                        <input className="brutal-input font-mono text-xs" placeholder="https://example.com/product" value={crawlUrl} onChange={(e) => setCrawlUrl(e.target.value)} />
                    )}

                    <div className="flex flex-wrap gap-4 pt-1">
                        <label className="inline-flex items-center gap-2 font-mono font-bold">
                            <input type="checkbox" checked={generateImage} onChange={(e) => setGenerateImage(e.target.checked)} className="accent-brand-blue" />
                            <span>Auto-generate Cover WebP 1200x630</span>
                        </label>
                        <label className="inline-flex items-center gap-2 font-mono font-bold">
                            <input type="checkbox" checked={composeImmediately} onChange={(e) => setComposeImmediately(e.target.checked)} className="accent-brand-blue" />
                            <span>Komposisi langsung sekarang (butuh LLM API Key aktif)</span>
                        </label>
                    </div>

                    {error && <p className="font-mono font-bold text-red-600">{error}</p>}

                    <div className="flex justify-end gap-2 pt-2">
                        <button type="button" onClick={onClose} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">Batal</button>
                        <button type="submit" disabled={loading} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CalendarClock className="w-3.5 h-3.5" />}
                            <span>Pratinjau Slot Jadwal WIB →</span>
                        </button>
                    </div>
                </form>
            ) : (
                <div className="space-y-3 text-xs">
                    <p className="font-mono text-[11px] text-ink-muted">
                        Slot otomatis melanjutkan H+1 dari jadwal terakhir dengan natural jitter (+0..+16 menit WIB) dan slug terkunci.
                    </p>
                    <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                        {items.map((item, idx) => (
                            <div key={item.seq} className="p-2.5 border-2 border-border-hard bg-surface-alt space-y-2">
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                                    <span className="md:col-span-1 font-mono font-bold text-brand-blue">#{idx + 1}</span>
                                    <input
                                        className="md:col-span-5 brutal-input py-1 text-xs font-bold"
                                        value={item.title}
                                        onChange={(e) => {
                                            const copy = [...items];
                                            copy[idx] = { ...item, title: e.target.value };
                                            setItems(copy);
                                        }}
                                    />
                                    <input
                                        className="md:col-span-3 brutal-input py-1 text-xs font-mono"
                                        value={item.focus_keyword}
                                        onChange={(e) => {
                                            const copy = [...items];
                                            copy[idx] = { ...item, focus_keyword: e.target.value };
                                            setItems(copy);
                                        }}
                                    />
                                    <input
                                        type="datetime-local"
                                        className="md:col-span-2 brutal-input py-1 text-[11px] font-mono"
                                        value={item.scheduled_at_wib}
                                        onChange={(e) => {
                                            const copy = [...items];
                                            copy[idx] = { ...item, scheduled_at_wib: e.target.value };
                                            setItems(copy);
                                        }}
                                    />
                                    <div className="md:col-span-1 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setItems(items.filter((_, i) => i !== idx))}
                                            className="brutal-btn bg-red-700 text-white p-1"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
                                    <span className="text-ink-muted">/blog/{item.slug}</span>
                                    <div className="flex items-center gap-2">
                                        <BrutalBadge variant="sky">{item.funnel.toUpperCase()}</BrutalBadge>
                                        {item.cannibal_warning && (
                                            <span className="inline-flex items-center gap-1 text-amber-600 font-bold">
                                                <AlertTriangle className="w-3 h-3" /> {item.cannibal_warning}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {error && <p className="font-mono font-bold text-red-600">{error}</p>}

                    <div className="flex justify-between pt-2">
                        <button type="button" onClick={() => setStep(1)} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">
                            ← Kembali
                        </button>
                        <button type="button" disabled={loading || items.length === 0} onClick={commitBatch} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                            <span>Commit {items.length} Artikel ke Antrean</span>
                        </button>
                    </div>
                </div>
            )}
        </BrutalModal>
    );
}
