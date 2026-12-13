<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectCategory extends Model
{
    protected $guarded = [];

    protected $casts = ['is_active' => 'boolean'];

    /** Primary-category projects (used strictly for non-overlapping statistics & charts). */
    public function projects(): HasMany
    {
        return $this->hasMany(Project::class, 'category_id');
    }

    /** All projects tagged with this category (primary or secondary, used for filtering). */
    public function allProjects(): BelongsToMany
    {
        return $this->belongsToMany(Project::class, 'project_project_category', 'project_category_id', 'project_id')
            ->withPivot('sort_order');
    }
}
