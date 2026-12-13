<?php

namespace App\Services\Security;

use InvalidArgumentException;

class AntiSsrfValidator
{
    public function assertSafeUrl(string $url, bool $requireHttps = false): string
    {
        $url = trim($url);
        if ($url === '' || preg_match('/[\x00-\x1f\x7f]/', $url)) {
            throw new InvalidArgumentException('URL mengandung karakter tidak valid.');
        }

        $parts = parse_url($url);

        if (! is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
            throw new InvalidArgumentException('URL tidak valid atau tidak lengkap.');
        }

        // Reject userinfo (@) credential smuggling such as http://trusted@127.0.0.1
        if (isset($parts['user']) || isset($parts['pass'])) {
            throw new InvalidArgumentException('URL dengan kredensial userinfo ditolak demi keamanan (Anti-SSRF).');
        }

        $scheme = strtolower($parts['scheme']);
        if ($requireHttps && $scheme !== 'https') {
            throw new InvalidArgumentException('URL wajib menggunakan protokol HTTPS.');
        }

        if (! in_array($scheme, ['http', 'https'], true)) {
            throw new InvalidArgumentException('Skema URL tidak diizinkan.');
        }

        $host = strtolower(trim($parts['host'], '[]'));

        if (in_array($host, ['localhost', 'localhost.localdomain', '0.0.0.0', '::', '::1', 'metadata.google.internal', 'metadata'], true)
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.internal')
            || str_ends_with($host, '.localhost')) {
            throw new InvalidArgumentException('Host internal/lokal diblokir demi keamanan (Anti-SSRF).');
        }

        $ips = [];
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            $ips[] = $host;
        } else {
            $records = @dns_get_record($host, DNS_A | DNS_AAAA);
            if (is_array($records)) {
                foreach ($records as $record) {
                    if (! empty($record['ip'])) {
                        $ips[] = $record['ip'];
                    }
                    if (! empty($record['ipv6'])) {
                        $ips[] = $record['ipv6'];
                    }
                }
            }
            if (empty($ips)) {
                $fallbackIp = @gethostbyname($host);
                if ($fallbackIp && $fallbackIp !== $host && filter_var($fallbackIp, FILTER_VALIDATE_IP)) {
                    $ips[] = $fallbackIp;
                }
            }
        }

        foreach ($ips as $ip) {
            if ($this->isDisallowedIp($ip)) {
                throw new InvalidArgumentException('Alamat IP tujuan termasuk jaringan privat/terlarang (Anti-SSRF).');
            }
        }

        return $url;
    }

    private function isDisallowedIp(string $ip): bool
    {
        // Unwrap IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1 or ::ffff:7f00:1
        $packed = @inet_pton($ip);
        if ($packed !== false && strlen($packed) === 16) {
            if (substr($packed, 0, 12) === str_repeat("\x00", 10)."\xff\xff") {
                $ipv4 = @inet_ntop(substr($packed, 12, 4));
                if ($ipv4 !== false) {
                    $ip = $ipv4;
                }
            }
        }

        if (! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return true;
        }

        // Explicitly block CGNAT 100.64.0.0/10 (RFC 6598) & Alibaba/Cloud metadata 100.100.100.200
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $long = ip2long($ip);
            if ($long !== false) {
                $cgnatStart = ip2long('100.64.0.0');
                $cgnatEnd = ip2long('100.127.255.255');
                if ($long >= $cgnatStart && $long <= $cgnatEnd) {
                    return true;
                }
            }
        }

        return false;
    }

    public function isSafeUrl(string $url, bool $requireHttps = false): bool
    {
        try {
            $this->assertSafeUrl($url, $requireHttps);

            return true;
        } catch (InvalidArgumentException) {
            return false;
        }
    }
}
