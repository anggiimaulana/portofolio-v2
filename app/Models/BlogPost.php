<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BlogPost extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'tags' => 'array',
            'references_json' => 'array',
            'seo_checks' => 'array',
            'is_featured' => 'boolean',
            'noindex' => 'boolean',
            'published_at' => 'datetime',
            'scheduled_at' => 'datetime',
            'last_pinged_at' => 'datetime',
            'gsc_last_crawled_at' => 'datetime',
            'gsc_last_checked_at' => 'datetime',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(BlogCategory::class, 'category_id');
    }

    public function cover(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'cover_media_id');
    }

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(BlogBatch::class, 'batch_id');
    }
}
