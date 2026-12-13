<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

class LocaleMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $supported = config('portfolio.supported_locales', ['en', 'id']);
        $default = config('portfolio.default_locale', 'en');

        $queryLang = $request->query('lang');
        if (is_string($queryLang) && in_array($queryLang, $supported, true)) {
            $locale = $queryLang;
            if ($request->hasSession()) {
                $request->session()->put('locale', $locale);
            }
        } elseif ($request->hasSession() && in_array($request->session()->get('locale'), $supported, true)) {
            $locale = (string) $request->session()->get('locale');
        } elseif (in_array($request->cookie('am_locale'), $supported, true)) {
            $locale = (string) $request->cookie('am_locale');
        } else {
            $locale = $default;
        }

        App::setLocale($locale);

        return $next($request);
    }
}
