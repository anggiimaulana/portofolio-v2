<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Certification;
use App\Models\ContactMessage;
use App\Models\Education;
use App\Models\Experience;
use App\Models\Faq;
use App\Models\FaqCategory;
use App\Models\MediaAsset;
use App\Models\Project;
use App\Models\ProjectCategory;
use App\Models\Resume;
use App\Models\SiteProfile;
use App\Models\Skill;
use App\Models\SkillCategory;
use App\Models\SocialLink;
use App\Models\TaxonomyOption;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Media\MediaStorageService;
use App\Services\Security\AntiSsrfValidator;
use App\Services\Security\AuditTrackerService;
use App\Services\Seo\InternalLinkResolverService;
use App\Services\Settings\SystemSettingService;
use App\Support\SearchSanitizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class PortfolioController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
        private readonly SystemSettingService $settings,
        private readonly MediaStorageService $mediaService,
        private readonly AntiSsrfValidator $ssrf,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly InternalLinkResolverService $linkResolver,
    ) {}

    public function projects(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $category = trim((string) $request->query('category', ''));
        $tech = trim((string) $request->query('tech', ''));
        $year = trim((string) $request->query('year', ''));
        $status = trim((string) $request->query('status', ''));
        $sort = (string) $request->query('sort', 'featured');
        $view = in_array($request->query('view'), ['grid', 'table'], true) ? $request->query('view') : 'grid';
        $defaultPerPage = $view === 'table' ? 20 : 12;
        $perPage = min(50, max(6, (int) $request->query('per_page', $defaultPerPage)));
        $page = max(1, (int) $request->query('page', 1));

        $likeQ = SearchSanitizer::escapeLike($q);
        $buildPayload = function () use ($q, $likeQ, $category, $tech, $year, $status, $sort, $view, $perPage) {
            $query = Project::with(['category:id,name_en,name_id,slug', 'categories:id,name_en,name_id,slug', 'cover', 'skills:id,name,slug,icon_slug'])
                ->select(['id', 'category_id', 'title_en', 'title_id', 'slug', 'summary_en', 'summary_id', 'cover_media_id', 'year', 'status', 'is_featured', 'sort_order', 'views_count', 'claps_count'])
                ->where('is_published', true);

            if ($likeQ !== '') {
                $query->where(function ($sub) use ($likeQ) {
                    $sub->whereRaw("title_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                        ->orWhereRaw("title_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                        ->orWhereRaw("summary_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                        ->orWhereRaw("summary_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"]);
                });
            }

            if ($category !== '') {
                $query->where(function ($sub) use ($category) {
                    $sub->whereHas('category', fn ($cq) => $cq->where('slug', $category))
                        ->orWhereHas('categories', fn ($cq) => $cq->where('slug', $category));
                });
            }

            if ($tech !== '') {
                $query->whereHas('skills', fn ($sq) => $sq->where('slug', $tech));
            }

            if ($year !== '' && is_numeric($year)) {
                $query->where('year', (int) $year);
            }

            if ($status !== '') {
                $query->where('status', $status);
            }

            match ($sort) {
                'newest' => $query->orderByDesc('year')->orderByDesc('id'),
                'oldest' => $query->orderBy('year')->orderBy('id'),
                'popular' => $query->orderByDesc('views_count')->orderByDesc('claps_count'),
                'az' => $query->orderBy('title_en'),
                default => $query->orderByDesc('is_featured')->orderBy('sort_order')->orderByDesc('year'),
            };

            $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
            $siteName = $this->brandTitleSuffix();
            $isId = app()->getLocale() === 'id';
            $paginated = $query->paginate($perPage)->withQueryString();

            return [
                'projects' => $paginated,
                'categories' => ProjectCategory::where('is_active', true)
                    ->withCount(['allProjects as projects_count' => fn ($pq) => $pq->where('is_published', true)])
                    ->orderBy('sort_order')
                    ->get(),
                'skills' => Skill::whereHas('projects')->orderBy('name')->get(['id', 'name', 'slug', 'icon_slug']),
                'years' => Project::where('is_published', true)->distinct()->orderByDesc('year')->pluck('year'),
                'filters' => [
                    'q' => $q,
                    'category' => $category,
                    'tech' => $tech,
                    'year' => $year,
                    'status' => $status,
                    'sort' => $sort,
                    'view' => $view,
                    'per_page' => $perPage,
                ],
                'seo' => [
                    'title' => ($isId ? 'Proyek' : 'Projects')." | {$siteName}",
                    'description' => $isId
                        ? 'Jelajahi proyek AI/ML, aplikasi mobile Flutter, dan sistem web fullstack Laravel yang dibangun oleh Anggi Maulana.'
                        : 'Explore AI/ML models, Flutter mobile applications, and Laravel fullstack systems built by Anggi Maulana.',
                    'canonical' => "{$baseUrl}/projects",
                    'og_image' => "{$baseUrl}/og-card/page/projects.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                    'robots' => $q !== '' ? 'noindex, follow' : 'index, follow',
                    'json_ld' => [
                        $this->breadcrumbLd($baseUrl, 'Projects', '/projects'),
                        [
                            '@context' => 'https://schema.org',
                            '@type' => 'CollectionPage',
                            'name' => 'Projects & Engineering Case Studies — Anggi Maulana',
                            'url' => "{$baseUrl}/projects",
                            'mainEntity' => [
                                '@type' => 'ItemList',
                                'itemListElement' => $paginated->getCollection()->values()->map(fn ($p, $i) => [
                                    '@type' => 'ListItem',
                                    'position' => $i + 1,
                                    'url' => "{$baseUrl}/projects/{$p->slug}",
                                    'name' => $p->title_en,
                                ])->all(),
                            ],
                        ],
                    ],
                ],
            ];
        };

        // Bypass DB cache when arbitrary free-text ?q= is provided to eliminate Cache Exhaustion DoS
        $payload = $q === ''
            ? $this->realtimeCache->remember('public:projects:'.md5(json_encode([$category, $tech, $year, $status, $sort, $view, $perPage, $page, app()->getLocale()])), 240, $buildPayload)
            : $buildPayload();

        return Inertia::render('Public/Projects/Index', $payload);
    }

    public function projectDetail(string $slug): Response
    {
        $project = Project::with(['category', 'categories', 'cover', 'gallery.media', 'skills', 'links'])
            ->where('slug', $slug)
            ->where('is_published', true)
            ->firstOrFail();

        $catIds = $project->categories->pluck('id')->all();
        if (empty($catIds) && $project->category_id) {
            $catIds = [$project->category_id];
        }

        $related = Project::with(['category', 'categories', 'cover', 'skills'])
            ->where('is_published', true)
            ->where('id', '!=', $project->id)
            ->when(! empty($catIds), fn ($q) => $q->where(fn ($sub) => $sub
                ->whereIn('category_id', $catIds)
                ->orWhereHas('categories', fn ($cq) => $cq->whereIn('project_categories.id', $catIds))))
            ->orderByDesc('is_featured')
            ->limit(3)
            ->get();

        $baseUrl = rtrim((string) config('portfolio.primary_url', url('/')), '/');
        $siteName = $this->brandTitleSuffix();
        $locale = app()->getLocale();
        $rawTitle = $locale === 'id' ? ($project->meta_title_id ?: $project->title_id) : ($project->meta_title_en ?: $project->title_en);
        $title = str_contains($rawTitle, $siteName) ? $rawTitle : "{$rawTitle} | {$siteName}";
        $rawDesc = $locale === 'id' ? ($project->meta_description_id ?: $project->summary_id) : ($project->meta_description_en ?: $project->summary_en);
        $desc = preg_replace('/\[([^\]]+)\]\([^)]+\)/', '$1', (string) $rawDesc) ?? (string) $rawDesc;
        $desc = trim(preg_replace('/(\*\*|__|~~|==|\*|`)/', '', $desc) ?? $desc);

        $jsonLd = [
            [
                '@context' => 'https://schema.org',
                '@type' => 'SoftwareSourceCode',
                'name' => $project->title_en,
                'description' => $project->summary_en,
                'url' => $baseUrl.'/projects/'.$project->slug,
                'author' => ['@type' => 'Person', 'name' => 'Anggi Maulana'],
                'programmingLanguage' => $project->skills->pluck('name')->all(),
            ],
            [
                '@context' => 'https://schema.org',
                '@type' => 'BreadcrumbList',
                'itemListElement' => [
                    ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => $baseUrl.'/'],
                    ['@type' => 'ListItem', 'position' => 2, 'name' => 'Projects', 'item' => $baseUrl.'/projects'],
                    ['@type' => 'ListItem', 'position' => 3, 'name' => $project->title_en, 'item' => $baseUrl.'/projects/'.$project->slug],
                ],
            ],
        ];

        return Inertia::render('Public/Projects/Show', [
            'project' => $project,
            'related' => $related,
            'relatedArticles' => $this->linkResolver->relatedArticlesForProject($project, 3),
            'seo' => [
                'title' => $title,
                'description' => $desc,
                'canonical' => $project->canonical_url ?: $baseUrl.'/projects/'.$project->slug,
                'og_image' => $project->og_image_url ?: "{$baseUrl}/og-card/project/{$project->slug}.jpg?lang={$locale}&v=".($project->updated_at?->timestamp ?? 1),
                'robots' => $project->noindex ? 'noindex, follow' : 'index, follow',
                'json_ld' => $jsonLd,
            ],
        ]);
    }

    public function experience(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $type = trim((string) $request->query('type', ''));
        $status = trim((string) $request->query('status', ''));
        $sort = (string) $request->query('sort', 'latest');
        $view = in_array($request->query('view'), ['timeline', 'table'], true) ? $request->query('view') : 'timeline';
        $perPage = min(50, max(5, (int) $request->query('per_page', 20)));

        $query = Experience::with(['logo', 'skills']);

        if ($q !== '') {
            $query->where(fn ($sub) => $sub
                ->where('role_en', 'like', "%{$q}%")
                ->orWhere('role_id', 'like', "%{$q}%")
                ->orWhere('organization', 'like', "%{$q}%")
                ->orWhere('summary_en', 'like', "%{$q}%"));
        }
        if ($type !== '') {
            $query->where('type', $type);
        }
        if ($status === 'current') {
            $query->where('is_current', true);
        } elseif ($status === 'completed') {
            $query->where('is_current', false);
        }

        match ($sort) {
            'oldest' => $query->orderBy('started_at'),
            'order' => $query->orderBy('sort_order'),
            default => $query->orderByDesc('is_current')->orderByDesc('started_at'),
        };

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $isId = app()->getLocale() === 'id';

        return Inertia::render('Public/Experience', [
            'experiences' => $query->paginate($perPage)->withQueryString(),
            'types' => Experience::selectRaw('type, count(*) as total')->groupBy('type')->pluck('total', 'type'),
            'filters' => [
                'q' => $q,
                'type' => $type,
                'status' => $status,
                'sort' => $sort,
                'view' => $view,
                'per_page' => $perPage,
            ],
            'seo' => [
                'title' => ($isId ? 'Pengalaman' : 'Experience')." | {$siteName}",
                'description' => 'Work experience, industry internships, IBM & BEKUP cohorts, community building, and founder journey of Anggi Maulana.',
                'canonical' => "{$baseUrl}/experience",
                'og_image' => "{$baseUrl}/og-card/page/experience.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                'json_ld' => [$this->breadcrumbLd($baseUrl, 'Experience', '/experience')],
            ],
        ]);
    }

    public function education(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $sort = (string) $request->query('sort', 'latest');

        $query = Education::with('logo');
        if ($q !== '') {
            $query->where(fn ($sub) => $sub
                ->where('institution', 'like', "%{$q}%")
                ->orWhere('degree_en', 'like', "%{$q}%")
                ->orWhere('field_en', 'like', "%{$q}%"));
        }

        $sort === 'oldest' ? $query->orderBy('started_at') : $query->orderByDesc('started_at');

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $isId = app()->getLocale() === 'id';

        return Inertia::render('Public/Education', [
            'educations' => $query->get(),
            'filters' => compact('q', 'sort'),
            'seo' => [
                'title' => ($isId ? 'Pendidikan' : 'Education')." | {$siteName}",
                'description' => 'Formal academic background, Smart City Information Systems coursework, and campus leadership of Anggi Maulana.',
                'canonical' => "{$baseUrl}/education",
                'og_image' => "{$baseUrl}/og-card/page/education.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                'json_ld' => [$this->breadcrumbLd($baseUrl, 'Education', '/education')],
            ],
        ]);
    }

    public function certifications(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $issuer = trim((string) $request->query('issuer', ''));
        $category = trim((string) $request->query('category', ''));
        $year = trim((string) $request->query('year', ''));
        $sort = (string) $request->query('sort', 'latest');
        $view = in_array($request->query('view'), ['grid', 'table'], true) ? $request->query('view') : 'grid';
        $defaultPerPage = $view === 'table' ? 20 : 12;
        $perPage = min(50, max(6, (int) $request->query('per_page', $defaultPerPage)));
        $certSlug = trim((string) $request->query('cert', ''));

        $query = Certification::with(['image', 'skills']);
        if ($q !== '') {
            $query->where(fn ($sub) => $sub
                ->where('title_en', 'like', "%{$q}%")
                ->orWhere('title_id', 'like', "%{$q}%")
                ->orWhere('issuer', 'like', "%{$q}%")
                ->orWhere('credential_id', 'like', "%{$q}%"));
        }
        if ($issuer !== '') {
            $query->where('issuer', $issuer);
        }
        if ($category !== '') {
            $query->where('category', $category);
        }
        if ($year !== '' && is_numeric($year)) {
            $query->whereYear('issued_at', (int) $year);
        }

        match ($sort) {
            'oldest' => $query->orderBy('issued_at'),
            'az' => $query->orderBy('title_en'),
            default => $query->orderByDesc('is_featured')->orderByDesc('issued_at'),
        };

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $isId = app()->getLocale() === 'id';

        return Inertia::render('Public/Certifications', [
            'certifications' => $query->paginate($perPage)->withQueryString(),
            'issuers' => Certification::distinct()->orderBy('issuer')->pluck('issuer'),
            'categories' => Certification::distinct()->orderBy('category')->pluck('category'),
            'selectedCert' => $certSlug !== '' ? Certification::with(['image', 'skills'])->where('slug', $certSlug)->first() : null,
            'filters' => [
                'q' => $q,
                'issuer' => $issuer,
                'category' => $category,
                'year' => $year,
                'sort' => $sort,
                'view' => $view,
                'per_page' => $perPage,
                'cert' => $certSlug,
            ],
            'seo' => [
                'title' => ($isId ? 'Sertifikasi' : 'Certifications')." | {$siteName}",
                'description' => 'Official verified certifications in Machine Learning, MLOps, Deep Learning, and Multi-Platform Flutter development.',
                'canonical' => "{$baseUrl}/certifications",
                'og_image' => "{$baseUrl}/og-card/page/certifications.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                'json_ld' => [$this->breadcrumbLd($baseUrl, 'Certifications', '/certifications')],
            ],
        ]);
    }

    public function skills(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $category = trim((string) $request->query('category', ''));
        $tier = trim((string) $request->query('tier', ''));
        $sort = (string) $request->query('sort', 'evidence');
        $view = in_array($request->query('view'), ['grid', 'table'], true) ? $request->query('view') : 'grid';
        $perPage = min(48, max(6, (int) $request->query('per_page', $view === 'table' ? 24 : 12)));
        $page = max(1, (int) $request->query('page', 1));
        $locale = app()->getLocale();

        $likeQ = SearchSanitizer::escapeLike($q);
        $buildSkills = function () use ($q, $likeQ, $category, $tier, $sort, $view, $perPage, $locale) {
            $query = Skill::with('category')->withCount(['projects', 'certifications', 'experiences']);
            if ($likeQ !== '') {
                $query->whereRaw("name LIKE ? ESCAPE '\\'", ["%{$likeQ}%"]);
            }
            if ($category !== '') {
                $query->whereHas('category', fn ($cq) => $cq->where('slug', $category));
            }
            if ($tier !== '') {
                $query->where('proficiency_tier', $tier);
            }

            match ($sort) {
                'az' => $query->orderBy('name'),
                'years' => $query->orderByDesc('years_experience'),
                'projects' => $query->orderByDesc('projects_count')->orderByDesc('certifications_count'),
                default => $query->orderByDesc('projects_count')->orderByDesc('certifications_count')->orderByDesc('experiences_count')->orderBy('sort_order'),
            };

            $skills = $query->paginate($perPage)->withQueryString();
            $categories = SkillCategory::with(['skills' => fn ($sq) => $sq->withCount(['projects', 'certifications', 'experiences'])])
                ->orderBy('sort_order')
                ->get();

            // Objective Evidence-Based Domain Chart (NO arbitrary %)
            $radarData = $categories->map(function ($c) use ($locale) {
                $projSum = (int) $c->skills->sum('projects_count');
                $certSum = (int) $c->skills->sum('certifications_count');
                $expSum = (int) $c->skills->sum('experiences_count');

                return [
                    'domain' => $locale === 'id' ? $c->name_id : $c->name_en,
                    'slug' => $c->slug,
                    'evidence' => $projSum + $certSum + $expSum,
                    'projects' => $projSum,
                    'certifications' => $certSum,
                    'count' => $c->skills->count(),
                ];
            })->filter(fn ($d) => $d['count'] > 0)->values();

            $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
            $siteName = $this->brandTitleSuffix();

            return [
                'skills' => $skills,
                'categories' => $categories,
                'radarData' => $radarData,
                'skillTiers' => TaxonomyOption::forGroup('skill_tier'),
                'filters' => [
                    'q' => $q,
                    'category' => $category,
                    'tier' => $tier,
                    'sort' => $sort,
                    'view' => $view,
                    'per_page' => $perPage,
                ],
                'seo' => [
                    'title' => ($locale === 'id' ? 'Keahlian & Tech Stack' : 'Skills & Tech Stack')." | {$siteName}",
                    'description' => 'Evidence-backed overview of Anggi Maulana\'s technical stack linked directly to shipped projects, verified certifications, and industry experience.',
                    'canonical' => "{$baseUrl}/skills",
                    'og_image' => "{$baseUrl}/og-card/page/skills.jpg?lang={$locale}&v=".$this->realtimeCache->epoch(),
                ],
            ];
        };

        $payload = $q === ''
            ? $this->realtimeCache->remember('public:skills:'.md5(json_encode([$category, $tier, $sort, $view, $perPage, $page, $locale])), 240, $buildSkills)
            : $buildSkills();

        return Inertia::render('Public/Skills', $payload);
    }

    public function resume(Request $request): Response
    {
        $resumes = Resume::with('media')
            ->where('is_public', true)
            ->orderByDesc('is_primary')
            ->orderByDesc('id')
            ->get();

        $activeId = (int) $request->query('version', $resumes->first()?->id ?? 0);
        $activeResume = $resumes->firstWhere('id', $activeId) ?? $resumes->first();

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();

        $resumeGroup = $this->settings->getGroup('resume', false);
        $maxActiveDocs = max(1, min(10, (int) ($resumeGroup['max_active_docs'] ?? 2)));
        $maxExperiences = max(1, min(15, (int) ($resumeGroup['max_experiences'] ?? 6)));
        $maxProjects = max(1, min(15, (int) ($resumeGroup['max_projects'] ?? 6)));
        $defaultMode = (string) ($resumeGroup['default_mode'] ?? 'ats');

        return Inertia::render('Public/Resume', [
            'resumes' => $resumes,
            'activeResume' => $activeResume,
            'resumeConfig' => [
                'max_active_docs' => $maxActiveDocs,
                'default_mode' => in_array($defaultMode, ['ats', 'pdf'], true) ? $defaultMode : 'ats',
                'show_education' => ($resumeGroup['show_education'] ?? '1') === '1',
                'show_skills' => ($resumeGroup['show_skills'] ?? '1') === '1',
                'show_certifications' => ($resumeGroup['show_certifications'] ?? '0') === '1',
                'ats_headline_en' => (string) ($resumeGroup['ats_headline_en'] ?? ''),
                'ats_headline_id' => (string) ($resumeGroup['ats_headline_id'] ?? ''),
                'ats_summary_en' => (string) ($resumeGroup['ats_summary_en'] ?? ''),
                'ats_summary_id' => (string) ($resumeGroup['ats_summary_id'] ?? ''),
            ],
            'liveAts' => [
                'profile' => SiteProfile::first(),
                'experiences' => Experience::with('skills')->orderByDesc('is_current')->orderByDesc('started_at')->limit($maxExperiences)->get(),
                'educations' => Education::orderByDesc('started_at')->get(),
                'projects' => Project::with(['skills', 'links'])->where('is_published', true)->orderByDesc('is_featured')->orderBy('sort_order')->limit($maxProjects)->get(),
                'certifications' => Certification::orderByDesc('is_featured')->orderByDesc('issued_at')->limit(6)->get(),
                'skillCategories' => SkillCategory::with('skills')->orderBy('sort_order')->get(),
            ],
            'seo' => [
                'title' => "Resume & CV | {$siteName}",
                'description' => 'Download verified PDF Curriculum Vitae versions or inspect the live ATS-friendly resume of Anggi Maulana.',
                'canonical' => "{$baseUrl}/resume",
                'og_image' => "{$baseUrl}/og-card/page/resume.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
            ],
        ]);
    }

    public function downloadResume(Request $request, Resume $resume): RedirectResponse|StreamedResponse
    {
        if (! $resume->is_public || ! $resume->media) {
            abort(404);
        }

        $resume->increment('downloads_count');
        $this->tracker->logGuest('cv_download', $request, 200, [
            'resume_id' => $resume->id,
            'version' => $resume->version_label,
        ]);

        DB::table('analytics_events')->insert([
            'session_hash' => hash('sha256', $request->hasSession() ? $request->session()->getId() : 'dl'),
            'event_type' => 'cv_download',
            'entity_type' => 'resume',
            'entity_id' => $resume->id,
            'path' => '/resume',
            'device_type' => str_contains(strtolower((string) $request->userAgent()), 'mobile') ? 'mobile' : 'desktop',
            'created_at' => now(),
        ]);

        $asset = $resume->media;
        if ($asset->disk === 'r2') {
            $url = $asset->visibility === 'private'
                ? $this->mediaService->getTemporaryAccessUrl($asset, 5)
                : $asset->url;

            return redirect()->away($url);
        }

        return Storage::disk($asset->disk)->download($asset->path, $asset->original_name ?: 'CV_Anggi_Maulana.pdf');
    }

    public function faq(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $category = trim((string) $request->query('category', ''));
        $sort = (string) $request->query('sort', 'default');
        $open = trim((string) $request->query('open', ''));

        $query = Faq::with('category')->where('is_active', true);
        if ($q !== '') {
            $query->where(fn ($sub) => $sub
                ->where('question_en', 'like', "%{$q}%")
                ->orWhere('question_id', 'like', "%{$q}%")
                ->orWhere('answer_en', 'like', "%{$q}%")
                ->orWhere('answer_id', 'like', "%{$q}%"));
        }
        if ($category !== '') {
            $query->whereHas('category', fn ($cq) => $cq->where('slug', $category));
        }

        match ($sort) {
            'helpful' => $query->orderByDesc('helpful_yes')->orderBy('sort_order'),
            'az' => $query->orderBy(app()->getLocale() === 'id' ? 'question_id' : 'question_en'),
            default => $query->orderByDesc('is_featured')->orderBy('sort_order'),
        };

        $faqs = $query->get();

        $faqJsonLd = [
            '@context' => 'https://schema.org',
            '@type' => 'FAQPage',
            'mainEntity' => $faqs->map(fn ($f) => [
                '@type' => 'Question',
                'name' => app()->getLocale() === 'id' ? $f->question_id : $f->question_en,
                'acceptedAnswer' => [
                    '@type' => 'Answer',
                    'text' => app()->getLocale() === 'id' ? $f->answer_id : $f->answer_en,
                ],
            ])->values()->all(),
        ];

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();

        return Inertia::render('Public/Faq', [
            'faqs' => $faqs,
            'categories' => FaqCategory::withCount(['faqs' => fn ($fq) => $fq->where('is_active', true)])->orderBy('sort_order')->get(),
            'filters' => compact('q', 'category', 'sort', 'open'),
            'seo' => [
                'title' => "FAQ | {$siteName}",
                'description' => 'Answers for tech recruiters, hiring managers, and project clients regarding Anggi Maulana\'s engineering skills and availability.',
                'canonical' => "{$baseUrl}/faq",
                'og_image' => "{$baseUrl}/og-card/page/faq.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                'json_ld' => [$faqJsonLd],
            ],
        ]);
    }

    public function contact(Request $request): Response
    {
        $topic = (string) $request->query('topic', 'job_opportunity');

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $isId = app()->getLocale() === 'id';

        return Inertia::render('Public/Contact', [
            'initialTopic' => $topic,
            'formTimestamp' => now()->timestamp,
            'seo' => [
                'title' => ($isId ? 'Kontak' : 'Contact')." | {$siteName}",
                'description' => 'Reach out to Anggi Maulana for software engineering interviews, AI/ML consulting, or freelance product builds.',
                'canonical' => "{$baseUrl}/contact",
                'og_image' => "{$baseUrl}/og-card/page/contact.jpg?lang=".app()->getLocale().'&v='.$this->realtimeCache->epoch(),
                'json_ld' => [$this->breadcrumbLd($baseUrl, 'Contact', '/contact')],
            ],
        ]);
    }

    public function submitContact(Request $request): RedirectResponse
    {
        // Honeypot check
        if (! empty($request->input('website_url'))) {
            return back()->with('success', 'Thank you! Your message has been received.');
        }

        // Minimum submit timer anti-bot (3 seconds)
        $startedAt = (int) $request->input('_form_ts', 0);
        if ($startedAt > 0 && (now()->timestamp - $startedAt) < 2) {
            return back()->withErrors(['message' => 'Please take a moment before submitting your message.'])->withInput();
        }

        $validated = $request->validate([
            'topic' => ['required', 'in:job_opportunity,freelance_project,collaboration,general'],
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'email', 'max:160'],
            'company' => ['nullable', 'string', 'max:140'],
            'budget_or_role' => ['nullable', 'string', 'max:140'],
            'message' => ['required', 'string', 'min:10', 'max:3000'],
            'turnstile_token' => ['nullable', 'string'],
        ]);

        // Strict Cloudflare Turnstile verification whenever enabled in Dynamic Settings
        if ($this->settings->getBool('turnstile', 'enabled', false)) {
            $secret = trim((string) $this->settings->get('turnstile', 'secret_key', ''));
            $token = trim((string) ($validated['turnstile_token'] ?? ''));
            if ($secret !== '') {
                if ($token === '') {
                    return back()->withErrors(['turnstile_token' => app()->getLocale() === 'id'
                        ? 'Verifikasi keamanan Cloudflare Turnstile wajib diselesaikan terlebih dahulu.'
                        : 'Cloudflare Turnstile human verification is required before sending.'])->withInput();
                }
                $verify = Http::timeout(8)->asForm()->post('https://challenges.cloudflare.com/turnstile/v0/siteverify', [
                    'secret' => $secret,
                    'response' => $token,
                    'remoteip' => $request->ip(),
                ]);
                if (! $verify->json('success', false)) {
                    return back()->withErrors(['turnstile_token' => 'Human verification failed. Please try again.'])->withInput();
                }
            }
        }

        $msg = ContactMessage::create([
            'topic' => $validated['topic'],
            'name' => trim((string) $validated['name']),
            'email' => strtolower(trim((string) $validated['email'])),
            'company' => ! empty($validated['company']) ? trim((string) $validated['company']) : null,
            'budget_or_role' => ! empty($validated['budget_or_role']) ? trim((string) $validated['budget_or_role']) : null,
            'message' => trim((string) $validated['message']),
            'status' => 'unread',
            'ip_hash' => $this->tracker->ipHash($request->ip()),
            'user_agent' => substr((string) $request->userAgent(), 0, 500),
        ]);

        $this->tracker->logGuest('contact_submit', $request, 201, ['message_id' => $msg->id, 'topic' => $msg->topic]);

        // Best-effort dynamic webhook notification
        $this->dispatchContactNotifications($msg);

        return back()->with('success', app()->getLocale() === 'id'
            ? 'Pesan Anda berhasil terkirim dan tersimpan dengan aman. Terima kasih telah menghubungi!'
            : 'Your message has been delivered safely. Thank you for reaching out!');
    }

    public function socialRedirect(Request $request, string $platform): RedirectResponse
    {
        $social = SocialLink::where('platform', $platform)->where('is_active', true)->firstOrFail();
        $social->increment('clicks_count');

        $this->tracker->logGuest('social_click', $request, 302, ['platform' => $platform]);
        DB::table('analytics_events')->insert([
            'session_hash' => hash('sha256', $request->hasSession() ? $request->session()->getId() : 'soc'),
            'event_type' => 'social_click',
            'entity_type' => 'social',
            'entity_id' => $social->id,
            'path' => '/social/'.$platform,
            'device_type' => str_contains(strtolower((string) $request->userAgent()), 'mobile') ? 'mobile' : 'desktop',
            'created_at' => now(),
        ]);

        $targetUrl = $social->url;
        if (! SearchSanitizer::isSafeDisplayUrl($targetUrl, false)) {
            abort(404);
        }
        if ($platform === 'whatsapp') {
            $intent = (string) $request->query('intent', 'recruiter');
            $locale = app()->getLocale();
            $tpl = $intent === 'client'
                ? ($locale === 'id' ? $social->wa_template_client_id : $social->wa_template_client_en)
                : ($locale === 'id' ? $social->wa_template_recruiter_id : $social->wa_template_recruiter_en);
            if ($tpl) {
                $sep = str_contains($targetUrl, '?') ? '&' : '?';
                $targetUrl .= $sep.'text='.rawurlencode($tpl);
            }
        }

        return redirect()->away($targetUrl);
    }

    public function servePrivateMedia(Request $request, MediaAsset $media): StreamedResponse|RedirectResponse
    {
        $user = $request->user();
        $isVerifiedAdmin = $user && (
            empty($user->two_factor_confirmed_at)
            || ($request->hasSession() && (bool) $request->session()->get('two_factor_verified', false))
        );

        if (! $request->hasValidSignature() && ! $isVerifiedAdmin) {
            abort(403);
        }

        if ($media->disk === 'r2') {
            return redirect()->away($this->mediaService->getTemporaryAccessUrl($media, 5));
        }

        if (! Storage::disk($media->disk)->exists($media->path)) {
            abort(404);
        }

        return Storage::disk($media->disk)->response($media->path, $media->original_name, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function servePublicFile(Request $request, MediaAsset $media): StreamedResponse|RedirectResponse
    {
        if ($media->visibility !== 'public') {
            abort(403);
        }

        $requestedName = trim((string) $request->query('filename', $media->original_name));
        $safeName = preg_replace('/[^\w\-. ]+/', '_', $requestedName) ?: ($media->filename ?: 'download');
        $forceDownload = $request->boolean('download', true);

        if ($media->disk === 'r2') {
            $this->mediaService->configureDynamicR2Disk();
            if (! $forceDownload) {
                return redirect()->away($media->url);
            }
        }

        if (! Storage::disk($media->disk)->exists($media->path)) {
            abort(404);
        }

        if ($forceDownload) {
            return Storage::disk($media->disk)->download($media->path, $safeName, [
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return Storage::disk($media->disk)->response($media->path, $safeName, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function brandTitleSuffix(): string
    {
        $raw = trim((string) $this->settings->get('general', 'site_name', 'Anggi Maulana'));
        if ($raw === '') {
            return 'Anggi Maulana';
        }
        $parts = preg_split('/\s*[|—–]\s*/u', $raw, 2);

        return trim($parts[0] ?? '') ?: $raw;
    }

    private function breadcrumbLd(string $baseUrl, string $name, string $path): array
    {
        return [
            '@context' => 'https://schema.org',
            '@type' => 'BreadcrumbList',
            'itemListElement' => [
                ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => $baseUrl.'/'],
                ['@type' => 'ListItem', 'position' => 2, 'name' => $name, 'item' => $baseUrl.$path],
            ],
        ];
    }

    private function dispatchContactNotifications(ContactMessage $msg): void
    {
        // 1. Dynamic Webhook Notification (Telegram / Discord / Slack)
        try {
            if ($this->settings->getBool('webhook', 'enabled', false)) {
                $url = (string) $this->settings->get('webhook', 'url', '');
                if ($url !== '' && $this->ssrf->isSafeUrl($url, true)) {
                    $type = (string) $this->settings->get('webhook', 'type', 'telegram');
                    $text = "New Portfolio Inquiry [{$msg->topic}]\nFrom: {$msg->name} ({$msg->email})\nMessage: {$msg->message}";
                    if ($type === 'telegram') {
                        Http::timeout(5)->post($url, [
                            'chat_id' => $this->settings->get('webhook', 'chat_id', ''),
                            'text' => $text,
                        ]);
                    } else {
                        Http::timeout(5)->post($url, ['content' => $text, 'text' => $text]);
                    }
                }
            }
        } catch (Throwable) {
            // Best-effort notification never breaks contact submission
        }

        // 2. Dynamic SMTP Email Notification
        try {
            if ($this->settings->getBool('smtp', 'enabled', false)) {
                $host = trim((string) $this->settings->get('smtp', 'host', ''));
                $port = (int) $this->settings->get('smtp', 'port', 587);
                $username = trim((string) $this->settings->get('smtp', 'username', ''));
                $password = (string) $this->settings->get('smtp', 'password', '');
                $notifyTo = trim((string) $this->settings->get('smtp', 'notify_to', ''));
                $fromAddr = trim((string) $this->settings->get('smtp', 'from_address', 'noreply@anggimaulana.my.id'));
                $fromName = trim((string) $this->settings->get('smtp', 'from_name', 'Anggi Maulana Portfolio'));

                if ($host !== '' && $notifyTo !== '') {
                    Config::set('mail.mailers.dynamic_smtp', [
                        'transport' => 'smtp',
                        'host' => $host,
                        'port' => $port,
                        'username' => $username ?: null,
                        'password' => $password ?: null,
                        'timeout' => 8,
                    ]);

                    $body = "Pesan baru masuk dari formulir kontak website:\n\n"
                        ."Topik: {$msg->topic}\n"
                        ."Nama: {$msg->name}\n"
                        ."Email: {$msg->email}\n"
                        .($msg->company ? "Organisasi: {$msg->company}\n" : '')
                        .($msg->budget_or_role ? "Peran/Budget: {$msg->budget_or_role}\n" : '')
                        ."\nPesan:\n{$msg->message}\n";

                    Mail::mailer('dynamic_smtp')->raw($body, function ($mail) use ($notifyTo, $fromAddr, $fromName, $msg) {
                        $mail->from($fromAddr, $fromName)
                            ->to($notifyTo)
                            ->replyTo($msg->email, $msg->name)
                            ->subject("[Portfolio Inquiry: {$msg->topic}] {$msg->name}");
                    });
                }
            }
        } catch (Throwable) {
            // Best-effort SMTP notification never breaks contact submission
        }
    }
}
