<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_profiles', function (Blueprint $table) {
            $table->string('brand_subtitle_en', 80)->default('AI/ML & Fullstack')->after('brand_mark');
            $table->string('brand_subtitle_id', 80)->default('AI/ML & Fullstack')->after('brand_subtitle_en');
            $table->json('hero_photos_json')->nullable()->after('avatar_media_id');
            $table->unsignedInteger('hero_photo_interval_ms')->default(4500)->after('hero_photos_json');
            $table->boolean('show_hero_stats')->default(true)->after('hero_stats_json');
            $table->string('footer_note_en', 200)->nullable()->after('meta_defaults_json');
            $table->string('footer_note_id', 200)->nullable()->after('footer_note_en');
        });

        Schema::create('taxonomy_options', function (Blueprint $table) {
            $table->id();
            $table->string('group', 40)->index(); // skill_tier | cert_category | experience_type
            $table->string('slug', 80);
            $table->string('label_en', 100);
            $table->string('label_id', 100);
            $table->string('badge_variant', 24)->default('sky');
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['group', 'slug']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('taxonomy_options');

        Schema::table('site_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'brand_subtitle_en',
                'brand_subtitle_id',
                'hero_photos_json',
                'hero_photo_interval_ms',
                'show_hero_stats',
                'footer_note_en',
                'footer_note_id',
            ]);
        });
    }
};
