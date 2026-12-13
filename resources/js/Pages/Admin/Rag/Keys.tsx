import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    CheckCircle2,
    KeyRound,
    Loader2,
    Pencil,
    Play,
    Plus,
    RotateCcw,
    Trash2,
    XCircle,
    Zap,
} from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalConfirmModal, BrutalModal, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps } from '@/types';

interface KeyRow {
    id: number;
    pool_type: 'embedding' | 'llm';
    label: string;
    provider: string;
    base_url: string;
    model_name: string;
    api_key_masked: string;
    priority: number;
    is_active: boolean;
    in_cooldown: boolean;
    cooldown_until?: string | null;
    last_error_code?: string | null;
    last_error_message?: string | null;
    requests_count: number;
    errors_count: number;
    last_tested_at?: string | null;
    last_test_status?: string | null;
    last_test_latency_ms?: number | null;
}

interface TestFeedback {
    ok: boolean;
    message: string;
    latency_ms?: number;
}

interface RagKeysProps {
    keys: Paginated<KeyRow>;
    summary: { total: number; llm: number; embedding: number; cooldown: number };
    filters: { q: string; pool_type: string; health: string; sort: string; per_page: number };
}

export default function RagKeysPage({ keys, summary, filters }: RagKeysProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const prefix = auth.adminPrefix || 'platform';
    const isId = locale === 'id';

    const [q, setQ] = useState(filters.q || '');
    const [modalOpen, setModalOpen] = useState(false);
    const [editingKey, setEditingKey] = useState<KeyRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<KeyRow | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [testingId, setTestingId] = useState<number | null>(null);
    const [testingBatch, setTestingBatch] = useState<'all' | 'llm' | 'embedding' | null>(null);
    const [testingDraft, setTestingDraft] = useState(false);
    const [draftFeedback, setDraftFeedback] = useState<TestFeedback | null>(null);
    const [testFeedback, setTestFeedback] = useState<Record<string, TestFeedback>>({});

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/chatbot/keys`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const form = useForm({
        pool_type: 'llm' as 'embedding' | 'llm',
        label: '',
        provider: 'openai',
        base_url: 'https://api.openai.com/v1',
        model_name: 'gpt-4o-mini',
        api_key: '',
        priority: 1,
        is_active: true,
    });

    const getCsrf = () => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';

    const openAdd = (pool: 'embedding' | 'llm') => {
        setEditingKey(null);
        setDraftFeedback(null);
        const count = pool === 'embedding' ? summary.embedding : summary.llm;
        form.setData({
            pool_type: pool,
            label: pool === 'embedding' ? `Embedding Key #${count + 1}` : `LLM Key #${count + 1}`,
            provider: 'openai',
            base_url: 'https://api.openai.com/v1',
            model_name: pool === 'embedding' ? 'text-embedding-3-small' : 'gpt-4o-mini',
            api_key: '',
            priority: count + 1,
            is_active: true,
        });
        setModalOpen(true);
    };

    const openEdit = (k: KeyRow) => {
        setEditingKey(k);
        setDraftFeedback(null);
        form.setData({
            pool_type: k.pool_type,
            label: k.label,
            provider: k.provider,
            base_url: k.base_url,
            model_name: k.model_name,
            api_key: '',
            priority: k.priority,
            is_active: k.is_active,
        });
        setModalOpen(true);
    };

    const testDraft = async () => {
        setTestingDraft(true);
        setDraftFeedback(null);
        try {
            const resp = await fetch(`/${prefix}/chatbot/keys/test-draft`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrf(),
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    pool_type: form.data.pool_type,
                    base_url: form.data.base_url,
                    model_name: form.data.model_name,
                    api_key: form.data.api_key,
                    key_id: editingKey?.id ?? null,
                }),
            });
            const d = await resp.json().catch(() => ({ ok: false, message: 'Respons server tidak valid.' }));
            setDraftFeedback({
                ok: Boolean(d.ok),
                message: d.message || (d.ok ? 'Koneksi berhasil!' : 'Koneksi gagal.'),
                latency_ms: d.latency_ms,
            });
        } catch {
            setDraftFeedback({ ok: false, message: isId ? 'Gagal menghubungi endpoint uji koneksi.' : 'Failed to reach connection test endpoint.' });
        } finally {
            setTestingDraft(false);
        }
    };

    const testKey = async (key: KeyRow) => {
        setTestingId(key.id);
        try {
            const resp = await fetch(`/${prefix}/chatbot/keys/${key.id}/test`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': getCsrf(), Accept: 'application/json' },
            });
            const d = await resp.json().catch(() => ({ ok: false, message: 'Test failed.' }));
            setTestFeedback((prev) => ({
                ...prev,
                [`key_${key.id}`]: { ok: Boolean(d.ok), message: d.message, latency_ms: d.latency_ms },
            }));
            router.reload({ only: ['keys', 'summary'] });
        } finally {
            setTestingId(null);
        }
    };

    const testBatch = async (scope: 'all' | 'llm' | 'embedding') => {
        setTestingBatch(scope);
        try {
            const resp = await fetch(`/${prefix}/chatbot/keys/test-all`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': getCsrf(),
                    Accept: 'application/json',
                },
                body: JSON.stringify({ pool_type: scope }),
            });
            const d = await resp.json().catch(() => ({ ok: false, message: 'Batch test failed.', results: [] }));
            setTestFeedback((prev) => {
                const next: Record<string, TestFeedback> = {
                    ...prev,
                    batch: { ok: Boolean(d.ok), message: d.message, latency_ms: d.latency_ms },
                };
                if (Array.isArray(d.results)) {
                    for (const item of d.results) {
                        next[`key_${item.id}`] = {
                            ok: Boolean(item.ok),
                            message: item.message,
                            latency_ms: item.latency_ms,
                        };
                    }
                }
                return next;
            });
            router.reload({ only: ['keys', 'summary'] });
        } finally {
            setTestingBatch(null);
        }
    };

    const activeFilterCount = [
        filters.pool_type,
        filters.health,
        filters.sort !== 'priority' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <AdminLayout title={isId ? 'Pool API Key AI & Uji Koneksi' : 'AI API Key Pools & Failover'}>
            <Head title="AI API Key Pools" />
            <div className="space-y-5">
                {/* Summary Bar & Concurrent Test Actions */}
                <BrutalCard className="p-4 bg-surface-alt flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                        <p className="font-display font-bold text-sm text-ink inline-flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-brand-blue" />
                            <span>{isId ? 'Uji Kesehatan Seluruh Kredensial AI (Serentak)' : 'Concurrent Health Check Across All AI Credentials'}</span>
                        </p>
                        <p className="font-mono text-[11px] text-ink-muted">
                            Total {summary.total} key ({summary.llm} LLM | {summary.embedding} Embedding | {summary.cooldown} Cooldown).
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={testingBatch !== null || summary.total === 0}
                            onClick={() => testBatch(filters.pool_type === 'llm' || filters.pool_type === 'embedding' ? filters.pool_type : 'all')}
                            className="brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs disabled:opacity-50"
                        >
                            {testingBatch !== null ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                            <span>
                                {filters.pool_type === 'llm'
                                    ? isId ? `Uji Serentak LLM (${summary.llm})` : `Test LLM Pool (${summary.llm})`
                                    : filters.pool_type === 'embedding'
                                      ? isId ? `Uji Serentak Embedding (${summary.embedding})` : `Test Embedding Pool (${summary.embedding})`
                                      : isId ? `Uji Semua Key Serentak (${summary.total})` : `Test All Keys (${summary.total})`}
                            </span>
                        </button>
                        <button type="button" onClick={() => openAdd('llm')} className="brutal-btn bg-brand-blue text-white px-3.5 py-2 text-xs">
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isId ? 'Tambah LLM Key' : 'Add LLM Key'}</span>
                        </button>
                        <button type="button" onClick={() => openAdd('embedding')} className="brutal-btn bg-surface text-ink px-3.5 py-2 text-xs">
                            <Plus className="w-3.5 h-3.5 text-brand-blue" />
                            <span>{isId ? 'Tambah Embedding Key' : 'Add Embedding Key'}</span>
                        </button>
                    </div>
                </BrutalCard>

                {testFeedback.batch && (
                    <div
                        className={`p-3.5 border-2 border-border-hard text-xs font-mono flex items-center gap-2 ${
                            testFeedback.batch.ok
                                ? 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100'
                                : 'bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-100'
                        }`}
                    >
                        {testFeedback.batch.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                        <span className="font-bold">{testFeedback.batch.message}</span>
                    </div>
                )}

                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari label, provider, model, atau endpoint...' : 'Search label, provider, model, or base URL...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={filters.pool_type}
                    onTabChange={(pool_type) => navigate({ pool_type }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua Pool' : 'All Pools', count: summary.total },
                        { value: 'llm', label: 'LLM Generation', count: summary.llm },
                        { value: 'embedding', label: 'Embedding', count: summary.embedding },
                    ]}
                    selects={[
                        {
                            key: 'health',
                            value: filters.health,
                            label: 'Health',
                            onChange: (health) => navigate({ health }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Status' : 'All Health' },
                                { value: 'active', label: 'Active' },
                                { value: 'cooldown', label: 'Cooldown' },
                                { value: 'inactive', label: 'Disabled' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'priority', label: isId ? 'Urut: Prioritas' : 'Sort: Priority' },
                                { value: 'requests', label: isId ? 'Urut: Request Terbanyak' : 'Sort: Most Requests' },
                                { value: 'errors', label: isId ? 'Urut: Error Terbanyak' : 'Sort: Most Errors' },
                                { value: 'latency', label: isId ? 'Urut: Latency Tercepat' : 'Sort: Fastest Latency' },
                                { value: 'az', label: 'Sort: A - Z' },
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
                    <DataTableSkeleton rows={6} cols={6} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[820px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-2.5 w-12">No</th>
                                        <th className="px-3 py-2.5 w-28">Pool / Priority</th>
                                        <th className="px-3 py-2.5">Label &amp; Endpoint</th>
                                        <th className="px-3 py-2.5">Model / Key</th>
                                        <th className="px-3 py-2.5">Health &amp; Usage</th>
                                        <th className="px-3 py-2.5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {keys.data.length === 0 ? (
                                        <tr>
                                            <td colSpan={6} className="px-4 py-8 text-center font-mono text-xs text-ink-muted">
                                                {isId
                                                    ? 'Belum ada API key yang sesuai filter. Tambahkan key LLM atau Embedding di atas.'
                                                    : 'No API keys matched the current filter.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        keys.data.map((k, idx) => {
                                            const isBusy = testingId === k.id || testingBatch === 'all' || testingBatch === k.pool_type;
                                            return (
                                                <tr key={k.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-3 font-mono font-bold text-brand-blue">
                                                        {String((keys.current_page - 1) * keys.per_page + idx + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-3 font-mono">
                                                        <div className="flex flex-wrap items-center gap-1">
                                                            <BrutalBadge variant={k.pool_type === 'llm' ? 'blue' : 'sky'}>
                                                                {k.pool_type.toUpperCase()}
                                                            </BrutalBadge>
                                                            <span className="font-bold text-ink">#{k.priority}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <strong className="block">{k.label}</strong>
                                                        <span className="font-mono text-[11px] text-ink-muted break-all">{k.base_url}</span>
                                                    </td>
                                                    <td className="px-3 py-3 font-mono">
                                                        <span className="font-bold block">{k.model_name}</span>
                                                        <span className="text-[11px] text-ink-muted">{k.api_key_masked}</span>
                                                    </td>
                                                    <td className="px-3 py-3 font-mono">
                                                        <div className="flex flex-wrap gap-1 mb-1">
                                                            <BrutalBadge variant={k.in_cooldown ? 'warning' : k.is_active ? 'success' : 'neutral'}>
                                                                {k.in_cooldown ? 'COOLDOWN' : k.is_active ? 'ACTIVE' : 'DISABLED'}
                                                            </BrutalBadge>
                                                            {k.last_test_status && (
                                                                <BrutalBadge variant={k.last_test_status === 'ok' ? 'sky' : 'danger'}>
                                                                    {k.last_test_status.toUpperCase()} {k.last_test_latency_ms ? `${k.last_test_latency_ms}ms` : ''}
                                                                </BrutalBadge>
                                                            )}
                                                        </div>
                                                        <span className="text-[10px] text-ink-muted block">
                                                            Req: {k.requests_count} | Err: {k.errors_count}
                                                            {k.last_tested_at ? ` | Tested: ${k.last_tested_at.slice(0, 16)}` : ''}
                                                        </span>
                                                        {testFeedback[`key_${k.id}`] ? (
                                                            <p className={`text-[10px] mt-0.5 font-bold ${testFeedback[`key_${k.id}`].ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                                                                {testFeedback[`key_${k.id}`].message}
                                                            </p>
                                                        ) : k.last_error_message ? (
                                                            <p className="text-[10px] mt-0.5 text-red-700 dark:text-red-400 line-clamp-2" title={k.last_error_message}>
                                                                {k.last_error_message}
                                                            </p>
                                                        ) : null}
                                                    </td>
                                                    <td className="px-3 py-3 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() => testKey(k)}
                                                                className="brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1 text-xs disabled:opacity-50"
                                                                title={isId ? 'Uji koneksi key ini' : 'Test this key connection'}
                                                            >
                                                                {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                                                                <span>{isId ? 'Uji' : 'Test'}</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => openEdit(k)}
                                                                className="brutal-btn bg-surface hover:bg-brand-tint text-ink p-1.5"
                                                                title="Edit Key"
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            {k.in_cooldown && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => router.post(`/${prefix}/chatbot/keys/${k.id}/reset-cooldown`)}
                                                                    className="brutal-btn bg-amber-400 text-slate-950 p-1.5"
                                                                    title="Reset Cooldown"
                                                                >
                                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => setDeleteTarget(k)}
                                                                className="brutal-btn bg-red-700 text-white p-1.5"
                                                                title="Delete Key"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={keys} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            <BrutalModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                isDirty={form.isDirty}
                locale={locale}
                title={
                    editingKey
                        ? `Edit ${form.data.pool_type.toUpperCase()} API Key`
                        : `${isId ? 'Tambah' : 'Add'} ${form.data.pool_type.toUpperCase()} API Key`
                }
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (editingKey) {
                            form.put(`/${prefix}/chatbot/keys/${editingKey.id}`, { onSuccess: () => setModalOpen(false) });
                        } else {
                            form.post(`/${prefix}/chatbot/keys`, { onSuccess: () => setModalOpen(false) });
                        }
                    }}
                    className="space-y-3"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">Label *</label>
                            <input required placeholder="e.g. Primary Groq Llama Key" className="brutal-input" value={form.data.label} onChange={(e) => form.setData('label', e.target.value)} />
                        </div>
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">Priority Order (1 = First)</label>
                            <input type="number" min={1} placeholder="1" className="brutal-input font-mono" value={form.data.priority} onChange={(e) => form.setData('priority', Number(e.target.value))} />
                        </div>
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">Provider Preset</label>
                            <select
                                className="brutal-input"
                                value={form.data.provider}
                                onChange={(e) => {
                                    const p = e.target.value;
                                    const urls: Record<string, string> = {
                                        openai: 'https://api.openai.com/v1',
                                        openrouter: 'https://openrouter.ai/api/v1',
                                        groq: 'https://api.groq.com/openai/v1',
                                        gemini_compat: 'https://generativelanguage.googleapis.com/v1beta/openai',
                                        deepseek: 'https://api.deepseek.com/v1',
                                        custom: form.data.base_url,
                                    };
                                    form.setData((prev) => ({ ...prev, provider: p, base_url: urls[p] || prev.base_url }));
                                }}
                            >
                                <option value="openai">OpenAI</option>
                                <option value="openrouter">OpenRouter</option>
                                <option value="groq">Groq</option>
                                <option value="gemini_compat">Google Gemini (OpenAI-compat)</option>
                                <option value="deepseek">DeepSeek</option>
                                <option value="custom">Custom OpenAI-Compatible URL</option>
                            </select>
                        </div>
                        <div>
                            <label className="block font-mono text-xs font-bold uppercase mb-1">Model Name *</label>
                            <input required className="brutal-input font-mono" value={form.data.model_name} onChange={(e) => form.setData('model_name', e.target.value)} placeholder="gpt-4o-mini / text-embedding-3-small" />
                        </div>
                    </div>
                    <div>
                        <label className="block font-mono text-xs font-bold uppercase mb-1">Base URL (OpenAI-Compatible) *</label>
                        <input required type="url" placeholder="https://api.openai.com/v1" className="brutal-input font-mono" value={form.data.base_url} onChange={(e) => form.setData('base_url', e.target.value)} />
                    </div>
                    <div>
                        <label className="block font-mono text-xs font-bold uppercase mb-1">
                            API Key (Encrypted AES-256) {editingKey ? '(Kosongkan jika tidak ganti)' : '*'}
                        </label>
                        <input
                            required={!editingKey}
                            type="password"
                            className="brutal-input font-mono"
                            value={form.data.api_key}
                            onChange={(e) => form.setData('api_key', e.target.value)}
                            placeholder={editingKey ? editingKey.api_key_masked : 'sk-... / gsk_... / AIza...'}
                        />
                    </div>
                    <label className="inline-flex items-center gap-2 font-mono text-xs font-bold cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.data.is_active}
                            onChange={(e) => form.setData('is_active', e.target.checked)}
                            className="w-4 h-4 accent-brand-blue"
                        />
                        <span>{isId ? 'Aktifkan key ini di failover pool' : 'Enable this key in failover pool'}</span>
                    </label>

                    {draftFeedback && (
                        <div
                            className={`p-3 border-2 border-border-hard text-xs font-mono flex items-start gap-2 ${
                                draftFeedback.ok
                                    ? 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100'
                                    : 'bg-red-100 text-red-950 dark:bg-red-950 dark:text-red-100'
                            }`}
                        >
                            {draftFeedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                            <span>{draftFeedback.message}</span>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-border-hard/30">
                        <button
                            type="button"
                            disabled={testingDraft || !form.data.base_url || !form.data.model_name || (!editingKey && !form.data.api_key.trim())}
                            onClick={testDraft}
                            className="brutal-btn bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs disabled:opacity-50"
                        >
                            {testingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                            <span>{isId ? 'Uji Koneksi Sekarang' : 'Test Connection Now'}</span>
                        </button>
                        <button type="submit" disabled={form.processing} className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-5 py-2.5 text-xs">
                            {editingKey
                                ? isId ? 'Perbarui Key Terenkripsi' : 'Update Encrypted Key'
                                : isId ? 'Simpan Key Terenkripsi' : 'Save Encrypted Key to Pool'}
                        </button>
                    </div>
                </form>
            </BrutalModal>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title={isId ? 'Konfirmasi Hapus API Key' : 'Confirm API Key Deletion'}
                message={`Hapus API Key "${deleteTarget?.label || ''}" dari failover pool?`}
                confirmLabel={isId ? 'Ya, Hapus Key' : 'Yes, Delete Key'}
                cancelLabel={isId ? 'Batal' : 'Cancel'}
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(`/${prefix}/chatbot/keys/${deleteTarget.id}`, {
                        preserveScroll: true,
                        onFinish: () => {
                            setDeleting(false);
                            setDeleteTarget(null);
                        },
                    });
                }}
            />
        </AdminLayout>
    );
}
