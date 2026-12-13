<?php

namespace App\Console\Commands;

use App\Services\Blog\BlogSchedulerService;
use Illuminate\Console\Command;

class PublishDueBlogPostsCommand extends Command
{
    protected $signature = 'blog:publish-due {--limit=5 : Maximum due scheduled posts to publish per run}';

    protected $description = 'Publish scheduled blog posts whose scheduled_at has arrived and trigger instant indexing';

    public function handle(BlogSchedulerService $scheduler): int
    {
        $limit = max(1, min(20, (int) $this->option('limit')));
        $published = $scheduler->publishDueScheduledPosts($limit);

        if (empty($published)) {
            $this->line('No scheduled blog posts due.');

            return self::SUCCESS;
        }

        foreach ($published as $post) {
            $this->info("Published due post #{$post->id}: {$post->slug}");
        }

        return self::SUCCESS;
    }
}
