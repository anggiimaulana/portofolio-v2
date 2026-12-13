<?php

namespace App\Services\Blog;

use App\Models\BlogKeyword;
use App\Models\BlogKeywordImport;
use App\Models\BlogPost;
use App\Services\Rag\AiKeyPoolService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Throwable;

class BlogStrategyService
{
    public const FUNNEL_OPTIONS = [
        'tofu' => ['label' => 'Edukasi & Pengenalan (TOFU)', 'default_min' => 800, 'default_max' => 0],
        'mofu' => ['label' => 'Perbandingan & Solusi (MOFU)', 'default_min' => 1200, 'default_max' => 0],
        'bofu' => ['label' => 'Penawaran & Siap Beli (BOFU)', 'default_min' => 1500, 'default_max' => 0],
    ];

    public const TONE_PRESETS = ['profesional', 'kasual', 'persuasif', 'edukatif', 'friendly'];

    public const INDONESIAN_STOPWORDS = [
        'cara', 'untuk', 'dengan', 'yang', 'pada', 'dari', 'dalam', 'dan', 'atau',
        'panduan', 'lengkap', 'terbaik', 'bisnis', 'usaha', 'anda', 'agar', 'lebih',
        'tanpa', 'lewat', 'melalui', 'bagi', 'buat', 'apa', 'itu', 'ini', 'adalah',
        'the', 'for', 'with', 'and', 'guide', 'how', 'best', 'your', 'from', 'into',
    ];

    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AiKeyPoolService $keyPool,
    ) {}

    /**
     * 3-Layer Word Target Resolver (Request Override -> System Config -> Hardcoded Safety Defaults).
     *
     * @return array{min_words: int, max_words: int}
     */
    public function resolveWordTargets(string $funnel, ?int $overrideMin = null, ?int $overrideMax = null): array
    {
        $f = array_key_exists(strtolower($funnel), self::FUNNEL_OPTIONS) ? strtolower($funnel) : 'tofu';
        $defaults = self::FUNNEL_OPTIONS[$f];

        $cfgMin = $this->settings->getInt('blog_strategy', "min_words_{$f}", $defaults['default_min']);
        $cfgMax = $this->settings->getInt('blog_strategy', "max_words_{$f}", $defaults['default_max']);

        $minWords = $overrideMin !== null && $overrideMin > 0 ? $overrideMin : max(350, $cfgMin);
        $maxWords = $overrideMax !== null && $overrideMax >= 0 ? $overrideMax : max(0, $cfgMax);

        if ($maxWords > 0 && $maxWords < $minWords) {
            $maxWords = $minWords;
        }

        return ['min_words' => $minWords, 'max_words' => $maxWords];
    }

    /**
     * Anti-Duplicate & Anti-Cannibalization Engine:
     * Checks candidate against up to 300 existing blog posts for:
     * 1. Identical slug
     * 2. Identical focus keyword
     * 3. >= 80% token overlap after Indonesian stopword & short-token removal.
     *
     * @param  array<int, array{slug: string, title: string, focus_keyword: string}>  $extraFingerprints
     * @return array{cannibal: bool, reason: ?string, matched_slug: ?string, overlap: float}
     */
    public function isDuplicateOrCannibalTopic(string $candidateTitle, string $candidateKeyword = '', array $extraFingerprints = []): array
    {
        $candSlug = Str::slug($candidateTitle);
        $candKwLower = mb_strtolower(trim($candidateKeyword));
        $candTokens = $this->extractTopicTokens($candidateTitle.' '.$candidateKeyword);

        $existing = BlogPost::query()
            ->orderByDesc('id')
            ->limit(300)
            ->get(['slug', 'title_en', 'title_id', 'focus_keyword_en', 'focus_keyword_id'])
            ->map(static fn (BlogPost $p): array => [
                'slug' => $p->slug,
                'title' => trim($p->title_en.' '.$p->title_id),
                'focus_keyword' => mb_strtolower(trim((string) ($p->focus_keyword_en ?: $p->focus_keyword_id))),
            ])
            ->all();

        $fingerprints = array_merge($existing, $extraFingerprints);

        foreach ($fingerprints as $fp) {
            if ($candSlug !== '' && $fp['slug'] === $candSlug) {
                return [
                    'cannibal' => true,
                    'reason' => "Slug identik dengan artikel yang sudah ada ({$fp['slug']}).",
                    'matched_slug' => $fp['slug'],
                    'overlap' => 1.0,
                ];
            }

            if ($candKwLower !== '' && $fp['focus_keyword'] !== '' && $candKwLower === $fp['focus_keyword']) {
                return [
                    'cannibal' => true,
                    'reason' => "Focus keyword identik dengan artikel '{$fp['slug']}'.",
                    'matched_slug' => $fp['slug'],
                    'overlap' => 1.0,
                ];
            }

            $exTokens = $this->extractTopicTokens($fp['title'].' '.$fp['focus_keyword']);
            $minLen = min(count($candTokens), count($exTokens));
            if ($minLen >= 2) {
                $overlapCount = count(array_intersect($candTokens, $exTokens));
                $ratio = $overlapCount / $minLen;
                if ($ratio >= 0.80) {
                    return [
                        'cannibal' => true,
                        'reason' => sprintf('Overlap topik %.0f%% dengan artikel "%s" (risiko keyword cannibalization).', $ratio * 100, $fp['slug']),
                        'matched_slug' => $fp['slug'],
                        'overlap' => round($ratio, 3),
                    ];
                }
            }
        }

        return ['cannibal' => false, 'reason' => null, 'matched_slug' => null, 'overlap' => 0.0];
    }

    /**
     * @return array<int, string>
     */
    public function extractTopicTokens(string $text): array
    {
        $clean = mb_strtolower(preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $text) ?? '');
        $parts = preg_split('/\s+/u', $clean, -1, PREG_SPLIT_NO_EMPTY) ?: [];

        $tokens = [];
        foreach ($parts as $tok) {
            if (mb_strlen($tok) < 3) {
                continue;
            }
            if (in_array($tok, self::INDONESIAN_STOPWORDS, true)) {
                continue;
            }
            $tokens[] = $tok;
        }

        return array_values(array_unique($tokens));
    }

    /**
     * Classify a keyword into tofu / mofu / bofu using heuristic rules (with optional AI fallback).
     */
    public function classifyFunnel(string $keyword): string
    {
        $lower = mb_strtolower($keyword);
        foreach (['harga', 'biaya', 'jasa', 'beli', 'promo', 'paket', 'sewa', 'hire', 'pricing', 'order', 'konsultasi', 'demo'] as $bofuTerm) {
            if (str_contains($lower, $bofuTerm)) {
                return 'bofu';
            }
        }
        foreach (['vs', 'perbandingan', 'alternatif', 'review', 'benchmark', 'arsitektur', 'solusi', 'pilihan', 'terbaik', 'comparison'] as $mofuTerm) {
            if (str_contains($lower, $mofuTerm)) {
                return 'mofu';
            }
        }

        return 'tofu';
    }

    /**
     * Import keywords from CSV file (`keyword,funnel,sector,search_volume,competition`) with audit log.
     */
    public function importKeywordsCsv(UploadedFile $file, ?int $userId = null): BlogKeywordImport
    {
        $content = @file_get_contents($file->getRealPath()) ?: '';
        $lines = preg_split("/\r\n|\n|\r/", trim($content)) ?: [];
        $total = 0;
        $imported = 0;
        $skipped = 0;
        $errors = [];

        foreach ($lines as $idx => $line) {
            $trimmed = trim($line);
            if ($trimmed === '') {
                continue;
            }
            $cols = str_getcsv($trimmed);
            $kw = trim((string) ($cols[0] ?? ''));
            if ($idx === 0 && in_array(mb_strtolower($kw), ['keyword', 'keywords', 'kata kunci'], true)) {
                continue;
            }
            $total++;
            if (mb_strlen($kw) < 3 || mb_strlen($kw) > 160) {
                $skipped++;
                $errors[] = ['row' => $idx + 1, 'keyword' => $kw, 'error' => 'Panjang keyword harus 3–160 karakter.'];

                continue;
            }

            $rawFunnel = strtolower(trim((string) ($cols[1] ?? '')));
            $funnel = array_key_exists($rawFunnel, self::FUNNEL_OPTIONS) ? $rawFunnel : $this->classifyFunnel($kw);
            $sector = trim((string) ($cols[2] ?? 'general')) ?: 'general';
            $volume = max(0, (int) ($cols[3] ?? 0));
            $comp = in_array(strtolower(trim((string) ($cols[4] ?? ''))), ['low', 'medium', 'high'], true)
                ? strtolower(trim((string) $cols[4]))
                : 'medium';

            if (BlogKeyword::whereRaw('LOWER(keyword) = ?', [mb_strtolower($kw)])->exists()) {
                $skipped++;
                $errors[] = ['row' => $idx + 1, 'keyword' => $kw, 'error' => 'Keyword sudah ada di bank keyword.'];

                continue;
            }

            BlogKeyword::create([
                'keyword' => $kw,
                'funnel' => $funnel,
                'sector' => $sector,
                'source' => 'imported',
                'search_volume' => $volume,
                'competition' => $comp,
            ]);
            $imported++;
        }

        return BlogKeywordImport::create([
            'filename' => Str::limit($file->getClientOriginalName(), 255, ''),
            'total_rows' => $total,
            'imported_rows' => $imported,
            'skipped_rows' => $skipped,
            'errors_json' => array_slice($errors, 0, 50),
            'imported_by' => $userId,
        ]);
    }

    /**
     * Suggest new keywords via LLM key pool (with deterministic niche fallback).
     *
     * @return array<int, array{keyword: string, funnel: string, sector: string}>
     */
    public function suggestKeywords(string $topic, string $sector = 'general', int $count = 6): array
    {
        $count = max(3, min(15, $count));
        try {
            $resp = $this->keyPool->chatCompletion([
                ['role' => 'system', 'content' => 'Return valid JSON array only of objects with keys: keyword, funnel (tofu|mofu|bofu).'],
                ['role' => 'user', 'content' => "Generate {$count} high-intent SEO blog keywords for topic '{$topic}' in sector '{$sector}' covering TOFU, MOFU, and BOFU."],
            ], ['temperature' => 0.4, 'max_tokens' => 600]);

            $raw = preg_replace('/^```json|```$/m', '', trim($resp['content'])) ?? '';
            $parsed = json_decode(trim($raw), true);
            if (is_array($parsed)) {
                $out = [];
                foreach ($parsed as $item) {
                    $kw = trim((string) ($item['keyword'] ?? ''));
                    if ($kw === '') {
                        continue;
                    }
                    $f = strtolower((string) ($item['funnel'] ?? ''));
                    $out[] = [
                        'keyword' => Str::limit($kw, 150, ''),
                        'funnel' => array_key_exists($f, self::FUNNEL_OPTIONS) ? $f : $this->classifyFunnel($kw),
                        'sector' => $sector,
                    ];
                }
                if (! empty($out)) {
                    return array_slice($out, 0, $count);
                }
            }
        } catch (Throwable) {
            // Fall back cleanly when LLM key pool is empty/unavailable
        }

        $base = trim($topic) !== '' ? trim($topic) : 'Production AI & Fullstack Systems';

        return array_slice([
            ['keyword' => "panduan arsitektur {$base}", 'funnel' => 'tofu', 'sector' => $sector],
            ['keyword' => "cara optimasi performa {$base}", 'funnel' => 'tofu', 'sector' => $sector],
            ['keyword' => "perbandingan pendekatan {$base}", 'funnel' => 'mofu', 'sector' => $sector],
            ['keyword' => "studi kasus implementasi {$base}", 'funnel' => 'mofu', 'sector' => $sector],
            ['keyword' => "jasa konsultasi dan pembangunan {$base}", 'funnel' => 'bofu', 'sector' => $sector],
            ['keyword' => "checklist audit keamanan {$base}", 'funnel' => 'bofu', 'sector' => $sector],
        ], 0, $count);
    }
}
