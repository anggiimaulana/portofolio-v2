<?php

namespace App\Services\Settings;

use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Throwable;

class SystemSettingService
{
    private const CACHE_KEY = 'portfolio_system_settings_v1';

    public function allRaw(): array
    {
        return Cache::remember(self::CACHE_KEY, 300, function () {
            try {
                $rows = DB::table('system_settings')->get();
                $out = [];
                foreach ($rows as $row) {
                    $val = $row->value;
                    if ($row->is_encrypted && $val !== null && $val !== '') {
                        try {
                            $val = Crypt::decryptString($val);
                        } catch (Throwable) {
                            $val = '';
                        }
                    }
                    $out[$row->group][$row->key] = [
                        'value' => $val,
                        'is_encrypted' => (bool) $row->is_encrypted,
                    ];
                }

                return $out;
            } catch (Throwable) {
                return [];
            }
        });
    }

    public function get(string $group, string $key, mixed $default = null): mixed
    {
        $all = $this->allRaw();
        if (! isset($all[$group][$key])) {
            return $default;
        }

        $value = $all[$group][$key]['value'];
        if ($value === null || $value === '') {
            return $default;
        }

        return $value;
    }

    public function getBool(string $group, string $key, bool $default = false): bool
    {
        $val = $this->get($group, $key, $default);
        if (is_bool($val)) {
            return $val;
        }

        return in_array(strtolower((string) $val), ['1', 'true', 'yes', 'on'], true);
    }

    public function getInt(string $group, string $key, int $default = 0): int
    {
        return (int) $this->get($group, $key, $default);
    }

    public function getGroup(string $group, bool $maskSecrets = false): array
    {
        $all = $this->allRaw();
        $items = $all[$group] ?? [];
        $result = [];

        foreach ($items as $key => $meta) {
            $val = $meta['value'];
            if ($maskSecrets && $meta['is_encrypted']) {
                $result[$key] = $val ? self::maskSecret((string) $val) : '';
                $result[$key.'_configured'] = ! empty($val);
            } else {
                $result[$key] = $val;
            }
        }

        return $result;
    }

    public function set(string $group, string $key, mixed $value, bool $encrypt = false): void
    {
        $stored = is_array($value) ? json_encode($value) : (string) ($value ?? '');

        // Do not overwrite an existing secret with a masked placeholder
        if ($encrypt && str_contains($stored, '****')) {
            return;
        }

        if ($encrypt && $stored !== '') {
            $stored = Crypt::encryptString($stored);
        }

        DB::table('system_settings')->updateOrInsert(
            ['group' => $group, 'key' => $key],
            [
                'value' => $stored,
                'is_encrypted' => $encrypt,
                'updated_by' => Auth::id(),
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );

        $this->clearCache();
    }

    public function setGroup(string $group, array $values, array $encryptedKeys = []): void
    {
        foreach ($values as $key => $value) {
            if (str_ends_with((string) $key, '_configured')) {
                continue;
            }
            $isEncrypted = in_array($key, $encryptedKeys, true);
            if ($isEncrypted && ($value === null || $value === '' || str_contains((string) $value, '****'))) {
                continue;
            }
            $this->set($group, (string) $key, $value, $isEncrypted);
        }
    }

    public function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    public static function maskSecret(string $secret): string
    {
        $len = strlen($secret);
        if ($len <= 8) {
            return '********';
        }

        return substr($secret, 0, 4).'****'.substr($secret, -4);
    }
}
