import React, { useState } from 'react';
import {
    ChevronDown,
    ChevronUp,
    LayoutGrid,
    RotateCcw,
    Search,
    SlidersHorizontal,
    Table2,
    X,
} from 'lucide-react';
import { BrutalCard } from '@/components/BrutalUi';

export interface ToolbarTab {
    value: string;
    label: string;
    count?: number;
}

export interface ToolbarSelect {
    key: string;
    value: string;
    label: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
}

interface FilterToolbarProps {
    locale?: string;
    searchValue: string;
    searchPlaceholder: string;
    onSearchChange: (val: string) => void;
    onSearchSubmit: () => void;
    tabs?: ToolbarTab[];
    activeTab?: string;
    onTabChange?: (val: string) => void;
    selects?: ToolbarSelect[];
    viewMode?: 'grid' | 'table' | 'timeline';
    onViewModeChange?: (mode: 'grid' | 'table') => void;
    perPage?: number;
    perPageOptions?: number[];
    onPerPageChange?: (n: number) => void;
    onReset?: () => void;
    activeFilterCount?: number;
    rightActions?: React.ReactNode;
    className?: string;
}

/**
 * Unified 1-Section Control Bar (Search + Filters + Sort + Category Tabs + View Mode + Reset).
 * - Desktop (>=768px): Single cohesive Neobrutalism BrutalCard section.
 * - Mobile (<768px): Compact 1-row Search + "Filter & Sort (N)" toggle revealing collapsible panel.
 */
export function FilterToolbar({
    locale = 'en',
    searchValue,
    searchPlaceholder,
    onSearchChange,
    onSearchSubmit,
    tabs,
    activeTab = '',
    onTabChange,
    selects = [],
    viewMode,
    onViewModeChange,
    perPage,
    perPageOptions = [6, 9, 12, 18, 24],
    onPerPageChange,
    onReset,
    activeFilterCount = 0,
    rightActions,
    className = 'mb-6',
}: FilterToolbarProps) {
    const isId = locale === 'id';
    const [mobileExpanded, setMobileExpanded] = useState(false);

    const hasCollapsibleContent =
        (tabs && tabs.length > 0) ||
        selects.length > 0 ||
        Boolean(onViewModeChange) ||
        Boolean(onPerPageChange) ||
        Boolean(onReset);

    return (
        <BrutalCard className={`p-3.5 sm:p-4 space-y-3.5 ${className}`}>
            {/* Top Row: Search + Mobile Toggle + Desktop Inline Controls */}
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        onSearchSubmit();
                    }}
                    className="flex items-center gap-2 flex-1 min-w-0"
                >
                    <div className="relative flex-1 min-w-0">
                        <Search className="w-4 h-4 text-brand-blue absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchValue}
                            onChange={(e) => onSearchChange(e.target.value)}
                            placeholder={searchPlaceholder}
                            className="brutal-input pl-9 pr-8 py-2 text-sm"
                        />
                        {searchValue && (
                            <button
                                type="button"
                                onClick={() => onSearchChange('')}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                                aria-label={isId ? 'Bersihkan pencarian' : 'Clear search'}
                            >
                                <X className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                    <button
                        type="submit"
                        className="brutal-btn bg-brand-blue hover:bg-brand-blue-dark text-white px-3.5 py-2 text-xs shrink-0"
                    >
                        {isId ? 'Cari' : 'Search'}
                    </button>

                    {/* Mobile Collapsible Filter Trigger (<768px) */}
                    {hasCollapsibleContent && (
                        <button
                            type="button"
                            onClick={() => setMobileExpanded((v) => !v)}
                            aria-expanded={mobileExpanded}
                            className={`md:hidden brutal-btn px-3 py-2 text-xs shrink-0 ${
                                mobileExpanded || activeFilterCount > 0
                                    ? 'bg-brand-blue text-white'
                                    : 'bg-surface-alt text-ink'
                            }`}
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span className="hidden xs:inline">{isId ? 'Filter' : 'Filter'}</span>
                            {activeFilterCount > 0 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono bg-white text-slate-950 border border-slate-950 leading-none">
                                    {activeFilterCount}
                                </span>
                            )}
                            {mobileExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                    )}
                </form>

                {/* Optional Primary Right Action (e.g. "+ New Project") */}
                {rightActions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{rightActions}</div>}
            </div>

            {/* Collapsible Panel on Mobile (<768px), Always Visible on Desktop (>=768px) */}
            {hasCollapsibleContent && (
                <div className={`${mobileExpanded ? 'block' : 'hidden'} md:block space-y-3 pt-3 border-t-2 border-border-hard/30`}>
                    {/* Filters, Sort, Per-Page, View Switcher & Reset (only render dedicated row when controls exist; otherwise tuck Reset beside Tabs) */}
                    {(selects.length > 0 || onViewModeChange || onPerPageChange || (onReset && (!tabs || tabs.length === 0))) && (
                        <div className="flex flex-wrap items-center gap-2.5">
                            {selects.map((sel) => (
                                <select
                                    key={sel.key}
                                    value={sel.value}
                                    onChange={(e) => sel.onChange(e.target.value)}
                                    aria-label={sel.label}
                                    className="brutal-input py-1.5 px-2.5 text-xs font-bold w-full sm:w-auto sm:min-w-[155px] cursor-pointer"
                                >
                                    {sel.options.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            ))}

                            {onPerPageChange && perPage !== undefined && (
                                <select
                                    value={perPage}
                                    onChange={(e) => onPerPageChange(Number(e.target.value))}
                                    aria-label={isId ? 'Jumlah per halaman' : 'Items per page'}
                                    className="brutal-input py-1.5 px-2.5 text-xs font-mono font-bold w-auto cursor-pointer"
                                >
                                    {perPageOptions.map((n) => (
                                        <option key={n} value={n}>
                                            {n} / {isId ? 'hal' : 'page'}
                                        </option>
                                    ))}
                                </select>
                            )}

                            <div className="flex items-center gap-2 ml-auto">
                                {onViewModeChange && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => onViewModeChange('grid')}
                                            className={`brutal-btn p-2 text-xs ${
                                                viewMode !== 'table'
                                                    ? 'bg-brand-blue text-white'
                                                    : 'bg-surface text-ink'
                                            }`}
                                            title={isId ? 'Tampilan Grid' : 'Grid View'}
                                            aria-label={isId ? 'Tampilan Grid' : 'Grid View'}
                                        >
                                            <LayoutGrid className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onViewModeChange('table')}
                                            className={`brutal-btn p-2 text-xs ${
                                                viewMode === 'table'
                                                    ? 'bg-brand-blue text-white'
                                                    : 'bg-surface text-ink'
                                            }`}
                                            title={isId ? 'Tampilan Tabel Bernomor' : 'Numbered Table View'}
                                            aria-label={isId ? 'Tampilan Tabel Bernomor' : 'Numbered Table View'}
                                        >
                                            <Table2 className="w-4 h-4" />
                                        </button>
                                    </>
                                )}
                                {onReset && (
                                    <button
                                        type="button"
                                        onClick={onReset}
                                        className="brutal-btn bg-surface-alt hover:bg-brand-tint text-ink px-2.5 py-2 text-xs"
                                        title={isId ? 'Reset semua filter' : 'Reset all filters'}
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">{isId ? 'Reset' : 'Reset'}</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Integrated Category Tabs Strip */}
                    {tabs && tabs.length > 0 && onTabChange && (
                        <div className="flex flex-wrap items-center gap-2">
                            {tabs.map((t) => {
                                const active = activeTab === t.value;
                                return (
                                    <button
                                        key={t.value}
                                        type="button"
                                        onClick={() => onTabChange(t.value)}
                                        className={`brutal-btn px-3 py-1.5 text-xs ${
                                            active
                                                ? 'bg-brand-blue text-white'
                                                : 'bg-surface hover:bg-brand-tint text-ink'
                                        }`}
                                    >
                                        <span className="truncate max-w-[180px]">{t.label}</span>
                                        {t.count !== undefined && (
                                            <span className="font-mono text-[11px] opacity-85">({t.count})</span>
                                        )}
                                    </button>
                                );
                            })}
                            {onReset && selects.length === 0 && !onViewModeChange && !onPerPageChange && (
                                <button
                                    type="button"
                                    onClick={onReset}
                                    className="brutal-btn bg-surface-alt hover:bg-brand-tint text-ink px-2.5 py-1.5 text-xs ml-auto"
                                    title={isId ? 'Reset semua filter' : 'Reset all filters'}
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Reset</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </BrutalCard>
    );
}
