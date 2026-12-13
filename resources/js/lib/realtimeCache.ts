import { useCallback, useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import type { SharedPageProps } from '@/types';

/**
 * Layer-2 Client-Side Realtime Query Cache.
 * Tracks visited route+param snapshots keyed by server `cacheEpoch`,
 * auto-invalidating instantaneously whenever Admin mutates any record.
 * Zero background polling & zero hover-prefetch spam to keep server load minimal.
 */
interface CacheEntry {
    epoch: string;
    timestamp: number;
    url: string;
}

const visitedCache = new Map<string, CacheEntry>();
let lastKnownEpoch = '';

export function syncClientCacheEpoch(epoch: string | undefined): void {
    if (!epoch) return;
    if (lastKnownEpoch && lastKnownEpoch !== epoch) {
        visitedCache.clear();
    }
    lastKnownEpoch = epoch;
}

export function buildCanonicalQuery(params: Record<string, string | number | boolean | undefined | null>): string {
    const clean = Object.entries(params)
        .filter(([, v]) => v !== '' && v !== undefined && v !== null)
        .sort(([a], [b]) => a.localeCompare(b));
    const usp = new URLSearchParams();
    clean.forEach(([k, v]) => usp.set(k, String(v)));
    return usp.toString();
}

export function buildCleanParams(
    params: Record<string, string | number | boolean | undefined | null>,
): Record<string, string | number> {
    const out: Record<string, string | number> = {};
    Object.entries(params).forEach(([k, v]) => {
        if (v !== '' && v !== undefined && v !== null) {
            out[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
        }
    });
    return out;
}

/**
 * Realtime cached Inertia filter/search/sort navigation hook:
 * - Debounces typing (350ms) so search never spams the server
 * - Tracks `isLoading` for localized DataTable/GridCard Loading Skeletons
 * - Auto-invalidates when server `cacheEpoch` bumps
 */
export function useRealtimeFilter<T extends Record<string, string | number | undefined>>(
    basePath: string,
    currentFilters: T,
) {
    const { cacheEpoch } = usePage<SharedPageProps>().props;
    const [isLoading, setIsLoading] = useState(false);
    const debounceRef = useRef<number | null>(null);

    useEffect(() => {
        syncClientCacheEpoch(cacheEpoch);
        const key = `${cacheEpoch || '1'}|${basePath}|${buildCanonicalQuery(currentFilters)}`;
        visitedCache.set(key, {
            epoch: cacheEpoch || '1',
            timestamp: Date.now(),
            url: basePath,
        });
    }, [cacheEpoch, basePath, currentFilters]);

    useEffect(() => {
        return () => {
            if (debounceRef.current) {
                window.clearTimeout(debounceRef.current);
            }
        };
    }, []);

    const navigate = useCallback(
        (patch: Partial<T> & { page?: number; [key: string]: string | number | undefined }, immediate = true) => {
            const next: Record<string, string | number | undefined> = {
                ...currentFilters,
                ...patch,
            };
            const isPageChange = Object.keys(patch).some((k) => k === 'page' || k.endsWith('_page'));
            if (!isPageChange) {
                delete next.page;
            }
            const clean = buildCleanParams(next);
            const canonical = buildCanonicalQuery(clean);
            const cacheKey = `${cacheEpoch || '1'}|${basePath}|${canonical}`;
            const isWarm = visitedCache.has(cacheKey);

            const execute = () => {
                let skeletonTimer: number | null = null;
                if (!isWarm) {
                    skeletonTimer = window.setTimeout(() => setIsLoading(true), 120);
                } else {
                    skeletonTimer = window.setTimeout(() => setIsLoading(true), 240);
                }

                router.get(basePath, clean, {
                    preserveState: true,
                    preserveScroll: true,
                    replace: true,
                    onFinish: () => {
                        if (skeletonTimer) window.clearTimeout(skeletonTimer);
                        setIsLoading(false);
                        visitedCache.set(cacheKey, {
                            epoch: cacheEpoch || '1',
                            timestamp: Date.now(),
                            url: basePath,
                        });
                    },
                });
            };

            if (debounceRef.current) {
                window.clearTimeout(debounceRef.current);
            }

            if (immediate) {
                execute();
            } else {
                debounceRef.current = window.setTimeout(execute, 350);
            }
        },
        [basePath, cacheEpoch, currentFilters],
    );

    const reset = useCallback(
        (keep: Record<string, string | number> = {}) => {
            if (debounceRef.current) {
                window.clearTimeout(debounceRef.current);
            }
            setIsLoading(true);
            router.get(basePath, keep, {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onFinish: () => setIsLoading(false),
            });
        },
        [basePath],
    );

    return { isLoading, navigate, reset };
}

/**
 * Non-destructive top loading indicator hook for explicit page navigations.
 * Strictly ignores prefetch/background visits and only shows if navigation takes >250ms,
 * preventing any jarring page flicker or skeleton flash!
 */
export function useGlobalRouteLoading(): boolean {
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        let timer: number | null = null;
        const removeStart = router.on('start', (event) => {
            const visit = event.detail.visit as { preserveState?: boolean; prefetch?: boolean };
            if (visit.preserveState || visit.prefetch) return;
            timer = window.setTimeout(() => setLoading(true), 250);
        });
        const removeFinish = router.on('finish', () => {
            if (timer) {
                window.clearTimeout(timer);
                timer = null;
            }
            setLoading(false);
        });
        return () => {
            if (timer) window.clearTimeout(timer);
            removeStart();
            removeFinish();
        };
    }, []);

    return loading;
}
