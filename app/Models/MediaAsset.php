<?php

namespace App\Models;

use App\Services\Settings\SystemSettingService;
use Illuminate\Database\Eloquent\Model;

class MediaAsset extends Model
{
    protected $guarded = [];

    protected $appends = ['url'];

    public function getUrlAttribute(): string
    {
        if ($this->visibility === 'private') {
            return url('/media/private/'.$this->id);
        }

        if ($this->disk === 'r2') {
            $cdn = rtrim((string) app(SystemSettingService::class)->get('r2', 'public_url', env('R2_PUBLIC_URL', '')), '/');
            if ($cdn !== '') {
                return $cdn.'/'.ltrim($this->path, '/');
            }
        }

        return '/storage/'.ltrim($this->path, '/');
    }
}
