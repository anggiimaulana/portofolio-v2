<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Stealth Admin Prefix (Security by Non-Disclosure)
    |--------------------------------------------------------------------------
    | Never exposed in robots.txt, sitemaps, or public HTML links.
    | Accessing /login, /admin, or unauthenticated /{prefix}/* returns 404.
    */
    'admin_prefix' => trim((string) env('ADMIN_PREFIX', 'platform'), '/'),

    /*
    |--------------------------------------------------------------------------
    | Primary Canonical Site URL
    |--------------------------------------------------------------------------
    */
    'primary_url' => rtrim((string) env('APP_URL', 'https://anggimaulana.my.id'), '/'),

    /*
    |--------------------------------------------------------------------------
    | Default Locale & Supported Locales
    |--------------------------------------------------------------------------
    */
    'default_locale' => env('PORTFOLIO_DEFAULT_LOCALE', 'en'),
    'supported_locales' => ['en', 'id'],

    /*
    |--------------------------------------------------------------------------
    | Trusted Reverse Proxies (Cloudflare Edge + Loopback)
    |--------------------------------------------------------------------------
    */
    'trusted_proxies' => [
        '127.0.0.1',
        '::1',
        // Cloudflare IPv4
        '173.245.48.0/20',
        '103.21.244.0/22',
        '103.22.200.0/22',
        '103.31.4.0/22',
        '141.101.64.0/18',
        '108.162.192.0/18',
        '190.93.240.0/20',
        '188.114.96.0/20',
        '197.234.240.0/22',
        '198.41.128.0/17',
        '162.158.0.0/15',
        '104.16.0.0/13',
        '104.24.0.0/14',
        '172.64.0.0/13',
        '131.0.72.0/22',
        // Cloudflare IPv6
        '2400:cb00::/32',
        '2606:4700::/32',
        '2803:f800::/32',
        '2405:b500::/32',
        '2405:8100::/32',
        '2a06:98c0::/29',
        '2c0f:f248::/32',
    ],

    /*
    |--------------------------------------------------------------------------
    | Upload Security Limits
    |--------------------------------------------------------------------------
    */
    'upload' => [
        'max_image_bytes' => 10 * 1024 * 1024, // 10 MB
        'max_file_bytes' => 25 * 1024 * 1024,  // 25 MB
        'allowed_extensions' => [
            'jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif',
            'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf',
            'csv', 'txt', 'md', 'json', 'yaml', 'yml',
            'zip', 'tar', 'gz', 'tgz', '7z', 'rar', 'mp3', 'mp4', 'webm',
        ],
        'blocked_extensions' => [
            'php', 'phtml', 'phar', 'php3', 'php4', 'php5', 'php7', 'php8',
            'sh', 'bash', 'exe', 'dll', 'bat', 'cmd', 'ps1', 'vbs', 'com',
            'js', 'mjs', 'cjs', 'html', 'htm', 'xhtml', 'svg', 'svgz', 'xml', 'xslt',
            'htaccess', 'htpasswd', 'ini', 'env', 'sqlite', 'db',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Default Chatbot Quota (Overridden live by system_settings in DB)
    |--------------------------------------------------------------------------
    */
    'chatbot' => [
        'default_max_questions' => 10,
        'default_cooldown_minutes' => 360, // 6 hours
        'default_memory_window' => 8,
        'default_top_k' => 5,
        'default_similarity_threshold' => 0.22,
    ],
];
