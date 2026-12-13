<?php

namespace App\Support;

use Illuminate\Support\Str;

class SearchSanitizer
{
    /**
     * Escape SQL LIKE wildcards (`\`, `%`, `_`) and clamp length to prevent wildcard table-scan DoS.
     */
    public static function escapeLike(?string $value, int $maxLength = 100): string
    {
        $clean = trim((string) $value);
        if ($clean === '') {
            return '';
        }

        $clamped = Str::limit($clean, $maxLength, '');

        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $clamped);
    }

    /**
     * Prevent CSV / Spreadsheet Formula Injection (CWE-1236) on exported strings.
     */
    public static function neutralizeCsvCell(mixed $value): string
    {
        $str = is_scalar($value) || $value === null
            ? (string) $value
            : (string) json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if ($str !== '' && preg_match('/^[\t\r\n ]*[=+\-@]/', $str)) {
            return "'".$str;
        }

        return $str;
    }

    /**
     * Validate external/link URL schemes strictly against an explicit allowlist.
     */
    public static function isSafeDisplayUrl(?string $url, bool $allowRelative = false): bool
    {
        $trimmed = trim((string) $url);
        if ($trimmed === '') {
            return false;
        }

        if ($allowRelative && str_starts_with($trimmed, '/') && ! str_starts_with($trimmed, '//')) {
            return true;
        }

        $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https', 'mailto', 'tel'], true);
    }
}
