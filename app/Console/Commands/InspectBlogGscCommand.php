<?php

namespace App\Console\Commands;

use App\Models\BlogPost;
use App\Services\Seo\GoogleSearchConsoleService;
use Illuminate\Console\Command;

class InspectBlogGscCommand extends Command
{
    protected $signature = 'blog:inspect-gsc {--limit=20 : Maximum published posts to inspect per run}';

    protected $description = 'Periodically inspect published blog posts via Google Search Console URL Inspection API';

    public function handle(GoogleSearchConsoleService $gsc): int
    {
        if (! $gsc->isConfigured()) {
            $this->line('GSC integration is not configured/enabled.');

            return self::SUCCESS;
        }

        $limit = max(1, min(25, (int) $this->option('limit')));
        $posts = BlogPost::where('status', 'published')
            ->whereIn('gsc_index_status', ['unchecked', 'pending', 'not_indexed'])
            ->orderByDesc('published_at')
            ->limit($limit)
            ->get();

        foreach ($posts as $post) {
            $res = $gsc->inspectPost($post);
            $this->info("Inspected {$post->slug}: ".($res['message'] ?? 'done'));
        }

        return self::SUCCESS;
    }
}
