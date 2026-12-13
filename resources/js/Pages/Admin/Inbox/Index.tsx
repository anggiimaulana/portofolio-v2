import React, { useEffect, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Mail, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import { BrutalBadge, BrutalCard, BrutalConfirmModal, BrutalPagination } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Paginated, SharedPageProps } from '@/types';

interface InboxMsg {
    id: number;
    topic: string;
    name: string;
    email: string;
    company?: string | null;
    budget_or_role?: string | null;
    message: string;
    status: string;
    created_at: string;
}

export default function AdminInboxIndex({
    messages,
    counts,
    filters,
}: {
    messages: Paginated<InboxMsg>;
    counts: { all: number; unread: number; replied: number };
    filters: { q: string; status: string; topic: string; sort: string; per_page: number };
}) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';
    const [q, setQ] = useState(filters.q || '');
    const [deleteTarget, setDeleteTarget] = useState<InboxMsg | null>(null);
    const [deleting, setDeleting] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/inbox`, filters);

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const activeFilterCount = [
        filters.status,
        filters.topic,
        filters.sort !== 'latest' ? filters.sort : '',
    ].filter(Boolean).length;

    return (
        <AdminLayout title={isId ? 'Kotak Masuk Pesan' : 'Contact Inquiries Inbox'}>
            <Head title="Contact Inbox" />
            <div className="space-y-5">
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari pengirim, email, perusahaan, atau isi pesan...' : 'Search sender, email, company, or message...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={filters.status}
                    onTabChange={(status) => navigate({ status }, true)}
                    tabs={[
                        { value: '', label: isId ? 'Semua' : 'All', count: counts.all },
                        { value: 'unread', label: isId ? 'Belum Dibaca' : 'Unread', count: counts.unread },
                        { value: 'replied', label: isId ? 'Dibalas' : 'Replied', count: counts.replied },
                    ]}
                    selects={[
                        {
                            key: 'topic',
                            value: filters.topic,
                            label: 'Topic',
                            onChange: (topic) => navigate({ topic }, true),
                            options: [
                                { value: '', label: isId ? 'Semua Topik' : 'All Topics' },
                                { value: 'job_opportunity', label: 'Job / Recruiter' },
                                { value: 'freelance_project', label: 'Freelance Project' },
                                { value: 'collaboration', label: 'Collaboration' },
                                { value: 'general', label: 'General' },
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort || 'latest',
                            label: 'Sort',
                            onChange: (sort) => navigate({ sort }, true),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'unread', label: isId ? 'Urut: Belum Dibaca Dulu' : 'Sort: Unread First' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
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
                    <DataTableSkeleton rows={6} cols={5} />
                ) : (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[760px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                        <th className="px-3 py-3 w-12">No</th>
                                        <th className="px-3 py-3">Sender</th>
                                        <th className="px-3 py-3">Topic &amp; Message</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {messages.data.length === 0 ? (
                                        <tr><td colSpan={5} className="px-4 py-8 text-center font-mono text-xs text-ink-muted">No inquiries found.</td></tr>
                                    ) : messages.data.map((m, idx) => (
                                        <tr key={m.id} className="border-b-2 border-border-hard text-xs align-top hover:bg-surface-alt/70">
                                            <td className="px-3 py-3 font-mono font-bold text-brand-blue">
                                                {String((messages.current_page - 1) * messages.per_page + idx + 1).padStart(2, '0')}
                                            </td>
                                            <td className="px-3 py-3">
                                                <strong className="block">{m.name}</strong>
                                                <span className="font-mono text-brand-blue">{m.email}</span>
                                                {m.company && <span className="block text-ink-muted">{m.company}</span>}
                                            </td>
                                            <td className="px-3 py-3 max-w-md">
                                                <BrutalBadge variant="sky" className="mb-1">{m.topic}</BrutalBadge>
                                                <p className="text-ink leading-relaxed">{m.message}</p>
                                            </td>
                                            <td className="px-3 py-3">
                                                <select
                                                    value={m.status}
                                                    onChange={(e) => router.put(`/${prefix}/inbox/${m.id}`, { status: e.target.value })}
                                                    className="brutal-input py-1 text-xs font-mono font-bold w-28"
                                                >
                                                    <option value="unread">unread</option>
                                                    <option value="read">read</option>
                                                    <option value="replied">replied</option>
                                                    <option value="archived">archived</option>
                                                    <option value="spam">spam</option>
                                                </select>
                                            </td>
                                            <td className="px-3 py-3 text-right">
                                                <div className="inline-flex gap-1.5">
                                                    <a href={`mailto:${m.email}?subject=Re: ${m.topic}`} className="brutal-btn bg-surface p-1.5" title="Reply via Email"><Mail className="w-3.5 h-3.5 text-brand-blue" /></a>
                                                    <button type="button" onClick={() => setDeleteTarget(m)} className="brutal-btn bg-red-700 text-white p-1.5" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                )}

                <BrutalPagination paginated={messages} locale={locale} onPageChange={(page) => navigate({ page }, true)} />
            </div>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title="Confirm Message Deletion"
                message={`Hapus pesan dari "${deleteTarget?.name || ''}" secara permanen?`}
                confirmLabel="Yes, Delete"
                cancelLabel="Cancel"
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(`/${prefix}/inbox/${deleteTarget.id}`, {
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
