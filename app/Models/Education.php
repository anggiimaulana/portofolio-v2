<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Education extends Model
{
    protected $table = 'educations';

    protected $guarded = [];

    protected $casts = [
        'coursework_en' => 'array',
        'coursework_id' => 'array',
        'achievements_en' => 'array',
        'achievements_id' => 'array',
        'is_current' => 'boolean',
        'show_gpa' => 'boolean',
        'is_featured' => 'boolean',
        'started_at' => 'date',
        'ended_at' => 'date',
    ];

    public function logo(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'logo_media_id');
    }
}
