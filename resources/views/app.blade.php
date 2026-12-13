<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" class="scroll-smooth">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">

    @php
        $seo = $page['props']['seo'] ?? [];
        $siteName = $page['props']['site']['name'] ?? config('app.name', 'Anggi Maulana');
        $cleanSiteName = trim(preg_split('/\s*[|—–]\s*/u', (string) $siteName, 2)[0] ?? '') ?: 'Anggi Maulana';
        $metaTitle = $seo['title'] ?? $siteName;
        $metaDescription = $seo['description'] ?? 'AI/ML & Fullstack Software Engineer Portfolio — Machine Learning, Flutter Mobile, and Scalable Web Systems.';
        $primaryBase = rtrim((string) config('portfolio.primary_url', url('/')), '/');
        $canonical = $seo['canonical'] ?? url()->current();
        $cacheV = $page['props']['cacheEpoch'] ?? '1';
        $localeCode = app()->getLocale();
        $ogImageRaw = $seo['og_image'] ?? "{$primaryBase}/og-card/page/home.jpg?lang={$localeCode}&v={$cacheV}";
        $ogImage = str_starts_with((string) $ogImageRaw, 'http://') || str_starts_with((string) $ogImageRaw, 'https://')
            ? $ogImageRaw
            : $primaryBase.'/'.ltrim((string) $ogImageRaw, '/');
        $ogImageType = str_ends_with(strtolower((string) parse_url($ogImage, PHP_URL_PATH)), '.png') ? 'image/png' : 'image/jpeg';
        $ogType = $seo['og_type'] ?? 'website';
        $robots = $seo['robots'] ?? 'index, follow';
        $jsonLdList = $seo['json_ld'] ?? [];
        $hreflang = $seo['hreflang'] ?? [];
        $siteTheme = $page['props']['site']['theme'] ?? [];
        $themePrimary = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($siteTheme['primary_blue'] ?? '')) ? $siteTheme['primary_blue'] : '#1D4ED8';
        $themeSky = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($siteTheme['accent_sky'] ?? '')) ? $siteTheme['accent_sky'] : '#0284C7';
        $themeCanvas = preg_match('/^#[0-9a-fA-F]{6}$/', (string) ($siteTheme['canvas_light'] ?? '')) ? $siteTheme['canvas_light'] : '#F4F7FC';
        $defaultMode = ($siteTheme['default_mode'] ?? 'light') === 'dark' ? 'dark' : 'light';
    @endphp

    <title inertia>{{ $metaTitle }}</title>
    <meta name="description" content="{{ $metaDescription }}">
    <meta name="robots" content="{{ $robots }}">
    <meta name="theme-color" content="{{ $themePrimary }}">
    <link rel="canonical" href="{{ $canonical }}">
    <link rel="icon" type="image/x-icon" href="/favicon.ico">
    <link rel="icon" type="image/png" sizes="64x64" href="{{ $seo['favicon'] ?? '/favicon-64.png' }}">

    @foreach($hreflang as $langCode => $href)
        <link rel="alternate" hreflang="{{ $langCode }}" href="{{ $href }}">
    @endforeach

    <meta property="og:title" content="{{ $metaTitle }}">
    <meta property="og:description" content="{{ $metaDescription }}">
    <meta property="og:type" content="{{ $ogType }}">
    <meta property="og:url" content="{{ $canonical }}">
    <meta property="og:locale" content="{{ $localeCode === 'id' ? 'id_ID' : 'en_US' }}">
    <meta property="og:image" content="{{ $ogImage }}">
    <meta property="og:image:secure_url" content="{{ $ogImage }}">
    <meta property="og:image:type" content="{{ $ogImageType }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="{{ $metaTitle }}">
    <meta property="og:site_name" content="{{ $cleanSiteName }}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $metaTitle }}">
    <meta name="twitter:description" content="{{ $metaDescription }}">
    <meta name="twitter:image" content="{{ $ogImage }}">
    <meta name="twitter:image:alt" content="{{ $metaTitle }}">

    <link rel="preload" as="font" type="font/woff2" href="/fonts/space-grotesk-var-latin.woff2" crossorigin>
    <link rel="preload" as="font" type="font/woff2" href="/fonts/plus-jakarta-sans-var-latin.woff2" crossorigin>
    @php
        $heroPreload = $seo['preload_image'] ?? (($page['component'] ?? '') === 'Public/Home' ? ($page['props']['site']['profile']['hero_photos_json'][0]['url'] ?? null) : null);
    @endphp
    @if(!empty($heroPreload))
        <link rel="preload" as="image" href="{{ $heroPreload }}" fetchpriority="high">
    @endif

    @foreach($jsonLdList as $schema)
        <script type="application/ld+json">{!! str_replace('<', '\u003c', json_encode($schema, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) !!}</script>
    @endforeach

    <style id="dynamic-theme-vars">
        :root:not(.dark) {
            --am-brand-blue: {{ $themePrimary }};
            --am-brand-sky: {{ $themeSky }};
            --am-canvas: {{ $themeCanvas }};
        }
    </style>

    <script nonce="{{ \Illuminate\Support\Facades\Vite::cspNonce() }}">
        (function() {
            try {
                var saved = localStorage.getItem('am_theme');
                var def = '{{ $defaultMode }}';
                if (saved === 'dark' || (!saved && def === 'dark')) {
                    document.documentElement.classList.add('dark');
                } else {
                    document.documentElement.classList.remove('dark');
                }
            } catch (e) {}
        })();
    </script>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.tsx'])
    @inertiaHead
</head>
<body class="bg-canvas text-ink antialiased selection:bg-brand-blue selection:text-white">
    @inertia
</body>
</html>
