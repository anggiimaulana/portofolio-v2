<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Service extends Model
{
    protected $guarded = [];

    protected $casts = [
        'highlights_en' => 'array',
        'highlights_id' => 'array',
        'is_active' => 'boolean',
    ];
}
