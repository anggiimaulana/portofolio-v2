<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BlogBatch extends Model
{
    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'config_json' => 'array',
        ];
    }

    public function posts(): HasMany
    {
        return $this->hasMany(BlogPost::class, 'batch_id')->orderBy('batch_seq');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
