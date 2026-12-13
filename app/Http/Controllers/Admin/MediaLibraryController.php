<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\MediaAsset;
use App\Services\Media\MediaStorageService;
use App\Services\Security\AuditTrackerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MediaLibraryController extends Controller
{
    public function __construct(
        private readonly MediaStorageService $mediaService,
        private readonly AuditTrackerService $tracker,
    ) {}

    public function index(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $folder = trim((string) $request->query('folder', ''));
        $type = trim((string) $request->query('type', ''));
        $visibility = trim((string) $request->query('visibility', ''));
        $sort = (string) $request->query('sort', 'latest');
        $view = in_array($request->query('view'), ['grid', 'table'], true) ? $request->query('view') : 'grid';
        $perPage = min(60, max(10, (int) $request->query('per_page', 20)));

        $query = MediaAsset::query();

        if ($q !== '') {
            $query->where(fn ($sub) => $sub
                ->where('original_name', 'like', "%{$q}%")
                ->orWhere('filename', 'like', "%{$q}%")
                ->orWhere('alt_text_en', 'like', "%{$q}%")
                ->orWhere('path', 'like', "%{$q}%"));
        }
        if ($folder !== '') {
            $query->where('folder', $folder);
        }
        if ($visibility !== '') {
            $query->where('visibility', $visibility);
        }
        if ($type !== '') {
            match ($type) {
                'image' => $query->where('mime_type', 'like', 'image/%'),
                'pdf' => $query->where('extension', 'pdf'),
                'doc' => $query->whereIn('extension', ['md', 'txt', 'doc', 'docx', 'csv', 'json', 'yaml', 'yml']),
                'video' => $query->where('mime_type', 'like', 'video/%'),
                'archive' => $query->whereIn('extension', ['zip', 'tar', 'gz', '7z', 'rar']),
                default => null,
            };
        }

        match ($sort) {
            'oldest' => $query->orderBy('id'),
            'largest' => $query->orderByDesc('size_bytes'),
            'name' => $query->orderBy('original_name'),
            default => $query->orderByDesc('id'),
        };

        $assets = $query->paginate($perPage)->withQueryString();
        $assets->getCollection()->transform(function (MediaAsset $asset) {
            $asset->setAttribute('usages', $this->mediaService->findUsages($asset));
            if ($asset->visibility === 'private') {
                $asset->setAttribute('signed_url', $this->mediaService->getTemporaryAccessUrl($asset, 10));
            }

            return $asset;
        });

        return Inertia::render('Admin/Media/Index', [
            'assets' => $assets,
            'folders' => MediaAsset::distinct()->orderBy('folder')->pluck('folder'),
            'activeDisk' => $this->mediaService->activeDisk(),
            'stats' => [
                'total_files' => MediaAsset::count(),
                'total_bytes' => (int) MediaAsset::sum('size_bytes'),
                'images_count' => MediaAsset::where('mime_type', 'like', 'image/%')->count(),
                'r2_count' => MediaAsset::where('disk', 'r2')->count(),
            ],
            'filters' => [
                'q' => $q,
                'folder' => $folder,
                'type' => $type,
                'visibility' => $visibility,
                'sort' => $sort,
                'view' => $view,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Media Library R2', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function upload(Request $request): JsonResponse|RedirectResponse
    {
        $validated = $request->validate([
            'files' => ['required_without:file', 'array'],
            'files.*' => ['file', 'max:25600'],
            'file' => ['required_without:files', 'file', 'max:25600'],
            'folder' => ['nullable', 'string', 'max:80'],
            'visibility' => ['nullable', 'in:public,private'],
            'alt_text_en' => ['nullable', 'string', 'max:255'],
            'alt_text_id' => ['nullable', 'string', 'max:255'],
        ]);

        $uploaded = [];
        $files = $request->hasFile('files') ? $request->file('files') : [$request->file('file')];

        foreach ($files as $f) {
            $asset = $this->mediaService->upload(
                $f,
                $validated['folder'] ?? 'uploads',
                $validated['visibility'] ?? 'public',
                $validated['alt_text_en'] ?? null,
                $validated['alt_text_id'] ?? null,
            );
            $uploaded[] = $asset;
            $this->tracker->logAdmin('create', "Uploaded media asset {$asset->original_name} to {$asset->disk}", 'MediaAsset', $asset->id, null, ['path' => $asset->path], $request);
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'ok' => true,
                'asset' => $uploaded[0] ?? null,
                'assets' => $uploaded,
            ], 201);
        }

        return back()->with('success', count($uploaded).' file berhasil diunggah ke storage.');
    }

    public function update(Request $request, MediaAsset $media): RedirectResponse
    {
        $validated = $request->validate([
            'alt_text_en' => ['nullable', 'string', 'max:255'],
            'alt_text_id' => ['nullable', 'string', 'max:255'],
            'folder' => ['nullable', 'string', 'max:80'],
            'visibility' => ['required', 'in:public,private'],
        ]);

        $media->update($validated);
        $this->tracker->logAdmin('update', "Updated media metadata for {$media->original_name}", 'MediaAsset', $media->id, null, $validated, $request);

        return back()->with('success', 'Metadata media berhasil diperbarui.');
    }

    public function download(MediaAsset $media): StreamedResponse|RedirectResponse
    {
        if ($media->disk === 'r2') {
            $url = $media->visibility === 'private'
                ? $this->mediaService->getTemporaryAccessUrl($media, 5)
                : $media->url;

            return redirect()->away($url);
        }

        if (! Storage::disk($media->disk)->exists($media->path)) {
            abort(404);
        }

        $safeName = preg_replace('/[^\w\-. ]+/', '_', $media->original_name) ?: ('download.'.$media->extension);

        return Storage::disk($media->disk)->download($media->path, $safeName, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function previewText(MediaAsset $media): JsonResponse
    {
        if (! in_array($media->extension, ['md', 'txt', 'json', 'csv', 'yaml', 'yml'], true)) {
            return response()->json(['ok' => false, 'message' => 'Format ini tidak mendukung text preview.'], 422);
        }

        if ($media->disk === 'r2') {
            $this->mediaService->configureDynamicR2Disk();
        }
        $content = Storage::disk($media->disk)->exists($media->path)
            ? Storage::disk($media->disk)->get($media->path)
            : '';

        return response()->json(['ok' => true, 'content' => mb_substr((string) $content, 0, 50000)]);
    }

    public function destroy(Request $request, MediaAsset $media): RedirectResponse
    {
        $name = $media->original_name;
        $id = $media->id;
        $this->mediaService->delete($media);
        $this->tracker->logAdmin('delete', "Deleted media asset {$name}", 'MediaAsset', $id, null, null, $request);

        return back()->with('success', "File {$name} berhasil dihapus.");
    }
}
