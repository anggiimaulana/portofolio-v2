@php
    $code = (int) ($status ?? (isset($exception) && method_exists($exception, 'getStatusCode') ? $exception->getStatusCode() : 500));
    $palette = match ($code) {
        401 => ['bg' => '#FBBF24', 'fg' => '#0F172A', 'badge' => 'AUTH REQUIRED', 'label' => 'UNAUTHORIZED'],
        403 => ['bg' => '#BE123C', 'fg' => '#FFFFFF', 'badge' => 'ACCESS RESTRICTED', 'label' => 'FORBIDDEN'],
        404 => ['bg' => '#1D4ED8', 'fg' => '#FFFFFF', 'badge' => 'ROUTE MISSING', 'label' => 'NOT FOUND'],
        419 => ['bg' => '#F97316', 'fg' => '#0F172A', 'badge' => 'TOKEN EXPIRED', 'label' => 'SESSION EXPIRED'],
        429 => ['bg' => '#FACC15', 'fg' => '#0F172A', 'badge' => 'RATE LIMITED', 'label' => 'TOO MANY REQUESTS'],
        503 => ['bg' => '#0284C7', 'fg' => '#FFFFFF', 'badge' => 'MAINTENANCE MODE', 'label' => 'SERVICE UNAVAILABLE'],
        default => $code >= 500
            ? ['bg' => '#B91C1C', 'fg' => '#FFFFFF', 'badge' => 'SYSTEM FAULT', 'label' => 'SERVER ERROR']
            : ['bg' => '#334155', 'fg' => '#FFFFFF', 'badge' => 'REQUEST NOTICE', 'label' => 'CLIENT ERROR'],
    };
@endphp
<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>{{ $code }} — @yield('title', $palette['label']) | Anggi Maulana</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background-color: #F4F7FC;
            background-image: linear-gradient(to right, rgba(29,78,216,.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(29,78,216,.07) 1px, transparent 1px);
            background-size: 32px 32px;
            color: #0F172A;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.25rem;
        }
        .card {
            width: 100%;
            max-width: 820px;
            background: #FCFDFE;
            border: 2px solid #0F172A;
            border-radius: 10px;
            box-shadow: 6px 6px 0 #0F172A;
            overflow: hidden;
        }
        .topbar {
            padding: 0.75rem 1.25rem;
            background: #EAF1FB;
            border-bottom: 2px solid #0F172A;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 0.75rem;
            font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
            font-size: 0.75rem;
            font-weight: 700;
        }
        .brand { color: #1D4ED8; text-decoration: none; letter-spacing: 0.08em; }
        .pill { background: #0F172A; color: #FFFFFF; padding: 0.2rem 0.55rem; border-radius: 4px; }
        .grid { display: grid; grid-template-columns: 1fr; }
        @media (min-width: 720px) { .grid { grid-template-columns: 5fr 7fr; } }
        .visual {
            background: {{ $palette['bg'] }};
            color: {{ $palette['fg'] }};
            padding: 2rem 1.5rem;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 0.85rem;
            text-align: center;
            border-bottom: 2px solid #0F172A;
        }
        @media (min-width: 720px) {
            .visual { border-bottom: 0; border-right: 2px solid #0F172A; }
        }
        .code { font-size: 4.5rem; font-weight: 800; line-height: 1; letter-spacing: -0.04em; }
        .label { font-family: ui-monospace, monospace; font-size: 0.75rem; font-weight: 700; letter-spacing: 0.18em; opacity: 0.9; }
        .badge {
            font-family: ui-monospace, monospace;
            font-size: 0.7rem;
            font-weight: 800;
            padding: 0.25rem 0.65rem;
            background: #FFFFFF;
            color: #0F172A;
            border: 2px solid #0F172A;
            border-radius: 6px;
        }
        .content { padding: 2rem 1.75rem; display: flex; flex-direction: column; gap: 1.25rem; }
        h1 { font-size: 1.65rem; font-weight: 800; line-height: 1.2; }
        p.desc { color: #475569; font-size: 0.95rem; line-height: 1.65; }
        .actions { display: flex; flex-wrap: wrap; gap: 0.65rem; }
        .btn {
            display: inline-flex;
            align-items: center;
            gap: 0.45rem;
            padding: 0.6rem 1.05rem;
            border: 2px solid #0F172A;
            border-radius: 6px;
            box-shadow: 3px 3px 0 #0F172A;
            font-size: 0.85rem;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
        }
        .btn-primary { background: #1D4ED8; color: #FFFFFF; }
        .btn-secondary { background: #EAF1FB; color: #0F172A; }
        .links {
            padding-top: 1rem;
            border-top: 2px solid #0F172A;
            display: flex;
            flex-wrap: wrap;
            gap: 0.5rem;
        }
        .chip {
            padding: 0.35rem 0.7rem;
            border: 2px solid #0F172A;
            border-radius: 6px;
            background: #EAF1FB;
            color: #0F172A;
            font-size: 0.75rem;
            font-weight: 700;
            text-decoration: none;
        }
    </style>
</head>
<body>
    <main class="card">
        <div class="topbar">
            <a href="/" class="brand">ANGGI.DEV</a>
            <span class="pill">HTTP {{ $code }}</span>
        </div>
        <div class="grid">
            <section class="visual">
                <span class="badge">{{ $palette['badge'] }}</span>
                <div class="code">{{ $code }}</div>
                <div class="label">{{ $palette['label'] }}</div>
            </section>
            <section class="content">
                <div>
                    <h1>@yield('title', $palette['label'])</h1>
                    <p class="desc" style="margin-top:0.6rem;">@yield('message', 'Terjadi kendala saat memuat halaman ini. Silakan kembali ke beranda atau coba muat ulang.')</p>
                </div>
                <div class="actions">
                    <a href="/" class="btn btn-primary">Ke Beranda</a>
                    <button type="button" id="reload-btn" class="btn btn-secondary">Muat Ulang</button>
                    <a href="/contact" class="btn btn-secondary">Kontak</a>
                </div>
                <script nonce="{{ \Illuminate\Support\Facades\Vite::cspNonce() }}">
                    document.getElementById('reload-btn')?.addEventListener('click', function () { window.location.reload(); });
                </script>
                <nav class="links">
                    <a href="/projects" class="chip">Proyek</a>
                    <a href="/blog" class="chip">Blog</a>
                    <a href="/experience" class="chip">Pengalaman</a>
                    <a href="/resume" class="chip">Resume</a>
                    <a href="/skills" class="chip">Keahlian</a>
                </nav>
            </section>
        </div>
    </main>
</body>
</html>
