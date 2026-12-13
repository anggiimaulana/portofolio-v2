<?php

namespace App\Services\Media;

use App\Models\MediaAsset;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Settings\SystemSettingService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Throwable;

class MediaStorageService
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly AntiSsrfValidator $ssrf,
    ) {}

    public function configureDynamicR2Disk(): bool
    {
        $enabled = $this->settings->getBool('r2', 'enabled', false);
        $key = (string) $this->settings->get('r2', 'access_key_id', env('R2_ACCESS_KEY_ID', ''));
        $secret = (string) $this->settings->get('r2', 'secret_access_key', env('R2_SECRET_ACCESS_KEY', ''));
        $bucket = (string) $this->settings->get('r2', 'bucket', env('R2_BUCKET', ''));
        $endpoint = (string) $this->settings->get('r2', 'endpoint', env('R2_ENDPOINT', ''));
        $publicUrl = (string) $this->settings->get('r2', 'public_url', env('R2_PUBLIC_URL', ''));
        $region = (string) $this->settings->get('r2', 'region', env('R2_DEFAULT_REGION', 'auto'));

        if (! $enabled || $key === '' || $secret === '' || $bucket === '' || $endpoint === '') {
            return false;
        }

        Config::set('filesystems.disks.r2', [
            'driver' => 's3',
            'key' => $key,
            'secret' => $secret,
            'region' => $region ?: 'auto',
            'bucket' => $bucket,
            'url' => rtrim($publicUrl, '/'),
            'endpoint' => rtrim($endpoint, '/'),
            'use_path_style_endpoint' => false,
            'visibility' => 'public',
            'throw' => true,
        ]);

        Storage::forgetDisk('r2');

        return true;
    }

    public function activeDisk(): string
    {
        return $this->configureDynamicR2Disk() ? 'r2' : 'public';
    }

    public function upload(
        UploadedFile $file,
        string $folder = 'general',
        string $visibility = 'public',
        ?string $altEn = null,
        ?string $altId = null,
        bool $convertImagesToWebp = true
    ): MediaAsset {
        $origName = $file->getClientOriginalName();
        if (str_contains($origName, "\0") || preg_match('/\.(php\d*|phtml|phar|sh|exe|dll|bat|cmd|ps1|js|mjs|html?|svgz?|xml)\./i', $origName)) {
            throw new InvalidArgumentException('Nama file mengandung ekstensi ganda berbahaya dan ditolak oleh Upload Firewall.');
        }

        $ext = strtolower($file->getClientOriginalExtension());
        $allowed = config('portfolio.upload.allowed_extensions', []);
        $blocked = config('portfolio.upload.blocked_extensions', []);

        if ($ext === '' || in_array($ext, $blocked, true) || ! in_array($ext, $allowed, true)) {
            throw new InvalidArgumentException("Ekstensi file .{$ext} tidak diizinkan oleh Upload Firewall.");
        }

        $isImage = in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic', 'heif'], true);
        $maxBytes = $isImage
            ? (int) config('portfolio.upload.max_image_bytes', 10 * 1024 * 1024)
            : (int) config('portfolio.upload.max_file_bytes', 25 * 1024 * 1024);

        if ($file->getSize() > $maxBytes) {
            throw new InvalidArgumentException('Ukuran file melebihi batas maksimum yang diizinkan.');
        }

        // Magic-bytes inspection via PHP finfo (zero shell exec)
        $rawPath = $file->getRealPath();
        $rawBytes = @file_get_contents($rawPath);
        if ($rawBytes === false) {
            throw new InvalidArgumentException('Gagal membaca konten file yang diunggah.');
        }

        $head = substr($rawBytes, 0, 65536);
        $lowerHead = strtolower($head);
        if (
            str_contains($lowerHead, '<?php')
            || str_contains($lowerHead, '<?=')
            || str_starts_with($head, "\x7fELF")
            || str_starts_with($head, 'MZ')
            || str_contains($lowerHead, '<script')
            || preg_match('/<svg\b[^>]*on(load|error|click)\s*=/i', $head)
            || (! $isImage && str_contains($lowerHead, '<svg'))
        ) {
            throw new InvalidArgumentException('Payload berbahaya terdeteksi oleh Upload Firewall.');
        }

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = strtolower((string) ($finfo->file($rawPath) ?: $file->getMimeType() ?: 'application/octet-stream'));

        if ($isImage && ! str_starts_with($detectedMime, 'image/')) {
            throw new InvalidArgumentException("Tipe konten ({$detectedMime}) tidak sesuai dengan ekstensi gambar .{$ext}.");
        }
        if ($ext === 'pdf' && $detectedMime !== 'application/pdf') {
            throw new InvalidArgumentException('File PDF harus memiliki signature MIME application/pdf yang valid.');
        }
        if (in_array($detectedMime, ['text/html', 'application/xhtml+xml', 'image/svg+xml', 'application/x-httpd-php', 'text/x-php'], true)) {
            throw new InvalidArgumentException('Konten HTML/SVG/PHP executable dilarang keras diunggah.');
        }

        $width = null;
        $height = null;
        $finalBytes = $rawBytes;
        $finalExt = $ext;
        $finalMime = $detectedMime;

        // Decompression Bomb Guard + Auto-convert raster images to Lossy WebP + strip EXIF via GD
        if ($isImage && in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true) && function_exists('imagecreatefromstring')) {
            $imgInfo = @getimagesizefromstring($rawBytes);
            if ($imgInfo === false) {
                throw new InvalidArgumentException('File gambar korup atau bukan format gambar yang valid.');
            }
            $width = (int) ($imgInfo[0] ?? 0);
            $height = (int) ($imgInfo[1] ?? 0);

            $this->assertSafeImageDimensions($width, $height);

            if ($convertImagesToWebp && $ext !== 'gif' && function_exists('imagewebp')) {
                $optimized = $this->optimizeImageBytes($rawBytes, $width, $height, 1600, 82);
                if ($optimized !== null) {
                    $finalBytes = $optimized['bytes'];
                    $finalExt = 'webp';
                    $finalMime = 'image/webp';
                    $width = $optimized['width'];
                    $height = $optimized['height'];
                }
            }
        }

        $safeFolder = str_replace('..', '', $folder);
        $safeFolder = trim(preg_replace('/[^a-zA-Z0-9_\-\/]/', '', $safeFolder) ?: 'general', '/');
        $safeFolder = preg_replace('/\/+/', '/', $safeFolder) ?: 'general';
        $uuidName = Str::uuid()->toString().'.'.$finalExt;
        $relativePath = $safeFolder.'/'.$uuidName;

        $disk = $this->activeDisk();
        if ($disk === 'public' && $visibility === 'private') {
            $disk = 'local';
        }

        Storage::disk($disk)->put($relativePath, $finalBytes, [
            'visibility' => $visibility === 'private' ? 'private' : 'public',
            'ContentType' => $finalMime,
        ]);

        return MediaAsset::create([
            'disk' => $disk,
            'folder' => $safeFolder,
            'path' => $relativePath,
            'filename' => $uuidName,
            'original_name' => Str::limit($file->getClientOriginalName(), 255, ''),
            'mime_type' => $finalMime,
            'extension' => $finalExt,
            'size_bytes' => strlen($finalBytes),
            'width' => $width,
            'height' => $height,
            'alt_text_en' => $altEn ?: pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
            'alt_text_id' => $altId ?: pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME),
            'visibility' => $visibility === 'private' ? 'private' : 'public',
            'checksum_sha256' => hash('sha256', $finalBytes),
            'uploaded_by' => Auth::id(),
        ]);
    }

    public function getTemporaryAccessUrl(MediaAsset $asset, int $minutes = 5): string
    {
        if ($asset->visibility !== 'private') {
            return $asset->url;
        }

        if ($asset->disk === 'r2' && $this->configureDynamicR2Disk()) {
            return Storage::disk('r2')->temporaryUrl($asset->path, now()->addMinutes($minutes));
        }

        return URL::temporarySignedRoute(
            'media.private.serve',
            now()->addMinutes($minutes),
            ['media' => $asset->id]
        );
    }

    public function findUsages(MediaAsset $asset): array
    {
        $usages = [];

        $checks = [
            ['table' => 'site_profiles', 'col' => 'avatar_media_id', 'label' => 'Site Profile Avatar'],
            ['table' => 'projects', 'col' => 'cover_media_id', 'label' => 'Project Cover'],
            ['table' => 'project_media', 'col' => 'media_asset_id', 'label' => 'Project Gallery'],
            ['table' => 'experiences', 'col' => 'logo_media_id', 'label' => 'Experience Logo'],
            ['table' => 'educations', 'col' => 'logo_media_id', 'label' => 'Education Logo'],
            ['table' => 'certifications', 'col' => 'image_media_id', 'label' => 'Certification Image'],
            ['table' => 'resumes', 'col' => 'media_asset_id', 'label' => 'Resume PDF'],
            ['table' => 'blog_posts', 'col' => 'cover_media_id', 'label' => 'Blog Cover'],
            ['table' => 'kb_sources', 'col' => 'media_asset_id', 'label' => 'Knowledge Base File'],
            ['table' => 'testimonials', 'col' => 'avatar_media_id', 'label' => 'Testimonial Avatar'],
            ['table' => 'achievements', 'col' => 'media_asset_id', 'label' => 'Achievement Media'],
        ];

        foreach ($checks as $check) {
            $count = DB::table($check['table'])->where($check['col'], $asset->id)->count();
            if ($count > 0) {
                $usages[] = ['module' => $check['label'], 'count' => $count];
            }
        }

        return $usages;
    }

    public function delete(MediaAsset $asset): void
    {
        try {
            if ($asset->disk === 'r2') {
                $this->configureDynamicR2Disk();
            }
            if (Storage::disk($asset->disk)->exists($asset->path)) {
                Storage::disk($asset->disk)->delete($asset->path);
            }
        } catch (Throwable) {
            // Continue deleting DB record cleanly
        }

        $asset->delete();
    }

    public function testR2Connection(array $override = []): array
    {
        $start = microtime(true);
        $key = (string) ($override['access_key_id'] ?? $this->settings->get('r2', 'access_key_id', ''));
        $secret = (string) ($override['secret_access_key'] ?? '');
        if ($secret === '' || str_contains($secret, '****')) {
            $secret = (string) $this->settings->get('r2', 'secret_access_key', '');
        }
        $bucket = (string) ($override['bucket'] ?? $this->settings->get('r2', 'bucket', ''));
        $endpoint = (string) ($override['endpoint'] ?? $this->settings->get('r2', 'endpoint', ''));
        $publicUrl = rtrim((string) ($override['public_url'] ?? $this->settings->get('r2', 'public_url', '')), '/');
        $region = (string) ($override['region'] ?? $this->settings->get('r2', 'region', 'auto'));

        if ($key === '' || $secret === '' || $bucket === '' || $endpoint === '') {
            return [
                'ok' => false,
                'latency_ms' => 0,
                'message' => 'Kredensial R2 belum lengkap (Access Key, Secret Key, Bucket, dan Endpoint wajib diisi).',
            ];
        }

        try {
            Config::set('filesystems.disks.r2_probe', [
                'driver' => 's3',
                'key' => $key,
                'secret' => $secret,
                'region' => $region ?: 'auto',
                'bucket' => $bucket,
                'url' => $publicUrl,
                'endpoint' => rtrim($endpoint, '/'),
                'use_path_style_endpoint' => false,
                'throw' => true,
            ]);
            Storage::forgetDisk('r2_probe');

            $probePath = '_health/probe-'.Str::random(10).'.txt';
            $payload = 'r2-health-ok-'.now()->toIso8601String();
            Storage::disk('r2_probe')->put($probePath, $payload, ['visibility' => 'public', 'ContentType' => 'text/plain']);
            $readBack = Storage::disk('r2_probe')->get($probePath);

            $cdnStatus = null;
            if ($publicUrl !== '') {
                try {
                    $resp = Http::timeout(6)->get($publicUrl.'/'.$probePath);
                    $cdnStatus = $resp->status();
                } catch (Throwable) {
                    $cdnStatus = 0;
                }
            }

            Storage::disk('r2_probe')->delete($probePath);
            $latency = (int) round((microtime(true) - $start) * 1000);

            if ($readBack !== $payload) {
                return ['ok' => false, 'latency_ms' => $latency, 'message' => 'Write berhasil namun verifikasi read-back tidak cocok.'];
            }

            $cdnNote = $publicUrl !== ''
                ? ($cdnStatus === 200 ? ' Public CDN HTTP 200 OK.' : " Public CDN mengembalikan HTTP {$cdnStatus} (periksa Custom Domain R2).")
                : ' Public CDN belum disetel.';

            return [
                'ok' => true,
                'latency_ms' => $latency,
                'message' => "Koneksi Cloudflare R2 berhasil (Put/Get/Delete OK dalam {$latency} ms).{$cdnNote}",
            ];
        } catch (Throwable $e) {
            return [
                'ok' => false,
                'latency_ms' => (int) round((microtime(true) - $start) * 1000),
                'message' => 'Gagal terhubung ke Cloudflare R2: '.Str::limit($e->getMessage(), 180),
            ];
        }
    }

    /**
     * Guard against image decompression bombs (>40 MP or >12,000 px on any side).
     */
    public function assertSafeImageDimensions(int $width, int $height): void
    {
        if ($width <= 0 || $height <= 0) {
            throw new InvalidArgumentException('Dimensi gambar tidak valid.');
        }

        if ($width > 12000 || $height > 12000 || ($width * $height) > 40_000_000) {
            throw new InvalidArgumentException('Dimensi gambar melebihi batas aman (Decompression Bomb Guard: maks 40 MP / 12.000 px).');
        }
    }

    /**
     * Downscale proportionally to maxDim & encode as Lossy WebP while preserving alpha.
     *
     * @return array{bytes: string, width: int, height: int}|null
     */
    public function optimizeImageBytes(string $rawBytes, int $width, int $height, int $maxDim = 1600, int $quality = 82): ?array
    {
        if (! function_exists('imagecreatefromstring') || ! function_exists('imagewebp')) {
            return null;
        }

        $gd = @imagecreatefromstring($rawBytes);
        if ($gd === false) {
            return null;
        }

        $targetW = $width;
        $targetH = $height;

        if ($width > $maxDim || $height > $maxDim) {
            $scale = min($maxDim / max(1, $width), $maxDim / max(1, $height));
            $targetW = max(1, (int) round($width * $scale));
            $targetH = max(1, (int) round($height * $scale));

            $resized = imagecreatetruecolor($targetW, $targetH);
            imagealphablending($resized, false);
            imagesavealpha($resized, true);
            imagecopyresampled($resized, $gd, 0, 0, 0, 0, $targetW, $targetH, $width, $height);
            imagedestroy($gd);
            $gd = $resized;
        } else {
            imagepalettetotruecolor($gd);
            imagealphablending($gd, true);
            imagesavealpha($gd, true);
        }

        ob_start();
        imagewebp($gd, null, $quality);
        $webpData = ob_get_clean();
        imagedestroy($gd);

        if ($webpData === false || $webpData === '') {
            return null;
        }

        return [
            'bytes' => $webpData,
            'width' => $targetW,
            'height' => $targetH,
        ];
    }

    /**
     * Safely import and re-host an external image URL into R2 / public storage (SSRF-guarded + WebP).
     */
    public function importFromUrl(string $url, string $folder = 'blog'): MediaAsset
    {
        $safeUrl = $this->ssrf->assertSafeUrl($url);

        $response = Http::timeout(12)
            ->withoutRedirecting()
            ->withHeaders(['Accept' => 'image/*'])
            ->get($safeUrl);

        if (! $response->successful()) {
            throw new InvalidArgumentException("Gagal mengunduh gambar eksternal (HTTP {$response->status()}).");
        }

        $rawBytes = $response->body();
        $maxBytes = (int) config('portfolio.upload.max_image_bytes', 10 * 1024 * 1024);
        if ($rawBytes === '' || strlen($rawBytes) > $maxBytes) {
            throw new InvalidArgumentException('Ukuran gambar eksternal kosong atau melebihi batas 10 MB.');
        }

        $pathName = basename((string) (parse_url($safeUrl, PHP_URL_PATH) ?: 'imported-image.webp'));
        $cleanName = preg_replace('/[^\w\-.]+/', '-', $pathName) ?: 'imported-image.webp';

        return $this->storeGeneratedImageBytes($rawBytes, $cleanName, $folder, 1600, 82);
    }

    /**
     * Store raw generated/imported raster image bytes as optimized WebP MediaAsset.
     */
    public function storeGeneratedImageBytes(
        string $rawBytes,
        string $originalName = 'cover.webp',
        string $folder = 'blog/covers',
        int $maxDim = 1600,
        int $quality = 86,
        ?string $altText = null
    ): MediaAsset {
        $imgInfo = @getimagesizefromstring($rawBytes);
        if ($imgInfo === false) {
            throw new InvalidArgumentException('Data gambar tidak valid atau korup.');
        }

        $width = (int) ($imgInfo[0] ?? 0);
        $height = (int) ($imgInfo[1] ?? 0);
        $this->assertSafeImageDimensions($width, $height);

        $finalBytes = $rawBytes;
        $finalExt = image_type_to_extension($imgInfo[2], false) ?: 'png';
        $finalMime = (string) ($imgInfo['mime'] ?? 'image/png');

        $optimized = $this->optimizeImageBytes($rawBytes, $width, $height, $maxDim, $quality);
        if ($optimized !== null) {
            $finalBytes = $optimized['bytes'];
            $finalExt = 'webp';
            $finalMime = 'image/webp';
            $width = $optimized['width'];
            $height = $optimized['height'];
        }

        $safeFolder = str_replace('..', '', $folder);
        $safeFolder = trim(preg_replace('/[^a-zA-Z0-9_\-\/]/', '', $safeFolder) ?: 'blog', '/');
        $safeFolder = preg_replace('/\/+/', '/', $safeFolder) ?: 'blog';

        $uuidName = Str::uuid()->toString().'.'.$finalExt;
        $relativePath = $safeFolder.'/'.$uuidName;
        $disk = $this->activeDisk();

        Storage::disk($disk)->put($relativePath, $finalBytes, [
            'visibility' => 'public',
            'ContentType' => $finalMime,
        ]);

        $alt = $altText ?: pathinfo($originalName, PATHINFO_FILENAME);

        return MediaAsset::create([
            'disk' => $disk,
            'folder' => $safeFolder,
            'path' => $relativePath,
            'filename' => $uuidName,
            'original_name' => Str::limit($originalName, 255, ''),
            'mime_type' => $finalMime,
            'extension' => $finalExt,
            'size_bytes' => strlen($finalBytes),
            'width' => $width,
            'height' => $height,
            'alt_text_en' => $alt,
            'alt_text_id' => $alt,
            'visibility' => 'public',
            'checksum_sha256' => hash('sha256', $finalBytes),
            'uploaded_by' => Auth::id(),
        ]);
    }
}
