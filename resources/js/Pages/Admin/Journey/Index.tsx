import React, { useEffect, useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Award, Briefcase, Code2, Edit3, FolderCog, GraduationCap, Plus, Trash2 } from 'lucide-react';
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
import { SkillPickerWithQuickAdd } from '@/components/SkillPickerWithQuickAdd';
import { ImagePickerWithUpload } from '@/components/ImagePickerWithUpload';
import { BulletListRepeater } from '@/components/DynamicListInput';
import { adminText } from '@/lib/adminI18n';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import { focusFirstError, validateSchema } from '@/lib/validation';
import type {
    Certification,
    Education,
    Experience,
    MediaAsset,
    Paginated,
    SharedPageProps,
    Skill,
    TaxonomyOption,
} from '@/types';

interface SkillCat {
    id: number;
    name_en: string;
    name_id: string;
    slug: string;
    sort_order: number;
    skills_count?: number;
}

interface JourneyAdminProps {
    tab: 'experience' | 'education' | 'certifications' | 'skills' | 'categories';
    filters: { q: string; filter: string; sort: string; per_page: number };
    experiences: Paginated<Experience>;
    educations: Paginated<Education>;
    certifications: Paginated<Certification>;
    skills: Paginated<Skill>;
    allSkills: { id: number; name: string; slug: string; skill_category_id?: number | null }[];
    skillCategories: SkillCat[];
    taxonomyOptions: TaxonomyOption[];
    counts: { experience: number; education: number; certifications: number; skills: number };
    homepageSkillsCount?: number;
    homepageSkillsLimit?: number;
    mediaImages: MediaAsset[];
}

export default function AdminJourneyIndex({
    tab,
    filters,
    experiences,
    educations,
    certifications,
    skills,
    allSkills,
    skillCategories,
    taxonomyOptions,
    counts,
    homepageSkillsCount = 0,
    homepageSkillsLimit = 12,
    mediaImages,
}: JourneyAdminProps) {
    const { auth, locale } = usePage<SharedPageProps>().props;
    const t = adminText(locale);
    const isId = locale === 'id';
    const prefix = auth.adminPrefix || 'platform';

    const [q, setQ] = useState(filters.q || '');
    const [modalOpen, setModalOpen] = useState(false);
    const [editId, setEditId] = useState<number | null>(null);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [deleteTarget, setDeleteTarget] = useState<{ url: string; name: string } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const { isLoading, navigate, reset } = useRealtimeFilter(`/${prefix}/journey`, { tab, ...filters });

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const skillTiers = taxonomyOptions.filter((o) => o.group === 'skill_tier');
    const certCategories = taxonomyOptions.filter((o) => o.group === 'cert_category');
    const expTypes = taxonomyOptions.filter((o) => o.group === 'experience_type');

    const expForm = useForm({
        type: expTypes[0]?.slug || 'work',
        role_en: '',
        role_id: '',
        organization: '',
        location: '',
        employment_mode: 'hybrid',
        started_at: '2026-01-01',
        ended_at: '',
        is_current: true,
        is_featured: false,
        summary_en: '',
        summary_id: '',
        achievements_en: [] as string[],
        achievements_id: [] as string[],
        skill_ids: [] as number[],
        proof_url: '',
        sort_order: 1,
    });

    const eduForm = useForm({
        institution: '',
        degree_en: '',
        degree_id: '',
        field_en: '',
        field_id: '',
        location: '',
        started_at: '2023-08-01',
        ended_at: '',
        is_current: true,
        gpa: '',
        gpa_max: '4.00',
        show_gpa: true,
        description_en: '',
        description_id: '',
        coursework_en: [] as string[],
        coursework_id: [] as string[],
        achievements_en: [] as string[],
        achievements_id: [] as string[],
        project_url: '',
        sort_order: 1,
    });

    const certForm = useForm({
        title_en: '',
        title_id: '',
        issuer: '',
        category: certCategories[0]?.slug || 'AI & ML',
        credential_id: '',
        credential_url: '',
        issued_at: '2026-01-01',
        expires_at: '',
        image_media_id: '' as string | number,
        description_en: '',
        description_id: '',
        skill_ids: [] as number[],
        is_featured: false,
        sort_order: 1,
    });

    const [editingSkillWasOnHome, setEditingSkillWasOnHome] = useState(false);

    const skillForm = useForm({
        skill_category_id: skillCategories[0]?.id || 1,
        name: '',
        icon_slug: '',
        proficiency_tier: skillTiers[0]?.slug || 'expert',
        years_experience: 1.5,
        is_core: false,
        show_on_homepage: false,
    });

    const skillCatForm = useForm({ id: null as number | null, name_en: '', name_id: '', slug: '', sort_order: 1 });
    const taxForm = useForm({
        id: null as number | null,
        group: 'skill_tier' as TaxonomyOption['group'],
        slug: '',
        label_en: '',
        label_id: '',
        badge_variant: 'sky' as TaxonomyOption['badge_variant'],
        sort_order: 1,
        is_active: true,
    });

    const openCreate = () => {
        setEditId(null);
        setEditingSkillWasOnHome(false);
        setClientErrors({});
        expForm.reset();
        eduForm.reset();
        certForm.reset();
        skillForm.reset();
        setModalOpen(true);
    };

    const openEditExp = (e: Experience) => {
        setEditId(e.id);
        setClientErrors({});
        expForm.setData({
            type: e.type,
            role_en: e.role_en,
            role_id: e.role_id,
            organization: e.organization,
            location: e.location || '',
            employment_mode: e.employment_mode || 'hybrid',
            started_at: e.started_at?.slice(0, 10) || '2026-01-01',
            ended_at: e.ended_at?.slice(0, 10) || '',
            is_current: Boolean(e.is_current),
            is_featured: Boolean(e.is_featured),
            summary_en: e.summary_en || '',
            summary_id: e.summary_id || '',
            achievements_en: Array.isArray(e.achievements_en) ? e.achievements_en : [],
            achievements_id: Array.isArray(e.achievements_id) ? e.achievements_id : [],
            skill_ids: (e.skills || []).map((s) => s.id),
            proof_url: e.proof_url || '',
            sort_order: e.sort_order ?? 1,
        });
        setModalOpen(true);
    };

    const openEditEdu = (e: Education) => {
        setEditId(e.id);
        setClientErrors({});
        eduForm.setData({
            institution: e.institution,
            degree_en: e.degree_en,
            degree_id: e.degree_id,
            field_en: e.field_en,
            field_id: e.field_id,
            location: e.location || '',
            started_at: e.started_at?.slice(0, 10) || '2023-08-01',
            ended_at: e.ended_at?.slice(0, 10) || '',
            is_current: Boolean(e.is_current),
            gpa: e.gpa || '',
            gpa_max: e.gpa_max || '',
            show_gpa: Boolean(e.show_gpa),
            description_en: e.description_en || '',
            description_id: e.description_id || '',
            coursework_en: Array.isArray(e.coursework_en) ? e.coursework_en : [],
            coursework_id: Array.isArray(e.coursework_id) ? e.coursework_id : [],
            achievements_en: Array.isArray(e.achievements_en) ? e.achievements_en : [],
            achievements_id: Array.isArray(e.achievements_id) ? e.achievements_id : [],
            project_url: e.project_url || '',
            sort_order: e.sort_order ?? 1,
        });
        setModalOpen(true);
    };

    const openEditCert = (c: Certification) => {
        setEditId(c.id);
        setClientErrors({});
        certForm.setData({
            title_en: c.title_en,
            title_id: c.title_id,
            issuer: c.issuer,
            category: c.category,
            credential_id: c.credential_id || '',
            credential_url: c.credential_url || '',
            issued_at: c.issued_at?.slice(0, 10) || '2026-01-01',
            expires_at: c.expires_at?.slice(0, 10) || '',
            image_media_id: c.image_media_id || '',
            description_en: c.description_en || '',
            description_id: c.description_id || '',
            skill_ids: (c.skills || []).map((s) => s.id),
            is_featured: Boolean(c.is_featured),
            sort_order: c.sort_order ?? 1,
        });
        setModalOpen(true);
    };

    const openEditSkill = (s: Skill) => {
        setEditId(s.id);
        setEditingSkillWasOnHome(Boolean(s.show_on_homepage));
        setClientErrors({});
        skillForm.setData({
            skill_category_id: s.skill_category_id || skillCategories[0]?.id || 1,
            name: s.name,
            icon_slug: s.icon_slug || '',
            proficiency_tier: s.proficiency_tier,
            years_experience: Number(s.years_experience || 1),
            is_core: Boolean(s.is_core),
            show_on_homepage: Boolean(s.show_on_homepage),
        });
        setModalOpen(true);
    };

    const isModalDirty =
        tab === 'experience'
            ? expForm.isDirty
            : tab === 'education'
              ? eduForm.isDirty
              : tab === 'certifications'
                ? certForm.isDirty
                : skillForm.isDirty;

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

    const resolveTierLabel = (slug: string) => {
        const found = skillTiers.find((o) => o.slug === slug);
        return found ? (isId ? found.label_id : found.label_en) : slug;
    };

    const activeFilterCount = [filters.filter, filters.sort !== 'default' ? filters.sort : ''].filter(Boolean).length;

    return (
        <AdminLayout title={t.nav.journey}>
            <Head title={t.nav.journey} />
            <div className="space-y-5">
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari posisi, kampus, sertifikat, atau teknologi...' : 'Search role, institution, certificate, or skill...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => navigate({ q }, true)}
                    activeTab={tab}
                    onTabChange={(nextTab) => navigate({ tab: nextTab as JourneyAdminProps['tab'], filter: '', sort: 'default' }, true)}
                    tabs={[
                        { value: 'experience', label: isId ? 'Pengalaman' : 'Experience', count: counts.experience },
                        { value: 'education', label: isId ? 'Pendidikan' : 'Education', count: counts.education },
                        { value: 'certifications', label: isId ? 'Sertifikasi' : 'Certifications', count: counts.certifications },
                        { value: 'skills', label: isId ? 'Keahlian' : 'Skills', count: counts.skills },
                        { value: 'categories', label: isId ? 'Kategori & Tier Dinamis' : 'Categories & Dynamic Tiers' },
                    ]}
                    selects={
                        tab === 'categories'
                            ? []
                            : [
                                  ...(tab === 'experience'
                                      ? [
                                            {
                                                key: 'filter',
                                                value: filters.filter,
                                                label: 'Type',
                                                onChange: (filter: string) => navigate({ filter }, true),
                                                options: [
                                                    { value: '', label: isId ? 'Semua Tipe' : 'All Types' },
                                                    ...expTypes.map((o) => ({ value: o.slug, label: isId ? o.label_id : o.label_en })),
                                                ],
                                            },
                                        ]
                                      : []),
                                  ...(tab === 'certifications'
                                      ? [
                                            {
                                                key: 'filter',
                                                value: filters.filter,
                                                label: 'Category',
                                                onChange: (filter: string) => navigate({ filter }, true),
                                                options: [
                                                    { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                                                    ...certCategories.map((o) => ({ value: o.slug, label: isId ? o.label_id : o.label_en })),
                                                ],
                                            },
                                        ]
                                      : []),
                                  ...(tab === 'skills'
                                      ? [
                                            {
                                                key: 'filter',
                                                value: filters.filter,
                                                label: 'Domain',
                                                onChange: (filter: string) => navigate({ filter }, true),
                                                options: [
                                                    { value: '', label: isId ? 'Semua Domain' : 'All Domains' },
                                                    ...skillCategories.map((c) => ({ value: String(c.id), label: isId ? c.name_id : c.name_en })),
                                                ],
                                            },
                                        ]
                                      : []),
                                  {
                                      key: 'sort',
                                      value: filters.sort,
                                      label: 'Sort',
                                      onChange: (sort: string) => navigate({ sort }, true),
                                      options: [
                                          { value: 'default', label: isId ? 'Urut: Default' : 'Sort: Default' },
                                          { value: 'az', label: 'Sort: A - Z' },
                                          ...(tab === 'skills'
                                              ? [{ value: 'years', label: isId ? 'Urut: Pengalaman' : 'Sort: Years' }]
                                              : [{ value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' }]),
                                      ],
                                  },
                              ]
                    }
                    perPage={tab === 'categories' ? undefined : filters.per_page}
                    perPageOptions={[10, 20, 30, 50]}
                    onPerPageChange={tab === 'categories' ? undefined : (per_page) => navigate({ per_page }, true)}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset({ tab });
                    }}
                    rightActions={
                        tab !== 'categories' ? (
                            <button type="button" onClick={openCreate} className="brutal-btn bg-brand-blue text-white px-4 py-2 text-xs">
                                <Plus className="w-4 h-4" />
                                <span>{t.addNew}</span>
                            </button>
                        ) : undefined
                    }
                />

                {isLoading ? (
                    <DataTableSkeleton rows={6} cols={4} />
                ) : tab === 'categories' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Skill Categories CRUD */}
                        <BrutalCard className="p-5 space-y-4">
                            <h2 className="font-display font-bold text-lg flex items-center gap-2">
                                <FolderCog className="w-5 h-5 text-brand-blue" />
                                <span>{isId ? 'Domain / Kategori Keahlian' : 'Skill Domains / Categories'}</span>
                            </h2>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const errs = validateSchema(skillCatForm.data as unknown as Record<string, unknown>, {
                                        name_en: { required: true, maxLength: 80, labelEn: 'Name (EN)', labelId: 'Nama (EN)' },
                                        name_id: { required: true, maxLength: 80, labelEn: 'Name (ID)', labelId: 'Nama (ID)' },
                                    }, isId);
                                    setClientErrors(errs);
                                    if (Object.keys(errs).length > 0) return;
                                    const url = skillCatForm.data.id
                                        ? `/${prefix}/journey/skill-categories/${skillCatForm.data.id}`
                                        : `/${prefix}/journey/skill-categories`;
                                    const method = skillCatForm.data.id ? skillCatForm.put : skillCatForm.post;
                                    method(url, { preserveScroll: true, onSuccess: () => skillCatForm.reset() });
                                }}
                                noValidate
                                className="p-3.5 border-2 border-border-hard bg-surface-alt space-y-2.5"
                            >
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField label="Name (EN)" required requiredLabel={t.required} error={clientErrors.name_en}>
                                        <input placeholder="e.g. AI & Machine Learning" className="brutal-input text-xs" value={skillCatForm.data.name_en} onChange={(e) => skillCatForm.setData('name_en', e.target.value)} />
                                    </FormField>
                                    <FormField label="Name (ID)" required requiredLabel={t.required} error={clientErrors.name_id}>
                                        <input placeholder="Contoh: AI & Machine Learning" className="brutal-input text-xs" value={skillCatForm.data.name_id} onChange={(e) => skillCatForm.setData('name_id', e.target.value)} />
                                    </FormField>
                                </div>
                                <div className="flex justify-end gap-2">
                                    {skillCatForm.data.id && (
                                        <button type="button" onClick={() => skillCatForm.reset()} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">{t.cancel}</button>
                                    )}
                                    <button type="submit" disabled={skillCatForm.processing} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                        {skillCatForm.data.id ? t.save : t.addNew}
                                    </button>
                                </div>
                            </form>

                            <div className="border-2 border-border-hard divide-y-2 divide-border-hard">
                                {skillCategories.map((c, idx) => (
                                    <div key={c.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-surface">
                                        <div className="min-w-0">
                                            <p className="font-bold truncate">
                                                <span className="font-mono text-brand-blue mr-2">{String(idx + 1).padStart(2, '0')}</span>
                                                {c.name_en} / {c.name_id}
                                            </p>
                                            <p className="font-mono text-[10px] text-ink-muted">{c.skills_count ?? 0} skills</p>
                                        </div>
                                        <div className="flex gap-1.5 shrink-0">
                                            <button type="button" onClick={() => skillCatForm.setData({ id: c.id, name_en: c.name_en, name_id: c.name_id, slug: c.slug, sort_order: c.sort_order })} className="brutal-btn bg-surface-alt text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/journey/skill-categories/${c.id}`, name: c.name_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </BrutalCard>

                        {/* Dynamic Taxonomies (Skill Tiers, Cert Categories, Experience Types) */}
                        <BrutalCard className="p-5 space-y-4">
                            <h2 className="font-display font-bold text-lg flex items-center gap-2">
                                <Code2 className="w-5 h-5 text-brand-blue" />
                                <span>{isId ? 'Tier Keahlian, Kategori Sertif & Tipe Pengalaman' : 'Skill Tiers, Cert Categories & Exp Types'}</span>
                            </h2>
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const errs = validateSchema(taxForm.data as unknown as Record<string, unknown>, {
                                        slug: { required: true, maxLength: 80, labelEn: 'Key / Slug', labelId: 'Kode / Slug' },
                                        label_en: { required: true, maxLength: 100, labelEn: 'Label (EN)', labelId: 'Label (EN)' },
                                        label_id: { required: true, maxLength: 100, labelEn: 'Label (ID)', labelId: 'Label (ID)' },
                                    }, isId);
                                    setClientErrors(errs);
                                    if (Object.keys(errs).length > 0) return;
                                    const url = taxForm.data.id ? `/${prefix}/taxonomy/${taxForm.data.id}` : `/${prefix}/taxonomy`;
                                    const method = taxForm.data.id ? taxForm.put : taxForm.post;
                                    method(url, { preserveScroll: true, onSuccess: () => taxForm.reset() });
                                }}
                                noValidate
                                className="p-3.5 border-2 border-border-hard bg-surface-alt space-y-2.5"
                            >
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <FormField label="Group" required requiredLabel={t.required}>
                                        <select className="brutal-input text-xs font-bold" value={taxForm.data.group} onChange={(e) => taxForm.setData('group', e.target.value as TaxonomyOption['group'])}>
                                            <option value="skill_tier">Skill Tier</option>
                                            <option value="cert_category">Cert Category</option>
                                            <option value="experience_type">Experience Type</option>
                                        </select>
                                    </FormField>
                                    <FormField label="Key / Slug" required requiredLabel={t.required} error={clientErrors.slug}>
                                        <input placeholder="e.g. core" className="brutal-input text-xs font-mono" value={taxForm.data.slug} onChange={(e) => taxForm.setData('slug', e.target.value)} />
                                    </FormField>
                                    <FormField label="Badge" optionalLabel={t.optional}>
                                        <select className="brutal-input text-xs font-bold" value={taxForm.data.badge_variant} onChange={(e) => taxForm.setData('badge_variant', e.target.value as TaxonomyOption['badge_variant'])}>
                                            <option value="blue">Blue</option>
                                            <option value="sky">Sky</option>
                                            <option value="success">Success</option>
                                            <option value="warning">Warning</option>
                                            <option value="neutral">Neutral</option>
                                        </select>
                                    </FormField>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField label="Label (EN)" required requiredLabel={t.required} error={clientErrors.label_en}>
                                        <input placeholder="e.g. Core Stack" className="brutal-input text-xs" value={taxForm.data.label_en} onChange={(e) => taxForm.setData('label_en', e.target.value)} />
                                    </FormField>
                                    <FormField label="Label (ID)" required requiredLabel={t.required} error={clientErrors.label_id}>
                                        <input placeholder="Contoh: Teknologi Inti" className="brutal-input text-xs" value={taxForm.data.label_id} onChange={(e) => taxForm.setData('label_id', e.target.value)} />
                                    </FormField>
                                </div>
                                <div className="flex justify-end gap-2">
                                    {taxForm.data.id && (
                                        <button type="button" onClick={() => taxForm.reset()} className="brutal-btn bg-surface text-ink px-3 py-1.5 text-xs">{t.cancel}</button>
                                    )}
                                    <button type="submit" disabled={taxForm.processing} className="brutal-btn bg-brand-blue text-white px-4 py-1.5 text-xs">
                                        {taxForm.data.id ? t.save : t.addNew}
                                    </button>
                                </div>
                            </form>

                            <div className="border-2 border-border-hard divide-y-2 divide-border-hard max-h-72 overflow-y-auto">
                                {taxonomyOptions.map((o) => (
                                    <div key={o.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-surface">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <BrutalBadge variant={o.badge_variant}>{o.group}</BrutalBadge>
                                                <span className="font-bold truncate">{o.label_en} / {o.label_id}</span>
                                            </div>
                                            <p className="font-mono text-[10px] text-ink-muted mt-0.5">key: {o.slug}</p>
                                        </div>
                                        <div className="flex gap-1.5 shrink-0">
                                            <button type="button" onClick={() => taxForm.setData({ id: o.id, group: o.group, slug: o.slug, label_en: o.label_en, label_id: o.label_id, badge_variant: o.badge_variant, sort_order: o.sort_order, is_active: o.is_active })} className="brutal-btn bg-surface-alt text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/taxonomy/${o.id}`, name: o.label_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </BrutalCard>
                    </div>
                ) : (
                    <>
                        <BrutalCard className="overflow-hidden">
                            <div className="overflow-x-auto">
                                {tab === 'experience' && (
                                    <table className="w-full text-left border-collapse min-w-[700px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Peran & Instansi' : 'Role & Organization'}</th>
                                                <th className="px-3 py-3">{isId ? 'Tipe & Skema' : 'Type & Mode'}</th>
                                                <th className="px-3 py-3">{isId ? 'Lokasi & Stack' : 'Location & Stack'}</th>
                                                <th className="px-3 py-3">{isId ? 'Periode' : 'Period'}</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {experiences.data.map((e, i) => (
                                                <tr key={e.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String((experiences.current_page - 1) * experiences.per_page + i + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-2.5 max-w-[280px]">
                                                        <strong className="block truncate">{isId ? e.role_id : e.role_en}</strong>
                                                        <span className="text-ink-muted truncate block">{e.organization}</span>
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <div className="flex flex-wrap gap-1">
                                                            <BrutalBadge variant="sky">{e.type}</BrutalBadge>
                                                            <BrutalBadge variant="neutral">{e.employment_mode === 'remote' ? 'WFH / Remote' : e.employment_mode === 'onsite' ? 'WFO / Onsite' : 'Hybrid'}</BrutalBadge>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono text-[11px] text-ink-muted">
                                                        <span className="block truncate max-w-[180px]">{e.location || '-'}</span>
                                                        <span className="text-[10px]">
                                                            {(e.achievements_en || []).length} {isId ? 'poin' : 'pts'} | {(e.skills || []).length} stack
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2.5 font-mono">{e.started_at?.slice(0, 7)} – {e.is_current ? 'Present' : e.ended_at?.slice(0, 7)}</td>
                                                    <td className="px-3 py-2.5">
                                                        <BrutalBadge variant={e.is_current ? 'success' : 'neutral'}>
                                                            {e.is_current ? 'ACTIVE' : 'COMPLETED'}
                                                        </BrutalBadge>
                                                    </td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => openEditExp(e)} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/journey/experience/${e.id}`, name: e.role_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'education' && (
                                    <table className="w-full text-left border-collapse min-w-[720px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Institusi' : 'Institution'}</th>
                                                <th className="px-3 py-3">{isId ? 'Gelar & Bidang' : 'Degree & Field'}</th>
                                                <th className="px-3 py-3">{isId ? 'IPK / Nilai' : 'GPA / Score'}</th>
                                                <th className="px-3 py-3">{isId ? 'Periode' : 'Period'}</th>
                                                <th className="px-3 py-3">Status</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {educations.data.map((e, i) => {
                                                const gpaText = e.gpa
                                                    ? e.gpa.includes('/') || !e.gpa_max
                                                        ? e.gpa
                                                        : `${e.gpa}/${e.gpa_max}`
                                                    : null;
                                                return (
                                                    <tr key={e.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                        <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                            {String((educations.current_page - 1) * educations.per_page + i + 1).padStart(2, '0')}
                                                        </td>
                                                        <td className="px-3 py-2.5 max-w-[240px]">
                                                            <strong className="block truncate">{e.institution}</strong>
                                                            {(isId ? e.description_id : e.description_en) && (
                                                                <span className="block text-[11px] text-ink-muted truncate">
                                                                    {isId ? e.description_id : e.description_en}
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2.5">{isId ? `${e.degree_id} — ${e.field_id}` : `${e.degree_en} — ${e.field_en}`}</td>
                                                        <td className="px-3 py-2.5 font-mono">
                                                            {gpaText ? (
                                                                <div className="flex items-center gap-1">
                                                                    <BrutalBadge variant={e.show_gpa ? 'sky' : 'neutral'}>{gpaText}</BrutalBadge>
                                                                    {!e.show_gpa && <span className="text-[10px] text-ink-muted">(hidden)</span>}
                                                                </div>
                                                            ) : (
                                                                <span className="text-ink-muted">-</span>
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2.5 font-mono">{e.started_at?.slice(0, 4)} – {e.is_current ? 'Present' : e.ended_at?.slice(0, 4)}</td>
                                                        <td className="px-3 py-2.5">
                                                            <BrutalBadge variant={e.is_current ? 'success' : 'blue'}>
                                                                {e.is_current ? 'ACTIVE' : 'GRADUATED'}
                                                            </BrutalBadge>
                                                        </td>
                                                        <td className="px-3 py-2.5 text-right">
                                                            <div className="inline-flex gap-1.5">
                                                                <button type="button" onClick={() => openEditEdu(e)} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                                <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/journey/education/${e.id}`, name: e.institution })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'certifications' && (
                                    <table className="w-full text-left border-collapse min-w-[700px]">
                                        <thead>
                                            <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                <th className="px-3 py-3 w-12">No</th>
                                                <th className="px-3 py-3">{isId ? 'Sertifikat' : 'Certificate'}</th>
                                                <th className="px-3 py-3">{isId ? 'Penerbit' : 'Issuer'}</th>
                                                <th className="px-3 py-3">{isId ? 'Kategori' : 'Category'}</th>
                                                <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {certifications.data.map((c, i) => (
                                                <tr key={c.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                    <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                        {String((certifications.current_page - 1) * certifications.per_page + i + 1).padStart(2, '0')}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-bold max-w-[300px] truncate" title={c.title_en}>{isId ? c.title_id : c.title_en}</td>
                                                    <td className="px-3 py-2.5">{c.issuer}</td>
                                                    <td className="px-3 py-2.5"><BrutalBadge variant="blue">{c.category}</BrutalBadge></td>
                                                    <td className="px-3 py-2.5 text-right">
                                                        <div className="inline-flex gap-1.5">
                                                            <button type="button" onClick={() => openEditCert(c)} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                            <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/journey/certification/${c.id}`, name: c.title_en })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}

                                {tab === 'skills' && (
                                    <div>
                                        <div className="px-4 py-2.5 bg-surface-alt border-b-2 border-border-hard flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                                            <span className="font-bold text-ink">
                                                {isId
                                                    ? `Slot Keahlian di Homepage: ${homepageSkillsCount} / ${homepageSkillsLimit}`
                                                    : `Homepage Featured Skills Quota: ${homepageSkillsCount} / ${homepageSkillsLimit}`}
                                            </span>
                                            <BrutalBadge variant={homepageSkillsCount >= homepageSkillsLimit ? 'warning' : 'success'}>
                                                {homepageSkillsCount >= homepageSkillsLimit
                                                    ? isId
                                                        ? 'KUOTA PENUH (12/12)'
                                                        : 'QUOTA FULL (12/12)'
                                                    : isId
                                                      ? `SISA ${homepageSkillsLimit - homepageSkillsCount} SLOT`
                                                      : `${homepageSkillsLimit - homepageSkillsCount} SLOTS LEFT`}
                                            </BrutalBadge>
                                        </div>
                                        <table className="w-full text-left border-collapse min-w-[700px]">
                                            <thead>
                                                <tr className="bg-brand-blue text-white font-mono text-xs uppercase border-b-2 border-border-hard">
                                                    <th className="px-3 py-3 w-12">No</th>
                                                    <th className="px-3 py-3">Skill</th>
                                                    <th className="px-3 py-3">{isId ? 'Domain' : 'Domain'}</th>
                                                    <th className="px-3 py-3">{isId ? 'Tier Dinamis' : 'Dynamic Tier'}</th>
                                                    <th className="px-3 py-3">{isId ? 'Bukti DB Otomatis' : 'Auto DB Proof'}</th>
                                                    <th className="px-3 py-3">Homepage</th>
                                                    <th className="px-3 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {skills.data.map((s, i) => (
                                                    <tr key={s.id} className="border-b-2 border-border-hard text-xs hover:bg-surface-alt/70">
                                                        <td className="px-3 py-2.5 font-mono font-bold text-brand-blue">
                                                            {String((skills.current_page - 1) * skills.per_page + i + 1).padStart(2, '0')}
                                                        </td>
                                                        <td className="px-3 py-2.5 font-bold">
                                                            {s.name} {s.is_core && <BrutalBadge variant="warning" className="ml-1">CORE</BrutalBadge>}
                                                        </td>
                                                        <td className="px-3 py-2.5">{(isId ? s.category?.name_id : s.category?.name_en) || '-'}</td>
                                                        <td className="px-3 py-2.5"><BrutalBadge variant="sky">{resolveTierLabel(s.proficiency_tier)}</BrutalBadge></td>
                                                        <td className="px-3 py-2.5 font-mono text-ink-muted">
                                                            {s.projects_count ?? 0} Proj | {s.certifications_count ?? 0} Cert | {s.experiences_count ?? 0} Role
                                                        </td>
                                                        <td className="px-3 py-2.5">
                                                            <BrutalBadge variant={s.show_on_homepage ? 'success' : 'neutral'}>
                                                                {s.show_on_homepage ? (isId ? 'TAMPIL' : 'SHOWN') : (isId ? 'TIDAK' : 'HIDDEN')}
                                                            </BrutalBadge>
                                                        </td>
                                                        <td className="px-3 py-2.5 text-right">
                                                            <div className="inline-flex gap-1.5">
                                                                <button type="button" onClick={() => openEditSkill(s)} className="brutal-btn bg-surface text-ink p-1.5"><Edit3 className="w-3.5 h-3.5" /></button>
                                                                <button type="button" onClick={() => setDeleteTarget({ url: `/${prefix}/journey/skill/${s.id}`, name: s.name })} className="brutal-btn bg-red-700 text-white p-1.5"><Trash2 className="w-3.5 h-3.5" /></button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </BrutalCard>

                        {tab === 'experience' && <BrutalPagination paginated={experiences} locale={locale} onPageChange={(exp_page) => navigate({ exp_page }, true)} />}
                        {tab === 'education' && <BrutalPagination paginated={educations} locale={locale} onPageChange={(edu_page) => navigate({ edu_page }, true)} />}
                        {tab === 'certifications' && <BrutalPagination paginated={certifications} locale={locale} onPageChange={(cert_page) => navigate({ cert_page }, true)} />}
                        {tab === 'skills' && <BrutalPagination paginated={skills} locale={locale} onPageChange={(skill_page) => navigate({ skill_page }, true)} />}
                    </>
                )}
            </div>

            {/* Create / Edit Modal with Unsaved Changes Guard + Client Validation */}
            <BrutalModal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                isDirty={isModalDirty}
                locale={locale}
                title={`${editId ? t.edit : t.addNew} ${tab}`}
                maxWidth="max-w-4xl"
            >
                {tab === 'experience' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(expForm.data as unknown as Record<string, unknown>, {
                                role_en: { required: true, maxLength: 160, labelEn: 'Role (EN)', labelId: 'Peran (EN)' },
                                role_id: { required: true, maxLength: 160, labelEn: 'Role (ID)', labelId: 'Peran (ID)' },
                                organization: { required: true, maxLength: 160, labelEn: 'Organization', labelId: 'Instansi' },
                                started_at: { required: true, labelEn: 'Start Date', labelId: 'Tanggal Mulai' },
                                proof_url: { url: true, maxLength: 500, labelEn: 'Proof URL', labelId: 'URL Bukti' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            expForm.transform((d) => ({
                                ...d,
                                achievements_en: d.achievements_en.map((x) => x.trim()).filter(Boolean),
                                achievements_id: d.achievements_id.map((x) => x.trim()).filter(Boolean),
                            }));
                            const url = editId ? `/${prefix}/journey/experience/${editId}` : `/${prefix}/journey/experience`;
                            (editId ? expForm.put : expForm.post)(url, { onSuccess: () => setModalOpen(false) });
                        }}
                        noValidate
                        className="space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            <FormField label={isId ? 'Tipe' : 'Type'} required requiredLabel={t.required}>
                                <select className="brutal-input text-xs font-bold" value={expForm.data.type} onChange={(e) => expForm.setData('type', e.target.value)}>
                                    {expTypes.map((o) => <option key={o.slug} value={o.slug}>{isId ? o.label_id : o.label_en}</option>)}
                                </select>
                            </FormField>
                            <FormField label={isId ? 'Skema Kerja (WFO/WFH/Hybrid)' : 'Work Mode (Onsite/Remote/Hybrid)'} required requiredLabel={t.required}>
                                <select className="brutal-input text-xs font-bold" value={expForm.data.employment_mode} onChange={(e) => expForm.setData('employment_mode', e.target.value)}>
                                    <option value="onsite">WFO / Onsite</option>
                                    <option value="remote">WFH / Remote</option>
                                    <option value="hybrid">Hybrid</option>
                                </select>
                            </FormField>
                            <FormField label={isId ? 'Lokasi' : 'Location'} optionalLabel={t.optional}>
                                <input name="location" placeholder="Contoh: Jakarta / Bali / Remote" className="brutal-input text-xs" value={expForm.data.location} onChange={(e) => expForm.setData('location', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Organization" required requiredLabel={t.required} error={clientErrors.organization}>
                                <input name="organization" placeholder="Contoh: PT Aplikasi Dagang Teknologi" className="brutal-input text-xs" value={expForm.data.organization} onChange={(e) => expForm.setData('organization', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'URL Bukti / Surat / Sertifikat' : 'Proof / Verification URL'} optionalLabel={t.optional} error={clientErrors.proof_url}>
                                <input name="proof_url" placeholder="https://linkedin.com/in/... atau tautan bukti resmi" className="brutal-input text-xs font-mono" value={expForm.data.proof_url} onChange={(e) => expForm.setData('proof_url', e.target.value)} />
                            </FormField>
                            <FormField label="Role (EN)" required requiredLabel={t.required} error={clientErrors.role_en}>
                                <input name="role_en" placeholder="e.g. Software Engineer & AI Automation" className="brutal-input text-xs" value={expForm.data.role_en} onChange={(e) => expForm.setData('role_en', e.target.value)} />
                            </FormField>
                            <FormField label="Role (ID)" required requiredLabel={t.required} error={clientErrors.role_id}>
                                <input name="role_id" placeholder="Contoh: Software Engineer & Otomasi AI" className="brutal-input text-xs" value={expForm.data.role_id} onChange={(e) => expForm.setData('role_id', e.target.value)} />
                            </FormField>
                            <FormField label="Start Date" required requiredLabel={t.required} error={clientErrors.started_at}>
                                <input type="date" placeholder="YYYY-MM-DD" className="brutal-input text-xs" value={expForm.data.started_at} onChange={(e) => expForm.setData('started_at', e.target.value)} />
                            </FormField>
                            <FormField label="End Date" optionalLabel={t.optional}>
                                <input type="date" placeholder="YYYY-MM-DD" disabled={expForm.data.is_current} className="brutal-input text-xs disabled:opacity-50" value={expForm.data.is_current ? '' : expForm.data.ended_at} onChange={(e) => expForm.setData('ended_at', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <FormField label="Summary (EN)" optionalLabel={t.optional}>
                                <textarea rows={3} placeholder="Key responsibilities and measurable engineering impact..." className="brutal-input text-xs" value={expForm.data.summary_en} onChange={(e) => expForm.setData('summary_en', e.target.value)} />
                            </FormField>
                            <FormField label="Summary (ID)" optionalLabel={t.optional}>
                                <textarea rows={3} placeholder="Ringkasan tanggung jawab utama dan dampak terukur..." className="brutal-input text-xs" value={expForm.data.summary_id} onChange={(e) => expForm.setData('summary_id', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t-2 border-border-hard">
                            <BulletListRepeater
                                label="Key Achievements & Impact (EN)"
                                items={expForm.data.achievements_en}
                                placeholder="e.g. Engineered RAG pipeline reducing response latency by 40%..."
                                addLabel={isId ? 'Tambah Poin (EN)' : 'Add Impact Point'}
                                onChange={(next) => expForm.setData('achievements_en', next)}
                            />
                            <BulletListRepeater
                                label="Pencapaian & Dampak Utama (ID)"
                                items={expForm.data.achievements_id}
                                placeholder="Contoh: Merancang arsitektur RAG untuk otomasi operasional..."
                                addLabel={isId ? 'Tambah Poin (ID)' : 'Add Point (ID)'}
                                onChange={(next) => expForm.setData('achievements_id', next)}
                            />
                        </div>
                        <div className="pt-2 border-t-2 border-border-hard">
                            <SkillPickerWithQuickAdd
                                selectedIds={expForm.data.skill_ids}
                                skills={allSkills}
                                skillCategories={skillCategories}
                                adminPrefix={prefix}
                                locale={locale}
                                label={isId ? 'Tech Stack yang Digunakan' : 'Tech Stack Used'}
                                onChange={(ids) => expForm.setData('skill_ids', ids)}
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-border-hard">
                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-xs font-bold">
                                    <input type="checkbox" checked={expForm.data.is_current} onChange={(e) => expForm.setData('is_current', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                    {isId ? 'Masih berjalan hingga saat ini' : 'Currently active role'}
                                </label>
                                <label className="flex items-center gap-2 text-xs font-bold">
                                    <input type="checkbox" checked={expForm.data.is_featured} onChange={(e) => expForm.setData('is_featured', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                    {isId ? 'Unggulan di Beranda' : 'Featured on Homepage'}
                                </label>
                                <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-[11px] font-bold uppercase text-ink-muted">Sort</span>
                                    <input type="number" min={0} placeholder="1" className="brutal-input w-16 py-1 text-xs font-mono" value={expForm.data.sort_order} onChange={(e) => expForm.setData('sort_order', Number(e.target.value))} />
                                </div>
                            </div>
                            <button type="submit" disabled={expForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{expForm.processing ? t.saving : t.save}</button>
                        </div>
                    </form>
                )}

                {tab === 'education' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(eduForm.data as unknown as Record<string, unknown>, {
                                institution: { required: true, maxLength: 160, labelEn: 'Institution', labelId: 'Institusi' },
                                degree_en: { required: true, maxLength: 120, labelEn: 'Degree (EN)', labelId: 'Gelar (EN)' },
                                degree_id: { required: true, maxLength: 120, labelEn: 'Degree (ID)', labelId: 'Gelar (ID)' },
                                field_en: { required: true, maxLength: 160, labelEn: 'Field (EN)', labelId: 'Jurusan (EN)' },
                                field_id: { required: true, maxLength: 160, labelEn: 'Field (ID)', labelId: 'Jurusan (ID)' },
                                started_at: { required: true, labelEn: 'Start Date', labelId: 'Tanggal Mulai' },
                                description_en: { maxLength: 500, labelEn: 'Description (EN)', labelId: 'Deskripsi (EN)' },
                                description_id: { maxLength: 500, labelEn: 'Description (ID)', labelId: 'Deskripsi (ID)' },
                                project_url: { url: true, maxLength: 500, labelEn: 'Thesis/Project URL', labelId: 'URL Skripsi/Proyek' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            eduForm.transform((d) => ({
                                ...d,
                                coursework_en: d.coursework_en.map((x) => x.trim()).filter(Boolean),
                                coursework_id: d.coursework_id.map((x) => x.trim()).filter(Boolean),
                                achievements_en: d.achievements_en.map((x) => x.trim()).filter(Boolean),
                                achievements_id: d.achievements_id.map((x) => x.trim()).filter(Boolean),
                            }));
                            const url = editId ? `/${prefix}/journey/education/${editId}` : `/${prefix}/journey/education`;
                            (editId ? eduForm.put : eduForm.post)(url, { onSuccess: () => setModalOpen(false) });
                        }}
                        noValidate
                        className="space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Institution" required requiredLabel={t.required} error={clientErrors.institution}>
                                <input name="institution" placeholder="e.g. Politeknik Negeri Indramayu" className="brutal-input text-xs" value={eduForm.data.institution} onChange={(e) => eduForm.setData('institution', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'Lokasi' : 'Location'} optionalLabel={t.optional}>
                                <input name="location" placeholder="Contoh: Indramayu, Jawa Barat" className="brutal-input text-xs" value={eduForm.data.location} onChange={(e) => eduForm.setData('location', e.target.value)} />
                            </FormField>
                            <FormField label="Degree (EN)" required requiredLabel={t.required} error={clientErrors.degree_en}>
                                <input name="degree_en" placeholder="e.g. B.App.Sc (D4)" className="brutal-input text-xs" value={eduForm.data.degree_en} onChange={(e) => eduForm.setData('degree_en', e.target.value)} />
                            </FormField>
                            <FormField label="Degree (ID)" required requiredLabel={t.required} error={clientErrors.degree_id}>
                                <input name="degree_id" placeholder="Contoh: Sarjana Terapan (D4)" className="brutal-input text-xs" value={eduForm.data.degree_id} onChange={(e) => eduForm.setData('degree_id', e.target.value)} />
                            </FormField>
                            <FormField label="Field (EN)" required requiredLabel={t.required} error={clientErrors.field_en}>
                                <input name="field_en" placeholder="e.g. Smart City Information Systems" className="brutal-input text-xs" value={eduForm.data.field_en} onChange={(e) => eduForm.setData('field_en', e.target.value)} />
                            </FormField>
                            <FormField label="Field (ID)" required requiredLabel={t.required} error={clientErrors.field_id}>
                                <input name="field_id" placeholder="Contoh: Sistem Informasi Kota Cerdas" className="brutal-input text-xs" value={eduForm.data.field_id} onChange={(e) => eduForm.setData('field_id', e.target.value)} />
                            </FormField>
                            <FormField label="Start Date" required requiredLabel={t.required} error={clientErrors.started_at}>
                                <input type="date" placeholder="YYYY-MM-DD" className="brutal-input text-xs" value={eduForm.data.started_at} onChange={(e) => eduForm.setData('started_at', e.target.value)} />
                            </FormField>
                            <FormField label="End Date" optionalLabel={t.optional}>
                                <input type="date" placeholder="YYYY-MM-DD" disabled={eduForm.data.is_current} className="brutal-input text-xs disabled:opacity-50" value={eduForm.data.is_current ? '' : eduForm.data.ended_at} onChange={(e) => eduForm.setData('ended_at', e.target.value)} />
                            </FormField>
                            <FormField
                                label={isId ? 'IPK / Nilai (x / y)' : 'GPA / Score (x / y)'}
                                optionalLabel={t.optional}
                                hint={
                                    eduForm.data.gpa.trim()
                                        ? `${isId ? 'Pratinjau' : 'Preview'}: ${eduForm.data.gpa.trim()}${eduForm.data.gpa_max.trim() ? `/${eduForm.data.gpa_max.trim()}` : ''}`
                                        : isId
                                          ? 'Contoh: 3.90 / 4.00 atau 92.5 / 100'
                                          : 'e.g. 3.90 / 4.00 or 92.5 / 100'
                                }
                            >
                                <div className="flex items-center gap-2">
                                    <input
                                        name="gpa"
                                        maxLength={20}
                                        placeholder="3.90"
                                        className="brutal-input text-xs font-mono flex-1"
                                        value={eduForm.data.gpa}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            eduForm.setData('gpa', v);
                                            if (v.trim() !== '' && !eduForm.data.show_gpa) {
                                                eduForm.setData('show_gpa', true);
                                            }
                                        }}
                                    />
                                    <span className="font-mono font-bold text-base text-brand-blue select-none">/</span>
                                    <input
                                        name="gpa_max"
                                        maxLength={20}
                                        placeholder="4.00"
                                        className="brutal-input text-xs font-mono flex-1"
                                        value={eduForm.data.gpa_max}
                                        onChange={(e) => eduForm.setData('gpa_max', e.target.value)}
                                    />
                                </div>
                            </FormField>
                            <FormField label={isId ? 'URL Proyek Akhir / Skripsi' : 'Capstone / Thesis URL'} optionalLabel={t.optional} error={clientErrors.project_url}>
                                <input name="project_url" placeholder="https://github.com/... atau tautan publikasi" className="brutal-input text-xs font-mono" value={eduForm.data.project_url} onChange={(e) => eduForm.setData('project_url', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <FormField
                                label="Description (EN)"
                                optionalLabel={t.optional}
                                valueLength={eduForm.data.description_en.length}
                                maxLength={500}
                                error={clientErrors.description_en || eduForm.errors.description_en}
                                hint={isId ? 'Maks 500 karakter (ditampilkan ringkas maks 4 baris di halaman publik)' : 'Max 500 chars (clamped cleanly to 4 lines on public cards)'}
                            >
                                <textarea
                                    name="description_en"
                                    rows={3}
                                    maxLength={500}
                                    placeholder="Concise summary of your academic focus, thesis topic, or campus involvement..."
                                    className="brutal-input text-xs"
                                    value={eduForm.data.description_en}
                                    onChange={(e) => eduForm.setData('description_en', e.target.value)}
                                />
                            </FormField>
                            <FormField
                                label="Deskripsi (ID)"
                                optionalLabel={t.optional}
                                valueLength={eduForm.data.description_id.length}
                                maxLength={500}
                                error={clientErrors.description_id || eduForm.errors.description_id}
                                hint={isId ? 'Maks 500 karakter (ditampilkan ringkas maks 4 baris di halaman publik)' : 'Max 500 chars (clamped cleanly to 4 lines on public cards)'}
                            >
                                <textarea
                                    name="description_id"
                                    rows={3}
                                    maxLength={500}
                                    placeholder="Ringkasan fokus studi, topik proyek akhir, atau aktivitas akademik utama..."
                                    className="brutal-input text-xs"
                                    value={eduForm.data.description_id}
                                    onChange={(e) => eduForm.setData('description_id', e.target.value)}
                                />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t-2 border-border-hard">
                            <BulletListRepeater
                                label="Relevant Coursework (EN)"
                                items={eduForm.data.coursework_en}
                                placeholder="e.g. Machine Learning, Deep Learning, Distributed Systems"
                                addLabel={isId ? 'Tambah Matkul (EN)' : 'Add Course'}
                                onChange={(next) => eduForm.setData('coursework_en', next)}
                            />
                            <BulletListRepeater
                                label="Mata Kuliah Relevan (ID)"
                                items={eduForm.data.coursework_id}
                                placeholder="Contoh: Pembelajaran Mesin, Sistem Informasi Kota Cerdas"
                                addLabel={isId ? 'Tambah Matkul (ID)' : 'Add Course (ID)'}
                                onChange={(next) => eduForm.setData('coursework_id', next)}
                            />
                            <BulletListRepeater
                                label="Academic Achievements (EN)"
                                items={eduForm.data.achievements_en}
                                placeholder="e.g. Lead AI Capstone team at PIJAK x IBM SkillsBuild"
                                addLabel={isId ? 'Tambah Prestasi (EN)' : 'Add Achievement'}
                                onChange={(next) => eduForm.setData('achievements_en', next)}
                            />
                            <BulletListRepeater
                                label="Prestasi Akademik (ID)"
                                items={eduForm.data.achievements_id}
                                placeholder="Contoh: Memimpin tim capstone AI CITRA di PIJAK x IBM"
                                addLabel={isId ? 'Tambah Prestasi (ID)' : 'Add Achievement (ID)'}
                                onChange={(next) => eduForm.setData('achievements_id', next)}
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-border-hard">
                            <div className="flex flex-wrap items-center gap-4">
                                <label className="flex items-center gap-2 text-xs font-bold">
                                    <input type="checkbox" checked={eduForm.data.is_current} onChange={(e) => eduForm.setData('is_current', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                    {isId ? 'Sedang menempuh pendidikan' : 'Currently enrolled'}
                                </label>
                                <label className="flex items-center gap-2 text-xs font-bold">
                                    <input type="checkbox" checked={eduForm.data.show_gpa} onChange={(e) => eduForm.setData('show_gpa', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                    {isId ? 'Tampilkan IPK di halaman publik' : 'Display GPA publicly'}
                                </label>
                            </div>
                            <button type="submit" disabled={eduForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{eduForm.processing ? t.saving : t.save}</button>
                        </div>
                    </form>
                )}

                {tab === 'certifications' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(certForm.data as unknown as Record<string, unknown>, {
                                title_en: { required: true, maxLength: 180, labelEn: 'Title (EN)', labelId: 'Judul (EN)' },
                                title_id: { required: true, maxLength: 180, labelEn: 'Title (ID)', labelId: 'Judul (ID)' },
                                issuer: { required: true, maxLength: 140, labelEn: 'Issuer', labelId: 'Penerbit' },
                                credential_url: { url: true, maxLength: 500, labelEn: 'Credential URL', labelId: 'URL Kredensial' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/journey/certification/${editId}` : `/${prefix}/journey/certification`;
                            (editId ? certForm.put : certForm.post)(url, { onSuccess: () => setModalOpen(false) });
                        }}
                        noValidate
                        className="space-y-4"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Title (EN)" required requiredLabel={t.required} error={clientErrors.title_en}>
                                <input name="title_en" placeholder="e.g. Applied Machine Learning" className="brutal-input text-xs" value={certForm.data.title_en} onChange={(e) => certForm.setData('title_en', e.target.value)} />
                            </FormField>
                            <FormField label="Title (ID)" required requiredLabel={t.required} error={clientErrors.title_id}>
                                <input name="title_id" placeholder="Contoh: Machine Learning Terapan" className="brutal-input text-xs" value={certForm.data.title_id} onChange={(e) => certForm.setData('title_id', e.target.value)} />
                            </FormField>
                            <FormField label="Issuer" required requiredLabel={t.required} error={clientErrors.issuer}>
                                <input name="issuer" placeholder="e.g. Dicoding Indonesia / IBM" className="brutal-input text-xs" value={certForm.data.issuer} onChange={(e) => certForm.setData('issuer', e.target.value)} />
                            </FormField>
                            <FormField label="Category" required requiredLabel={t.required}>
                                <select className="brutal-input text-xs font-bold" value={certForm.data.category} onChange={(e) => certForm.setData('category', e.target.value)}>
                                    {certCategories.map((c) => <option key={c.slug} value={c.slug}>{isId ? c.label_id : c.label_en}</option>)}
                                </select>
                            </FormField>
                            <FormField label="Credential ID" optionalLabel={t.optional}>
                                <input name="credential_id" placeholder="e.g. GRX5O41M3P0M" className="brutal-input text-xs font-mono" value={certForm.data.credential_id} onChange={(e) => certForm.setData('credential_id', e.target.value)} />
                            </FormField>
                            <FormField label="Credential URL" optionalLabel={t.optional} error={clientErrors.credential_url}>
                                <input name="credential_url" placeholder="https://www.dicoding.com/certificates/..." className="brutal-input text-xs font-mono" value={certForm.data.credential_url} onChange={(e) => certForm.setData('credential_url', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'Tanggal Terbit' : 'Issued Date'} optionalLabel={t.optional}>
                                <input type="date" placeholder="YYYY-MM-DD" className="brutal-input text-xs" value={certForm.data.issued_at} onChange={(e) => certForm.setData('issued_at', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'Tanggal Kedaluwarsa' : 'Expiry Date'} optionalLabel={t.optional}>
                                <input type="date" placeholder="YYYY-MM-DD" className="brutal-input text-xs" value={certForm.data.expires_at} onChange={(e) => certForm.setData('expires_at', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'Gambar Sertifikat (Pilih atau Upload)' : 'Certificate Image (Pick or Upload)'} optionalLabel={t.optional}>
                                <ImagePickerWithUpload
                                    value={certForm.data.image_media_id}
                                    mediaImages={mediaImages}
                                    adminPrefix={prefix}
                                    folder="certifications"
                                    locale={locale}
                                    placeholder={isId ? 'Pilih gambar sertifikat...' : 'Select certificate image...'}
                                    onChange={(mediaId) => certForm.setData('image_media_id', mediaId)}
                                />
                            </FormField>
                            <FormField label="Sort Order" optionalLabel={t.optional}>
                                <input type="number" min={0} placeholder="1" className="brutal-input text-xs font-mono" value={certForm.data.sort_order} onChange={(e) => certForm.setData('sort_order', Number(e.target.value))} />
                            </FormField>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <FormField label="Description (EN)" optionalLabel={t.optional}>
                                <textarea rows={2} placeholder="Key competencies covered by this certification..." className="brutal-input text-xs" value={certForm.data.description_en} onChange={(e) => certForm.setData('description_en', e.target.value)} />
                            </FormField>
                            <FormField label="Description (ID)" optionalLabel={t.optional}>
                                <textarea rows={2} placeholder="Kompetensi utama yang diverifikasi oleh sertifikasi ini..." className="brutal-input text-xs" value={certForm.data.description_id} onChange={(e) => certForm.setData('description_id', e.target.value)} />
                            </FormField>
                        </div>
                        <div className="pt-2 border-t-2 border-border-hard">
                            <SkillPickerWithQuickAdd
                                selectedIds={certForm.data.skill_ids}
                                skills={allSkills}
                                skillCategories={skillCategories}
                                adminPrefix={prefix}
                                locale={locale}
                                label={isId ? 'Keahlian Terverifikasi' : 'Verified Skills'}
                                onChange={(ids) => certForm.setData('skill_ids', ids)}
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-border-hard">
                            <label className="flex items-center gap-2 text-xs font-bold">
                                <input type="checkbox" checked={certForm.data.is_featured} onChange={(e) => certForm.setData('is_featured', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                {isId ? 'Tampilkan sebagai Sertifikasi Unggulan' : 'Highlight as Featured Certification'}
                            </label>
                            <button type="submit" disabled={certForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{certForm.processing ? t.saving : t.save}</button>
                        </div>
                    </form>
                )}

                {tab === 'skills' && (
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            const errs = validateSchema(skillForm.data as unknown as Record<string, unknown>, {
                                name: { required: true, maxLength: 80, labelEn: 'Skill Name', labelId: 'Nama Keahlian' },
                            }, isId);
                            setClientErrors(errs);
                            if (Object.keys(errs).length > 0) { focusFirstError(errs); return; }
                            const url = editId ? `/${prefix}/journey/skill/${editId}` : `/${prefix}/journey/skill`;
                            (editId ? skillForm.put : skillForm.post)(url, { onSuccess: () => setModalOpen(false) });
                        }}
                        noValidate
                        className="space-y-3"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Skill Name" required requiredLabel={t.required} error={clientErrors.name}>
                                <input name="name" placeholder="e.g. Python, Flutter, Laravel" className="brutal-input text-xs" value={skillForm.data.name} onChange={(e) => skillForm.setData('name', e.target.value)} />
                            </FormField>
                            <FormField label="Domain Category" required requiredLabel={t.required}>
                                <select className="brutal-input text-xs font-bold" value={skillForm.data.skill_category_id} onChange={(e) => skillForm.setData('skill_category_id', Number(e.target.value))}>
                                    {skillCategories.map((c) => <option key={c.id} value={c.id}>{isId ? c.name_id : c.name_en}</option>)}
                                </select>
                            </FormField>
                            <FormField label={isId ? 'Tier Dinamis (Tanpa %)' : 'Dynamic Tier (No %)'} required requiredLabel={t.required}>
                                <select className="brutal-input text-xs font-bold" value={skillForm.data.proficiency_tier} onChange={(e) => skillForm.setData('proficiency_tier', e.target.value)}>
                                    {skillTiers.map((o) => <option key={o.slug} value={o.slug}>{isId ? o.label_id : o.label_en}</option>)}
                                </select>
                            </FormField>
                            <FormField label="Icon Slug (SimpleIcons)" optionalLabel={t.optional}>
                                <input placeholder="e.g. python, flutter, laravel" className="brutal-input text-xs font-mono" value={skillForm.data.icon_slug} onChange={(e) => skillForm.setData('icon_slug', e.target.value)} />
                            </FormField>
                            <FormField label={isId ? 'Lama Pengalaman (Tahun)' : 'Hands-on Years'} optionalLabel={t.optional}>
                                <input type="number" step="0.5" min={0.1} max={30} placeholder="1.5" className="brutal-input text-xs font-mono" value={skillForm.data.years_experience} onChange={(e) => skillForm.setData('years_experience', Number(e.target.value))} />
                            </FormField>
                        </div>
                        <div className="space-y-2 pt-2 border-t-2 border-border-hard">
                            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={skillForm.data.show_on_homepage}
                                    disabled={!editingSkillWasOnHome && homepageSkillsCount >= homepageSkillsLimit && !skillForm.data.show_on_homepage}
                                    onChange={(e) => skillForm.setData('show_on_homepage', e.target.checked)}
                                    className="w-4 h-4 accent-brand-blue disabled:opacity-50"
                                />
                                <span>
                                    {isId
                                        ? `Tampilkan di Homepage (${homepageSkillsCount}/${homepageSkillsLimit} terpakai)`
                                        : `Show on Homepage (${homepageSkillsCount}/${homepageSkillsLimit} used)`}
                                </span>
                            </label>
                            {!editingSkillWasOnHome && homepageSkillsCount >= homepageSkillsLimit && !skillForm.data.show_on_homepage && (
                                <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                                    {isId
                                        ? 'Batas maksimal 12 keahlian di Homepage sudah penuh. Nonaktifkan salah satu keahlian lain terlebih dahulu.'
                                        : 'Maximum limit of 12 skills on Homepage reached. Uncheck another skill first.'}
                                </p>
                            )}
                            {skillForm.errors.show_on_homepage && (
                                <p className="text-[11px] font-mono text-red-600 font-bold">{skillForm.errors.show_on_homepage}</p>
                            )}
                            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                                <input type="checkbox" checked={skillForm.data.is_core} onChange={(e) => skillForm.setData('is_core', e.target.checked)} className="w-4 h-4 accent-brand-blue" />
                                {isId ? 'Tandai sebagai Core Technology (Badge CORE)' : 'Mark as Core Technology (CORE Badge)'}
                            </label>
                        </div>
                        <button type="submit" disabled={skillForm.processing} className="brutal-btn bg-brand-blue text-white px-5 py-2 text-xs">{skillForm.processing ? t.saving : t.save}</button>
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
