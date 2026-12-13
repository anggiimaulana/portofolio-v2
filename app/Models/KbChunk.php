<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class KbChunk extends Model
{
    protected $guarded = [];

    protected $casts = ['metadata_json' => 'array'];

    public function source(): BelongsTo
    {
        return $this->belongsTo(KbSource::class, 'kb_source_id');
    }
}
