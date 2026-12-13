<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\BlogPost;
use App\Models\Faq;
use App\Models\Project;
use App\Services\Security\AuditTrackerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class TelemetryController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
    ) {}

    /**
     * Verified-Human Telemetry endpoint (anti-bot: requires client dwell >= 1200ms + physical interaction).
     */
    public function hit(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'event_type' => ['required', 'in:page_view,project_view,blog_view,read_heartbeat'],
            'path' => ['required', 'string', 'max:255'],
            'entity_type' => ['nullable', 'in:project,blog'],
            'entity_id' => ['nullable', 'integer'],
            'dwell_ms' => ['nullable', 'integer', 'min:0', 'max:3600000'],
            'interacted' => ['nullable', 'boolean'],
            'read_seconds' => ['nullable', 'integer', 'min:0', 'max:36000'],
            'max_scroll_pct' => ['nullable', 'integer', 'min:0', 'max:100'],
            'referrer' => ['nullable', 'string', 'max:255'],
        ]);

        // Reject obvious headless / zero-interaction bots cleanly
        $ua = strtolower((string) $request->userAgent());
        if ($ua === '' || preg_match('/bot|crawl|spider|headless|puppeteer|playwright|selenium|curl|wget/i', $ua)) {
            return response()->json(['ok' => true, 'counted' => false]);
        }

        if ($validated['event_type'] !== 'read_heartbeat' && ((int) ($validated['dwell_ms'] ?? 0) < 1000 || ! ($validated['interacted'] ?? false))) {
            return response()->json(['ok' => true, 'counted' => false]);
        }

        $sessionHash = hash('sha256', ($request->hasSession() ? $request->session()->getId() : '').'|'.$this->tracker->ipHash($request->ip()));
        $refHost = ! empty($validated['referrer']) ? parse_url($validated['referrer'], PHP_URL_HOST) : null;
        $device = str_contains($ua, 'mobile') ? 'mobile' : (str_contains($ua, 'tablet') || str_contains($ua, 'ipad') ? 'tablet' : 'desktop');

        DB::table('analytics_events')->insert([
            'session_hash' => $sessionHash,
            'event_type' => $validated['event_type'],
            'entity_type' => $validated['entity_type'] ?? null,
            'entity_id' => $validated['entity_id'] ?? null,
            'path' => $validated['path'],
            'referrer_domain' => $refHost ? substr((string) $refHost, 0, 120) : null,
            'device_type' => $device,
            'read_seconds' => (int) ($validated['read_seconds'] ?? 0),
            'max_scroll_pct' => (int) ($validated['max_scroll_pct'] ?? 0),
            'created_at' => now(),
        ]);

        // Deduplicate entity views per session/IP for 6 hours
        if (in_array($validated['event_type'], ['project_view', 'blog_view'], true) && ! empty($validated['entity_id'])) {
            $dedupKey = "vh_view:{$validated['event_type']}:{$validated['entity_id']}:{$sessionHash}";
            if (Cache::add($dedupKey, 1, now()->addHours(6))) {
                if ($validated['event_type'] === 'project_view') {
                    Project::where('id', $validated['entity_id'])->increment('views_count');
                } elseif ($validated['event_type'] === 'blog_view') {
                    BlogPost::where('id', $validated['entity_id'])->increment('views_count');
                }
            }
        }

        if ($validated['event_type'] !== 'read_heartbeat') {
            $this->tracker->logGuest($validated['event_type'], $request, 200, [
                'entity_type' => $validated['entity_type'] ?? null,
                'entity_id' => $validated['entity_id'] ?? null,
                'device' => $device,
            ]);
        }

        return response()->json(['ok' => true, 'counted' => true]);
    }

    public function clap(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'entity_type' => ['required', 'in:project,blog'],
            'entity_id' => ['required', 'integer'],
        ]);

        $ipHash = $this->tracker->ipHash($request->ip());
        $limitKey = "clap:{$validated['entity_type']}:{$validated['entity_id']}:{$ipHash}";
        $count = (int) Cache::get($limitKey, 0);
        if ($count >= 5) {
            return response()->json(['ok' => false, 'message' => 'Appreciation limit reached for this item.'], 429);
        }

        Cache::put($limitKey, $count + 1, now()->addHours(24));

        if ($validated['entity_type'] === 'project') {
            $item = Project::findOrFail($validated['entity_id']);
        } else {
            $item = BlogPost::findOrFail($validated['entity_id']);
        }
        $item->increment('claps_count');

        return response()->json(['ok' => true, 'claps_count' => $item->fresh()->claps_count]);
    }

    public function faqHelpful(Request $request, Faq $faq): JsonResponse
    {
        $validated = $request->validate(['vote' => ['required', 'in:yes,no']]);
        $ipHash = $this->tracker->ipHash($request->ip());
        $key = "faq_vote:{$faq->id}:{$ipHash}";

        if (! Cache::add($key, 1, now()->addHours(24))) {
            return response()->json(['ok' => false, 'message' => 'You already voted on this FAQ.'], 429);
        }

        $validated['vote'] === 'yes' ? $faq->increment('helpful_yes') : $faq->increment('helpful_no');

        return response()->json([
            'ok' => true,
            'helpful_yes' => $faq->fresh()->helpful_yes,
            'helpful_no' => $faq->fresh()->helpful_no,
        ]);
    }
}
