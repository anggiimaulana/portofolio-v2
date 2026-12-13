<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BlogCrawlLog extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'meta_json' => 'array',
        ];
    }

    public function kbSource(): BelongsTo
    {
        return $this->belongsTo(KbSource::class, 'kb_source_id');
    }
}
