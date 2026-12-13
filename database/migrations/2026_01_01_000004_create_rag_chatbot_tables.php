<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_provider_keys', function (Blueprint $table) {
            $table->id();
            $table->string('pool_type', 20)->index(); // embedding | llm
            $table->string('label', 120);
            $table->string('provider', 40)->default('openai');
            $table->string('base_url', 255);
            $table->string('model_name', 120);
            $table->text('api_key_encrypted');
            $table->unsignedSmallInteger('priority')->default(1)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamp('cooldown_until')->nullable()->index();
            $table->string('last_error_code', 32)->nullable();
            $table->string('last_error_message', 255)->nullable();
            $table->unsignedInteger('requests_count')->default(0);
            $table->unsignedInteger('errors_count')->default(0);
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_test_status', 20)->nullable();
            $table->unsignedInteger('last_test_latency_ms')->nullable();
            $table->timestamps();
        });

        Schema::create('kb_sources', function (Blueprint $table) {
            $table->id();
            $table->string('source_type', 24)->default('manual_text')->index(); // auto_cms | manual_markdown | manual_text | manual_pdf
            $table->string('entity_type', 120)->nullable()->index();
            $table->unsignedBigInteger('entity_id')->nullable()->index();
            $table->string('title', 180);
            $table->string('slug', 190)->unique();
            $table->string('category', 60)->default('General')->index();
            $table->string('public_url', 255)->nullable();
            $table->longText('raw_content')->nullable();
            $table->foreignId('media_asset_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->string('status', 20)->default('staging')->index(); // staging | training | trained | failed | disabled
            $table->unsignedInteger('version')->default(1);
            $table->unsignedInteger('chunks_count')->default(0);
            $table->timestamp('last_trained_at')->nullable();
            $table->text('last_error')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('kb_chunks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('kb_source_id')->constrained('kb_sources')->cascadeOnDelete();
            $table->unsignedInteger('chunk_index')->default(0);
            $table->longText('content');
            $table->unsignedInteger('token_estimate')->default(0);
            $table->json('metadata_json')->nullable();
            $table->longText('embedding_json')->nullable();
            $table->unsignedSmallInteger('embedding_dim')->default(0);
            $table->unsignedInteger('index_version')->default(1)->index();
            $table->timestamps();
        });

        if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            try {
                DB::statement('ALTER TABLE kb_chunks ADD FULLTEXT INDEX idx_kb_chunks_content (content)');
            } catch (Throwable) {
                // Ignore if engine does not support fulltext
            }
        }

        Schema::create('prompt_templates', function (Blueprint $table) {
            $table->id();
            $table->string('slug', 80)->unique();
            $table->string('name', 120);
            $table->longText('content');
            $table->json('available_variables_json')->nullable();
            $table->json('config_json')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->boolean('is_active')->default(true);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('prompt_template_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('prompt_template_id')->constrained('prompt_templates')->cascadeOnDelete();
            $table->unsignedInteger('version');
            $table->longText('content');
            $table->json('config_json')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('chat_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('session_token', 64)->unique();
            $table->string('ip_hash', 64)->index();
            $table->string('visitor_type', 24)->default('guest')->index(); // guest | admin_unlimited | admin_sandbox
            $table->string('language', 8)->default('en');
            $table->unsignedInteger('messages_count')->default(0);
            $table->timestamp('started_at')->useCurrent();
            $table->timestamp('last_message_at')->useCurrent()->index();
            $table->timestamps();
        });

        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('chat_session_id')->constrained('chat_sessions')->cascadeOnDelete();
            $table->string('role', 16)->index(); // user | assistant
            $table->longText('content');
            $table->json('citations_json')->nullable();
            $table->json('retrieved_chunks_json')->nullable();
            $table->foreignId('llm_key_id')->nullable()->constrained('ai_provider_keys')->nullOnDelete();
            $table->unsignedInteger('latency_ms')->default(0);
            $table->unsignedInteger('tokens_in')->default(0);
            $table->unsignedInteger('tokens_out')->default(0);
            $table->boolean('guardrail_triggered')->default(false)->index();
            $table->string('feedback', 12)->nullable()->index(); // up | down
            $table->string('feedback_reason', 255)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('chat_ip_quotas', function (Blueprint $table) {
            $table->id();
            $table->string('ip_hash', 64)->unique();
            $table->unsignedInteger('questions_used')->default(0);
            $table->timestamp('window_started_at')->nullable();
            $table->timestamp('cooldown_until')->nullable()->index();
            $table->timestamp('last_question_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chat_ip_quotas');
        Schema::dropIfExists('chat_messages');
        Schema::dropIfExists('chat_sessions');
        Schema::dropIfExists('prompt_template_versions');
        Schema::dropIfExists('prompt_templates');
        Schema::dropIfExists('kb_chunks');
        Schema::dropIfExists('kb_sources');
        Schema::dropIfExists('ai_provider_keys');
    }
};
