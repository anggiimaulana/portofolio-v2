<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class StealthAdminMiddleware
{
    /**
     * Security by non-disclosure:
     * Unauthenticated visitors attempting to enumerate /{admin_prefix}/* receive 404 Not Found
     * instead of a leaky 302 redirect to the login page.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! Auth::check()) {
            abort(404);
        }

        $user = Auth::user();
        if ($user && ! empty($user->two_factor_confirmed_at) && ! $request->session()->get('two_factor_verified', false)) {
            $prefix = config('portfolio.admin_prefix', 'platform');
            if (! $request->is($prefix.'/2fa*') && ! $request->is($prefix.'/logout')) {
                return redirect()->to('/'.$prefix.'/2fa');
            }
        }

        return $next($request);
    }
}
