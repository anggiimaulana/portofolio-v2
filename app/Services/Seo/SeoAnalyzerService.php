<?php

namespace App\Services\Seo;

use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Str;
use Symfony\Component\HtmlSanitizer\HtmlSanitizer;
use Symfony\Component\HtmlSanitizer\HtmlSanitizerConfig;

class SeoAnalyzerService
{
    public function __construct(
        private readonly SystemSettingService $settings,
    ) {}

    public function stripHtml(?string $html): string
    {
        if (! $html) {
            return '';
        }
        $text = preg_replace('/<[^>]*>/', ' ', $html) ?? '';
        $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = preg_replace('/\s+([.,!?:;])/', '$1', $text) ?? $text;
        $text = preg_replace('/\s+/', ' ', $text) ?? $text;

        return trim($text);
    }

    public function countWords(?string $html): int
    {
        $plain = $this->stripHtml($html);
        if ($plain === '') {
            return 0;
        }
        $tokens = preg_split('/\s+/', $plain) ?: [];
        $count = 0;
        foreach ($tokens as $tok) {
            if (preg_match('/[\p{L}\p{N}]/u', $tok)) {
                $count++;
            }
        }

        return $count;
    }

    public function readingTimeMinutes(int $wordCount): int
    {
        return max(1, (int) ceil($wordCount / 200));
    }

    /**
     * Exact 11-indicator SEO Analyzer (100% parity with frontend evaluateSeo.ts using round()).
     */
    public function evaluate(array $input): array
    {
        $title = trim((string) ($input['title'] ?? ''));
        $metaTitle = trim((string) ($input['meta_title'] ?? ''));
        $metaDesc = trim((string) ($input['meta_description'] ?? ''));
        $excerpt = trim((string) ($input['excerpt'] ?? ''));
        $content = (string) ($input['content'] ?? '');
        $focusKeyword = trim((string) ($input['focus_keyword'] ?? ''));
        $image = trim((string) ($input['image'] ?? ''));
        $canonical = trim((string) ($input['canonical_url'] ?? ''));

        $wordCount = $this->countWords($content);
        $hasKeyword = mb_strlen($focusKeyword) >= 3;
        $containsCI = static fn (string $haystack, string $needle): bool => $needle !== '' && mb_stripos($haystack, $needle) !== false;

        $canonicalValid = false;
        if ($canonical !== '') {
            $parsed = parse_url($canonical);
            $canonicalValid = is_array($parsed)
                && in_array(strtolower((string) ($parsed['scheme'] ?? '')), ['http', 'https'], true)
                && ! empty($parsed['host']);
        }

        $checks = [
            'focus_keyword_present' => $hasKeyword,
            'keyword_in_title' => $hasKeyword && $containsCI($title, $focusKeyword),
            'keyword_in_meta_title' => $hasKeyword && $containsCI($metaTitle, $focusKeyword),
            'keyword_in_meta_description' => $hasKeyword && $containsCI($metaDesc, $focusKeyword),
            'keyword_in_excerpt' => $hasKeyword && $containsCI($excerpt, $focusKeyword),
            'meta_title_length' => mb_strlen($metaTitle) >= 50 && mb_strlen($metaTitle) <= 60,
            'meta_description_length' => mb_strlen($metaDesc) >= 140 && mb_strlen($metaDesc) <= 160,
            'excerpt_length' => mb_strlen($excerpt) >= 120 && mb_strlen($excerpt) <= 250,
            'content_word_count' => $wordCount >= 350,
            'has_primary_image' => $image !== '',
            'canonical_url_valid' => $canonicalValid,
        ];

        $total = count($checks);
        $passed = count(array_filter($checks));
        // Fix #2 from DagangBot Audit: use round() on both backend & frontend for exact parity
        $score = (int) round(($passed / $total) * 100);
        $grade = $score >= 80 ? 'good' : ($score >= 60 ? 'warning' : 'poor');

        return [
            'score' => $score,
            'grade' => $grade,
            'passed' => $passed,
            'total' => $total,
            'word_count' => $wordCount,
            'reading_time' => $this->readingTimeMinutes($wordCount),
            'checks' => $checks,
        ];
    }

    /**
     * Recover raw Markdown accidentally pasted as plain <p>...</p> lines inside a rich-text editor.
     * Leaves genuine rich HTML (containing h2-h4, table, ul, ol, pre, blockquote) untouched.
     */
    public function upgradePlainMarkdownIfNeeded(?string $html): string
    {
        $raw = trim((string) ($html ?? ''));
        if ($raw === '') {
            return '';
        }

        if (preg_match('/<(?:h[1-6]|table|ul|ol|pre|blockquote)\b/i', $raw) === 1) {
            return $raw;
        }

        $plain = preg_replace('/<br\s*\/?>/i', "\n", $raw) ?? $raw;
        $plain = preg_replace('/<\/p>\s*<p[^>]*>/i', "\n", $plain) ?? $plain;
        $plain = preg_replace('/<\/?(?:p|div)[^>]*>/i', "\n", $plain) ?? $plain;
        $plain = trim(html_entity_decode(strip_tags($plain), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        if ($plain === '') {
            return $raw;
        }

        $lines = preg_split('/\r\n?|\n/', $plain) ?: [];
        $blockSignals = 0;
        $hasHeadingOrTable = false;

        foreach ($lines as $i => $line) {
            $t = trim($line);
            if (preg_match('/^#{1,4}\s+\S/', $t) === 1) {
                $blockSignals += 2;
                $hasHeadingOrTable = true;
            }
            if (str_starts_with($t, '```')) {
                $blockSignals += 2;
            }
            if (str_contains($t, '|') && isset($lines[$i + 1]) && preg_match('/^\|?[\s:|-]*-{2,}[\s:|-]*\|/', trim($lines[$i + 1])) === 1) {
                $blockSignals += 3;
                $hasHeadingOrTable = true;
            }
        }

        if (count(array_filter($lines, static fn (string $l): bool => preg_match('/^[-*+]\s+\S/', trim($l)) === 1)) >= 2) {
            $blockSignals += 2;
        }
        if (count(array_filter($lines, static fn (string $l): bool => preg_match('/^\d+\.\s+\S/', trim($l)) === 1)) >= 2) {
            $blockSignals += 2;
        }

        $inlineSignals = 0;
        if (preg_match('/\*\*[^*\n]{2,}\*\*/', $plain) === 1) {
            $inlineSignals++;
        }
        if (preg_match('/`[^`\n]{2,}`/', $plain) === 1) {
            $inlineSignals++;
        }
        if (preg_match('/\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/', $plain) === 1) {
            $inlineSignals++;
        }

        if ($blockSignals < 2 && ! ($hasHeadingOrTable && $inlineSignals >= 1) && $inlineSignals < 2) {
            return $raw;
        }

        // Preserve consecutive single lines from <p>...</p> as separated Markdown paragraphs when needed
        $normalizedMd = preg_replace("/\n{3,}/", "\n\n", $plain) ?? $plain;
        $rebuilt = [];
        $inTable = false;
        $inCode = false;
        foreach (preg_split('/\n/', $normalizedMd) ?: [] as $line) {
            $t = trim($line);
            if (str_starts_with($t, '```')) {
                $inCode = ! $inCode;
                $rebuilt[] = $line;
                continue;
            }
            if ($inCode) {
                $rebuilt[] = $line;
                continue;
            }
            $isPipeRow = str_contains($t, '|') && str_starts_with($t, '|');
            if ($isPipeRow) {
                if (! $inTable && ! empty($rebuilt) && end($rebuilt) !== '') {
                    $rebuilt[] = '';
                }
                $rebuilt[] = $t;
                $inTable = true;
                continue;
            }
            if ($inTable) {
                $inTable = false;
                if ($t !== '') {
                    $rebuilt[] = '';
                }
            }
            if ($t === '') {
                $rebuilt[] = '';
            } elseif (preg_match('/^(?:#{1,4}\s|[-*+]\s|\d+\.\s|>\s)/', $t) === 1) {
                if (! empty($rebuilt) && end($rebuilt) !== '' && ! preg_match('/^(?:[-*+]\s|\d+\.\s|>\s)/', (string) end($rebuilt))) {
                    $rebuilt[] = '';
                }
                $rebuilt[] = $t;
            } else {
                if (! empty($rebuilt) && end($rebuilt) !== '' && preg_match('/^#{1,4}\s/', (string) end($rebuilt))) {
                    $rebuilt[] = '';
                }
                $rebuilt[] = $t;
                $rebuilt[] = '';
            }
        }

        return Str::markdown(implode("\n", $rebuilt), [
            'html_input' => 'escape',
            'allow_unsafe_links' => false,
        ]);
    }

    /**
     * Save-time XSS Sanitizer:
     * - Demotes pasted <h1> to <h2> (Fix #5: no duplicate H1)
     * - Preserves colwidth, download-card attributes, formula cards, and internal link equity (Fix #7: no forced nofollow)
     */
    public function sanitizeHtml(?string $html): string
    {
        if (! $html || trim($html) === '') {
            return '';
        }

        // Fix #5: Convert any <h1> inside body into <h2>
        $normalized = preg_replace('/<h1(\b[^>]*)>/i', '<h2$1>', $html) ?? $html;
        $normalized = preg_replace('/<\/h1>/i', '</h2>', $normalized) ?? $normalized;

        // Preserve TipTap resizable table <col> widths across style-stripping sanitization
        $normalized = preg_replace_callback(
            '/<col\b([^>]*)>/i',
            static function (array $matches): string {
                $attrs = $matches[1];
                if (preg_match('/style\s*=\s*["\'][^"\']*?(?:width|min-width)\s*:\s*(\d+)(?:px)?[^"\']*["\']/i', $attrs, $widthMatch)) {
                    $hasWidthAttr = preg_match('/\bwidth\s*=/i', $attrs) === 1;
                    if (! $hasWidthAttr) {
                        $attrs .= ' width="'.(int) $widthMatch[1].'"';
                    }
                }

                return '<col'.$attrs.'>';
            },
            $normalized
        ) ?? $normalized;

        // Strip unsafe schemes or protocol-relative URLs from data-download-url before saving
        $normalized = preg_replace_callback(
            '/\s+data-download-url\s*=\s*(["\'])(.*?)\1/is',
            static function (array $matches): string {
                $rawUrl = trim(html_entity_decode($matches[2], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
                if ($rawUrl === '' || str_starts_with($rawUrl, '//')) {
                    return '';
                }
                if (str_starts_with($rawUrl, '/') || str_starts_with($rawUrl, '#')) {
                    return $matches[0];
                }
                $scheme = parse_url($rawUrl, PHP_URL_SCHEME);
                if (! is_string($scheme) || ! in_array(strtolower($scheme), ['http', 'https'], true)) {
                    return '';
                }

                return $matches[0];
            },
            $normalized
        ) ?? $normalized;

        $config = (new HtmlSanitizerConfig)
            ->allowSafeElements()
            ->allowStaticElements()
            ->allowRelativeLinks()
            ->allowRelativeMedias()
            ->allowLinkSchemes(['http', 'https', 'mailto', 'tel'])
            ->allowMediaSchemes(['http', 'https'])
            ->allowAttribute('class', '*')
            ->allowAttribute('id', '*')
            ->allowAttribute('title', '*')
            ->allowAttribute('target', 'a')
            ->allowAttribute('rel', 'a')
            ->allowAttribute('download', 'a')
            ->allowAttribute('data-download', ['a', 'div', 'span'])
            ->allowAttribute('data-download-style', 'a')
            ->allowAttribute('data-download-url', ['div', 'a'])
            ->allowAttribute('data-download-title', 'div')
            ->allowAttribute('data-download-filename', 'div')
            ->allowAttribute('data-download-size', 'div')
            ->allowAttribute('data-download-ext', ['div', 'span'])
            ->allowAttribute('data-download-desc', 'div')
            ->allowAttribute('colwidth', ['th', 'td', 'col'])
            ->allowAttribute('colspan', ['th', 'td'])
            ->allowAttribute('rowspan', ['th', 'td'])
            ->allowAttribute('span', ['colgroup', 'col'])
            ->allowAttribute('align', ['th', 'td'])
            ->allowAttribute('loading', 'img')
            ->allowAttribute('width', ['img', 'col'])
            ->allowAttribute('height', 'img')
            ->dropAttribute('style', '*');

        $sanitizer = new HtmlSanitizer($config);

        return trim($sanitizer->sanitize($normalized));
    }

    /**
     * Hard-block validation rules for published/scheduled posts (symmetric with frontend).
     *
     * @param  array<string, mixed>  $eval
     * @return array<string, string>
     */
    public function validateStrictPublish(array $eval, string $status): array
    {
        if (! in_array($status, ['published', 'scheduled'], true)) {
            return [];
        }

        $checks = $eval['checks'] ?? [];
        $wordCount = (int) ($eval['word_count'] ?? 0);
        $errors = [];

        if (empty($checks['focus_keyword_present'])) {
            $errors['focus_keyword_en'] = 'Focus keyword minimal 3 karakter wajib diisi sebelum publish/jadwal.';
        }
        if (empty($checks['content_word_count'])) {
            $errors['content_en'] = "Konten artikel minimal 350 kata sebelum publish/jadwal (saat ini {$wordCount} kata).";
        }
        if (empty($checks['meta_title_length'])) {
            $errors['meta_title_en'] = 'Meta Title wajib memiliki panjang 50–60 karakter sebelum publish/jadwal.';
        }
        if (empty($checks['meta_description_length'])) {
            $errors['meta_description_en'] = 'Meta Description wajib memiliki panjang 140–160 karakter sebelum publish/jadwal.';
        }
        if (empty($checks['excerpt_length'])) {
            $errors['excerpt_en'] = 'Excerpt wajib memiliki panjang 120–250 karakter sebelum publish/jadwal.';
        }
        if (empty($checks['canonical_url_valid'])) {
            $errors['canonical_url'] = 'Canonical URL wajib menggunakan skema http/https yang valid.';
        }

        return $errors;
    }

    /**
     * Auto-fit AI-generated SEO metadata string into strict [minLen, maxLen] bounds & ensure keyword presence.
     */
    public function fitStringWithKeyword(
        string $text,
        string $keyword,
        int $minLen,
        int $maxLen,
        string $padContext = 'engineering architecture guide'
    ): string {
        $clean = trim(preg_replace('/\s+/', ' ', $text) ?? '');
        $kw = trim($keyword);

        if ($kw !== '' && mb_stripos($clean, $kw) === false) {
            $clean = $clean === '' ? $kw : "{$kw}: {$clean}";
        }

        if (mb_strlen($clean) > $maxLen) {
            $slice = mb_substr($clean, 0, $maxLen);
            $lastSpace = mb_strrpos($slice, ' ');
            if ($lastSpace !== false && $lastSpace >= $minLen) {
                $slice = mb_substr($slice, 0, $lastSpace);
            }
            $clean = rtrim($slice, " \t\n\r\0\x0B.,;:-");
        }

        if (mb_strlen($clean) < $minLen) {
            $suffixes = array_filter([
                $padContext,
                'complete production implementation',
                'best practices and benchmarks',
            ]);
            foreach ($suffixes as $suffix) {
                $candidate = trim("{$clean} — {$suffix}");
                if (mb_strlen($candidate) <= $maxLen) {
                    $clean = $candidate;
                } else {
                    $remaining = $maxLen - mb_strlen($clean) - 3;
                    if ($remaining > 8) {
                        $clean = trim($clean.' — '.Str::limit($suffix, $remaining, ''));
                    }
                    break;
                }
                if (mb_strlen($clean) >= $minLen) {
                    break;
                }
            }
        }

        if (mb_strlen($clean) > $maxLen) {
            $clean = rtrim(mb_substr($clean, 0, $maxLen), " \t\n\r\0\x0B.,;:-");
        }

        return $clean;
    }

    /**
     * Recover corrupted JSON-escaped LaTeX backslashes and normalize LaTeX expressions cleanly.
     */
    public function normalizeAiLatexToPlain(string $content): string
    {
        if (trim($content) === '') {
            return '';
        }

        // Recover common JSON-escaped sequences (\text -> tab+ext, \frac -> formfeed+rac, \times -> tab+imes)
        $fixed = str_replace(
            ["\text{", "\textbf{", "\textrm{", "\frac{", "\times"],
            ['\\text{', '\\textbf{', '\\textrm{', '\\frac{', '\\times'],
            $content
        );

        $convertExpr = static function (string $expr): string {
            $cur = trim($expr);
            for ($pass = 0; $pass < 8; $pass++) {
                $next = preg_replace('/\\\\(?:text|textbf|textrm|mathrm|mathbf|operatorname)\{([^{}]*)\}/', '$1', $cur) ?? $cur;
                if ($next === $cur) {
                    break;
                }
                $cur = $next;
            }

            for ($pass = 0; $pass < 6; $pass++) {
                $next = preg_replace('/\\\\[dt]?frac\{([^{}]+)\}\{([^{}]+)\}/', '($1 ÷ $2)', $cur) ?? $cur;
                if ($next === $cur) {
                    break;
                }
                $cur = $next;
            }

            return trim(str_replace(
                ['\\times', '\\cdot', '\\div', '\\leq', '\\le', '\\geq', '\\ge', '\\neq', '\\ne', '\\approx', '\\pm', '\\to', '\\infty'],
                ['×', '·', '÷', '≤', '≤', '≥', '≥', '≠', '≠', '≈', '±', '→', '∞'],
                $cur
            ));
        };

        $displayPattern = '/'.preg_quote('$$', '/').'([\s\S]+?)'.preg_quote('$$', '/').'|'.preg_quote('\\[', '/').'([\s\S]+?)'.preg_quote('\\]', '/').'/';
        $fixed = preg_replace_callback($displayPattern, static function (array $m) use ($convertExpr): string {
            $raw = ($m[1] ?? '') !== '' ? $m[1] : ($m[2] ?? '');

            return '<blockquote><p><strong>Rumus:</strong> <code>'.htmlspecialchars($convertExpr($raw), ENT_QUOTES, 'UTF-8').'</code></p></blockquote>';
        }, $fixed) ?? $fixed;

        return $fixed;
    }

    /**
     * Extract ## FAQ / Pertanyaan Umum Q&A pairs from article HTML for FAQPage JSON-LD rich snippets.
     *
     * @return array<int, array{question: string, answer: string}>
     */
    public function extractFaqItems(string $html): array
    {
        if (trim($html) === '') {
            return [];
        }

        if (! preg_match('/<h2[^>]*>[^<]*(?:faq|pertanyaan umum|frequently asked)[^<]*<\/h2>([\s\S]*?)(?=<h2\b|$)/i', $html, $section)) {
            return [];
        }

        $faqBody = $section[1];
        $items = [];

        if (preg_match_all('/<h[34][^>]*>([\s\S]*?)<\/h[34]>\s*([\s\S]*?)(?=<h[34]\b|$)/i', $faqBody, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $match) {
                $question = $this->stripHtml($match[1]);
                $answer = $this->stripHtml($match[2]);
                if ($question !== '' && $answer !== '') {
                    $items[] = [
                        'question' => $question,
                        'answer' => Str::limit($answer, 600),
                    ];
                }
            }
        }

        return array_slice($items, 0, 10);
    }

    public function pingSearchEngines(string $slug, bool $force = false): array
    {
        return app(InstantIndexerService::class)->pingPostSlug($slug, $force);
    }
}
