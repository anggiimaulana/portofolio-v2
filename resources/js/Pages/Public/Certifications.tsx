import React, { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { Award, Calendar, ExternalLink, Eye, ShieldCheck } from 'lucide-react';
import { PublicLayout } from '@/Layouts/PublicLayout';
import { BrutalBadge, BrutalCard, BrutalModal, BrutalPagination, SectionHeader } from '@/components/BrutalUi';
import { FilterToolbar } from '@/components/FilterToolbar';
import { ShareAction } from '@/components/ShareAction';
import { DataTableSkeleton, GridCardsSkeleton } from '@/components/BrutalSkeleton';
import { useRealtimeFilter } from '@/lib/realtimeCache';
import type { Certification, Paginated, SharedPageProps } from '@/types';

interface CertProps {
    certifications: Paginated<Certification>;
    issuers: string[];
    categories: string[];
    selectedCert: Certification | null;
    filters: {
        q: string;
        issuer: string;
        category: string;
        year: string;
        sort: string;
        view: 'grid' | 'table';
        per_page: number;
        cert: string;
    };
}

export default function CertificationsPage({
    certifications,
    issuers,
    categories,
    selectedCert,
    filters,
}: CertProps) {
    const { locale, site } = usePage<SharedPageProps>().props;
    const isId = locale === 'id';
    const [q, setQ] = useState(filters.q || '');
    const [modalCert, setModalCert] = useState<Certification | null>(selectedCert);
    const { isLoading, navigate, reset } = useRealtimeFilter('/certifications', filters);
    const hdr = site.pageHeaders?.certifications;

    useEffect(() => {
        setQ(filters.q || '');
    }, [filters.q]);

    const apply = (patch: Record<string, string | number>) => {
        navigate(patch, true);
    };

    const openLightbox = (cert: Certification) => {
        setModalCert(cert);
        const url = new URL(window.location.href);
        url.searchParams.set('cert', cert.slug);
        window.history.replaceState({}, '', url.toString());
    };

    const closeLightbox = () => {
        setModalCert(null);
        const url = new URL(window.location.href);
        url.searchParams.delete('cert');
        window.history.replaceState({}, '', url.toString());
    };

    const activeFilterCount = [filters.category, filters.issuer, filters.sort !== 'latest' ? filters.sort : ''].filter(Boolean).length;

    return (
        <PublicLayout>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
                <SectionHeader
                    as="h1"
                    eyebrow={hdr ? (isId ? hdr.eyebrow_id : hdr.eyebrow_en) : isId ? 'KREDENSIAL RESMI' : 'VERIFIED CREDENTIALS'}
                    title={hdr ? (isId ? hdr.title_id : hdr.title_en) : isId ? 'Sertifikasi & Pelatihan Terverifikasi' : 'Verified Certifications & Credentials'}
                    subtitle={
                        hdr
                            ? isId
                                ? hdr.subtitle_id
                                : hdr.subtitle_en
                            : isId
                              ? 'Klik kartu sertifikat untuk pratinjau resolusi penuh, nomor kredensial, dan tautan verifikasi resmi penerbit.'
                              : 'Inspect full-resolution certificates, official credential IDs, linked skills, and direct issuer verification links.'
                    }
                />

                {/* Unified 1-Section Control Bar */}
                <FilterToolbar
                    locale={locale}
                    searchValue={q}
                    searchPlaceholder={isId ? 'Cari judul sertifikat, penerbit, atau ID...' : 'Search certificate title, issuer, or ID...'}
                    onSearchChange={(val) => {
                        setQ(val);
                        navigate({ q: val }, false);
                    }}
                    onSearchSubmit={() => apply({ q })}
                    activeTab={filters.category}
                    onTabChange={(category) => apply({ category })}
                    tabs={[
                        { value: '', label: isId ? 'Semua Kategori' : 'All Categories' },
                        ...categories.map((c) => ({ value: c, label: c })),
                    ]}
                    selects={[
                        {
                            key: 'issuer',
                            value: filters.issuer,
                            label: isId ? 'Filter penerbit' : 'Filter issuer',
                            onChange: (issuer) => apply({ issuer }),
                            options: [
                                { value: '', label: isId ? 'Semua Penerbit' : 'All Issuers' },
                                ...issuers.map((i) => ({ value: i, label: i })),
                            ],
                        },
                        {
                            key: 'sort',
                            value: filters.sort,
                            label: isId ? 'Urutkan sertifikat' : 'Sort certificates',
                            onChange: (sort) => apply({ sort }),
                            options: [
                                { value: 'latest', label: isId ? 'Urut: Terbaru' : 'Sort: Latest' },
                                { value: 'oldest', label: isId ? 'Urut: Terlama' : 'Sort: Oldest' },
                                { value: 'az', label: 'Sort: A - Z' },
                            ],
                        },
                    ]}
                    viewMode={filters.view}
                    onViewModeChange={(view) => apply({ view })}
                    perPage={filters.per_page}
                    onPerPageChange={(per_page) => apply({ per_page })}
                    activeFilterCount={activeFilterCount}
                    onReset={() => {
                        setQ('');
                        reset();
                    }}
                    className="mb-8"
                />

                {isLoading ? (
                    filters.view === 'table' ? <DataTableSkeleton rows={6} cols={5} /> : <GridCardsSkeleton count={6} cols={3} />
                ) : filters.view === 'table' ? (
                    <BrutalCard className="overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[760px]">
                                <thead>
                                    <tr className="bg-brand-blue text-white border-b-2 border-border-hard font-mono text-xs uppercase">
                                        <th className="px-4 py-3 w-14">No</th>
                                        <th className="px-4 py-3">{isId ? 'Sertifikat' : 'Certificate'}</th>
                                        <th className="px-4 py-3">{isId ? 'Penerbit' : 'Issuer'}</th>
                                        <th className="px-4 py-3">Credential ID</th>
                                        <th className="px-4 py-3">{isId ? 'Tanggal' : 'Issued'}</th>
                                        <th className="px-4 py-3 text-right">{isId ? 'Aksi' : 'Actions'}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {certifications.data.map((cert, idx) => {
                                        const no = (certifications.current_page - 1) * certifications.per_page + idx + 1;
                                        return (
                                            <tr key={cert.id} className="border-b-2 border-border-hard hover:bg-surface-alt/70">
                                                <td className="px-4 py-3 font-mono font-bold text-xs text-brand-blue">{String(no).padStart(2, '0')}</td>
                                                <td className="px-4 py-3">
                                                    <p className="font-display font-bold text-sm text-ink">{isId ? cert.title_id : cert.title_en}</p>
                                                    <BrutalBadge variant="sky" className="mt-1">{cert.category}</BrutalBadge>
                                                </td>
                                                <td className="px-4 py-3 text-xs font-bold">{cert.issuer}</td>
                                                <td className="px-4 py-3 font-mono text-xs">{cert.credential_id || 'N/A'}</td>
                                                <td className="px-4 py-3 font-mono text-xs">{cert.issued_at?.slice(0, 10) || '-'}</td>
                                                <td className="px-4 py-3 text-right">
                                                    <div className="inline-flex gap-2">
                                                        <button type="button" onClick={() => openLightbox(cert)} className="brutal-btn bg-surface text-ink px-2.5 py-1.5 text-xs">
                                                            <Eye className="w-3.5 h-3.5 text-brand-blue" />
                                                            <span>Preview</span>
                                                        </button>
                                                        {cert.credential_url && (
                                                            <a href={cert.credential_url} target="_blank" rel="noopener noreferrer" className="brutal-btn bg-brand-blue text-white px-2.5 py-1.5 text-xs">
                                                                <span>Verify</span>
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                            </a>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </BrutalCard>
                ) : (
                    <div className="centered-grid-3">
                        {certifications.data.map((cert) => (
                            <BrutalCard key={cert.id} hover className="flex flex-col overflow-hidden">
                                <button
                                    type="button"
                                    onClick={() => openLightbox(cert)}
                                    className="block w-full aspect-[16/10] border-b-2 border-border-hard bg-surface-alt overflow-hidden cursor-pointer"
                                >
                                    <img
                                        src={cert.image?.url || '/storage/legacy/certification/ml-terapan.png'}
                                        alt={isId ? cert.title_id : cert.title_en}
                                        loading="lazy"
                                        className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                                    />
                                </button>
                                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2">
                                            <BrutalBadge variant="blue">
                                                <ShieldCheck className="w-3 h-3" />
                                                {cert.category}
                                            </BrutalBadge>
                                            <span className="font-mono text-xs text-ink-muted">{cert.issued_at?.slice(0, 7)}</span>
                                        </div>
                                        <h2 className="font-display font-bold text-base text-ink leading-snug">
                                            {isId ? cert.title_id : cert.title_en}
                                        </h2>
                                        <p className="text-xs font-bold text-brand-blue mt-1">{cert.issuer}</p>
                                        <p className="mt-2 text-xs text-ink-muted line-clamp-3">
                                            {isId ? cert.description_id : cert.description_en}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 pt-2 border-t-2 border-border-hard">
                                        <button type="button" onClick={() => openLightbox(cert)} className="brutal-btn flex-1 bg-surface-alt text-ink py-2 text-xs">
                                            <Award className="w-3.5 h-3.5 text-brand-blue" />
                                            <span>{isId ? 'Lihat Sertifikat' : 'Inspect'}</span>
                                        </button>
                                        {cert.credential_url && (
                                            <a href={cert.credential_url} target="_blank" rel="noopener noreferrer" className="brutal-btn bg-brand-blue text-white px-3.5 py-2 text-xs">
                                                <span>Verify</span>
                                                <ExternalLink className="w-3.5 h-3.5" />
                                            </a>
                                        )}
                                    </div>
                                </div>
                            </BrutalCard>
                        ))}
                    </div>
                )}

                <BrutalPagination paginated={certifications} onPageChange={(page) => apply({ page })} />
            </div>

            {/* URL-Synced Lightbox Modal */}
            <BrutalModal
                open={Boolean(modalCert)}
                onClose={closeLightbox}
                title={modalCert ? (isId ? modalCert.title_id : modalCert.title_en) : ''}
                maxWidth="max-w-3xl"
            >
                {modalCert && (
                    <div className="space-y-4">
                        <div className="border-2 border-border-hard bg-surface-alt overflow-hidden">
                            <img
                                src={modalCert.image?.url || '/storage/legacy/certification/ml-terapan.png'}
                                alt={modalCert.title_en}
                                className="w-full max-h-[55vh] object-contain"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                            <div className="p-3 border-2 border-border-hard bg-surface-alt">
                                <span className="text-ink-muted block uppercase">Issuer</span>
                                <span className="font-bold text-ink">{modalCert.issuer}</span>
                            </div>
                            <div className="p-3 border-2 border-border-hard bg-surface-alt">
                                <span className="text-ink-muted block uppercase">Credential ID</span>
                                <span className="font-bold text-brand-blue">{modalCert.credential_id || 'Verified'}</span>
                            </div>
                            <div className="p-3 border-2 border-border-hard bg-surface-alt">
                                <span className="text-ink-muted block uppercase inline-flex items-center gap-1">
                                    <Calendar className="w-3 h-3" /> Issued
                                </span>
                                <span className="font-bold text-ink">{modalCert.issued_at?.slice(0, 10) || '-'}</span>
                            </div>
                        </div>
                        <p className="text-sm text-ink-muted leading-relaxed">
                            {isId ? modalCert.description_id : modalCert.description_en}
                        </p>
                        {(modalCert.skills || []).length > 0 && (
                            <div className="flex flex-wrap gap-2">
                                {modalCert.skills!.map((sk) => (
                                    <Link
                                        key={sk.id}
                                        href={`/projects?tech=${sk.slug}`}
                                        className="px-2.5 py-1 text-xs font-mono font-bold border-2 border-border-hard bg-surface hover:bg-brand-tint"
                                    >
                                        {sk.name}
                                    </Link>
                                ))}
                            </div>
                        )}
                        <div className="pt-2 flex flex-wrap items-center gap-2.5">
                            {modalCert.credential_url && (
                                <a
                                    href={modalCert.credential_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="brutal-btn bg-brand-blue text-white px-5 py-2.5 text-xs"
                                >
                                    <span>{isId ? 'Verifikasi Kredensial Resmi' : 'Open Official Verification URL'}</span>
                                    <ExternalLink className="w-4 h-4" />
                                </a>
                            )}
                            <ShareAction
                                type="certification"
                                titleEn={modalCert.title_en}
                                titleId={modalCert.title_id}
                                summaryEn={modalCert.description_en}
                                summaryId={modalCert.description_id}
                                issuer={modalCert.issuer}
                                urlPath={`/certifications?cert=${encodeURIComponent(modalCert.slug)}`}
                                buttonClassName="brutal-btn bg-surface text-ink px-4 py-2.5 text-xs"
                            />
                        </div>
                    </div>
                )}
            </BrutalModal>
        </PublicLayout>
    );
}
