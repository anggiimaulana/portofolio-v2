<?php

namespace App\Services\Seo;

use App\Models\BlogPost;
use App\Models\Project;
use App\Services\Settings\SystemSettingService;
use Illuminate\Database\Eloquent\Collection;

class InternalLinkResolverService
{
    public function __construct(
        private readonly SystemSettingService $settings,
    ) {}

    /**
     * Resolve `[internal_link: topik]` placeholders in HTML/Markdown against live published BlogPosts & Projects.
     */
    public function resolvePlaceholders(string $html, ?int $excludePostId = null): string
    {
        if (! str_contains($html, '[internal_link:')) {
            return $html;
        }

        $posts = BlogPost::where('status', 'published')
            ->when($excludePostId, fn ($q) => $q->where('id', '!=', $excludePostId))
            ->orderByDesc('published_at')
            ->limit(150)
            ->get(['id', 'title_en', 'title_id', 'slug', 'focus_keyword_en', 'focus_keyword_id']);

        $projects = Project::where('is_published', true)
            ->orderByDesc('is_featured')
            ->limit(50)
            ->get(['id', 'title_en', 'title_id', 'slug', 'summary_en']);

        return preg_replace_callback('/\[internal_link:\s*([^\]]+)\]/i', static function (array $m) use ($posts, $projects): string {
            $topic = trim($m[1]);
            $tokens = array_filter(
                preg_split('/\s+/u', mb_strtolower(preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $topic) ?? '')) ?: [],
                static fn (string $t): bool => mb_strlen($t) >= 3
            );

            $bestUrl = '/blog';
            $bestTitle = $topic;
            $bestScore = 0;

            foreach ($posts as $p) {
                $hay = mb_strtolower(implode(' ', array_filter([$p->title_en, $p->title_id, $p->focus_keyword_en, $p->focus_keyword_id, $p->slug])));
                $score = 0;
                foreach ($tokens as $tok) {
                    if (str_contains($hay, $tok)) {
                        $score += 2;
                    }
                }
                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestUrl = '/blog/'.$p->slug;
                    $bestTitle = $p->title_en ?: $topic;
                }
            }

            foreach ($projects as $proj) {
                $hay = mb_strtolower(implode(' ', array_filter([$proj->title_en, $proj->title_id, $proj->slug, $proj->summary_en])));
                $score = 0;
                foreach ($tokens as $tok) {
                    if (str_contains($hay, $tok)) {
                        $score++;
                    }
                }
                if ($score > $bestScore) {
                    $bestScore = $score;
                    $bestUrl = '/projects/'.$proj->slug;
                    $bestTitle = $proj->title_en ?: $topic;
                }
            }

            $safeHref = htmlspecialchars($bestUrl, ENT_QUOTES, 'UTF-8');
            $safeLabel = htmlspecialchars($topic !== '' ? $topic : $bestTitle, ENT_QUOTES, 'UTF-8');

            return "<a href=\"{$safeHref}\">{$safeLabel}</a>";
        }, $html) ?? $html;
    }

    /**
     * Hub-and-Spoke internal links: map Blog article context -> relevant Portfolio Hubs & Projects.
     *
     * @return array<int, array{label_en: string, label_id: string, url: string, badge: string}>
     */
    public function resolveHubLinks(BlogPost $post): array
    {
        $hay = mb_strtolower(implode(' ', array_filter([
            $post->title_en,
            $post->title_id,
            $post->focus_keyword_en,
            $post->focus_keyword_id,
            $post->category?->slug,
            implode(' ', (array) ($post->tags ?? [])),
        ])));

        $customMapRaw = $this->settings->get('blog_strategy', 'internal_links_map', '');
        $customLinks = [];
        if (is_string($customMapRaw) && trim($customMapRaw) !== '') {
            $decoded = json_decode($customMapRaw, true);
            if (is_array($decoded)) {
                foreach ($decoded as $rule) {
                    $kw = mb_strtolower(trim((string) ($rule['keyword'] ?? '')));
                    $url = trim((string) ($rule['url'] ?? ''));
                    $label = trim((string) ($rule['label'] ?? ''));
                    if ($kw !== '' && $url !== '' && $label !== '' && str_contains($hay, $kw)) {
                        $customLinks[] = [
                            'label_en' => $label,
                            'label_id' => $label,
                            'url' => $url,
                            'badge' => 'Featured Hub',
                        ];
                    }
                }
            }
        }

        $catalog = [
            ['match' => ['rag', 'llm', 'ai', 'nlp', 'indobert', 'ml', 'vector', 'chatbot'], 'label_en' => 'Explore AI/ML & RAG Projects', 'label_id' => 'Jelajahi Proyek AI/ML & RAG', 'url' => '/projects', 'badge' => 'Case Studies'],
            ['match' => ['flutter', 'mobile', 'dart', 'android', 'tflite'], 'label_en' => 'Mobile & Cross-Platform Work', 'label_id' => 'Karya Mobile & Flutter', 'url' => '/projects', 'badge' => 'Mobile'],
            ['match' => ['laravel', 'security', 'owasp', 'seo', 'api', 'backend', 'fullstack'], 'label_en' => 'Technical Skills & Architecture Matrix', 'label_id' => 'Matriks Keahlian & Arsitektur', 'url' => '/skills', 'badge' => 'Capabilities'],
            ['match' => ['career', 'resume', 'hiring', 'consult', 'architecture', 'cto'], 'label_en' => 'Official ATS Resume & Credentials', 'label_id' => 'Resume Resmi & Sertifikasi', 'url' => '/resume', 'badge' => 'Credentials'],
            ['match' => ['project', 'build', 'hire', 'service', 'jasa'], 'label_en' => 'Discuss a Project or Role', 'label_id' => 'Diskusi Proyek atau Rekrutmen', 'url' => '/contact', 'badge' => 'Consultation'],
        ];

        $links = $customLinks;
        foreach ($catalog as $item) {
            foreach ($item['match'] as $kw) {
                if (str_contains($hay, $kw)) {
                    $links[] = [
                        'label_en' => $item['label_en'],
                        'label_id' => $item['label_id'],
                        'url' => $item['url'],
                        'badge' => $item['badge'],
                    ];
                    break;
                }
            }
        }

        if (count($links) < 3) {
            $defaults = [
                ['label_en' => 'Shipped Engineering Projects', 'label_id' => 'Proyek & Studi Kasus Terbangun', 'url' => '/projects', 'badge' => 'Projects'],
                ['label_en' => 'Verified Technical Certifications', 'label_id' => 'Sertifikasi Teknis Terverifikasi', 'url' => '/certifications', 'badge' => 'Verified'],
                ['label_en' => 'Contact & Collaboration', 'label_id' => 'Kontak & Kolaborasi', 'url' => '/contact', 'badge' => 'Connect'],
            ];
            foreach ($defaults as $def) {
                $links[] = $def;
            }
        }

        return collect($links)->unique('url')->take(3)->values()->all();
    }

    /**
     * Find published BlogPosts related to a Project (closes one-way Hub-and-Spoke linking).
     *
     * @return Collection<int, BlogPost>
     */
    public function relatedArticlesForProject(Project $project, int $limit = 3): Collection
    {
        $project->loadMissing('skills');
        $keywords = array_filter(array_merge(
            $project->skills->pluck('name')->all(),
            preg_split('/\s+/u', (string) $project->title_en) ?: []
        ), static fn ($w): bool => mb_strlen((string) $w) >= 3);

        $posts = BlogPost::where('status', 'published')
            ->select(['id', 'category_id', 'title_en', 'title_id', 'slug', 'excerpt_en', 'excerpt_id', 'tags', 'focus_keyword_en', 'word_count', 'published_at'])
            ->orderByDesc('published_at')
            ->limit(40)
            ->get();

        if ($posts->isEmpty()) {
            return $posts;
        }

        $scored = $posts->map(function (BlogPost $p) use ($keywords): array {
            $hay = mb_strtolower(implode(' ', array_filter([
                $p->title_en,
                $p->title_id,
                $p->focus_keyword_en,
                implode(' ', (array) ($p->tags ?? [])),
            ])));
            $hits = 0;
            foreach ($keywords as $kw) {
                if (str_contains($hay, mb_strtolower((string) $kw))) {
                    $hits++;
                }
            }

            return ['post' => $p, 'hits' => $hits];
        })->sortByDesc('hits')->take($limit)->pluck('post')->values();

        return new Collection($scored->all());
    }
}
