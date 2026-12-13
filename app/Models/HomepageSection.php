<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class HomepageSection extends Model
{
    protected $guarded = [];

    protected $casts = [
        'is_visible' => 'boolean',
        'config_json' => 'array',
    ];
}
