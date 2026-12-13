import React, { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { CheckCircle2, Download } from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps } from '@/types';

interface LogRow {
    id: number;
    action?: string;
    summary?: string;
    user_name?: string;
    ip_address?: string;
    path?: string;
    method?: string;
    status_code?: number;
    reference_id?: string;
    actor_type?: string;
    message?: string;
    is_resolved?: boolean;
    created_at: string;
}

interface LogsProps {
    tab: 'admin' | 'guest' | 'errors';
    logs: Paginated<LogRow>;
    availableActions: string[];
    counts: { admin: number; guest: number; errors_total: number; errors_unresolved: number };
    filters: { tab: string; q: string; action: string; status: string; actor_type: string; sort: string; per_page: number };
}

export default function TrackingLogsIndex({ tab, logs, availableActions, counts, filters }: LogsProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';
    const [q, setQ] = useState(filters.q || '');

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/logs`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const activeFilterCount = [
        filters.action,
        filters.status,
        filters.actor_type,
        filters.sort !== 'latest' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <AdminLayout title={isId ? 'Log Audit & Aktivitas' : 'Audit & Activity Logs'}>
            <Head title="Audit & Activity Logs" />
            <div className="space-y-5">
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari path, ringkasan, IP, atau ID referensi...' : 'Search path, summary, IP, or reference ID...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={tab}
                    onTabChange={(nextTab) => navigate({ tab: nextTab, action: '', status: '', actor_type: '' }, true)}
                    tabs={[
                        { value: 'admin', label: 'Admin Audit', count: counts.admin },
                        { value: 'guest', label: isId ? 'Aktivitas Pengunjung' : 'Visitor Activity', count: counts.guest },
                        { value: 'errors', label: isId ? `Error (${counts.errors_unresolved} open)` : `Errors (${counts.errors_unresolved} open)`, count: counts.errors_total },
                    ]}
                    selects={[
                        ...(tab !== 'errors' && availableActions.length > 0
                            ? [
                                  {
                                      key: 'action',
                                      value: filters.action,
                                      label: 'Action',
                                      onChange: (action: string) => navigate({ action }, true),
                                      options: [
                                          { value: '', label: isId ? 'Semua Aksi' : 'All Actions' },
                                          ...availableActions.map((a) => ({ value: a, label: a })),
                                      ],
                                  },
                              ]
                            : []),
                        ...(tab === 'errors'
                            ? [
                                  {
                                      key: 'actor_type',
                                      value: filters.actor_type,
                                      label: 'Actor',
                                      onChange: (actor_type: string) => navigate({ actor_type }, true),
                                      options: [
                                          { value: '', label: isId ? 'Semua Aktor' : 'All Actors' },
                                          { value: 'admin', label: 'Admin' },
                                          { value: 'guest', label: 'Guest' },
                                      ],
                                  },
                                  {
                                      key: 'status',
                                      value: filters.status,
                                      label: 'Status',
                                      onChange: (status: string) => navigate({ status }, true),
                                      options: [
                                          { value: '', label: isId ? 'Semua Status' : 'All Status' },
                                          { value: 'unresolved', label: 'Unresolved' },
                                          { value: 'resolved', label: 'Resolved' },
                                      ],
                                  },
                              ]
                            : []),
                        {
                            key: 'sort',
                            value: filters.sort || 'latest',
                            label: 'Sort',
                            onChange: (sort: string) => navigate({ sort }, true),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                            ],
                        },
                    ]}
                    perPage={filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={(per_page) => navigate({ per_page }, true)}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset({ tab });
                    }}
                    rightActions={
                        <a href={`/${prefix}/logs/export?tab=${tab}`} className="brutal-btn bg-surface-alt text-ink px-3.5 py-2 text-xs">
                            <Download className="w-4 h-4 text-brand-blue" />
                            <span>Export CSV</span>
                        </a>
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={8} cols={5} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[780px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        {tab === 'admin' && (
                                            <>
                                                <th className="px-3 py-3">Action</th>
                                                <th className="px-3 py-3">Summary</th>
                                                <th className="px-3 py-3">Admin / IP</th>
                                                <th className="px-3 py-3">Time</th>
                                            </>
                                        )}
                                        {tab === 'guest' && (
                                            <>
                                                <th className="px-3 py-3">Action</th>
                                                <th className="px-3 py-3">Method &amp; Path</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3">Time</th>
                                            </>
                                        )}
                                        {tab === 'errors' && (
                                            <>
                                                <th className="px-3 py-3">Ref ID &amp; Actor</th>
                                                <th className="px-3 py-3">HTTP &amp; Path</th>
                                                <th className="px-3 py-3">Error Message</th>
                                                <th className="px-3 py-3 text-right">Status</th>
                                            </>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {logs.data.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="p-8 text-center font-mono text-xs text-ink-muted">
                                                {isId ? 'Tidak ada catatan log yang sesuai filter.' : 'No log records matched.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        logs.data.map((row, idx) => {
                                            const no = (logs.current_page - 1) * logs.per_page + idx + 1;
                                            return (
                                                <tr key={row.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String(no).padStart(2, '0')}
                                                    </td>
                                                    {tab === 'admin' && (
                                                        <>
                                                            <td className="px-3 py-2.5"><BrutalBadge variant="sky">{row.action}</BrutalBadge></td>
                                                            <td className="px-3 py-2.5 font-semibold">{row.summary}</td>
                                                            <td className="px-3 py-2.5 font-mono">{row.user_name || 'System'} | {row.ip_address}</td>
                                                            <td className="px-3 py-2.5 font-mono">{row.created_at}</td>
                                                        </>
                                                    )}
                                                    {tab === 'guest' && (
                                                        <>
                                                            <td className="px-3 py-2.5"><BrutalBadge variant="neutral">{row.action}</BrutalBadge></td>
                                                            <td className="px-3 py-2.5 font-mono">{row.method} {row.path}</td>
                                                            <td className="px-3 py-2.5"><BrutalBadge variant={(row.status_code || 200) >= 400 ? 'warning' : 'success'}>{row.status_code}</BrutalBadge></td>
                                                            <td className="px-3 py-2.5 font-mono">{row.created_at}</td>
                                                        </>
                                                    )}
                                                    {tab === 'errors' && (
                                                        <>
                                                            <td className="px-3 py-2.5 font-mono">
                                                                <strong className="text-red-600 block">{row.reference_id}</strong>
                                                                <BrutalBadge variant={row.actor_type === 'admin' ? 'blue' : 'neutral'}>{row.actor_type}</BrutalBadge>
                                                            </td>
                                                            <td className="px-3 py-2.5 font-mono">{row.status_code} | {row.method} {row.path}</td>
                                                            <td className="px-3 py-2.5 max-w-md truncate" title={row.message}>{row.message}</td>
                                                            <td className="px-3 py-2.5 text-right">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => router.post(`/${prefix}/logs/errors/${row.id}/resolve`)}
                                                                    className={`brutal-btn px-2.5 py-1 text-xs ${row.is_resolved ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'}`}
                                                                >
                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                    <span>{row.is_resolved ? 'Resolved' : 'Mark Resolved'}</span>
                                                                </button>
                                                            </td>
                                                        </>
                                                    )}
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={logs} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>
        </AdminLayout>
    );
}
