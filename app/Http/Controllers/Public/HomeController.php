<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Models\BlogPost;
use App\Models\Certification;
use App\Models\Education;
use App\Models\Experience;
use App\Models\Faq;
use App\Models\HomepageSection;
use App\Models\Project;
use App\Models\ProjectCategory;
use App\Models\Service;
use App\Models\SiteProfile;
use App\Models\Skill;
use App\Models\SkillCategory;
use App\Models\Testimonial;
use App\Services\Cache\RealtimeCacheService;
use App\Support\SearchSanitizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class HomeController extends Controller
{
    public function __construct(
        private readonly RealtimeCacheService $realtimeCache,
    ) {}

    public function index(Request $request): Response
    {
        $locale = app()->getLocale();

        $payload = $this->realtimeCache->remember("public:home:{$locale}", 300, function () use ($locale) {
            $profile = SiteProfile::with('avatar')->first();
            $sections = HomepageSection::orderBy('sort_order')->get()->keyBy('section_key');
            $orderedSections = HomepageSection::where('is_visible', true)->orderBy('sort_order')->get();

            $maxProjects = (int) ($sections['projects']->max_items ?? 3);
            $maxExperiences = (int) ($sections['experience']->max_items ?? 3);
            $maxCerts = (int) ($sections['certifications']->max_items ?? 3);
            $maxBlogs = (int) ($sections['blog']->max_items ?? 3);
            $maxFaqs = (int) ($sections['faq']->max_items ?? 3);
            $maxSkills = max(1, min(12, (int) ($sections['skills']->max_items ?? 12)));
            $maxServices = max(1, min(6, (int) ($sections['services']->max_items ?? 6)));

            $featuredProjects = Project::with([
                'category:id,name_en,name_id,slug',
                'categories:id,name_en,name_id,slug',
                'cover',
                'skills:id,name,slug,icon_slug',
            ])
                ->select(['id', 'category_id', 'title_en', 'title_id', 'slug', 'summary_en', 'summary_id', 'cover_media_id', 'year', 'status', 'is_featured', 'sort_order'])
                ->where('is_published', true)
                ->orderByDesc('is_featured')
                ->orderBy('sort_order')
                ->limit($maxProjects)
                ->get();

            $experiences = Experience::with(['skills:id,name,slug'])
                ->select(['id', 'type', 'role_en', 'role_id', 'organization', 'summary_en', 'summary_id', 'started_at', 'ended_at', 'is_current', 'is_featured', 'sort_order'])
                ->orderByDesc('is_featured')
                ->orderBy('sort_order')
                ->limit($maxExperiences)
                ->get();

            $educations = Education::select(['id', 'institution', 'degree_en', 'degree_id', 'field_en', 'field_id', 'description_en', 'description_id', 'started_at', 'ended_at', 'is_current', 'gpa', 'gpa_max', 'show_gpa', 'sort_order'])
                ->orderBy('sort_order')
                ->limit(2)
                ->get();

            $certifications = Certification::with(['image', 'skills:id,name,slug'])
                ->select(['id', 'slug', 'title_en', 'title_id', 'issuer', 'category', 'credential_url', 'image_media_id', 'is_featured', 'sort_order', 'issued_at'])
                ->orderByDesc('is_featured')
                ->orderBy('sort_order')
                ->limit($maxCerts)
                ->get();

            $latestBlogs = BlogPost::with(['category', 'cover'])
                ->where('status', 'published')
                ->select([
                    'id', 'category_id', 'title_en', 'title_id', 'slug', 'excerpt_en', 'excerpt_id',
                    'tags', 'cover_media_id', 'cover_image_url', 'published_at', 'is_featured',
                    'word_count', 'views_count', 'claps_count', 'seo_score', 'author_name',
                ])
                ->orderByDesc('is_featured')
                ->orderByDesc('published_at')
                ->limit($maxBlogs)
                ->get();

            // Evidence-based homepage skills (explicit show_on_homepage flag, strictly capped at 12)
            $coreSkills = Skill::with(['category:id,name_en,name_id,slug'])
                ->select(['id', 'category_id', 'name', 'slug', 'icon_slug', 'proficiency_tier', 'is_core', 'show_on_homepage', 'sort_order'])
                ->withCount(['projects', 'certifications', 'experiences'])
                ->where('show_on_homepage', true)
                ->orderByDesc('is_core')
                ->orderByDesc('projects_count')
                ->orderByDesc('certifications_count')
                ->orderBy('sort_order')
                ->limit($maxSkills)
                ->get();

            $services = Service::where('is_active', true)->orderBy('sort_order')->orderBy('id')->limit($maxServices)->get();
            $testimonials = Testimonial::with('avatar')->where('is_active', true)->orderBy('sort_order')->limit(3)->get();
            $achievements = Achievement::where('is_active', true)->orderBy('sort_order')->limit(3)->get();
            $faqs = Faq::with('category')->where('is_active', true)->orderByDesc('is_featured')->orderBy('sort_order')->limit($maxFaqs)->get();

            // Chart 1: Project Distribution by Category
            $categoryChart = ProjectCategory::where('is_active', true)
                ->withCount(['projects' => fn ($q) => $q->where('is_published', true)])
                ->orderBy('sort_order')
                ->get()
                ->map(fn ($c) => [
                    'name' => $locale === 'id' ? $c->name_id : $c->name_en,
                    'slug' => $c->slug,
                    'count' => (int) $c->projects_count,
                ]);

            // Chart 2: Objective Skill Domain Evidence (Projects + Certifications + Experiences per Domain — ZERO %)
            $skillDomainChart = SkillCategory::with(['skills' => fn ($sq) => $sq->withCount(['projects', 'certifications', 'experiences'])])
                ->orderBy('sort_order')
                ->get()
                ->map(function ($cat) use ($locale) {
                    $projEvidence = (int) $cat->skills->sum('projects_count');
                    $certEvidence = (int) $cat->skills->sum('certifications_count');
                    $expEvidence = (int) $cat->skills->sum('experiences_count');
                    $totalEvidence = $projEvidence + $certEvidence + $expEvidence;

                    return [
                        'domain' => $locale === 'id' ? $cat->name_id : $cat->name_en,
                        'slug' => $cat->slug,
                        'evidence' => $totalEvidence,
                        'projects' => $projEvidence,
                        'certifications' => $certEvidence,
                        'count' => $cat->skills->count(),
                    ];
                })
                ->filter(fn ($d) => $d['count'] > 0)
                ->values();

            // Chart 3: Yearly Engineering Output
            $years = range(2024, max(2026, (int) now()->year));
            $timelineChart = collect($years)->map(function ($yr) {
                $projCount = Project::where('is_published', true)->where('year', $yr)->count();
                $certCount = Certification::whereYear('issued_at', $yr)->count();
                $blogCount = BlogPost::where('status', 'published')->whereYear('published_at', $yr)->count();

                return [
                    'year' => (string) $yr,
                    'projects' => $projCount,
                    'certifications' => $certCount,
                    'articles' => $blogCount,
                ];
            });

            $baseUrl = rtrim((string) config('portfolio.primary_url', url('/')), '/');
            $metaDefaults = $profile?->meta_defaults_json ?? [];
            $defaultHomeTitle = ($profile?->full_name ?: 'Anggi Maulana').' | Software Engineer';
            $metaTitle = $locale === 'id'
                ? (trim((string) ($metaDefaults['title_id'] ?? '')) ?: $defaultHomeTitle)
                : (trim((string) ($metaDefaults['title_en'] ?? '')) ?: $defaultHomeTitle);
            $metaDesc = $locale === 'id'
                ? ($metaDefaults['description_id'] ?? $profile?->subheadline_id ?? '')
                : ($metaDefaults['description_en'] ?? $profile?->subheadline_en ?? '');

            $personJsonLd = [
                '@context' => 'https://schema.org',
                '@type' => 'Person',
                'name' => $profile?->full_name ?? 'Anggi Maulana',
                'url' => $baseUrl,
                'jobTitle' => $profile?->headline_en ?? 'AI/ML & Fullstack Software Engineer',
                'description' => $profile?->bio_en ?? '',
                'sameAs' => DB::table('social_links')->where('is_active', true)->where('url', 'like', 'http%')->pluck('url')->all(),
            ];

            $websiteJsonLd = [
                '@context' => 'https://schema.org',
                '@type' => 'WebSite',
                'name' => $profile?->full_name ?? 'Anggi Maulana',
                'url' => $baseUrl,
                'potentialAction' => [
                    '@type' => 'SearchAction',
                    'target' => $baseUrl.'/projects?q={search_term_string}',
                    'query-input' => 'required name=search_term_string',
                ],
            ];

            return [
                'sections' => $orderedSections,
                'services' => $services,
                'featuredProjects' => $featuredProjects,
                'experiences' => $experiences,
                'educations' => $educations,
                'coreSkills' => $coreSkills,
                'certifications' => $certifications,
                'latestBlogs' => $latestBlogs,
                'testimonials' => $testimonials,
                'achievements' => $achievements,
                'faqs' => $faqs,
                'insights' => [
                    'categories' => $categoryChart,
                    'skillDomains' => $skillDomainChart,
                    'timeline' => $timelineChart,
                    'totals' => [
                        'projects' => Project::where('is_published', true)->count(),
                        'certifications' => Certification::count(),
                        'skills' => Skill::count(),
                        'articles' => BlogPost::where('status', 'published')->count(),
                    ],
                ],
                'seo' => [
                    'title' => $metaTitle,
                    'description' => $metaDesc,
                    'canonical' => $baseUrl.'/',
                    'og_type' => 'website',
                    'og_image' => "{$baseUrl}/og-card/page/home.jpg?lang={$locale}&v=".$this->realtimeCache->epoch(),
                    'hreflang' => [
                        'en' => $baseUrl.'/?lang=en',
                        'id' => $baseUrl.'/?lang=id',
                        'x-default' => $baseUrl.'/',
                    ],
                    'json_ld' => [$personJsonLd, $websiteJsonLd],
                ],
            ];
        });

        return Inertia::render('Public/Home', $payload);
    }

    /**
     * Global Search API for Ctrl+K Command Palette (realtime-cached).
     */
    public function commandSearch(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        $likeQ = SearchSanitizer::escapeLike($q);
        $locale = app()->getLocale();

        $runSearch = function () use ($likeQ, $locale) {
            $projects = Project::where('is_published', true)
                ->when($likeQ !== '', fn ($qb) => $qb->where(fn ($sub) => $sub
                    ->whereRaw("title_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("title_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("summary_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])))
                ->orderByDesc('is_featured')
                ->limit(6)
                ->get()
                ->map(fn ($p) => [
                    'type' => 'project',
                    'title' => $locale === 'id' ? $p->title_id : $p->title_en,
                    'subtitle' => (string) $p->year.' / '.$p->status,
                    'href' => '/projects/'.$p->slug,
                ]);

            $blogs = BlogPost::where('status', 'published')
                ->when($likeQ !== '', fn ($qb) => $qb->where(fn ($sub) => $sub
                    ->whereRaw("title_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("title_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])))
                ->orderByDesc('published_at')
                ->limit(5)
                ->get()
                ->map(fn ($b) => [
                    'type' => 'blog',
                    'title' => $locale === 'id' ? $b->title_id : $b->title_en,
                    'subtitle' => 'Blog Article',
                    'href' => '/blog/'.$b->slug,
                ]);

            $skills = Skill::withCount('projects')
                ->when($likeQ !== '', fn ($qb) => $qb->whereRaw("name LIKE ? ESCAPE '\\'", ["%{$likeQ}%"]))
                ->orderByDesc('projects_count')
                ->limit(5)
                ->get()
                ->map(fn ($s) => [
                    'type' => 'skill',
                    'title' => $s->name,
                    'subtitle' => $s->projects_count.' Projects',
                    'href' => '/projects?tech='.$s->slug,
                ]);

            return $projects->concat($blogs)->concat($skills)->values();
        };

        // Prevent SQLite cache pollution DoS: only persist default empty-query search palette
        $results = $q === ''
            ? $this->realtimeCache->remember("public:cmd_search:{$locale}:default", 120, $runSearch)
            : $runSearch();

        return response()->json([
            'ok' => true,
            'results' => $results,
        ]);
    }
}
