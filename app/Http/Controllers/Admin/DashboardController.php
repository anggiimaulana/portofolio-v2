<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BlogPost;
use App\Models\Certification;
use App\Models\ChatMessage;
use App\Models\ContactMessage;
use App\Models\KbSource;
use App\Models\MediaAsset;
use App\Models\Project;
use App\Models\Resume;
use App\Models\SocialLink;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Security\AuditTrackerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
        private readonly SystemSettingService $settings,
        private readonly RealtimeCacheService $realtimeCache,
    ) {}

    public function index(Request $request): Response
    {
        $rangeDays = in_array((int) $request->query('days', 14), [7, 14, 30], true)
            ? (int) $request->query('days', 14)
            : 14;

        $days = collect(range($rangeDays - 1, 0))->map(fn ($d) => now()->subDays($d)->format('Y-m-d'));
        $rawEvents = DB::table('analytics_events')
            ->where('created_at', '>=', now()->subDays($rangeDays))
            ->get(['event_type', 'device_type', 'referrer_domain', 'created_at']);

        $trafficSeries = $days->map(function ($day) use ($rawEvents) {
            $dayEvents = $rawEvents->filter(fn ($e) => str_starts_with((string) $e->created_at, $day));

            return [
                'date' => substr($day, 5),
                'views' => $dayEvents->whereIn('event_type', ['page_view', 'project_view', 'blog_view'])->count(),
                'downloads' => $dayEvents->where('event_type', 'cv_download')->count(),
                'socials' => $dayEvents->where('event_type', 'social_click')->count(),
            ];
        })->values();

        // 100% Real Device Breakdown (default 0 — NEVER fabricated dummy counts!)
        $deviceCounts = [
            'Desktop' => 0,
            'Mobile' => 0,
            'Tablet' => 0,
        ];
        foreach ($rawEvents as $ev) {
            $dev = ucfirst(strtolower((string) ($ev->device_type ?: 'desktop')));
            if (! array_key_exists($dev, $deviceCounts)) {
                $deviceCounts[$dev] = 0;
            }
            $deviceCounts[$dev]++;
        }
        $deviceBreakdown = collect($deviceCounts)
            ->map(fn ($val, $name) => ['name' => $name, 'value' => $val])
            ->values();

        $topReferrers = $rawEvents
            ->filter(fn ($e) => ! empty($e->referrer_domain))
            ->groupBy('referrer_domain')
            ->map(fn ($g, $dom) => ['domain' => (string) $dom, 'count' => $g->count()])
            ->sortByDesc('count')
            ->take(5)
            ->values();

        $kpis = [
            'projects_total' => Project::count(),
            'projects_views' => (int) Project::sum('views_count'),
            'blogs_published' => BlogPost::where('status', 'published')->count(),
            'blogs_avg_seo' => (int) round((float) (BlogPost::avg('seo_score') ?? 0)),
            'certifications_total' => Certification::count(),
            'cv_downloads' => (int) Resume::sum('downloads_count'),
            'social_clicks' => (int) SocialLink::sum('clicks_count'),
            'unread_messages' => ContactMessage::where('status', 'unread')->count(),
            'kb_trained' => KbSource::where('status', 'trained')->count(),
            'kb_staging' => KbSource::where('status', 'staging')->count(),
            'chat_messages_total' => ChatMessage::where('role', 'user')->count(),
            'chat_thumbs_up' => ChatMessage::where('feedback', 'up')->count(),
            'chat_thumbs_down' => ChatMessage::where('feedback', 'down')->count(),
            'media_total' => MediaAsset::count(),
            'unresolved_errors' => DB::table('error_logs')->where('is_resolved', false)->count(),
            'events_in_range' => $rawEvents->count(),
        ];

        $topProjects = Project::orderByDesc('views_count')->orderByDesc('claps_count')->orderBy('sort_order')->limit(5)
            ->get(['id', 'title_en', 'title_id', 'slug', 'views_count', 'claps_count', 'year']);

        $topBlogs = BlogPost::where('status', 'published')->orderByDesc('views_count')->orderByDesc('id')->limit(5)
            ->get(['id', 'title_en', 'title_id', 'slug', 'views_count', 'seo_score', 'claps_count']);

        $recentMessages = ContactMessage::orderByDesc('created_at')->limit(5)->get();
        $recentAdminLogs = DB::table('admin_audit_logs')->orderByDesc('created_at')->limit(6)->get();

        return Inertia::render('Admin/Dashboard', [
            'kpis' => $kpis,
            'rangeDays' => $rangeDays,
            'trafficSeries' => $trafficSeries,
            'deviceBreakdown' => $deviceBreakdown,
            'topReferrers' => $topReferrers,
            'topProjects' => $topProjects,
            'topBlogs' => $topBlogs,
            'recentMessages' => $recentMessages,
            'recentAdminLogs' => $recentAdminLogs,
            'seo' => ['title' => 'Admin Command Center', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function clearCache(Request $request): RedirectResponse
    {
        Cache::flush();
        $this->realtimeCache->bust('manual_clear');
        $this->settings->clearCache();
        Artisan::call('view:clear');
        $this->tracker->logAdmin('cache_clear', 'Cleared application, settings, and view caches', null, null, null, null, $request);

        return back()->with('success', 'Seluruh cache aplikasi & pengaturan berhasil dibersihkan secara realtime.');
    }
}
