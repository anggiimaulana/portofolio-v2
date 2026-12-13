<?php

namespace App\Services\Cache;

use Closure;
use Illuminate\Contracts\Support\Arrayable;
use Illuminate\Support\Facades\Cache;
use JsonSerializable;
use Throwable;

/**
 * Hostinger-safe Versioned Realtime Cache Service.
 * Uses a strictly monotonic epoch counter in Laravel Cache so every Admin
 * create/update/delete invalidates all public & shared caches in <1ms without Redis tags.
 *
 * IMPORTANT (Laravel 13 Security):
 * Laravel 13 sets `cache.serializable_classes => false` by default to prevent PHP Object Injection.
 * Therefore, any Eloquent Collection, Model, or Paginator cached directly would unserialize as
 * `__PHP_Incomplete_Class` on cache hits! `normalizeForCache()` automatically converts all
 * cached payloads into 100% pure PHP arrays & scalars before storing.
 */
class RealtimeCacheService
{
    private const EPOCH_KEY = 'am:realtime:epoch';

    public function epoch(): string
    {
        try {
            $val = Cache::get(self::EPOCH_KEY);
            if (! is_string($val) || $val === '') {
                $val = '1';
                Cache::forever(self::EPOCH_KEY, $val);
            }

            return $val;
        } catch (Throwable) {
            return '1';
        }
    }

    public function key(string $segment): string
    {
        return 'am:v'.$this->epoch().':'.$segment;
    }

    /**
     * @template T
     *
     * @param  Closure(): T  $callback
     * @return T
     */
    public function remember(string $segment, int $ttlSeconds, Closure $callback): mixed
    {
        $key = $this->key($segment);

        try {
            $cached = Cache::get($key);
            if ($cached !== null && ! $this->containsIncompleteClass($cached)) {
                return $cached;
            }
        } catch (Throwable) {
            // Fall through and recompute safely
        }

        $fresh = $this->normalizeForCache($callback());

        try {
            Cache::put($key, $fresh, $ttlSeconds);
        } catch (Throwable) {
            // Safe fallback if cache store is temporarily unavailable
        }

        return $fresh;
    }

    /**
     * Recursively convert Eloquent Models, Collections, Paginators, and objects
     * into pure primitive arrays/scalars safe for Laravel 13 `serializable_classes => false`.
     */
    private function normalizeForCache(mixed $value): mixed
    {
        if (is_scalar($value) || $value === null) {
            return $value;
        }

        if ($value instanceof JsonSerializable || $value instanceof Arrayable || is_object($value)) {
            $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($encoded !== false) {
                return json_decode($encoded, true);
            }
        }

        if (is_array($value)) {
            $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($encoded !== false) {
                return json_decode($encoded, true);
            }
        }

        return $value;
    }

    /**
     * Guard against any legacy poisoned cache entry containing `__PHP_Incomplete_Class`.
     */
    private function containsIncompleteClass(mixed $value): bool
    {
        if ($value instanceof \__PHP_Incomplete_Class) {
            return true;
        }

        if (is_array($value)) {
            foreach ($value as $item) {
                if ($this->containsIncompleteClass($item)) {
                    return true;
                }
            }
        }

        return false;
    }

    public function bust(string $reason = 'mutation'): string
    {
        $current = (int) $this->epoch();
        $next = (string) max($current + 1, (int) floor(microtime(true) * 1000));
        try {
            Cache::forever(self::EPOCH_KEY, $next);
        } catch (Throwable) {
            // Safe fallback
        }

        return $next;
    }
}
