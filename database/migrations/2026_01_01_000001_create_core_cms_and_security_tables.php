<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('two_factor_secret')->nullable()->after('password');
            $table->text('two_factor_recovery_codes')->nullable()->after('two_factor_secret');
            $table->timestamp('two_factor_confirmed_at')->nullable()->after('two_factor_recovery_codes');
            $table->timestamp('last_login_at')->nullable()->after('two_factor_confirmed_at');
            $table->string('last_login_ip', 64)->nullable()->after('last_login_at');
            $table->unsignedSmallInteger('failed_login_attempts')->default(0)->after('last_login_ip');
            $table->timestamp('locked_until')->nullable()->after('failed_login_attempts');
        });

        Schema::create('media_assets', function (Blueprint $table) {
            $table->id();
            $table->string('disk', 24)->default('public');
            $table->string('folder', 80)->default('general')->index();
            $table->string('path', 255)->unique();
            $table->string('filename', 180);
            $table->string('original_name', 255);
            $table->string('mime_type', 120)->index();
            $table->string('extension', 20)->index();
            $table->unsignedBigInteger('size_bytes')->default(0);
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->string('alt_text_en', 255)->nullable();
            $table->string('alt_text_id', 255)->nullable();
            $table->string('visibility', 16)->default('public')->index();
            $table->string('checksum_sha256', 64)->nullable()->index();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('system_settings', function (Blueprint $table) {
            $table->id();
            $table->string('group', 48)->index();
            $table->string('key', 96);
            $table->longText('value')->nullable();
            $table->boolean('is_encrypted')->default(false);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['group', 'key']);
        });

        Schema::create('site_profiles', function (Blueprint $table) {
            $table->id();
            $table->string('full_name', 120);
            $table->string('brand_mark', 60)->default('ANGGI.DEV');
            $table->string('headline_en', 180);
            $table->string('headline_id', 180);
            $table->string('subheadline_en', 255);
            $table->string('subheadline_id', 255);
            $table->text('bio_en');
            $table->text('bio_id');
            $table->string('availability_status', 32)->default('available');
            $table->string('availability_label_en', 120)->default('Available for Engineering Roles & Projects');
            $table->string('availability_label_id', 120)->default('Terbuka untuk Peran Engineering & Proyek');
            $table->string('location', 120)->default('Indramayu, Indonesia');
            $table->string('email', 160)->nullable();
            $table->string('phone', 40)->nullable();
            $table->foreignId('avatar_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->json('hero_stats_json')->nullable();
            $table->json('primary_cta_json')->nullable();
            $table->json('secondary_cta_json')->nullable();
            $table->json('meta_defaults_json')->nullable();
            $table->timestamps();
        });

        Schema::create('homepage_sections', function (Blueprint $table) {
            $table->id();
            $table->string('section_key', 48)->unique();
            $table->string('eyebrow_en', 80)->nullable();
            $table->string('eyebrow_id', 80)->nullable();
            $table->string('title_en', 160);
            $table->string('title_id', 160);
            $table->text('subtitle_en')->nullable();
            $table->text('subtitle_id')->nullable();
            $table->boolean('is_visible')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0)->index();
            $table->unsignedSmallInteger('max_items')->default(3);
            $table->json('config_json')->nullable();
            $table->timestamps();
        });

        Schema::create('services', function (Blueprint $table) {
            $table->id();
            $table->string('title_en', 140);
            $table->string('title_id', 140);
            $table->text('description_en');
            $table->text('description_id');
            $table->string('icon_name', 60)->default('Code2');
            $table->json('highlights_en')->nullable();
            $table->json('highlights_id')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('social_links', function (Blueprint $table) {
            $table->id();
            $table->string('platform', 40)->unique();
            $table->string('label', 80);
            $table->string('handle', 120)->nullable();
            $table->string('url', 500);
            $table->string('icon_slug', 60);
            $table->text('wa_template_recruiter_en')->nullable();
            $table->text('wa_template_recruiter_id')->nullable();
            $table->text('wa_template_client_en')->nullable();
            $table->text('wa_template_client_id')->nullable();
            $table->boolean('show_in_hero')->default(true);
            $table->boolean('show_in_contact')->default(true);
            $table->boolean('show_in_footer')->default(true);
            $table->unsignedInteger('clicks_count')->default(0);
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('admin_audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 60)->index();
            $table->string('entity_type', 120)->nullable()->index();
            $table->string('entity_id', 64)->nullable();
            $table->string('summary', 255);
            $table->json('before_json')->nullable();
            $table->json('after_json')->nullable();
            $table->string('ip_address', 64)->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('guest_activity_logs', function (Blueprint $table) {
            $table->id();
            $table->string('session_hash', 64)->nullable()->index();
            $table->string('ip_hash', 64)->nullable()->index();
            $table->string('action', 60)->index();
            $table->string('path', 255)->index();
            $table->string('method', 10)->default('GET');
            $table->unsignedSmallInteger('status_code')->default(200)->index();
            $table->json('metadata_json')->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('error_logs', function (Blueprint $table) {
            $table->id();
            $table->string('reference_id', 32)->unique();
            $table->string('actor_type', 16)->default('guest')->index();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('ip_hash', 64)->nullable();
            $table->unsignedSmallInteger('status_code')->default(500)->index();
            $table->string('exception_class', 180)->nullable();
            $table->text('message');
            $table->longText('trace')->nullable();
            $table->string('path', 255)->nullable();
            $table->string('method', 10)->nullable();
            $table->json('payload_masked_json')->nullable();
            $table->boolean('is_resolved')->default(false)->index();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('error_logs');
        Schema::dropIfExists('guest_activity_logs');
        Schema::dropIfExists('admin_audit_logs');
        Schema::dropIfExists('social_links');
        Schema::dropIfExists('services');
        Schema::dropIfExists('homepage_sections');
        Schema::dropIfExists('site_profiles');
        Schema::dropIfExists('system_settings');
        Schema::dropIfExists('media_assets');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'two_factor_secret',
                'two_factor_recovery_codes',
                'two_factor_confirmed_at',
                'last_login_at',
                'last_login_ip',
                'failed_login_attempts',
                'locked_until',
            ]);
        });
    }
};
