<?php

namespace App\Services\Seo;

use App\Services\Settings\SystemSettingService;

class ArticleSeoV2Validator
{
    public function __construct(
        private readonly SeoAnalyzerService $seoAnalyzer,
        private readonly SystemSettingService $settings,
    ) {}

    /**
     * 18-Check Weighted SEO Validator V2 (Keyword 40%, Meta 25%, Readability 20%, Structure 15%).
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function validate(array $input): array
    {
        $title = trim((string) ($input['title'] ?? ''));
        $slug = trim((string) ($input['slug'] ?? ''));
        $metaTitle = trim((string) ($input['meta_title'] ?? ''));
        $metaDesc = trim((string) ($input['meta_description'] ?? ''));
        $excerpt = trim((string) ($input['excerpt'] ?? ''));
        $content = (string) ($input['content'] ?? '');
        $focusKeyword = trim((string) ($input['focus_keyword'] ?? ''));
        $funnel = strtolower(trim((string) ($input['funnel'] ?? 'tofu')));

        $minWords = (int) ($input['min_words'] ?? $this->resolveDefaultMinWords($funnel));
        $maxWords = (int) ($input['max_words'] ?? $this->resolveDefaultMaxWords($funnel));
        if ($maxWords > 0 && $maxWords < $minWords) {
            $maxWords = $minWords;
        }

        $firstParagraphWords = max(40, $this->settings->getInt('blog_seo_v2', 'first_paragraph_words', 100));
        $maxSentencesPerPara = max(2, $this->settings->getInt('blog_seo_v2', 'max_sentences_per_paragraph', 4));
        $subheadingEveryWords = max(150, $this->settings->getInt('blog_seo_v2', 'subheading_every_words', 300));

        $enabledMap = $this->resolveEnabledChecks();
        $weights = $this->resolveWeights();

        $plain = $this->seoAnalyzer->stripHtml($content);
        $wordCount = $this->seoAnalyzer->countWords($content);
        $hasKeyword = mb_strlen($focusKeyword) >= 3;
        $containsCI = static fn (string $hay, string $needle): bool => $needle !== '' && mb_stripos($hay, $needle) !== false;

        // First N words
        $wordsArr = preg_split('/\s+/u', $plain, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $firstWindow = implode(' ', array_slice($wordsArr, 0, $firstParagraphWords));

        // Headings extraction
        preg_match_all('/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>/i', $content, $headingMatches, PREG_SET_ORDER);
        $h2Texts = [];
        $hasH2 = false;
        $hasH3BeforeH2 = false;
        foreach ($headingMatches as $hm) {
            $lvl = (int) $hm[1];
            if ($lvl === 2) {
                $hasH2 = true;
                $h2Texts[] = $this->seoAnalyzer->stripHtml($hm[2]);
            } elseif ($lvl >= 3 && ! $hasH2) {
                $hasH3BeforeH2 = true;
            }
        }
        $keywordInH2 = false;
        if ($hasKeyword) {
            foreach ($h2Texts as $h2t) {
                if ($containsCI($h2t, $focusKeyword)) {
                    $keywordInH2 = true;
                    break;
                }
            }
        }

        // Keyword density (word-boundary regex \b...\b, target 1.0% - 3.0%)
        $density = 0.0;
        if ($hasKeyword && $wordCount > 0) {
            $kwWords = count(preg_split('/\s+/u', $focusKeyword, -1, PREG_SPLIT_NO_EMPTY) ?: []);
            $pattern = '/\b'.preg_quote($focusKeyword, '/').'\b/iu';
            $hits = preg_match_all($pattern, $plain);
            $density = round((($hits * max(1, $kwWords)) / $wordCount) * 100, 2);
        }

        // Paragraph sentence limit check
        preg_match_all('/<p\b[^>]*>([\s\S]*?)<\/p>/i', $content, $paraMatches);
        $longParaCount = 0;
        foreach ($paraMatches[1] ?? [] as $pHtml) {
            $pText = $this->seoAnalyzer->stripHtml($pHtml);
            if ($pText === '') {
                continue;
            }
            if ($this->countSentences($pText) > $maxSentencesPerPara) {
                $longParaCount++;
            }
        }

        // Consecutive headings without body text between them
        $hasConsecutiveHeadings = (bool) preg_match('/<\/h[2-6]>\s*<h[2-6]\b/i', $content);

        // Internal link placeholder or real internal link
        $hasInternalLink = str_contains($content, '[internal_link:')
            || (bool) preg_match('/<a\b[^>]*href=["\'](?:\/|https?:\/\/[^"\']*\/(?:blog|projects)\/)[^"\']*["\']/i', $content);

        // Subheadings density: >= 1 H2+ every 300 words (for articles >= 300 words)
        $requiredSubheadings = $wordCount >= $subheadingEveryWords ? (int) floor($wordCount / $subheadingEveryWords) : 1;
        $actualSubheadings = count($headingMatches);

        // Slug contains keyword tokens
        $slugTokensOk = false;
        if ($hasKeyword && $slug !== '') {
            $kwSlug = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', $focusKeyword) ?? '', '-'));
            if ($kwSlug !== '' && str_contains(strtolower($slug), $kwSlug)) {
                $slugTokensOk = true;
            } else {
                $parts = array_filter(explode('-', $kwSlug), static fn (string $p): bool => strlen($p) >= 3);
                $matched = 0;
                foreach ($parts as $part) {
                    if (str_contains(strtolower($slug), $part)) {
                        $matched++;
                    }
                }
                $slugTokensOk = count($parts) > 0 && ($matched / count($parts)) >= 0.6;
            }
        }

        $wordRangeOk = $wordCount >= $minWords && ($maxWords === 0 || $wordCount <= $maxWords);

        $rawChecks = [
            // Category: keyword (40%)
            'focus_keyword_present' => ['category' => 'keyword', 'passed' => $hasKeyword, 'suggestion' => 'Isi Focus Keyword minimal 3 karakter.'],
            'keyword_in_title' => ['category' => 'keyword', 'passed' => $hasKeyword && $containsCI($title, $focusKeyword), 'suggestion' => 'Sertakan Focus Keyword di judul artikel.'],
            'keyword_in_meta_title' => ['category' => 'keyword', 'passed' => $hasKeyword && $containsCI($metaTitle, $focusKeyword), 'suggestion' => 'Sertakan Focus Keyword di Meta Title.'],
            'keyword_in_meta_description' => ['category' => 'keyword', 'passed' => $hasKeyword && $containsCI($metaDesc, $focusKeyword), 'suggestion' => 'Sertakan Focus Keyword di Meta Description.'],
            'keyword_in_excerpt' => ['category' => 'keyword', 'passed' => $hasKeyword && $containsCI($excerpt, $focusKeyword), 'suggestion' => 'Sertakan Focus Keyword di Excerpt / ringkasan.'],
            'keyword_in_first_paragraph' => ['category' => 'keyword', 'passed' => $hasKeyword && $containsCI($firstWindow, $focusKeyword), 'suggestion' => "Munculkan Focus Keyword pada {$firstParagraphWords} kata pertama pembuka."],
            'keyword_in_h2' => ['category' => 'keyword', 'passed' => $keywordInH2, 'suggestion' => 'Masukkan Focus Keyword minimal pada 1 subheading H2.'],
            'keyword_density' => ['category' => 'keyword', 'passed' => $density >= 1.0 && $density <= 3.0, 'suggestion' => "Pertahankan kepadatan keyword di 1.0%–3.0% (saat ini {$density}%)."],

            // Category: meta (25%)
            'meta_title_length' => ['category' => 'meta', 'passed' => mb_strlen($metaTitle) >= 50 && mb_strlen($metaTitle) <= 60, 'suggestion' => 'Panjang Meta Title harus 50–60 karakter.'],
            'meta_description_length' => ['category' => 'meta', 'passed' => mb_strlen($metaDesc) >= 140 && mb_strlen($metaDesc) <= 160, 'suggestion' => 'Panjang Meta Description harus 140–160 karakter.'],
            'excerpt_length' => ['category' => 'meta', 'passed' => mb_strlen($excerpt) >= 120 && mb_strlen($excerpt) <= 250, 'suggestion' => 'Panjang Excerpt harus 120–250 karakter.'],
            'slug_contains_keyword' => ['category' => 'meta', 'passed' => $slugTokensOk, 'suggestion' => 'Pastikan URL slug memuat kata kunci utama.'],

            // Category: readability (20%)
            'content_word_count' => ['category' => 'readability', 'passed' => $wordRangeOk, 'suggestion' => $maxWords > 0 ? "Target jumlah kata antara {$minWords}–{$maxWords} kata (saat ini {$wordCount})." : "Target jumlah kata minimal {$minWords} kata (saat ini {$wordCount})."],
            'paragraph_length' => ['category' => 'readability', 'passed' => $longParaCount === 0, 'suggestion' => "Pecah {$longParaCount} paragraf panjang agar maksimal {$maxSentencesPerPara} kalimat per paragraf."],

            // Category: structure (15%)
            'heading_hierarchy' => ['category' => 'structure', 'passed' => ! $hasH3BeforeH2 && ($wordCount < 200 || $hasH2), 'suggestion' => 'Gunakan hierarki heading rapi (wajib ada H2 sebelum H3).'],
            'internal_link_suggestion' => ['category' => 'structure', 'passed' => $hasInternalLink, 'suggestion' => 'Tambahkan internal link nyata atau placeholder [internal_link: topik].'],
            'no_consecutive_headings' => ['category' => 'structure', 'passed' => ! $hasConsecutiveHeadings, 'suggestion' => 'Sisipkan paragraf pengantar di antara dua heading yang berurutan.'],
            'has_subheadings' => ['category' => 'structure', 'passed' => $actualSubheadings >= $requiredSubheadings, 'suggestion' => "Tambahkan subheading H2/H3 minimal 1 setiap {$subheadingEveryWords} kata (butuh {$requiredSubheadings}, ada {$actualSubheadings})."],
        ];

        $categoryScores = [];
        $suggestions = [];
        $checksOut = [];
        $activeWeightSum = 0.0;
        $weightedPoints = 0.0;

        foreach (['keyword', 'meta', 'readability', 'structure'] as $cat) {
            $catTotal = 0;
            $catPassed = 0;
            foreach ($rawChecks as $key => $info) {
                if ($info['category'] !== $cat) {
                    continue;
                }
                $enabled = $enabledMap[$key] ?? true;
                $checksOut[$key] = [
                    'category' => $cat,
                    'enabled' => $enabled,
                    'passed' => $info['passed'],
                ];
                if (! $enabled) {
                    continue;
                }
                $catTotal++;
                if ($info['passed']) {
                    $catPassed++;
                } else {
                    $suggestions[] = $info['suggestion'];
                }
            }
            $catPct = $catTotal > 0 ? ($catPassed / $catTotal) * 100.0 : 100.0;
            $categoryScores[$cat] = (int) round($catPct);
            if ($catTotal > 0) {
                $w = (float) ($weights[$cat] ?? 0);
                $activeWeightSum += $w;
                $weightedPoints += ($catPct * $w);
            }
        }

        $finalScore = $activeWeightSum > 0 ? (int) round($weightedPoints / $activeWeightSum) : 100;

        return [
            'score' => $finalScore,
            'grade' => $finalScore >= 80 ? 'good' : ($finalScore >= 60 ? 'warning' : 'poor'),
            'word_count' => $wordCount,
            'keyword_density' => $density,
            'category_scores' => $categoryScores,
            'weights' => $weights,
            'checks' => $checksOut,
            'suggestions' => $suggestions,
            'min_words' => $minWords,
            'max_words' => $maxWords,
        ];
    }

    /**
     * Sentence counter aware of Indonesian abbreviations (Rp., PT., CV., dll., dsb., Yth., No.),
     * URLs, and thousand-grouped decimal numbers (100.000).
     */
    public function countSentences(string $text): int
    {
        $clean = trim($text);
        if ($clean === '') {
            return 0;
        }

        // Mask URLs & decimal/thousand-separated numbers
        $clean = preg_replace('/https?:\/\/\S+/i', 'URL', $clean) ?? $clean;
        $clean = preg_replace('/\b\d+(?:[.,]\d+)+\b/', 'NUM', $clean) ?? $clean;

        // Mask common Indonesian & English abbreviations so periods don't split sentences
        $abbrevs = ['Rp', 'PT', 'CV', 'Tbk', 'dll', 'dsb', 'dst', 'yth', 'no', 'dr', 'prof', 'ir', 'mr', 'mrs', 'ms', 'vs', 'e\\.g', 'i\\.e', 'etc'];
        $abbrRegex = '/\b('.implode('|', $abbrevs).')\./iu';
        $clean = preg_replace($abbrRegex, '$1', $clean) ?? $clean;

        $parts = preg_split('/[.!?]+(?:\s+|$)/u', $clean, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $valid = array_filter($parts, static fn (string $s): bool => trim($s) !== '' && preg_match('/[\p{L}\p{N}]/u', $s));

        return max(1, count($valid));
    }

    /**
     * Build corrective prompt feedback for auto-retry generation loops.
     *
     * @param  array<string, mixed>  $v2Result
     */
    public function buildRetryFeedback(array $v2Result): string
    {
        $suggestions = $v2Result['suggestions'] ?? [];
        if (empty($suggestions)) {
            return '';
        }

        return "Perbaiki poin SEO berikut pada draf artikel:\n- ".implode("\n- ", $suggestions);
    }

    public function resolveDefaultMinWords(string $funnel): int
    {
        return match ($funnel) {
            'mofu' => max(350, $this->settings->getInt('blog_strategy', 'min_words_mofu', 1200)),
            'bofu' => max(350, $this->settings->getInt('blog_strategy', 'min_words_bofu', 1500)),
            default => max(350, $this->settings->getInt('blog_strategy', 'min_words_tofu', 800)),
        };
    }

    public function resolveDefaultMaxWords(string $funnel): int
    {
        return match ($funnel) {
            'mofu' => max(0, $this->settings->getInt('blog_strategy', 'max_words_mofu', 0)),
            'bofu' => max(0, $this->settings->getInt('blog_strategy', 'max_words_bofu', 0)),
            default => max(0, $this->settings->getInt('blog_strategy', 'max_words_tofu', 0)),
        };
    }

    /**
     * @return array<string, int>
     */
    public function resolveWeights(): array
    {
        $raw = $this->settings->get('blog_seo_v2', 'category_weights', '');
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        return [
            'keyword' => (int) ($decoded['keyword'] ?? 40),
            'meta' => (int) ($decoded['meta'] ?? 25),
            'readability' => (int) ($decoded['readability'] ?? 20),
            'structure' => (int) ($decoded['structure'] ?? 15),
        ];
    }

    /**
     * @return array<string, bool>
     */
    public function resolveEnabledChecks(): array
    {
        $raw = $this->settings->get('blog_seo_v2', 'checks_enabled', '');
        $decoded = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($decoded) ? array_map(static fn ($v): bool => (bool) $v, $decoded) : [];
    }
}
