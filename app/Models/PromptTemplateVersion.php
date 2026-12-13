<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PromptTemplateVersion extends Model
{
    public $timestamps = false;

    protected $guarded = [];

    protected $casts = ['config_json' => 'array', 'created_at' => 'datetime'];
}
