<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('project_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name_en', 80);
            $table->string('name_id', 80);
            $table->string('slug', 100)->unique();
            $table->text('description_en')->nullable();
            $table->text('description_id')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained('project_categories')->nullOnDelete();
            $table->string('title_en', 160);
            $table->string('title_id', 160);
            $table->string('slug', 180)->unique();
            $table->text('summary_en');
            $table->text('summary_id');
            $table->string('role_en', 120)->nullable();
            $table->string('role_id', 120)->nullable();
            $table->string('client_or_org', 140)->nullable();
            $table->string('team_size', 40)->nullable();
            $table->date('started_at')->nullable();
            $table->date('ended_at')->nullable();
            $table->unsignedSmallInteger('year')->default(2025)->index();
            $table->string('status', 24)->default('completed')->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->boolean('is_published')->default(true)->index();
            $table->foreignId('cover_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->text('problem_en')->nullable();
            $table->text('problem_id')->nullable();
            $table->text('architecture_en')->nullable();
            $table->text('architecture_id')->nullable();
            $table->text('challenges_en')->nullable();
            $table->text('challenges_id')->nullable();
            $table->json('impact_metrics_json')->nullable();
            $table->longText('body_en')->nullable();
            $table->longText('body_id')->nullable();
            $table->string('video_embed_url', 500)->nullable();
            $table->string('live_embed_url', 500)->nullable();
            $table->unsignedInteger('views_count')->default(0);
            $table->unsignedInteger('claps_count')->default(0);
            $table->string('meta_title_en', 70)->nullable();
            $table->string('meta_title_id', 70)->nullable();
            $table->string('meta_description_en', 180)->nullable();
            $table->string('meta_description_id', 180)->nullable();
            $table->string('og_image_url', 500)->nullable();
            $table->string('canonical_url', 255)->nullable();
            $table->boolean('noindex')->default(false);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
        });

        Schema::create('project_media', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('media_asset_id')->constrained('media_assets')->cascadeOnDelete();
            $table->string('caption_en', 200)->nullable();
            $table->string('caption_id', 200)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('project_links', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->string('type', 32)->default('github');
            $table->string('label', 80);
            $table->string('url', 500);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('skill_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name_en', 80);
            $table->string('name_id', 80);
            $table->string('slug', 100)->unique();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('skill_category_id')->nullable()->constrained('skill_categories')->nullOnDelete();
            $table->string('name', 80);
            $table->string('slug', 100)->unique();
            $table->string('icon_slug', 60)->nullable();
            $table->foreignId('icon_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->string('proficiency_tier', 24)->default('advanced')->index();
            $table->unsignedTinyInteger('proficiency_score')->default(80);
            $table->decimal('years_experience', 3, 1)->default(1.0);
            $table->boolean('is_core')->default(false)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('project_skill', function (Blueprint $table) {
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('skill_id')->constrained('skills')->cascadeOnDelete();
            $table->primary(['project_id', 'skill_id']);
        });

        Schema::create('experiences', function (Blueprint $table) {
            $table->id();
            $table->string('type', 32)->default('work')->index();
            $table->string('role_en', 160);
            $table->string('role_id', 160);
            $table->string('organization', 160);
            $table->string('location', 120)->nullable();
            $table->string('employment_mode', 24)->default('hybrid');
            $table->foreignId('logo_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->date('started_at');
            $table->date('ended_at')->nullable();
            $table->boolean('is_current')->default(false)->index();
            $table->text('summary_en')->nullable();
            $table->text('summary_id')->nullable();
            $table->json('achievements_en')->nullable();
            $table->json('achievements_id')->nullable();
            $table->string('proof_url', 500)->nullable();
            $table->boolean('is_featured')->default(false)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('experience_skill', function (Blueprint $table) {
            $table->foreignId('experience_id')->constrained('experiences')->cascadeOnDelete();
            $table->foreignId('skill_id')->constrained('skills')->cascadeOnDelete();
            $table->primary(['experience_id', 'skill_id']);
        });

        Schema::create('educations', function (Blueprint $table) {
            $table->id();
            $table->string('institution', 160);
            $table->string('degree_en', 120);
            $table->string('degree_id', 120);
            $table->string('field_en', 160);
            $table->string('field_id', 160);
            $table->string('location', 120)->nullable();
            $table->foreignId('logo_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->date('started_at');
            $table->date('ended_at')->nullable();
            $table->boolean('is_current')->default(false);
            $table->string('gpa', 20)->nullable();
            $table->boolean('show_gpa')->default(false);
            $table->json('coursework_en')->nullable();
            $table->json('coursework_id')->nullable();
            $table->json('achievements_en')->nullable();
            $table->json('achievements_id')->nullable();
            $table->string('project_url', 500)->nullable();
            $table->boolean('is_featured')->default(true);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('certifications', function (Blueprint $table) {
            $table->id();
            $table->string('title_en', 180);
            $table->string('title_id', 180);
            $table->string('slug', 190)->unique();
            $table->string('issuer', 140)->index();
            $table->string('category', 60)->default('AI/ML')->index();
            $table->string('credential_id', 120)->nullable();
            $table->string('credential_url', 500)->nullable();
            $table->date('issued_at')->nullable();
            $table->date('expires_at')->nullable();
            $table->foreignId('image_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->text('description_en')->nullable();
            $table->text('description_id')->nullable();
            $table->boolean('is_featured')->default(false)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('certification_skill', function (Blueprint $table) {
            $table->foreignId('certification_id')->constrained('certifications')->cascadeOnDelete();
            $table->foreignId('skill_id')->constrained('skills')->cascadeOnDelete();
            $table->primary(['certification_id', 'skill_id']);
        });

        Schema::create('resumes', function (Blueprint $table) {
            $table->id();
            $table->string('title_en', 140);
            $table->string('title_id', 140);
            $table->string('role_focus', 40)->default('general')->index();
            $table->string('language', 8)->default('en')->index();
            $table->string('version_label', 40)->default('v2.0');
            $table->foreignId('media_asset_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->boolean('is_primary')->default(false)->index();
            $table->boolean('is_public')->default(true)->index();
            $table->unsignedInteger('downloads_count')->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('testimonials', function (Blueprint $table) {
            $table->id();
            $table->string('author_name', 120);
            $table->string('author_role', 140);
            $table->string('author_company', 140)->nullable();
            $table->foreignId('avatar_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->text('quote_en');
            $table->text('quote_id');
            $table->string('linkedin_url', 500)->nullable();
            $table->boolean('is_featured')->default(true);
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('achievements', function (Blueprint $table) {
            $table->id();
            $table->string('title_en', 180);
            $table->string('title_id', 180);
            $table->string('issuer', 140);
            $table->date('achieved_at')->nullable();
            $table->string('category', 60)->default('Award');
            $table->text('description_en')->nullable();
            $table->text('description_id')->nullable();
            $table->string('proof_url', 500)->nullable();
            $table->foreignId('media_asset_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->boolean('is_featured')->default(true);
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('faq_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name_en', 80);
            $table->string('name_id', 80);
            $table->string('slug', 100)->unique();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('faqs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained('faq_categories')->nullOnDelete();
            $table->string('slug', 180)->unique();
            $table->string('question_en', 255);
            $table->string('question_id', 255);
            $table->text('answer_en');
            $table->text('answer_id');
            $table->unsignedInteger('helpful_yes')->default(0);
            $table->unsignedInteger('helpful_no')->default(0);
            $table->boolean('is_featured')->default(false)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('contact_messages', function (Blueprint $table) {
            $table->id();
            $table->string('topic', 40)->default('general')->index();
            $table->string('name', 120);
            $table->string('email', 160);
            $table->string('company', 140)->nullable();
            $table->string('budget_or_role', 140)->nullable();
            $table->text('message');
            $table->string('status', 20)->default('unread')->index();
            $table->text('admin_notes')->nullable();
            $table->string('ip_hash', 64)->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->timestamp('replied_at')->nullable();
            $table->timestamps();
        });

        Schema::create('analytics_events', function (Blueprint $table) {
            $table->id();
            $table->string('session_hash', 64)->index();
            $table->string('event_type', 32)->index();
            $table->string('entity_type', 48)->nullable()->index();
            $table->unsignedBigInteger('entity_id')->nullable()->index();
            $table->string('path', 255)->index();
            $table->string('referrer_domain', 120)->nullable();
            $table->string('device_type', 24)->default('desktop');
            $table->unsignedInteger('read_seconds')->default(0);
            $table->unsignedTinyInteger('max_scroll_pct')->default(0);
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_events');
        Schema::dropIfExists('contact_messages');
        Schema::dropIfExists('faqs');
        Schema::dropIfExists('faq_categories');
        Schema::dropIfExists('achievements');
        Schema::dropIfExists('testimonials');
        Schema::dropIfExists('resumes');
        Schema::dropIfExists('certification_skill');
        Schema::dropIfExists('certifications');
        Schema::dropIfExists('educations');
        Schema::dropIfExists('experience_skill');
        Schema::dropIfExists('experiences');
        Schema::dropIfExists('project_skill');
        Schema::dropIfExists('skills');
        Schema::dropIfExists('skill_categories');
        Schema::dropIfExists('project_links');
        Schema::dropIfExists('project_media');
        Schema::dropIfExists('projects');
        Schema::dropIfExists('project_categories');
    }
};
