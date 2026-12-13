<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\Security\AuditTrackerService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use PragmaRX\Google2FA\Google2FA;

class AuthController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
    ) {}

    public function showLogin(): Response|RedirectResponse
    {
        $prefix = config('portfolio.admin_prefix', 'platform');
        if (Auth::check()) {
            $user = Auth::user();
            if (! empty($user?->two_factor_confirmed_at) && ! session('two_factor_verified', false)) {
                return redirect()->to('/'.$prefix.'/2fa');
            }

            return redirect()->to('/'.$prefix.'/dashboard');
        }

        $pendingUserId = session('pending_2fa_user_id');
        $pendingExpires = (int) session('pending_2fa_expires_at', 0);
        if ($pendingUserId && $pendingExpires > now()->timestamp) {
            return redirect()->to('/'.$prefix.'/2fa');
        }

        return Inertia::render('Admin/Auth/Login', [
            'loginAction' => '/'.$prefix.'/login',
            'seo' => [
                'title' => 'Access Verification',
                'robots' => 'noindex, nofollow',
            ],
        ]);
    }

    public function login(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:6'],
            'remember' => ['boolean'],
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();

        if ($user && $user->locked_until) {
            if (now()->lessThan($user->locked_until)) {
                $minutes = max(1, (int) ceil(now()->diffInSeconds($user->locked_until) / 60));
                $this->tracker->logAdmin('login_blocked_lockout', "Login blocked for locked account {$email}", 'User', $user->id, null, null, $request);

                return back()->withErrors([
                    'email' => "Account temporarily locked for security. Please try again in {$minutes} minute(s).",
                ])->onlyInput('email');
            }

            // Lockout window has expired: clear stale failure counter before evaluating a new attempt
            $user->forceFill([
                'failed_login_attempts' => 0,
                'locked_until' => null,
            ])->save();
        }

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            if ($user) {
                $attempts = (int) $user->failed_login_attempts + 1;
                $lockUntil = null;
                if ($attempts >= 5) {
                    $lockMinutes = min(60, 5 * ($attempts - 4));
                    $lockUntil = now()->addMinutes($lockMinutes);
                }
                $user->forceFill([
                    'failed_login_attempts' => $attempts,
                    'locked_until' => $lockUntil,
                ])->save();
            }

            $this->tracker->logAdmin('login_failed', "Failed login attempt for {$email}", 'User', $user?->id, null, null, $request);

            return back()->withErrors([
                'email' => 'Invalid credentials provided.',
            ])->onlyInput('email');
        }

        $prefix = config('portfolio.admin_prefix', 'platform');

        if (! empty($user->two_factor_confirmed_at)) {
            // Pre-Auth 2FA Challenge Pattern: NEVER create an authenticated DB session, remember cookie,
            // or update last_login_at/IP until TOTP or single-use recovery code succeeds!
            $request->session()->regenerate();
            $request->session()->put([
                'pending_2fa_user_id' => $user->id,
                'pending_2fa_remember' => (bool) ($validated['remember'] ?? false),
                'pending_2fa_expires_at' => now()->addMinutes(10)->timestamp,
                'two_factor_verified' => false,
            ]);

            $user->forceFill([
                'failed_login_attempts' => 0,
                'locked_until' => null,
            ])->save();

            $this->tracker->logAdmin('login_pending_2fa', "Password verified for {$email}, awaiting 2FA", 'User', $user->id, null, null, $request);

            return redirect()->to('/'.$prefix.'/2fa');
        }

        Auth::login($user, (bool) ($validated['remember'] ?? false));
        $request->session()->regenerate();
        $request->session()->forget(['pending_2fa_user_id', 'pending_2fa_remember', 'pending_2fa_expires_at']);
        $request->session()->put('two_factor_verified', true);

        $user->forceFill([
            'failed_login_attempts' => 0,
            'locked_until' => null,
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        $this->tracker->logAdmin('login', "Admin {$email} logged in successfully", 'User', $user->id, null, null, $request);

        return redirect()->to('/'.$prefix.'/dashboard');
    }

    public function showTwoFactorChallenge(Request $request): Response|RedirectResponse
    {
        $prefix = config('portfolio.admin_prefix', 'platform');

        if (Auth::check()) {
            $user = Auth::user();
            if (empty($user?->two_factor_confirmed_at) || session('two_factor_verified', false)) {
                return redirect()->to('/'.$prefix.'/dashboard');
            }
        } else {
            $pendingUserId = $request->session()->get('pending_2fa_user_id');
            $expiresAt = (int) $request->session()->get('pending_2fa_expires_at', 0);
            if (! $pendingUserId) {
                abort(404);
            }
            if ($expiresAt <= now()->timestamp) {
                $request->session()->forget(['pending_2fa_user_id', 'pending_2fa_remember', 'pending_2fa_expires_at', 'two_factor_verified']);

                return redirect()->to('/'.$prefix.'/login')->withErrors([
                    'email' => 'Two-factor challenge session expired. Please sign in again.',
                ]);
            }
        }

        return Inertia::render('Admin/Auth/TwoFactorChallenge', [
            'verifyAction' => '/'.$prefix.'/2fa',
            'logoutAction' => '/'.$prefix.'/logout',
            'seo' => ['title' => 'Two-Factor Verification', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function verifyTwoFactor(Request $request): RedirectResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'max:32'],
        ]);

        $prefix = config('portfolio.admin_prefix', 'platform');
        $isPreAuth = false;
        $user = $request->user();

        if (! $user) {
            $pendingUserId = $request->session()->get('pending_2fa_user_id');
            $expiresAt = (int) $request->session()->get('pending_2fa_expires_at', 0);
            if (! $pendingUserId) {
                abort(404);
            }
            if ($expiresAt <= now()->timestamp) {
                $request->session()->forget(['pending_2fa_user_id', 'pending_2fa_remember', 'pending_2fa_expires_at', 'two_factor_verified']);

                return redirect()->to('/'.$prefix.'/login')->withErrors([
                    'email' => 'Two-factor challenge session expired. Please sign in again.',
                ]);
            }
            $user = User::find($pendingUserId);
            $isPreAuth = true;
        }

        if (! $user || empty($user->two_factor_secret)) {
            abort(404);
        }

        $code = trim((string) $request->input('code'));
        $secret = Crypt::decryptString($user->two_factor_secret);
        $google2fa = new Google2FA;
        $valid = $google2fa->verifyKey($secret, preg_replace('/\s+/', '', $code) ?? '');

        if (! $valid && ! empty($user->two_factor_recovery_codes)) {
            $recoveryCodes = json_decode(Crypt::decryptString($user->two_factor_recovery_codes), true) ?: [];
            $normalizedRecovery = strtoupper(preg_replace('/\s+/', '', $code) ?? '');
            if (in_array($normalizedRecovery, $recoveryCodes, true)) {
                $valid = true;
                $remaining = array_values(array_diff($recoveryCodes, [$normalizedRecovery]));
                $user->forceFill([
                    'two_factor_recovery_codes' => Crypt::encryptString(json_encode($remaining)),
                ])->save();
            }
        }

        if (! $valid) {
            $this->tracker->logAdmin('2fa_failed', 'Invalid 2FA verification code entered', 'User', $user->id, null, null, $request);

            return back()->withErrors(['code' => 'Invalid authenticator or recovery code.']);
        }

        if ($isPreAuth) {
            $remember = (bool) $request->session()->get('pending_2fa_remember', false);
            Auth::login($user, $remember);
            $request->session()->regenerate();
        }

        $request->session()->forget(['pending_2fa_user_id', 'pending_2fa_remember', 'pending_2fa_expires_at']);
        $request->session()->put('two_factor_verified', true);
        $user->forceFill([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->save();

        $this->tracker->logAdmin('2fa_verified', 'Admin 2FA verification succeeded', 'User', $user->id, null, null, $request);

        return redirect()->to('/'.$prefix.'/dashboard');
    }

    public function showSecurityProfile(Request $request): Response
    {
        $user = $request->user();
        $currentId = $request->session()->getId();
        $q = trim((string) $request->query('q', ''));
        $filter = trim((string) $request->query('filter', ''));
        $sort = (string) $request->query('sort', 'latest');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = DB::table('sessions')->where('user_id', $user->id);
        if ($q !== '') {
            $query->where(fn ($sub) => $sub->where('ip_address', 'like', "%{$q}%")->orWhere('user_agent', 'like', "%{$q}%"));
        }
        if ($filter === 'current') {
            $query->where('id', $currentId);
        } elseif ($filter === 'other') {
            $query->where('id', '!=', $currentId);
        }

        match ($sort) {
            'oldest' => $query->orderBy('last_activity'),
            'ip' => $query->orderBy('ip_address'),
            default => $query->orderByDesc('last_activity'),
        };

        $paginated = $query->paginate($perPage)->withQueryString();
        $paginated->getCollection()->transform(fn ($s) => [
            'id' => $s->id,
            'ip_address' => $s->ip_address,
            'user_agent' => $s->user_agent,
            'last_activity' => date('Y-m-d H:i:s', (int) $s->last_activity),
            'is_current' => $s->id === $currentId,
        ]);

        $otherSessionsCount = DB::table('sessions')
            ->where('user_id', $user->id)
            ->where('id', '!=', $currentId)
            ->count();

        $pendingSecret = $request->session()->get('pending_2fa_secret');
        $otpAuthUrl = null;
        if ($pendingSecret) {
            $google2fa = new Google2FA;
            $otpAuthUrl = $google2fa->getQRCodeUrl(config('app.name', 'Anggi Maulana'), $user->email, $pendingSecret);
        }

        return Inertia::render('Admin/Security/Profile', [
            'user' => [
                'name' => $user->name,
                'email' => $user->email,
                'two_factor_enabled' => ! empty($user->two_factor_confirmed_at),
                'last_login_at' => $user->last_login_at,
                'last_login_ip' => $user->last_login_ip,
            ],
            'sessions' => $paginated,
            'otherSessionsCount' => $otherSessionsCount,
            'filters' => [
                'q' => $q,
                'filter' => $filter,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'pending2fa' => $pendingSecret ? [
                'secret' => $pendingSecret,
                'otpauth_url' => $otpAuthUrl,
            ] : null,
            'recoveryCodes' => $request->session()->get('fresh_recovery_codes'),
            'seo' => ['title' => 'Security & Sessions', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function initTwoFactor(Request $request): RedirectResponse
    {
        $google2fa = new Google2FA;
        $secret = $google2fa->generateSecretKey(32);
        $request->session()->put('pending_2fa_secret', $secret);

        return back()->with('info', 'Secret & QR Code 2FA baru berhasil dibuat. Scan dengan Google Authenticator / Authy lalu konfirmasi kode 6 digit.');
    }

    public function cancelTwoFactor(Request $request): RedirectResponse
    {
        $request->session()->forget('pending_2fa_secret');

        return back()->with('info', 'Setup 2FA dibatalkan.');
    }

    public function regenerateRecoveryCodes(Request $request): RedirectResponse
    {
        $request->validate(['password' => ['required', 'string']]);
        $user = $request->user();
        if (! Hash::check($request->input('password'), $user->password)) {
            return back()->withErrors(['regen_password' => 'Password saat ini tidak sesuai.']);
        }
        if (empty($user->two_factor_confirmed_at)) {
            return back()->withErrors(['regen_password' => '2FA belum aktif.']);
        }

        $recoveryCodes = collect(range(1, 8))
            ->map(fn () => strtoupper(Str::random(4).'-'.Str::random(4)))
            ->all();

        $user->forceFill([
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode($recoveryCodes)),
        ])->save();

        $request->session()->flash('fresh_recovery_codes', $recoveryCodes);
        $this->tracker->logAdmin('2fa_recovery_regenerated', 'Admin regenerated 2FA recovery codes', 'User', $user->id, null, null, $request);

        return back()->with('success', '8 Recovery Codes baru berhasil dibuat. Kode lama sudah tidak berlaku.');
    }

    public function confirmTwoFactor(Request $request): RedirectResponse
    {
        $request->validate(['code' => ['required', 'string', 'size:6']]);
        $secret = $request->session()->get('pending_2fa_secret');
        if (! $secret) {
            return back()->withErrors(['code' => 'No pending 2FA setup found.']);
        }

        $google2fa = new Google2FA;
        if (! $google2fa->verifyKey($secret, $request->input('code'))) {
            return back()->withErrors(['code' => 'Verification code does not match.']);
        }

        $recoveryCodes = collect(range(1, 8))
            ->map(fn () => strtoupper(Str::random(4).'-'.Str::random(4)))
            ->all();

        $user = $request->user();
        $user->forceFill([
            'two_factor_secret' => Crypt::encryptString($secret),
            'two_factor_recovery_codes' => Crypt::encryptString(json_encode($recoveryCodes)),
            'two_factor_confirmed_at' => now(),
        ])->save();

        $request->session()->forget('pending_2fa_secret');
        $request->session()->put('two_factor_verified', true);
        $request->session()->flash('fresh_recovery_codes', $recoveryCodes);
        $this->tracker->logAdmin('2fa_enabled', 'Admin enabled TOTP Two-Factor Authentication', 'User', $user->id, null, null, $request);

        return back()->with('success', 'Two-Factor Authentication enabled. Save your recovery codes securely.');
    }

    public function disableTwoFactor(Request $request): RedirectResponse
    {
        $request->validate(['password' => ['required', 'string']]);
        $user = $request->user();
        if (! Hash::check($request->input('password'), $user->password)) {
            return back()->withErrors(['password' => 'Current password is incorrect.']);
        }

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        $this->tracker->logAdmin('2fa_disabled', 'Admin disabled Two-Factor Authentication', 'User', $user->id, null, null, $request);

        return back()->with('success', 'Two-Factor Authentication has been disabled.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:10', 'confirmed'],
        ]);

        $user = $request->user();
        if (! Hash::check($validated['current_password'], $user->password)) {
            return back()->withErrors(['current_password' => 'Current password does not match.']);
        }

        $user->forceFill(['password' => Hash::make($validated['password'])])->save();
        $this->tracker->logAdmin('password_changed', 'Admin updated account password', 'User', $user->id, null, null, $request);

        return back()->with('success', 'Password updated securely.');
    }

    public function revokeOtherSessions(Request $request): RedirectResponse
    {
        $currentId = $request->session()->getId();
        $deleted = DB::table('sessions')
            ->where('user_id', $request->user()->id)
            ->where('id', '!=', $currentId)
            ->delete();

        $this->tracker->logAdmin('sessions_revoked_others', "Revoked {$deleted} other admin sessions", 'Session', null, null, null, $request);

        return back()->with('success', "{$deleted} sesi perangkat lain berhasil dicabut.");
    }

    public function revokeSession(Request $request, string $sessionId): RedirectResponse
    {
        DB::table('sessions')
            ->where('id', $sessionId)
            ->where('user_id', $request->user()->id)
            ->delete();

        $this->tracker->logAdmin('session_revoked', "Revoked admin session {$sessionId}", 'Session', $sessionId, null, null, $request);

        return back()->with('success', 'Session revoked.');
    }

    public function logout(Request $request): RedirectResponse
    {
        $user = $request->user();
        $hasPending = $request->session()->has('pending_2fa_user_id');

        if (! $user && ! $hasPending) {
            abort(404);
        }

        $this->tracker->logAdmin('logout', $user ? 'Admin logged out' : 'Pending 2FA challenge cancelled', 'User', $user?->id ?? $request->session()->get('pending_2fa_user_id'), null, null, $request);

        Auth::logout();
        $request->session()->forget(['pending_2fa_user_id', 'pending_2fa_remember', 'pending_2fa_expires_at', 'two_factor_verified']);
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->to('/');
    }
}
