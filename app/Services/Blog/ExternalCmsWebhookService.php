<?php

namespace App\Services\Blog;

use App\Jobs\DispatchExternalCmsWebhookJob;
use App\Models\BlogPost;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class ExternalCmsWebhookService
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AntiSsrfValidator $ssrf,
    ) {}

    public function isEnabled(): bool
    {
        $url = trim((string) $this->settings->get('blog_webhook', 'url', ''));

        return $this->settings->getBool('blog_webhook', 'enabled', false) && $url !== '';
    }

    /**
     * Build signed HMAC-SHA256 webhook headers and JSON body for a blog post event.
     *
     * @return array{url: string, headers: array<string, string>, payload: array<string, mixed>, raw_body: string}
     */
    public function buildSignedPayload(BlogPost $post, string $event = 'article.published', ?int $timestamp = null): array
    {
        $url = trim((string) $this->settings->get('blog_webhook', 'url', ''));
        $safeUrl = $this->ssrf->assertSafeUrl($url, true);
        $secret = (string) $this->settings->get('blog_webhook', 'secret_token', '');
        $includeContent = $this->settings->getBool('blog_webhook', 'include_content', true);
        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', '')), '/');

        $data = [
            'id' => $post->id,
            'slug' => $post->slug,
            'url' => "{$baseUrl}/blog/{$post->slug}",
            'title_en' => $post->title_en,
            'title_id' => $post->title_id,
            'funnel' => $post->funnel,
            'sector' => $post->sector,
            'focus_keyword' => $post->focus_keyword_en,
            'status' => $post->status,
            'seo_score' => $post->seo_score,
            'word_count' => $post->word_count,
            'published_at' => $post->published_at?->toIso8601String(),
        ];

        if ($includeContent) {
            $data['meta_title'] = $post->meta_title_en;
            $data['meta_description'] = $post->meta_description_en;
            $data['excerpt'] = $post->excerpt_en;
            $data['category'] = $post->category?->name_en;
            $data['tags'] = $post->tags ?? [];
            $data['content_html'] = $post->content_en;
            $data['content_id_html'] = $post->content_id;
        }

        $payload = [
            'event' => $event,
            'timestamp' => $timestamp ?? now()->timestamp,
            'data' => $data,
        ];

        $rawBody = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}';
        $sig = hash_hmac('sha256', $rawBody, $secret);
        $tsStr = (string) $payload['timestamp'];

        return [
            'url' => $safeUrl,
            'payload' => $payload,
            'raw_body' => $rawBody,
            'headers' => [
                'Content-Type' => 'application/json',
                'X-Portfolio-Event' => $event,
                'X-Portfolio-Timestamp' => $tsStr,
                'X-Portfolio-Signature' => 'sha256='.$sig,
                'X-DagangBot-Event' => $event,
                'X-DagangBot-Timestamp' => $tsStr,
                'X-DagangBot-Signature' => 'sha256='.$sig,
            ],
        ];
    }

    /**
     * Queue webhook delivery with 3x exponential backoff (2m, 4m, 8m) when enabled.
     */
    public function dispatchForPost(BlogPost $post, string $event = 'article.published'): void
    {
        if (! $this->isEnabled()) {
            return;
        }

        DispatchExternalCmsWebhookJob::dispatch($post->id, $event);
    }

    /**
     * Execute HTTP delivery synchronously (used by queued job & connection test).
     *
     * @return array{ok: bool, status: int, message: string}
     */
    public function deliverNow(BlogPost $post, string $event = 'article.published'): array
    {
        $post->loadMissing('category');
        $built = $this->buildSignedPayload($post, $event);

        $resp = Http::timeout(12)
            ->withoutRedirecting()
            ->withHeaders($built['headers'])
            ->withBody($built['raw_body'], 'application/json')
            ->post($built['url']);

        return [
            'ok' => $resp->successful(),
            'status' => $resp->status(),
            'message' => $resp->successful()
                ? 'HTTP '.$resp->status().' OK'
                : 'HTTP '.$resp->status().': '.Str::limit($resp->body(), 160),
        ];
    }

    /**
     * Test external CMS webhook endpoint with signed sample payload.
     *
     * @param  array<string, mixed>  $override
     * @return array{ok: bool, latency_ms: int, message: string}
     */
    public function testConnection(array $override = []): array
    {
        $start = microtime(true);
        $url = trim((string) ($override['url'] ?? $this->settings->get('blog_webhook', 'url', '')));
        $secret = (string) ($override['secret_token'] ?? '');
        if ($secret === '' || str_contains($secret, '****')) {
            $secret = (string) $this->settings->get('blog_webhook', 'secret_token', '');
        }

        if ($url === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'URL Webhook CMS Eksternal wajib diisi.'];
        }

        try {
            $safeUrl = $this->ssrf->assertSafeUrl($url, true);
            $ts = (string) now()->timestamp;
            $rawBody = json_encode([
                'event' => 'article.webhook_test',
                'timestamp' => (int) $ts,
                'data' => ['title' => 'Blog CMS HMAC-SHA256 Test Ping', 'slug' => 'webhook-test-ping'],
            ], JSON_UNESCAPED_SLASHES) ?: '{}';
            $sig = 'sha256='.hash_hmac('sha256', $rawBody, $secret);

            $resp = Http::timeout(10)
                ->withoutRedirecting()
                ->withHeaders([
                    'Content-Type' => 'application/json',
                    'X-Portfolio-Event' => 'article.webhook_test',
                    'X-Portfolio-Timestamp' => $ts,
                    'X-Portfolio-Signature' => $sig,
                    'X-DagangBot-Event' => 'article.webhook_test',
                    'X-DagangBot-Timestamp' => $ts,
                    'X-DagangBot-Signature' => $sig,
                ])
                ->withBody($rawBody, 'application/json')
                ->post($safeUrl);

            $latency = (int) round((microtime(true) - $start) * 1000);

            return [
                'ok' => $resp->successful(),
                'latency_ms' => $latency,
                'message' => $resp->successful()
                    ? "Webhook CMS Eksternal merespons HTTP {$resp->status()} OK ({$latency} ms)."
                    : "Webhook CMS mengembalikan HTTP {$resp->status()}: ".Str::limit($resp->body(), 150),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'message' => 'Gagal menghubungi Webhook CMS: '.Str::limit($e->getMessage(), 180),
            ];
        }
    }
}
