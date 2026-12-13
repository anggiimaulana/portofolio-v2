<?php

namespace Tests\Feature;

use App\Models\AiProviderKey;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Models\MediaAsset;
use App\Models\User;
use App\Services\Blog\BlogBatchComposerService;
use App\Services\Blog\BlogSchedulerService;
use App\Services\Blog\BlogStrategyService;
use App\Services\Blog\ExternalCmsWebhookService;
use App\Services\Media\MediaStorageService;
use App\Services\Seo\ArticleSeoV2Validator;
use App\Services\Seo\InstantIndexerService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use Database\Seeders\LegacyPortfolioSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use InvalidArgumentException;
use Tests\TestCase;

class BlogBlueprintFullSuiteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(LegacyPortfolioSeeder::class);
    }

    public function test_11_point_strict_publish_hard_blocks_invalid_posts_and_allows_draft(): void
    {
        $admin = User::firstOrFail();
        $catId = BlogCategory::value('id');

        // Draft with short content succeeds
        $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $catId,
            'title_en' => 'Draft Short Article',
            'title_id' => 'Draf Artikel Pendek',
            'content_en' => '<p>Short draft only.</p>',
            'status' => 'draft',
            'funnel' => 'tofu',
        ])->assertRedirect();

        $this->assertDatabaseHas('blog_posts', ['title_en' => 'Draft Short Article', 'status' => 'draft', 'funnel' => 'tofu']);

        // Published with < 350 words & bad meta lengths is hard-blocked
        $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $catId,
            'title_en' => 'Blocked Thin Publish',
            'title_id' => 'Publikasi Tipis Diblokir',
            'excerpt_en' => 'Too short excerpt.',
            'content_en' => '<p>Thin content under 350 words.</p>',
            'focus_keyword_en' => 'blocked keyword',
            'meta_title_en' => 'Short',
            'meta_description_en' => 'Short',
            'status' => 'published',
        ])->assertSessionHasErrors(['content_en', 'meta_title_en', 'meta_description_en', 'excerpt_en']);
    }

    public function test_18_check_weighted_v2_validator_and_indonesian_sentence_counter(): void
    {
        $v2 = app(ArticleSeoV2Validator::class);
        $seo = app(SeoAnalyzerService::class);

        $para = 'Biaya sistem mencapai Rp. 100.000 per bulan untuk PT. Maju Jaya, CV. Karya, dll. Silakan cek https://anggimaulana.my.id/projects untuk detailnya! Apakah arsitektur ini efisien? Ya, sangat hemat.';
        $this->assertSame(3, $v2->countSentences($para));

        $fittedTitle = $seo->fitStringWithKeyword('RAG Guide', 'production rag', 50, 60);
        $this->assertGreaterThanOrEqual(50, mb_strlen($fittedTitle));
        $this->assertLessThanOrEqual(60, mb_strlen($fittedTitle));
        $this->assertStringContainsString('production rag', strtolower($fittedTitle));

        $body = '<h2>Production RAG Architecture Guide</h2><p>In this production rag system, we build hybrid retrieval with [internal_link: retrieval augmented generation].</p>'.str_repeat('<p>Production rag engineering details and scaling metrics. </p>', 50);
        $result = $v2->validate([
            'title' => 'Production RAG Architecture Guide',
            'slug' => 'production-rag-architecture-guide',
            'meta_title' => $fittedTitle,
            'meta_description' => $seo->fitStringWithKeyword('Learn production rag architecture in detail.', 'production rag', 140, 160),
            'excerpt' => $seo->fitStringWithKeyword('Complete production rag implementation blueprint.', 'production rag', 130, 230),
            'content' => $body,
            'focus_keyword' => 'production rag',
            'funnel' => 'tofu',
            'min_words' => 350,
            'max_words' => 0,
        ]);

        $this->assertGreaterThanOrEqual(75, $result['score']);
        $this->assertTrue($result['checks']['keyword_in_h2']['passed']);
        $this->assertTrue($result['checks']['internal_link_suggestion']['passed']);
    }

    public function test_anti_cannibalization_detects_slug_keyword_and_token_overlap(): void
    {
        $strategy = app(BlogStrategyService::class);

        BlogPost::create([
            'title_en' => 'Panduan Lengkap Membangun Chatbot RAG Produksi',
            'title_id' => 'Panduan Lengkap Membangun Chatbot RAG Produksi',
            'slug' => 'panduan-lengkap-membangun-chatbot-rag-produksi',
            'focus_keyword_en' => 'chatbot rag produksi',
            'status' => 'published',
        ]);

        // 1. Exact keyword match
        $res1 = $strategy->isDuplicateOrCannibalTopic('Artikel Berbeda Judul', 'Chatbot RAG Produksi');
        $this->assertTrue($res1['cannibal']);

        // 2. >= 80% token overlap after Indonesian stopwords removed
        $res2 = $strategy->isDuplicateOrCannibalTopic('Cara Membangun Chatbot RAG Produksi Untuk Bisnis Anda');
        $this->assertTrue($res2['cannibal']);
        $this->assertGreaterThanOrEqual(0.80, $res2['overlap']);

        // 3. Unrelated topic passes
        $res3 = $strategy->isDuplicateOrCannibalTopic('Flutter Offline Sync Architecture with SQLite');
        $this->assertFalse($res3['cannibal']);
    }

    public function test_drip_scheduler_wib_auto_continue_cadence_and_jitter(): void
    {
        $scheduler = app(BlogSchedulerService::class);

        // Anchor now at Monday 2026-12-07 07:00 WIB (00:00 UTC)
        $nowWib = Carbon::create(2026, 12, 7, 7, 0, 0, 'Asia/Jakarta');

        $slots = $scheduler->computeScheduleSlots(3, '3x_week', '08:30', 'auto', $nowWib);
        $this->assertCount(3, $slots);

        $wibSlots = array_map(static fn (Carbon $c): Carbon => $c->copy()->setTimezone('Asia/Jakarta'), $slots);
        // Mon, Wed, Fri with deterministic jitter (+3, +10, +0)
        $this->assertSame(1, $wibSlots[0]->dayOfWeekIso);
        $this->assertSame(3, $wibSlots[1]->dayOfWeekIso);
        $this->assertSame(5, $wibSlots[2]->dayOfWeekIso);
        $this->assertSame('08:33', $wibSlots[0]->format('H:i'));
        $this->assertSame('08:40', $wibSlots[1]->format('H:i'));
        $this->assertSame('08:30', $wibSlots[2]->format('H:i'));

        // Auto-continue starts H+1 when a future scheduled post already exists
        BlogPost::create([
            'title_en' => 'Future Post',
            'title_id' => 'Future Post',
            'slug' => 'future-post-sched',
            'status' => 'scheduled',
            'scheduled_at' => $wibSlots[2]->copy()->utc(),
        ]);

        $nextSlots = $scheduler->computeScheduleSlots(1, 'daily', '08:30', 'auto', $nowWib);
        $nextWib = $nextSlots[0]->copy()->setTimezone('Asia/Jakarta');
        $this->assertTrue($nextWib->greaterThan($wibSlots[2]));
    }

    public function test_batch_composer_with_mocked_llm_and_due_publisher_command(): void
    {
        $admin = User::firstOrFail();
        $catId = BlogCategory::value('id');
        AiProviderKey::create([
            'pool_type' => 'llm',
            'label' => 'Mock Batch Writer',
            'provider' => 'openai',
            'base_url' => 'https://api.example.com/v1',
            'model_name' => 'gpt-4o-mini',
            'api_key_encrypted' => Crypt::encryptString('sk-test-12345'),
            'priority' => 1,
            'is_active' => true,
        ]);

        $longHtml = '<h2>Production Vector Indexing</h2><p>Building production vector indexing requires [internal_link: production RAG architecture] and careful latency budgets.</p>'.str_repeat('<p>Production vector indexing ensures fast semantic search. </p>', 55);

        Http::fake([
            'https://api.example.com/v1/chat/completions' => Http::response([
                'choices' => [[
                    'message' => [
                        'content' => json_encode([
                            'title_en' => 'Production Vector Indexing Guide',
                            'title_id' => 'Panduan Indexing Vektor Produksi',
                            'meta_title' => 'Production Vector Indexing Guide for Scalable AI Search',
                            'meta_description' => 'Learn production vector indexing techniques with hybrid BM25 and cosine similarity, low memory overhead, and automated evaluation benchmarks.',
                            'excerpt' => 'A practical blueprint for production vector indexing using hybrid retrieval and automated SEO verification pipelines.',
                            'excerpt_id' => 'Panduan praktis indexing vektor produksi.',
                            'tags' => ['Vector DB', 'RAG'],
                            'content_html' => $longHtml,
                            'content_id_html' => $longHtml,
                        ]),
                    ],
                ]],
            ], 200),
        ]);

        $scheduler = app(BlogSchedulerService::class);
        $batch = $scheduler->createBatch([
            'source_mode' => 'manual_list',
            'funnel' => 'mofu',
            'sector' => 'ai_ml',
            'tone' => 'profesional',
            'target_words' => 900,
            'cadence' => 'daily',
            'publish_time_wib' => '08:30',
            'category_id' => $catId,
            'generate_image' => true,
            'items' => [[
                'title' => 'Production Vector Indexing Guide',
                'focus_keyword' => 'production vector indexing',
                'slug' => 'production-vector-indexing-guide',
                'funnel' => 'mofu',
                'scheduled_at_iso' => now()->addHour()->toIso8601String(),
            ]],
        ], $admin->id);

        $composed = app(BlogBatchComposerService::class)->composeNextPendingPost();
        $this->assertNotNull($composed);
        $this->assertSame('scheduled', $composed->status, 'Generation error: '.(string) $composed->generation_error);
        $this->assertGreaterThanOrEqual(80, $composed->seo_score);
        $this->assertStringNotContainsString('[internal_link:', (string) $composed->content_en);
        $this->assertNotNull($composed->cover_image_url);
        $this->assertSame('completed', $batch->fresh()->status);

        // Fast-forward schedule and run Artisan console publisher
        $composed->update(['scheduled_at' => now()->subMinute()]);
        $this->artisan('blog:publish-due')->assertExitCode(0);
        $this->assertSame('published', $composed->fresh()->status);
    }

    public function test_media_decompression_bomb_guard_and_public_download_route(): void
    {
        $mediaSvc = app(MediaStorageService::class);

        $threw = false;
        try {
            $mediaSvc->assertSafeImageDimensions(13000, 1000);
        } catch (InvalidArgumentException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'Decompression bomb guard must reject >12,000 px dimensions.');

        Storage::disk('public')->put('downloads/sample.pdf', '%PDF-1.4 sample');
        $pubAsset = MediaAsset::create([
            'disk' => 'public',
            'folder' => 'downloads',
            'path' => 'downloads/sample.pdf',
            'filename' => 'sample.pdf',
            'original_name' => 'checklist.pdf',
            'mime_type' => 'application/pdf',
            'extension' => 'pdf',
            'size_bytes' => 15,
            'visibility' => 'public',
        ]);

        $resp = $this->get("/public-files/{$pubAsset->id}?download=1&filename=checklist.pdf");
        $resp->assertStatus(200);
        $this->assertStringContainsString('attachment', (string) $resp->headers->get('Content-Disposition'));

        // Private asset cannot be downloaded via /public-files
        $privAsset = MediaAsset::create([
            'disk' => 'local',
            'folder' => 'private',
            'path' => 'private/secret.pdf',
            'filename' => 'secret.pdf',
            'original_name' => 'secret.pdf',
            'mime_type' => 'application/pdf',
            'extension' => 'pdf',
            'size_bytes' => 10,
            'visibility' => 'private',
        ]);
        $this->get("/public-files/{$privAsset->id}?download=1")->assertStatus(403);
    }

    public function test_rss_sitemap_draft_category_filter_pagination_canonical_and_faq_jsonld(): void
    {
        // Draft-only category must NOT appear in sitemap-blog.xml
        $draftCat = BlogCategory::create([
            'name_en' => 'Secret Draft Cat',
            'name_id' => 'Kategori Draf Rahasia',
            'slug' => 'secret-draft-cat',
            'is_active' => true,
        ]);
        BlogPost::create([
            'category_id' => $draftCat->id,
            'title_en' => 'Unpublished Draft',
            'title_id' => 'Draf Belum Terbit',
            'slug' => 'unpublished-draft-only',
            'status' => 'draft',
        ]);

        $sitemapBlog = $this->get('/sitemap-blog.xml');
        $sitemapBlog->assertStatus(200);
        $this->assertStringNotContainsString('secret-draft-cat', $sitemapBlog->getContent());

        // FAQPage JSON-LD extracted automatically
        $pubPost = BlogPost::create([
            'category_id' => BlogCategory::where('slug', '!=', 'secret-draft-cat')->value('id'),
            'title_en' => 'FAQ Schema Test Article',
            'title_id' => 'Artikel Uji Skema FAQ',
            'slug' => 'faq-schema-test-article',
            'excerpt_en' => 'Testing automated FAQPage JSON-LD schema extraction for rich search results.',
            'content_en' => '<h2>Pertanyaan Umum (FAQ)</h2><h3>Apa itu Hybrid RAG?</h3><p>Hybrid RAG menggabungkan pencarian vektor dan BM25.</p>',
            'status' => 'published',
            'published_at' => now(),
            'funnel' => 'bofu',
        ]);

        $showResp = $this->get('/blog/'.$pubPost->slug);
        $showResp->assertStatus(200);
        $this->assertStringContainsString('FAQPage', $showResp->getContent());
        $this->assertStringContainsString('hubLinks', $showResp->getContent());

        // Pagination canonical includes ?page=2
        $page2 = $this->get('/blog?page=2');
        $page2->assertStatus(200);
        $this->assertStringContainsString('?page=2', $page2->getContent());
    }

    public function test_external_cms_webhook_hmac_signature_keyword_csv_import_and_indexer_cooldown(): void
    {
        $admin = User::firstOrFail();
        app(SystemSettingService::class)->setGroup('blog_webhook', [
            'enabled' => '1',
            'url' => 'https://93.184.216.34/webhook',
            'secret_token' => 'super-hmac-secret',
            'include_content' => '1',
        ], ['secret_token']);

        $post = BlogPost::where('status', 'published')->firstOrFail();
        $built = app(ExternalCmsWebhookService::class)->buildSignedPayload($post, 'article.published', 1700000000);
        $expectedSig = 'sha256='.hash_hmac('sha256', $built['raw_body'], 'super-hmac-secret');
        $this->assertSame($expectedSig, $built['headers']['X-Portfolio-Signature']);
        $this->assertSame($expectedSig, $built['headers']['X-DagangBot-Signature']);

        // Keyword Bank CSV import
        $csvFile = UploadedFile::fake()->createWithContent('keywords.csv', "keyword,funnel,sector,search_volume,competition\npanduan rag laravel,tofu,ai_ml,450,low\nharga jasa pembuatan ai,bofu,services,120,high\n");
        $this->actingAs($admin)->post('/platform/blog/keywords/import', ['file' => $csvFile])->assertRedirect();
        $this->assertDatabaseHas('blog_keywords', ['keyword' => 'panduan rag laravel', 'funnel' => 'tofu']);
        $this->assertDatabaseHas('blog_keywords', ['keyword' => 'harga jasa pembuatan ai', 'funnel' => 'bofu']);

        // InstantIndexer cooldown guard
        app(SystemSettingService::class)->set('seo', 'primary_url', 'https://anggimaulana.my.id', false);
        Http::fake([
            'https://pubsubhubbub.appspot.com/*' => Http::response('OK', 202),
            'https://anggimaulana.my.id/*' => Http::response('<urlset/>', 200),
        ]);

        $indexer = app(InstantIndexerService::class);
        $firstPing = $indexer->pingPostSlug('test-cooldown-slug', false);
        $this->assertFalse($firstPing['skipped']);
        $secondPing = $indexer->pingPostSlug('test-cooldown-slug', false);
        $this->assertTrue($secondPing['skipped']);
        $this->assertTrue($secondPing['cooldown']);
        $forcedPing = $indexer->pingPostSlug('test-cooldown-slug', true);
        $this->assertFalse($forcedPing['skipped']);
    }

    public function test_deep_audit_fixes_sanitization_wib_timezone_category_and_single_faq_jsonld(): void
    {
        Http::fake([
            'https://pubsubhubbub.appspot.com/*' => Http::response('OK', 202),
            'https://api.indexnow.org/*' => Http::response('OK', 200),
            '*' => Http::response('OK', 200),
        ]);
        $admin = User::firstOrFail();

        // 1. Save-time sanitization: safe DownloadCard survives, unsafe data-download-url stripped, <col style="width: ..."> preserved as width attr
        $analyzer = app(SeoAnalyzerService::class);
        $clean = $analyzer->sanitizeHtml(
            '<div data-download="card" data-download-url="https://example.com/guide.pdf" data-download-title="Guide" data-download-filename="guide.pdf" data-download-size="1.2 MB" data-download-ext="PDF" data-download-desc="Specs">DL</div>'.
            '<div data-download="card" data-download-url="javascript:alert(1)">Evil1</div>'.
            '<div data-download="card" data-download-url="//evil.example/payload.exe">Evil2</div>'.
            '<table><colgroup><col style="width: 145px"><col></colgroup><tbody><tr><td>A</td><td>B</td></tr></tbody></table>'
        );
        $this->assertStringContainsString('data-download-url="https://example.com/guide.pdf"', $clean);
        $this->assertStringNotContainsString('javascript:alert', $clean);
        $this->assertStringNotContainsString('//evil.example', $clean);
        $this->assertStringContainsString('width="145"', $clean);

        // 2. Category creation without explicit slug (verifies name_en fix)
        $this->actingAs($admin)->post('/platform/blog/categories', [
            'name_en' => 'Audit Category Check',
            'name_id' => 'Uji Kategori Audit',
            'is_active' => true,
        ])->assertRedirect();
        $cat = BlogCategory::where('slug', 'audit-category-check')->firstOrFail();

        // 3. Direct /blog/{due-scheduled-slug} promotion + single FAQPage JSON-LD
        $duePost = BlogPost::create([
            'category_id' => $cat->id,
            'title_en' => 'Direct Due Scheduled FAQ Article',
            'title_id' => 'Artikel Jadwal Jatuh Tempo Langsung',
            'slug' => 'direct-due-scheduled-faq-article',
            'excerpt_en' => 'Verifying direct access promotes due scheduled articles automatically and emits only one FAQPage schema.',
            'content_en' => '<h2>Frequently Asked Questions</h2><h3>What is atomic scheduling?</h3><p>It prevents duplicate publishing under race conditions.</p>',
            'status' => 'scheduled',
            'scheduled_at' => now('UTC')->subMinutes(5),
            'funnel' => 'tofu',
        ]);

        $directResp = $this->get('/blog/'.$duePost->slug);
        $directResp->assertStatus(200);
        $this->assertSame('published', $duePost->fresh()->status);
        preg_match_all('/<script type="application\/ld\+json">[^<]*"FAQPage"[^<]*<\/script>/', $directResp->getContent(), $faqScriptMatches);
        $this->assertCount(1, $faqScriptMatches[0]);

        // 4. WIB scheduled_at conversion to UTC when saving scheduled article
        $body = '<p>'.implode(' ', array_fill(0, 380, 'production engineering laravel architecture')).'</p>';
        $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $cat->id,
            'funnel' => 'tofu',
            'title_en' => 'WIB Timezone Persistence Article',
            'title_id' => 'Artikel Zona Waktu WIB',
            'slug' => 'wib-timezone-persistence-article',
            'excerpt_en' => str_repeat('Testing WIB scheduled_at conversion into UTC storage safely. ', 3),
            'content_en' => $body,
            'focus_keyword_en' => 'production engineering',
            'meta_title_en' => 'Production Engineering Schedule Guide For Laravel Apps',
            'meta_description_en' => 'Learn how production engineering teams schedule technical blog posts cleanly in WIB timezone and store UTC timestamps consistently across servers.',
            'canonical_url' => 'https://anggimaulana.my.id/blog/wib-timezone-persistence-article',
            'status' => 'scheduled',
            'scheduled_at' => '2026-12-20T09:00:00+07:00',
        ])->assertRedirect();

        $savedScheduled = BlogPost::where('slug', 'wib-timezone-persistence-article')->firstOrFail();
        $this->assertSame('scheduled', $savedScheduled->status);
        $this->assertSame('2026-12-20 02:00:00', $savedScheduled->scheduled_at->utc()->format('Y-m-d H:i:s'));
    }

    public function test_blog_multi_references_persistence_xss_guard_and_canonical_host_safety(): void
    {
        Http::fake([
            'https://pubsubhubbub.appspot.com/*' => Http::response('OK', 202),
            'https://api.indexnow.org/*' => Http::response('OK', 200),
            '*' => Http::response('OK', 200),
        ]);
        $admin = User::firstOrFail();
        $catId = BlogCategory::value('id');

        // Reject unsafe javascript: protocol in references_json
        $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $catId,
            'title_en' => 'Unsafe Reference Reject Check',
            'title_id' => 'Uji Tolak Referensi Berbahaya',
            'content_en' => '<p>Draft body</p>',
            'status' => 'draft',
            'references_json' => [
                ['title' => 'Bad Ref', 'url' => 'javascript:alert(1)', 'source' => 'XSS'],
            ],
        ])->assertSessionHasErrors(['references_json.0.url']);

        // Store and update >1 valid references on published post
        $body = '<p>'.implode(' ', array_fill(0, 380, 'production hybrid retrieval architecture')).'</p>';
        $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $catId,
            'funnel' => 'tofu',
            'title_en' => 'Multi Reference Engineering Article',
            'title_id' => 'Artikel Rekayasa Multi Referensi',
            'slug' => 'multi-reference-engineering-article',
            'excerpt_en' => str_repeat('Demonstrating multi-item blog references and JSON-LD citation output. ', 2),
            'content_en' => $body,
            'focus_keyword_en' => 'hybrid retrieval architecture',
            'meta_title_en' => 'Hybrid Retrieval Architecture Guide With Multiple Sources',
            'meta_description_en' => 'Explore hybrid retrieval architecture with curated academic citations, official documentation links, and clean verification patterns in production.',
            'canonical_url' => 'https://anggimaulana.my.id/blog/multi-reference-engineering-article',
            'status' => 'published',
            'references_json' => [
                [
                    'title' => 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
                    'url' => 'https://arxiv.org/abs/2005.11401',
                    'source' => 'arXiv',
                ],
                [
                    'title' => 'Laravel 13 Eloquent Documentation',
                    'url' => 'https://laravel.com/docs/13.x',
                    'source' => 'Laravel Docs',
                ],
            ],
        ])->assertRedirect();

        $post = BlogPost::where('slug', 'multi-reference-engineering-article')->firstOrFail();
        $this->assertCount(2, $post->references_json);
        $this->assertSame('arXiv', $post->references_json[0]['source']);

        // Public show page emits references_json in Inertia props & citation in BlogPosting JSON-LD
        $showResp = $this->get('/blog/multi-reference-engineering-article');
        $showResp->assertStatus(200);
        $html = $showResp->getContent();
        $this->assertStringContainsString('https://arxiv.org/abs/2005.11401', $html);
        $this->assertStringContainsString('https://laravel.com/docs/13.x', $html);
        $this->assertStringContainsString('"citation"', $html);

        // Export service includes References section
        $exporter = app(\App\Services\Blog\BlogExportService::class);
        $this->assertStringContainsString('## References', $exporter->toMarkdown($post));
        $this->assertStringContainsString('https://arxiv.org/abs/2005.11401', $exporter->toCleanHtml($post));

        // Canonical URL never leaks www. host on any public portfolio page
        $primaryBase = rtrim((string) config('portfolio.primary_url'), '/');
        foreach (['/faq', '/contact', '/experience', '/education', '/certifications', '/skills', '/resume', '/projects?tech=tflite'] as $uri) {
            $expectedCanon = $primaryBase.strtok($uri, '?');
            $resp = $this->withServerVariables(['HTTP_HOST' => 'www.anggimaulana.my.id'])
                ->get($uri);
            $resp->assertStatus(200);
            $this->assertStringContainsString('<link rel="canonical" href="'.$expectedCanon.'">', $resp->getContent(), "Canonical mismatch on {$uri}");
        }
    }

    public function test_paragraph_wrapped_markdown_is_upgraded_to_rich_html_while_preserving_normal_html(): void
    {
        Http::fake([
            'https://pubsubhubbub.appspot.com/*' => Http::response('OK', 202),
            'https://api.indexnow.org/*' => Http::response('OK', 200),
            '*' => Http::response('OK', 200),
        ]);
        $admin = User::firstOrFail();
        $catId = BlogCategory::value('id');

        $rawMdWrapped = '<p>## How Flutter Bench scores an agent</p>'
            .'<p></p>'
            .'<p>Every run checks **Outcome (65%)** using &#96;flutter test&#96; and the [official insights](https://flutter.dev/flutterbench/insights).</p>'
            .'<p></p>'
            .'<p>| Task | Pass rate |</p>'
            .'<p>| --- | --- |</p>'
            .'<p>| Manage state with Provider | 96% |</p>'
            .'<p></p>'
            .'<p>'.implode(' ', array_fill(0, 360, 'flutter bench engineering evaluation')).'</p>';

        $resp = $this->actingAs($admin)->post('/platform/blog', [
            'category_id' => $catId,
            'funnel' => 'tofu',
            'title_en' => 'Flutter Bench Evaluation Guide',
            'title_id' => 'Panduan Evaluasi Flutter Bench',
            'slug' => 'flutter-bench-markdown-upgrade-test',
            'excerpt_en' => str_repeat('Testing automatic recovery of raw Markdown pasted into TipTap paragraphs safely. ', 2),
            'content_en' => $rawMdWrapped,
            'focus_keyword_en' => 'flutter bench',
            'meta_title_en' => 'Flutter Bench Evaluation Guide With Automated Metrics',
            'meta_description_en' => 'Discover how Flutter Bench grades AI coding agents with automated outcome scoring, lint quality metrics, and strict rich-text rendering in production.',
            'canonical_url' => 'https://anggimaulana.my.id/blog/flutter-bench-markdown-upgrade-test',
            'status' => 'published',
        ]);
        $resp->assertSessionHasNoErrors();
        $resp->assertRedirect();

        $saved = BlogPost::where('slug', 'flutter-bench-markdown-upgrade-test')->firstOrFail();
        $this->assertStringContainsString('<h2>How Flutter Bench scores an agent</h2>', (string) $saved->content_en);
        $this->assertStringContainsString('<strong>Outcome (65%)</strong>', (string) $saved->content_en);
        $this->assertStringContainsString('<code>flutter test</code>', (string) $saved->content_en);
        $this->assertStringContainsString('<a href="https://flutter.dev/flutterbench/insights">official insights</a>', (string) $saved->content_en);
        $this->assertStringContainsString('<table>', (string) $saved->content_en);
        $this->assertStringContainsString('<td>96%</td>', (string) $saved->content_en);
        $this->assertStringNotContainsString('<p>## ', (string) $saved->content_en);

        // Normal HTML with existing rich tags must NOT be touched by markdown recovery
        $seo = app(SeoAnalyzerService::class);
        $normalHtml = '<h2>Real Heading</h2><p>Literal **asterisks** in HTML prose must stay literal when already rich HTML.</p>';
        $this->assertSame($normalHtml, $seo->upgradePlainMarkdownIfNeeded($normalHtml));
    }
}
