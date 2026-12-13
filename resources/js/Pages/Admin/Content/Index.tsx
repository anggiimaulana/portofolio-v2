import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { AdminLayout } from '@/Layouts/AdminLayout';
import {
    BrutalBadge,
    BrutalCard,
    BrutalConfirmModal,
    BrutalModal,
    BrutalPagination,
    FormField,
} from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { DataTableSkeleton } from '@/components/BrutalSkeleton';
import { BulletListRepeater } from '@/components/DynamicListInput';
import { BrandIcon, SERVICE_ICON_OPTIONS, ServiceIcon } from '@/lib/icons';
import { adminText } from '@/lib/adminI18n';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import { focusFirstError, validateSchema } from '@/lib/validation';
import type { FaqItem, Paginated, SharedPageProps, SocialLink } from '@/types';

interface FaqCat {
    id: number;
    name_en: string;
    name_id: string;
    slug: string;
    sort_order: number;
    faqs_count?: number;
}

interface ContentHubProps {
    tab: 'socials' | 'faqs' | 'services' | 'testimonials' | 'achievements' | 'faq_categories';
    filters: { q: string; filter: string; sort: string; per_page: number };
    socials: Paginated<SocialLink>;
    faqs: Paginated<FaqItem>;
    faqCategories: FaqCat[];
    services: Paginated<{
        id: number;
        title_en: string;
        title_id: string;
        description_en: string;
        description_id: string;
        icon_name: string;
        highlights_en?: string[];
        highlights_id?: string[];
        sort_order?: number;
        is_active: boolean;
    }>;
    testimonials: Paginated<{ id: number; author_name: string; author_role: string; author_company?: string | null; quote_en: string; quote_id: string; is_active: boolean }>;
    achievements: Paginated<{ id: number; title_en: string; title_id: string; issuer: string; category: string; description_en?: string | null; description_id?: string | null; is_active: boolean }>;
    counts: { socials: number; faqs: number; services: number; testimonials: number; achievements: number };
}

export default function AdminContentIndex({
    tab,
    filters,
    socials,
    faqs,
    faqCategories,
    services,
    testimonials,
    achievements,
    counts,
}: ContentHubProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const t = adminText(locale);
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [open, setOpen] = useState(false);
    const [editId, setEditId] = useState<number | null>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [deleteTarget, setDeleteTarget] = useState<{ url: string; name: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/content`, { tab, ...filters });

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const socialForm = useForm({ platform: '', label: '', handle: '', url: '', icon_slug: 'github', show_in_hero: false, show_in_contact: true, show_in_footer: true, is_active: true });
    const faqForm = useForm({ category_id: faqCategories[0]?.id || '', question_en: '', question_id: '', answer_en: '', answer_id: '', is_featured: false, is_active: true });
    const faqCatForm = useForm({ id: null as number | null, name_en: '', name_id: '', slug: '', sort_order: 1 });
    const serviceForm = useForm({
        title_en: '',
        title_id: '',
        description_en: '',
        description_id: '',
        icon_name: 'BrainCircuit',
        highlights_en: [] as string[],
        highlights_id: [] as string[],
        sort_order: 1,
        is_active: true,
    });
    const testForm = useForm({ author_name: '', author_role: '', author_company: '', quote_en: '', quote_id: '', is_active: true });
    const achForm = useForm({ title_en: '', title_id: '', issuer: '', category: 'Award', description_en: '', description_id: '', is_active: true });

    const openCreate = () => {
        setEditId(null);
        setClientErrors({});
        socialForm.reset();
        faqForm.reset();
        serviceForm.reset();
        testForm.reset();
        achForm.reset();
        setOpen(true);
    };

    const isDirty =
        tab === 'socials'
            ? socialForm.isDirty
            : tab === 'faqs'
              ? faqForm.isDirty
              : tab === 'services'
                ? serviceForm.isDirty
                : tab === 'testimonials'
                  ? testForm.isDirty
                  : achForm.isDirty;

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(deleteTarget.url, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <AdminLayout title={t.nav.content}>
            <Head title={t.nav.content} />
            <div className="space-y-5">
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari sosial media, pertanyaan FAQ, layanan, atau pencapaian...' : 'Search socials, FAQs, services, or achievements...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={tab}
                    onTabChange={(nextTab) => navigate({ tab: nextTab as ContentHubProps['tab'], filter: '', sort: 'default' }, true)}
                    tabs={[
                        { value: 'socials', label: isId ? 'Sosial Media' : 'Socials', count: counts.socials },
                        { value: 'faqs', label: 'FAQ', count: counts.faqs },
                        { value: 'faq_categories', label: isId ? 'Kategori FAQ' : 'FAQ Categories', count: faqCategories.length },
                        { value: 'services', label: isId ? 'Layanan' : 'Services', count: counts.services },
                        { value: 'testimonials', label: isId ? 'Testimoni' : 'Testimonials', count: counts.testimonials },
                        { value: 'achievements', label: isId ? 'Pencapaian' : 'Achievements', count: counts.achievements },
                    ]}
                    selects={
                        tab === 'faqs'
                            ? [
                                  {
                                      key: 'filter',
                                      value: filters.filter,
                                      label: 'Category',
                                      onChange: (filter) => navigate({ filter }, true),
                                      options: [
                                          { value: '', label: isId ? 'Semua Kategori FAQ' : 'All FAQ Categories' },
                                          ...faqCategories.map((c) => ({ value: String(c.id), label: isId ? c.name_id : c.name_en })),
                                      ],
                                  },
                                  {
                                      key: 'sort',
                                      value: filters.sort,
                                      label: 'Sort',
                                      onChange: (sort) => navigate({ sort }, true),
                                      options: [
                                          { value: 'default', label: isId ? 'Urut: Default' : 'Sort: Default' },
                                          { value: 'helpful', label: isId ? 'Urut: Paling Membantu' : 'Sort: Most Helpful' },
                                          { value: 'az', label: 'Sort: A - Z' },
                                      ],
                                  },
                              ]
                            : tab === 'socials'
                              ? [
                                    {
                                        key: 'sort',
                                        value: filters.sort,
                                        label: 'Sort',
                                        onChange: (sort) => navigate({ sort }, true),
                                        options: [
                                            { value: 'default', label: isId ? 'Urut: Default' : 'Sort: Default' },
                                            { value: 'clicks', label: isId ? 'Urut: Klik Terbanyak' : 'Sort: Most Clicked' },
                                            { value: 'az', label: 'Sort: A - Z' },
                                        ],
                                    },
                                ]
                              : tab === 'services'
                                ? [
                                      {
                                          key: 'sort',
                                          value: filters.sort,
                                          label: 'Sort',
                                          onChange: (sort) => navigate({ sort }, true),
                                          options: [
                                              { value: 'default', label: isId ? 'Urut: Urutan Tampil' : 'Sort: Display Order' },
                                              { value: 'az', label: 'Sort: A - Z' },
                                              { value: 'newest', label: isId ? 'Urut: Terbaru' : 'Sort: Newest' },
                                          ],
                                      },
                                  ]
                                : []
                    }
                    perPage={tab === 'faq_categories' ? undefined : filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={tab === 'faq_categories' ? undefined : (per_page) => navigate({ per_page }, true)}
                    activeFilterCount={[filters.filter, filters.sort !== 'default' ? filters.sort : ''].filter(Boolean).length}
                    onReset={() => {
                        setQ('');
                        reset({ tab });
                    }}
                    rightActions={
                        tab !== 'faq_categories' ? (
                            <button type="button" onClick={openCreate} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                <Plus className="w-4 h-4" />
                                <span>{t.addNew}</span>
                            </button>
                        ) : undefined
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={6} cols={4} />
                ) : tab === 'faq_categories' ? (
                    <BrutalCard className="p-5 space-y-4">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                const errs = validateSchema(faqCatForm.data as unknown as Record<string, unknown>, {
                                    name_en: { required: true, maxLength: 80, labelEn: 'Name (EN)', labelId: 'Nama (EN)' },
                                    name_id: { required: true, maxLength: 80, labelEn: 'Name (ID)', labelId: 'Nama (ID)' },
                                }, isId);
                                setClientErrors(errs);
                                if (Object.keys(errs).length > 0) return;
                                const url = faqCatForm.data.id ? `/${prefix}/content/faq-categories/${faqCatForm.data.id}` : `/${prefix}/content/faq-categories`;
                                (faqCatForm.data.id ? faqCatForm.put : faqCatForm.post)(url, { preserveScroll: true, onSuccess: () => faqCatForm.reset() });
                            }}
                            noValidate
                            className="p-4 border-2 border-border-hard bg-surface-alt space-y-3"
                        >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <FormField label="Category Name (EN)" required requiredLabel={t.required} error={clientErrors.name_en}>
                                    <input placeholder="e.g. Hiring & Availability" className="brutal-input text-xs" value={faqCatForm.data.name_en} onChange={(e) => faqCatForm.setData('name_en', e.target.value)} />
                                </FormField>
                                <FormField label="Category Name (ID)" required requiredLabel={t.required} error={clientErrors.name_id}>
                                    <input placeholder="Contoh: Rekrutmen & Ketersediaan" className="brutal-input text-xs" value={faqCatForm.data.name_id} onChange={(e) => faqCatForm.setData('name_id', e.target.value)} />
                                </FormField>
                            </div>
                            <div className="flex justify-end gap-2">
                                {faqCatForm.data.id && (
                                    <button type="button" onClick={() => faqCatForm.reset()} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">{t.cancel}</button>
                                )}
                                <button type="submit" disabled={faqCatForm.processing} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                    {faqCatForm.data.id ? t.save : t.addNew}
                                </button>
                            </div>
                        </form>

                        <div className="border-2 border-border-hard divide-y-2 divide-border-hard">
                            {faqCategories.map((c, idx) => (
                                <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs bg-surface">
                                    <div className="min-w-0">
                                        <p className="font-bold truncate">
                                            <span className="font-mono text-brand-blue mr-2">{String(idx + 1).padStart(2, '0')}</span>
                                            {c.name_en} / {c.name_id}
                                        </p>
                                        <p className="font-mono text-[10px] text-ink-muted">/{c.slug} | {c.faqs_count ?? 0} FAQs</p>
                                    </div>
                                    <div className="flex gap-1.5 shrink-0">
                                        <button type="button" onClick={() => faqCatForm.setData({ id: c.id, name_en: c.name_en, name_id: c.name_id, slug: c.slug, sort_order: c.sort_order })} className="brutal-btn bg-surface-alt text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                        <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/faq-categories/${c.id}`, name: c.name_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </BrutalCard>
                ) : (
                    <>
                        <BrutalCard className="overflow-hidden">
                            <div className="overflow-x-auto">
                                {tab === 'socials' && (
                                    <table className="w-full text-left border-collapse min-w-[680px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">Platform</th>
                                                <th className="px-3 py-3">Handle &amp; URL</th>
                                                <th className="px-3 py-3">Clicks</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {socials.data.map((s, i) => (
                                                <tr key={s.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">{String((socials.current_page - 1) * socials.per_page + i + 1).padStart(2, '0')}</td>
                                                    <td className="px-3 py-2.5 font-bold flex items-center gap-2"><BrandIcon slug={s.icon_slug} className="w-4 h-4 text-brand-blue" /> {s.label}</td>
                                                    <td className="px-3 py-2.5 font-mono max-w-[300px] truncate" title={s.url}>{s.handle} | {s.url}</td>
                                                    <td className="px-3 py-2.5 font-mono font-bold">{s.clicks_count}</td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'ACTIVE' : 'HIDDEN'}</BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => { setEditId(s.id); setClientErrors({}); socialForm.setData({ platform: s.platform, label: s.label, handle: s.handle || '', url: s.url, icon_slug: s.icon_slug, show_in_hero: s.show_in_hero, show_in_contact: s.show_in_contact, show_in_footer: s.show_in_footer, is_active: s.is_active }); setOpen(true); }} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/social/${s.id}`, name: s.label })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'faqs' && (
                                    <table className="w-full text-left border-collapse min-w-[680px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Pertanyaan' : 'Question'}</th>
                                                <th className="px-3 py-3">{isId ? 'Kategori' : 'Category'}</th>
                                                <th className="px-3 py-3">Helpful</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {faqs.data.map((f, i) => (
                                                <tr key={f.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">{String((faqs.current_page - 1) * faqs.per_page + i + 1).padStart(2, '0')}</td>
                                                    <td className="px-3 py-2.5 font-bold max-w-[340px] truncate" title={f.question_en}>{isId ? f.question_id : f.question_en}</td>
                                                    <td className="px-3 py-2.5"><BrutalBadge variant="sky">{(isId ? f.category?.name_id : f.category?.name_en) || '-'}</BrutalBadge></td>
                                                    <td className="px-3 py-2.5 font-mono">+{f.helpful_yes} / -{f.helpful_no}</td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={f.is_active ? 'success' : 'neutral'}>{f.is_active ? 'ACTIVE' : 'HIDDEN'}</BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => { setEditId(f.id); setClientErrors({}); faqForm.setData({ category_id: f.category_id || '', question_en: f.question_en, question_id: f.question_id, answer_en: f.answer_en, answer_id: f.answer_id, is_featured: f.is_featured, is_active: f.is_active }); setOpen(true); }} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/faq/${f.id}`, name: f.question_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'services' && (
                                    <table className="w-full text-left border-collapse min-w-[740px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Keahlian / Layanan' : 'Capability / Service'}</th>
                                                <th className="px-3 py-3">{isId ? 'Poin & Urutan' : 'Highlights & Order'}</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {services.data.map((s, i) => (
                                                <tr key={s.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">{String((services.current_page - 1) * services.per_page + i + 1).padStart(2, '0')}</td>
                                                    <td className="px-3 py-2.5 max-w-[340px]">
                                                        <div className="flex items-start gap-2.5">
                                                            <div className="w-8 h-8 bg-brand-blue text-white border-2 border-border-hard flex items-center justify-center shrink-0">
                                                                <ServiceIcon name={s.icon_name} className="w-4 h-4" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <strong className="block truncate">{isId ? s.title_id : s.title_en}</strong>
                                                                <span className="block truncate text-ink-muted" title={s.description_en}>{isId ? s.description_id : s.description_en}</span>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                                                        <span>{(s.highlights_en || []).length} {isId ? 'poin' : 'points'}</span>
                                                        <span className="block text-[10px]">Order #{s.sort_order ?? i + 1}</span>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={s.is_active ? 'success' : 'neutral'}>
                                                            {s.is_active ? 'ACTIVE' : 'HIDDEN'}
                                                        </BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditId(s.id);
                                                                    setClientErrors({});
                                                                    serviceForm.setData({
                                                                        title_en: s.title_en,
                                                                        title_id: s.title_id,
                                                                        description_en: s.description_en,
                                                                        description_id: s.description_id,
                                                                        icon_name: s.icon_name || 'BrainCircuit',
                                                                        highlights_en: Array.isArray(s.highlights_en) ? s.highlights_en : [],
                                                                        highlights_id: Array.isArray(s.highlights_id) ? s.highlights_id : [],
                                                                        sort_order: s.sort_order ?? i + 1,
                                                                        is_active: Boolean(s.is_active),
                                                                    });
                                                                    setOpen(true);
                                                                }}
                                                                className="brutal-btn bg-surface text-ink p-1.5"
                                                            >
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/service/${s.id}`, name: s.title_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'testimonials' && (
                                    <table className="w-full text-left border-collapse min-w-[680px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Pemberi Rekomendasi' : 'Author'}</th>
                                                <th className="px-3 py-3">{isId ? 'Kutipan' : 'Quote'}</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {testimonials.data.map((item, i) => (
                                                <tr key={item.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">{String((testimonials.current_page - 1) * testimonials.per_page + i + 1).padStart(2, '0')}</td>
                                                    <td className="px-3 py-2.5"><strong>{item.author_name}</strong><span className="block text-ink-muted">{item.author_role}</span></td>
                                                    <td className="px-3 py-2.5 max-w-[360px] truncate" title={item.quote_en}>"{isId ? item.quote_id : item.quote_en}"</td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={item.is_active ? 'success' : 'neutral'}>{item.is_active ? 'ACTIVE' : 'HIDDEN'}</BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => { setEditId(item.id); setClientErrors({}); testForm.setData({ author_name: item.author_name, author_role: item.author_role, author_company: item.author_company || '', quote_en: item.quote_en, quote_id: item.quote_id, is_active: item.is_active }); setOpen(true); }} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/testimonial/${item.id}`, name: item.author_name })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'achievements' && (
                                    <table className="w-full text-left border-collapse min-w-[680px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Pencapaian' : 'Achievement'}</th>
                                                <th className="px-3 py-3">{isId ? 'Penyelenggara' : 'Issuer'}</th>
                                                <th className="px-3 py-3">{isId ? 'Kategori' : 'Category'}</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {achievements.data.map((a, i) => (
                                                <tr key={a.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">{String((achievements.current_page - 1) * achievements.per_page + i + 1).padStart(2, '0')}</td>
                                                    <td className="px-3 py-2.5 font-bold max-w-[300px] truncate">{isId ? a.title_id : a.title_en}</td>
                                                    <td className="px-3 py-2.5">{a.issuer}</td>
                                                    <td className="px-3 py-2.5"><BrutalBadge variant="warning">{a.category}</BrutalBadge></td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={a.is_active ? 'success' : 'neutral'}>{a.is_active ? 'ACTIVE' : 'HIDDEN'}</BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => { setEditId(a.id); setClientErrors({}); achForm.setData({ title_en: a.title_en, title_id: a.title_id, issuer: a.issuer, category: a.category, description_en: a.description_en || '', description_id: a.description_id || '', is_active: a.is_active }); setOpen(true); }} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/content/achievement/${a.id}`, name: a.title_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </BrutalCard>

                        {tab === 'socials' && <BrutalPagination paginated={socials} locale={locale} onPageChange={(soc_page) => navigate({ soc_page }, true)} />}
                        {tab === 'faqs' && <BrutalPagination paginated={faqs} locale={locale} onPageChange={(faq_page) => navigate({ faq_page }, true)} />}
                        {tab === 'services' && <BrutalPagination paginated={services} locale={locale} onPageChange={(svc_page) => navigate({ svc_page }, true)} />}
                        {tab === 'testimonials' && <BrutalPagination paginated={testimonials} locale={locale} onPageChange={(test_page) => navigate({ test_page }, true)} />}
                        {tab === 'achievements' && <BrutalPagination paginated={achievements} locale={locale} onPageChange={(ach_page) => navigate({ ach_page }, true)} />}
                    </>
                )}
            </div>

            {/* Create / Edit Modal with Unsaved Changes Guard + Client Validation */}
            <BrutalModal
                open={open}
                onClose={() => setOpen(false)}
                isDirty={isDirty}
                locale={locale}
                title={`${editId ? t.edit : t.addNew} ${tab}`}
                maxWidth={tab === 'services' ? 'max-w-3xl' : 'max-w-2xl'}
            >
                {tab === 'socials' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(socialForm.data as unknown as Record<string, unknown>, {
                                platform: { required: true, maxLength: 40, labelEn: 'Platform', labelId: 'Platform' },
                                label: { required: true, maxLength: 80, labelEn: 'Label', labelId: 'Label' },
                                url: { required: true, url: true, maxLength: 500, labelEn: 'URL', labelId: 'URL' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/content/social/${editId}` : `/${prefix}/content/social`;
                            (editId ? socialForm.put : socialForm.post)(url, { onSuccess: () => setOpen(false) });
                        }}
                        noValidate
                        className="space-y-3"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Platform Key" required requiredLabel={t.required} error={clientErrors.platform}>
                                <input name="platform" placeholder="e.g. github, linkedin" className="brutal-input text-xs font-mono" value={socialForm.data.platform} onChange={(e) => socialForm.setData('platform', e.target.value)} />
                            </FormField>
                            <FormField label="Display Label" required requiredLabel={t.required} error={clientErrors.label}>
                                <input name="label" placeholder="e.g. GitHub" className="brutal-input text-xs" value={socialForm.data.label} onChange={(e) => socialForm.setData('label', e.target.value)} />
                            </FormField>
                            <FormField label="Handle" optionalLabel={t.optional}>
                                <input placeholder="e.g. @anggimaulana" className="brutal-input text-xs font-mono" value={socialForm.data.handle} onChange={(e) => socialForm.setData('handle', e.target.value)} />
                            </FormField>
                            <FormField label="Icon Slug" required requiredLabel={t.required}>
                                <input placeholder="e.g. github, linkedin, instagram" className="brutal-input text-xs font-mono" value={socialForm.data.icon_slug} onChange={(e) => socialForm.setData('icon_slug', e.target.value)} />
                            </FormField>
                        </div>
                        <FormField label="Target URL" required requiredLabel={t.required} error={clientErrors.url}>
                            <input name="url" placeholder="https://github.com/username or mailto:..." className="brutal-input text-xs font-mono" value={socialForm.data.url} onChange={(e) => socialForm.setData('url', e.target.value)} />
                        </FormField>
                        <button type="submit" disabled={socialForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{socialForm.processing ? t.saving : t.save}</button>
                    </form>
                )}

                {tab === 'faqs' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(faqForm.data as unknown as Record<string, unknown>, {
                                question_en: { required: true, maxLength: 255, labelEn: 'Question (EN)', labelId: 'Pertanyaan (EN)' },
                                question_id: { required: true, maxLength: 255, labelEn: 'Question (ID)', labelId: 'Pertanyaan (ID)' },
                                answer_en: { required: true, labelEn: 'Answer (EN)', labelId: 'Jawaban (EN)' },
                                answer_id: { required: true, labelEn: 'Answer (ID)', labelId: 'Jawaban (ID)' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/content/faq/${editId}` : `/${prefix}/content/faq`;
                            (editId ? faqForm.put : faqForm.post)(url, { onSuccess: () => setOpen(false) });
                        }}
                        noValidate
                        className="space-y-3"
                    >
                        <FormField label="Category" optionalLabel={t.optional}>
                            <select className="brutal-input text-xs font-bold" value={faqForm.data.category_id} onChange={(e) => faqForm.setData('category_id', e.target.value ? Number(e.target.value) : '')}>
                                <option value="">{isId ? 'Pilih kategori FAQ...' : 'Select FAQ category...'}</option>
                                {faqCategories.map((c) => <option key={c.id} value={c.id}>{isId ? c.name_id : c.name_en}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Question (EN)" required requiredLabel={t.required} error={clientErrors.question_en}>
                            <input name="question_en" placeholder="e.g. Are you open to full-time roles?" className="brutal-input text-xs" value={faqForm.data.question_en} onChange={(e) => faqForm.setData('question_en', e.target.value)} />
                        </FormField>
                        <FormField label="Question (ID)" required requiredLabel={t.required} error={clientErrors.question_id}>
                            <input name="question_id" placeholder="Contoh: Apakah Anda terbuka untuk kerja full-time?" className="brutal-input text-xs" value={faqForm.data.question_id} onChange={(e) => faqForm.setData('question_id', e.target.value)} />
                        </FormField>
                        <FormField label="Answer (EN)" required requiredLabel={t.required} error={clientErrors.answer_en}>
                            <textarea name="answer_en" rows={3} placeholder="Clear, concise answer in English..." className="brutal-input text-xs" value={faqForm.data.answer_en} onChange={(e) => faqForm.setData('answer_en', e.target.value)} />
                        </FormField>
                        <FormField label="Answer (ID)" required requiredLabel={t.required} error={clientErrors.answer_id}>
                            <textarea name="answer_id" rows={3} placeholder="Jawaban jelas dalam Bahasa Indonesia..." className="brutal-input text-xs" value={faqForm.data.answer_id} onChange={(e) => faqForm.setData('answer_id', e.target.value)} />
                        </FormField>
                        <button type="submit" disabled={faqForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{faqForm.processing ? t.saving : t.save}</button>
                    </form>
                )}

                {tab === 'services' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(serviceForm.data as unknown as Record<string, unknown>, {
                                title_en: { required: true, maxLength: 140, labelEn: 'Title (EN)', labelId: 'Judul (EN)' },
                                title_id: { required: true, maxLength: 140, labelEn: 'Title (ID)', labelId: 'Judul (ID)' },
                                description_en: { required: true, labelEn: 'Description (EN)', labelId: 'Deskripsi (EN)' },
                                description_id: { required: true, labelEn: 'Description (ID)', labelId: 'Deskripsi (ID)' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            serviceForm.transform((d) => ({
                                ...d,
                                highlights_en: d.highlights_en.map((x) => x.trim()).filter(Boolean),
                                highlights_id: d.highlights_id.map((x) => x.trim()).filter(Boolean),
                            }));
                            const url = editId ? `/${prefix}/content/service/${editId}` : `/${prefix}/content/service`;
                            (editId ? serviceForm.put : serviceForm.post)(url, { onSuccess: () => setOpen(false) });
                        }}
                        noValidate
                        className="space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Title (EN)" required requiredLabel={t.required} error={clientErrors.title_en}>
                                <input name="title_en" placeholder="e.g. AI/ML & RAG Engineering" className="brutal-input text-xs" value={serviceForm.data.title_en} onChange={(e) => serviceForm.setData('title_en', e.target.value)} />
                            </FormField>
                            <FormField label="Title (ID)" required requiredLabel={t.required} error={clientErrors.title_id}>
                                <input name="title_id" placeholder="Contoh: Rekayasa AI/ML & RAG" className="brutal-input text-xs" value={serviceForm.data.title_id} onChange={(e) => serviceForm.setData('title_id', e.target.value)} />
                            </FormField>
                        </div>

                        {/* Visual Icon Picker */}
                        <div>
                            <label className="block font-mono text-[11px] font-bold uppercase mb-1.5 text-ink">
                                {isId ? 'Ikon Kartu' : 'Card Icon'} ({serviceForm.data.icon_name})
                            </label>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {SERVICE_ICON_OPTIONS.map((opt) => {
                                    const active = serviceForm.data.icon_name === opt.name;
                                    return (
                                        <button
                                            key={opt.name}
                                            type="button"
                                            onClick={() => serviceForm.setData('icon_name', opt.name)}
                                            className={`p-2 border-2 border-border-hard flex flex-col items-center gap-1 text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                                                active ? 'bg-brand-blue text-white' : 'bg-surface hover:bg-brand-tint text-ink'
                                            }`}
                                        >
                                            <ServiceIcon name={opt.name} className="w-4 h-4" />
                                            <span className="truncate max-w-full">{opt.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Description (EN)" required requiredLabel={t.required} error={clientErrors.description_en}>
                                <textarea name="description_en" rows={3} placeholder="Describe core engineering capability in English..." className="brutal-input text-xs" value={serviceForm.data.description_en} onChange={(e) => serviceForm.setData('description_en', e.target.value)} />
                            </FormField>
                            <FormField label="Description (ID)" required requiredLabel={t.required} error={clientErrors.description_id}>
                                <textarea name="description_id" rows={3} placeholder="Jelaskan kapabilitas rekayasa dalam Bahasa Indonesia..." className="brutal-input text-xs" value={serviceForm.data.description_id} onChange={(e) => serviceForm.setData('description_id', e.target.value)} />
                            </FormField>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t-2 border-border-hard">
                            <BulletListRepeater
                                label="Highlights (EN)"
                                items={serviceForm.data.highlights_en}
                                placeholder="e.g. RAG & LLM Pipeline Integration"
                                addLabel={isId ? 'Tambah Poin (EN)' : 'Add Highlight'}
                                onChange={(next) => serviceForm.setData('highlights_en', next)}
                            />
                            <BulletListRepeater
                                label="Poin Keunggulan (ID)"
                                items={serviceForm.data.highlights_id}
                                placeholder="Contoh: Integrasi Pipeline RAG & LLM"
                                addLabel={isId ? 'Tambah Poin (ID)' : 'Add Point (ID)'}
                                onChange={(next) => serviceForm.setData('highlights_id', next)}
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t-2 border-border-hard">
                            <div className="flex flex-wrap items-center gap-4">
                                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={serviceForm.data.is_active}
                                        onChange={(e) => serviceForm.setData('is_active', e.target.checked)}
                                        className="w-4 h-4 accent-brand-blue"
                                    />
                                    <span>{isId ? 'Aktif & tampil di Homepage (maks 6 kartu)' : 'Active & visible on Homepage (max 6 cards)'}</span>
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[11px] font-bold uppercase text-ink-muted">Sort</span>
                                    <input
                                        type="number"
                                        min={1}
                                        max={50}
                                        placeholder="1"
                                        className="brutal-input w-16 py-1 text-xs font-mono"
                                        value={serviceForm.data.sort_order}
                                        onChange={(e) => serviceForm.setData('sort_order', Number(e.target.value))}
                                    />
                                </div>
                            </div>
                            <button type="submit" disabled={serviceForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{serviceForm.processing ? t.saving : t.save}</button>
                        </div>
                    </form>
                )}

                {tab === 'testimonials' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(testForm.data as unknown as Record<string, unknown>, {
                                author_name: { required: true, maxLength: 120, labelEn: 'Author Name', labelId: 'Nama Pemberi' },
                                author_role: { required: true, maxLength: 140, labelEn: 'Author Role', labelId: 'Jabatan' },
                                quote_en: { required: true, labelEn: 'Quote (EN)', labelId: 'Kutipan (EN)' },
                                quote_id: { required: true, labelEn: 'Quote (ID)', labelId: 'Kutipan (ID)' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/content/testimonial/${editId}` : `/${prefix}/content/testimonial`;
                            (editId ? testForm.put : testForm.post)(url, { onSuccess: () => setOpen(false) });
                        }}
                        noValidate
                        className="space-y-3"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Author Name" required requiredLabel={t.required} error={clientErrors.author_name}>
                                <input name="author_name" placeholder="e.g. Dr. Hendra Wijaya" className="brutal-input text-xs" value={testForm.data.author_name} onChange={(e) => testForm.setData('author_name', e.target.value)} />
                            </FormField>
                            <FormField label="Author Role" required requiredLabel={t.required} error={clientErrors.author_role}>
                                <input name="author_role" placeholder="e.g. Senior Engineering Mentor" className="brutal-input text-xs" value={testForm.data.author_role} onChange={(e) => testForm.setData('author_role', e.target.value)} />
                            </FormField>
                        </div>
                        <FormField label="Quote (EN)" required requiredLabel={t.required} error={clientErrors.quote_en}>
                            <textarea name="quote_en" rows={2} placeholder="Endorsement text in English..." className="brutal-input text-xs" value={testForm.data.quote_en} onChange={(e) => testForm.setData('quote_en', e.target.value)} />
                        </FormField>
                        <FormField label="Quote (ID)" required requiredLabel={t.required} error={clientErrors.quote_id}>
                            <textarea name="quote_id" rows={2} placeholder="Kutipan rekomendasi dalam Bahasa Indonesia..." className="brutal-input text-xs" value={testForm.data.quote_id} onChange={(e) => testForm.setData('quote_id', e.target.value)} />
                        </FormField>
                        <button type="submit" disabled={testForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{testForm.processing ? t.saving : t.save}</button>
                    </form>
                )}

                {tab === 'achievements' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(achForm.data as unknown as Record<string, unknown>, {
                                title_en: { required: true, maxLength: 180, labelEn: 'Title (EN)', labelId: 'Judul (EN)' },
                                title_id: { required: true, maxLength: 180, labelEn: 'Title (ID)', labelId: 'Judul (ID)' },
                                issuer: { required: true, maxLength: 140, labelEn: 'Issuer', labelId: 'Penyelenggara' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/content/achievement/${editId}` : `/${prefix}/content/achievement`;
                            (editId ? achForm.put : achForm.post)(url, { onSuccess: () => setOpen(false) });
                        }}
                        noValidate
                        className="space-y-3"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Title (EN)" required requiredLabel={t.required} error={clientErrors.title_en}>
                                <input name="title_en" placeholder="e.g. Top AI Engineer Cohort" className="brutal-input text-xs" value={achForm.data.title_en} onChange={(e) => achForm.setData('title_en', e.target.value)} />
                            </FormField>
                            <FormField label="Title (ID)" required requiredLabel={t.required} error={clientErrors.title_id}>
                                <input name="title_id" placeholder="Contoh: Peserta Terbaik AI Engineer" className="brutal-input text-xs" value={achForm.data.title_id} onChange={(e) => achForm.setData('title_id', e.target.value)} />
                            </FormField>
                            <FormField label="Issuer" required requiredLabel={t.required} error={clientErrors.issuer}>
                                <input name="issuer" placeholder="e.g. IBM / Dicoding" className="brutal-input text-xs" value={achForm.data.issuer} onChange={(e) => achForm.setData('issuer', e.target.value)} />
                            </FormField>
                            <FormField label="Category" required requiredLabel={t.required}>
                                <input placeholder="e.g. Award, Competition, Grant" className="brutal-input text-xs" value={achForm.data.category} onChange={(e) => achForm.setData('category', e.target.value)} />
                            </FormField>
                        </div>
                        <button type="submit" disabled={achForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{achForm.processing ? t.saving : t.save}</button>
                    </form>
                )}
            </BrutalModal>

            <BrutalConfirmModal
                open={Boolean(deleteTarget)}
                variant="danger"
                title={t.deleteTitle}
                message={t.deleteDesc(deleteTarget?.name)}
                confirmLabel={t.deleteConfirm}
                cancelLabel={t.cancel}
                loading={deleting}
                onCancel={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
            />
        </AdminLayout>
    );
}
