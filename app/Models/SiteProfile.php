<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SiteProfile extends Model
{
    protected $guarded = [];

    protected $casts = [
        'hero_photos_json' => 'array',
        'hero_photo_interval_ms' => 'integer',
        'hero_stats_json' => 'array',
        'show_hero_stats' => 'boolean',
        'primary_cta_json' => 'array',
        'secondary_cta_json' => 'array',
        'meta_defaults_json' => 'array',
    ];

    public function avatar(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'avatar_media_id');
    }
}
