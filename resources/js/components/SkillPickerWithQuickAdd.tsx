import React, { useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import type { Skill, SkillCategory } from '@/types';

interface SimpleSkill {
    id: number;
    name: string;
    slug?: string;
    icon_slug?: string | null;
}

export function SkillPickerWithQuickAdd({
    selectedIds,
    skills,
    skillCategories,
    adminPrefix,
    locale = 'en',
    label,
    onChange,
    onSkillCreated,
}: {
    selectedIds: number[];
    skills: SimpleSkill[];
    skillCategories: Pick<SkillCategory, 'id' | 'name_en' | 'name_id'>[];
    adminPrefix: string;
    locale?: string;
    label?: string;
    onChange: (ids: number[]) => void;
    onSkillCreated?: (skill: SimpleSkill) => void;
}) {
    const isId = locale === 'id';
    const [search, setSearch] = useState('');
    const [showQuickAdd, setShowQuickAdd] = useState(false);
    const [newName, setNewName] = useState('');
    const [newCategoryId, setNewCategoryId] = useState<number>(skillCategories[0]?.id || 1);
    const [newIconSlug, setNewIconSlug] = useState('');
    const [creating, setCreating] = useState(false);
    const [quickError, setQuickError] = useState<string | null>(null);
    const [localSkills, setLocalSkills] = useState<SimpleSkill[]>([]);

    const mergedSkills = useMemo(() => {
        const byId = new Map<number, SimpleSkill>();
        for (const s of skills) byId.set(s.id, s);
        for (const s of localSkills) byId.set(s.id, s);
        return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [skills, localSkills]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return mergedSkills;
        return mergedSkills.filter((s) => s.name.toLowerCase().includes(q));
    }, [mergedSkills, search]);

    const toggle = (id: number) => {
        if (selectedIds.includes(id)) {
            onChange(selectedIds.filter((x) => x !== id));
        } else {
            onChange([...selectedIds, id]);
        }
    };

    const handleQuickCreate = async () => {
        const trimmed = newName.trim();
        if (!trimmed) {
            setQuickError(isId ? 'Nama teknologi wajib diisi.' : 'Tech stack name is required.');
            return;
        }
        setCreating(true);
        setQuickError(null);
        const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content || '';
        try {
            const resp = await fetch(`/${adminPrefix}/journey/skill/quick`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-TOKEN': csrf,
                    Accept: 'application/json',
                },
                body: JSON.stringify({
                    name: trimmed,
                    skill_category_id: newCategoryId || skillCategories[0]?.id,
                    icon_slug: newIconSlug.trim() || null,
                }),
            });
            const data = await resp.json().catch(() => ({ ok: false, message: 'Gagal menambahkan skill.' }));
            if (!resp.ok || !data.skill) {
                setQuickError(data.message || (isId ? 'Gagal menambahkan teknologi.' : 'Failed to create skill.'));
                return;
            }
            const created: SimpleSkill = data.skill;
            setLocalSkills((prev) => [...prev, created]);
            if (!selectedIds.includes(created.id)) {
                onChange([...selectedIds, created.id]);
            }
            onSkillCreated?.(created);
            setNewName('');
            setNewIconSlug('');
            setShowQuickAdd(false);
        } catch {
            setQuickError(isId ? 'Koneksi gagal saat menyimpan skill baru.' : 'Network error creating skill.');
        } finally {
            setCreating(false);
        }
    };

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-mono text-[11px] font-bold uppercase text-ink">
                    {label || 'Tech Stack'} ({selectedIds.length} {isId ? 'dipilih' : 'selected'})
                </label>
                <button
                    type="button"
                    onClick={() => {
                        setShowQuickAdd((v) => !v);
                        setQuickError(null);
                    }}
                    className="brutal-btn bg-surface hover:bg-brand-tint text-brand-blue px-2.5 py-1 text-[11px]"
                >
                    {showQuickAdd ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                    <span>{showQuickAdd ? (isId ? 'Tutup' : 'Close') : isId ? 'Tambah Stack Baru' : 'New Tech Stack'}</span>
                </button>
            </div>

            {/* Inline Quick-Create New Tech Stack */}
            {showQuickAdd && (
                <div className="p-3 border-2 border-border-hard bg-brand-tint/40 space-y-2">
                    <p className="font-mono text-[10px] font-bold uppercase text-brand-blue">
                        {isId
                            ? 'Tambah Tech Stack Baru (langsung tersimpan ke /skills & otomatis tercentang)'
                            : 'Create New Tech Stack (saves to /skills & auto-selects immediately)'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                            type="text"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder={isId ? 'Nama teknologi (mis. LangGraph, n8n, Redis)' : 'Tech name (e.g. LangGraph, n8n, Redis)'}
                            className="brutal-input sm:col-span-5 py-1.5 text-xs"
                        />
                        <select
                            value={newCategoryId}
                            onChange={(e) => setNewCategoryId(Number(e.target.value))}
                            className="brutal-input sm:col-span-4 py-1.5 text-xs font-bold"
                        >
                            {skillCategories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {isId ? c.name_id : c.name_en}
                                </option>
                            ))}
                        </select>
                        <input
                            type="text"
                            value={newIconSlug}
                            onChange={(e) => setNewIconSlug(e.target.value)}
                            placeholder={isId ? 'Icon slug (opsional)' : 'Icon slug (optional)'}
                            className="brutal-input sm:col-span-3 py-1.5 text-xs font-mono"
                        />
                    </div>
                    {quickError && <p className="text-[11px] font-bold text-red-700 dark:text-red-400">{quickError}</p>}
                    <div className="flex justify-end">
                        <button
                            type="button"
                            disabled={creating}
                            onClick={handleQuickCreate}
                            className="brutal-btn bg-brand-blue text-white px-3.5 py-1.5 text-xs"
                        >
                            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>{isId ? 'Simpan & Pilih' : 'Create & Select'}</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Search Filter */}
            <div className="relative">
                <Search className="w-3.5 h-3.5 text-brand-blue absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={isId ? 'Cari tech stack (mis. Laravel, Flutter, Python)...' : 'Filter tech stack (e.g. Laravel, Flutter, Python)...'}
                    className="brutal-input pl-8 py-1.5 text-xs"
                />
            </div>

            {/* Chips Container */}
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2.5 border-2 border-border-hard bg-surface-alt">
                {filtered.length === 0 ? (
                    <span className="font-mono text-[11px] text-ink-muted">
                        {isId
                            ? 'Tidak ditemukan. Klik "+ Tambah Stack Baru" di atas untuk menambahkannya.'
                            : 'No match found. Click "+ New Tech Stack" above to create it.'}
                    </span>
                ) : (
                    filtered.map((s) => {
                        const selected = selectedIds.includes(s.id);
                        return (
                            <button
                                key={s.id}
                                type="button"
                                onClick={() => toggle(s.id)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-bold border border-border-hard cursor-pointer transition-colors ${
                                    selected ? 'bg-brand-blue text-white' : 'bg-surface hover:bg-brand-tint text-ink'
                                }`}
                            >
                                {selected && <Check className="w-3 h-3 shrink-0" />}
                                <span>{s.name}</span>
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
}
