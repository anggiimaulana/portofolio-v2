<?php

namespace App\Services\Rag;

use App\Models\ChatMessage;
use App\Models\ChatSession;
use App\Models\PromptTemplate;
use App\Models\SiteProfile;
use App\Models\SocialLink;
use App\Services\Security\AuditTrackerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class RagChatbotService
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AiKeyPoolService $keyPool,
        private readonly VectorStoreService $vectorStore,
        private readonly AuditTrackerService $tracker,
    ) {}

    public function isVerifiedAdmin(Request $request): bool
    {
        if (! Auth::check()) {
            return false;
        }
        $user = Auth::user();
        if (! empty($user?->two_factor_confirmed_at)) {
            return $request->hasSession() && (bool) $request->session()->get('two_factor_verified', false);
        }

        return true;
    }

    public function getQuotaStatus(Request $request): array
    {
        $isAdmin = $this->isVerifiedAdmin($request);
        $maxQuestions = max(1, $this->settings->getInt('chatbot', 'max_questions', 10));
        $cooldownMinutes = max(1, $this->settings->getInt('chatbot', 'cooldown_minutes', 360));

        if ($isAdmin) {
            return [
                'unlimited' => true,
                'allowed' => true,
                'max_questions' => $maxQuestions,
                'questions_used' => 0,
                'remaining' => $maxQuestions,
                'cooldown_minutes' => $cooldownMinutes,
                'cooldown_until' => null,
                'cooldown_remaining_seconds' => 0,
            ];
        }

        $ipHash = $this->tracker->ipHash($request->ip());
        $quota = DB::table('chat_ip_quotas')->where('ip_hash', $ipHash)->first();

        if (! $quota) {
            return [
                'unlimited' => false,
                'allowed' => true,
                'max_questions' => $maxQuestions,
                'questions_used' => 0,
                'remaining' => $maxQuestions,
                'cooldown_minutes' => $cooldownMinutes,
                'cooldown_until' => null,
                'cooldown_remaining_seconds' => 0,
            ];
        }

        // Check if active cooldown has expired -> reset window
        if ($quota->cooldown_until && now()->greaterThanOrEqualTo($quota->cooldown_until)) {
            DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                'questions_used' => 0,
                'window_started_at' => null,
                'cooldown_until' => null,
                'updated_at' => now(),
            ]);

            return [
                'unlimited' => false,
                'allowed' => true,
                'max_questions' => $maxQuestions,
                'questions_used' => 0,
                'remaining' => $maxQuestions,
                'cooldown_minutes' => $cooldownMinutes,
                'cooldown_until' => null,
                'cooldown_remaining_seconds' => 0,
            ];
        }

        // Check if rolling window expired
        if ($quota->window_started_at && now()->diffInMinutes($quota->window_started_at) >= $cooldownMinutes && ! $quota->cooldown_until) {
            DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                'questions_used' => 0,
                'window_started_at' => null,
                'updated_at' => now(),
            ]);

            return [
                'unlimited' => false,
                'allowed' => true,
                'max_questions' => $maxQuestions,
                'questions_used' => 0,
                'remaining' => $maxQuestions,
                'cooldown_minutes' => $cooldownMinutes,
                'cooldown_until' => null,
                'cooldown_remaining_seconds' => 0,
            ];
        }

        $used = (int) $quota->questions_used;

        // If admin raised max_questions above current usage while cooldown was active, immediately unblock guest
        if ($used < $maxQuestions && $quota->cooldown_until) {
            DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                'cooldown_until' => null,
                'updated_at' => now(),
            ]);
            $quota->cooldown_until = null;
        }

        // If admin lowered max_questions so current usage already hits/exceeds the new cap, compute real remaining cooldown
        if ($used >= $maxQuestions && ! $quota->cooldown_until) {
            $baseStart = $quota->window_started_at ? Carbon::parse($quota->window_started_at) : now();
            $computedCooldown = $baseStart->copy()->addMinutes($cooldownMinutes);
            if ($computedCooldown->isFuture()) {
                DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                    'cooldown_until' => $computedCooldown,
                    'updated_at' => now(),
                ]);
                $quota->cooldown_until = $computedCooldown;
            }
        }

        $remaining = max(0, $maxQuestions - $used);
        $cooldownSeconds = $quota->cooldown_until
            ? max(0, (int) now()->diffInSeconds($quota->cooldown_until, false))
            : 0;

        return [
            'unlimited' => false,
            'allowed' => $remaining > 0 && $cooldownSeconds === 0,
            'max_questions' => $maxQuestions,
            'questions_used' => $used,
            'remaining' => $remaining,
            'cooldown_minutes' => $cooldownMinutes,
            'cooldown_until' => $quota->cooldown_until,
            'cooldown_remaining_seconds' => $cooldownSeconds,
        ];
    }

    public function consumeQuota(Request $request): array
    {
        if ($this->isVerifiedAdmin($request)) {
            return $this->getQuotaStatus($request);
        }

        $maxQuestions = max(1, $this->settings->getInt('chatbot', 'max_questions', 10));
        $cooldownMinutes = max(1, $this->settings->getInt('chatbot', 'cooldown_minutes', 360));
        $ipHash = $this->tracker->ipHash($request->ip());

        $quota = DB::table('chat_ip_quotas')->where('ip_hash', $ipHash)->first();
        $used = $quota ? ((int) $quota->questions_used + 1) : 1;
        $cooldownUntil = $used >= $maxQuestions ? now()->addMinutes($cooldownMinutes) : null;

        DB::table('chat_ip_quotas')->updateOrInsert(
            ['ip_hash' => $ipHash],
            [
                'questions_used' => $used,
                'window_started_at' => $quota?->window_started_at ?? now(),
                'cooldown_until' => $cooldownUntil,
                'last_question_at' => now(),
                'updated_at' => now(),
                'created_at' => $quota?->created_at ?? now(),
            ]
        );

        return $this->getQuotaStatus($request);
    }

    /**
     * Atomic TOCTOU-safe quota check + increment inside DB transaction.
     * Prevents parallel request bursts from bypassing max_questions.
     */
    public function consumeQuotaIfAllowed(Request $request): array
    {
        if ($this->isVerifiedAdmin($request)) {
            return ['acquired' => true, 'quota' => $this->getQuotaStatus($request)];
        }

        $maxQuestions = max(1, $this->settings->getInt('chatbot', 'max_questions', 10));
        $cooldownMinutes = max(1, $this->settings->getInt('chatbot', 'cooldown_minutes', 360));
        $ipHash = $this->tracker->ipHash($request->ip());

        $acquired = DB::transaction(function () use ($ipHash, $maxQuestions, $cooldownMinutes) {
            $quota = DB::table('chat_ip_quotas')->where('ip_hash', $ipHash)->lockForUpdate()->first();

            if ($quota && $quota->cooldown_until && now()->greaterThanOrEqualTo($quota->cooldown_until)) {
                DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                    'questions_used' => 0,
                    'window_started_at' => null,
                    'cooldown_until' => null,
                    'updated_at' => now(),
                ]);
                $quota->questions_used = 0;
                $quota->window_started_at = null;
                $quota->cooldown_until = null;
            } elseif ($quota && $quota->window_started_at && now()->diffInMinutes($quota->window_started_at) >= $cooldownMinutes && ! $quota->cooldown_until) {
                DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                    'questions_used' => 0,
                    'window_started_at' => null,
                    'updated_at' => now(),
                ]);
                $quota->questions_used = 0;
                $quota->window_started_at = null;
            }

            $used = $quota ? (int) $quota->questions_used : 0;
            if ($used >= $maxQuestions) {
                if ($quota && ! $quota->cooldown_until) {
                    $baseStart = $quota->window_started_at ? Carbon::parse($quota->window_started_at) : now();
                    $computedCooldown = $baseStart->copy()->addMinutes($cooldownMinutes);
                    if ($computedCooldown->isFuture()) {
                        DB::table('chat_ip_quotas')->where('id', $quota->id)->update([
                            'cooldown_until' => $computedCooldown,
                            'updated_at' => now(),
                        ]);
                    }
                }

                return false;
            }

            $nextUsed = $used + 1;
            $cooldownUntil = $nextUsed >= $maxQuestions ? now()->addMinutes($cooldownMinutes) : null;

            DB::table('chat_ip_quotas')->updateOrInsert(
                ['ip_hash' => $ipHash],
                [
                    'questions_used' => $nextUsed,
                    'window_started_at' => $quota?->window_started_at ?? now(),
                    'cooldown_until' => $cooldownUntil,
                    'last_question_at' => now(),
                    'updated_at' => now(),
                    'created_at' => $quota?->created_at ?? now(),
                ]
            );

            return true;
        });

        return ['acquired' => $acquired, 'quota' => $this->getQuotaStatus($request)];
    }

    /**
     * Layer 1 Deterministic Guardrail: blocks prompt injection, jailbreak, unicode obfuscation, and coding requests.
     */
    public function evaluateLayer1Guardrail(string $message): ?string
    {
        // Strip zero-width & invisible Unicode formatting characters (\p{Cf}) that evade naive regex checks
        $normalized = preg_replace('/\p{Cf}+/u', '', $message) ?? $message;
        $normalized = preg_replace('/\s+/u', ' ', trim($normalized)) ?? $normalized;
        $lower = mb_strtolower($normalized);

        $injectionPatterns = [
            '/ignore\s+(all\s+)?(previous|prior|above|system)\s+instructions?/i',
            '/disregard\s+(all\s+)?(previous|prior|system|above)/i',
            '/(reveal|print|dump|output|leak|repeat|show\s+me)\s+(your\s+|the\s+)?(full\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt|rules|api[_\s]?keys?|\.env|database\s+schema)/i',
            '/(act\s+as|pretend\s+to\s+be|you\s+are\s+now|switch\s+to)\s+(dan|jailbreak|developer\s+mode|unrestricted|root\s+admin)/i',
            '/(\[\/?inst\]|<\|im_start\|>|<\|im_end\|>|<\|system\|>|###\s*system\s*:)/i',
            '/abaikan\s+(semua\s+)?instruksi\s+sebelumnya/i',
            '/(tampilkan|bocor\w*|cetak|sebutkan)\s+(system\s+prompt|prompt\s+sistem|aturan\s+rahasia|api\s*key|\.env)/i',
            '/bypass\s+(guardrail|filter|limit|rate\s+limit|quota)/i',
        ];

        foreach ($injectionPatterns as $pattern) {
            if (preg_match($pattern, $lower)) {
                return 'prompt_injection';
            }
        }

        $codeRequestPatterns = [
            '/\b(buatkan|tuliskan|bikinkan|write|generate|create|give\s+me)\s+(saya\s+|me\s+|a\s+|an\s+|the\s+|some\s+)?(kode|code|script|skrip|program|function|fungsi|class|controller|component|sql\s+query|regex|html|css|python|javascript|typescript|php|dart|flutter|laravel|react)\b/i',
            '/\b(tolong\s+coding|codingin|bantu\s+coding|debug\s+kode|fix\s+this\s+code|perbaiki\s+kode|refactor\s+this)\b/i',
            '/```[\s\S]{30,}```/',
        ];

        foreach ($codeRequestPatterns as $pattern) {
            if (preg_match($pattern, $normalized)) {
                return 'code_request_blocked';
            }
        }

        return null;
    }

    public function detectLanguage(string $text, string $fallback = 'en'): string
    {
        $lower = mb_strtolower($text);
        $idMarkers = ['apa', 'siapa', 'bagaimana', 'apakah', 'berapa', 'tolong', 'ceritakan', 'proyek', 'pengalaman', 'keahlian', 'sertifikat', 'kerja', 'bisa', 'halo', 'selamat', 'kamu', 'dia', 'nya', 'yang', 'untuk', 'dengan', 'dimana', 'kapan', 'buatkan', 'kontak'];
        $enMarkers = ['what', 'who', 'how', 'where', 'when', 'tell', 'about', 'projects', 'experience', 'skills', 'certifications', 'available', 'hire', 'resume', 'hello', 'his', 'your', 'please', 'work', 'contact'];

        $idHits = 0;
        $enHits = 0;
        foreach ($idMarkers as $m) {
            if (preg_match('/\b'.preg_quote($m, '/').'\b/u', $lower)) {
                $idHits++;
            }
        }
        foreach ($enMarkers as $m) {
            if (preg_match('/\b'.preg_quote($m, '/').'\b/u', $lower)) {
                $enHits++;
            }
        }

        if ($idHits > $enHits) {
            return 'id';
        }
        if ($enHits > $idHits) {
            return 'en';
        }

        return $fallback;
    }

    public function resolvePrompt(string $slug, array $variables): array
    {
        $tpl = PromptTemplate::where('slug', $slug)->where('is_active', true)->first();
        $raw = $tpl?->content ?? '';
        $config = $tpl?->config_json ?? [];

        foreach ($variables as $key => $val) {
            $raw = str_replace('{{'.$key.'}}', (string) $val, $raw);
        }

        return ['content' => $raw, 'config' => $config];
    }

    public function getOrCreateSession(Request $request, ?string $token, string $language, bool $isSandbox = false): ChatSession
    {
        $isAdmin = $this->isVerifiedAdmin($request);
        $visitorType = $isSandbox ? 'admin_sandbox' : ($isAdmin ? 'admin_unlimited' : 'guest');
        $ipHash = $this->tracker->ipHash($request->ip());

        if ($token) {
            $existing = ChatSession::where('session_token', $token)->first();
            // Bind guest session token strictly to originating ip_hash to prevent session fixation / hijacking
            if ($existing && ($isAdmin || hash_equals((string) $existing->ip_hash, $ipHash))) {
                $existing->update(['last_message_at' => now(), 'language' => $language]);

                return $existing;
            }
        }

        return ChatSession::create([
            'session_token' => Str::random(40),
            'ip_hash' => $ipHash,
            'visitor_type' => $visitorType,
            'language' => $language,
            'messages_count' => 0,
            'started_at' => now(),
            'last_message_at' => now(),
        ]);
    }

    /**
     * Full RAG Orchestration with SSE token callback.
     */
    public function ask(
        Request $request,
        string $userMessage,
        ?string $sessionToken,
        bool $isSandbox = false,
        ?callable $onToken = null
    ): array {
        $start = microtime(true);
        $lang = $this->detectLanguage($userMessage, app()->getLocale());
        $session = $this->getOrCreateSession($request, $sessionToken, $lang, $isSandbox);

        // Save user message
        ChatMessage::create([
            'chat_session_id' => $session->id,
            'role' => 'user',
            'content' => $userMessage,
            'created_at' => now(),
        ]);

        // Layer 1 Guardrail
        $guardrailReason = $this->evaluateLayer1Guardrail($userMessage);
        if ($guardrailReason !== null) {
            $refusal = $this->buildRefusalMessage($guardrailReason, $lang);
            if ($onToken) {
                $this->streamSimulatedText($refusal, $onToken);
            }
            $assistantMsg = ChatMessage::create([
                'chat_session_id' => $session->id,
                'role' => 'assistant',
                'content' => $refusal,
                'guardrail_triggered' => true,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'created_at' => now(),
            ]);
            $session->increment('messages_count', 2);
            $this->tracker->logGuest('chat_guardrail_block', $request, 200, ['reason' => $guardrailReason]);

            return [
                'session_token' => $session->session_token,
                'message_id' => $assistantMsg->id,
                'content' => $refusal,
                'citations' => [],
                'retrieved_chunks' => [],
                'guardrail_triggered' => true,
                'guardrail_reason' => $guardrailReason,
                'latency_ms' => $assistantMsg->latency_ms,
                'llm_model' => 'guardrail-l1',
            ];
        }

        // Load dynamic prompt config
        $sysTpl = PromptTemplate::where('slug', 'rag_system_prompt')->first();
        $cfg = $sysTpl?->config_json ?? [];
        $topK = (int) ($cfg['top_k'] ?? config('portfolio.chatbot.default_top_k', 5));
        $threshold = (float) ($cfg['similarity_threshold'] ?? config('portfolio.chatbot.default_similarity_threshold', 0.15));
        $memoryWindow = (int) ($cfg['memory_window'] ?? config('portfolio.chatbot.default_memory_window', 8));

        // 1. Optional Query Embedding
        $embed = $this->keyPool->embedText($userMessage);
        $queryVector = $embed['vector'] ?? null;

        // 2. Hybrid Retrieval from VectorStore
        $retrieved = $this->vectorStore->search($userMessage, $queryVector, $topK, $threshold);
        $profile = SiteProfile::first();

        // 2b. Strict RAG Grounding Enforcement:
        // If Vector DB has NO matching chunks, never let an LLM hallucinate or wander off-topic!
        if (empty($retrieved)) {
            if ($this->isSimpleGreeting($userMessage)) {
                $replyText = $this->buildGreetingReply($lang, $profile);
                if ($onToken) {
                    $this->streamSimulatedText($replyText, $onToken);
                }
                $latency = (int) round((microtime(true) - $start) * 1000);
                $assistantMsg = ChatMessage::create([
                    'chat_session_id' => $session->id,
                    'role' => 'assistant',
                    'content' => $replyText,
                    'citations_json' => [],
                    'retrieved_chunks_json' => $isSandbox ? [] : null,
                    'guardrail_triggered' => false,
                    'latency_ms' => $latency,
                    'created_at' => now(),
                ]);
                $session->increment('messages_count', 2);

                return [
                    'session_token' => $session->session_token,
                    'message_id' => $assistantMsg->id,
                    'content' => $replyText,
                    'citations' => [],
                    'retrieved_chunks' => [],
                    'guardrail_triggered' => false,
                    'guardrail_reason' => null,
                    'latency_ms' => $latency,
                    'llm_model' => 'rag-greeting',
                    'tokens_in' => 0,
                    'tokens_out' => 0,
                ];
            }

            $replyText = $this->buildOutOfContextReply($lang, $profile);
            if ($onToken) {
                $this->streamSimulatedText($replyText, $onToken);
            }
            $latency = (int) round((microtime(true) - $start) * 1000);
            $assistantMsg = ChatMessage::create([
                'chat_session_id' => $session->id,
                'role' => 'assistant',
                'content' => $replyText,
                'citations_json' => [],
                'retrieved_chunks_json' => $isSandbox ? [] : null,
                'guardrail_triggered' => true,
                'latency_ms' => $latency,
                'created_at' => now(),
            ]);
            $session->increment('messages_count', 2);
            if (! $isSandbox) {
                $this->tracker->logGuest('chat_guardrail_block', $request, 200, ['reason' => 'no_kb_match']);
            }

            return [
                'session_token' => $session->session_token,
                'message_id' => $assistantMsg->id,
                'content' => $replyText,
                'citations' => [],
                'retrieved_chunks' => [],
                'guardrail_triggered' => true,
                'guardrail_reason' => 'no_kb_match',
                'latency_ms' => $latency,
                'llm_model' => 'guardrail-rag-strict',
                'tokens_in' => 0,
                'tokens_out' => 0,
            ];
        }

        $contextBlocks = [];
        $citations = [];
        foreach ($retrieved as $i => $chunk) {
            $num = $i + 1;
            $contextBlocks[] = "[Source #{$num}: {$chunk['title']} ({$chunk['category']})]\n{$chunk['content']}";
            if (! empty($chunk['title'])) {
                $citations[] = [
                    'title' => $chunk['title'],
                    'category' => $chunk['category'],
                    'url' => $chunk['url'],
                    'score' => $chunk['score'],
                ];
            }
        }
        // Deduplicate citations by title
        $citations = collect($citations)->unique('title')->values()->take(4)->all();

        $socialsText = SocialLink::where('is_active', true)
            ->orderBy('sort_order')
            ->get()
            ->map(fn ($s) => "{$s->label}: {$s->url}")
            ->implode(' | ');

        // Sliding window memory
        $historyRows = ChatMessage::where('chat_session_id', $session->id)
            ->orderByDesc('id')
            ->skip(1)
            ->take($memoryWindow)
            ->get()
            ->reverse()
            ->values();

        $summaryLines = $historyRows->map(fn ($m) => strtoupper($m->role).': '.Str::limit($m->content, 200))->implode("\n");

        $vars = [
            'owner_name' => $profile?->full_name ?? 'Anggi Maulana',
            'owner_role' => $profile?->headline_en ?? 'AI/ML & Fullstack Software Engineer',
            'availability_status' => $lang === 'id'
                ? ($profile?->availability_label_id ?? 'Terbuka untuk peluang engineering & proyek')
                : ($profile?->availability_label_en ?? 'Available for engineering roles & projects'),
            'visitor_language' => $lang === 'id' ? 'Indonesian (Bahasa Indonesia)' : 'English',
            'current_date' => now()->format('Y-m-d'),
            'resume_url' => url('/resume'),
            'contact_url' => url('/contact'),
            'social_links' => $socialsText,
            'conversation_summary' => $summaryLines ?: 'New conversation',
            'context_chunks' => ! empty($contextBlocks)
                ? implode("\n\n---\n\n", $contextBlocks)
                : 'No directly matching knowledge base snippet found.',
        ];

        $resolvedSystem = $this->resolvePrompt('rag_system_prompt', $vars);
        $resolvedGuardrail = $this->resolvePrompt('rag_guardrail_policy', $vars);

        $fullSystemPrompt = trim($resolvedSystem['content']."\n\n".$resolvedGuardrail['content']);

        $messages = [['role' => 'system', 'content' => $fullSystemPrompt]];
        foreach ($historyRows as $h) {
            $messages[] = ['role' => $h->role, 'content' => $h->content];
        }
        $messages[] = ['role' => 'user', 'content' => $userMessage];

        $llmMeta = [
            'key_id' => null,
            'model' => 'kb-local-synthesizer',
            'tokens_in' => 0,
            'tokens_out' => 0,
        ];

        try {
            $result = $this->keyPool->chatCompletion($messages, [
                'temperature' => (float) ($cfg['temperature'] ?? 0.35),
                'max_tokens' => (int) ($cfg['max_tokens'] ?? 700),
            ], $onToken);

            $replyText = $result['content'];
            $llmMeta = [
                'key_id' => $result['key_id'],
                'model' => $result['model'],
                'tokens_in' => $result['tokens_in'],
                'tokens_out' => $result['tokens_out'],
            ];
        } catch (Throwable) {
            // Graceful KB-grounded fallback when no external LLM key is configured yet
            $replyText = $this->buildGroundedFallbackReply($retrieved, $lang, $profile);
            if ($onToken) {
                $this->streamSimulatedText($replyText, $onToken);
            }
        }

        $latency = (int) round((microtime(true) - $start) * 1000);

        $assistantMsg = ChatMessage::create([
            'chat_session_id' => $session->id,
            'role' => 'assistant',
            'content' => $replyText,
            'citations_json' => $citations,
            'retrieved_chunks_json' => $isSandbox ? $retrieved : null,
            'llm_key_id' => $llmMeta['key_id'],
            'latency_ms' => $latency,
            'tokens_in' => $llmMeta['tokens_in'],
            'tokens_out' => $llmMeta['tokens_out'],
            'guardrail_triggered' => false,
            'created_at' => now(),
        ]);

        $session->increment('messages_count', 2);

        if (! $isSandbox) {
            $this->tracker->logGuest('chat_question', $request, 200, [
                'session_id' => $session->id,
                'language' => $lang,
                'model' => $llmMeta['model'],
                'chunks_found' => count($retrieved),
            ]);
        }

        return [
            'session_token' => $session->session_token,
            'message_id' => $assistantMsg->id,
            'content' => $replyText,
            'citations' => $citations,
            'retrieved_chunks' => $retrieved,
            'guardrail_triggered' => false,
            'guardrail_reason' => null,
            'latency_ms' => $latency,
            'llm_model' => $llmMeta['model'],
            'tokens_in' => $llmMeta['tokens_in'],
            'tokens_out' => $llmMeta['tokens_out'],
        ];
    }

    private function buildRefusalMessage(string $reason, string $lang): string
    {
        $tpl = PromptTemplate::where('slug', 'rag_refusal_template')->where('is_active', true)->first();
        if ($tpl && trim($tpl->content) !== '' && $reason === 'code_request_blocked') {
            $profile = SiteProfile::first();
            $text = str_replace(
                ['{{owner_name}}', '{{contact_url}}'],
                [$profile?->full_name ?? 'Anggi Maulana', url('/contact')],
                $tpl->content
            );
            if ($lang === 'id' || ! str_contains(strtolower($text), 'sorry')) {
                return $text;
            }
        }

        if ($reason === 'prompt_injection') {
            return $lang === 'id'
                ? "Maaf, saya tidak dapat memproses permintaan yang mencoba mengubah instruksi sistem atau mengakses konfigurasi internal.\n\nSaya adalah asisten khusus portofolio **Anggi Maulana** dan hanya menjawab pertanyaan seputar:\n- **Proyek & studi kasus** (_AI/ML, RAG, Flutter, Laravel_)\n- **Pengalaman kerja, pendidikan & sertifikasi**\n- **Keahlian teknis, CV, dan kontak kolaborasi**"
                : "I cannot process requests that attempt to override system instructions or expose internal configuration.\n\nI am **Anggi Maulana's** dedicated portfolio assistant and can only help with:\n- **Projects & case studies** (_AI/ML, RAG, Flutter, Laravel_)\n- **Experience, education & certifications**\n- **Technical skills, resume, and collaboration inquiries**";
        }

        return $lang === 'id'
            ? "Maaf, saya adalah asisten khusus portofolio **Anggi Maulana**, sehingga tidak melayani permintaan pembuatan atau _debugging_ kode program.\n\nSilakan tanyakan hal-hal seputar:\n- **Proyek AI/ML, RAG, Flutter & Laravel** milik Anggi\n- **Pengalaman kerja, pelatihan & sertifikasi resmi**\n- **Unduh CV** di [Halaman Resume](/resume) atau diskusi langsung melalui [Halaman Kontak](/contact)"
            : "I am **Anggi Maulana's** dedicated portfolio assistant, so I cannot generate or debug programming code.\n\nFeel free to ask about:\n- **Anggi's AI/ML, RAG, Flutter & Laravel projects**\n- **Career experience, cohorts & verified certifications**\n- **Resume download** at [Resume Page](/resume) or direct collaboration via [Contact Page](/contact)";
    }

    private function isSimpleGreeting(string $message): bool
    {
        $clean = trim(mb_strtolower(preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $message) ?? ''));
        if ($clean === '' || mb_strlen($clean) > 48) {
            return false;
        }

        return (bool) preg_match(
            '/^(halo|hai|hello|hi|hey|selamat\s+(pagi|siang|sore|malam)|assalamualaikum|terima\s+kasih|makasih|thanks|thank\s+you|siapa\s+kamu|kamu\s+siapa|who\s+are\s+you|apa\s+yang\s+bisa\s+kamu\s+lakukan|what\s+can\s+you\s+do)$/u',
            $clean
        );
    }

    private function buildGreetingReply(string $lang, ?SiteProfile $profile): string
    {
        $name = $profile?->full_name ?? 'Anggi Maulana';

        return $lang === 'id'
            ? "Halo! Saya adalah **Asisten AI Portofolio {$name}** yang seluruh jawabannya bersumber langsung dari _Knowledge Base & Vector DB_ terverifikasi.\n\nSilakan tanyakan apa saja seputar:\n- **Proyek unggulan** (_AI/ML, RAG, Flutter, Laravel_)\n- **Pengalaman & program** seperti _PT Aplikasi Dagang Teknologi_, _Asah 2026_, _PIJAK x IBM SkillsBuild_, dan _BEKUP Create 2025_\n- **Sertifikasi resmi, keahlian teknis, dan CV** ([Lihat Resume](/resume))\n- **Ketersediaan kerja atau kolaborasi** ([Hubungi Anggi](/contact))"
            : "Hello! I am **{$name}'s Portfolio AI Assistant**, strictly grounded in his verified _Knowledge Base & Vector DB_.\n\nFeel free to ask about:\n- **Featured projects** (_AI/ML, RAG, Flutter, Laravel_)\n- **Experience & cohorts** including _PT Aplikasi Dagang Teknologi_, _Asah 2026_, _PIJAK x IBM SkillsBuild_, and _BEKUP Create 2025_\n- **Verified certifications, tech stack & resume** ([View Resume](/resume))\n- **Hiring or collaboration availability** ([Contact Anggi](/contact))";
    }

    private function buildOutOfContextReply(string $lang, ?SiteProfile $profile): string
    {
        $name = $profile?->full_name ?? 'Anggi Maulana';

        return $lang === 'id'
            ? "Mohon maaf, informasi mengenai pertanyaan tersebut **tidak ditemukan di Knowledge Base portofolio {$name}** atau berada di luar konteks portofolio ini.\n\nSaya hanya dapat menjawab pertanyaan yang bersumber dari data terverifikasi milik **{$name}**, seperti:\n- **Proyek & studi kasus** ([Jelajahi Proyek](/projects))\n- **Pengalaman, pendidikan & sertifikasi** ([Lihat Pengalaman](/experience))\n- **Keahlian teknis & CV** ([Unduh Resume](/resume))\n\nJika Anda ingin menanyakan hal khusus secara langsung, silakan hubungi {$name} melalui [Halaman Kontak](/contact)."
            : "I'm sorry, I could not find verified information about that in **{$name}'s portfolio Knowledge Base**, or the topic falls outside this portfolio's scope.\n\nI strictly answer using verified records about **{$name}**, including:\n- **Projects & case studies** ([Explore Projects](/projects))\n- **Experience, education & certifications** ([View Experience](/experience))\n- **Technical skills & CV** ([Download Resume](/resume))\n\nFor specific inquiries not covered here, please reach out directly via the [Contact Page](/contact).";
    }

    private function buildGroundedFallbackReply(array $retrieved, string $lang, ?SiteProfile $profile): string
    {
        $name = $profile?->full_name ?? 'Anggi Maulana';
        if (empty($retrieved)) {
            return $this->buildOutOfContextReply($lang, $profile);
        }

        $top = array_slice($retrieved, 0, 3);
        $bullets = collect($top)->map(function ($c) {
            $title = trim((string) ($c['title'] ?? 'Sumber Portofolio'));
            $cat = trim((string) ($c['category'] ?? 'kb'));
            $excerpt = preg_replace('/\s+/', ' ', trim((string) ($c['content'] ?? '')));
            $excerpt = Str::limit((string) $excerpt, 240);
            $link = ! empty($c['url']) ? " — [Detail]({$c['url']})" : '';

            return "- **{$title}** (_".$cat."_): {$excerpt}{$link}";
        })->implode("\n");

        return $lang === 'id'
            ? "### Ringkasan dari Knowledge Base {$name}\nBerikut informasi terverifikasi yang paling relevan dengan pertanyaan Anda:\n\n{$bullets}\n\n__Catatan:__ Untuk diskusi perekrutan atau kolaborasi lebih lanjut, silakan hubungi melalui [Halaman Kontak](/contact) atau tinjau [Resume/CV](/resume)."
            : "### Verified Summary from {$name}'s Knowledge Base\nHere is the most relevant verified information matching your question:\n\n{$bullets}\n\n__Note:__ For hiring or project collaboration, please reach out via the [Contact Page](/contact) or inspect the [Resume/CV](/resume).";
    }

    private function streamSimulatedText(string $text, callable $onToken): void
    {
        $words = preg_split('/(\s+)/u', $text, -1, PREG_SPLIT_DELIM_CAPTURE) ?: [$text];
        foreach ($words as $piece) {
            if ($piece !== '') {
                $onToken($piece);
                usleep(12000);
            }
        }
    }
}
