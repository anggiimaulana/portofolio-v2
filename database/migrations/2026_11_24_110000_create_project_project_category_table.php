<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('project_project_category')) {
            Schema::create('project_project_category', function (Blueprint $table) {
                $table->id();
                $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
                $table->foreignId('project_category_id')->constrained('project_categories')->cascadeOnDelete();
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->timestamps();

                $table->unique(['project_id', 'project_category_id'], 'uq_project_category_pivot');
                $table->index(['project_category_id', 'project_id'], 'idx_pivot_cat_project');
            });
        }

        // Non-destructively backfill all existing projects' primary category_id as sort_order = 0
        $existing = DB::table('projects')
            ->whereNotNull('category_id')
            ->get(['id', 'category_id']);

        $now = now();
        foreach ($existing as $row) {
            DB::table('project_project_category')->insertOrIgnore([
                'project_id' => $row->id,
                'project_category_id' => $row->category_id,
                'sort_order' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('project_project_category');
    }
};
