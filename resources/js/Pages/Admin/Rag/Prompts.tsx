import React, { useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { History, RotateCcw, Save, Sliders, Sparkles } from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard } from '@/components/BrutalUi';
import type { SharedPageProps } from '@/types';

interface PromptVersion {
    id: number;
    version: number;
    content: string;
    created_at: string;
}

interface PromptTpl {
    id: number;
    slug: string;
    name: string;
    content: string;
    available_variables_json: { key: string; desc: string }[];
    config_json: Record<string, number>;
    version: number;
    is_active: boolean;
    versions: PromptVersion[];
}

export default function RagPromptsStudio({ templates }: { templates: PromptTpl[] }) {
    const { auth } = usePage<SharedPageProps>().props;
    const prefix = auth.adminPrefix || 'platform';

    const [activeId, setActiveId] = useState<number>(templates[0]?.id || 0);
    const activeTpl = templates.find((t) => t.id === activeId) || templates[0];

    const [drafts, setDrafts] = useState<Record<number, { name: string; content: string; config: Record<string, number> }>>(() => {
        const init: Record<number, { name: string; content: string; config: Record<string, number> }> = {};
        templates.forEach((t) => {
            init[t.id] = { name: t.name, content: t.content, config: t.config_json || {} };
        });
        return init;
    });

    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    if (!activeTpl) {
        return (
            <AdminLayout title="Prompt Engineering Studio">
                <p>No prompt templates found.</p>
            </AdminLayout>
        );
    }

    const current = drafts[activeTpl.id] || { name: activeTpl.name, content: activeTpl.content, config: activeTpl.config_json || {} };

    const updateCurrent = (patch: Partial<typeof current>) => {
        setDrafts((prev) => ({ ...prev, [activeTpl.id]: { ...current, ...patch } }));
    };

    /**
     * Clickable Variable Chip Inserter — inserts {{variable}} directly at cursor caret position!
     */
    const insertVariableAtCursor = (varKey: string) => {
        const token = `{{${varKey}}}`;
        const el = textareaRef.current;
        if (!el) {
            updateCurrent({ content: `${current.content} ${token}` });
            return;
        }
        const start = el.selectionStart ?? current.content.length;
        const end = el.selectionEnd ?? current.content.length;
        const nextText = current.content.slice(0, start) + token + current.content.slice(end);
        updateCurrent({ content: nextText });
        window.requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + token.length, start + token.length);
        });
    };

    const saveTemplate = () => {
        router.put(
            `/${prefix}/chatbot/prompts/${activeTpl.id}`,
            {
                name: current.name,
                content: current.content,
                config_json: current.config,
                is_active: true,
            },
            { preserveScroll: true },
        );
    };

    return (
        <AdminLayout title="Prompt Engineering Studio">
            <Head title="Prompt Engineering Studio" />
            <div className="space-y-6">
                {/* Template Selector */}
                <div className="flex flex-wrap gap-2">
                    {templates.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveId(t.id)}
                            className={`brutal-btn px-4 py-2 text-xs ${t.id === activeTpl.id ? 'bg-brand-blue text-white' : 'bg-surface text-ink'}`}
                        >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>{t.name}</span>
                            <span className="font-mono opacity-80">v{t.version}</span>
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Main Editor + Clickable Variable Chips */}
                    <BrutalCard className="lg:col-span-8 p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <BrutalBadge variant="sky">{activeTpl.slug}</BrutalBadge>
                                <h2 className="font-display font-bold text-xl mt-1">{current.name}</h2>
                            </div>
                            <button type="button" onClick={saveTemplate} className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs">
                                <Save className="w-4 h-4" /> Save Revision (v{activeTpl.version + 1})
                            </button>
                        </div>

                        {/* Clickable Variable Chips Bar ABOVE input */}
                        <div className="p-3.5 bg-surface-alt border-2 border-border-hard space-y-2">
                            <p className="font-mono text-[11px] font-bold uppercase text-brand-blue inline-flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Clickable Variables — klik chip untuk menyisipkan langsung ke kursor:</span>
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {(activeTpl.available_variables_json || []).map((v) => (
                                    <button
                                        key={v.key}
                                        type="button"
                                        onClick={() => insertVariableAtCursor(v.key)}
                                        title={v.desc}
                                        className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-xs font-mono"
                                    >
                                        {`{{${v.key}}}`}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <textarea
                            ref={textareaRef}
                            rows={14}
                            placeholder="Write system instructions and insert dynamic variables above..."
                            value={current.content}
                            onChange={(e) => updateCurrent({ content: e.target.value })}
                            className="brutal-input font-mono text-xs leading-relaxed"
                        />

                        {/* Tuning Params for Main RAG System Prompt */}
                        {activeTpl.slug === 'rag_system_prompt' && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t-2 border-border-hard">
                                {[
                                    ['temperature', 'Temperature', 0.35, '0.05'],
                                    ['top_k', 'Top-K Chunks', 5, '1'],
                                    ['similarity_threshold', 'Min Score', 0.15, '0.05'],
                                    ['max_tokens', 'Max Tokens', 700, '50'],
                                    ['memory_window', 'Memory Turns', 8, '1'],
                                ].map(([key, label, def, step]) => (
                                    <div key={String(key)}>
                                        <label className="block font-mono text-[10px] font-bold uppercase mb-1">{label}</label>
                                        <input
                                            type="number"
                                            step={String(step)}
                                            placeholder={String(def)}
                                            value={current.config[String(key)] ?? def}
                                            onChange={(e) =>
                                                updateCurrent({
                                                    config: { ...current.config, [String(key)]: Number(e.target.value) },
                                                })
                                            }
                                            className="brutal-input py-1.5 text-xs font-mono"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </BrutalCard>

                    {/* Version History & 1-Click Rollback */}
                    <BrutalCard className="lg:col-span-4 p-5 space-y-4">
                        <h3 className="font-display font-bold text-base inline-flex items-center gap-2">
                            <History className="w-4 h-4 text-brand-blue" />
                            <span>Version History &amp; Rollback</span>
                        </h3>
                        {(activeTpl.versions || []).length === 0 ? (
                            <p className="text-xs font-mono text-ink-muted">
                                Snapshots appear automatically every time you save a prompt revision.
                            </p>
                        ) : (
                            <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                                {activeTpl.versions.map((ver) => (
                                    <div key={ver.id} className="p-3 border-2 border-border-hard bg-surface-alt space-y-2">
                                        <div className="flex items-center justify-between font-mono text-xs">
                                            <strong className="text-brand-blue">Snapshot v{ver.version}</strong>
                                            <span className="text-[10px] text-ink-muted">{ver.created_at?.slice(0, 16)}</span>
                                        </div>
                                        <p className="text-[11px] font-mono text-ink-muted line-clamp-3">{ver.content}</p>
                                        <button
                                            type="button"
                                            onClick={() => router.post(`/${prefix}/chatbot/prompts/${activeTpl.id}/rollback/${ver.id}`)}
                                            className="brutal-btn bg-surface text-ink px-2.5 py-1 text-[11px]"
                                        >
                                            <RotateCcw className="w-3 h-3 text-brand-blue" /> Rollback to v{ver.version}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </BrutalCard>
                </div>
            </div>
        </AdminLayout>
    );
}
