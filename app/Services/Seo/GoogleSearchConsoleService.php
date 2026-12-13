<?php

namespace App\Services\Seo;

use App\Models\BlogPost;
use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class GoogleSearchConsoleService
{
    public function __construct(
        private readonly SystemSettingService $settings,
    ) {}

    public function isConfigured(): bool
    {
        if (! $this->settings->getBool('gsc', 'enabled', false)) {
            return false;
        }

        $siteUrl = trim((string) $this->settings->get('gsc', 'site_url', ''));
        $rawJson = trim((string) $this->settings->get('gsc', 'service_account_json', ''));

        return $siteUrl !== '' && $rawJson !== '';
    }

    /**
     * Test Google Search Console Service Account OAuth2 JWT exchange & site access.
     *
     * @param  array<string, mixed>  $override
     * @return array{ok: bool, latency_ms: int, message: string}
     */
    public function testConnection(array $override = []): array
    {
        $start = microtime(true);
        $siteUrl = trim((string) ($override['site_url'] ?? $this->settings->get('gsc', 'site_url', '')));
        $rawJson = (string) ($override['service_account_json'] ?? '');
        if ($rawJson === '' || str_contains($rawJson, '****')) {
            $rawJson = (string) $this->settings->get('gsc', 'service_account_json', '');
        }

        if ($siteUrl === '' || trim($rawJson) === '') {
            return [
                'ok' => false,
                'latency_ms' => 0,
                'message' => 'GSC Site URL dan Service Account JSON wajib diisi untuk uji koneksi.',
            ];
        }

        try {
            $token = $this->fetchAccessToken($rawJson, [
                'https://www.googleapis.com/auth/webmasters.readonly',
            ], false);

            $encodedSite = rawurlencode($siteUrl);
            $resp = Http::timeout(10)
                ->withToken($token)
                ->acceptJson()
                ->get("https://www.googleapis.com/webmasters/v3/sites/{$encodedSite}");

            $latency = (int) round((microtime(true) - $start) * 1000);
            if ($resp->successful()) {
                $perm = (string) ($resp->json('permissionLevel') ?? 'verified');

                return [
                    'ok' => true,
                    'latency_ms' => $latency,
                    'message' => "Google Search Console terhubung ({$siteUrl}, permission: {$perm}) dalam {$latency} ms.",
                ];
            }

            return [
                'ok' => false,
                'latency_ms' => $latency,
                'message' => 'GSC HTTP '.$resp->status().': '.Str::limit($resp->body(), 180),
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'message' => 'Gagal terhubung ke GSC: '.Str::limit($e->getMessage(), 180),
            ];
        }
    }

    /**
     * Submit sitemap-blog.xml to Google Search Console Webmasters API.
     */
    public function submitSitemap(string $sitemapUrl): array
    {
        if (! $this->isConfigured()) {
            return ['ok' => false, 'skipped' => true, 'message' => 'GSC belum aktif/terkonfigurasi.'];
        }

        try {
            $siteUrl = trim((string) $this->settings->get('gsc', 'site_url', ''));
            $rawJson = (string) $this->settings->get('gsc', 'service_account_json', '');
            $token = $this->fetchAccessToken($rawJson, ['https://www.googleapis.com/auth/webmasters']);

            $encodedSite = rawurlencode($siteUrl);
            $encodedFeed = rawurlencode($sitemapUrl);
            $resp = Http::timeout(10)
                ->withToken($token)
                ->put("https://www.googleapis.com/webmasters/v3/sites/{$encodedSite}/sitemaps/{$encodedFeed}");

            return [
                'ok' => $resp->successful(),
                'status' => $resp->status(),
                'message' => $resp->successful() ? 'OK ('.$resp->status().')' : 'HTTP '.$resp->status(),
            ];
        } catch (Throwable $e) {
            return ['ok' => false, 'message' => Str::limit($e->getMessage(), 160)];
        }
    }

    /**
     * Notify Google Indexing API of a published/updated URL.
     */
    public function notifyIndexingApi(string $url, string $type = 'URL_UPDATED'): array
    {
        if (! $this->isConfigured()) {
            return ['ok' => false, 'skipped' => true, 'message' => 'GSC belum aktif/terkonfigurasi.'];
        }

        try {
            $rawJson = (string) $this->settings->get('gsc', 'service_account_json', '');
            $token = $this->fetchAccessToken($rawJson, ['https://www.googleapis.com/auth/indexing']);

            $resp = Http::timeout(10)
                ->withToken($token)
                ->acceptJson()
                ->post('https://indexing.googleapis.com/v3/urlNotifications:publish', [
                    'url' => $url,
                    'type' => $type,
                ]);

            return [
                'ok' => $resp->successful(),
                'status' => $resp->status(),
                'message' => $resp->successful() ? 'OK ('.$resp->status().')' : 'HTTP '.$resp->status(),
            ];
        } catch (Throwable $e) {
            return ['ok' => false, 'message' => Str::limit($e->getMessage(), 160)];
        }
    }

    /**
     * Inspect a published blog post via GSC URL Inspection API and persist status to DB.
     */
    public function inspectPost(BlogPost $post): array
    {
        if (! $this->isConfigured()) {
            return ['ok' => false, 'skipped' => true, 'message' => 'GSC belum diaktifkan di Settings Hub.'];
        }

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', '')), '/');
        $siteUrl = trim((string) $this->settings->get('gsc', 'site_url', ''));
        $inspectionUrl = $post->canonical_url ?: "{$baseUrl}/blog/{$post->slug}";

        try {
            $rawJson = (string) $this->settings->get('gsc', 'service_account_json', '');
            $token = $this->fetchAccessToken($rawJson, ['https://www.googleapis.com/auth/webmasters.readonly']);

            $resp = Http::timeout(12)
                ->withToken($token)
                ->acceptJson()
                ->post('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', [
                    'inspectionUrl' => $inspectionUrl,
                    'siteUrl' => $siteUrl,
                ]);

            if (! $resp->successful()) {
                return [
                    'ok' => false,
                    'message' => 'GSC Inspection HTTP '.$resp->status().': '.Str::limit($resp->body(), 160),
                ];
            }

            $statusResult = $resp->json('inspectionResult.indexStatusResult', []);
            $verdict = strtoupper((string) ($statusResult['verdict'] ?? 'NEUTRAL'));
            $coverage = (string) ($statusResult['coverageState'] ?? '');
            $lastCrawlRaw = $statusResult['lastCrawlTime'] ?? null;

            $mappedStatus = match (true) {
                $verdict === 'PASS' => 'indexed',
                str_contains(strtolower($coverage), 'discovered') || str_contains(strtolower($coverage), 'crawled') => 'pending',
                $verdict === 'FAIL' || str_contains(strtolower($coverage), 'unknown') => 'not_indexed',
                default => 'pending',
            };

            $post->update([
                'gsc_index_status' => $mappedStatus,
                'gsc_coverage_state' => Str::limit($coverage ?: $verdict, 120, ''),
                'gsc_last_crawled_at' => $lastCrawlRaw ? Carbon::parse((string) $lastCrawlRaw) : $post->gsc_last_crawled_at,
                'gsc_last_checked_at' => now(),
            ]);

            return [
                'ok' => true,
                'gsc_index_status' => $mappedStatus,
                'gsc_coverage_state' => $coverage,
                'message' => "GSC Status: {$mappedStatus} ({$coverage})",
            ];
        } catch (Throwable $e) {
            return ['ok' => false, 'message' => 'Gagal memeriksa URL GSC: '.Str::limit($e->getMessage(), 160)];
        }
    }

    /**
     * Fetch opportunity search queries from GSC Search Analytics that do not yet have dedicated articles.
     *
     * @return array<int, array{keyword: string, impressions: int, clicks: int, position: float}>
     */
    public function listOpportunityKeywords(int $limit = 15): array
    {
        if (! $this->isConfigured()) {
            return [];
        }

        try {
            $siteUrl = trim((string) $this->settings->get('gsc', 'site_url', ''));
            $rawJson = (string) $this->settings->get('gsc', 'service_account_json', '');
            $token = $this->fetchAccessToken($rawJson, ['https://www.googleapis.com/auth/webmasters.readonly']);
            $encodedSite = rawurlencode($siteUrl);

            $resp = Http::timeout(12)
                ->withToken($token)
                ->acceptJson()
                ->post("https://www.googleapis.com/webmasters/v3/sites/{$encodedSite}/searchAnalytics/query", [
                    'startDate' => now()->subDays(28)->toDateString(),
                    'endDate' => now()->subDay()->toDateString(),
                    'dimensions' => ['query'],
                    'rowLimit' => 100,
                ]);

            if (! $resp->successful()) {
                return [];
            }

            $existing = BlogPost::pluck('focus_keyword_en')
                ->merge(BlogPost::pluck('title_en'))
                ->filter()
                ->map(static fn ($v): string => mb_strtolower((string) $v))
                ->all();

            $opportunities = [];
            foreach ((array) $resp->json('rows', []) as $row) {
                $query = trim((string) ($row['keys'][0] ?? ''));
                if ($query === '' || mb_strlen($query) < 4) {
                    continue;
                }
                $lowerQ = mb_strtolower($query);
                $alreadyCovered = false;
                foreach ($existing as $ex) {
                    if (str_contains($ex, $lowerQ) || str_contains($lowerQ, $ex)) {
                        $alreadyCovered = true;
                        break;
                    }
                }
                if ($alreadyCovered) {
                    continue;
                }

                $opportunities[] = [
                    'keyword' => $query,
                    'impressions' => (int) ($row['impressions'] ?? 0),
                    'clicks' => (int) ($row['clicks'] ?? 0),
                    'position' => round((float) ($row['position'] ?? 0), 1),
                ];

                if (count($opportunities) >= $limit) {
                    break;
                }
            }

            return $opportunities;
        } catch (Throwable) {
            return [];
        }
    }

    /**
     * Sign RS256 JWT assertion using PHP OpenSSL and exchange for Google OAuth2 access token.
     *
     * @param  array<int, string>  $scopes
     */
    private function fetchAccessToken(string $serviceAccountJson, array $scopes, bool $useCache = true): string
    {
        $creds = json_decode($serviceAccountJson, true);
        if (! is_array($creds) || empty($creds['client_email']) || empty($creds['private_key'])) {
            throw new \InvalidArgumentException('Service Account JSON tidak valid (client_email & private_key wajib ada).');
        }

        $cacheKey = 'gsc_oauth_token_'.md5($creds['client_email'].'|'.implode(',', $scopes));
        if ($useCache && Cache::has($cacheKey)) {
            return (string) Cache::get($cacheKey);
        }

        $now = time();
        $header = $this->base64UrlEncode(json_encode(['alg' => 'RS256', 'typ' => 'JWT']) ?: '');
        $claims = $this->base64UrlEncode(json_encode([
            'iss' => $creds['client_email'],
            'scope' => implode(' ', $scopes),
            'aud' => 'https://oauth2.googleapis.com/token',
            'iat' => $now,
            'exp' => $now + 3600,
        ]) ?: '');

        $signingInput = "{$header}.{$claims}";
        $signature = '';
        $ok = @openssl_sign($signingInput, $signature, (string) $creds['private_key'], OPENSSL_ALGO_SHA256);
        if (! $ok) {
            throw new \RuntimeException('Gagal menandatangani JWT Service Account dengan OpenSSL SHA256.');
        }

        $jwt = $signingInput.'.'.$this->base64UrlEncode($signature);

        $resp = Http::timeout(10)->asForm()->post('https://oauth2.googleapis.com/token', [
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $jwt,
        ]);

        if (! $resp->successful() || ! $resp->json('access_token')) {
            throw new \RuntimeException('Gagal tukar OAuth2 token Google: '.Str::limit($resp->body(), 150));
        }

        $token = (string) $resp->json('access_token');
        if ($useCache) {
            Cache::put($cacheKey, $token, now()->addMinutes(50));
        }

        return $token;
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
