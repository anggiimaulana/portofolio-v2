<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\HomepageSection;
use App\Models\MediaAsset;
use App\Models\SiteProfile;
use App\Services\Blog\ExternalCmsWebhookService;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Media\MediaStorageService;
use App\Services\Rag\AiKeyPoolService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Rag\VectorStoreService;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Security\AuditTrackerService;
use App\Services\Seo\GoogleSearchConsoleService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use App\Support\PageHeaderRegistry;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Throwable;

class SettingsController extends Controller
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AuditTrackerService $tracker,
        private readonly MediaStorageService $mediaService,
        private readonly VectorStoreService $vectorStore,
        private readonly AiKeyPoolService $keyPool,
        private readonly AntiSsrfValidator $ssrf,
        private readonly SeoAnalyzerService $seoService,
        private readonly KnowledgeBaseService $kbService,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly GoogleSearchConsoleService $gscService,
        private readonly ExternalCmsWebhookService $blogWebhook,
    ) {}

    public function index(Request $request): Response
    {
        $tab = (string) $request->query('tab', 'profile');
        $profile = SiteProfile::with('avatar')->first();

        return Inertia::render('Admin/Settings/Index', [
            'activeTab' => $tab,
            'profile' => $profile,
            'sections' => HomepageSection::orderBy('sort_order')->get(),
            'pageHeaders' => PageHeaderRegistry::resolveAll($this->settings, $profile),
            'pageHeaderMeta' => array_values(PageHeaderRegistry::pagesMeta()),
            'mediaImages' => MediaAsset::where('mime_type', 'like', 'image/%')->orderByDesc('id')->limit(60)->get(),
            'groups' => [
                'general' => $this->settings->getGroup('general', true),
                'theme' => $this->settings->getGroup('theme', true),
                'seo' => $this->settings->getGroup('seo', true),
                'r2' => $this->settings->getGroup('r2', true),
                'smtp' => $this->settings->getGroup('smtp', true),
                'webhook' => $this->settings->getGroup('webhook', true),
                'turnstile' => $this->settings->getGroup('turnstile', true),
                'giscus' => $this->settings->getGroup('giscus', true),
                'ai_seo' => $this->settings->getGroup('ai_seo', true),
                'vector_db' => $this->settings->getGroup('vector_db', true),
                'chatbot' => $this->settings->getGroup('chatbot', true),
                'maintenance' => $this->settings->getGroup('maintenance', true),
                'blog_strategy' => $this->settings->getGroup('blog_strategy', true),
                'blog_seo_v2' => $this->settings->getGroup('blog_seo_v2', true),
                'blog_webhook' => $this->settings->getGroup('blog_webhook', true),
                'gsc' => $this->settings->getGroup('gsc', true),
            ],
            'seo' => ['title' => 'System Settings', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function updateProfile(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:120'],
            'brand_mark' => ['required', 'string', 'max:60'],
            'brand_subtitle_en' => ['nullable', 'string', 'max:80'],
            'brand_subtitle_id' => ['nullable', 'string', 'max:80'],
            'headline_en' => ['required', 'string', 'max:180'],
            'headline_id' => ['required', 'string', 'max:180'],
            'subheadline_en' => ['required', 'string', 'max:255'],
            'subheadline_id' => ['required', 'string', 'max:255'],
            'bio_en' => ['required', 'string'],
            'bio_id' => ['required', 'string'],
            'availability_status' => ['required', 'in:available,open_to_offers,busy'],
            'availability_label_en' => ['required', 'string', 'max:120'],
            'availability_label_id' => ['required', 'string', 'max:120'],
            'location' => ['required', 'string', 'max:120'],
            'email' => ['nullable', 'email', 'max:160'],
            'phone' => ['nullable', 'string', 'max:40'],
            'avatar_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'hero_photos_json' => ['nullable', 'array', 'max:10'],
            'hero_photos_json.*.media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'hero_photos_json.*.url' => ['nullable', 'string', 'max:500'],
            'hero_photos_json.*.focal_point' => ['nullable', 'in:center,top,bottom'],
            'hero_photos_json.*.caption_en' => ['nullable', 'string', 'max:140'],
            'hero_photos_json.*.caption_id' => ['nullable', 'string', 'max:140'],
            'hero_photo_interval_ms' => ['nullable', 'integer', 'min:0', 'max:20000'],
            'hero_stats_json' => ['nullable', 'array', 'max:6'],
            'show_hero_stats' => ['boolean'],
            'primary_cta_json' => ['nullable', 'array'],
            'secondary_cta_json' => ['nullable', 'array'],
            'meta_defaults_json' => ['nullable', 'array'],
            'footer_note_en' => ['nullable', 'string', 'max:200'],
            'footer_note_id' => ['nullable', 'string', 'max:200'],
        ]);

        $profile = SiteProfile::firstOrCreate(['id' => 1], $validated);
        $before = $profile->toArray();
        $profile->update($validated);

        $this->realtimeCache->bust('profile_update');
        $this->tracker->logAdmin('settings_update', 'Updated Site Profile & Hero CMS', 'SiteProfile', $profile->id, $before, $validated, $request);
        $this->kbService->syncProfileBundle(false);

        $msg = 'Profil & Hero Landing Page berhasil disimpan dan langsung diterapkan.';
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'message' => $msg,
                'cacheEpoch' => $this->realtimeCache->epoch(),
                'profile' => $profile->fresh('avatar'),
            ], 200);
        }

        return back()->with('success', $msg);
    }

    public function updateSections(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'sections' => ['required', 'array'],
            'sections.*.id' => ['required', 'integer', 'exists:homepage_sections,id'],
            'sections.*.eyebrow_en' => ['nullable', 'string', 'max:80'],
            'sections.*.eyebrow_id' => ['nullable', 'string', 'max:80'],
            'sections.*.title_en' => ['required', 'string', 'max:160'],
            'sections.*.title_id' => ['required', 'string', 'max:160'],
            'sections.*.subtitle_en' => ['nullable', 'string'],
            'sections.*.subtitle_id' => ['nullable', 'string'],
            'sections.*.is_visible' => ['required', 'boolean'],
            'sections.*.sort_order' => ['required', 'integer', 'min:1', 'max:50'],
            'sections.*.max_items' => ['required', 'integer', 'min:1', 'max:12'],
        ]);

        foreach ($validated['sections'] as $sec) {
            HomepageSection::where('id', $sec['id'])->update([
                'eyebrow_en' => $sec['eyebrow_en'] ?? null,
                'eyebrow_id' => $sec['eyebrow_id'] ?? null,
                'title_en' => $sec['title_en'],
                'title_id' => $sec['title_id'],
                'subtitle_en' => $sec['subtitle_en'] ?? null,
                'subtitle_id' => $sec['subtitle_id'] ?? null,
                'is_visible' => $sec['is_visible'],
                'sort_order' => $sec['sort_order'],
                'max_items' => $sec['max_items'],
            ]);
        }

        $this->realtimeCache->bust('sections_update');
        $this->tracker->logAdmin('settings_update', 'Updated Homepage Dynamic Section Builder', 'HomepageSection', null, null, null, $request);

        $msg = 'Urutan, judul, dan visibilitas section Homepage berhasil disimpan dan diterapkan.';
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'message' => $msg,
                'cacheEpoch' => $this->realtimeCache->epoch(),
                'sections' => HomepageSection::orderBy('sort_order')->get(),
            ], 200);
        }

        return back()->with('success', $msg);
    }

    public function updateGroup(Request $request, string $group): RedirectResponse|JsonResponse
    {
        $allowedGroups = ['general', 'theme', 'seo', 'r2', 'smtp', 'webhook', 'turnstile', 'giscus', 'ai_seo', 'vector_db', 'chatbot', 'maintenance', 'resume', 'page_headers', 'blog_strategy', 'blog_seo_v2', 'blog_webhook', 'gsc'];
        if (! in_array($group, $allowedGroups, true)) {
            abort(404);
        }

        $encryptedMap = [
            'r2' => ['secret_access_key'],
            'smtp' => ['password'],
            'webhook' => ['secret_token'],
            'turnstile' => ['secret_key'],
            'ai_seo' => ['api_key'],
            'vector_db' => ['api_key'],
            'blog_webhook' => ['secret_token'],
            'gsc' => ['service_account_json'],
        ];

        $payload = $request->except(['_token', '_method']);
        if ($group === 'chatbot') {
            if (array_key_exists('max_questions', $payload)) {
                $payload['max_questions'] = (string) max(1, min(100, (int) $payload['max_questions'] ?: 10));
            }
            if (array_key_exists('cooldown_minutes', $payload)) {
                $payload['cooldown_minutes'] = (string) max(1, min(10080, (int) $payload['cooldown_minutes'] ?: 360));
            }
            if (array_key_exists('key_cooldown_minutes', $payload)) {
                $payload['key_cooldown_minutes'] = (string) max(1, min(1440, (int) $payload['key_cooldown_minutes'] ?: 5));
            }
        }
        $this->settings->setGroup($group, $payload, $encryptedMap[$group] ?? []);
        $this->realtimeCache->bust("settings_group:{$group}");
        $this->tracker->logAdmin('settings_update', "Updated dynamic settings group: {$group}", 'SystemSetting', $group, null, $payload, $request);

        $msg = "Konfigurasi {$group} berhasil disimpan dan langsung diterapkan ke sistem.";
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'group' => $group,
                'message' => $msg,
                'cacheEpoch' => $this->realtimeCache->epoch(),
                'data' => $this->settings->getGroup($group, true),
            ], 200);
        }

        return back()->with('success', $msg);
    }

    /**
     * Universal "Test Connection / Uji Koneksi" Endpoint for EVERY External Integration.
     */
    public function testConnection(Request $request, string $target): JsonResponse
    {
        $payload = $request->all();
        $result = match ($target) {
            'r2' => $this->mediaService->testR2Connection($payload),
            'smtp' => $this->testSmtp($payload),
            'webhook' => $this->testWebhook($payload),
            'turnstile' => $this->testTurnstile($payload),
            'giscus' => $this->testGiscus($payload),
            'ai_seo' => $this->testAiSeo($payload),
            'vector_db' => $this->vectorStore->testConnection($payload),
            'seo_ping' => $this->testSeoPing(),
            'gsc' => $this->gscService->testConnection($payload),
            'blog_webhook' => $this->blogWebhook->testConnection($payload),
            'chatbot_embedding_chain' => $this->keyPool->testFailoverChain('embedding'),
            'chatbot_llm_chain' => $this->keyPool->testFailoverChain('llm'),
            default => ['ok' => false, 'latency_ms' => 0, 'message' => 'Target uji koneksi tidak dikenali.'],
        };

        $this->tracker->logAdmin(
            'test_connection',
            "Executed connection test for {$target}: ".($result['ok'] ? 'SUCCESS' : 'FAILED'),
            'IntegrationTest',
            $target,
            null,
            ['ok' => $result['ok'], 'latency_ms' => $result['latency_ms'] ?? 0],
            $request
        );

        return response()->json($result, $result['ok'] ? 200 : 422);
    }

    private function testSmtp(array $p): array
    {
        $start = microtime(true);
        $host = (string) ($p['host'] ?? $this->settings->get('smtp', 'host', ''));
        $port = (int) ($p['port'] ?? $this->settings->get('smtp', 'port', 587));
        $user = (string) ($p['username'] ?? $this->settings->get('smtp', 'username', ''));
        $pass = (string) ($p['password'] ?? '');
        if ($pass === '' || str_contains($pass, '****')) {
            $pass = (string) $this->settings->get('smtp', 'password', '');
        }
        $to = (string) ($p['notify_to'] ?? $this->settings->get('smtp', 'notify_to', ''));
        $from = (string) ($p['from_address'] ?? $this->settings->get('smtp', 'from_address', 'noreply@anggimaulana.my.id'));

        if ($host === '' || $to === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'SMTP Host dan Email Tujuan wajib diisi untuk uji kirim.'];
        }

        try {
            Config::set('mail.mailers.smtp_probe', [
                'transport' => 'smtp',
                'host' => $host,
                'port' => $port,
                'username' => $user ?: null,
                'password' => $pass ?: null,
                'timeout' => 10,
            ]);

            Mail::mailer('smtp_probe')->raw(
                'Test email dari Anggi Maulana Portfolio V2 Dynamic Settings Hub pada '.now()->toDateTimeString(),
                function ($msg) use ($to, $from) {
                    $msg->from($from, 'Anggi Portfolio System')->to($to)->subject('[Test Connection] SMTP Portfolio V2 OK');
                }
            );
            $latency = (int) round((microtime(true) - $start) * 1000);

            return ['ok' => true, 'latency_ms' => $latency, 'message' => "Email uji coba berhasil terkirim ke {$to} ({$latency} ms)."];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal koneksi SMTP: '.Str::limit($e->getMessage(), 180)];
        }
    }

    private function testWebhook(array $p): array
    {
        $start = microtime(true);
        $url = trim((string) ($p['url'] ?? $this->settings->get('webhook', 'url', '')));
        $type = (string) ($p['type'] ?? $this->settings->get('webhook', 'type', 'telegram'));
        $chatId = (string) ($p['chat_id'] ?? $this->settings->get('webhook', 'chat_id', ''));

        if ($url === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'URL Webhook wajib diisi.'];
        }

        try {
            $safeUrl = $this->ssrf->assertSafeUrl($url, true);
            $text = '[Test Connection] Webhook notifikasi Anggi Portfolio V2 terhubung pada '.now()->toDateTimeString();
            $body = $type === 'telegram'
                ? ['chat_id' => $chatId, 'text' => $text]
                : ['content' => $text, 'text' => $text];

            $resp = Http::timeout(8)->withoutRedirecting()->post($safeUrl, $body);
            $latency = (int) round((microtime(true) - $start) * 1000);

            if ($resp->successful()) {
                return ['ok' => true, 'latency_ms' => $latency, 'message' => "Webhook ({$type}) merespons HTTP {$resp->status()} OK dalam {$latency} ms."];
            }

            return ['ok' => false, 'latency_ms' => $latency, 'message' => "Webhook mengembalikan HTTP {$resp->status()}: ".Str::limit($resp->body(), 140)];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal uji Webhook: '.Str::limit($e->getMessage(), 180)];
        }
    }

    private function testTurnstile(array $p): array
    {
        $start = microtime(true);
        $siteKey = trim((string) ($p['site_key'] ?? $this->settings->get('turnstile', 'site_key', '')));
        $secret = trim((string) ($p['secret_key'] ?? ''));
        if ($secret === '' || str_contains($secret, '****')) {
            $secret = (string) $this->settings->get('turnstile', 'secret_key', '');
        }

        if ($siteKey === '' || $secret === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'Site Key dan Secret Key Cloudflare Turnstile wajib diisi.'];
        }

        try {
            $resp = Http::timeout(8)->asForm()->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                'secret' => $secret,
                'response' => 'XXXX.DUMMY.TOKEN.XXXX',
            ]);
            $latency = (int) round((microtime(true) - $start) * 1000);
            $codes = $resp->json('error-codes', []);
            if ($resp->successful() && ! in_array('invalid-input-secret', $codes, true)) {
                return ['ok' => true, 'latency_ms' => $latency, 'message' => "Endpoint Turnstile terhubung & Secret Key valid dalam {$latency} ms."];
            }

            return ['ok' => false, 'latency_ms' => $latency, 'message' => 'Secret Key Turnstile ditolak oleh Cloudflare ('.implode(', ', $codes).').'];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal menghubungi Cloudflare Turnstile: '.Str::limit($e->getMessage(), 160)];
        }
    }

    private function testGiscus(array $p): array
    {
        $start = microtime(true);
        $repo = trim((string) ($p['repo'] ?? $this->settings->get('giscus', 'repo', '')));
        if ($repo === '' || ! str_contains($repo, '/')) {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'Format repo GitHub wajib owner/repo.'];
        }

        try {
            $resp = Http::timeout(8)->withHeaders(['User-Agent' => 'AnggiPortfolioV2'])->get("https://api.github.com/repos/{$repo}");
            $latency = (int) round((microtime(true) - $start) * 1000);
            if ($resp->successful()) {
                $hasDisc = (bool) $resp->json('has_discussions', false);

                return [
                    'ok' => true,
                    'latency_ms' => $latency,
                    'message' => $hasDisc
                        ? "Repository {$repo} ditemukan dan GitHub Discussions aktif ({$latency} ms)."
                        : "Repository {$repo} ditemukan ({$latency} ms), namun pastikan fitur Discussions diaktifkan di GitHub Settings.",
                ];
            }

            return ['ok' => false, 'latency_ms' => $latency, 'message' => "GitHub API mengembalikan HTTP {$resp->status()} untuk {$repo}."];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal memeriksa GitHub repo: '.Str::limit($e->getMessage(), 160)];
        }
    }

    private function testAiSeo(array $p): array
    {
        $start = microtime(true);
        $baseUrl = rtrim((string) ($p['base_url'] ?? $this->settings->get('ai_seo', 'base_url', '')), '/');
        $model = (string) ($p['model'] ?? $this->settings->get('ai_seo', 'model', 'gpt-4o-mini'));
        $apiKey = (string) ($p['api_key'] ?? '');
        if ($apiKey === '' || str_contains($apiKey, '****')) {
            $apiKey = (string) $this->settings->get('ai_seo', 'api_key', '');
        }

        if ($baseUrl === '' || $apiKey === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'Base URL dan API Key AI SEO Helper wajib diisi.'];
        }

        try {
            $safe = $this->ssrf->assertSafeUrl($baseUrl.'/chat/completions');
            $resp = Http::timeout(15)->withoutRedirecting()->withToken($apiKey)->acceptJson()->post($safe, [
                'model' => $model,
                'messages' => [['role' => 'user', 'content' => 'Reply OK only.']],
                'max_tokens' => 8,
            ]);
            $latency = (int) round((microtime(true) - $start) * 1000);
            if ($resp->successful()) {
                return ['ok' => true, 'latency_ms' => $latency, 'message' => "AI SEO Helper ({$model}) merespons sukses dalam {$latency} ms."];
            }

            return ['ok' => false, 'latency_ms' => $latency, 'message' => "Provider AI mengembalikan HTTP {$resp->status()}: ".Str::limit($resp->body(), 150)];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal uji AI SEO Helper: '.Str::limit($e->getMessage(), 180)];
        }
    }

    private function testSeoPing(): array
    {
        $start = microtime(true);
        $res = $this->seoService->pingSearchEngines('health-check-probe', true);
        $latency = (int) round((microtime(true) - $start) * 1000);

        return [
            'ok' => true,
            'latency_ms' => $latency,
            'message' => $res['skipped']
                ? $res['message']
                : 'Ping WebSub/IndexNow selesai: '.json_encode($res['results'] ?? []),
        ];
    }
}
