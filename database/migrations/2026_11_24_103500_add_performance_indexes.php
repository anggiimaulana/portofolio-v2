<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $addIndex = static function (string $table, array $columns, string $name): void {
            try {
                Schema::table($table, function (Blueprint $t) use ($columns, $name) {
                    $t->index($columns, $name);
                });
            } catch (Throwable) {
                // Index already exists on SQLite/MariaDB — safely skip
            }
        };

        $addIndex('projects', ['is_featured', 'sort_order', 'id'], 'idx_projects_featured_order');
        $addIndex('projects', ['status', 'category_id'], 'idx_projects_status_cat');
        $addIndex('projects', ['is_published', 'year'], 'idx_projects_pub_year');
        $addIndex('project_links', ['project_id', 'sort_order'], 'idx_project_links_proj_order');
        $addIndex('kb_sources', ['source_type', 'entity_type', 'entity_id'], 'idx_kb_sources_entity_lookup');
        $addIndex('kb_sources', ['status', 'is_active'], 'idx_kb_sources_status_active');
        $addIndex('kb_chunks', ['kb_source_id', 'index_version'], 'idx_kb_chunks_source_ver');
        $addIndex('media_assets', ['mime_type', 'id'], 'idx_media_assets_mime_id');
    }

    public function down(): void
    {
        $dropIndex = static function (string $table, string $name): void {
            try {
                Schema::table($table, function (Blueprint $t) use ($name) {
                    $t->dropIndex($name);
                });
            } catch (Throwable) {
            }
        };

        $dropIndex('projects', 'idx_projects_featured_order');
        $dropIndex('projects', 'idx_projects_status_cat');
        $dropIndex('projects', 'idx_projects_pub_year');
        $dropIndex('project_links', 'idx_project_links_proj_order');
        $dropIndex('kb_sources', 'idx_kb_sources_entity_lookup');
        $dropIndex('kb_sources', 'idx_kb_sources_status_active');
        $dropIndex('kb_chunks', 'idx_kb_chunks_source_ver');
        $dropIndex('media_assets', 'idx_media_assets_mime_id');
    }
};
