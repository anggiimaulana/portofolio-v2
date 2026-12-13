<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AiProviderKey;
use App\Models\ChatMessage;
use App\Models\ChatSession;
use App\Models\KbSource;
use App\Models\PromptTemplate;
use App\Models\PromptTemplateVersion;
use App\Services\Media\MediaStorageService;
use App\Services\Rag\AiKeyPoolService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Rag\RagChatbotService;
use App\Services\Security\AuditTrackerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RagAdminController extends Controller
{
    public function __construct(
        private readonly KnowledgeBaseService $kbService,
        private readonly AiKeyPoolService $keyPool,
        private readonly RagChatbotService $chatbot,
        private readonly MediaStorageService $mediaService,
        private readonly AuditTrackerService $tracker,
        private readonly SystemSettingService $settings,
    ) {}

    // ===================== KNOWLEDGE BASE MANAGER =====================

    public function knowledgeBase(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $sourceType = trim((string) $request->query('source_type', ''));
        $status = trim((string) $request->query('status', ''));
        $category = trim((string) $request->query('category', ''));
        $sort = (string) $request->query('sort', 'latest');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = KbSource::withCount('chunks');
        if ($q !== '') {
            $query->where(fn ($s) => $s->where('title', 'like', "%{$q}%")->orWhere('category', 'like', "%{$q}%")->orWhere('raw_content', 'like', "%{$q}%"));
        }
        if ($sourceType !== '') {
            $query->where('source_type', $sourceType);
        }
        if ($status !== '') {
            $query->where('status', $status);
        }
        if ($category !== '') {
            $query->where('category', $category);
        }

        match ($sort) {
            'chunks' => $query->orderByDesc('chunks_count'),
            'az' => $query->orderBy('title'),
            default => $query->orderByRaw("CASE WHEN status = 'staging' THEN 0 ELSE 1 END")->orderByDesc('updated_at'),
        };

        return Inertia::render('Admin/Rag/KnowledgeBase', [
            'sources' => $query->paginate($perPage)->withQueryString(),
            'categories' => KbSource::distinct()->orderBy('category')->pluck('category'),
            'stats' => [
                'total' => KbSource::count(),
                'trained' => KbSource::where('status', 'trained')->count(),
                'staging' => KbSource::where('status', 'staging')->count(),
                'auto_cms' => KbSource::where('source_type', 'auto_cms')->count(),
                'manual' => KbSource::where('source_type', '!=', 'auto_cms')->count(),
                'total_chunks' => DB::table('kb_chunks')->count(),
                'vector_embedded' => DB::table('kb_chunks')->whereNotNull('embedding_json')->count(),
            ],
            'filters' => [
                'q' => $q,
                'source_type' => $sourceType,
                'status' => $status,
                'category' => $category,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'RAG Knowledge Base Manager', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function storeManualSource(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'category' => ['required', 'string', 'max:60'],
            'public_url' => ['nullable', 'string', 'max:255'],
            'raw_content' => ['required_without:document', 'nullable', 'string'],
            'document' => ['required_without:raw_content', 'nullable', 'file', 'mimes:md,txt,pdf', 'max:15360'],
        ]);

        $sourceType = 'manual_text';
        $mediaAssetId = null;
        $content = trim((string) ($validated['raw_content'] ?? ''));

        if ($request->hasFile('document')) {
            $file = $request->file('document');
            $ext = strtolower($file->getClientOriginalExtension());
            $sourceType = $ext === 'pdf' ? 'manual_pdf' : 'manual_markdown';
            $extracted = $this->kbService->extractTextFromUploadedFile($file->getRealPath(), $ext);
            if ($extracted !== '') {
                $content = $content !== '' ? $content."\n\n".$extracted : $extracted;
            }
            $asset = $this->mediaService->upload($file, 'knowledge-base', 'private', $validated['title'], $validated['title'], false);
            $mediaAssetId = $asset->id;
        }

        if ($content === '') {
            return back()->withErrors(['raw_content' => 'Konten dokumen kosong atau tidak dapat diekstrak.']);
        }

        // Default status is ALWAYS 'staging' (Siap Latih) per user spec!
        $source = KbSource::create([
            'source_type' => $sourceType,
            'title' => $validated['title'],
            'slug' => Str::slug($validated['title'].'-'.Str::random(5)),
            'category' => $validated['category'],
            'public_url' => $validated['public_url'] ?? null,
            'raw_content' => $content,
            'media_asset_id' => $mediaAssetId,
            'status' => 'staging',
            'is_active' => true,
        ]);

        $this->tracker->logAdmin('kb_create', "Added manual KB source (Staging): {$source->title}", 'KbSource', $source->id, null, null, $request);

        return back()->with('success', "Dokumen \"{$source->title}\" masuk ke Staging (Siap Latih). Klik tombol Latih untuk memasukkan ke Vector DB.");
    }

    public function trainSource(Request $request, KbSource $source): RedirectResponse|JsonResponse
    {
        $res = $this->kbService->trainSource($source);
        $this->tracker->logAdmin('kb_train', "Trained KB source {$source->title}: ".($res['ok'] ? 'OK' : 'FAILED'), 'KbSource', $source->id, null, $res, $request);

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json($res, $res['ok'] ? 200 : 422);
        }

        return back()->with($res['ok'] ? 'success' : 'error', $res['message']);
    }

    public function trainAllStaging(Request $request): RedirectResponse
    {
        $staging = KbSource::whereIn('status', ['staging', 'failed'])->where('is_active', true)->get();
        $okCount = 0;
        foreach ($staging as $src) {
            $res = $this->kbService->trainSource($src);
            if ($res['ok']) {
                $okCount++;
            }
        }
        $this->tracker->logAdmin('kb_train_batch', "Trained {$okCount}/{$staging->count()} staging KB sources", 'KbSource', null, null, null, $request);

        return back()->with('success', "Berhasil melatih {$okCount} dari {$staging->count()} dokumen staging.");
    }

    public function trainSelectedSources(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'source_ids' => ['required', 'array', 'min:1', 'max:100'],
            'source_ids.*' => ['integer', 'exists:kb_sources,id'],
        ]);

        $sources = KbSource::whereIn('id', $validated['source_ids'])->get();
        $okCount = 0;
        $failed = [];
        foreach ($sources as $src) {
            $res = $this->kbService->trainSource($src);
            if ($res['ok']) {
                $okCount++;
            } else {
                $failed[] = $src->title;
            }
        }

        $total = $sources->count();
        $this->tracker->logAdmin('kb_train_selected', "Trained {$okCount}/{$total} selected KB sources", 'KbSource', null, null, ['ids' => $validated['source_ids'], 'failed' => $failed], $request);

        $msg = $okCount === $total
            ? "Berhasil melatih {$okCount} dokumen terpilih ke Vector DB."
            : "Berhasil melatih {$okCount} dari {$total} dokumen terpilih. Gagal: ".implode(', ', array_slice($failed, 0, 3));

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['ok' => $okCount > 0, 'trained' => $okCount, 'total' => $total, 'message' => $msg], $okCount > 0 ? 200 : 422);
        }

        return back()->with($okCount > 0 ? 'success' : 'error', $msg);
    }

    public function deleteSelectedSources(Request $request): RedirectResponse|JsonResponse
    {
        $validated = $request->validate([
            'source_ids' => ['required', 'array', 'min:1', 'max:100'],
            'source_ids.*' => ['integer', 'exists:kb_sources,id'],
        ]);

        $count = KbSource::whereIn('id', $validated['source_ids'])->delete();
        $this->tracker->logAdmin('kb_delete_selected', "Deleted {$count} selected KB sources", 'KbSource', null, null, ['ids' => $validated['source_ids']], $request);

        $msg = "Berhasil menghapus {$count} sumber pengetahuan terpilih.";
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['ok' => true, 'deleted' => $count, 'message' => $msg]);
        }

        return back()->with('success', $msg);
    }

    public function syncCmsSources(Request $request): RedirectResponse
    {
        $res = $this->kbService->syncAllCmsSources();
        $this->tracker->logAdmin('kb_sync_cms', "Synced & trained {$res['synced_sources']} CMS Knowledge Base sources", 'KbSource', null, null, $res, $request);

        return back()->with('success', "Seluruh {$res['synced_sources']} sumber konten CMS berhasil disinkronkan & dilatih otomatis.");
    }

    public function sourceChunks(KbSource $source): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'source' => $source,
            'chunks' => $source->chunks()->where('index_version', $source->version)->get(['id', 'chunk_index', 'content', 'token_estimate', 'embedding_dim', 'metadata_json']),
        ]);
    }

    public function deleteSource(Request $request, KbSource $source): RedirectResponse
    {
        $title = $source->title;
        $source->delete();
        $this->tracker->logAdmin('kb_delete', "Deleted KB source: {$title}", 'KbSource', $source->id, null, null, $request);

        return back()->with('success', "Sumber pengetahuan \"{$title}\" berhasil dihapus.");
    }

    // ===================== DUAL API KEY POOL (EMBEDDING & LLM) =====================

    public function keys(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $poolType = trim((string) $request->query('pool_type', ''));
        $health = trim((string) $request->query('health', ''));
        $sort = (string) $request->query('sort', 'priority');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = AiProviderKey::query();
        if ($q !== '') {
            $query->where(fn ($s) => $s
                ->where('label', 'like', "%{$q}%")
                ->orWhere('provider', 'like', "%{$q}%")
                ->orWhere('model_name', 'like', "%{$q}%")
                ->orWhere('base_url', 'like', "%{$q}%"));
        }
        if (in_array($poolType, ['embedding', 'llm'], true)) {
            $query->where('pool_type', $poolType);
        }
        if ($health === 'active') {
            $query->where('is_active', true)->where(fn ($s) => $s->whereNull('cooldown_until')->orWhere('cooldown_until', '<=', now()));
        } elseif ($health === 'cooldown') {
            $query->whereNotNull('cooldown_until')->where('cooldown_until', '>', now());
        } elseif ($health === 'inactive') {
            $query->where('is_active', false);
        }

        match ($sort) {
            'requests' => $query->orderByDesc('requests_count')->orderBy('priority'),
            'errors' => $query->orderByDesc('errors_count')->orderBy('priority'),
            'latency' => $query->orderByRaw('CASE WHEN last_test_latency_ms IS NULL THEN 1 ELSE 0 END')->orderBy('last_test_latency_ms'),
            'az' => $query->orderBy('label'),
            default => $query->orderBy('pool_type')->orderBy('priority')->orderBy('id'),
        };

        $mapKey = function (AiProviderKey $k) {
            return [
                'id' => $k->id,
                'pool_type' => $k->pool_type,
                'label' => $k->label,
                'provider' => $k->provider,
                'base_url' => $k->base_url,
                'model_name' => $k->model_name,
                'api_key_masked' => SystemSettingService::maskSecret($this->keyPool->decryptKey($k)),
                'priority' => $k->priority,
                'is_active' => $k->is_active,
                'cooldown_until' => $k->cooldown_until?->toDateTimeString(),
                'in_cooldown' => $k->cooldown_until && now()->lessThan($k->cooldown_until),
                'last_error_code' => $k->last_error_code,
                'last_error_message' => $k->last_error_message,
                'requests_count' => $k->requests_count,
                'errors_count' => $k->errors_count,
                'last_tested_at' => $k->last_tested_at?->toDateTimeString(),
                'last_test_status' => $k->last_test_status,
                'last_test_latency_ms' => $k->last_test_latency_ms,
            ];
        };

        $paginator = $query->paginate($perPage)->withQueryString();
        $paginator->through($mapKey);

        return Inertia::render('Admin/Rag/Keys', [
            'keys' => $paginator,
            'summary' => [
                'total' => AiProviderKey::count(),
                'llm' => AiProviderKey::where('pool_type', 'llm')->count(),
                'embedding' => AiProviderKey::where('pool_type', 'embedding')->count(),
                'cooldown' => AiProviderKey::whereNotNull('cooldown_until')->where('cooldown_until', '>', now())->count(),
            ],
            'filters' => [
                'q' => $q,
                'pool_type' => $poolType,
                'health' => $health,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'AI API Key Pools & Failover', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function saveKey(Request $request, ?AiProviderKey $key = null): RedirectResponse
    {
        $validated = $request->validate([
            'pool_type' => ['required', 'in:embedding,llm'],
            'label' => ['required', 'string', 'max:120'],
            'provider' => ['required', 'string', 'max:40'],
            'base_url' => ['required', 'url', 'max:255'],
            'model_name' => ['required', 'string', 'max:120'],
            'api_key' => [$key ? 'nullable' : 'required', 'string', 'max:500'],
            'priority' => ['required', 'integer', 'min:1', 'max:99'],
            'is_active' => ['boolean'],
        ]);

        $data = [
            'pool_type' => $validated['pool_type'],
            'label' => $validated['label'],
            'provider' => $validated['provider'],
            'base_url' => rtrim($validated['base_url'], '/'),
            'model_name' => $validated['model_name'],
            'priority' => $validated['priority'],
            'is_active' => (bool) ($validated['is_active'] ?? true),
        ];

        if (! empty($validated['api_key']) && ! str_contains($validated['api_key'], '****')) {
            $data['api_key_encrypted'] = Crypt::encryptString($validated['api_key']);
        }

        $item = $key ? tap($key)->update($data) : AiProviderKey::create($data);
        $this->tracker->logAdmin($key ? 'update' : 'create', "Saved {$item->pool_type} API key: {$item->label} (priority #{$item->priority})", 'AiProviderKey', $item->id, null, null, $request);

        return back()->with('success', "API Key {$item->label} berhasil disimpan dengan enkripsi AES-256.");
    }

    public function testKey(Request $request, AiProviderKey $key): JsonResponse
    {
        $res = $this->keyPool->testSingleKey($key);
        $this->tracker->logAdmin('test_connection', "Tested {$key->pool_type} key {$key->label}: ".($res['ok'] ? 'OK' : 'FAILED'), 'AiProviderKey', $key->id, null, $res, $request);

        return response()->json($res, $res['ok'] ? 200 : 422);
    }

    public function testDraftKey(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pool_type' => ['required', 'in:embedding,llm'],
            'base_url' => ['required', 'url', 'max:255'],
            'model_name' => ['required', 'string', 'max:120'],
            'api_key' => ['nullable', 'string', 'max:500'],
            'key_id' => ['nullable', 'integer', 'exists:ai_provider_keys,id'],
        ]);

        $rawKey = trim((string) ($validated['api_key'] ?? ''));
        if (($rawKey === '' || str_contains($rawKey, '****')) && ! empty($validated['key_id'])) {
            $existing = AiProviderKey::find((int) $validated['key_id']);
            if ($existing) {
                $rawKey = $this->keyPool->decryptKey($existing);
            }
        }

        if ($rawKey === '') {
            return response()->json([
                'ok' => false,
                'latency_ms' => 0,
                'message' => 'API Key wajib diisi sebelum menguji koneksi.',
            ], 422);
        }

        $res = $this->keyPool->testRawCredentials(
            $validated['pool_type'],
            $validated['base_url'],
            $validated['model_name'],
            $rawKey
        );

        $this->tracker->logAdmin('test_connection', "Tested draft {$validated['pool_type']} credential ({$validated['model_name']}): ".($res['ok'] ? 'OK' : 'FAILED'), 'AiProviderKey', $validated['key_id'] ?? null, null, $res, $request);

        return response()->json($res, $res['ok'] ? 200 : 422);
    }

    public function testAllKeys(Request $request): JsonResponse
    {
        $poolType = (string) $request->input('pool_type', 'all');
        $filter = in_array($poolType, ['llm', 'embedding'], true) ? $poolType : null;

        $res = $this->keyPool->testAllKeysConcurrent($filter);
        $this->tracker->logAdmin('test_connection', "Batch concurrent test ({$poolType}): {$res['passed']}/{$res['total']} OK", 'AiProviderKey', null, null, ['passed' => $res['passed'], 'total' => $res['total']], $request);

        return response()->json($res, $res['total'] > 0 ? 200 : 422);
    }

    public function resetKeyCooldown(AiProviderKey $key): RedirectResponse
    {
        $key->update(['cooldown_until' => null, 'last_error_code' => null, 'last_error_message' => null]);

        return back()->with('success', "Cooldown untuk {$key->label} berhasil direset.");
    }

    public function deleteKey(Request $request, AiProviderKey $key): RedirectResponse
    {
        $label = $key->label;
        $key->delete();
        $this->tracker->logAdmin('delete', "Deleted AI key: {$label}", 'AiProviderKey', $key->id, null, null, $request);

        return back()->with('success', "API Key {$label} berhasil dihapus.");
    }

    // ===================== DYNAMIC PROMPT ENGINEERING STUDIO =====================

    public function prompts(): Response
    {
        return Inertia::render('Admin/Rag/Prompts', [
            'templates' => PromptTemplate::with('versions')->orderBy('id')->get(),
            'seo' => ['title' => 'Dynamic Prompt Engineering Studio', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function updatePrompt(Request $request, PromptTemplate $template): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'content' => ['required', 'string'],
            'config_json' => ['nullable', 'array'],
            'is_active' => ['boolean'],
        ]);

        // Save snapshot before updating for 1-click rollback
        PromptTemplateVersion::create([
            'prompt_template_id' => $template->id,
            'version' => $template->version,
            'content' => $template->content,
            'config_json' => $template->config_json,
            'created_by' => Auth::id(),
            'created_at' => now(),
        ]);

        $template->update([
            'name' => $validated['name'],
            'content' => $validated['content'],
            'config_json' => $validated['config_json'] ?? $template->config_json,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'version' => $template->version + 1,
            'updated_by' => Auth::id(),
        ]);

        $this->tracker->logAdmin('update', "Updated Prompt Studio template {$template->slug} to v{$template->version}", 'PromptTemplate', $template->id, null, null, $request);

        return back()->with('success', "Prompt \"{$template->name}\" diperbarui realtime ke versi v{$template->version}.");
    }

    public function rollbackPrompt(Request $request, PromptTemplate $template, PromptTemplateVersion $version): RedirectResponse
    {
        if ($version->prompt_template_id !== $template->id) {
            abort(404);
        }

        $template->update([
            'content' => $version->content,
            'config_json' => $version->config_json ?? $template->config_json,
            'version' => $template->version + 1,
            'updated_by' => Auth::id(),
        ]);

        $this->tracker->logAdmin('update', "Rolled back prompt {$template->slug} to snapshot v{$version->version}", 'PromptTemplate', $template->id, null, null, $request);

        return back()->with('success', "Prompt dikembalikan ke snapshot v{$version->version}.");
    }

    // ===================== LIVE SANDBOX PLAYGROUND & FEEDBACK ANALYTICS =====================

    public function playground(): Response
    {
        $recentFeedback = ChatMessage::with('session')
            ->where('role', 'assistant')
            ->whereNotNull('feedback')
            ->orderByDesc('id')
            ->limit(25)
            ->get();

        $activeQuotas = DB::table('chat_ip_quotas')
            ->orderByDesc('last_question_at')
            ->limit(20)
            ->get();

        return Inertia::render('Admin/Rag/Playground', [
            'quotaConfig' => [
                'max_questions' => $this->settings->getInt('chatbot', 'max_questions', 10),
                'cooldown_minutes' => $this->settings->getInt('chatbot', 'cooldown_minutes', 360),
                'admin_unlimited' => true,
            ],
            'stats' => [
                'sessions' => ChatSession::count(),
                'questions' => ChatMessage::where('role', 'user')->count(),
                'guardrail_blocks' => ChatMessage::where('guardrail_triggered', true)->count(),
                'thumbs_up' => ChatMessage::where('feedback', 'up')->count(),
                'thumbs_down' => ChatMessage::where('feedback', 'down')->count(),
            ],
            'recentFeedback' => $recentFeedback,
            'activeQuotas' => $activeQuotas,
            'seo' => ['title' => 'RAG Chatbot Live Testing Sandbox', 'robots' => 'noindex, nofollow'],
        ]);
    }

    /**
     * Unlimited Admin Live Sandbox SSE Stream (returns full retrieved chunks, similarity scores, active key, & guardrail trace).
     */
    public function sandboxStream(Request $request): StreamedResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'min:1', 'max:2000'],
            'session_token' => ['nullable', 'string', 'max:64'],
        ]);

        $message = trim($validated['message']);
        $sessionToken = $validated['session_token'] ?? null;

        return response()->stream(function () use ($request, $message, $sessionToken) {
            $emit = static function (string $event, array $payload): void {
                echo "event: {$event}\n";
                echo 'data: '.json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            };

            $result = $this->chatbot->ask($request, $message, $sessionToken, true, function (string $token) use ($emit) {
                $emit('token', ['delta' => $token]);
            });

            $emit('done', [
                'session_token' => $result['session_token'],
                'message_id' => $result['message_id'],
                'citations' => $result['citations'],
                'retrieved_chunks' => $result['retrieved_chunks'],
                'guardrail_triggered' => $result['guardrail_triggered'],
                'guardrail_reason' => $result['guardrail_reason'] ?? null,
                'latency_ms' => $result['latency_ms'],
                'llm_model' => $result['llm_model'],
                'tokens_in' => $result['tokens_in'] ?? 0,
                'tokens_out' => $result['tokens_out'] ?? 0,
            ]);
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=UTF-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    public function clearIpQuota(int $id): RedirectResponse
    {
        DB::table('chat_ip_quotas')->where('id', $id)->delete();

        return back()->with('success', 'Kuota & cooldown IP tersebut berhasil direset.');
    }
}
