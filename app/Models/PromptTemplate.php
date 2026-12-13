<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PromptTemplate extends Model
{
    protected $guarded = [];

    protected $casts = [
        'available_variables_json' => 'array',
        'config_json' => 'array',
        'is_active' => 'boolean',
    ];

    public function versions(): HasMany
    {
        return $this->hasMany(PromptTemplateVersion::class)->orderByDesc('version');
    }
}
