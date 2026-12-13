<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\LocaleMiddleware;
use App\Http\Middleware\MaintenanceModeMiddleware;
use App\Http\Middleware\SecurityHeadersMiddleware;
use App\Http\Middleware\StealthAdminMiddleware;
use App\Services\Security\AuditTrackerService;
use App\Support\TrustedCloudflareProxies;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(
            at: TrustedCloudflareProxies::cidrs(),
            headers: Request::HEADER_X_FORWARDED_FOR
                | Request::HEADER_X_FORWARDED_HOST
                | Request::HEADER_X_FORWARDED_PORT
                | Request::HEADER_X_FORWARDED_PROTO
        );

        $middleware->web(append: [
            LocaleMiddleware::class,
            SecurityHeadersMiddleware::class,
            MaintenanceModeMiddleware::class,
            HandleInertiaRequests::class,
        ]);

        $middleware->alias([
            'stealth.admin' => StealthAdminMiddleware::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (Throwable $e, Request $request) {
            if ($e instanceof ValidationException) {
                return null;
            }

            $status = match (true) {
                $e instanceof TokenMismatchException => 419,
                $e instanceof AuthenticationException => 401,
                $e instanceof ThrottleRequestsException => 429,
                $e instanceof HttpExceptionInterface => $e->getStatusCode(),
                default => 500,
            };

            $tracker = app(AuditTrackerService::class);
            $referenceId = null;

            if ($status >= 500) {
                $referenceId = $tracker->logError($e, $status, $request);
            } elseif (in_array($status, [400, 401, 403, 404, 419, 429], true)) {
                $tracker->logGuest('http_error', $request, $status, [
                    'status_code' => $status,
                ]);
            }

            $reqLang = strtolower((string) ($request->query('lang') ?: $request->cookie('am_locale', '')));
            if (! in_array($reqLang, ['en', 'id'], true) && $request->hasSession()) {
                $reqLang = strtolower((string) $request->session()->get('locale', ''));
            }
            $locale = in_array($reqLang, ['en', 'id'], true) ? $reqLang : app()->getLocale();
            app()->setLocale($locale);
            $retryAfter = null;
            if ($e instanceof ThrottleRequestsException) {
                $headers = $e->getHeaders();
                $retryAfter = isset($headers['Retry-After']) ? (int) $headers['Retry-After'] : 60;
            }

            $copy = match ($status) {
                400 => [
                    'en' => ['Bad Request', 'The request could not be understood or contains invalid parameters. Please check your input and try again.'],
                    'id' => ['Permintaan Tidak Valid', 'Permintaan tidak dapat diproses karena parameter tidak valid. Silakan periksa kembali dan coba lagi.'],
                ],
                401 => [
                    'en' => ['Authentication Required', 'You need valid authorization to access this resource. Please verify your credentials or return to the public portfolio.'],
                    'id' => ['Autentikasi Diperlukan', 'Anda memerlukan otorisasi yang sah untuk mengakses halaman ini. Bagian publik tetap dapat diakses bebas.'],
                ],
                402 => [
                    'en' => ['Payment Required', 'Access to this resource requires an active entitlement or valid authorization.'],
                    'id' => ['Akses Berbayar Diperlukan', 'Akses menuju sumber daya ini memerlukan izin atau aktivasi khusus.'],
                ],
                403 => [
                    'en' => ['Access Restricted', 'You do not have permission to view or perform this action on the requested resource.'],
                    'id' => ['Akses Dibatasi', 'Anda tidak memiliki izin untuk membuka atau melakukan aksi pada sumber daya ini.'],
                ],
                404 => [
                    'en' => ['Page Not Found', 'The page, project, or article you are looking for may have moved or does not exist.'],
                    'id' => ['Halaman Tidak Ditemukan', 'Halaman, proyek, atau artikel yang Anda cari mungkin telah dipindahkan atau tidak tersedia.'],
                ],
                405 => [
                    'en' => ['Method Not Allowed', 'This route does not support the HTTP request method used. Please navigate through standard site links.'],
                    'id' => ['Metode Tidak Diizinkan', 'Rute ini tidak mendukung metode permintaan HTTP yang digunakan. Silakan akses melalui navigasi resmi situs.'],
                ],
                408 => [
                    'en' => ['Request Timeout', 'The server timed out waiting for the request to complete. Check your network and try again.'],
                    'id' => ['Waktu Permintaan Habis', 'Server menunggu terlalu lama hingga koneksi terputus. Periksa jaringan Anda lalu coba kembali.'],
                ],
                410 => [
                    'en' => ['Resource Permanently Removed', 'The requested page or resource has been permanently retired and is no longer available.'],
                    'id' => ['Konten Dihapus Permanen', 'Halaman atau konten yang Anda cari telah dinonaktifkan permanen dan tidak lagi tersedia.'],
                ],
                419 => [
                    'en' => ['Session Expired', 'Your security session has expired due to inactivity. Refresh the page to continue safely.'],
                    'id' => ['Sesi Keamanan Kedaluwarsa', 'Sesi keamanan Anda telah berakhir karena tidak aktif. Muat ulang halaman untuk melanjutkan dengan aman.'],
                ],
                422 => [
                    'en' => ['Unprocessable Data', 'Some submitted data could not be validated. Please review your input and try again.'],
                    'id' => ['Data Tidak Dapat Diproses', 'Beberapa data yang dikirim tidak lolos validasi. Mohon periksa kembali isian Anda.'],
                ],
                429 => [
                    'en' => ['Too Many Requests', 'You have reached the request limit for now. Please wait until the cooldown finishes before trying again.'],
                    'id' => ['Terlalu Banyak Permintaan', 'Anda telah mencapai batas permintaan sementara. Mohon tunggu hingga hitungan mundur selesai sebelum mencoba lagi.'],
                ],
                502 => [
                    'en' => ['Bad Gateway', 'An upstream relay returned an invalid response. Please wait a few seconds and refresh the page.'],
                    'id' => ['Gangguan Gateway', 'Layanan perantara mengembalikan respons tidak valid. Tunggu beberapa detik lalu muat ulang halaman.'],
                ],
                503 => [
                    'en' => ['Service Temporarily Unavailable', 'The system is undergoing scheduled maintenance or optimization. Please check back shortly.'],
                    'id' => ['Layanan Sedang Pemeliharaan', 'Sistem sedang dalam pemeliharaan atau optimasi sementara. Silakan coba beberapa saat lagi.'],
                ],
                504 => [
                    'en' => ['Gateway Timeout', 'An upstream service took too long to respond. Please retry in a few moments.'],
                    'id' => ['Batas Waktu Gateway Habis', 'Layanan upstream membutuhkan waktu terlalu lama untuk merespons. Silakan coba kembali sebentar lagi.'],
                ],
                default => $status >= 500
                    ? [
                        'en' => ['Internal Server Error', 'An unexpected issue occurred while processing your request. Our incident log has recorded this safely.'],
                        'id' => ['Terjadi Gangguan Sistem', 'Terjadi kendala tak terduga saat memproses permintaan Anda. Kejadian ini telah tercatat aman di log insiden.'],
                    ]
                    : [
                        'en' => ["Request Error ({$status})", 'The request could not be completed. Please return to the homepage or try again.'],
                        'id' => ["Kendala Permintaan ({$status})", 'Permintaan tidak dapat diselesaikan saat ini. Silakan kembali ke beranda atau coba lagi.'],
                    ],
            };

            [$title, $message] = $copy[$locale] ?? $copy['en'];

            // Zero technical leak for JSON/API requests
            if ($request->is('api/*') || ($request->expectsJson() && ! $request->header('X-Inertia'))) {
                return response()->json([
                    'ok' => false,
                    'status' => $status,
                    'title' => $title,
                    'message' => $message,
                    'reference_id' => $referenceId,
                    'retry_after' => $retryAfter,
                ], $status);
            }

            $popularLinks = [
                ['label' => $locale === 'id' ? 'Beranda' : 'Home', 'href' => '/'],
                ['label' => $locale === 'id' ? 'Proyek' : 'Projects', 'href' => '/projects'],
                ['label' => 'Blog', 'href' => '/blog'],
                ['label' => $locale === 'id' ? 'Pengalaman' : 'Experience', 'href' => '/experience'],
                ['label' => 'Resume / CV', 'href' => '/resume'],
                ['label' => $locale === 'id' ? 'Kontak' : 'Contact', 'href' => '/contact'],
            ];

            return Inertia::render('Errors/ErrorPage', [
                'locale' => $locale,
                'status' => $status,
                'title' => $title,
                'message' => $message,
                'referenceId' => $referenceId,
                'retryAfter' => $retryAfter,
                'requestPath' => $request->getPathInfo(),
                'popularLinks' => $popularLinks,
                'seo' => [
                    'title' => "{$status} — {$title}",
                    'robots' => 'noindex, nofollow',
                ],
            ])->toResponse($request)->setStatusCode($status);
        });
    })->create();
