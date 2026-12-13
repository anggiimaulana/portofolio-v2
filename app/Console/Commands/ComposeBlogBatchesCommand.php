<?php

namespace App\Console\Commands;

use App\Services\Blog\BlogBatchComposerService;
use Illuminate\Console\Command;

class ComposeBlogBatchesCommand extends Command
{
    protected $signature = 'blog:compose-batches {--limit=3 : Maximum pending articles to compose per run}';

    protected $description = 'Compose pending generating blog batch articles using AI & SEO V2 retry loop';

    public function handle(BlogBatchComposerService $composer): int
    {
        $limit = max(1, min(10, (int) $this->option('limit')));
        $processed = 0;

        for ($i = 0; $i < $limit; $i++) {
            $post = $composer->composeNextPendingPost();
            if (! $post) {
                break;
            }
            $processed++;
            $this->info("Composed [{$post->status}] #{$post->id}: {$post->slug}");
        }

        if ($processed === 0) {
            $this->line('No pending generating blog posts.');
        }

        return self::SUCCESS;
    }
}
