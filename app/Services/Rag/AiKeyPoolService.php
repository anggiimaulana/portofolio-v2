<?php

namespace App\Services\Rag;

use App\Models\AiProviderKey;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Settings\SystemSettingService;
use GuzzleHttp\Client;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class AiKeyPoolService
{
    public function __construct(
        private readonly AntiSsrfValidator $ssrf,
        private readonly SystemSettingService $settings,
    ) {}

    public function getEligibleKeys(string $poolType): Collection
    {
        return AiProviderKey::query()
            ->where('pool_type', $poolType)
            ->where('is_active', true)
            ->where(function ($q) {
                $q->whereNull('cooldown_until')->orWhere('cooldown_until', '<=', now());
            })
            ->orderBy('priority')
            ->orderBy('id')
            ->get();
    }

    public function decryptKey(AiProviderKey $key): string
    {
        return Crypt::decryptString($key->api_key_encrypted);
    }

    /**
     * Execute embedding call with ordered failover across the Embedding Key Pool.
     */
    public function embedText(string $text): ?array
    {
        $keys = $this->getEligibleKeys('embedding');
        if ($keys->isEmpty()) {
            return null;
        }

        $cooldownMinutes = max(1, $this->settings->getInt('chatbot', 'key_cooldown_minutes', 5));

        foreach ($keys as $key) {
            try {
                $endpoint = $this->ssrf->assertSafeUrl(rtrim($key->base_url, '/').'/embeddings');
                $apiKey = $this->decryptKey($key);

                $resp = Http::timeout(20)
                    ->withoutRedirecting()
                    ->withToken($apiKey)
                    ->acceptJson()
                    ->post($endpoint, [
                        'model' => $key->model_name,
                        'input' => Str::limit($text, 6000, ''),
                    ]);

                $key->increment('requests_count');

                if ($resp->successful()) {
                    $vector = $resp->json('data.0.embedding');
                    if (is_array($vector) && count($vector) > 0) {
                        return [
                            'vector' => array_map('floatval', $vector),
                            'key_id' => $key->id,
                            'model' => $key->model_name,
                        ];
                    }
                }

                $this->markKeyFailure($key, (string) $resp->status(), Str::limit($resp->body(), 200), $cooldownMinutes);
            } catch (Throwable $e) {
                $this->markKeyFailure($key, 'EXCEPTION', Str::limit($e->getMessage(), 200), $cooldownMinutes);
            }
        }

        return null;
    }

    /**
     * Execute LLM chat completion with ordered failover across the LLM Key Pool.
     * Supports streaming callback $onToken(string $token).
     */
    public function chatCompletion(
        array $messages,
        array $options = [],
        ?callable $onToken = null
    ): array {
        $keys = $this->getEligibleKeys('llm');
        if ($keys->isEmpty()) {
            throw new RuntimeException('NO_ACTIVE_LLM_KEYS');
        }

        $cooldownMinutes = max(1, $this->settings->getInt('chatbot', 'key_cooldown_minutes', 5));
        $lastError = 'No eligible LLM keys responded.';

        foreach ($keys as $key) {
            $start = microtime(true);
            try {
                $endpoint = $this->ssrf->assertSafeUrl(rtrim($key->base_url, '/').'/chat/completions');
                $apiKey = $this->decryptKey($key);
                $stream = $onToken !== null;

                $payload = [
                    'model' => $key->model_name,
                    'messages' => $messages,
                    'temperature' => (float) ($options['temperature'] ?? 0.35),
                    'max_tokens' => (int) ($options['max_tokens'] ?? 700),
                    'stream' => $stream,
                ];

                $key->increment('requests_count');

                if (! $stream) {
                    $resp = Http::timeout(35)->withoutRedirecting()->withToken($apiKey)->acceptJson()->post($endpoint, $payload);
                    if ($resp->successful()) {
                        $content = (string) ($resp->json('choices.0.message.content') ?? '');
                        $content = preg_replace('/<think>[\s\S]*?<\/think>/i', '', $content) ?? $content;

                        return [
                            'content' => trim($content),
                            'key_id' => $key->id,
                            'key_label' => $key->label,
                            'model' => $key->model_name,
                            'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                            'tokens_in' => (int) ($resp->json('usage.prompt_tokens') ?? 0),
                            'tokens_out' => (int) ($resp->json('usage.completion_tokens') ?? 0),
                        ];
                    }

                    $lastError = 'HTTP '.$resp->status();
                    $this->markKeyFailure($key, (string) $resp->status(), Str::limit($resp->body(), 200), $cooldownMinutes);

                    continue;
                }

                // True SSE Streaming from OpenAI-compatible upstream
                $client = new Client(['timeout' => 45, 'http_errors' => false]);
                $response = $client->post($endpoint, [
                    'headers' => [
                        'Authorization' => 'Bearer '.$apiKey,
                        'Accept' => 'text/event-stream',
                        'Content-Type' => 'application/json',
                    ],
                    'json' => $payload,
                    'stream' => true,
                ]);

                if ($response->getStatusCode() >= 400) {
                    $errBody = (string) $response->getBody()->read(300);
                    $lastError = 'HTTP '.$response->getStatusCode();
                    $this->markKeyFailure($key, (string) $response->getStatusCode(), $errBody, $cooldownMinutes);

                    continue;
                }

                $body = $response->getBody();
                $buffer = '';
                $fullText = '';
                $inThink = false;

                while (! $body->eof()) {
                    $chunk = $body->read(1024);
                    if ($chunk === '') {
                        continue;
                    }
                    $buffer .= $chunk;

                    while (($pos = strpos($buffer, "\n")) !== false) {
                        $line = trim(substr($buffer, 0, $pos));
                        $buffer = substr($buffer, $pos + 1);

                        if ($line === '' || ! str_starts_with($line, 'data:')) {
                            continue;
                        }
                        $data = trim(substr($line, 5));
                        if ($data === '[DONE]') {
                            break 2;
                        }

                        $decoded = json_decode($data, true);
                        $delta = (string) ($decoded['choices'][0]['delta']['content'] ?? '');
                        if ($delta === '') {
                            continue;
                        }

                        if (str_contains($delta, '<think>')) {
                            $inThink = true;

                            continue;
                        }
                        if (str_contains($delta, '</think>')) {
                            $inThink = false;

                            continue;
                        }
                        if ($inThink) {
                            continue;
                        }

                        $fullText .= $delta;
                        $onToken($delta);
                    }
                }

                return [
                    'content' => trim($fullText),
                    'key_id' => $key->id,
                    'key_label' => $key->label,
                    'model' => $key->model_name,
                    'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                    'tokens_in' => (int) ceil(strlen(json_encode($messages)) / 4),
                    'tokens_out' => (int) ceil(strlen($fullText) / 4),
                ];
            } catch (Throwable $e) {
                $lastError = $e->getMessage();
                $this->markKeyFailure($key, 'EXCEPTION', Str::limit($e->getMessage(), 200), $cooldownMinutes);
            }
        }

        throw new RuntimeException('ALL_LLM_KEYS_FAILED: '.$lastError);
    }

    /**
     * Test unsaved/draft credentials live BEFORE saving to the database.
     */
    public function testRawCredentials(string $poolType, string $baseUrl, string $modelName, string $apiKey): array
    {
        $start = microtime(true);
        try {
            if ($poolType === 'embedding') {
                $endpoint = $this->ssrf->assertSafeUrl(rtrim($baseUrl, '/').'/embeddings');
                $resp = Http::timeout(15)->withoutRedirecting()->withToken($apiKey)->acceptJson()->post($endpoint, [
                    'model' => $modelName,
                    'input' => 'portfolio embedding health check',
                ]);
                $latency = (int) round((microtime(true) - $start) * 1000);
                $ok = $resp->successful() && is_array($resp->json('data.0.embedding'));
                $dim = $ok ? count($resp->json('data.0.embedding')) : 0;
                $msg = $ok
                    ? "Koneksi Embedding OK ({$modelName}, {$dim} dimensi, {$latency} ms)."
                    : 'Gagal HTTP '.$resp->status().': '.Str::limit($resp->body(), 140);
            } else {
                $endpoint = $this->ssrf->assertSafeUrl(rtrim($baseUrl, '/').'/chat/completions');
                $resp = Http::timeout(15)->withoutRedirecting()->withToken($apiKey)->acceptJson()->post($endpoint, [
                    'model' => $modelName,
                    'messages' => [['role' => 'user', 'content' => 'Reply with OK only.']],
                    'max_tokens' => 8,
                    'temperature' => 0,
                ]);
                $latency = (int) round((microtime(true) - $start) * 1000);
                $ok = $resp->successful() && ! empty($resp->json('choices.0.message.content'));
                $msg = $ok
                    ? "Koneksi LLM OK ({$modelName}, {$latency} ms)."
                    : 'Gagal HTTP '.$resp->status().': '.Str::limit($resp->body(), 140);
            }

            return ['ok' => $ok, 'latency_ms' => $latency, 'message' => $msg];
        } catch (Throwable $e) {
            $latency = (int) round((microtime(true) - $start) * 1000);

            return ['ok' => false, 'latency_ms' => $latency, 'message' => 'Test gagal: '.Str::limit($e->getMessage(), 180)];
        }
    }

    public function testSingleKey(AiProviderKey $key): array
    {
        try {
            $apiKey = $this->decryptKey($key);
            $res = $this->testRawCredentials($key->pool_type, $key->base_url, $key->model_name, $apiKey);

            $key->forceFill([
                'last_tested_at' => now(),
                'last_test_status' => $res['ok'] ? 'ok' : 'failed',
                'last_test_latency_ms' => $res['latency_ms'],
                'cooldown_until' => $res['ok'] ? null : $key->cooldown_until,
                'last_error_message' => $res['ok'] ? null : Str::limit($res['message'], 250),
            ])->save();

            return $res;
        } catch (Throwable $e) {
            $key->forceFill([
                'last_tested_at' => now(),
                'last_test_status' => 'failed',
                'last_test_latency_ms' => 0,
                'last_error_message' => Str::limit($e->getMessage(), 250),
            ])->save();

            return ['ok' => false, 'latency_ms' => 0, 'message' => 'Test gagal: '.Str::limit($e->getMessage(), 180)];
        }
    }

    /**
     * Test ALL keys (or all keys in a pool) SIMULTANEOUSLY via Http::pool()!
     */
    public function testAllKeysConcurrent(?string $poolType = null): array
    {
        $query = AiProviderKey::query()->orderBy('pool_type')->orderBy('priority')->orderBy('id');
        if ($poolType && in_array($poolType, ['llm', 'embedding'], true)) {
            $query->where('pool_type', $poolType);
        }
        $keys = $query->get();

        if ($keys->isEmpty()) {
            return [
                'ok' => false,
                'passed' => 0,
                'total' => 0,
                'message' => 'Belum ada API key yang terdaftar untuk diuji.',
                'results' => [],
            ];
        }

        $prepared = [];
        $preErrors = [];
        foreach ($keys as $key) {
            try {
                $apiKey = $this->decryptKey($key);
                $suffix = $key->pool_type === 'embedding' ? '/embeddings' : '/chat/completions';
                $endpoint = $this->ssrf->assertSafeUrl(rtrim($key->base_url, '/').$suffix);
                $payload = $key->pool_type === 'embedding'
                    ? ['model' => $key->model_name, 'input' => 'portfolio embedding health check']
                    : [
                        'model' => $key->model_name,
                        'messages' => [['role' => 'user', 'content' => 'Reply with OK only.']],
                        'max_tokens' => 8,
                        'temperature' => 0,
                    ];
                $prepared[$key->id] = [
                    'key' => $key,
                    'endpoint' => $endpoint,
                    'api_key' => $apiKey,
                    'payload' => $payload,
                ];
            } catch (Throwable $e) {
                $preErrors[$key->id] = 'Validasi gagal: '.Str::limit($e->getMessage(), 180);
            }
        }

        $batchStart = microtime(true);
        $responses = ! empty($prepared)
            ? Http::pool(function (Pool $pool) use ($prepared) {
                $reqs = [];
                foreach ($prepared as $id => $cfg) {
                    $reqs[$id] = $pool->as((string) $id)
                        ->timeout(15)
                        ->withToken($cfg['api_key'])
                        ->acceptJson()
                        ->post($cfg['endpoint'], $cfg['payload']);
                }

                return $reqs;
            })
            : [];
        $batchLatency = (int) round((microtime(true) - $batchStart) * 1000);

        $results = [];
        $passed = 0;

        foreach ($keys as $key) {
            $idStr = (string) $key->id;
            if (isset($preErrors[$key->id])) {
                $ok = false;
                $msg = $preErrors[$key->id];
                $latency = 0;
            } else {
                $resp = $responses[$idStr] ?? null;
                $latency = $batchLatency;
                if ($resp instanceof Throwable) {
                    $ok = false;
                    $msg = 'Koneksi gagal: '.Str::limit($resp->getMessage(), 160);
                } elseif ($resp instanceof Response) {
                    if ($key->pool_type === 'embedding') {
                        $ok = $resp->successful() && is_array($resp->json('data.0.embedding'));
                        $dim = $ok ? count($resp->json('data.0.embedding')) : 0;
                        $msg = $ok
                            ? "Embedding OK ({$dim} dimensi, {$latency} ms)."
                            : 'Gagal HTTP '.$resp->status().': '.Str::limit($resp->body(), 140);
                    } else {
                        $ok = $resp->successful() && ! empty($resp->json('choices.0.message.content'));
                        $msg = $ok
                            ? "LLM OK ({$key->model_name}, {$latency} ms)."
                            : 'Gagal HTTP '.$resp->status().': '.Str::limit($resp->body(), 140);
                    }
                } else {
                    $ok = false;
                    $msg = 'Tidak ada respons dari provider.';
                }
            }

            if ($ok) {
                $passed++;
            }

            $key->forceFill([
                'last_tested_at' => now(),
                'last_test_status' => $ok ? 'ok' : 'failed',
                'last_test_latency_ms' => $latency,
                'cooldown_until' => $ok ? null : $key->cooldown_until,
                'last_error_message' => $ok ? null : Str::limit($msg, 250),
            ])->save();

            $results[] = [
                'id' => $key->id,
                'pool_type' => $key->pool_type,
                'priority' => $key->priority,
                'label' => $key->label,
                'model' => $key->model_name,
                'ok' => $ok,
                'latency_ms' => $latency,
                'message' => $msg,
            ];
        }

        $total = count($results);
        $scopeLabel = $poolType ? strtoupper($poolType) : 'SEMUA POOL';

        return [
            'ok' => $passed > 0,
            'all_passed' => $passed === $total,
            'passed' => $passed,
            'total' => $total,
            'latency_ms' => $batchLatency,
            'message' => "Uji serentak {$scopeLabel} selesai dalam {$batchLatency} ms: {$passed}/{$total} key terhubung.",
            'results' => $results,
        ];
    }

    public function testFailoverChain(string $poolType): array
    {
        $keys = AiProviderKey::where('pool_type', $poolType)->where('is_active', true)->orderBy('priority')->get();
        if ($keys->isEmpty()) {
            return ['ok' => false, 'message' => "Belum ada API key aktif pada pool {$poolType}.", 'steps' => []];
        }

        $steps = [];
        $anySuccess = false;
        foreach ($keys as $key) {
            $res = $this->testSingleKey($key);
            $steps[] = [
                'priority' => $key->priority,
                'label' => $key->label,
                'model' => $key->model_name,
                'ok' => $res['ok'],
                'latency_ms' => $res['latency_ms'],
                'message' => $res['message'],
            ];
            if ($res['ok']) {
                $anySuccess = true;
            }
        }

        return [
            'ok' => $anySuccess,
            'message' => $anySuccess
                ? "Failover chain {$poolType} sehat (".collect($steps)->where('ok', true)->count().'/'.count($steps).' key siap pakai).'
                : "Semua key pada pool {$poolType} gagal terhubung.",
            'steps' => $steps,
        ];
    }

    private function markKeyFailure(AiProviderKey $key, string $code, string $message, int $cooldownMinutes): void
    {
        $shouldCooldown = in_array($code, ['429', '402', '500', '502', '503', '504', 'EXCEPTION'], true);
        $key->forceFill([
            'errors_count' => $key->errors_count + 1,
            'last_error_code' => $code,
            'last_error_message' => Str::limit($message, 250),
            'cooldown_until' => $shouldCooldown ? now()->addMinutes($cooldownMinutes) : $key->cooldown_until,
        ])->save();
    }
}
