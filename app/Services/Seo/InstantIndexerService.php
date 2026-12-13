<?php

namespace App\Services\Seo;

use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Throwable;

class InstantIndexerService
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly GoogleSearchConsoleService $gsc,
    ) {}

    /**
     * Multi-channel instant indexing on publish/update (WebSub + IndexNow + Sitemap + GSC)
     * with a 10-minute per-slug cooldown guard (bypassable via $force = true).
     *
     * @return array<string, mixed>
     */
    public function pingPostSlug(string $slug, bool $force = false): array
    {
        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', '')), '/');
        if ($baseUrl === '' || str_contains($baseUrl, 'localhost') || str_contains($baseUrl, '127.0.0.1')) {
            return ['ok' => true, 'skipped' => true, 'message' => 'Auto-ping dilewati untuk environment lokal/non-HTTPS.'];
        }

        $cooldownKey = 'seo_ping_cooldown:'.md5($slug);
        if (! $force && Cache::has($cooldownKey)) {
            return [
                'ok' => true,
                'skipped' => true,
                'cooldown' => true,
                'message' => 'Cooldown 10 menit aktif untuk slug ini. Gunakan tombol manual untuk bypass.',
            ];
        }

        $results = [];

        // 1. Google WebSub Hub (RSS 2.0 real-time discovery)
        try {
            $webSubResp = Http::timeout(6)->asForm()->post('https://pubsubhubbub.appspot.com/', [
                'hub.mode' => 'publish',
                'hub.url' => $baseUrl.'/blog/feed.xml',
            ]);
            $results['websub'] = $webSubResp->successful() ? 'OK ('.$webSubResp->status().')' : 'HTTP '.$webSubResp->status();
        } catch (Throwable $e) {
            $results['websub'] = 'Error: '.$e->getMessage();
        }

        // 2. IndexNow API (Bing, Yandex, DuckDuckGo, Seznam, Naver)
        $indexNowKey = trim((string) $this->settings->get('seo', 'indexnow_key', ''));
        if ($indexNowKey !== '') {
            try {
                $host = parse_url($baseUrl, PHP_URL_HOST);
                $indexResp = Http::timeout(6)->post('https://api.indexnow.org/indexnow', [
                    'host' => $host,
                    'key' => $indexNowKey,
                    'keyLocation' => $baseUrl.'/'.$indexNowKey.'.txt',
                    'urlList' => [
                        $baseUrl.'/blog/'.$slug,
                        $baseUrl.'/blog',
                        $baseUrl.'/sitemap-blog.xml',
                        $baseUrl.'/sitemap.xml',
                    ],
                ]);
                $results['indexnow'] = $indexResp->successful() ? 'OK ('.$indexResp->status().')' : 'HTTP '.$indexResp->status();
            } catch (Throwable $e) {
                $results['indexnow'] = 'Error: '.$e->getMessage();
            }
        } else {
            $results['indexnow'] = 'Skipped (IndexNow key belum diisi)';
        }

        // 3. Google Search Console Sitemap & Indexing API (if configured)
        if ($this->gsc->isConfigured()) {
            $gscSitemap = $this->gsc->submitSitemap($baseUrl.'/sitemap-blog.xml');
            $gscIndex = $this->gsc->notifyIndexingApi($baseUrl.'/blog/'.$slug, 'URL_UPDATED');
            $results['gsc_sitemap'] = $gscSitemap['message'] ?? 'Done';
            $results['gsc_indexing'] = $gscIndex['message'] ?? 'Done';
        } else {
            $results['gsc'] = 'Skipped (GSC belum terkonfigurasi)';
        }

        // 4. Verify unified sitemap reachability
        try {
            $smResp = Http::timeout(6)->get($baseUrl.'/sitemap.xml');
            $results['sitemap'] = $smResp->successful() ? 'OK ('.$smResp->status().')' : 'HTTP '.$smResp->status();
        } catch (Throwable $e) {
            $results['sitemap'] = 'Error: '.$e->getMessage();
        }

        Cache::put($cooldownKey, now()->timestamp, now()->addMinutes(10));

        return [
            'ok' => true,
            'skipped' => false,
            'results' => $results,
            'message' => 'WebSub, IndexNow, Sitemap & GSC ping selesai dijalankan.',
        ];
    }
}
