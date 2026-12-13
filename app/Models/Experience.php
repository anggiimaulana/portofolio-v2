<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Experience extends Model
{
    protected $guarded = [];

    protected $casts = [
        'achievements_en' => 'array',
        'achievements_id' => 'array',
        'is_current' => 'boolean',
        'is_featured' => 'boolean',
        'started_at' => 'date',
        'ended_at' => 'date',
    ];

    public function logo(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'logo_media_id');
    }

    public function skills(): BelongsToMany
    {
        return $this->belongsToMany(Skill::class, 'experience_skill');
    }
}
