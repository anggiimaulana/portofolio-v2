import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

/**
 * Repeater for string bullet lists (achievements_en/id, coursework_en/id).
 */
export function BulletListRepeater({
    label,
    items,
    placeholder,
    addLabel = 'Add Point',
    onChange,
}: {
    label: string;
    items: string[];
    placeholder: string;
    addLabel?: string;
    onChange: (next: string[]) => void;
}) {
    const updateAt = (idx: number, val: string) => {
        const copy = [...items];
        copy[idx] = val;
        onChange(copy);
    };

    const removeAt = (idx: number) => {
        onChange(items.filter((_, i) => i !== idx));
    };

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase text-ink">
                    {label} ({items.filter((x) => x.trim() !== '').length})
                </label>
                <button
                    type="button"
                    onClick={() => onChange([...items, ''])}
                    className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-[11px]"
                >
                    <Plus className="w-3 h-3" />
                    <span>{addLabel}</span>
                </button>
            </div>
            {items.length === 0 ? (
                <p className="font-mono text-[11px] text-ink-muted p-2 border-2 border-dashed border-border-hard/40">
                    {placeholder}
                </p>
            ) : (
                <div className="space-y-1.5">
                    {items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-brand-blue w-5 text-center shrink-0">
                                {idx + 1}.
                            </span>
                            <input
                                type="text"
                                value={item}
                                onChange={(e) => updateAt(idx, e.target.value)}
                                placeholder={placeholder}
                                className="brutal-input py-1.5 text-xs flex-1"
                            />
                            <button
                                type="button"
                                onClick={() => removeAt(idx)}
                                className="brutal-btn bg-red-700 text-white p-1.5 shrink-0"
                                aria-label="Remove item"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Repeater for Project Impact Metrics (label + value).
 */
export function MetricsRepeater({
    label,
    items,
    addLabel = 'Add Metric',
    onChange,
}: {
    label: string;
    items: { label: string; value: string }[];
    addLabel?: string;
    onChange: (next: { label: string; value: string }[]) => void;
}) {
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase text-ink">
                    {label} ({items.length})
                </label>
                <button
                    type="button"
                    onClick={() => onChange([...items, { label: '', value: '' }])}
                    className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-[11px]"
                >
                    <Plus className="w-3 h-3" />
                    <span>{addLabel}</span>
                </button>
            </div>
            {items.length > 0 && (
                <div className="space-y-1.5">
                    {items.map((m, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                                type="text"
                                value={m.label}
                                onChange={(e) => {
                                    const copy = [...items];
                                    copy[idx] = { ...m, label: e.target.value };
                                    onChange(copy);
                                }}
                                placeholder="Metric Label (e.g. Accuracy / Active Users)"
                                className="brutal-input col-span-6 py-1.5 text-xs"
                            />
                            <input
                                type="text"
                                value={m.value}
                                onChange={(e) => {
                                    const copy = [...items];
                                    copy[idx] = { ...m, value: e.target.value };
                                    onChange(copy);
                                }}
                                placeholder="Value (e.g. 92% / 1,200+)"
                                className="brutal-input col-span-5 py-1.5 text-xs font-mono font-bold"
                            />
                            <button
                                type="button"
                                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                                className="brutal-btn col-span-1 bg-red-700 text-white p-1.5 justify-center"
                                aria-label="Remove metric"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/**
 * Repeater for Project Links (GitHub, Live Demo, Play Store, HuggingFace, Docs).
 */
export function ProjectLinksRepeater({
    label,
    items,
    addLabel = 'Add Link',
    onChange,
}: {
    label: string;
    items: { type: string; label: string; url: string }[];
    addLabel?: string;
    onChange: (next: { type: string; label: string; url: string }[]) => void;
}) {
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase text-ink">
                    {label} ({items.length})
                </label>
                <button
                    type="button"
                    onClick={() => onChange([...items, { type: 'github', label: 'GitHub Repository', url: '' }])}
                    className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-[11px]"
                >
                    <Plus className="w-3 h-3" />
                    <span>{addLabel}</span>
                </button>
            </div>
            {items.length > 0 && (
                <div className="space-y-1.5">
                    {items.map((lk, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                            <select
                                value={lk.type}
                                onChange={(e) => {
                                    const copy = [...items];
                                    copy[idx] = { ...lk, type: e.target.value };
                                    onChange(copy);
                                }}
                                className="brutal-input sm:col-span-3 py-1.5 text-xs font-bold"
                            >
                                <option value="github">GitHub</option>
                                <option value="live_demo">Live Demo</option>
                                <option value="playstore">Play Store</option>
                                <option value="huggingface">Hugging Face</option>
                                <option value="kaggle">Kaggle</option>
                                <option value="paper">Paper / Docs</option>
                                <option value="video">Video Demo</option>
                            </select>
                            <input
                                type="text"
                                value={lk.label}
                                onChange={(e) => {
                                    const copy = [...items];
                                    copy[idx] = { ...lk, label: e.target.value };
                                    onChange(copy);
                                }}
                                placeholder="Button Label (e.g. Source Code)"
                                className="brutal-input sm:col-span-3 py-1.5 text-xs"
                            />
                            <input
                                type="url"
                                value={lk.url}
                                onChange={(e) => {
                                    const copy = [...items];
                                    copy[idx] = { ...lk, url: e.target.value };
                                    onChange(copy);
                                }}
                                placeholder="https://github.com/..."
                                className="brutal-input sm:col-span-5 py-1.5 text-xs font-mono"
                            />
                            <button
                                type="button"
                                onClick={() => onChange(items.filter((_, i) => i !== idx))}
                                className="brutal-btn sm:col-span-1 bg-red-700 text-white p-1.5 justify-center"
                                aria-label="Remove link"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
