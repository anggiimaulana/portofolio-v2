<?php

namespace App\Services\Blog;

use App\Models\BlogBatch;
use App\Models\BlogCategory;
use App\Models\BlogKeyword;
use App\Models\BlogPost;
use App\Models\SiteProfile;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Seo\GoogleSearchConsoleService;
use App\Services\Seo\InstantIndexerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BlogSchedulerService
{
    public const WIB_TZ = 'Asia/Jakarta';

    public function __construct(
        private readonly BlogStrategyService $strategy,
        private readonly GoogleSearchConsoleService $gsc,
        private readonly InstantIndexerService $indexer,
        private readonly KnowledgeBaseService $kbService,
        private readonly ExternalCmsWebhookService $webhook,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly SystemSettingService $settings,
    ) {}

    /**
     * Compute non-overlapping drip schedule slots in WIB (+07:00) with auto-continue (H+1),
     * cadence weekday filtering, and deterministic natural jitter (+0..+16 min).
     *
     * @return array<int, Carbon>
     */
    public function computeScheduleSlots(
        int $count,
        string $cadence = 'daily',
        string $publishTimeWib = '08:30',
        string $startDate = 'auto',
        ?Carbon $nowOverride = null
    ): array {
        $count = max(1, min(15, $count));
        $nowWib = ($nowOverride ? $nowOverride->copy() : now())->setTimezone(self::WIB_TZ);

        [$hour, $minute] = $this->parseWibTime($publishTimeWib);

        if ($startDate !== '' && $startDate !== 'auto') {
            $cursor = Carbon::parse($startDate, self::WIB_TZ)->setTime($hour, $minute, 0);
            if ($cursor->lessThanOrEqualTo($nowWib->copy()->addMinutes(15))) {
                $cursor->addDay();
            }
        } else {
            $maxFuture = BlogPost::whereIn('status', ['scheduled', 'generating'])
                ->whereNotNull('scheduled_at')
                ->max('scheduled_at');

            if ($maxFuture) {
                $maxCarbon = Carbon::parse((string) $maxFuture)->setTimezone(self::WIB_TZ);
                if ($maxCarbon->greaterThan($nowWib)) {
                    $cursor = $maxCarbon->copy()->addDay()->setTime($hour, $minute, 0);
                } else {
                    $cursor = $nowWib->copy()->setTime($hour, $minute, 0);
                    if ($cursor->lessThanOrEqualTo($nowWib->copy()->addMinutes(15))) {
                        $cursor->addDay();
                    }
                }
            } else {
                $cursor = $nowWib->copy()->setTime($hour, $minute, 0);
                if ($cursor->lessThanOrEqualTo($nowWib->copy()->addMinutes(15))) {
                    $cursor->addDay();
                }
            }
        }

        $slots = [];
        $safety = 0;
        while (count($slots) < $count && $safety < 120) {
            $safety++;
            if ($this->isAllowedCadenceWeekday($cursor, $cadence)) {
                $jitterMin = (count($slots) * 7 + 3) % 17;
                $slot = $cursor->copy()->setTime($hour, $minute, 0)->addMinutes($jitterMin);
                $slots[] = $slot->utc();
            }
            $cursor->addDay();
        }

        return $slots;
    }

    public function isAllowedCadenceWeekday(Carbon $dateWib, string $cadence): bool
    {
        $dow = $dateWib->dayOfWeekIso; // 1=Mon .. 7=Sun

        return match ($cadence) {
            '3x_week' => in_array($dow, [1, 3, 5], true), // Mon, Wed, Fri
            '2x_week' => in_array($dow, [2, 4], true),    // Tue, Thu
            default => true,
        };
    }

    /**
     * Preview batch items (Step 1 -> Step 2 wizard) with anti-cannibalization filtering & WIB slots.
     *
     * @param  array<string, mixed>  $input
     * @return array<int, array<string, mixed>>
     */
    public function previewBatchPlan(array $input): array
    {
        $count = max(1, min(15, (int) ($input['quantity'] ?? 5)));
        $sourceMode = (string) ($input['source_mode'] ?? 'ai_mix');
        $funnel = strtolower((string) ($input['funnel'] ?? 'tofu'));
        $sector = trim((string) ($input['sector'] ?? 'general')) ?: 'general';
        $cadence = (string) ($input['cadence'] ?? 'daily');
        $publishTime = (string) ($input['publish_time_wib'] ?? '08:30');
        $startDate = (string) ($input['start_date'] ?? 'auto');
        $manualTopics = (array) ($input['manual_topics'] ?? []);

        $candidates = $this->collectCandidates($sourceMode, $sector, $funnel, $count, $manualTopics);
        $slots = $this->computeScheduleSlots($count, $cadence, $publishTime, $startDate);

        $intraBatchFingerprints = [];
        $plan = [];

        foreach ($slots as $idx => $slotUtc) {
            $cand = $candidates[$idx] ?? [
                'title' => "Engineering Blueprint #{$idx}: ".ucfirst($sector).' Optimization',
                'focus_keyword' => strtolower($sector).' architecture optimization',
                'funnel' => $funnel,
                'sector' => $sector,
            ];

            $check = $this->strategy->isDuplicateOrCannibalTopic(
                $cand['title'],
                $cand['focus_keyword'],
                $intraBatchFingerprints
            );

            $slug = $this->reserveUniqueSlug($cand['title'], array_column($intraBatchFingerprints, 'slug'));
            $intraBatchFingerprints[] = [
                'slug' => $slug,
                'title' => $cand['title'],
                'focus_keyword' => mb_strtolower($cand['focus_keyword']),
            ];

            $slotWib = $slotUtc->copy()->setTimezone(self::WIB_TZ);

            $plan[] = [
                'seq' => $idx + 1,
                'title' => $cand['title'],
                'focus_keyword' => $cand['focus_keyword'],
                'slug' => $slug,
                'funnel' => $cand['funnel'] ?? $funnel,
                'sector' => $cand['sector'] ?? $sector,
                'scheduled_at_wib' => $slotWib->format('Y-m-d\TH:i'),
                'scheduled_at_iso' => $slotWib->toIso8601String(),
                'cannibal_warning' => $check['cannibal'] ? $check['reason'] : null,
            ];
        }

        return $plan;
    }

    /**
     * Commit reviewed batch into `blog_batches` + `blog_posts` (status = 'generating', locked canonical URLs).
     *
     * @param  array<string, mixed>  $input
     */
    public function createBatch(array $input, ?int $userId = null): BlogBatch
    {
        $items = array_slice((array) ($input['items'] ?? []), 0, 15);
        if (empty($items)) {
            throw new \InvalidArgumentException('Minimal 1 artikel wajib ada di antrean batch.');
        }

        $funnel = strtolower((string) ($input['funnel'] ?? 'tofu'));
        $tone = (string) ($input['tone'] ?? 'profesional');
        $sector = (string) ($input['sector'] ?? 'general');
        $rawLang = (string) ($input['language'] ?? 'en');
        $language = in_array($rawLang, ['en', 'id'], true) ? $rawLang : 'en';
        $targetWords = max(350, min(4000, (int) ($input['target_words'] ?? 900)));
        $targets = $this->strategy->resolveWordTargets($funnel, $targetWords, (int) ($input['max_words'] ?? 0));
        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $defaultCategoryId = $input['category_id'] ?? BlogCategory::orderBy('sort_order')->value('id');
        $defaultAuthor = SiteProfile::first()?->full_name ?? 'Anggi Maulana';

        return DB::transaction(function () use ($input, $items, $funnel, $tone, $sector, $language, $targetWords, $targets, $baseUrl, $defaultCategoryId, $defaultAuthor, $userId): BlogBatch {
            $batch = BlogBatch::create([
                'source_mode' => (string) ($input['source_mode'] ?? 'ai_mix'),
                'funnel' => $funnel,
                'sector' => $sector,
                'tone' => $tone,
                'language' => $language,
                'target_words' => $targetWords,
                'cadence' => (string) ($input['cadence'] ?? 'daily'),
                'publish_time_wib' => (string) ($input['publish_time_wib'] ?? '08:30'),
                'start_date' => (string) ($input['start_date'] ?? 'auto'),
                'total_articles' => count($items),
                'completed_articles' => 0,
                'failed_articles' => 0,
                'status' => 'processing',
                'config_json' => [
                    'context_mode' => (string) ($input['context_mode'] ?? 'projects'),
                    'context_text' => (string) ($input['context_text'] ?? ''),
                    'crawl_url' => (string) ($input['crawl_url'] ?? ''),
                    'generate_image' => (bool) ($input['generate_image'] ?? true),
                ],
                'created_by' => $userId,
            ]);

            $reservedSlugs = [];
            foreach ($items as $idx => $item) {
                $title = Str::limit(trim((string) ($item['title'] ?? 'Untitled Engineering Article')), 160, '');
                $kw = Str::limit(trim((string) ($item['focus_keyword'] ?? $title)), 100, '');
                $itemFunnel = strtolower((string) ($item['funnel'] ?? $funnel));
                $slug = $this->reserveUniqueSlug((string) ($item['slug'] ?: $title), $reservedSlugs);
                $reservedSlugs[] = $slug;

                $schedRaw = trim((string) ($item['scheduled_at_iso'] ?? $item['scheduled_at_wib'] ?? ''));
                $scheduledUtc = $schedRaw !== ''
                    ? Carbon::parse($schedRaw, self::WIB_TZ)->utc()
                    : now()->addHours($idx + 1)->utc();

                BlogPost::create([
                    'batch_id' => $batch->id,
                    'batch_seq' => $idx + 1,
                    'category_id' => $defaultCategoryId,
                    'author_id' => $userId,
                    'author_name' => $defaultAuthor,
                    'funnel' => array_key_exists($itemFunnel, BlogStrategyService::FUNNEL_OPTIONS) ? $itemFunnel : $funnel,
                    'sector' => (string) ($item['sector'] ?? $sector),
                    'tone' => $tone,
                    'target_words' => $targetWords,
                    'target_min_words' => $targets['min_words'],
                    'target_max_words' => $targets['max_words'],
                    'title_en' => $title,
                    'title_id' => $title,
                    'slug' => $slug,
                    'focus_keyword_en' => $kw,
                    'focus_keyword_id' => $kw,
                    'canonical_url' => "{$baseUrl}/blog/{$slug}",
                    'status' => 'generating',
                    'scheduled_at' => $scheduledUtc,
                ]);

                BlogKeyword::whereRaw('LOWER(keyword) = ?', [mb_strtolower($kw)])->increment('used_count', 1, ['last_used_at' => now()]);
            }

            return $batch;
        });
    }

    /**
     * Publish due scheduled posts (scheduled_at <= NOW()) and trigger instant indexing + KB sync + Webhook.
     *
     * @return array<int, BlogPost>
     */
    public function publishDueScheduledPosts(int $limit = 5): array
    {
        $due = BlogPost::where('status', 'scheduled')
            ->whereNotNull('scheduled_at')
            ->where('scheduled_at', '<=', now())
            ->orderBy('scheduled_at')
            ->limit($limit)
            ->get();

        if ($due->isEmpty()) {
            return [];
        }

        $published = [];
        foreach ($due as $post) {
            $claimed = BlogPost::where('id', $post->id)
                ->where('status', 'scheduled')
                ->update([
                    'status' => 'published',
                    'published_at' => $post->published_at ?? now(),
                    'updated_at' => now(),
                ]);

            if ($claimed !== 1) {
                continue;
            }

            $fresh = $post->fresh();
            if (! $fresh) {
                continue;
            }

            $this->kbService->syncBlogPost($fresh, false);
            $this->indexer->pingPostSlug($fresh->slug);
            $fresh->update(['last_pinged_at' => now()]);
            $this->webhook->dispatchForPost($fresh, 'article.published');
            $published[] = $fresh;
        }

        if (! empty($published)) {
            $this->realtimeCache->bust('blog_auto_publish');
        }

        return $published;
    }

    public function reserveUniqueSlug(string $titleOrSlug, array $extraTaken = []): string
    {
        $base = Str::slug($titleOrSlug) ?: 'artikel';
        $slug = $base;
        $i = 1;
        while (in_array($slug, $extraTaken, true) || BlogPost::where('slug', $slug)->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }

    /**
     * @param  array<int, string>  $manualTopics
     * @return array<int, array<string, string>>
     */
    private function collectCandidates(string $sourceMode, string $sector, string $funnel, int $count, array $manualTopics): array
    {
        if ($sourceMode === 'manual_list') {
            $out = [];
            foreach (array_slice($manualTopics, 0, $count) as $line) {
                $clean = trim((string) $line);
                if ($clean === '') {
                    continue;
                }
                $out[] = [
                    'title' => $clean,
                    'focus_keyword' => Str::limit(mb_strtolower($clean), 80, ''),
                    'funnel' => $funnel,
                    'sector' => $sector,
                ];
            }

            return $out;
        }

        if ($sourceMode === 'gsc_keywords') {
            $opps = $this->gsc->listOpportunityKeywords($count);
            if (! empty($opps)) {
                return array_map(static fn (array $o): array => [
                    'title' => Str::title($o['keyword']).' — Complete Engineering Guide',
                    'focus_keyword' => $o['keyword'],
                    'funnel' => $funnel,
                    'sector' => $sector,
                ], $opps);
            }
        }

        // Pull unused keywords from Keyword Bank first
        $bankQuery = BlogKeyword::query()->orderBy('used_count')->orderByDesc('search_volume');
        if ($sourceMode === 'sector' && $sector !== 'general') {
            $bankQuery->where('sector', $sector);
        }
        $bank = $bankQuery->limit($count)->get();
        if ($bank->isNotEmpty()) {
            $mapped = $bank->map(static fn (BlogKeyword $bk): array => [
                'title' => Str::title($bk->keyword).' — Practical Architecture & Implementation',
                'focus_keyword' => $bk->keyword,
                'funnel' => $bk->funnel ?: $funnel,
                'sector' => $bk->sector ?: $sector,
            ])->all();
            if (count($mapped) >= $count) {
                return array_slice($mapped, 0, $count);
            }
        }

        $suggested = $this->strategy->suggestKeywords(
            $sourceMode === 'ai_mix' ? 'Production AI, RAG, MLOps & Fullstack Engineering' : $sector,
            $sector,
            $count
        );

        return array_map(static fn (array $s): array => [
            'title' => Str::title($s['keyword']),
            'focus_keyword' => $s['keyword'],
            'funnel' => $s['funnel'],
            'sector' => $s['sector'],
        ], $suggested);
    }

    /**
     * @return array{0: int, 1: int}
     */
    private function parseWibTime(string $timeStr): array
    {
        if (preg_match('/^(\d{1,2}):(\d{2})$/', trim($timeStr), $m)) {
            $h = max(0, min(23, (int) $m[1]));
            $min = max(0, min(59, (int) $m[2]));

            return [$h, $min];
        }

        return [8, 30];
    }
}
