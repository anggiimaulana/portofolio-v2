<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('skills', 'show_on_homepage')) {
            Schema::table('skills', function (Blueprint $table) {
                $table->boolean('show_on_homepage')->default(false)->after('is_core');
            });

            // Backfill up to 12 top skills (preferring existing is_core skills, ordered by project count & sort_order)
            $topIds = DB::table('skills')
                ->leftJoin('project_skill', 'skills.id', '=', 'project_skill.skill_id')
                ->select('skills.id', 'skills.is_core', 'skills.sort_order', DB::raw('COUNT(project_skill.project_id) as proj_cnt'))
                ->groupBy('skills.id', 'skills.is_core', 'skills.sort_order')
                ->orderByDesc('skills.is_core')
                ->orderByDesc('proj_cnt')
                ->orderBy('skills.sort_order')
                ->limit(12)
                ->pluck('skills.id')
                ->all();

            if (! empty($topIds)) {
                DB::table('skills')->whereIn('id', $topIds)->update(['show_on_homepage' => true]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('skills', 'show_on_homepage')) {
            Schema::table('skills', function (Blueprint $table) {
                $table->dropColumn('show_on_homepage');
            });
        }
    }
};
