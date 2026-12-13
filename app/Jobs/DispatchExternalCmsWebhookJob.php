<?php

namespace App\Jobs;

use App\Models\BlogPost;
use App\Services\Blog\ExternalCmsWebhookService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use RuntimeException;

class DispatchExternalCmsWebhookJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    /**
     * Exponential retry backoff: 2m, 4m, 8m (120s, 240s, 480s).
     *
     * @var array<int, int>
     */
    public array $backoff = [120, 240, 480];

    public function __construct(
        public readonly int $blogPostId,
        public readonly string $event = 'article.published',
    ) {}

    public function handle(ExternalCmsWebhookService $webhook): void
    {
        if (! $webhook->isEnabled()) {
            return;
        }

        $post = BlogPost::with('category')->find($this->blogPostId);
        if (! $post) {
            return;
        }

        $result = $webhook->deliverNow($post, $this->event);
        if (! $result['ok']) {
            throw new RuntimeException('External CMS webhook failed: '.$result['message']);
        }
    }
}
