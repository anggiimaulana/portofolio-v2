import React, { useState } from 'react';

export function BrutalSkeletonBlock({ className = 'h-4 w-full' }: { className?: string }) {
    return <div className={`brutal-skeleton ${className}`} aria-hidden="true" />;
}

export function GridCardsSkeleton({ count = 6, cols = 3 }: { count?: number; cols?: 1 | 2 | 3 }) {
    const gridCls =
        cols === 1
            ? 'grid grid-cols-1 gap-6'
            : cols === 2
              ? 'centered-grid-2'
              : 'centered-grid-3';

    return (
        <div className={gridCls} role="status" aria-busy="true" aria-label="Loading items">
            {Array.from({ length: count }).map((_, idx) => (
                <div key={idx} className="brutal-card overflow-hidden flex flex-col">
                    <div className="brutal-skeleton h-44 w-full border-0 border-b-2 border-border-hard" />
                    <div className="p-5 space-y-3 flex-1">
                        <div className="flex items-center justify-between gap-2">
                            <BrutalSkeletonBlock className="h-5 w-24" />
                            <BrutalSkeletonBlock className="h-4 w-12" />
                        </div>
                        <BrutalSkeletonBlock className="h-6 w-4/5" />
                        <BrutalSkeletonBlock className="h-4 w-full" />
                        <BrutalSkeletonBlock className="h-4 w-3/4" />
                        <div className="flex gap-2 pt-2">
                            <BrutalSkeletonBlock className="h-6 w-16" />
                            <BrutalSkeletonBlock className="h-6 w-20" />
                            <BrutalSkeletonBlock className="h-6 w-14" />
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

export function DataTableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
    return (
        <div className="brutal-card overflow-hidden" role="status" aria-busy="true" aria-label="Loading table">
            <div className="bg-brand-blue px-4 py-3 border-b-2 border-border-hard flex items-center gap-4">
                <div className="h-3.5 w-8 bg-white/35 border border-white/40" />
                {Array.from({ length: cols }).map((_, idx) => (
                    <div key={idx} className="h-3.5 flex-1 bg-white/30 border border-white/35" />
                ))}
            </div>
            <div className="divide-y-2 divide-border-hard">
                {Array.from({ length: rows }).map((_, rIdx) => (
                    <div key={rIdx} className="px-4 py-3.5 flex items-center gap-4">
                        <BrutalSkeletonBlock className="h-4 w-8 shrink-0" />
                        {Array.from({ length: cols }).map((_, cIdx) => (
                            <BrutalSkeletonBlock
                                key={cIdx}
                                className={`h-4 flex-1 ${cIdx === 0 ? 'max-w-[240px]' : 'max-w-[140px]'}`}
                            />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

export function HeroInsightsSkeleton() {
    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-10" aria-busy="true">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-4">
                    <BrutalSkeletonBlock className="h-7 w-64" />
                    <BrutalSkeletonBlock className="h-12 w-full" />
                    <BrutalSkeletonBlock className="h-12 w-3/4" />
                    <BrutalSkeletonBlock className="h-5 w-11/12" />
                    <div className="flex gap-3 pt-2">
                        <BrutalSkeletonBlock className="h-11 w-40" />
                        <BrutalSkeletonBlock className="h-11 w-40" />
                    </div>
                </div>
                <div className="lg:col-span-5">
                    <BrutalSkeletonBlock className="aspect-square w-full max-w-md mx-auto" />
                </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                    <BrutalSkeletonBlock key={i} className="h-24 w-full" />
                ))}
            </div>
        </div>
    );
}

export function ArticleDetailSkeleton() {
    return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6" aria-busy="true">
            <BrutalSkeletonBlock className="h-6 w-36" />
            <BrutalSkeletonBlock className="h-11 w-full" />
            <BrutalSkeletonBlock className="h-11 w-2/3" />
            <BrutalSkeletonBlock className="h-72 w-full" />
            <div className="space-y-3 pt-4">
                <BrutalSkeletonBlock className="h-4 w-full" />
                <BrutalSkeletonBlock className="h-4 w-11/12" />
                <BrutalSkeletonBlock className="h-4 w-10/12" />
                <BrutalSkeletonBlock className="h-4 w-4/5" />
            </div>
        </div>
    );
}

export function MediaPreviewSkeleton() {
    return (
        <div className="space-y-4 py-2" aria-busy="true">
            <BrutalSkeletonBlock className="h-64 w-full" />
            <div className="grid grid-cols-2 gap-3">
                <BrutalSkeletonBlock className="h-10 w-full" />
                <BrutalSkeletonBlock className="h-10 w-full" />
            </div>
        </div>
    );
}

export function ChatbotTypingSkeleton({ label }: { label?: string }) {
    return (
        <div className="p-3 border-2 border-border-hard bg-surface-alt space-y-2 max-w-[85%]" aria-busy="true">
            {label && <p className="font-mono text-[10px] font-bold uppercase text-brand-blue">{label}</p>}
            <BrutalSkeletonBlock className="h-3.5 w-48" />
            <BrutalSkeletonBlock className="h-3.5 w-36" />
        </div>
    );
}

export function BrutalImage({
    src,
    alt,
    className = 'w-full h-full object-cover',
    wrapperClassName = 'relative w-full h-full overflow-hidden bg-surface-alt',
    focalPoint = 'center',
    fallbackSrc = '/storage/legacy/DSC00147.JPG',
}: {
    src?: string | null;
    alt: string;
    className?: string;
    wrapperClassName?: string;
    focalPoint?: 'center' | 'top' | 'bottom';
    fallbackSrc?: string;
}) {
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);

    const posClass =
        focalPoint === 'top'
            ? 'object-top'
            : focalPoint === 'bottom'
              ? 'object-bottom'
              : 'object-center';

    const activeSrc = !failed && src ? src : fallbackSrc;

    return (
        <div className={wrapperClassName}>
            {!loaded && (
                <div
                    className="brutal-skeleton absolute inset-0 border-0 z-10"
                    aria-hidden="true"
                />
            )}
            <img
                src={activeSrc}
                alt={alt}
                loading="lazy"
                onLoad={() => setLoaded(true)}
                onError={() => {
                    if (!failed) {
                        setFailed(true);
                    }
                    setLoaded(true);
                }}
                className={`${className} ${posClass} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
        </div>
    );
}
