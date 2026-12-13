<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('blog_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name_en', 80);
            $table->string('name_id', 80);
            $table->string('slug', 120)->unique();
            $table->text('description_en')->nullable();
            $table->text('description_id')->nullable();
            $table->string('meta_title_en', 70)->nullable();
            $table->string('meta_title_id', 70)->nullable();
            $table->string('meta_description_en', 180)->nullable();
            $table->string('meta_description_id', 180)->nullable();
            $table->string('canonical_url', 255)->nullable();
            $table->string('og_image', 500)->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('blog_posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained('blog_categories')->nullOnDelete();
            $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('author_name', 120)->nullable();
            $table->string('series_name', 120)->nullable()->index();
            $table->unsignedSmallInteger('series_order')->nullable();
            $table->string('title_en', 160);
            $table->string('title_id', 160);
            $table->string('slug', 180)->unique();
            $table->string('excerpt_en', 250)->nullable();
            $table->string('excerpt_id', 250)->nullable();
            $table->longText('content_en')->nullable();
            $table->longText('content_id')->nullable();
            $table->json('tags')->nullable();
            $table->foreignId('cover_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->string('cover_image_url', 500)->nullable();
            $table->string('status', 20)->default('draft')->index();
            $table->timestamp('published_at')->nullable()->index();
            $table->timestamp('scheduled_at')->nullable()->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->string('focus_keyword_en', 100)->nullable();
            $table->string('focus_keyword_id', 100)->nullable();
            $table->string('meta_title_en', 70)->nullable();
            $table->string('meta_title_id', 70)->nullable();
            $table->string('meta_description_en', 180)->nullable();
            $table->string('meta_description_id', 180)->nullable();
            $table->string('canonical_url', 255)->nullable();
            $table->string('og_image', 500)->nullable();
            $table->boolean('noindex')->default(false);
            $table->unsignedTinyInteger('seo_score')->default(0)->index();
            $table->json('seo_checks')->nullable();
            $table->unsignedInteger('word_count')->default(0);
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedInteger('claps_count')->default(0);
            $table->timestamp('last_pinged_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blog_posts');
        Schema::dropIfExists('blog_categories');
    }
};
