<?php

namespace App\Support;

use App\Models\SiteProfile;
use App\Services\Settings\SystemSettingService;

class PageHeaderRegistry
{
    /**
     * Metadata for every public page whose header (Eyebrow, Title, Subtitle EN/ID) is dynamically editable in Admin Settings.
     *
     * @return array<string, array{key: string, route: string, label_en: string, label_id: string}>
     */
    public static function pagesMeta(): array
    {
        return [
            'projects' => [
                'key' => 'projects',
                'route' => '/projects',
                'label_en' => 'Projects Page',
                'label_id' => 'Halaman Proyek',
            ],
            'experience' => [
                'key' => 'experience',
                'route' => '/experience',
                'label_en' => 'Experience Page',
                'label_id' => 'Halaman Pengalaman',
            ],
            'education' => [
                'key' => 'education',
                'route' => '/education',
                'label_en' => 'Education Page',
                'label_id' => 'Halaman Pendidikan',
            ],
            'certifications' => [
                'key' => 'certifications',
                'route' => '/certifications',
                'label_en' => 'Certifications Page',
                'label_id' => 'Halaman Sertifikasi',
            ],
            'skills' => [
                'key' => 'skills',
                'route' => '/skills',
                'label_en' => 'Skills & Tech Stack Page',
                'label_id' => 'Halaman Keahlian',
            ],
            'resume' => [
                'key' => 'resume',
                'route' => '/resume',
                'label_en' => 'Resume & CV Page',
                'label_id' => 'Halaman Resume & CV',
            ],
            'blog' => [
                'key' => 'blog',
                'route' => '/blog',
                'label_en' => 'Blog & Articles Page',
                'label_id' => 'Halaman Blog & Artikel',
            ],
            'faq' => [
                'key' => 'faq',
                'route' => '/faq',
                'label_en' => 'FAQ Page',
                'label_id' => 'Halaman FAQ',
            ],
            'contact' => [
                'key' => 'contact',
                'route' => '/contact',
                'label_en' => 'Contact Page',
                'label_id' => 'Halaman Kontak',
            ],
        ];
    }

    /**
     * Profile-aware default bilingual headers for all public pages.
     *
     * @return array<string, array{eyebrow_en: string, eyebrow_id: string, title_en: string, title_id: string, subtitle_en: string, subtitle_id: string}>
     */
    public static function defaults(?SiteProfile $profile = null): array
    {
        $name = trim((string) ($profile?->full_name ?: 'Anggi Maulana'));
        $headlineEn = trim((string) ($profile?->headline_en ?: 'Software & AI Engineer'));
        $headlineId = trim((string) ($profile?->headline_id ?: $headlineEn));
        $subEn = trim((string) ($profile?->subheadline_en ?: ''));
        $subId = trim((string) ($profile?->subheadline_id ?: ''));

        $blogSubEn = $subEn !== ''
            ? "Engineering notes, architecture breakdowns, and practical insights by {$name} — {$headlineEn}."
            : "Production engineering notes, system architecture breakdowns, and applied AI insights by {$name}.";
        $blogSubId = $subId !== ''
            ? "Catatan rekayasa, bedah arsitektur sistem, dan tulisan teknis terbaru oleh {$name} — {$headlineId}."
            : "Catatan rekayasa produksi, bedah arsitektur sistem, dan wawasan teknologi terbaru oleh {$name}.";

        return [
            'projects' => [
                'eyebrow_en' => 'PROJECT ARCHIVE',
                'eyebrow_id' => 'KATALOG PROYEK',
                'title_en' => 'Projects & Engineering Case Studies',
                'title_id' => 'Proyek & Studi Kasus Rekayasa',
                'subtitle_en' => 'Filter by category, tech stack, year, or status to explore shipped systems and engineering case studies.',
                'subtitle_id' => 'Filter berdasarkan kategori, teknologi, tahun, atau status untuk menelusuri studi kasus dan sistem yang telah dibangun.',
            ],
            'experience' => [
                'eyebrow_en' => 'CAREER & TRAINING',
                'eyebrow_id' => 'REKAM JEJAK',
                'title_en' => 'Experience, Internships & Leadership',
                'title_id' => 'Pengalaman, Magang & Kepemimpinan',
                'subtitle_en' => "Professional journey, industry roles, intensive cohorts, and leadership milestones of {$name}.",
                'subtitle_id' => "Rangkuman perjalanan karier, peran industri, program akselerasi, dan kepemimpinan {$name}.",
            ],
            'education' => [
                'eyebrow_en' => 'ACADEMIC BACKGROUND',
                'eyebrow_id' => 'LATAR BELAKANG AKADEMIK',
                'title_en' => 'Formal Education & Core Coursework',
                'title_id' => 'Pendidikan Formal & Mata Kuliah Inti',
                'subtitle_en' => 'Academic foundation in systems engineering, computer science, and applied problem solving.',
                'subtitle_id' => 'Fondasi akademik di bidang sistem informasi, rekayasa perangkat lunak, dan pemecahan masalah teknis.',
            ],
            'certifications' => [
                'eyebrow_en' => 'VERIFIED CREDENTIALS',
                'eyebrow_id' => 'KREDENSIAL RESMI',
                'title_en' => 'Verified Certifications & Credentials',
                'title_id' => 'Sertifikasi & Pelatihan Terverifikasi',
                'subtitle_en' => 'Inspect full-resolution certificates, official credential IDs, linked skills, and direct issuer verification links.',
                'subtitle_id' => 'Klik kartu sertifikat untuk pratinjau resolusi penuh, nomor kredensial, dan tautan verifikasi resmi penerbit.',
            ],
            'skills' => [
                'eyebrow_en' => 'EVIDENCE-BACKED TECHNICAL MATRIX',
                'eyebrow_id' => 'MATRIKS KEAHLIAN BERBASIS BUKTI',
                'title_en' => 'Technical Skills & Engineering Stack',
                'title_id' => 'Keahlian & Tech Stack Rekayasa',
                'subtitle_en' => 'Zero subjective percentages — every technology is backed by real project, certification, and role counts.',
                'subtitle_id' => 'Tanpa persentase subjektif — setiap teknologi ditautkan langsung ke jumlah proyek, sertifikasi, dan pengalaman nyata.',
            ],
            'resume' => [
                'eyebrow_en' => 'CURRICULUM VITAE & ATS',
                'eyebrow_id' => 'DAFTAR RIWAYAT HIDUP & ATS',
                'title_en' => 'Interactive ATS Resume & Official PDF Documents',
                'title_id' => 'Resume Interaktif & Dokumen PDF Resmi',
                'subtitle_en' => 'Download official PDF resume documents or export the live ATS-friendly resume generated directly from verified portfolio data.',
                'subtitle_id' => 'Unduh dokumen CV PDF resmi atau cetak langsung versi ATS yang tersinkronisasi otomatis dalam Bahasa Indonesia maupun Bahasa Inggris.',
            ],
            'blog' => [
                'eyebrow_en' => 'ENGINEERING JOURNAL & INSIGHTS',
                'eyebrow_id' => 'JURNAL REKAYASA & ARTIKEL',
                'title_en' => "Technical Writing & Insights — {$headlineEn}",
                'title_id' => "Artikel Teknis & Catatan — {$headlineId}",
                'subtitle_en' => $blogSubEn,
                'subtitle_id' => $blogSubId,
            ],
            'faq' => [
                'eyebrow_en' => 'FAQ & HIRING INFO',
                'eyebrow_id' => 'FAQ & INFO KOLABORASI',
                'title_en' => 'Frequently Asked Questions',
                'title_id' => 'Pertanyaan yang Sering Diajukan',
                'subtitle_en' => 'Direct answers for tech recruiters, hiring managers, and prospective engineering clients.',
                'subtitle_id' => 'Informasi cepat untuk HRD, tech recruiter, dan calon klien proyek.',
            ],
            'contact' => [
                'eyebrow_en' => 'DIRECT CHANNEL',
                'eyebrow_id' => 'HUBUNGI LANGSUNG',
                'title_en' => "Let's Build Something Meaningful",
                'title_id' => 'Mari Berkolaborasi & Bangun Solusi Nyata',
                'subtitle_en' => "Reach out to {$name} for engineering roles, system architecture consulting, or project collaboration.",
                'subtitle_id' => "Hubungi {$name} untuk peluang kerja rekayasa perangkat lunak, konsultasi arsitektur, atau kolaborasi proyek.",
            ],
        ];
    }

    /**
     * Resolve all public page headers by merging stored `page_headers` group overrides over profile-aware defaults.
     *
     * @return array<string, array{eyebrow_en: string, eyebrow_id: string, title_en: string, title_id: string, subtitle_en: string, subtitle_id: string}>
     */
    public static function resolveAll(SystemSettingService $settings, ?SiteProfile $profile = null): array
    {
        $defaults = self::defaults($profile);
        $stored = $settings->getGroup('page_headers', false);
        $resolved = [];

        foreach ($defaults as $pageKey => $def) {
            $resolved[$pageKey] = [];
            foreach (['eyebrow_en', 'eyebrow_id', 'title_en', 'title_id', 'subtitle_en', 'subtitle_id'] as $field) {
                $val = trim((string) ($stored["{$pageKey}.{$field}"] ?? ''));
                $resolved[$pageKey][$field] = $val !== '' ? $val : $def[$field];
            }
        }

        return $resolved;
    }
}
