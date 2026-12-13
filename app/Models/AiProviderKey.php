<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiProviderKey extends Model
{
    protected $guarded = [];

    protected $hidden = ['api_key_encrypted'];

    protected $casts = [
        'is_active' => 'boolean',
        'cooldown_until' => 'datetime',
        'last_tested_at' => 'datetime',
    ];
}
