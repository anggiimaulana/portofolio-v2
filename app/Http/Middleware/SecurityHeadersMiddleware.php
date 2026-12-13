<?php

namespace App\Http\Middleware;

use App\Services\Settings\SystemSettingService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Vite;
use Symfony\Component\HttpFoundation\Response;

class SecurityHeadersMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $nonce = base64_encode(random_bytes(16));
        Vite::useCspNonce($nonce);
        $request->attributes->set('csp_nonce', $nonce);

        /** @var Response $response */
        $response = $next($request);

        // Strip server/PHP version fingerprint headers (anti-fingerprinting stealth)
        if (function_exists('header_remove')) {
            @header_remove('X-Powered-By');
        }
        $response->headers->remove('X-Powered-By');

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
        $response->headers->set('Cross-Origin-Opener-Policy', 'same-origin');
        $response->headers->set('Cross-Origin-Resource-Policy', 'same-site');

        // Calibrated Strict Content-Security-Policy (supports Vite assets, nonce-verified bootstrap, Turnstile, R2 CDN, Giscus & Google Fonts)
        $isHot = app()->environment('local') && Vite::isRunningHot();
        $devScriptSrc = $isHot ? " 'unsafe-eval' http://localhost:* http://127.0.0.1:*" : '';
        $devStyleSrc = $isHot ? ' http://localhost:* http://127.0.0.1:*' : '';
        $devConnectSrc = $isHot ? ' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*' : '';

        $r2Url = trim((string) config('filesystems.disks.r2.url', ''));
        if ($r2Url === '' && class_exists(SystemSettingService::class)) {
            try {
                $r2Url = trim((string) app(SystemSettingService::class)->get('r2', 'public_url', ''));
            } catch (\Throwable) {
                $r2Url = '';
            }
        }
        $r2Origin = '';
        if ($r2Url !== '') {
            $p = parse_url($r2Url);
            if (! empty($p['scheme']) && ! empty($p['host'])) {
                $r2Origin = ' '.$p['scheme'].'://'.$p['host'];
            }
        }

        $cspDirectives = [
            "default-src 'self'",
            "script-src 'self' 'nonce-{$nonce}' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://giscus.app{$devScriptSrc}",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com{$devStyleSrc}",
            "font-src 'self' data: https://fonts.gstatic.com",
            "img-src 'self' data: blob: https:{$r2Origin}",
            "media-src 'self' https:{$r2Origin}",
            "connect-src 'self' https://challenges.cloudflare.com https://cloudflareinsights.com https://static.cloudflareinsights.com https://giscus.app{$r2Origin}{$devConnectSrc}",
            "frame-src 'self' https://challenges.cloudflare.com https://giscus.app{$r2Origin}",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ];
        if ($request->isSecure()) {
            $cspDirectives[] = 'upgrade-insecure-requests';
        }
        $response->headers->set('Content-Security-Policy', implode('; ', $cspDirectives));

        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        // Strict no-index & no-cache on stealth admin routes
        $adminPrefix = config('portfolio.admin_prefix', 'platform');
        if ($request->is($adminPrefix) || $request->is($adminPrefix.'/*')) {
            $response->headers->set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
            $response->headers->set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
            $response->headers->set('Pragma', 'no-cache');
        }

        return $response;
    }
}
