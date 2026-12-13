<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('blog_batches', function (Blueprint $table): void {
            $table->id();
            $table->string('source_mode', 32)->default('ai_mix');
            $table->string('funnel', 16)->default('tofu')->index();
            $table->string('sector', 48)->default('general');
            $table->string('tone', 32)->default('profesional');
            $table->string('language', 8)->default('en');
            $table->unsignedInteger('target_words')->default(900);
            $table->string('cadence', 24)->default('daily');
            $table->string('publish_time_wib', 10)->default('08:30');
            $table->string('start_date', 32)->default('auto');
            $table->unsignedSmallInteger('total_articles')->default(0);
            $table->unsignedSmallInteger('completed_articles')->default(0);
            $table->unsignedSmallInteger('failed_articles')->default(0);
            $table->string('status', 24)->default('pending')->index();
            $table->json('config_json')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::table('blog_posts', function (Blueprint $table): void {
            $table->foreignId('batch_id')->nullable()->after('id')->constrained('blog_batches')->nullOnDelete();
            $table->unsignedSmallInteger('batch_seq')->nullable()->after('batch_id');
            $table->string('funnel', 16)->nullable()->after('series_order')->index();
            $table->string('sector', 48)->nullable()->after('funnel');
            $table->string('tone', 32)->nullable()->after('sector');
            $table->unsignedInteger('target_words')->default(900)->after('tone');
            $table->unsignedInteger('target_min_words')->default(0)->after('target_words');
            $table->unsignedInteger('target_max_words')->default(0)->after('target_min_words');
            $table->unsignedTinyInteger('retry_count')->default(0)->after('scheduled_at');
            $table->text('generation_error')->nullable()->after('retry_count');
            $table->string('gsc_index_status', 32)->default('unchecked')->after('last_pinged_at')->index();
            $table->string('gsc_coverage_state', 120)->nullable()->after('gsc_index_status');
            $table->timestamp('gsc_last_crawled_at')->nullable()->after('gsc_coverage_state');
            $table->timestamp('gsc_last_checked_at')->nullable()->after('gsc_last_crawled_at');

            $table->index(['status', 'published_at', 'seo_score'], 'idx_blog_posts_pub_seo');
            $table->index(['status', 'scheduled_at'], 'idx_blog_posts_sched_due');
            $table->index(['status', 'created_at', 'batch_seq'], 'idx_blog_posts_gen_queue');
            $table->index(['status', 'gsc_index_status', 'published_at'], 'idx_blog_posts_gsc_queue');
        });

        Schema::create('blog_keywords', function (Blueprint $table): void {
            $table->id();
            $table->string('keyword', 160)->unique();
            $table->string('funnel', 16)->default('tofu')->index();
            $table->string('sector', 48)->default('general')->index();
            $table->string('source', 32)->default('manual')->index();
            $table->unsignedInteger('search_volume')->default(0);
            $table->string('competition', 24)->default('medium');
            $table->unsignedInteger('used_count')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });

        Schema::create('blog_keyword_imports', function (Blueprint $table): void {
            $table->id();
            $table->string('filename', 255);
            $table->unsignedInteger('total_rows')->default(0);
            $table->unsignedInteger('imported_rows')->default(0);
            $table->unsignedInteger('skipped_rows')->default(0);
            $table->json('errors_json')->nullable();
            $table->foreignId('imported_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('blog_crawl_logs', function (Blueprint $table): void {
            $table->id();
            $table->string('url', 500);
            $table->string('title', 255)->nullable();
            $table->string('language', 24)->nullable();
            $table->text('summary')->nullable();
            $table->json('meta_json')->nullable();
            $table->unsignedInteger('tokens_used')->default(0);
            $table->string('status', 24)->default('ok')->index();
            $table->text('error_message')->nullable();
            $table->foreignId('kb_source_id')->nullable()->constrained('kb_sources')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('blog_crawl_logs');
        Schema::dropIfExists('blog_keyword_imports');
        Schema::dropIfExists('blog_keywords');

        Schema::table('blog_posts', function (Blueprint $table): void {
            $table->dropIndex('idx_blog_posts_pub_seo');
            $table->dropIndex('idx_blog_posts_sched_due');
            $table->dropIndex('idx_blog_posts_gen_queue');
            $table->dropIndex('idx_blog_posts_gsc_queue');
            $table->dropConstrainedForeignId('batch_id');
            $table->dropColumn([
                'batch_seq',
                'funnel',
                'sector',
                'tone',
                'target_words',
                'target_min_words',
                'target_max_words',
                'retry_count',
                'generation_error',
                'gsc_index_status',
                'gsc_coverage_state',
                'gsc_last_crawled_at',
                'gsc_last_checked_at',
            ]);
        });

        Schema::dropIfExists('blog_batches');
    }
};
