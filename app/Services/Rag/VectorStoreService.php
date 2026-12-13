<?php

namespace App\Services\Rag;

use App\Models\KbChunk;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Settings\SystemSettingService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class VectorStoreService
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AntiSsrfValidator $ssrf,
    ) {}

    public function activeDriver(): string
    {
        return (string) $this->settings->get('vector_db', 'driver', 'mariadb_hybrid');
    }

    /**
     * Hybrid retrieval: Vector Cosine Similarity + BM25-like lexical scoring
     * Works natively on MariaDB 11.8 / SQLite and optionally queries Qdrant/pgvector/Upstash.
     */
    public function search(string $query, ?array $queryVector = null, int $topK = 5, float $threshold = 0.15): array
    {
        $driver = $this->activeDriver();

        // External Qdrant retrieval when configured & vector present
        if ($driver === 'qdrant' && $queryVector) {
            $ext = $this->searchQdrant($queryVector, $topK, $threshold);
            if (! empty($ext)) {
                return $ext;
            }
        }

        // Native MariaDB / SQLite Hybrid Retrieval (Zero-Downtime active sources including freshly-staged CMS edits)
        $chunks = KbChunk::query()
            ->join('kb_sources', 'kb_chunks.kb_source_id', '=', 'kb_sources.id')
            ->whereIn('kb_sources.status', ['trained', 'staging'])
            ->where('kb_sources.is_active', true)
            ->whereColumn('kb_chunks.index_version', 'kb_sources.version')
            ->select([
                'kb_chunks.id',
                'kb_chunks.kb_source_id',
                'kb_chunks.content',
                'kb_chunks.metadata_json',
                'kb_chunks.embedding_json',
                'kb_sources.title as source_title',
                'kb_sources.category as source_category',
                'kb_sources.public_url as source_url',
            ])
            ->get();

        $queryTokens = $this->tokenize($query);
        $scored = [];

        foreach ($chunks as $chunk) {
            $lexicalScore = $this->computeLexicalScore($queryTokens, $chunk->content.' '.$chunk->source_title.' '.$chunk->source_category);
            $vectorScore = 0.0;

            if ($queryVector && ! empty($chunk->embedding_json)) {
                $vec = json_decode($chunk->embedding_json, true);
                if (is_array($vec) && count($vec) === count($queryVector)) {
                    $vectorScore = $this->cosineSimilarity($queryVector, $vec);
                }
            }

            $finalScore = $queryVector && $vectorScore > 0
                ? (0.72 * $vectorScore) + (0.28 * $lexicalScore)
                : $lexicalScore;

            if ($finalScore >= $threshold || ($lexicalScore > 0.08 && empty($queryVector))) {
                $meta = is_string($chunk->metadata_json) ? json_decode($chunk->metadata_json, true) : ($chunk->metadata_json ?? []);
                $scored[] = [
                    'chunk_id' => $chunk->id,
                    'source_id' => $chunk->kb_source_id,
                    'title' => $chunk->source_title,
                    'category' => $chunk->source_category,
                    'url' => $chunk->source_url ?: ($meta['url'] ?? null),
                    'content' => $chunk->content,
                    'score' => round($finalScore, 4),
                    'vector_score' => round($vectorScore, 4),
                    'lexical_score' => round($lexicalScore, 4),
                ];
            }
        }

        usort($scored, fn ($a, $b) => $b['score'] <=> $a['score']);

        return array_slice($scored, 0, max(1, $topK));
    }

    public function upsertExternalChunks(int $sourceId, array $chunks): void
    {
        if ($this->activeDriver() !== 'qdrant') {
            return;
        }

        $endpoint = rtrim((string) $this->settings->get('vector_db', 'endpoint', ''), '/');
        $apiKey = (string) $this->settings->get('vector_db', 'api_key', '');
        $collection = (string) $this->settings->get('vector_db', 'collection', 'portfolio_kb');

        if ($endpoint === '') {
            return;
        }

        try {
            $url = $this->ssrf->assertSafeUrl("{$endpoint}/collections/{$collection}/points?wait=true");
            $points = [];
            foreach ($chunks as $chunk) {
                if (empty($chunk['vector'])) {
                    continue;
                }
                $points[] = [
                    'id' => (int) $chunk['id'],
                    'vector' => $chunk['vector'],
                    'payload' => [
                        'source_id' => $sourceId,
                        'title' => $chunk['title'] ?? '',
                        'category' => $chunk['category'] ?? '',
                        'url' => $chunk['url'] ?? null,
                        'content' => $chunk['content'] ?? '',
                    ],
                ];
            }
            if (! empty($points)) {
                Http::timeout(15)
                    ->withHeaders($apiKey ? ['api-key' => $apiKey] : [])
                    ->put($url, ['points' => $points]);
            }
        } catch (Throwable) {
            // Keep local MariaDB store intact
        }
    }

    public function testConnection(array $override = []): array
    {
        $start = microtime(true);
        $driver = (string) ($override['driver'] ?? $this->activeDriver());

        if ($driver === 'mariadb_hybrid') {
            try {
                $dbDriver = DB::getDriverName();
                $totalChunks = KbChunk::count();
                $embeddedChunks = KbChunk::whereNotNull('embedding_json')->count();
                $latency = (int) round((microtime(true) - $start) * 1000);

                return [
                    'ok' => true,
                    'latency_ms' => $latency,
                    'message' => "Native Hybrid Vector Store ({$dbDriver}) siap digunakan ({$totalChunks} total chunks, {$embeddedChunks} vector-embedded, {$latency} ms).",
                ];
            } catch (Throwable $e) {
                return ['ok' => false, 'latency_ms' => 0, 'message' => 'Gagal mengakses DB lokal: '.Str::limit($e->getMessage(), 150)];
            }
        }

        $endpoint = rtrim((string) ($override['endpoint'] ?? $this->settings->get('vector_db', 'endpoint', '')), '/');
        $apiKey = (string) ($override['api_key'] ?? '');
        if ($apiKey === '' || str_contains($apiKey, '****')) {
            $apiKey = (string) $this->settings->get('vector_db', 'api_key', '');
        }
        $collection = (string) ($override['collection'] ?? $this->settings->get('vector_db', 'collection', 'portfolio_kb'));

        if ($endpoint === '') {
            return ['ok' => false, 'latency_ms' => 0, 'message' => 'Endpoint Vector DB eksternal wajib diisi.'];
        }

        try {
            $healthUrl = match ($driver) {
                'qdrant' => $this->ssrf->assertSafeUrl("{$endpoint}/collections/{$collection}"),
                'pgvector_rest' => $this->ssrf->assertSafeUrl("{$endpoint}/rest/v1/"),
                'upstash' => $this->ssrf->assertSafeUrl("{$endpoint}/info"),
                'pinecone' => $this->ssrf->assertSafeUrl("{$endpoint}/describe_index_stats"),
                default => $this->ssrf->assertSafeUrl($endpoint),
            };

            $headers = match ($driver) {
                'qdrant' => $apiKey ? ['api-key' => $apiKey] : [],
                'pgvector_rest' => $apiKey ? ['apikey' => $apiKey, 'Authorization' => 'Bearer '.$apiKey] : [],
                'upstash' => $apiKey ? ['Authorization' => 'Bearer '.$apiKey] : [],
                'pinecone' => $apiKey ? ['Api-Key' => $apiKey] : [],
                default => [],
            };

            $resp = Http::timeout(10)->withoutRedirecting()->withHeaders($headers)->get($healthUrl);
            $latency = (int) round((microtime(true) - $start) * 1000);

            if ($resp->successful()) {
                return ['ok' => true, 'latency_ms' => $latency, 'message' => "Koneksi Vector DB ({$driver}) berhasil dalam {$latency} ms (HTTP {$resp->status()})."];
            }

            return ['ok' => false, 'latency_ms' => $latency, 'message' => "Vector DB ({$driver}) mengembalikan HTTP {$resp->status()}."];
        } catch (Throwable $e) {
            return ['ok' => false, 'latency_ms' => (int) round((microtime(true) - $start) * 1000), 'message' => 'Gagal konek Vector DB: '.Str::limit($e->getMessage(), 180)];
        }
    }

    private function searchQdrant(array $queryVector, int $topK, float $threshold): array
    {
        $endpoint = rtrim((string) $this->settings->get('vector_db', 'endpoint', ''), '/');
        $apiKey = (string) $this->settings->get('vector_db', 'api_key', '');
        $collection = (string) $this->settings->get('vector_db', 'collection', 'portfolio_kb');
        if ($endpoint === '') {
            return [];
        }

        try {
            $url = $this->ssrf->assertSafeUrl("{$endpoint}/collections/{$collection}/points/search");
            $resp = Http::timeout(8)
                ->withoutRedirecting()
                ->withHeaders($apiKey ? ['api-key' => $apiKey] : [])
                ->post($url, [
                    'vector' => $queryVector,
                    'limit' => $topK,
                    'score_threshold' => $threshold,
                    'with_payload' => true,
                ]);

            if (! $resp->successful()) {
                return [];
            }

            return collect($resp->json('result', []))->map(fn ($hit) => [
                'chunk_id' => $hit['id'] ?? 0,
                'source_id' => $hit['payload']['source_id'] ?? 0,
                'title' => $hit['payload']['title'] ?? 'Knowledge Base',
                'category' => $hit['payload']['category'] ?? 'General',
                'url' => $hit['payload']['url'] ?? null,
                'content' => $hit['payload']['content'] ?? '',
                'score' => round((float) ($hit['score'] ?? 0), 4),
                'vector_score' => round((float) ($hit['score'] ?? 0), 4),
                'lexical_score' => 0.0,
            ])->all();
        } catch (Throwable) {
            return [];
        }
    }

    private function cosineSimilarity(array $a, array $b): float
    {
        $dot = 0.0;
        $normA = 0.0;
        $normB = 0.0;
        $len = count($a);
        for ($i = 0; $i < $len; $i++) {
            $va = (float) $a[$i];
            $vb = (float) $b[$i];
            $dot += $va * $vb;
            $normA += $va * $va;
            $normB += $vb * $vb;
        }
        if ($normA <= 0.0 || $normB <= 0.0) {
            return 0.0;
        }

        return max(0.0, $dot / (sqrt($normA) * sqrt($normB)));
    }

    private function tokenize(string $text): array
    {
        $clean = mb_strtolower(preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $text) ?? '');
        $parts = preg_split('/\s+/', trim($clean)) ?: [];
        $stop = ['the', 'and', 'for', 'with', 'that', 'this', 'what', 'how', 'are', 'you', 'can', 'yang', 'dan', 'untuk', 'dengan', 'dari', 'apa', 'bisa', 'ada', 'ini', 'itu', 'di', 'ke', 'ya'];

        return array_values(array_unique(array_filter($parts, fn ($w) => mb_strlen($w) >= 2 && ! in_array($w, $stop, true))));
    }

    private function computeLexicalScore(array $queryTokens, string $docText): float
    {
        if (empty($queryTokens)) {
            return 0.0;
        }
        $lowerDoc = mb_strtolower($docText);
        $matched = 0.0;
        foreach ($queryTokens as $token) {
            if (str_contains($lowerDoc, $token)) {
                $matched += 1.0;
                $freq = substr_count($lowerDoc, $token);
                $matched += min(0.35, ($freq - 1) * 0.1);
            }
        }

        return min(1.0, $matched / (count($queryTokens) * 1.25));
    }
}
