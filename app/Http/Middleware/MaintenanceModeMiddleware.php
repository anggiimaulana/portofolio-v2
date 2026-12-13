<?php

namespace App\Http\Middleware;

use App\Services\Settings\SystemSettingService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class MaintenanceModeMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $adminPrefix = config('portfolio.admin_prefix', 'platform');

        // Always allow stealth admin routes & fully 2FA-verified admin users
        $user = Auth::user();
        $isVerifiedAdmin = $user && (empty($user->two_factor_confirmed_at) || $request->session()->get('two_factor_verified', false));
        if ($request->is($adminPrefix) || $request->is($adminPrefix.'/*') || $isVerifiedAdmin) {
            return $next($request);
        }

        $settings = app(SystemSettingService::class);
        if (! $settings->getBool('maintenance', 'enabled', false)) {
            return $next($request);
        }

        $locale = app()->getLocale();
        $message = $locale === 'id'
            ? $settings->get('maintenance', 'message_id', 'Sistem sedang dalam pemeliharaan terjadwal untuk peningkatan performa dan keamanan.')
            : $settings->get('maintenance', 'message_en', 'The portfolio is undergoing scheduled maintenance to improve performance and security.');
        $eta = $settings->get('maintenance', 'eta', '');

        if ($request->is('api/*') || $request->expectsJson()) {
            return response()->json([
                'ok' => false,
                'status' => 503,
                'message' => $message,
                'eta' => $eta,
            ], 503);
        }

        return Inertia::render('Errors/ErrorPage', [
            'status' => 503,
            'title' => $locale === 'id' ? 'Pemeliharaan Terjadwal' : 'Scheduled Maintenance',
            'message' => $message,
            'eta' => $eta,
            'referenceId' => null,
            'retryAfter' => null,
            'popularLinks' => [],
        ])->toResponse($request)->setStatusCode(503);
    }
}
