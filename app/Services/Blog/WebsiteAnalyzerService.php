<?php

namespace App\Services\Blog;

use App\Models\BlogCrawlLog;
use App\Models\KbSource;
use App\Models\Project;
use App\Services\Rag\AiKeyPoolService;
use App\Services\Security\AntiSsrfValidator;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class WebsiteAnalyzerService
{
    public function __construct(
        private readonly AntiSsrfValidator $ssrf,
        private readonly AiKeyPoolService $keyPool,
    ) {}

    /**
     * Fetch HTML metadata & up to 50 headings (h1-h3) safely with Anti-SSRF & 2MB cap.
     *
     * @return array<string, mixed>
     */
    public function fetchMeta(string $url): array
    {
        $safeUrl = $this->ssrf->assertSafeUrl($url);
        $resp = Http::timeout(10)
            ->withoutRedirecting()
            ->withHeaders(['User-Agent' => 'AnggiPortfolioBlogAnalyzer/1.0'])
            ->get($safeUrl);

        if (! $resp->successful()) {
            throw new \RuntimeException("Gagal mengambil URL target (HTTP {$resp->status()}).");
        }

        $html = substr($resp->body(), 0, 2 * 1024 * 1024);

        $title = '';
        if (preg_match('/<title[^>]*>([\s\S]*?)<\/title>/i', $html, $m)) {
            $title = trim(html_entity_decode(strip_tags($m[1]), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        }

        $lang = '';
        if (preg_match('/<html[^>]*\blang=["\']([^"\']+)["\']/i', $html, $m)) {
            $lang = trim($m[1]);
        }

        $extractMeta = static function (string $attrName, string $attrVal) use ($html): string {
            $q = preg_quote($attrVal, '/');
            if (preg_match("/<meta[^>]*{$attrName}=[\"']{$q}[\"'][^>]*content=[\"']([^\"']*)[\"']/i", $html, $m)) {
                return trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            }
            if (preg_match("/<meta[^>]*content=[\"']([^\"']*)[\"'][^>]*{$attrName}=[\"']{$q}[\"']/i", $html, $m)) {
                return trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            }

            return '';
        };

        $headings = [];
        if (preg_match_all('/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/i', $html, $hm, PREG_SET_ORDER)) {
            foreach (array_slice($hm, 0, 50) as $h) {
                $txt = trim(preg_replace('/\s+/', ' ', html_entity_decode(strip_tags($h[2]), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?? '');
                if ($txt !== '') {
                    $headings[] = ['level' => (int) $h[1], 'text' => Str::limit($txt, 160)];
                }
            }
        }

        return [
            'url' => $safeUrl,
            'title' => $title,
            'lang' => $lang,
            'description' => $extractMeta('name', 'description'),
            'generator' => $extractMeta('name', 'generator'),
            'og_title' => $extractMeta('property', 'og:title'),
            'og_image' => $extractMeta('property', 'og:image'),
            'headings' => $headings,
            'plain_text' => $this->extractReadableText($html),
        ];
    }

    /**
     * Crawl a target URL, summarize up to 250 words (LLM with clean fallback), record audit log,
     * and optionally save to RAG Knowledge Base staging.
     */
    public function crawlAndSummarize(string $url, bool $saveToKb = false, ?int $userId = null): BlogCrawlLog
    {
        try {
            $meta = $this->fetchMeta($url);
            $text = Str::limit((string) $meta['plain_text'], 12000, '');
            $summary = '';
            $tokensUsed = 0;

            try {
                $resp = $this->keyPool->chatCompletion([
                    ['role' => 'system', 'content' => 'Ringkas halaman web berikut secara faktual dalam maksimal 250 kata untuk konteks penulisan artikel SEO.'],
                    ['role' => 'user', 'content' => "URL: {$meta['url']}\nTitle: {$meta['title']}\n\n{$text}"],
                ], ['temperature' => 0.2, 'max_tokens' => 450]);

                $summary = trim((string) ($resp['content'] ?? ''));
                $tokensUsed = (int) ($resp['tokens_in'] ?? 0) + (int) ($resp['tokens_out'] ?? 0);
            } catch (Throwable) {
                $summary = Str::words($text, 220, '...');
            }

            $kbSourceId = null;
            if ($saveToKb && $summary !== '') {
                $kb = KbSource::create([
                    'source_type' => 'crawled_url',
                    'title' => Str::limit($meta['title'] ?: $meta['url'], 180, ''),
                    'slug' => Str::slug(($meta['title'] ?: 'crawl').'-'.Str::random(5)),
                    'category' => 'Crawled Context',
                    'public_url' => $meta['url'],
                    'raw_content' => "Source: {$meta['url']}\nTitle: {$meta['title']}\n\n{$summary}",
                    'status' => 'staging',
                    'is_active' => true,
                ]);
                $kbSourceId = $kb->id;
            }

            return BlogCrawlLog::create([
                'url' => Str::limit($meta['url'], 500, ''),
                'title' => Str::limit((string) $meta['title'], 255, ''),
                'language' => Str::limit((string) $meta['lang'], 24, ''),
                'summary' => $summary,
                'meta_json' => [
                    'description' => $meta['description'],
                    'generator' => $meta['generator'],
                    'og_title' => $meta['og_title'],
                    'og_image' => $meta['og_image'],
                    'headings_count' => count($meta['headings']),
                ],
                'tokens_used' => $tokensUsed,
                'status' => 'ok',
                'kb_source_id' => $kbSourceId,
                'created_by' => $userId,
            ]);
        } catch (Throwable $e) {
            return BlogCrawlLog::create([
                'url' => Str::limit($url, 500, ''),
                'status' => 'failed',
                'error_message' => Str::limit($e->getMessage(), 500),
                'created_by' => $userId,
            ]);
        }
    }

    /**
     * Multi-Source Context Resolver (capped at 5,000 chars).
     */
    public function resolveContextText(
        string $mode,
        ?string $manualText = null,
        ?string $crawlUrl = null,
        ?int $kbSourceId = null
    ): string {
        $resolved = match ($mode) {
            'manual' => trim((string) $manualText),
            'knowledge_base' => $this->resolveKbContext($kbSourceId),
            'integration', 'projects' => $this->resolveProjectsContext(),
            'crawl_url' => $crawlUrl ? (string) ($this->crawlAndSummarize($crawlUrl, false)->summary ?? '') : '',
            default => '',
        };

        return Str::limit(trim($resolved), 5000, '');
    }

    private function resolveKbContext(?int $kbSourceId): string
    {
        if ($kbSourceId) {
            $src = KbSource::find($kbSourceId);
            if ($src) {
                return Str::limit((string) $src->raw_content, 4000, '');
            }
        }

        $sources = KbSource::where('is_active', true)->orderByDesc('updated_at')->limit(5)->get(['title', 'raw_content']);

        return Str::limit(
            $sources->map(static fn (KbSource $s): string => "## {$s->title}\n".Str::limit((string) $s->raw_content, 700, ''))->implode("\n\n"),
            4000,
            ''
        );
    }

    private function resolveProjectsContext(): string
    {
        $projects = Project::with('skills:id,name')
            ->where('is_published', true)
            ->orderByDesc('is_featured')
            ->limit(6)
            ->get(['id', 'title_en', 'slug', 'summary_en']);

        return $projects->map(static function (Project $p): string {
            $stack = $p->skills->pluck('name')->implode(', ');

            return "- {$p->title_en} (/projects/{$p->slug}): {$p->summary_en}".($stack ? " [Stack: {$stack}]" : '');
        })->implode("\n");
    }

    private function extractReadableText(string $html): string
    {
        $stripped = preg_replace('/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/i', ' ', $html) ?? $html;
        $text = html_entity_decode(strip_tags($stripped), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim(preg_replace('/\s+/', ' ', $text) ?? '');
    }
}
