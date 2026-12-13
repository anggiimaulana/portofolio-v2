<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        // Automatically enforce HTTPS-only Secure session cookie flag when served over TLS
        if (! $this->app->runningInConsole() && request()->isSecure() && config('session.secure') === null) {
            Config::set('session.secure', true);
        }

        RateLimiter::for('admin-login', function (Request $request) {
            $email = strtolower((string) $request->input('email', ''));

            return [
                Limit::perMinutes(15, 5)->by('login-ip:'.$request->ip()),
                Limit::perMinutes(15, 5)->by('login-email:'.$email.'|'.$request->ip()),
            ];
        });

        RateLimiter::for('admin-2fa', function (Request $request) {
            $pendingId = (string) ($request->user()?->id ?? ($request->hasSession() ? $request->session()->get('pending_2fa_user_id', '') : ''));

            return [
                Limit::perMinutes(15, 5)->by('2fa-ip:'.$request->ip()),
                Limit::perMinutes(15, 5)->by('2fa-user:'.$pendingId.'|'.$request->ip()),
            ];
        });

        RateLimiter::for('contact-submit', function (Request $request) {
            return Limit::perMinutes(10, 3)->by('contact:'.$request->ip());
        });

        RateLimiter::for('public-engage', function (Request $request) {
            return Limit::perMinute(20)->by('engage:'.$request->ip());
        });

        RateLimiter::for('public-read-heavy', function (Request $request) {
            return Limit::perMinute(35)->by('heavy-read:'.$request->ip());
        });

        RateLimiter::for('telemetry-hit', function (Request $request) {
            return Limit::perMinute(60)->by('telemetry:'.$request->ip());
        });

        RateLimiter::for('test-connection', function (Request $request) {
            return Limit::perMinute(15)->by('test-conn:'.($request->user()?->id ?? $request->ip()));
        });

        RateLimiter::for('chatbot-status', function (Request $request) {
            return Limit::perMinute(40)->by('chat-status:'.$request->ip());
        });

        RateLimiter::for('chatbot-ask', function (Request $request) {
            $user = $request->user();
            $isVerifiedAdmin = $user && (
                empty($user->two_factor_confirmed_at)
                || ($request->hasSession() && (bool) $request->session()->get('two_factor_verified', false))
            );
            if ($isVerifiedAdmin) {
                return Limit::none();
            }

            return Limit::perMinute(10)->by('chat-burst:'.$request->ip());
        });
    }
}
