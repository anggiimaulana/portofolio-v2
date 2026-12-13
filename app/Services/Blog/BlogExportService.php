<?php

namespace App\Services\Blog;

use App\Models\BlogBatch;
use App\Models\BlogPost;
use App\Support\SearchSanitizer;
use Illuminate\Support\Str;
use ZipArchive;

class BlogExportService
{
    public function toCleanHtml(BlogPost $post, string $locale = 'en'): string
    {
        $title = $locale === 'id' ? ($post->title_id ?: $post->title_en) : $post->title_en;
        $excerpt = $locale === 'id' ? ($post->excerpt_id ?: $post->excerpt_en) : $post->excerpt_en;
        $body = $locale === 'id' ? ($post->content_id ?: $post->content_en) : ($post->content_en ?: $post->content_id);
        $metaTitle = $locale === 'id' ? ($post->meta_title_id ?: $title) : ($post->meta_title_en ?: $title);
        $metaDesc = $locale === 'id' ? ($post->meta_description_id ?: $excerpt) : ($post->meta_description_en ?: $excerpt);

        $esc = static fn (?string $v): string => htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8');
        $referencesHtml = '';
        $refs = array_values(array_filter(is_array($post->references_json) ? $post->references_json : [], static fn ($r) => is_array($r) && ! empty($r['title']) && ! empty($r['url'])));
        if (! empty($refs)) {
            $listItems = array_map(static function (array $ref) use ($esc): string {
                $src = ! empty($ref['source']) ? ' — <span>'.$esc((string) $ref['source']).'</span>' : '';

                return '<li><a href="'.$esc((string) $ref['url']).'" rel="noopener noreferrer nofollow">'.$esc((string) $ref['title']).'</a>'.$src.'</li>';
            }, $refs);
            $referencesHtml = "\n    <section><h2>References</h2><ol>".implode('', $listItems).'</ol></section>';
        }

        return <<<HTML
<!DOCTYPE html>
<html lang="{$esc($locale)}">
<head>
  <meta charset="utf-8">
  <title>{$esc($metaTitle)}</title>
  <meta name="description" content="{$esc($metaDesc)}">
  <link rel="canonical" href="{$esc($post->canonical_url)}">
</head>
<body>
  <article>
    <h1>{$esc($title)}</h1>
    <p><em>{$esc($excerpt)}</em></p>
    {$body}{$referencesHtml}
  </article>
</body>
</html>
HTML;
    }

    public function toMarkdown(BlogPost $post, string $locale = 'en'): string
    {
        $title = $locale === 'id' ? ($post->title_id ?: $post->title_en) : $post->title_en;
        $excerpt = $locale === 'id' ? ($post->excerpt_id ?: $post->excerpt_en) : $post->excerpt_en;
        $html = (string) ($locale === 'id' ? ($post->content_id ?: $post->content_en) : ($post->content_en ?: $post->content_id));

        $md = $html;
        $md = preg_replace('/<h2[^>]*>([\s\S]*?)<\/h2>/i', "\n## $1\n\n", $md) ?? $md;
        $md = preg_replace('/<h3[^>]*>([\s\S]*?)<\/h3>/i', "\n### $1\n\n", $md) ?? $md;
        $md = preg_replace('/<h4[^>]*>([\s\S]*?)<\/h4>/i', "\n#### $1\n\n", $md) ?? $md;
        $md = preg_replace('/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/i', '**$2**', $md) ?? $md;
        $md = preg_replace('/<(em|i)[^>]*>([\s\S]*?)<\/\1>/i', '*$2*', $md) ?? $md;
        $md = preg_replace('/<a[^>]*href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)<\/a>/i', '[$2]($1)', $md) ?? $md;
        $md = preg_replace('/<li[^>]*>([\s\S]*?)<\/li>/i', "- $1\n", $md) ?? $md;
        $md = preg_replace('/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i', "\n> $1\n\n", $md) ?? $md;
        $md = preg_replace('/<p[^>]*>([\s\S]*?)<\/p>/i', "$1\n\n", $md) ?? $md;
        $md = preg_replace('/<br\s*\/?>/i', "\n", $md) ?? $md;
        $md = strip_tags($md);
        $md = html_entity_decode($md, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $md = preg_replace("/\n{3,}/", "\n\n", $md) ?? $md;

        $frontmatter = implode("\n", [
            '---',
            'title: "'.str_replace('"', '\\"', (string) $title).'"',
            'slug: "'.$post->slug.'"',
            'focus_keyword: "'.str_replace('"', '\\"', (string) $post->focus_keyword_en).'"',
            'funnel: "'.($post->funnel ?: 'tofu').'"',
            'status: "'.$post->status.'"',
            '---',
        ]);

        $refsMd = '';
        $refs = array_values(array_filter(is_array($post->references_json) ? $post->references_json : [], static fn ($r) => is_array($r) && ! empty($r['title']) && ! empty($r['url'])));
        if (! empty($refs)) {
            $lines = array_map(static function (array $ref, int $i): string {
                $src = ! empty($ref['source']) ? ' ('.$ref['source'].')' : '';

                return ($i + 1).'. ['.$ref['title'].']('.$ref['url'].')'.$src;
            }, $refs, array_keys($refs));
            $refsMd = "\n\n## References\n\n".implode("\n", $lines);
        }

        return "{$frontmatter}\n\n# {$title}\n\n> {$excerpt}\n\n".trim($md).$refsMd."\n";
    }

    public function buildCsv(iterable $posts): string
    {
        $handle = fopen('php://temp', 'r+');
        fputcsv($handle, [
            'ID', 'Slug', 'Title (EN)', 'Funnel', 'Sector', 'Status', 'Focus Keyword',
            'SEO Score', 'Words', 'Scheduled At', 'Published At', 'GSC Index Status', 'Canonical URL',
        ]);

        foreach ($posts as $post) {
            fputcsv($handle, [
                $post->id,
                SearchSanitizer::neutralizeCsvCell($post->slug),
                SearchSanitizer::neutralizeCsvCell($post->title_en),
                SearchSanitizer::neutralizeCsvCell($post->funnel ?: '-'),
                SearchSanitizer::neutralizeCsvCell($post->sector ?: '-'),
                SearchSanitizer::neutralizeCsvCell($post->status),
                SearchSanitizer::neutralizeCsvCell((string) $post->focus_keyword_en),
                $post->seo_score,
                $post->word_count,
                $post->scheduled_at?->toIso8601String() ?? '',
                $post->published_at?->toIso8601String() ?? '',
                SearchSanitizer::neutralizeCsvCell($post->gsc_index_status ?: 'unchecked'),
                SearchSanitizer::neutralizeCsvCell((string) $post->canonical_url),
            ]);
        }

        rewind($handle);
        $csv = stream_get_contents($handle) ?: '';
        fclose($handle);

        return $csv;
    }

    public function buildBatchZip(BlogBatch $batch, string $format = 'markdown', string $locale = 'en'): string
    {
        $tmpPath = sys_get_temp_dir().DIRECTORY_SEPARATOR.'blog-batch-'.$batch->id.'-'.Str::random(6).'.zip';
        $zip = new ZipArchive;
        if ($zip->open($tmpPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new \RuntimeException('Gagal membuat arsip ZIP ekspor batch.');
        }

        $posts = $batch->posts()->orderBy('batch_seq')->get();
        foreach ($posts as $idx => $post) {
            $seq = str_pad((string) ($idx + 1), 3, '0', STR_PAD_LEFT);
            if ($format === 'html') {
                $zip->addFromString("{$seq}-{$post->slug}.html", $this->toCleanHtml($post, $locale));
            } else {
                $zip->addFromString("{$seq}-{$post->slug}.md", $this->toMarkdown($post, $locale));
            }
        }
        $zip->addFromString('summary.csv', $this->buildCsv($posts));
        $zip->close();

        return $tmpPath;
    }
}
