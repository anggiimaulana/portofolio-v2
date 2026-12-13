<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\ChatMessage;
use App\Services\Rag\RagChatbotService;
use App\Services\Security\AuditTrackerService;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ChatbotController extends Controller
{
    public function __construct(
        private readonly RagChatbotService $chatbot,
        private readonly SystemSettingService $settings,
        private readonly AuditTrackerService $tracker,
    ) {}

    public function status(Request $request): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'enabled' => $this->settings->getBool('chatbot', 'enabled', true),
            'quota' => $this->chatbot->getQuotaStatus($request),
        ]);
    }

    /**
     * Realtime Zero-Downtime SSE Token-by-Token Streaming Endpoint.
     */
    public function stream(Request $request): StreamedResponse|JsonResponse
    {
        if (! $this->settings->getBool('chatbot', 'enabled', true) && ! $this->chatbot->isVerifiedAdmin($request)) {
            return response()->json(['ok' => false, 'message' => 'AI Assistant is currently disabled.'], 503);
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'min:2', 'max:1000'],
            'session_token' => ['nullable', 'string', 'max:64'],
        ]);

        // Atomic TOCTOU-safe check + consume inside DB transaction
        $reservation = $this->chatbot->consumeQuotaIfAllowed($request);
        if (! $reservation['acquired']) {
            $quota = $reservation['quota'];
            $this->tracker->logGuest('chat_limit_hit', $request, 429, ['cooldown_seconds' => $quota['cooldown_remaining_seconds']]);

            return response()->json([
                'ok' => false,
                'code' => 'QUOTA_EXCEEDED',
                'message' => app()->getLocale() === 'id'
                    ? 'Kuota pertanyaan telah mencapai batas. Mohon tunggu hingga hitungan mundur selesai atau hubungi langsung melalui halaman Kontak.'
                    : 'Question quota reached for now. Please wait until the cooldown finishes or reach out via the Contact page.',
                'quota' => $quota,
            ], 429);
        }

        $updatedQuota = $reservation['quota'];
        $message = trim($validated['message']);
        $sessionToken = $validated['session_token'] ?? null;

        return response()->stream(function () use ($request, $message, $sessionToken, $updatedQuota) {
            $emit = static function (string $event, array $payload): void {
                echo "event: {$event}\n";
                echo 'data: '.json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)."\n\n";
                if (ob_get_level() > 0) {
                    @ob_flush();
                }
                flush();
            };

            $emit('quota', ['quota' => $updatedQuota]);

            $result = $this->chatbot->ask($request, $message, $sessionToken, false, function (string $token) use ($emit) {
                $emit('token', ['delta' => $token]);
            });

            $emit('done', [
                'session_token' => $result['session_token'],
                'message_id' => $result['message_id'],
                'citations' => $result['citations'],
                'guardrail_triggered' => $result['guardrail_triggered'],
                'latency_ms' => $result['latency_ms'],
                'quota' => $updatedQuota,
            ]);
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=UTF-8',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    public function feedback(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message_id' => ['required', 'integer', 'exists:chat_messages,id'],
            'session_token' => ['required', 'string', 'max:64'],
            'feedback' => ['required', 'in:up,down'],
            'reason' => ['nullable', 'string', 'max:250'],
        ]);

        $msg = ChatMessage::with('session')->findOrFail($validated['message_id']);
        $session = $msg->session;
        $callerIpHash = $this->tracker->ipHash($request->ip());

        // Strict IDOR Defense: caller MUST prove exact session_token ownership & matching IP (or be verified admin)
        if (! $this->chatbot->isVerifiedAdmin($request)) {
            if (
                ! $session
                || ! hash_equals((string) $session->session_token, (string) $validated['session_token'])
                || ! hash_equals((string) $session->ip_hash, $callerIpHash)
                || $msg->role !== 'assistant'
            ) {
                return response()->json([
                    'ok' => false,
                    'message' => 'Unauthorized feedback target.',
                ], 403);
            }
        }

        $msg->update([
            'feedback' => $validated['feedback'],
            'feedback_reason' => isset($validated['reason']) ? strip_tags(trim($validated['reason'])) : null,
        ]);

        $this->tracker->logGuest('chat_feedback', $request, 200, [
            'message_id' => $msg->id,
            'feedback' => $validated['feedback'],
        ]);

        return response()->json(['ok' => true]);
    }
}
