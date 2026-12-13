<?php

namespace App\Http\Middleware;

use App\Models\SiteProfile;
use App\Models\SocialLink;
use App\Models\TaxonomyOption;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Settings\SystemSettingService;
use App\Support\PageHeaderRegistry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Middleware;
use Throwable;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $settings = app(SystemSettingService::class);
        $cache = app(RealtimeCacheService::class);
        $user = $request->user();
        $locale = app()->getLocale();

        $sharedSiteData = $cache->remember('shared:site_data', 300, function () use ($settings) {
            $profile = null;
            $socials = [];
            $primaryResume = null;
            $navStats = ['projects' => 0, 'blogs' => 0, 'certifications' => 0];
            $taxonomies = [
                'skill_tier' => [],
                'cert_category' => [],
                'experience_type' => [],
            ];
            $pageHeaders = [];
            $profileModel = null;

            try {
                if (Schema::hasTable('site_profiles')) {
                    $profileModel = SiteProfile::with('avatar')->first();
                    if ($profileModel) {
                        $profileArr = $profileModel->toArray();
                        $fallbackAvatar = $profileModel->avatar
                            ? $this->resolveMediaUrl($profileModel->avatar, $settings)
                            : '/storage/legacy/mydiri/anggi.png';
                        $profileArr['avatar_url'] = $fallbackAvatar;

                        // Compute real live DB metrics so Hero KPI stats with `source` ALWAYS reflect real counts (default 0)
                        $liveCounts = [
                            'projects_count' => Schema::hasTable('projects') ? DB::table('projects')->where('is_published', true)->count() : 0,
                            'certifications_count' => Schema::hasTable('certifications') ? DB::table('certifications')->count() : 0,
                            'skills_count' => Schema::hasTable('skills') ? DB::table('skills')->count() : 0,
                            'experiences_count' => Schema::hasTable('experiences') ? DB::table('experiences')->count() : 0,
                            'articles_count' => Schema::hasTable('blog_posts') ? DB::table('blog_posts')->where('status', 'published')->count() : 0,
                            'cv_downloads' => Schema::hasTable('resumes') ? (int) DB::table('resumes')->sum('downloads_count') : 0,
                        ];

                        $rawStats = is_array($profileModel->hero_stats_json) ? $profileModel->hero_stats_json : [];
                        $profileArr['hero_stats_json'] = array_map(function ($st) use ($liveCounts) {
                            if (! is_array($st)) {
                                return $st;
                            }
                            $src = (string) ($st['source'] ?? 'manual');
                            if ($src !== 'manual' && array_key_exists($src, $liveCounts)) {
                                $st['value'] = (string) $liveCounts[$src];
                            }

                            return $st;
                        }, $rawStats);

                        $profileArr['show_hero_stats'] = (bool) ($profileModel->show_hero_stats ?? false);
                        $profileArr['hero_photo_interval_ms'] = $profileModel->hero_photo_interval_ms === null ? 4500 : (int) $profileModel->hero_photo_interval_ms;
                        $profileArr['primary_cta_json'] = is_array($profileModel->primary_cta_json) ? $profileModel->primary_cta_json : null;
                        $profileArr['secondary_cta_json'] = is_array($profileModel->secondary_cta_json) ? $profileModel->secondary_cta_json : null;
                        $profileArr['meta_defaults_json'] = is_array($profileModel->meta_defaults_json) ? $profileModel->meta_defaults_json : [];

                        // Resolve hero multi-photo gallery URLs cleanly
                        $rawPhotos = is_array($profileModel->hero_photos_json) ? $profileModel->hero_photos_json : [];
                        $mediaIds = collect($rawPhotos)->pluck('media_id')->filter()->unique()->values()->all();
                        $mediaById = ! empty($mediaIds)
                            ? DB::table('media_assets')->whereIn('id', $mediaIds)->get()->keyBy('id')
                            : collect();

                        $resolvedPhotos = [];
                        foreach ($rawPhotos as $item) {
                            if (! is_array($item)) {
                                continue;
                            }
                            $url = trim((string) ($item['url'] ?? ''));
                            $mid = isset($item['media_id']) && is_numeric($item['media_id']) ? (int) $item['media_id'] : null;
                            if ($mid && isset($mediaById[$mid])) {
                                $url = $this->resolveMediaUrl($mediaById[$mid], $settings);
                            }
                            if ($url !== '') {
                                $focal = in_array($item['focal_point'] ?? 'center', ['center', 'top', 'bottom'], true)
                                    ? $item['focal_point']
                                    : 'center';
                                $resolvedPhotos[] = [
                                    'media_id' => $mid,
                                    'url' => $url,
                                    'focal_point' => $focal,
                                    'caption_en' => (string) ($item['caption_en'] ?? ''),
                                    'caption_id' => (string) ($item['caption_id'] ?? ''),
                                ];
                            }
                        }

                        if (empty($resolvedPhotos)) {
                            $resolvedPhotos[] = [
                                'media_id' => $profileModel->avatar_media_id,
                                'url' => $fallbackAvatar,
                                'focal_point' => 'center',
                                'caption_en' => $profileModel->full_name,
                                'caption_id' => $profileModel->full_name,
                            ];
                        }
                        $profileArr['hero_photos_json'] = $resolvedPhotos;
                        $profile = $profileArr;
                    }
                }

                if (Schema::hasTable('social_links')) {
                    $socials = SocialLink::where('is_active', true)
                        ->orderBy('sort_order')
                        ->get()
                        ->toArray();
                }

                if (Schema::hasTable('resumes')) {
                    $resumeRow = DB::table('resumes')
                        ->where('is_public', true)
                        ->orderByDesc('is_primary')
                        ->orderByDesc('id')
                        ->first();
                    if ($resumeRow) {
                        $primaryResume = [
                            'id' => $resumeRow->id,
                            'title_en' => $resumeRow->title_en,
                            'title_id' => $resumeRow->title_id,
                            'version_label' => $resumeRow->version_label,
                            'download_url' => url('/resume/'.$resumeRow->id.'/download'),
                        ];
                    }
                }

                if (Schema::hasTable('projects')) {
                    $navStats['projects'] = DB::table('projects')->where('is_published', true)->count();
                }
                if (Schema::hasTable('blog_posts')) {
                    $navStats['blogs'] = DB::table('blog_posts')->where('status', 'published')->count();
                }
                if (Schema::hasTable('certifications')) {
                    $navStats['certifications'] = DB::table('certifications')->count();
                }

                if (Schema::hasTable('taxonomy_options')) {
                    foreach (['skill_tier', 'cert_category', 'experience_type'] as $grp) {
                        $taxonomies[$grp] = TaxonomyOption::forGroup($grp)->toArray();
                    }
                }

                $pageHeaders = PageHeaderRegistry::resolveAll($settings, $profileModel);
            } catch (Throwable) {
                // Safe fallback before migrations
                $pageHeaders = PageHeaderRegistry::defaults();
            }

            return compact('profile', 'socials', 'primaryResume', 'navStats', 'taxonomies', 'pageHeaders');
        });

        $isAdminAuth = Auth::check() && (
            empty($user?->two_factor_confirmed_at)
            || (bool) $request->session()->get('two_factor_verified', false)
        );

        $allHeaders = $sharedSiteData['pageHeaders'] ?? PageHeaderRegistry::defaults();
        $firstSeg = trim((string) explode('/', trim($request->path(), '/'))[0]);
        $scopedHeaders = ($firstSeg !== '' && isset($allHeaders[$firstSeg]))
            ? [$firstSeg => $allHeaders[$firstSeg]]
            : [];

        return array_merge(parent::share($request), [
            'locale' => $locale,
            'supportedLocales' => config('portfolio.supported_locales', ['en', 'id']),
            'cacheEpoch' => $cache->epoch(),
            'auth' => [
                'user' => $isAdminAuth && $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'two_factor_enabled' => ! empty($user->two_factor_confirmed_at),
                    'last_login_at' => $user->last_login_at,
                ] : null,
                // Security by non-disclosure: NEVER expose admin prefix to unauthenticated or pending-2FA visitors
                'adminPrefix' => $isAdminAuth ? config('portfolio.admin_prefix', 'platform') : null,
            ],
            'site' => [
                'name' => $settings->get('general', 'site_name', config('app.name', 'Anggi Maulana')),
                'tagline_en' => $settings->get('general', 'tagline_en', 'AI/ML & Fullstack Software Engineer'),
                'tagline_id' => $settings->get('general', 'tagline_id', 'AI/ML & Fullstack Software Engineer'),
                'show_skill_years' => $settings->getBool('general', 'show_skill_years', false),
                'profile' => $sharedSiteData['profile'],
                'socials' => $sharedSiteData['socials'],
                'primaryResume' => $sharedSiteData['primaryResume'],
                'navStats' => $sharedSiteData['navStats'],
                'taxonomies' => $sharedSiteData['taxonomies'],
                'pageHeaders' => $scopedHeaders,
                'theme' => [
                    'primary_blue' => $settings->get('theme', 'primary_blue', '#1D4ED8'),
                    'accent_sky' => $settings->get('theme', 'accent_sky', '#0284C7'),
                    'canvas_light' => $settings->get('theme', 'canvas_light', '#F4F7FC'),
                    'default_mode' => $settings->get('theme', 'default_mode', 'light'),
                ],
                'turnstileSiteKey' => $settings->getBool('turnstile', 'enabled', false)
                    ? $settings->get('turnstile', 'site_key', '')
                    : '',
            ],
            'chatbot' => [
                'enabled' => $settings->getBool('chatbot', 'enabled', true),
                'bot_name' => $settings->get('chatbot', 'bot_name', 'Anggi AI Assistant'),
                'welcome_en' => $settings->get('chatbot', 'welcome_en', 'Hello! Ask me anything about Anggi Maulana, his AI/ML & Fullstack projects, experience, certifications, or collaboration availability.'),
                'welcome_id' => $settings->get('chatbot', 'welcome_id', 'Halo! Tanyakan apa saja tentang Anggi Maulana, proyek AI/ML & Fullstack, pengalaman, sertifikasi, atau ketersediaan kolaborasi.'),
                'max_questions' => $settings->getInt('chatbot', 'max_questions', 10),
                'cooldown_minutes' => $settings->getInt('chatbot', 'cooldown_minutes', 360),
                'admin_unlimited' => $isAdminAuth,
                'suggested_en' => json_decode((string) $settings->get('chatbot', 'suggested_en', '["What are Anggi\'s strongest AI/ML projects?","Tell me about Anggi\'s Flutter & Laravel experience","Is Anggi available for full-time or freelance roles?"]'), true) ?: [],
                'suggested_id' => json_decode((string) $settings->get('chatbot', 'suggested_id', '["Apa proyek AI/ML terbaik milik Anggi?","Ceritakan pengalaman Flutter & Laravel Anggi","Apakah Anggi terbuka untuk kerja full-time atau freelance?"]'), true) ?: [],
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'warning' => fn () => $request->session()->get('warning'),
                'info' => fn () => $request->session()->get('info'),
            ],
        ]);
    }

    private function resolveMediaUrl(object $asset, SystemSettingService $settings): string
    {
        if ($asset->disk === 'r2') {
            $cdn = rtrim((string) $settings->get('r2', 'public_url', env('R2_PUBLIC_URL', '')), '/');
            if ($cdn !== '') {
                return $cdn.'/'.ltrim($asset->path, '/');
            }
        }

        return '/storage/'.ltrim($asset->path, '/');
    }
}
