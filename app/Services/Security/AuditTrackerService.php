<?php

namespace App\Services\Security;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class AuditTrackerService
{
    private const SENSITIVE_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'api_key',
        'api_key_encrypted',
        'secret',
        'r2_secret_access_key',
        'smtp_password',
        'turnstile_secret_key',
        'two_factor_code',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'pending_2fa',
        'recovery_code',
        'secret_key',
        'authorization',
        'cookie',
        'token',
        '_token',
    ];

    public function ipHash(?string $ip): string
    {
        $raw = $ip ?: '0.0.0.0';

        return hash_hmac('sha256', $raw, (string) config('app.key'));
    }

    public function logAdmin(
        string $action,
        string $summary,
        ?string $entityType = null,
        string|int|null $entityId = null,
        ?array $before = null,
        ?array $after = null,
        ?Request $request = null
    ): void {
        try {
            $req = $request ?? request();
            DB::table('admin_audit_logs')->insert([
                'user_id' => Auth::id(),
                'action' => Str::limit($action, 60, ''),
                'entity_type' => $entityType ? Str::limit($entityType, 120, '') : null,
                'entity_id' => $entityId !== null ? (string) $entityId : null,
                'summary' => Str::limit($summary, 255, ''),
                'before_json' => $before ? json_encode($this->maskSensitive($before)) : null,
                'after_json' => $after ? json_encode($this->maskSensitive($after)) : null,
                'ip_address' => $req?->ip(),
                'user_agent' => Str::limit((string) ($req?->userAgent() ?? ''), 500, ''),
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Never crash main flow on audit write error
        }
    }

    public function logGuest(
        string $action,
        ?Request $request = null,
        int $statusCode = 200,
        array $metadata = []
    ): void {
        try {
            $req = $request ?? request();
            $sessionId = $req?->hasSession() ? $req->session()->getId() : 'stateless';
            DB::table('guest_activity_logs')->insert([
                'session_hash' => hash('sha256', $sessionId),
                'ip_hash' => $this->ipHash($req?->ip()),
                'action' => Str::limit($action, 60, ''),
                'path' => Str::limit('/'.ltrim((string) ($req?->path() ?? ''), '/'), 255, ''),
                'method' => Str::limit((string) ($req?->method() ?? 'GET'), 10, ''),
                'status_code' => $statusCode,
                'metadata_json' => ! empty($metadata) ? json_encode($this->maskSensitive($metadata)) : null,
                'user_agent' => Str::limit((string) ($req?->userAgent() ?? ''), 500, ''),
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Silent fail
        }
    }

    public function logError(Throwable $e, int $statusCode, ?Request $request = null): string
    {
        $referenceId = 'ERR-'.now()->format('Ymd').'-'.strtoupper(Str::random(6));
        try {
            $req = $request ?? request();
            $user = Auth::user();
            $isAdmin = $user
                && (empty($user->two_factor_confirmed_at) || ($req && $req->hasSession() && (bool) $req->session()->get('two_factor_verified', false)))
                && ($req && str_starts_with(ltrim($req->path(), '/'), config('portfolio.admin_prefix', 'platform')));

            DB::table('error_logs')->insert([
                'reference_id' => $referenceId,
                'actor_type' => $isAdmin ? 'admin' : 'guest',
                'user_id' => Auth::id(),
                'ip_hash' => $this->ipHash($req?->ip()),
                'status_code' => $statusCode,
                'exception_class' => Str::limit(get_class($e), 180, ''),
                'message' => Str::limit($e->getMessage() ?: 'Unhandled exception', 2000, ''),
                'trace' => Str::limit($e->getTraceAsString(), 8000, ''),
                'path' => $req ? Str::limit('/'.ltrim($req->path(), '/'), 255, '') : null,
                'method' => $req ? Str::limit($req->method(), 10, '') : null,
                'payload_masked_json' => $req ? json_encode($this->maskSensitive($req->except(['_token']))) : null,
                'is_resolved' => false,
                'created_at' => now(),
            ]);
        } catch (Throwable) {
            // Fallback to reference ID even if DB unavailable
        }

        return $referenceId;
    }

    public function maskSensitive(array $data): array
    {
        $result = [];
        foreach ($data as $key => $value) {
            $lower = strtolower((string) $key);
            $isSensitive = false;
            foreach (self::SENSITIVE_KEYS as $needle) {
                if (str_contains($lower, $needle)) {
                    $isSensitive = true;
                    break;
                }
            }

            if ($isSensitive) {
                $result[$key] = '***REDACTED***';
            } elseif (is_array($value)) {
                $result[$key] = $this->maskSensitive($value);
            } else {
                $result[$key] = is_string($value) ? Str::limit($value, 400) : $value;
            }
        }

        return $result;
    }
}
