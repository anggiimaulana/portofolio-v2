<?php

namespace App\Services\Blog;

use App\Models\BlogBatch;
use App\Models\BlogPost;
use App\Models\MediaAsset;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Media\MediaStorageService;
use App\Services\Rag\AiKeyPoolService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Seo\ArticleSeoV2Validator;
use App\Services\Seo\InstantIndexerService;
use App\Services\Seo\InternalLinkResolverService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

class BlogBatchComposerService
{
    public function __construct(
        private readonly AiKeyPoolService $keyPool,
        private readonly SeoAnalyzerService $seoAnalyzer,
        private readonly ArticleSeoV2Validator $v2Validator,
        private readonly InternalLinkResolverService $linkResolver,
        private readonly WebsiteAnalyzerService $websiteAnalyzer,
        private readonly MediaStorageService $mediaService,
        private readonly InstantIndexerService $indexer,
        private readonly KnowledgeBaseService $kbService,
        private readonly ExternalCmsWebhookService $webhook,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly SystemSettingService $settings,
    ) {}

    /**
     * Claim and compose the next pending 'generating' post in queue.
     */
    public function composeNextPendingPost(): ?BlogPost
    {
        $post = BlogPost::where('status', 'generating')
            ->orderBy('created_at')
            ->orderBy('batch_seq')
            ->first();

        if (! $post) {
            return null;
        }

        return $this->composePost($post);
    }

    public function composePost(BlogPost $post): BlogPost
    {
        $lock = Cache::lock("blog_compose_post_{$post->id}", 120);
        if (! $lock->get()) {
            return $post->fresh() ?? $post;
        }

        try {
            return $this->doComposePost($post);
        } finally {
            $lock->release();
        }
    }

    private function doComposePost(BlogPost $post): BlogPost
    {
        $batch = $post->batch;
        $cfg = $batch?->config_json ?? [];
        $contextMode = (string) ($cfg['context_mode'] ?? 'projects');
        $contextText = $this->websiteAnalyzer->resolveContextText(
            $contextMode,
            $cfg['context_text'] ?? null,
            $cfg['crawl_url'] ?? null
        );
        $brandVoice = (string) $this->settings->get('blog_strategy', 'brand_voice', 'Pragmatic, production-tested software & AI engineering voice.');
        $retryThreshold = max(40, min(95, $this->settings->getInt('blog_seo_v2', 'retry_threshold', 60)));
        $retryMax = max(0, min(3, $this->settings->getInt('blog_seo_v2', 'retry_max', 2)));
        $generateCover = (bool) ($cfg['generate_image'] ?? true);

        try {
            $draft = $this->generateWithRetryLoop($post, $contextText, $brandVoice, $retryThreshold, $retryMax);

            $htmlEn = $this->seoAnalyzer->normalizeAiLatexToPlain($draft['content_html']);
            $htmlEn = $this->linkResolver->resolvePlaceholders($htmlEn, $post->id);
            $htmlEn = $this->seoAnalyzer->sanitizeHtml($htmlEn);

            $htmlId = $this->seoAnalyzer->normalizeAiLatexToPlain($draft['content_id_html'] ?: $draft['content_html']);
            $htmlId = $this->linkResolver->resolvePlaceholders($htmlId, $post->id);
            $htmlId = $this->seoAnalyzer->sanitizeHtml($htmlId);

            $kw = trim((string) ($post->focus_keyword_en ?: $draft['focus_keyword']));
            $metaTitle = $this->seoAnalyzer->fitStringWithKeyword((string) ($draft['meta_title'] ?? $post->title_en), $kw, 50, 60);
            $metaDesc = $this->seoAnalyzer->fitStringWithKeyword((string) ($draft['meta_description'] ?? ''), $kw, 140, 160);
            $excerpt = $this->seoAnalyzer->fitStringWithKeyword((string) ($draft['excerpt'] ?? ''), $kw, 130, 230);
            $metaTitleId = ! empty($draft['meta_title_id'])
                ? $this->seoAnalyzer->fitStringWithKeyword((string) $draft['meta_title_id'], $kw, 50, 60)
                : $metaTitle;
            $metaDescId = ! empty($draft['meta_description_id'])
                ? $this->seoAnalyzer->fitStringWithKeyword((string) $draft['meta_description_id'], $kw, 140, 160)
                : $metaDesc;

            $coverMediaId = $post->cover_media_id;
            $coverUrl = $post->cover_image_url;
            if ($generateCover && ! $coverUrl) {
                $coverAsset = $this->generateBrandedCoverAsset($post->title_en, $post->slug, strtoupper((string) ($post->funnel ?: 'BLOG')));
                if ($coverAsset) {
                    $coverMediaId = $coverAsset->id;
                    $coverUrl = $coverAsset->url;
                }
            }

            $eval = $this->seoAnalyzer->evaluate([
                'title' => $draft['title_en'] ?: $post->title_en,
                'meta_title' => $metaTitle,
                'meta_description' => $metaDesc,
                'excerpt' => $excerpt,
                'content' => $htmlEn,
                'focus_keyword' => $kw,
                'image' => $coverUrl ?? '',
                'canonical_url' => $post->canonical_url,
            ]);

            $isDueNow = $post->scheduled_at === null || $post->scheduled_at->lessThanOrEqualTo(now());
            $nextStatus = $isDueNow ? 'published' : 'scheduled';

            $post->update([
                'title_en' => Str::limit($draft['title_en'] ?: $post->title_en, 160, ''),
                'title_id' => Str::limit($draft['title_id'] ?: $post->title_id, 160, ''),
                'excerpt_en' => $excerpt,
                'excerpt_id' => $draft['excerpt_id'] ?: $excerpt,
                'content_en' => $htmlEn,
                'content_id' => $htmlId,
                'meta_title_en' => $metaTitle,
                'meta_title_id' => $metaTitleId,
                'meta_description_en' => $metaDesc,
                'meta_description_id' => $metaDescId,
                'tags' => array_slice((array) ($draft['tags'] ?? []), 0, 8),
                'cover_media_id' => $coverMediaId,
                'cover_image_url' => $coverUrl,
                'og_image' => $coverUrl,
                'seo_score' => $eval['score'],
                'seo_checks' => $eval['checks'],
                'word_count' => $eval['word_count'],
                'status' => $nextStatus,
                'published_at' => $nextStatus === 'published' ? now() : null,
                'generation_error' => null,
            ]);

            if ($nextStatus === 'published') {
                $this->kbService->syncBlogPost($post, false);
                $this->indexer->pingPostSlug($post->slug);
                $post->update(['last_pinged_at' => now()]);
                $this->webhook->dispatchForPost($post, 'article.published');
                $this->realtimeCache->bust('blog_batch_publish');
            }

            $this->syncBatchCounters($batch);

            return $post->fresh();
        } catch (Throwable $e) {
            $post->update([
                'status' => 'failed',
                'retry_count' => (int) $post->retry_count + 1,
                'generation_error' => Str::limit($e->getMessage(), 800),
            ]);
            $this->syncBatchCounters($batch);

            return $post->fresh();
        }
    }

    /**
     * Generate a clean 1200x630 Neobrutalism branded cover WebP using GD & store via MediaStorageService.
     */
    public function generateBrandedCoverAsset(string $title, string $slug, string $eyebrow = 'ENGINEERING BLOG'): ?MediaAsset
    {
        if (! function_exists('imagecreatetruecolor')) {
            return null;
        }

        $w = 1200;
        $h = 630;
        $im = imagecreatetruecolor($w, $h);
        if ($im === false) {
            return null;
        }

        $bg = imagecolorallocate($im, 244, 247, 252);
        $grid = imagecolorallocate($im, 219, 234, 254);
        $ink = imagecolorallocate($im, 15, 23, 42);
        $blue = imagecolorallocate($im, 29, 78, 216);
        $white = imagecolorallocate($im, 252, 253, 254);

        imagefilledrectangle($im, 0, 0, $w, $h, $bg);
        for ($x = 0; $x < $w; $x += 40) {
            imageline($im, $x, 0, $x, $h, $grid);
        }
        for ($y = 0; $y < $h; $y += 40) {
            imageline($im, 0, $y, $w, $y, $grid);
        }

        // Neobrutalism shadow & card
        imagefilledrectangle($im, 76, 76, $w - 56, $h - 56, $ink);
        imagefilledrectangle($im, 64, 64, $w - 68, $h - 68, $white);
        imagerectangle($im, 64, 64, $w - 68, $h - 68, $ink);
        imagerectangle($im, 65, 65, $w - 69, $h - 69, $ink);

        // Top accent bar
        imagefilledrectangle($im, 64, 64, $w - 68, 128, $blue);
        $fontBold = resource_path('fonts/PlusJakartaSans-Bold.ttf');
        if (is_file($fontBold) && function_exists('imagettftext')) {
            @imagettftext($im, 18, 0, 100, 105, $white, $fontBold, strtoupper($eyebrow));
            $wrapped = wordwrap(Str::limit($title, 84), 34, "\n");
            $lines = array_slice(explode("\n", $wrapped), 0, 4);
            $yPos = 225;
            foreach ($lines as $line) {
                @imagettftext($im, 34, 0, 100, $yPos, $ink, $fontBold, $line);
                $yPos += 58;
            }
            @imagettftext($im, 16, 0, 100, 520, $blue, $fontBold, 'anggimaulana.my.id/blog/'.$slug);
        } else {
            imagestring($im, 5, 100, 90, strtoupper($eyebrow), $white);
            imagestring($im, 5, 100, 240, Str::limit($title, 65), $ink);
        }

        ob_start();
        imagepng($im);
        $pngBytes = ob_get_clean();
        imagedestroy($im);

        if ($pngBytes === false || $pngBytes === '') {
            return null;
        }

        return $this->mediaService->storeGeneratedImageBytes($pngBytes, "{$slug}-cover.webp", 'blog/covers', 1600, 86, $title);
    }

    /**
     * @return array<string, mixed>
     */
    private function generateWithRetryLoop(
        BlogPost $post,
        string $contextText,
        string $brandVoice,
        int $retryThreshold,
        int $retryMax
    ): array {
        $feedback = '';
        $bestDraft = null;
        $bestScore = -1;

        for ($attempt = 0; $attempt <= $retryMax; $attempt++) {
            $prompt = implode("\n\n", array_filter([
                "Brand Voice: {$brandVoice}",
                "Funnel Stage: {$post->funnel} | Tone: {$post->tone} | Target Min Words: {$post->target_min_words}",
                "Title: {$post->title_en}",
                "Focus Keyword: {$post->focus_keyword_en}",
                $contextText !== '' ? "Business & Engineering Context:\n{$contextText}" : null,
                $feedback !== '' ? "CORRECTION REQUIRED FROM SEO AUDIT:\n{$feedback}" : null,
                'Return strictly JSON with keys: title_en, title_id, meta_title, meta_description, excerpt, excerpt_id, tags (array max 6), content_html (rich HTML with H2/H3, paragraphs <=4 sentences, and at least one [internal_link: topic]), content_id_html.',
            ]));

            $resp = $this->keyPool->chatCompletion([
                ['role' => 'system', 'content' => 'You are an expert technical SEO & software engineering writer. Output valid JSON only.'],
                ['role' => 'user', 'content' => $prompt],
            ], ['temperature' => 0.35, 'max_tokens' => 2800]);

            $raw = preg_replace('/^```json|```$/m', '', trim($resp['content'])) ?? '';
            $parsed = json_decode(trim($raw), true);
            if (! is_array($parsed) || empty($parsed['content_html'])) {
                throw new \RuntimeException('Respons LLM untuk artikel tidak berbentuk JSON yang valid.');
            }

            $v2 = $this->v2Validator->validate([
                'title' => (string) ($parsed['title_en'] ?? $post->title_en),
                'slug' => $post->slug,
                'meta_title' => (string) ($parsed['meta_title'] ?? ''),
                'meta_description' => (string) ($parsed['meta_description'] ?? ''),
                'excerpt' => (string) ($parsed['excerpt'] ?? ''),
                'content' => (string) $parsed['content_html'],
                'focus_keyword' => (string) $post->focus_keyword_en,
                'funnel' => (string) ($post->funnel ?: 'tofu'),
                'min_words' => (int) ($post->target_min_words ?: 800),
                'max_words' => (int) ($post->target_max_words ?: 0),
            ]);

            if ($v2['score'] > $bestScore) {
                $bestScore = $v2['score'];
                $bestDraft = $parsed;
            }

            $overMax = $v2['max_words'] > 0 && $v2['word_count'] > $v2['max_words'];
            if ($v2['score'] >= $retryThreshold && ! $overMax) {
                return $parsed;
            }

            $feedback = $this->v2Validator->buildRetryFeedback($v2);
        }

        return $bestDraft ?? [];
    }

    private function syncBatchCounters(?BlogBatch $batch): void
    {
        if (! $batch) {
            return;
        }

        $completed = BlogPost::where('batch_id', $batch->id)->whereIn('status', ['scheduled', 'published'])->count();
        $failed = BlogPost::where('batch_id', $batch->id)->where('status', 'failed')->count();
        $pending = BlogPost::where('batch_id', $batch->id)->where('status', 'generating')->count();

        $status = 'processing';
        if ($pending === 0) {
            $status = $failed > 0 ? ($completed > 0 ? 'partial' : 'failed') : 'completed';
        }

        $batch->update([
            'completed_articles' => $completed,
            'failed_articles' => $failed,
            'status' => $status,
        ]);
    }
}
