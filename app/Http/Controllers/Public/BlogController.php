<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\BlogCategory;
use App\Models\BlogPost;
use App\Models\Certification;
use App\Models\Education;
use App\Models\Experience;
use App\Models\Project;
use App\Models\SiteProfile;
use App\Models\Skill;
use App\Services\Blog\BlogSchedulerService;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Seo\InternalLinkResolverService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use App\Support\SearchSanitizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class BlogController extends Controller
{
    public function __construct(
        private readonly SystemSettingService $settings,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly BlogSchedulerService $scheduler,
        private readonly SeoAnalyzerService $seoAnalyzer,
        private readonly InternalLinkResolverService $linkResolver,
    ) {}

    private function brandTitleSuffix(): string
    {
        $raw = trim((string) $this->settings->get('general', 'site_name', 'Anggi Maulana'));
        if ($raw === '') {
            return 'Anggi Maulana';
        }
        $parts = preg_split('/\s*[|—–]\s*/u', $raw, 2);

        return trim($parts[0] ?? '') ?: $raw;
    }

    public function index(Request $request, ?string $categorySlug = null): Response
    {
        $q = trim((string) $request->query('q', ''));
        $category = $categorySlug ?: trim((string) $request->query('category', ''));
        $tag = trim((string) $request->query('tag', ''));
        $sort = (string) $request->query('sort', 'latest');
        $view = in_array($request->query('view'), ['grid', 'table'], true) ? $request->query('view') : 'grid';
        $defaultPerPage = $view === 'table' ? 20 : 12;
        $perPage = min(50, max(6, (int) $request->query('per_page', $defaultPerPage)));

        $page = max(1, (int) $request->query('page', 1));
        $locale = app()->getLocale();
        $likeQ = SearchSanitizer::escapeLike($q);

        // Auto-promote any due scheduled posts BEFORE reading/building cached blog index
        $this->scheduler->publishDueScheduledPosts(5);

        $buildBlogIndex = function () use ($q, $likeQ, $category, $categorySlug, $tag, $sort, $view, $perPage, $page, $locale) {

            $activeCategory = $category !== ''
                ? BlogCategory::where('slug', $category)->where('is_active', true)->first()
                : null;

            if ($categorySlug !== null && ! $activeCategory) {
                abort(404);
            }

            // Payload optimization (strip body HTML from listing — >70% smaller SSR payload!)
            $query = BlogPost::with(['category', 'cover'])
                ->where('status', 'published')
                ->select([
                    'id', 'category_id', 'author_name', 'series_name', 'series_order',
                    'title_en', 'title_id', 'slug', 'excerpt_en', 'excerpt_id', 'tags',
                    'cover_media_id', 'cover_image_url', 'published_at', 'is_featured',
                    'word_count', 'views_count', 'claps_count', 'seo_score',
                ]);

            if ($likeQ !== '') {
                $query->where(fn ($sub) => $sub
                    ->whereRaw("title_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("title_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("excerpt_en LIKE ? ESCAPE '\\'", ["%{$likeQ}%"])
                    ->orWhereRaw("excerpt_id LIKE ? ESCAPE '\\'", ["%{$likeQ}%"]));
            }

            if ($activeCategory) {
                $query->where('category_id', $activeCategory->id);
            }

            if ($tag !== '') {
                $safeTag = SearchSanitizer::escapeLike(str_replace('"', '', $tag));
                $query->whereRaw("tags LIKE ? ESCAPE '\\'", ['%"'.$safeTag.'%']);
            }

            match ($sort) {
                'popular' => $query->orderByDesc('views_count')->orderByDesc('claps_count'),
                'oldest' => $query->orderBy('published_at'),
                'reading_time' => $query->orderByDesc('word_count'),
                default => $query->orderByDesc('is_featured')->orderByDesc('published_at'),
            };

            $posts = $query->paginate($perPage)->withQueryString();
            $categories = BlogCategory::where('is_active', true)
                ->withCount(['posts' => fn ($pq) => $pq->where('status', 'published')])
                ->orderBy('sort_order')
                ->get();

            $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
            $siteName = $this->brandTitleSuffix();
            $pageSuffix = $page > 1 ? ($locale === 'id' ? " — Halaman {$page}" : " — Page {$page}") : '';
            $metaTitle = $activeCategory
                ? ($locale === 'id'
                    ? ($activeCategory->meta_title_id ?: "{$activeCategory->name_id} — Blog | {$siteName}")
                    : ($activeCategory->meta_title_en ?: "{$activeCategory->name_en} — Blog | {$siteName}"))
                : "Blog | {$siteName}";
            if ($pageSuffix !== '') {
                $metaTitle .= $pageSuffix;
            }

            $baseCanonical = $activeCategory ? "{$baseUrl}/blog/category/{$activeCategory->slug}" : "{$baseUrl}/blog";
            $canonical = ($page > 1 && $q === '' && $tag === '') ? "{$baseCanonical}?page={$page}" : $baseCanonical;

            $jsonLd = [];
            if ($q === '') {
                if ($activeCategory) {
                    $jsonLd[] = [
                        '@context' => 'https://schema.org',
                        '@type' => 'BreadcrumbList',
                        'itemListElement' => [
                            ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => $baseUrl.'/'],
                            ['@type' => 'ListItem', 'position' => 2, 'name' => 'Blog', 'item' => $baseUrl.'/blog'],
                            ['@type' => 'ListItem', 'position' => 3, 'name' => $locale === 'id' ? $activeCategory->name_id : $activeCategory->name_en, 'item' => $baseCanonical],
                        ],
                    ];
                }
                $jsonLd[] = [
                    '@context' => 'https://schema.org',
                    '@type' => 'CollectionPage',
                    'name' => $metaTitle,
                    'url' => $canonical,
                    'mainEntity' => [
                        '@type' => 'ItemList',
                        'itemListElement' => $posts->getCollection()->values()->map(fn ($p, $i) => [
                            '@type' => 'ListItem',
                            'position' => $i + 1,
                            'url' => "{$baseUrl}/blog/{$p->slug}",
                            'name' => $locale === 'id' ? $p->title_id : $p->title_en,
                        ])->all(),
                    ],
                ];
            }

            return [
                'posts' => $posts,
                'categories' => $categories,
                'activeCategory' => $activeCategory,
                'filters' => [
                    'q' => $q,
                    'category' => $category,
                    'tag' => $tag,
                    'sort' => $sort,
                    'view' => $view,
                    'per_page' => $perPage,
                ],
                'seo' => [
                    'title' => $metaTitle,
                    'description' => $activeCategory
                        ? ($locale === 'id' ? ($activeCategory->meta_description_id ?: $activeCategory->description_id) : ($activeCategory->meta_description_en ?: $activeCategory->description_en))
                        : 'Technical articles on production RAG architecture, MLOps, IndoBERT NLP, Flutter mobile AI, and Laravel 13 security.',
                    'canonical' => $canonical,
                    'og_image' => $activeCategory?->og_image ?: "{$baseUrl}/og-card/page/blog.jpg?lang={$locale}&v=".$this->realtimeCache->epoch(),
                    'robots' => ($q !== '' || $tag !== '') ? 'noindex, follow' : 'index, follow',
                    'json_ld' => $jsonLd,
                ],
            ];
        };

        $payload = ($q === '' && $tag === '')
            ? $this->realtimeCache->remember('public:blog:index:'.md5(json_encode([$category, $sort, $view, $perPage, $page, $locale])), 180, $buildBlogIndex)
            : $buildBlogIndex();

        return Inertia::render('Public/Blog/Index', $payload);
    }

    public function show(string $slug): Response|RedirectResponse
    {
        $post = BlogPost::with(['category', 'cover'])
            ->where('slug', $slug)
            ->where('status', 'published')
            ->first();

        // Fallback: if a scheduled post with this exact slug is already due, promote it now
        if (! $post) {
            $dueScheduled = BlogPost::where('slug', $slug)
                ->where('status', 'scheduled')
                ->whereNotNull('scheduled_at')
                ->where('scheduled_at', '<=', now('UTC'))
                ->exists();
            if ($dueScheduled) {
                $this->scheduler->publishDueScheduledPosts(5);
                $post = BlogPost::with(['category', 'cover'])
                    ->where('slug', $slug)
                    ->where('status', 'published')
                    ->first();
            }
        }

        // Smart slug prefix redirect before 404 (adopted from DagangBot reference)
        if (! $post) {
            $match = BlogPost::where('status', 'published')
                ->where(fn ($q) => $q->where('slug', 'like', $slug.'-%')->orWhere('slug', 'like', '%'.$slug.'%'))
                ->orderByDesc('published_at')
                ->first();
            if ($match) {
                return redirect()->to('/blog/'.$match->slug, 301);
            }
            abort(404);
        }

        $seriesPosts = $post->series_name
            ? BlogPost::where('status', 'published')
                ->where('series_name', $post->series_name)
                ->orderBy('series_order')
                ->get(['id', 'title_en', 'title_id', 'slug', 'series_order'])
            : collect();

        $related = BlogPost::with(['category', 'cover'])
            ->where('status', 'published')
            ->where('id', '!=', $post->id)
            ->select(['id', 'category_id', 'title_en', 'title_id', 'slug', 'excerpt_en', 'excerpt_id', 'cover_media_id', 'cover_image_url', 'published_at', 'word_count'])
            ->orderByRaw('CASE WHEN category_id = ? THEN 0 ELSE 1 END', [$post->category_id ?? 0])
            ->orderByDesc('published_at')
            ->limit(3)
            ->get();

        $prevPost = BlogPost::where('status', 'published')->where('published_at', '<', $post->published_at)->orderByDesc('published_at')->first(['slug', 'title_en', 'title_id']);
        $nextPost = BlogPost::where('status', 'published')->where('published_at', '>', $post->published_at)->orderBy('published_at')->first(['slug', 'title_en', 'title_id']);

        $baseUrl = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $locale = app()->getLocale();
        $rawTitle = $locale === 'id' ? ($post->meta_title_id ?: $post->title_id) : ($post->meta_title_en ?: $post->title_en);
        $title = str_contains($rawTitle, $siteName) ? $rawTitle : "{$rawTitle} | {$siteName}";
        $desc = $locale === 'id' ? ($post->meta_description_id ?: $post->excerpt_id) : ($post->meta_description_en ?: $post->excerpt_en);
        $ogImg = $post->og_image ?: "{$baseUrl}/og-card/blog/{$post->slug}.jpg?lang={$locale}&v=".($post->updated_at?->timestamp ?? 1);
        if ($ogImg && str_starts_with($ogImg, '/')) {
            $ogImg = $baseUrl.$ogImg;
        }

        $bodyForFaq = $locale === 'id' ? ($post->content_id ?: $post->content_en) : ($post->content_en ?: $post->content_id);
        $faqItems = $this->seoAnalyzer->extractFaqItems((string) $bodyForFaq);

        $jsonLd = [
            [
                '@context' => 'https://schema.org',
                '@type' => 'BlogPosting',
                'headline' => $locale === 'id' ? $post->title_id : $post->title_en,
                'description' => $desc,
                'image' => $ogImg,
                'datePublished' => $post->published_at?->toIso8601String(),
                'dateModified' => $post->updated_at?->toIso8601String(),
                'inLanguage' => $locale === 'id' ? 'id-ID' : 'en-US',
                'articleSection' => $post->category?->name_en ?? 'Engineering',
                'wordCount' => $post->word_count,
                'author' => ['@type' => 'Person', 'name' => $post->author_name ?: 'Anggi Maulana', 'url' => $baseUrl],
                'publisher' => ['@type' => 'Person', 'name' => $siteName, 'url' => $baseUrl],
                'mainEntityOfPage' => $post->canonical_url ?: "{$baseUrl}/blog/{$post->slug}",
                'keywords' => implode(', ', array_filter(array_merge([$post->focus_keyword_en], $post->tags ?? []))),
                ...(! empty($post->references_json) ? [
                    'citation' => array_values(array_map(static fn (array $ref): array => array_filter([
                        '@type' => 'CreativeWork',
                        'name' => $ref['title'] ?? '',
                        'url' => $ref['url'] ?? '',
                        'publisher' => ! empty($ref['source']) ? ['@type' => 'Organization', 'name' => $ref['source']] : null,
                    ]), array_filter($post->references_json, static fn ($r) => is_array($r) && ! empty($r['url'])))),
                ] : []),
            ],
            [
                '@context' => 'https://schema.org',
                '@type' => 'BreadcrumbList',
                'itemListElement' => array_values(array_filter([
                    ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => $baseUrl.'/'],
                    ['@type' => 'ListItem', 'position' => 2, 'name' => 'Blog', 'item' => $baseUrl.'/blog'],
                    $post->category ? ['@type' => 'ListItem', 'position' => 3, 'name' => $post->category->name_en, 'item' => "{$baseUrl}/blog/category/{$post->category->slug}"] : null,
                    ['@type' => 'ListItem', 'position' => $post->category ? 4 : 3, 'name' => $post->title_en, 'item' => "{$baseUrl}/blog/{$post->slug}"],
                ])),
            ],
        ];

        if (! empty($faqItems)) {
            $jsonLd[] = [
                '@context' => 'https://schema.org',
                '@type' => 'FAQPage',
                'mainEntity' => array_map(static fn (array $item): array => [
                    '@type' => 'Question',
                    'name' => $item['question'],
                    'acceptedAnswer' => [
                        '@type' => 'Answer',
                        'text' => $item['answer'],
                    ],
                ], $faqItems),
            ];
        }

        return Inertia::render('Public/Blog/Show', [
            'post' => $post,
            'seriesPosts' => $seriesPosts,
            'related' => $related,
            'hubLinks' => $this->linkResolver->resolveHubLinks($post),
            'prevPost' => $prevPost,
            'nextPost' => $nextPost,
            'giscus' => [
                'enabled' => $this->settings->getBool('giscus', 'enabled', false),
                'repo' => $this->settings->get('giscus', 'repo', ''),
                'repoId' => $this->settings->get('giscus', 'repo_id', ''),
                'category' => $this->settings->get('giscus', 'category', 'General'),
                'categoryId' => $this->settings->get('giscus', 'category_id', ''),
            ],
            'seo' => [
                'title' => $title,
                'description' => $desc,
                'canonical' => $post->canonical_url ?: "{$baseUrl}/blog/{$post->slug}",
                'og_type' => 'article',
                'og_image' => $ogImg,
                'robots' => $post->noindex ? 'noindex, follow' : 'index, follow',
                'json_ld' => $jsonLd,
            ],
        ]);
    }

    /**
     * RSS 2.0 Feed (/blog/feed.xml) with WebSub Hub discovery link (max 30 latest published posts).
     */
    public function rssFeed(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', config('portfolio.primary_url', url('/'))), '/');
        $siteName = $this->brandTitleSuffix();
        $posts = BlogPost::with('category')
            ->where('status', 'published')
            ->where('noindex', false)
            ->orderByDesc('published_at')
            ->limit(30)
            ->get();

        $esc = static fn (?string $v): string => htmlspecialchars((string) $v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $lastBuild = $posts->first()?->published_at?->toRfc2822String() ?? now()->toRfc2822String();

        $itemsXml = [];
        foreach ($posts as $p) {
            $link = "{$base}/blog/{$p->slug}";
            $pubDate = ($p->published_at ?? $p->updated_at ?? now())->toRfc2822String();
            $cat = $p->category?->name_en ?? 'Engineering';
            $desc = $p->excerpt_en ?: $p->meta_description_en ?: Str::limit(trim(strip_tags((string) $p->content_en)), 220);
            $itemsXml[] = implode("\n", [
                '    <item>',
                "      <title>{$esc($p->title_en)}</title>",
                "      <link>{$esc($link)}</link>",
                "      <guid isPermaLink=\"true\">{$esc($link)}</guid>",
                "      <pubDate>{$pubDate}</pubDate>",
                "      <dc:creator>{$esc($p->author_name ?: $siteName)}</dc:creator>",
                "      <category>{$esc($cat)}</category>",
                "      <description>{$esc($desc)}</description>",
                '    </item>',
            ]);
        }

        $xml = implode("\n", [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
            '  <channel>',
            "    <title>{$esc($siteName)} — Engineering Blog</title>",
            "    <link>{$esc($base)}/blog</link>",
            '    <description>Production RAG architecture, MLOps, Flutter mobile AI, and Laravel engineering notes.</description>',
            '    <language>en-us</language>',
            "    <lastBuildDate>{$lastBuild}</lastBuildDate>",
            '    <atom:link href="https://pubsubhubbub.appspot.com/" rel="hub" />',
            "    <atom:link href=\"{$esc($base)}/blog/feed.xml\" rel=\"self\" type=\"application/rss+xml\" />",
            implode("\n", $itemsXml),
            '  </channel>',
            '</rss>',
        ])."\n";

        return response($xml, 200, [
            'Content-Type' => 'application/rss+xml; charset=UTF-8',
            'Cache-Control' => 'public, max-age=900, stale-while-revalidate=3600',
        ]);
    }

    // --- ENTERPRISE TECHNICAL SEO ENGINE: Modular SitemapIndex + Clean Sub-Sitemaps, /llms.txt, GEO Robots.txt ---

    public function sitemapIndex(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $profile = SiteProfile::first();
        $profileAt = $profile?->updated_at?->toAtomString() ?? now()->toAtomString();
        $toAtom = static fn ($ts, string $fallback) => $ts ? Carbon::parse($ts)->toAtomString() : $fallback;

        $latestProjectAt = Project::where('is_published', true)->where('noindex', false)->max('updated_at');
        $latestBlogAt = BlogPost::where('status', 'published')->where('noindex', false)->max('updated_at');
        $latestJourneyTs = collect([
            Experience::max('updated_at'),
            Education::max('updated_at'),
            Certification::max('updated_at'),
            Skill::max('updated_at'),
        ])->filter()->max();

        $latestPagesTs = collect([
            $profile?->updated_at,
            $latestProjectAt,
            $latestBlogAt,
        ])->filter()->max();

        $sitemaps = [
            ['loc' => "{$base}/sitemap-pages.xml", 'lastmod' => $toAtom($latestPagesTs, $profileAt)],
            ['loc' => "{$base}/sitemap-projects.xml", 'lastmod' => $toAtom($latestProjectAt, $profileAt)],
            ['loc' => "{$base}/sitemap-blog.xml", 'lastmod' => $toAtom($latestBlogAt, $profileAt)],
            ['loc' => "{$base}/sitemap-journey.xml", 'lastmod' => $toAtom($latestJourneyTs, $profileAt)],
        ];

        $chunks = [];
        foreach ($sitemaps as $sm) {
            $loc = htmlspecialchars($sm['loc'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
            $chunks[] = implode("\n", [
                '  <sitemap>',
                "    <loc>{$loc}</loc>",
                "    <lastmod>{$sm['lastmod']}</lastmod>",
                '  </sitemap>',
            ]);
        }

        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
            .'<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n"
            .implode("\n", $chunks)."\n"
            .'</sitemapindex>'."\n";

        return response($xml, 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Cache-Control' => 'public, max-age=900, stale-while-revalidate=3600',
        ]);
    }

    public function sitemapPages(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $profile = SiteProfile::with('avatar')->first();
        $profileAt = $profile?->updated_at?->toAtomString() ?? now()->toAtomString();
        $toAtom = static fn ($ts, string $fallback) => $ts ? Carbon::parse($ts)->toAtomString() : $fallback;
        $toAbs = static function (?string $url) use ($base): ?string {
            if (! $url || trim($url) === '') {
                return null;
            }
            if (str_starts_with($url, 'http://') || str_starts_with($url, 'https://')) {
                return $url;
            }

            return $base.'/'.ltrim($url, '/');
        };

        $heroImages = [];
        $heroPhotos = is_array($profile?->hero_photos_json) ? $profile->hero_photos_json : [];
        if (! empty($heroPhotos[0]['url'])) {
            $img = $toAbs((string) $heroPhotos[0]['url']);
            if ($img) {
                $heroImages[] = ['loc' => $img, 'title' => ($profile->full_name ?: 'Anggi Maulana').' — Portrait'];
            }
        } elseif ($profile?->avatar?->url) {
            $img = $toAbs($profile->avatar->url);
            if ($img) {
                $heroImages[] = ['loc' => $img, 'title' => ($profile->full_name ?: 'Anggi Maulana').' — Portrait'];
            }
        }

        $urls = [
            ['loc' => "{$base}/", 'lastmod' => $profileAt, 'changefreq' => 'weekly', 'priority' => '1.0', 'images' => $heroImages],
            ['loc' => "{$base}/projects", 'lastmod' => $toAtom(Project::where('is_published', true)->max('updated_at'), $profileAt), 'changefreq' => 'weekly', 'priority' => '0.9'],
            ['loc' => "{$base}/blog", 'lastmod' => $toAtom(BlogPost::where('status', 'published')->max('updated_at'), $profileAt), 'changefreq' => 'daily', 'priority' => '0.9'],
            ['loc' => "{$base}/resume", 'lastmod' => $profileAt, 'changefreq' => 'monthly', 'priority' => '0.9'],
            ['loc' => "{$base}/faq", 'lastmod' => $profileAt, 'changefreq' => 'monthly', 'priority' => '0.7'],
            ['loc' => "{$base}/contact", 'lastmod' => $profileAt, 'changefreq' => 'monthly', 'priority' => '0.8'],
        ];

        return $this->renderRichUrlSet($urls);
    }

    public function sitemapProjects(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $urls = Project::with('cover')->where('is_published', true)->where('noindex', false)->orderByDesc('updated_at')->get()->map(fn ($p) => [
            'loc' => "{$base}/projects/{$p->slug}",
            'lastmod' => $p->updated_at?->toAtomString() ?? now()->toAtomString(),
            'priority' => $p->is_featured ? '0.9' : '0.8',
            'changefreq' => 'monthly',
            'images' => $p->cover?->url ? [['loc' => str_starts_with($p->cover->url, 'http') ? $p->cover->url : $base.'/'.ltrim($p->cover->url, '/'), 'title' => $p->title_en]] : [],
        ])->all();

        return $this->renderRichUrlSet($urls);
    }

    public function sitemapBlog(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $latestBlog = BlogPost::where('status', 'published')->max('updated_at');
        $fallback = $latestBlog ? Carbon::parse($latestBlog)->toAtomString() : now()->toAtomString();
        $urls = [];

        foreach (BlogCategory::where('is_active', true)->whereHas('posts', fn ($pq) => $pq->where('status', 'published')->where('noindex', false))->get() as $cat) {
            $urls[] = ['loc' => "{$base}/blog/category/{$cat->slug}", 'lastmod' => $cat->updated_at?->toAtomString() ?? $fallback, 'priority' => '0.7', 'changefreq' => 'weekly'];
        }

        foreach (BlogPost::with('cover')->where('status', 'published')->where('noindex', false)->orderByDesc('published_at')->limit(500)->get() as $post) {
            $img = $post->cover?->url ?: $post->cover_image_url;
            $urls[] = [
                'loc' => "{$base}/blog/{$post->slug}",
                'lastmod' => $post->updated_at?->toAtomString() ?? $fallback,
                'priority' => '0.85',
                'changefreq' => 'weekly',
                'images' => $img ? [['loc' => str_starts_with($img, 'http') ? $img : $base.'/'.ltrim($img, '/'), 'title' => $post->title_en]] : [],
            ];
        }

        return $this->renderRichUrlSet($urls);
    }

    public function sitemapJourney(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $fallback = now()->toAtomString();
        $toAtom = static fn ($ts) => $ts ? Carbon::parse($ts)->toAtomString() : $fallback;

        $certImages = [];
        foreach (Certification::with('image')->orderByDesc('issued_at')->get() as $c) {
            if ($c->image?->url) {
                $img = str_starts_with($c->image->url, 'http') ? $c->image->url : $base.'/'.ltrim($c->image->url, '/');
                $certImages[] = ['loc' => $img, 'title' => "{$c->title_en} — {$c->issuer}"];
            }
        }

        $urls = [
            ['loc' => "{$base}/experience", 'lastmod' => $toAtom(Experience::max('updated_at')), 'priority' => '0.8', 'changefreq' => 'monthly'],
            ['loc' => "{$base}/education", 'lastmod' => $toAtom(Education::max('updated_at')), 'priority' => '0.7', 'changefreq' => 'monthly'],
            ['loc' => "{$base}/certifications", 'lastmod' => $toAtom(Certification::max('updated_at')), 'priority' => '0.8', 'changefreq' => 'monthly', 'images' => $certImages],
            ['loc' => "{$base}/skills", 'lastmod' => $toAtom(Skill::max('updated_at')), 'priority' => '0.8', 'changefreq' => 'monthly'],
        ];

        return $this->renderRichUrlSet($urls);
    }

    /**
     * AI/LLM Discovery Index (/llms.txt) — Structured live Markdown profile for ChatGPT, Claude, Perplexity & Gemini.
     */
    public function llmsTxt(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $profile = SiteProfile::first();
        $projects = Project::with('skills')->where('is_published', true)->orderByDesc('is_featured')->orderBy('sort_order')->limit(15)->get();
        $experiences = Experience::orderByDesc('is_current')->orderByDesc('started_at')->limit(10)->get();
        $educations = Education::orderByDesc('started_at')->limit(5)->get();
        $certs = Certification::orderByDesc('is_featured')->orderByDesc('issued_at')->limit(12)->get();
        $posts = BlogPost::where('status', 'published')->orderByDesc('published_at')->limit(15)->get();

        $lines = [
            '# '.($profile?->full_name ?: 'Anggi Maulana').' — '.($profile?->headline_en ?: 'AI/ML & Fullstack Software Engineer'),
            '',
            '> '.($profile?->bio_en ?: 'Software & Machine Learning Engineer building AI-powered systems, RAG pipelines, Flutter apps, and scalable web applications.'),
            '',
            '- Website: '.$base,
            '- Location: '.($profile?->location ?: 'Indramayu, West Java, Indonesia'),
            '- Availability: '.($profile?->availability_label_en ?: 'Open for Software / ML Engineering Roles & Select Projects'),
            '- Sitemap: '.$base.'/sitemap.xml',
            '',
            '## Key Pages',
            "- [Home]({$base}/)",
            "- [Projects & Case Studies]({$base}/projects)",
            "- [Experience & Training]({$base}/experience)",
            "- [Education]({$base}/education)",
            "- [Verified Certifications]({$base}/certifications)",
            "- [Technical Skills Matrix]({$base}/skills)",
            "- [Resume & Live ATS CV]({$base}/resume)",
            "- [Engineering Blog]({$base}/blog)",
            "- [FAQ]({$base}/faq)",
            "- [Contact]({$base}/contact)",
            '',
            '## Featured Projects',
        ];

        foreach ($projects as $p) {
            $stack = $p->skills->pluck('name')->implode(', ');
            $lines[] = "- [{$p->title_en}]({$base}/projects/{$p->slug}) ({$p->year}, {$p->status}): {$p->summary_en}".($stack ? " [Stack: {$stack}]" : '');
        }

        $lines[] = '';
        $lines[] = '## Experience & Cohorts';
        foreach ($experiences as $e) {
            $period = substr((string) $e->started_at, 0, 7).' - '.($e->is_current ? 'Present' : substr((string) $e->ended_at, 0, 7));
            $lines[] = "- {$e->role_en} at {$e->organization} ({$period}, {$e->employment_mode}".($e->location ? ", {$e->location}" : '').')';
        }

        if ($educations->isNotEmpty()) {
            $lines[] = '';
            $lines[] = '## Education';
            foreach ($educations as $ed) {
                $lines[] = "- {$ed->degree_en} in {$ed->field_en}, {$ed->institution}";
            }
        }

        if ($certs->isNotEmpty()) {
            $lines[] = '';
            $lines[] = '## Verified Certifications';
            foreach ($certs as $c) {
                $lines[] = "- [{$c->title_en}]({$base}/certifications?cert={$c->slug}) — {$c->issuer}";
            }
        }

        if ($posts->isNotEmpty()) {
            $lines[] = '';
            $lines[] = '## Engineering Blog Articles';
            foreach ($posts as $post) {
                $lines[] = "- [{$post->title_en}]({$base}/blog/{$post->slug}): {$post->excerpt_en}";
            }
        }

        return response(implode("\n", $lines)."\n", 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Cache-Control' => 'public, max-age=900',
        ]);
    }

    /**
     * Dynamic robots.txt — Security by Non-Disclosure (NEVER lists admin prefix!) + GEO/AEO AI Crawler Allowlist.
     */
    public function robotsTxt(): HttpResponse
    {
        $base = rtrim((string) $this->settings->get('seo', 'primary_url', url('/')), '/');
        $allowAi = $this->settings->getBool('seo', 'allow_ai_crawlers', true);
        $extra = trim((string) $this->settings->get('seo', 'custom_robots_extra', ''));

        $lines = [
            'User-agent: *',
            'Allow: /',
            'Disallow: /api/',
            '',
        ];

        if ($allowAi) {
            foreach (['GPTBot', 'ChatGPT-User', 'ClaudeBot', 'anthropic-ai', 'PerplexityBot', 'Google-Extended'] as $bot) {
                $lines[] = "User-agent: {$bot}";
                $lines[] = 'Allow: /';
                $lines[] = '';
            }
        }

        if ($extra !== '') {
            $lines[] = $extra;
            $lines[] = '';
        }

        $lines[] = "Sitemap: {$base}/sitemap.xml";
        $lines[] = "# AI/LLM Discovery: {$base}/llms.txt";

        return response(implode("\n", $lines), 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    public function indexNowKeyFile(string $key): HttpResponse
    {
        $configured = trim((string) $this->settings->get('seo', 'indexnow_key', ''));
        if ($configured === '' || ! hash_equals($configured, $key)) {
            abort(404);
        }

        return response($configured, 200, ['Content-Type' => 'text/plain; charset=UTF-8']);
    }

    private function renderRichUrlSet(array $urls): HttpResponse
    {
        $hasImages = false;
        $chunks = [];
        foreach ($urls as $u) {
            $rawLoc = (string) $u['loc'];
            $loc = htmlspecialchars($rawLoc, ENT_XML1 | ENT_QUOTES, 'UTF-8');
            $lines = [
                '  <url>',
                "    <loc>{$loc}</loc>",
                "    <lastmod>{$u['lastmod']}</lastmod>",
                "    <changefreq>{$u['changefreq']}</changefreq>",
                "    <priority>{$u['priority']}</priority>",
            ];
            foreach (($u['images'] ?? []) as $img) {
                $hasImages = true;
                $imgLoc = htmlspecialchars($img['loc'], ENT_XML1 | ENT_QUOTES, 'UTF-8');
                $imgTitle = htmlspecialchars((string) ($img['title'] ?? ''), ENT_XML1 | ENT_QUOTES, 'UTF-8');
                $lines[] = '    <image:image>';
                $lines[] = "      <image:loc>{$imgLoc}</image:loc>";
                if ($imgTitle !== '') {
                    $lines[] = "      <image:title>{$imgTitle}</image:title>";
                }
                $lines[] = '    </image:image>';
            }
            $lines[] = '  </url>';
            $chunks[] = implode("\n", $lines);
        }

        $rootOpen = $hasImages
            ? '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'."\n".'        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'
            : '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

        $body = empty($chunks) ? '' : implode("\n", $chunks)."\n";
        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
            .$rootOpen."\n"
            .$body
            .'</urlset>'."\n";

        return response($xml, 200, ['Content-Type' => 'application/xml; charset=UTF-8', 'Cache-Control' => 'public, max-age=900, stale-while-revalidate=3600']);
    }
}
