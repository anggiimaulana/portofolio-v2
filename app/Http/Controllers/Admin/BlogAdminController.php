<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BlogBatch;
use App\Models\BlogCategory;
use App\Models\BlogCrawlLog;
use App\Models\BlogKeyword;
use App\Models\BlogPost;
use App\Models\MediaAsset;
use App\Models\SiteProfile;
use App\Services\Blog\BlogBatchComposerService;
use App\Services\Blog\BlogExportService;
use App\Services\Blog\BlogSchedulerService;
use App\Services\Blog\BlogStrategyService;
use App\Services\Blog\ExternalCmsWebhookService;
use App\Services\Blog\WebsiteAnalyzerService;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Media\MediaStorageService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Security\AuditTrackerService;
use App\Services\Seo\ArticleSeoV2Validator;
use App\Services\Seo\GoogleSearchConsoleService;
use App\Services\Seo\InstantIndexerService;
use App\Services\Seo\InternalLinkResolverService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class BlogAdminController extends Controller
{
    public function __construct(
        private readonly SeoAnalyzerService $seoService,
        private readonly ArticleSeoV2Validator $v2Validator,
        private readonly InternalLinkResolverService $linkResolver,
        private readonly BlogStrategyService $strategy,
        private readonly BlogSchedulerService $scheduler,
        private readonly BlogBatchComposerService $composer,
        private readonly BlogExportService $exporter,
        private readonly WebsiteAnalyzerService $websiteAnalyzer,
        private readonly MediaStorageService $mediaService,
        private readonly InstantIndexerService $indexer,
        private readonly GoogleSearchConsoleService $gsc,
        private readonly ExternalCmsWebhookService $webhook,
        private readonly AuditTrackerService $tracker,
        private readonly KnowledgeBaseService $kbService,
        private readonly SystemSettingService $settings,
        private readonly AntiSsrfValidator $ssrf,
        private readonly RealtimeCacheService $realtimeCache,
    ) {}

    public function index(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $status = trim((string) $request->query('status', ''));
        $funnel = trim((string) $request->query('funnel', ''));
        $categoryId = trim((string) $request->query('category_id', ''));
        $seoGrade = trim((string) $request->query('seo_grade', ''));
        $sort = (string) $request->query('sort', 'latest');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = BlogPost::with(['category', 'cover'])
            ->select([
                'id', 'batch_id', 'batch_seq', 'category_id', 'author_name', 'funnel', 'sector', 'tone',
                'title_en', 'title_id', 'slug', 'status', 'published_at', 'scheduled_at', 'retry_count',
                'generation_error', 'is_featured', 'seo_score', 'word_count', 'views_count', 'claps_count',
                'cover_media_id', 'cover_image_url', 'last_pinged_at', 'gsc_index_status', 'gsc_coverage_state',
                'gsc_last_checked_at', 'updated_at',
            ]);

        if ($q !== '') {
            $query->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('title_id', 'like', "%{$q}%")->orWhere('slug', 'like', "%{$q}%"));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }
        if ($funnel !== '') {
            $query->where('funnel', $funnel);
        }
        if ($categoryId !== '' && is_numeric($categoryId)) {
            $query->where('category_id', (int) $categoryId);
        }
        if ($seoGrade === 'good') {
            $query->where('seo_score', '>=', 80);
        } elseif ($seoGrade === 'warning') {
            $query->whereBetween('seo_score', [60, 79]);
        } elseif ($seoGrade === 'poor') {
            $query->where('seo_score', '<', 60);
        }

        match ($sort) {
            'seo' => $query->orderByDesc('seo_score'),
            'views' => $query->orderByDesc('views_count'),
            'oldest' => $query->orderBy('id'),
            default => $query->orderByDesc('id'),
        };

        return Inertia::render('Admin/Blog/Index', [
            'posts' => $query->paginate($perPage)->withQueryString(),
            'categories' => BlogCategory::withCount('posts')->orderBy('sort_order')->get(),
            'batches' => BlogBatch::withCount('posts')->orderByDesc('id')->limit(10)->get(),
            'keywords' => BlogKeyword::orderByDesc('id')->limit(100)->get(),
            'crawlLogs' => BlogCrawlLog::orderByDesc('id')->limit(20)->get(),
            'gscConfigured' => $this->gsc->isConfigured(),
            'funnelOptions' => BlogStrategyService::FUNNEL_OPTIONS,
            'tonePresets' => BlogStrategyService::TONE_PRESETS,
            'stats' => [
                'total' => BlogPost::count(),
                'published' => BlogPost::where('status', 'published')->count(),
                'scheduled' => BlogPost::where('status', 'scheduled')->count(),
                'generating' => BlogPost::where('status', 'generating')->count(),
                'draft' => BlogPost::where('status', 'draft')->count(),
                'failed' => BlogPost::where('status', 'failed')->count(),
                'avg_seo' => (int) round((float) (BlogPost::avg('seo_score') ?? 0)),
            ],
            'filters' => [
                'q' => $q,
                'status' => $status,
                'funnel' => $funnel,
                'category_id' => $categoryId,
                'seo_grade' => $seoGrade,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Manage Blog & SEO Engine', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Admin/Blog/Editor', [
            'post' => null,
            'categories' => BlogCategory::orderBy('sort_order')->get(),
            'mediaImages' => MediaAsset::where('mime_type', 'like', 'image/%')->orderByDesc('id')->limit(60)->get(),
            'mediaFiles' => MediaAsset::where('visibility', 'public')->where('mime_type', 'not like', 'image/%')->orderByDesc('id')->limit(40)->get(),
            'defaultAuthor' => SiteProfile::first()?->full_name ?? 'Anggi Maulana',
            'primaryUrl' => rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/'),
            'aiSeoEnabled' => $this->settings->getBool('ai_seo', 'enabled', false),
            'funnelOptions' => BlogStrategyService::FUNNEL_OPTIONS,
            'tonePresets' => BlogStrategyService::TONE_PRESETS,
            'seo' => ['title' => 'Write New Article', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function edit(BlogPost $post): Response
    {
        return Inertia::render('Admin/Blog/Editor', [
            'post' => $post->load(['category', 'cover']),
            'categories' => BlogCategory::orderBy('sort_order')->get(),
            'mediaImages' => MediaAsset::where('mime_type', 'like', 'image/%')->orderByDesc('id')->limit(60)->get(),
            'mediaFiles' => MediaAsset::where('visibility', 'public')->where('mime_type', 'not like', 'image/%')->orderByDesc('id')->limit(40)->get(),
            'defaultAuthor' => SiteProfile::first()?->full_name ?? 'Anggi Maulana',
            'primaryUrl' => rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/'),
            'aiSeoEnabled' => $this->settings->getBool('ai_seo', 'enabled', false),
            'funnelOptions' => BlogStrategyService::FUNNEL_OPTIONS,
            'tonePresets' => BlogStrategyService::TONE_PRESETS,
            'seo' => ['title' => 'Edit Article: '.$post->title_en, 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $post = $this->persistPost($request, null);
        $this->realtimeCache->bust('blog_create');

        return redirect()->to('/'.config('portfolio.admin_prefix', 'platform').'/blog/'.$post->id.'/edit')
            ->with('success', "Artikel \"{$post->title_en}\" berhasil dibuat (Skor SEO: {$post->seo_score}/100).");
    }

    public function update(Request $request, BlogPost $post): RedirectResponse
    {
        $updated = $this->persistPost($request, $post);
        $this->realtimeCache->bust('blog_update');

        return back()->with('success', "Artikel \"{$updated->title_en}\" berhasil diperbarui (Skor SEO: {$updated->seo_score}/100).");
    }

    public function destroy(Request $request, BlogPost $post): RedirectResponse
    {
        $title = $post->title_en;
        $id = $post->id;
        $post->delete();
        $this->realtimeCache->bust('blog_delete');
        $this->tracker->logAdmin('delete', "Deleted blog post: {$title}", 'BlogPost', $id, null, null, $request);
        $this->kbService->removeAutoSource('BlogPost', $id);

        return redirect()->to('/'.config('portfolio.admin_prefix', 'platform').'/blog')
            ->with('success', "Artikel \"{$title}\" berhasil dihapus.");
    }

    public function saveCategory(Request $request, ?BlogCategory $category = null): RedirectResponse
    {
        $validated = $request->validate([
            'name_en' => ['required', 'string', 'max:80'],
            'name_id' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:120'],
            'description_en' => ['nullable', 'string'],
            'description_id' => ['nullable', 'string'],
            'meta_title_en' => ['nullable', 'string', 'max:70'],
            'meta_title_id' => ['nullable', 'string', 'max:70'],
            'meta_description_en' => ['nullable', 'string', 'max:180'],
            'meta_description_id' => ['nullable', 'string', 'max:180'],
            'canonical_url' => ['nullable', 'url', 'max:255'],
            'og_image' => ['nullable', 'string', 'max:500'],
            'is_active' => ['boolean'],
        ]);

        if ($category) {
            $updateData = [
                'name_en' => $validated['name_en'],
                'name_id' => $validated['name_id'],
                'slug' => $request->filled('slug') ? Str::slug((string) $validated['slug']) : $category->slug,
                'description_en' => $request->has('description_en') ? $validated['description_en'] : $category->description_en,
                'description_id' => $request->has('description_id') ? $validated['description_id'] : $category->description_id,
                'meta_title_en' => $request->has('meta_title_en') ? $validated['meta_title_en'] : $category->meta_title_en,
                'meta_title_id' => $request->has('meta_title_id') ? $validated['meta_title_id'] : $category->meta_title_id,
                'meta_description_en' => $request->has('meta_description_en') ? $validated['meta_description_en'] : $category->meta_description_en,
                'meta_description_id' => $request->has('meta_description_id') ? $validated['meta_description_id'] : $category->meta_description_id,
                'canonical_url' => $request->has('canonical_url') ? $validated['canonical_url'] : $category->canonical_url,
                'og_image' => $request->has('og_image') ? $validated['og_image'] : $category->og_image,
                'is_active' => $validated['is_active'] ?? $category->is_active,
            ];
            $category->update($updateData);
            $this->tracker->logAdmin('update', "Updated blog category: {$category->name_en}", 'BlogCategory', $category->id, null, null, $request);
        } else {
            $slug = Str::slug(($validated['slug'] ?? null) ?: $validated['name_en']);
            $cat = BlogCategory::create($validated + ['slug' => $slug, 'is_active' => $validated['is_active'] ?? true]);
            $this->tracker->logAdmin('create', "Created blog category: {$cat->name_en}", 'BlogCategory', $cat->id, null, null, $request);
        }

        return back()->with('success', 'Kategori blog berhasil disimpan tanpa kehilangan metadata SEO.');
    }

    public function deleteCategory(Request $request, BlogCategory $category): RedirectResponse
    {
        $category->delete();
        $this->tracker->logAdmin('delete', "Deleted blog category: {$category->name_en}", 'BlogCategory', $category->id, null, null, $request);

        return back()->with('success', 'Kategori blog dihapus.');
    }

    public function evaluatePreview(Request $request): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'evaluation' => $this->seoService->evaluate($request->all()),
        ]);
    }

    public function evaluateV2Preview(Request $request): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'evaluation' => $this->v2Validator->validate($request->all()),
        ]);
    }

    public function generateAiSeo(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'content' => ['nullable', 'string'],
            'language' => ['nullable', 'in:en,id'],
            'focus_keyword' => ['nullable', 'string', 'max:100'],
        ]);

        if (! $this->settings->getBool('ai_seo', 'enabled', false)) {
            return response()->json(['ok' => false, 'message' => 'AI SEO Helper belum diaktifkan di Settings Hub.'], 422);
        }

        $baseUrl = rtrim((string) $this->settings->get('ai_seo', 'base_url', ''), '/');
        $model = (string) $this->settings->get('ai_seo', 'model', 'gpt-4o-mini');
        $apiKey = (string) $this->settings->get('ai_seo', 'api_key', '');

        try {
            $safeUrl = $this->ssrf->assertSafeUrl($baseUrl.'/chat/completions');
            $plain = Str::limit($this->seoService->stripHtml($validated['content'] ?? ''), 1800);
            $langLabel = ($validated['language'] ?? 'en') === 'id' ? 'Indonesian' : 'English';

            $resp = Http::timeout(25)->withoutRedirecting()->withToken($apiKey)->acceptJson()->post($safeUrl, [
                'model' => $model,
                'temperature' => 0.3,
                'messages' => [
                    ['role' => 'system', 'content' => 'Return valid JSON only with keys: focus_keyword, meta_title (50-60 chars), meta_description (140-160 chars), excerpt (130-220 chars), slug, tags (array max 6).'],
                    ['role' => 'user', 'content' => "Language: {$langLabel}\nTitle: {$validated['title']}\nContent:\n{$plain}"],
                ],
            ]);

            $raw = (string) ($resp->json('choices.0.message.content') ?? '');
            $raw = preg_replace('/^```json|```$/m', '', trim($raw)) ?? $raw;
            $parsed = json_decode(trim($raw), true);

            if (! is_array($parsed)) {
                return response()->json(['ok' => false, 'message' => 'Respons AI tidak berbentuk JSON yang valid.'], 422);
            }

            $kw = trim((string) ($validated['focus_keyword'] ?: ($parsed['focus_keyword'] ?? $validated['title'])));
            $parsed['focus_keyword'] = Str::limit($kw, 100, '');
            $parsed['meta_title'] = $this->seoService->fitStringWithKeyword((string) ($parsed['meta_title'] ?? $validated['title']), $kw, 50, 60);
            $parsed['meta_description'] = $this->seoService->fitStringWithKeyword((string) ($parsed['meta_description'] ?? ''), $kw, 140, 160);
            $parsed['excerpt'] = $this->seoService->fitStringWithKeyword((string) ($parsed['excerpt'] ?? ''), $kw, 130, 230);

            return response()->json(['ok' => true, 'data' => $parsed]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => 'Gagal generate metadata SEO: '.Str::limit($e->getMessage(), 160)], 422);
        }
    }

    public function importImageFromUrl(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'url' => ['required', 'url', 'max:500'],
            'folder' => ['nullable', 'string', 'max:80'],
        ]);

        try {
            $asset = $this->mediaService->importFromUrl($validated['url'], $validated['folder'] ?? 'blog');
            $this->tracker->logAdmin('create', "Re-hosted external image {$asset->original_name}", 'MediaAsset', $asset->id, null, ['source_url' => $validated['url']], $request);

            return response()->json(['ok' => true, 'asset' => $asset], 201);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function generateCover(Request $request, BlogPost $post): JsonResponse|RedirectResponse
    {
        $asset = $this->composer->generateBrandedCoverAsset(
            $post->title_en,
            $post->slug,
            strtoupper((string) ($post->funnel ?: $post->category?->name_en ?: 'ENGINEERING BLOG'))
        );

        if (! $asset) {
            return response()->json(['ok' => false, 'message' => 'GD extension tidak tersedia untuk render cover.'], 422);
        }

        $post->update([
            'cover_media_id' => $asset->id,
            'cover_image_url' => $asset->url,
            'og_image' => $post->og_image ?: $asset->url,
        ]);

        $this->tracker->logAdmin('update', "Generated branded WebP cover for {$post->slug}", 'BlogPost', $post->id, null, ['media_id' => $asset->id], $request);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['ok' => true, 'asset' => $asset]);
        }

        return back()->with('success', 'Cover WebP otomatis berhasil dibuat dan disimpan ke Media Library.');
    }

    public function pingSearchEngines(Request $request, BlogPost $post): JsonResponse
    {
        $res = $this->indexer->pingPostSlug($post->slug, true);
        $post->update(['last_pinged_at' => now()]);

        if ($this->gsc->isConfigured()) {
            $res['gsc_inspection'] = $this->gsc->inspectPost($post);
        }

        $this->tracker->logAdmin('seo_ping', "Triggered forced WebSub/IndexNow/GSC ping for {$post->slug}", 'BlogPost', $post->id, null, $res, $request);

        return response()->json($res);
    }

    public function retryPost(Request $request, BlogPost $post): RedirectResponse|JsonResponse
    {
        $post->update(['status' => 'generating', 'generation_error' => null]);
        $updated = $this->composer->composePost($post);

        $this->tracker->logAdmin('retry', "Retried generation for {$post->slug}: {$updated->status}", 'BlogPost', $post->id, null, null, $request);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['ok' => $updated->status !== 'failed', 'post' => $updated]);
        }

        return back()->with($updated->status === 'failed' ? 'error' : 'success', $updated->status === 'failed'
            ? 'Retry gagal: '.$updated->generation_error
            : "Artikel \"{$updated->title_en}\" berhasil dikomposisi ({$updated->status}).");
    }

    public function exportSingle(Request $request, BlogPost $post): HttpResponse
    {
        $format = strtolower((string) $request->query('format', 'markdown'));
        $locale = (string) $request->query('lang', 'en');

        if ($format === 'html') {
            return response($this->exporter->toCleanHtml($post, $locale), 200, [
                'Content-Type' => 'text/html; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$post->slug}.html\"",
            ]);
        }

        return response($this->exporter->toMarkdown($post, $locale), 200, [
            'Content-Type' => 'text/markdown; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$post->slug}.md\"",
        ]);
    }

    public function exportCsv(): HttpResponse
    {
        $posts = BlogPost::orderByDesc('id')->limit(500)->get();
        $csv = $this->exporter->buildCsv($posts);

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="blog-posts-export.csv"',
        ]);
    }

    public function previewBatch(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:15'],
            'source_mode' => ['required', 'in:ai_mix,sector,gsc_keywords,manual_list'],
            'funnel' => ['required', 'in:tofu,mofu,bofu'],
            'sector' => ['nullable', 'string', 'max:48'],
            'cadence' => ['required', 'in:daily,3x_week,2x_week'],
            'publish_time_wib' => ['required', 'string', 'max:10'],
            'start_date' => ['nullable', 'string', 'max:32'],
            'manual_topics' => ['nullable', 'array', 'max:15'],
        ]);

        $plan = $this->scheduler->previewBatchPlan($validated);

        return response()->json(['ok' => true, 'items' => $plan]);
    }

    public function storeBatch(Request $request): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'source_mode' => ['required', 'in:ai_mix,sector,gsc_keywords,manual_list'],
            'funnel' => ['required', 'in:tofu,mofu,bofu'],
            'sector' => ['nullable', 'string', 'max:48'],
            'tone' => ['nullable', 'string', 'max:32'],
            'language' => ['nullable', 'in:en,id'],
            'target_words' => ['nullable', 'integer', 'min:350', 'max:4000'],
            'cadence' => ['required', 'in:daily,3x_week,2x_week'],
            'publish_time_wib' => ['required', 'string', 'max:10'],
            'start_date' => ['nullable', 'string', 'max:32'],
            'category_id' => ['nullable', 'integer', 'exists:blog_categories,id'],
            'context_mode' => ['nullable', 'in:none,manual,knowledge_base,projects,crawl_url'],
            'context_text' => ['nullable', 'string', 'max:5000'],
            'crawl_url' => ['nullable', 'url', 'max:500'],
            'generate_image' => ['boolean'],
            'compose_immediately' => ['boolean'],
            'items' => ['required', 'array', 'min:1', 'max:15'],
            'items.*.title' => ['required', 'string', 'max:160'],
            'items.*.focus_keyword' => ['required', 'string', 'max:100'],
            'items.*.slug' => ['nullable', 'string', 'max:180'],
            'items.*.funnel' => ['nullable', 'in:tofu,mofu,bofu'],
            'items.*.scheduled_at_iso' => ['nullable', 'string'],
        ]);

        $batch = $this->scheduler->createBatch($validated, Auth::id());
        $this->tracker->logAdmin('batch_create', "Created blog drip batch #{$batch->id} ({$batch->total_articles} articles)", 'BlogBatch', $batch->id, null, null, $request);

        if ($request->boolean('compose_immediately', false)) {
            foreach ($batch->posts()->where('status', 'generating')->get() as $pending) {
                $this->composer->composePost($pending);
            }
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['ok' => true, 'batch' => $batch->fresh('posts')], 201);
        }

        return back()->with('success', "Batch #{$batch->id} ({$batch->total_articles} artikel) berhasil dijadwalkan.");
    }

    public function composeBatchNow(Request $request, BlogBatch $batch): RedirectResponse
    {
        $composed = 0;
        foreach ($batch->posts()->where('status', 'generating')->get() as $pending) {
            $res = $this->composer->composePost($pending);
            if ($res->status !== 'failed') {
                $composed++;
            }
        }

        $this->tracker->logAdmin('batch_compose', "Executed immediate compose for batch #{$batch->id} ({$composed} succeeded)", 'BlogBatch', $batch->id, null, null, $request);

        return back()->with('success', "Batch #{$batch->id} diproses: {$composed} artikel berhasil dikomposisi.");
    }

    public function exportBatch(Request $request, BlogBatch $batch): BinaryFileResponse
    {
        $format = strtolower((string) $request->query('format', 'markdown'));
        $locale = (string) $request->query('lang', 'en');
        $zipPath = $this->exporter->buildBatchZip($batch, $format, $locale);

        return response()->download($zipPath, "blog-batch-{$batch->id}-{$format}.zip")->deleteFileAfterSend(true);
    }

    public function storeKeyword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'keyword' => ['required', 'string', 'min:3', 'max:160'],
            'funnel' => ['nullable', 'in:tofu,mofu,bofu'],
            'sector' => ['nullable', 'string', 'max:48'],
            'search_volume' => ['nullable', 'integer', 'min:0'],
            'competition' => ['nullable', 'in:low,medium,high'],
        ]);

        $kw = trim($validated['keyword']);
        if (BlogKeyword::whereRaw('LOWER(keyword) = ?', [mb_strtolower($kw)])->exists()) {
            return back()->withErrors(['keyword' => 'Keyword sudah terdaftar di Bank Keyword.']);
        }

        BlogKeyword::create([
            'keyword' => $kw,
            'funnel' => ($validated['funnel'] ?? null) ?: $this->strategy->classifyFunnel($kw),
            'sector' => ($validated['sector'] ?? null) ?: 'general',
            'source' => 'manual',
            'search_volume' => (int) ($validated['search_volume'] ?? 0),
            'competition' => ($validated['competition'] ?? null) ?: 'medium',
        ]);

        return back()->with('success', "Keyword \"{$kw}\" ditambahkan ke Bank Keyword.");
    }

    public function suggestKeywords(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'topic' => ['required', 'string', 'max:120'],
            'sector' => ['nullable', 'string', 'max:48'],
            'count' => ['nullable', 'integer', 'min:3', 'max:15'],
        ]);

        $items = $this->strategy->suggestKeywords(
            $validated['topic'],
            $validated['sector'] ?? 'general',
            (int) ($validated['count'] ?? 6)
        );

        foreach ($items as $item) {
            if (! BlogKeyword::whereRaw('LOWER(keyword) = ?', [mb_strtolower($item['keyword'])])->exists()) {
                BlogKeyword::create([
                    'keyword' => $item['keyword'],
                    'funnel' => $item['funnel'],
                    'sector' => $item['sector'],
                    'source' => 'ai_suggested',
                ]);
            }
        }

        return response()->json(['ok' => true, 'items' => $items]);
    }

    public function importKeywords(Request $request): RedirectResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:2048'],
        ]);

        $log = $this->strategy->importKeywordsCsv($request->file('file'), Auth::id());

        return back()->with('success', "Impor selesai: {$log->imported_rows} masuk, {$log->skipped_rows} dilewati.");
    }

    public function deleteKeyword(BlogKeyword $keyword): RedirectResponse
    {
        $keyword->delete();

        return back()->with('success', 'Keyword dihapus dari Bank Keyword.');
    }

    public function analyzeWebsiteMeta(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'url' => ['required', 'url', 'max:500'],
        ]);

        try {
            $meta = $this->websiteAnalyzer->fetchMeta($validated['url']);

            return response()->json(['ok' => true, 'meta' => $meta]);
        } catch (Throwable $e) {
            return response()->json(['ok' => false, 'message' => $e->getMessage()], 422);
        }
    }

    public function crawlUrlContext(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'url' => ['required', 'url', 'max:500'],
            'save_to_kb' => ['boolean'],
        ]);

        $log = $this->websiteAnalyzer->crawlAndSummarize(
            $validated['url'],
            (bool) ($validated['save_to_kb'] ?? false),
            Auth::id()
        );

        return response()->json(['ok' => $log->status === 'ok', 'log' => $log], $log->status === 'ok' ? 200 : 422);
    }

    private function persistPost(Request $request, ?BlogPost $post): BlogPost
    {
        $status = (string) $request->input('status', 'draft');
        $isStrictPublish = in_array($status, ['published', 'scheduled'], true);

        $rules = [
            'category_id' => ['nullable', 'integer', 'exists:blog_categories,id'],
            'series_name' => ['nullable', 'string', 'max:120'],
            'series_order' => ['nullable', 'integer', 'min:1'],
            'funnel' => ['nullable', 'in:tofu,mofu,bofu'],
            'sector' => ['nullable', 'string', 'max:48'],
            'tone' => ['nullable', 'string', 'max:32'],
            'target_words' => ['nullable', 'integer', 'min:350', 'max:4000'],
            'title_en' => ['required', 'string', 'max:160'],
            'title_id' => ['required', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:180'],
            'excerpt_en' => [$isStrictPublish ? 'required' : 'nullable', 'string', 'max:250'],
            'excerpt_id' => ['nullable', 'string', 'max:250'],
            'content_en' => [$isStrictPublish ? 'required' : 'nullable', 'string'],
            'content_id' => ['nullable', 'string'],
            'tags' => ['nullable', 'array', 'max:8'],
            'references_json' => ['nullable', 'array', 'max:30'],
            'references_json.*.title' => ['required', 'string', 'max:200'],
            'references_json.*.url' => ['required', 'url:http,https', 'max:500'],
            'references_json.*.source' => ['nullable', 'string', 'max:120'],
            'cover_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'cover_image_url' => ['nullable', 'string', 'max:500'],
            'author_name' => ['nullable', 'string', 'max:120'],
            'status' => ['required', 'in:draft,generating,scheduled,published,failed,archived'],
            'scheduled_at' => ['nullable', 'date'],
            'is_featured' => ['boolean'],
            'focus_keyword_en' => [$isStrictPublish ? 'required' : 'nullable', 'string', 'max:100'],
            'focus_keyword_id' => ['nullable', 'string', 'max:100'],
            'meta_title_en' => ['nullable', 'string', 'max:70'],
            'meta_title_id' => ['nullable', 'string', 'max:70'],
            'meta_description_en' => ['nullable', 'string', 'max:180'],
            'meta_description_id' => ['nullable', 'string', 'max:180'],
            'canonical_url' => ['nullable', 'url', 'max:255'],
            'og_image' => ['nullable', 'string', 'max:500'],
            'noindex' => ['boolean'],
        ];

        $validated = $request->validate($rules);

        $slug = Str::slug(($validated['slug'] ?? null) ?: $validated['title_en']) ?: 'artikel';
        $baseSlug = $slug;
        $i = 1;
        while (BlogPost::where('slug', $slug)->when($post, fn ($q) => $q->where('id', '!=', $post->id))->exists()) {
            $slug = $baseSlug.'-'.$i++;
        }

        $tags = collect($validated['tags'] ?? [])
            ->map(fn ($t) => Str::limit(trim((string) $t), 30, ''))
            ->filter()
            ->unique(fn ($t) => mb_strtolower($t))
            ->take(8)
            ->values()
            ->all();

        $references = collect($validated['references_json'] ?? [])
            ->map(fn ($ref) => [
                'title' => trim((string) ($ref['title'] ?? '')),
                'url' => trim((string) ($ref['url'] ?? '')),
                'source' => ($src = trim((string) ($ref['source'] ?? ''))) !== '' ? $src : null,
            ])
            ->filter(fn (array $ref) => $ref['title'] !== '' && $ref['url'] !== '')
            ->values()
            ->all();

        $rawEn = $this->seoService->upgradePlainMarkdownIfNeeded($validated['content_en'] ?? '');
        $rawId = $this->seoService->upgradePlainMarkdownIfNeeded($validated['content_id'] ?? $validated['content_en'] ?? '');

        $resolvedEn = $this->linkResolver->resolvePlaceholders($rawEn, $post?->id);
        $resolvedId = $this->linkResolver->resolvePlaceholders($rawId, $post?->id);

        $sanitizedEn = $this->seoService->sanitizeHtml($resolvedEn);
        $sanitizedId = $this->seoService->sanitizeHtml($resolvedId);

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $canonical = ($validated['canonical_url'] ?? null) ?: "{$baseUrl}/blog/{$slug}";

        $coverUrl = $validated['cover_image_url'] ?? null;
        if (! $coverUrl && ! empty($validated['cover_media_id'])) {
            $coverUrl = MediaAsset::find($validated['cover_media_id'])?->url;
        }

        $eval = $this->seoService->evaluate([
            'title' => $validated['title_en'],
            'meta_title' => $validated['meta_title_en'] ?? '',
            'meta_description' => $validated['meta_description_en'] ?? '',
            'excerpt' => $validated['excerpt_en'] ?? '',
            'content' => $sanitizedEn,
            'focus_keyword' => $validated['focus_keyword_en'] ?? '',
            'image' => $coverUrl ?? '',
            'canonical_url' => $canonical,
        ]);

        $scheduledUtc = null;
        if (! empty($validated['scheduled_at'])) {
            $rawSched = trim((string) $validated['scheduled_at']);
            $hasTz = (bool) preg_match('/(?:Z|[+\-]\d{2}:?\d{2})$/i', $rawSched);
            $scheduledUtc = ($hasTz ? Carbon::parse($rawSched) : Carbon::parse($rawSched, 'Asia/Jakarta'))->utc();
        }

        $finalStatus = $validated['status'];
        if ($finalStatus === 'published' && $scheduledUtc !== null && now()->lessThan($scheduledUtc)) {
            $finalStatus = 'scheduled';
        }

        $strictErrors = $this->seoService->validateStrictPublish($eval, $finalStatus);
        if (! empty($strictErrors)) {
            throw ValidationException::withMessages($strictErrors);
        }

        $funnel = $validated['funnel'] ?? $post?->funnel;
        $wordTargets = $funnel ? $this->strategy->resolveWordTargets($funnel, $validated['target_words'] ?? null) : ['min_words' => 0, 'max_words' => 0];

        $payload = [
            'category_id' => $validated['category_id'] ?? null,
            'author_id' => $post?->author_id ?? Auth::id(),
            'author_name' => ($validated['author_name'] ?? null) ?: (SiteProfile::first()?->full_name ?? 'Anggi Maulana'),
            'series_name' => $validated['series_name'] ?? null,
            'series_order' => $validated['series_order'] ?? null,
            'funnel' => $funnel,
            'sector' => $validated['sector'] ?? $post?->sector,
            'tone' => $validated['tone'] ?? $post?->tone,
            'target_words' => $validated['target_words'] ?? ($post?->target_words ?? 900),
            'target_min_words' => $wordTargets['min_words'],
            'target_max_words' => $wordTargets['max_words'],
            'title_en' => $validated['title_en'],
            'title_id' => $validated['title_id'],
            'slug' => $slug,
            'excerpt_en' => $validated['excerpt_en'] ?? '',
            'excerpt_id' => ($validated['excerpt_id'] ?? null) ?: ($validated['excerpt_en'] ?? ''),
            'content_en' => $sanitizedEn,
            'content_id' => $sanitizedId,
            'tags' => $tags,
            'references_json' => $references,
            'cover_media_id' => $validated['cover_media_id'] ?? null,
            'cover_image_url' => $coverUrl,
            'status' => $finalStatus,
            'published_at' => $finalStatus === 'published' ? ($post?->published_at ?? now()) : $post?->published_at,
            'scheduled_at' => $scheduledUtc,
            'is_featured' => (bool) ($validated['is_featured'] ?? false),
            'focus_keyword_en' => $validated['focus_keyword_en'] ?? '',
            'focus_keyword_id' => ($validated['focus_keyword_id'] ?? null) ?: ($validated['focus_keyword_en'] ?? ''),
            'meta_title_en' => $validated['meta_title_en'] ?? '',
            'meta_title_id' => ($validated['meta_title_id'] ?? null) ?: ($validated['meta_title_en'] ?? ''),
            'meta_description_en' => $validated['meta_description_en'] ?? '',
            'meta_description_id' => ($validated['meta_description_id'] ?? null) ?: ($validated['meta_description_en'] ?? ''),
            'canonical_url' => $canonical,
            'og_image' => ($validated['og_image'] ?? null) ?: $coverUrl,
            'noindex' => (bool) ($validated['noindex'] ?? false),
            'seo_score' => $eval['score'],
            'seo_checks' => $eval['checks'],
            'word_count' => $eval['word_count'],
        ];

        $saved = $post ? tap($post)->update($payload) : BlogPost::create($payload);
        $this->tracker->logAdmin($post ? 'update' : 'create', "Saved blog post: {$saved->title_en} [{$saved->status}]", 'BlogPost', $saved->id, null, ['seo_score' => $saved->seo_score], $request);

        if ($saved->status === 'published') {
            $this->indexer->pingPostSlug($saved->slug);
            $saved->update(['last_pinged_at' => now()]);
            $this->kbService->syncBlogPost($saved, false);
            $this->webhook->dispatchForPost($saved, $post ? 'article.updated' : 'article.published');
        } else {
            $this->kbService->removeAutoSource('BlogPost', $saved->id);
        }

        return $saved;
    }
}
