<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\BlogPost;
use App\Models\Project;
use App\Models\SiteProfile;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class OgImageController extends Controller
{
    private const WIDTH = 1200;

    private const HEIGHT = 630;

    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly AntiSsrfValidator $ssrf,
    ) {}

    public function page(Request $request, string $page): Response
    {
        $locale = $request->query('lang') === 'id' ? 'id' : 'en';
        $isId = $locale === 'id';
        $profile = SiteProfile::with('avatar')->first();
        $siteName = $this->cleanBrandName();
        $fullName = $profile?->full_name ?: $siteName;

        $meta = match ($page) {
            'home' => [
                'eyebrow' => $isId ? 'PORTOFOLIO REKAYASA' : 'SOFTWARE ENGINEERING',
                'title' => $fullName.' — Software Engineer',
                'subtitle' => $isId
                    ? ($profile?->subheadline_id ?: 'AI/ML, Retrieval-Augmented Generation (RAG), Flutter Mobile & Sistem Web Fullstack Laravel.')
                    : ($profile?->subheadline_en ?: 'AI/ML Pipelines, Retrieval-Augmented Generation (RAG), Flutter Mobile & Scalable Laravel Systems.'),
                'pills' => ['AI / ML & RAG', 'Flutter Mobile', 'Laravel Fullstack'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'projects' => [
                'eyebrow' => $isId ? 'STUDI KASUS & KARYA' : 'ENGINEERING CASE STUDIES',
                'title' => $isId ? 'Proyek & Produk Terbangun' : 'Shipped Engineering Projects',
                'subtitle' => $isId
                    ? 'Jelajahi sistem AI/ML, aplikasi mobile Flutter, dan arsitektur web fullstack produksi.'
                    : 'Explore production AI/ML pipelines, Flutter mobile apps, and scalable fullstack web platforms.',
                'pills' => ['Production Systems', 'AI & RAG', 'Fullstack'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'experience' => [
                'eyebrow' => $isId ? 'PERJALANAN KARIER' : 'CAREER JOURNEY',
                'title' => $isId ? 'Pengalaman Kerja & Pelatihan' : 'Work Experience & Engineering Cohorts',
                'subtitle' => $isId
                    ? 'Pengalaman industri, magang rekayasa perangkat lunak, serta program AI/ML & kepemimpinan.'
                    : 'Industry internships, production software engineering roles, and selective AI/ML cohorts.',
                'pills' => ['Software Engineer', 'AI / ML', 'Industry'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'education' => [
                'eyebrow' => $isId ? 'LATAR BELAKANG AKADEMIK' : 'ACADEMIC BACKGROUND',
                'title' => $isId ? 'Pendidikan Formal & Akademik' : 'Formal Education & Coursework',
                'subtitle' => $isId
                    ? 'Fondasi akademik Sistem Informasi Kota Cerdas, rekayasa perangkat lunak, dan AI terapan.'
                    : 'Academic foundation in Smart City Information Systems, software architecture, and applied AI.',
                'pills' => ['Smart City IS', 'Coursework', 'Academic'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'certifications' => [
                'eyebrow' => $isId ? 'KREDENSIAL TERVERIFIKASI' : 'VERIFIED CREDENTIALS',
                'title' => $isId ? 'Sertifikasi Teknis & Kompetensi' : 'Verified Technical Certifications',
                'subtitle' => $isId
                    ? 'Sertifikasi resmi Machine Learning, MLOps, Deep Learning, dan Pengembangan Multi-Platform.'
                    : 'Verified credentials across Machine Learning, MLOps, Deep Learning, and Multi-Platform Apps.',
                'pills' => ['Machine Learning', 'MLOps', 'Flutter'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'skills' => [
                'eyebrow' => $isId ? 'MATRIKS KEAHLIAN' : 'TECHNICAL CAPABILITIES',
                'title' => $isId ? 'Keahlian & Tech Stack Terbukti' : 'Evidence-Backed Skills & Tech Stack',
                'subtitle' => $isId
                    ? 'Stack teknis yang terhubung langsung ke proyek nyata, sertifikasi, dan pengalaman industri.'
                    : 'Production technology stack backed by shipped projects, verified credentials, and industry work.',
                'pills' => ['Python & PyTorch', 'Laravel & React', 'Flutter & Dart'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'resume' => [
                'eyebrow' => 'CURRICULUM VITAE',
                'title' => $isId ? 'Resume & CV ATS Resmi' : 'Official Resume & ATS-Friendly CV',
                'subtitle' => $isId
                    ? 'Unduh versi PDF CV terbaru atau tinjau ringkasan pengalaman & proyek secara langsung.'
                    : 'Download verified PDF Curriculum Vitae versions or inspect the live ATS-ready summary.',
                'pills' => ['ATS-Friendly', 'PDF Ready', 'Updated'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'blog' => [
                'eyebrow' => $isId ? 'ARTIKEL & CATATAN TEKNIS' : 'ENGINEERING BLOG',
                'title' => $isId ? 'Wawasan AI, RAG & Rekayasa Web' : 'Articles on RAG, MLOps & Fullstack',
                'subtitle' => $isId
                    ? 'Pembahasan mendalam arsitektur RAG produksi, NLP IndoBERT, Flutter AI, dan Laravel.'
                    : 'Deep dives on production RAG systems, IndoBERT NLP, Flutter mobile AI, and Laravel security.',
                'pills' => ['RAG & LLMs', 'MLOps', 'Architecture'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'faq' => [
                'eyebrow' => 'FREQUENTLY ASKED',
                'title' => $isId ? 'Pertanyaan Umum & Kolaborasi' : 'FAQ for Recruiters & Clients',
                'subtitle' => $isId
                    ? 'Jawaban cepat seputar ketersediaan peran, proyek freelance, dan fokus teknologi.'
                    : 'Quick answers regarding role availability, technical consulting, and project collaboration.',
                'pills' => ['Hiring', 'Consulting', 'Collaboration'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            'contact' => [
                'eyebrow' => $isId ? 'HUBUNGI SAYA' : 'GET IN TOUCH',
                'title' => $isId ? 'Diskusi Proyek & Peluang Karier' : 'Start a Conversation or Project',
                'subtitle' => $isId
                    ? 'Terbuka untuk peluang Software / AI Engineer, kolaborasi riset, dan pembangunan sistem.'
                    : 'Open for Software / AI Engineering opportunities, technical advisory, and product builds.',
                'pills' => ['Open to Work', 'Fast Response', 'Direct Contact'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
            default => [
                'eyebrow' => 'PORTFOLIO',
                'title' => $fullName.' | Software Engineer',
                'subtitle' => 'AI/ML, Retrieval-Augmented Generation (RAG), Flutter Mobile & Fullstack Engineering.',
                'pills' => ['AI / ML', 'Fullstack', 'Mobile'],
                'image' => $this->resolvePortraitImage($profile),
                'portrait' => true,
            ],
        };

        $cacheKey = 'page_'.$page.'_'.$locale.'_'.$this->realtimeCache->epoch();

        return $this->serveCard($cacheKey, $meta);
    }

    public function project(Request $request, string $slug): Response
    {
        $project = Project::with(['category', 'categories', 'cover', 'skills'])
            ->where('slug', $slug)
            ->where('is_published', true)
            ->first();

        if (! $project) {
            return $this->page($request, 'projects');
        }

        $locale = $request->query('lang') === 'id' ? 'id' : 'en';
        $isId = $locale === 'id';

        $catName = $project->categories->isNotEmpty()
            ? ($isId ? $project->categories->first()->name_id : $project->categories->first()->name_en)
            : ($isId ? ($project->category?->name_id ?: 'Proyek') : ($project->category?->name_en ?: 'Project'));

        $pills = array_values(array_filter(array_merge(
            [(string) $project->year, strtoupper((string) $project->status)],
            $project->skills->take(2)->pluck('name')->all()
        )));

        $profile = SiteProfile::with('avatar')->first();
        $coverSrc = $project->cover?->url ?: $this->resolvePortraitImage($profile);

        $meta = [
            'eyebrow' => strtoupper($catName).' · CASE STUDY',
            'title' => $isId ? $project->title_id : $project->title_en,
            'subtitle' => $isId ? $project->summary_id : $project->summary_en,
            'pills' => array_slice($pills, 0, 3),
            'image' => $coverSrc,
            'portrait' => ! $project->cover?->url,
        ];

        $ver = ($project->updated_at?->timestamp ?? 1).'_'.$this->realtimeCache->epoch();

        return $this->serveCard('project_'.$project->id.'_'.$locale.'_'.$ver, $meta);
    }

    public function blog(Request $request, string $slug): Response
    {
        $post = BlogPost::with(['category', 'cover'])
            ->where('slug', $slug)
            ->where('status', 'published')
            ->first();

        if (! $post) {
            return $this->page($request, 'blog');
        }

        $locale = $request->query('lang') === 'id' ? 'id' : 'en';
        $isId = $locale === 'id';
        $catName = $isId ? ($post->category?->name_id ?: 'Blog') : ($post->category?->name_en ?: 'Engineering Blog');
        $readMin = max(1, (int) ceil(((int) $post->word_count) / 200));

        $profile = SiteProfile::with('avatar')->first();
        $coverSrc = $post->cover?->url ?: ($post->cover_image_url ?: $this->resolvePortraitImage($profile));

        $meta = [
            'eyebrow' => strtoupper($catName).' · ARTICLE',
            'title' => $isId ? $post->title_id : $post->title_en,
            'subtitle' => $isId ? ($post->excerpt_id ?: $post->excerpt_en) : ($post->excerpt_en ?: $post->excerpt_id),
            'pills' => array_slice(array_values(array_filter(array_merge(
                [$readMin.' min read'],
                array_slice((array) ($post->tags ?? []), 0, 2)
            ))), 0, 3),
            'image' => $coverSrc,
            'portrait' => ! ($post->cover?->url || $post->cover_image_url),
        ];

        $ver = ($post->updated_at?->timestamp ?? 1).'_'.$this->realtimeCache->epoch();

        return $this->serveCard('blog_'.$post->id.'_'.$locale.'_'.$ver, $meta);
    }

    private function serveCard(string $cacheKey, array $meta): Response
    {
        $dir = storage_path('framework/cache/og');
        if (! is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }

        $file = $dir.DIRECTORY_SEPARATOR.md5($cacheKey.'_v2').'.jpg';
        if (is_file($file) && filesize($file) > 5000) {
            $bytes = (string) file_get_contents($file);

            return $this->jpegResponse($bytes);
        }

        $bytes = $this->renderCardJpeg($meta);
        if ($bytes !== '') {
            @file_put_contents($file, $bytes);
        }

        return $this->jpegResponse($bytes);
    }

    private function jpegResponse(string $bytes): Response
    {
        return response($bytes, 200, [
            'Content-Type' => 'image/jpeg',
            'Content-Length' => (string) strlen($bytes),
            'Cache-Control' => 'public, max-age=86400, s-maxage=86400',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function renderCardJpeg(array $meta): string
    {
        $w = self::WIDTH;
        $h = self::HEIGHT;
        $im = imagecreatetruecolor($w, $h);
        imagealphablending($im, true);
        imagesavealpha($im, true);

        // 1. Modern Deep Architectural Dark Gradient Background (#091020 -> #111C38)
        for ($y = 0; $y < $h; $y++) {
            $t = $y / $h;
            $r = (int) round(9 + (14 - 9) * $t);
            $g = (int) round(16 + (28 - 16) * $t);
            $b = (int) round(34 + (58 - 34) * $t);
            $rowCol = imagecolorallocate($im, $r, $g, $b);
            imageline($im, 0, $y, $w, $y, $rowCol);
        }

        // Subtle engineering blueprint grid lines
        $gridCol = imagecolorallocatealpha($im, 56, 189, 248, 114);
        for ($gx = 48; $gx < $w; $gx += 48) {
            imageline($im, $gx, 0, $gx, $h, $gridCol);
        }
        for ($gy = 48; $gy < $h; $gy += 48) {
            imageline($im, 0, $gy, $w, $gy, $gridCol);
        }

        // Palette
        $brandBlue = imagecolorallocate($im, 29, 78, 216);      // #1D4ED8
        $brandSky = imagecolorallocate($im, 56, 189, 248);      // #38BDF8
        $white = imagecolorallocate($im, 248, 250, 252);        // #F8FAFC
        $slateLight = imagecolorallocate($im, 203, 213, 225);   // #CBD5E1
        $slateMuted = imagecolorallocate($im, 148, 163, 184);   // #94A3B8
        $cardBg = imagecolorallocate($im, 15, 23, 42);          // #0F172A
        $pillBg = imagecolorallocate($im, 23, 37, 84);          // #172554
        $borderCol = imagecolorallocate($im, 59, 130, 246);     // #3B82F6

        // Top electric blue accent bar
        imagefilledrectangle($im, 0, 0, $w, 10, $brandBlue);
        imagefilledrectangle($im, 0, 10, 420, 14, $brandSky);

        $fontBold = resource_path('fonts/PlusJakartaSans-Bold.ttf');
        $fontReg = resource_path('fonts/PlusJakartaSans-Regular.ttf');
        $fontMono = resource_path('fonts/JetBrainsMono-Bold.ttf');
        $hasTtf = function_exists('imagettftext') && is_file($fontBold) && is_file($fontReg) && is_file($fontMono);

        // 2. Right-side Framed Visual Card (x=742..1136, y=72..558) with crisp offset shadow
        $fx = 742;
        $fy = 72;
        $fw = 394;
        $fh = 486;

        // Offset brutalist royal-blue shadow
        imagefilledrectangle($im, $fx + 12, $fy + 12, $fx + $fw + 12, $fy + $fh + 12, $brandBlue);
        imagefilledrectangle($im, $fx, $fy, $fx + $fw, $fy + $fh, $cardBg);

        // Load & draw visual image cleanly cropped inside frame
        $srcImg = $this->loadGdImage($meta['image'] ?? null);
        if ($srcImg) {
            $sw = imagesx($srcImg);
            $sh = imagesy($srcImg);
            $pad = 8;
            $innerX = $fx + $pad;
            $innerY = $fy + $pad;
            $innerW = $fw - ($pad * 2);
            $innerH = $fh - ($pad * 2);

            // Light soft backdrop behind transparent PNG portraits
            $portraitBg = imagecolorallocate($im, 226, 236, 250);
            imagefilledrectangle($im, $innerX, $innerY, $innerX + $innerW, $innerY + $innerH, $portraitBg);

            // Cover-fit aspect crop (top-aligned for portrait so face is centered nicely, center-aligned for screenshots)
            $srcRatio = $sw / max(1, $sh);
            $dstRatio = $innerW / max(1, $innerH);
            if ($srcRatio > $dstRatio) {
                $cropH = $sh;
                $cropW = (int) round($sh * $dstRatio);
                $cropX = (int) round(($sw - $cropW) / 2);
                $cropY = 0;
            } else {
                $cropW = $sw;
                $cropH = (int) round($sw / $dstRatio);
                $cropX = 0;
                $cropY = ! empty($meta['portrait'])
                    ? (int) round(max(0, ($sh - $cropH) * 0.12))
                    : (int) round(($sh - $cropH) / 2);
            }

            imagecopyresampled($im, $srcImg, $innerX, $innerY, $cropX, $cropY, $innerW, $innerH, $cropW, $cropH);
            imagedestroy($srcImg);
        }

        // Crisp 3px frame border around right visual window
        imagesetthickness($im, 3);
        imagerectangle($im, $fx, $fy, $fx + $fw, $fy + $fh, $white);
        imagesetthickness($im, 1);

        // 3. Left Column Typography (x=68..696)
        $leftX = 68;
        $maxTextW = 626;

        // Top Brand Tag + Eyebrow
        $brandMark = strtoupper($this->cleanBrandName());
        $eyebrow = strtoupper(trim((string) ($meta['eyebrow'] ?? 'PORTFOLIO')));

        if ($hasTtf) {
            // Brand Box
            $bb = imagettfbbox(13, 0, $fontMono, $brandMark);
            $bw = abs($bb[4] - $bb[0]) + 28;
            imagefilledrectangle($im, $leftX, 68, $leftX + $bw, 104, $brandBlue);
            imagerectangle($im, $leftX, 68, $leftX + $bw, 104, $white);
            imagettftext($im, 13, 0, $leftX + 14, 92, $white, $fontMono, $brandMark);

            // Eyebrow pill beside Brand Box
            $eyX = $leftX + $bw + 16;
            imagettftext($im, 12, 0, $eyX, 91, $brandSky, $fontMono, Str::limit($eyebrow, 34, ''));

            // Main Title (auto-sized 42px or 36px for longer titles, wrapped max 3 lines)
            $rawTitle = trim((string) ($meta['title'] ?? 'Anggi Maulana | Software Engineer'));
            $titleSize = mb_strlen($rawTitle) > 42 ? 35 : 43;
            $titleLines = $this->wrapTtfText($rawTitle, $fontBold, $titleSize, $maxTextW, 3);
            $ty = 176;
            $titleLineH = (int) round($titleSize * 1.32);
            foreach ($titleLines as $line) {
                imagettftext($im, $titleSize, 0, $leftX, $ty, $white, $fontBold, $line);
                $ty += $titleLineH;
            }

            // Subtitle (strip HTML & rich-text markers cleanly, wrapped max 3 lines)
            $rawSub = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($meta['subtitle'] ?? ''))) ?? '');
            $rawSub = preg_replace('/\[([^\]]+)\]\([^)]+\)/', '$1', $rawSub) ?? $rawSub;
            $rawSub = preg_replace('/(\*\*|__|~~|==|\*|`)/', '', $rawSub) ?? $rawSub;
            if ($rawSub !== '') {
                $subLines = $this->wrapTtfText($rawSub, $fontReg, 19, $maxTextW, 3);
                $sy = $ty + 18;
                foreach ($subLines as $sLine) {
                    imagettftext($im, 19, 0, $leftX, $sy, $slateLight, $fontReg, $sLine);
                    $sy += 31;
                }
            }

            // Highlight Pills
            $pills = array_slice(array_values(array_filter((array) ($meta['pills'] ?? []))), 0, 3);
            $px = $leftX;
            $py = 472;
            foreach ($pills as $pill) {
                $pText = Str::limit(trim((string) $pill), 22, '');
                if ($pText === '') {
                    continue;
                }
                $pb = imagettfbbox(12, 0, $fontMono, $pText);
                $pw = abs($pb[4] - $pb[0]) + 26;
                if ($px + $pw > $leftX + $maxTextW) {
                    break;
                }
                imagefilledrectangle($im, $px, $py, $px + $pw, $py + 36, $pillBg);
                imagerectangle($im, $px, $py, $px + $pw, $py + 36, $borderCol);
                imagettftext($im, 12, 0, $px + 13, $py + 23, $brandSky, $fontMono, $pText);
                $px += $pw + 12;
            }

            // Bottom Domain Strip
            imageline($im, $leftX, 536, $leftX + $maxTextW, 536, $gridCol);
            $host = parse_url((string) config('portfolio.primary_url', 'https://anggimaulana.my.id'), PHP_URL_HOST) ?: 'anggimaulana.my.id';
            imagettftext($im, 14, 0, $leftX, 568, $slateMuted, $fontMono, $host);
        } else {
            imagestring($im, 5, $leftX, 80, $brandMark, $white);
            imagestring($im, 5, $leftX, 160, Str::limit((string) ($meta['title'] ?? ''), 50), $white);
        }

        ob_start();
        imagejpeg($im, null, 86);
        $output = (string) ob_get_clean();
        imagedestroy($im);

        return $output;
    }

    private function wrapTtfText(string $text, string $font, float $size, int $maxWidth, int $maxLines): array
    {
        $words = preg_split('/\s+/u', trim($text)) ?: [];
        $lines = [];
        $current = '';

        foreach ($words as $word) {
            $candidate = $current === '' ? $word : $current.' '.$word;
            $box = imagettfbbox($size, 0, $font, $candidate);
            $width = abs($box[4] - $box[0]);

            if ($width <= $maxWidth || $current === '') {
                $current = $candidate;
            } else {
                $lines[] = $current;
                $current = $word;
                if (count($lines) >= $maxLines - 1) {
                    break;
                }
            }
        }

        if ($current !== '' && count($lines) < $maxLines) {
            $lines[] = $current;
        }

        // Append clean ellipsis if truncated
        $joined = implode(' ', $lines);
        if (mb_strlen($joined) < mb_strlen(trim($text)) && ! empty($lines)) {
            $lastIdx = count($lines) - 1;
            $last = rtrim($lines[$lastIdx], '.,;:!? ');
            while (mb_strlen($last) > 4) {
                $box = imagettfbbox($size, 0, $font, $last.'...');
                if (abs($box[4] - $box[0]) <= $maxWidth) {
                    break;
                }
                $last = mb_substr($last, 0, -1);
            }
            $lines[$lastIdx] = rtrim($last).'…';
        }

        return $lines;
    }

    private function resolvePortraitImage(?SiteProfile $profile): ?string
    {
        $heroPhotos = is_array($profile?->hero_photos_json) ? $profile->hero_photos_json : [];
        if (! empty($heroPhotos[0]['url'])) {
            return (string) $heroPhotos[0]['url'];
        }
        if ($profile?->avatar?->url) {
            return (string) $profile->avatar->url;
        }

        $candidates = [
            public_path('storage/legacy/mydiri/anggi.png'),
            public_path('storage/legacy/anggi2-modified.png'),
        ];
        foreach ($candidates as $abs) {
            if (is_file($abs)) {
                return $abs;
            }
        }

        return null;
    }

    private function loadGdImage(?string $source): mixed
    {
        if (! $source) {
            return null;
        }

        try {
            $bytes = null;
            if (is_file($source)) {
                $bytes = @file_get_contents($source);
            } elseif (str_starts_with($source, '/')) {
                $abs = public_path(ltrim($source, '/'));
                if (is_file($abs)) {
                    $bytes = @file_get_contents($abs);
                } elseif (str_starts_with($source, '/storage/')) {
                    $alt = storage_path('app/public/'.substr($source, strlen('/storage/')));
                    if (is_file($alt)) {
                        $bytes = @file_get_contents($alt);
                    }
                }
            } elseif (str_starts_with($source, 'http://') || str_starts_with($source, 'https://')) {
                $host = parse_url($source, PHP_URL_HOST);
                $primaryHost = parse_url((string) config('portfolio.primary_url', ''), PHP_URL_HOST);
                $path = parse_url($source, PHP_URL_PATH) ?: '';
                if ($host && $primaryHost && $host === $primaryHost && str_starts_with($path, '/')) {
                    $abs = public_path(ltrim($path, '/'));
                    if (is_file($abs)) {
                        $bytes = @file_get_contents($abs);
                    }
                }
                if (! $bytes && $this->ssrf->isSafeUrl($source, false)) {
                    $resp = Http::timeout(4)->withoutRedirecting()->get($source);
                    if ($resp->successful()) {
                        $bytes = $resp->body();
                    }
                }
            }

            if (! $bytes || strlen($bytes) < 64) {
                return null;
            }

            $img = @imagecreatefromstring($bytes);

            return $img ?: null;
        } catch (Throwable) {
            return null;
        }
    }

    private function cleanBrandName(): string
    {
        $raw = trim((string) $this->settings->get('general', 'site_name', 'Anggi Maulana'));
        if ($raw === '') {
            return 'Anggi Maulana';
        }
        $parts = preg_split('/\s*[|—–]\s*/u', $raw, 2);

        return trim($parts[0] ?? '') ?: $raw;
    }
}
