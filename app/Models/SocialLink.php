<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SocialLink extends Model
{
    protected $guarded = [];

    protected $casts = [
        'show_in_hero' => 'boolean',
        'show_in_contact' => 'boolean',
        'show_in_footer' => 'boolean',
        'is_active' => 'boolean',
    ];
}
