<?php

namespace App\Services\Rag;

use App\Models\Achievement;
use App\Models\BlogPost;
use App\Models\Certification;
use App\Models\Education;
use App\Models\Experience;
use App\Models\Faq;
use App\Models\KbChunk;
use App\Models\KbSource;
use App\Models\Project;
use App\Models\Resume;
use App\Models\Service;
use App\Models\SiteProfile;
use App\Models\Skill;
use App\Models\SocialLink;
use App\Models\Testimonial;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Smalot\PdfParser\Parser;
use Throwable;

class KnowledgeBaseService
{
    public function __construct(
        private readonly AiKeyPoolService $keyPool,
        private readonly VectorStoreService $vectorStore,
    ) {}

    public function chunkText(string $text, int $chunkSize = 700, int $overlap = 120): array
    {
        $clean = trim(preg_replace("/\r\n|\r/", "\n", $text) ?? '');
        if ($clean === '') {
            return [];
        }

        $paragraphs = preg_split("/\n{2,}/", $clean) ?: [$clean];
        $chunks = [];
        $current = '';

        foreach ($paragraphs as $para) {
            $para = trim($para);
            if ($para === '') {
                continue;
            }
            if (mb_strlen($current) + mb_strlen($para) + 2 <= $chunkSize) {
                $current = $current === '' ? $para : $current."\n\n".$para;
            } else {
                if ($current !== '') {
                    $chunks[] = $current;
                }
                if (mb_strlen($para) > $chunkSize) {
                    $offset = 0;
                    $len = mb_strlen($para);
                    while ($offset < $len) {
                        $chunks[] = trim(mb_substr($para, $offset, $chunkSize));
                        $offset += max(100, $chunkSize - $overlap);
                    }
                    $current = '';
                } else {
                    $tail = $current !== '' ? mb_substr($current, -$overlap) : '';
                    $current = trim($tail !== '' ? $tail."\n".$para : $para);
                }
            }
        }

        if ($current !== '') {
            $chunks[] = $current;
        }

        return array_values(array_filter($chunks));
    }

    /**
     * Zero-downtime Blue-Green version swap training for a single Knowledge Base source.
     */
    public function trainSource(KbSource $source): array
    {
        $nextVersion = (int) $source->version + 1;
        $source->update(['status' => 'training', 'last_error' => null]);

        try {
            $chunksText = $this->chunkText((string) $source->raw_content);
            if (empty($chunksText)) {
                $source->update(['status' => 'failed', 'last_error' => 'Konten kosong dan tidak dapat di-chunk.']);

                return ['ok' => false, 'chunks' => 0, 'message' => 'Konten sumber kosong.'];
            }

            $createdChunks = [];
            $externalBatch = [];

            foreach ($chunksText as $idx => $chunkContent) {
                $embed = $this->keyPool->embedText($chunkContent);
                $vector = $embed['vector'] ?? null;

                $chunk = KbChunk::create([
                    'kb_source_id' => $source->id,
                    'chunk_index' => $idx,
                    'content' => $chunkContent,
                    'token_estimate' => max(1, (int) ceil(mb_strlen($chunkContent) / 4)),
                    'metadata_json' => [
                        'title' => $source->title,
                        'category' => $source->category,
                        'url' => $source->public_url,
                        'source_type' => $source->source_type,
                    ],
                    'embedding_json' => $vector ? json_encode($vector) : null,
                    'embedding_dim' => $vector ? count($vector) : 0,
                    'index_version' => $nextVersion,
                ]);

                $createdChunks[] = $chunk;
                if ($vector) {
                    $externalBatch[] = [
                        'id' => $chunk->id,
                        'vector' => $vector,
                        'title' => $source->title,
                        'category' => $source->category,
                        'url' => $source->public_url,
                        'content' => $chunkContent,
                    ];
                }
            }

            if (! empty($externalBatch)) {
                $this->vectorStore->upsertExternalChunks($source->id, $externalBatch);
            }

            // Atomic version swap (zero-downtime: old chunks stay live until this exact commit)
            DB::transaction(function () use ($source, $nextVersion, $createdChunks) {
                $source->update([
                    'version' => $nextVersion,
                    'chunks_count' => count($createdChunks),
                    'status' => 'trained',
                    'last_trained_at' => now(),
                    'last_error' => null,
                ]);
                KbChunk::where('kb_source_id', $source->id)
                    ->where('index_version', '<', $nextVersion)
                    ->delete();
            });

            return [
                'ok' => true,
                'chunks' => count($createdChunks),
                'embedded' => count($externalBatch),
                'message' => "Berhasil melatih {$source->title} (".count($createdChunks).' chunks, versi v'.$nextVersion.').',
            ];
        } catch (Throwable $e) {
            KbChunk::where('kb_source_id', $source->id)->where('index_version', $nextVersion)->delete();
            $source->update(['status' => 'failed', 'last_error' => Str::limit($e->getMessage(), 500)]);

            return ['ok' => false, 'chunks' => 0, 'message' => 'Training gagal: '.Str::limit($e->getMessage(), 180)];
        }
    }

    /**
     * Ultra-fast (<3ms, zero network calls) local lexical chunk refresh used during Admin CRUD saves.
     * Keeps chatbot search immediately aware of new/edited CMS content while marking status='staging'
     * so vector embeddings can be trained cleanly without blocking Admin CRUD HTTP requests.
     */
    private function refreshLocalChunksFast(KbSource $source): void
    {
        $chunksText = $this->chunkText((string) $source->raw_content);
        if (empty($chunksText)) {
            return;
        }

        $nextVersion = max(1, (int) $source->version + 1);
        $now = now();
        $metaJson = json_encode([
            'title' => $source->title,
            'category' => $source->category,
            'url' => $source->public_url,
            'source_type' => $source->source_type,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $rows = [];
        foreach ($chunksText as $idx => $chunkContent) {
            $rows[] = [
                'kb_source_id' => $source->id,
                'chunk_index' => $idx,
                'content' => $chunkContent,
                'token_estimate' => max(1, (int) ceil(mb_strlen($chunkContent) / 4)),
                'metadata_json' => $metaJson,
                'embedding_json' => null,
                'embedding_dim' => 0,
                'index_version' => $nextVersion,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        DB::transaction(function () use ($source, $nextVersion, $rows) {
            KbChunk::insert($rows);
            $source->update([
                'version' => $nextVersion,
                'chunks_count' => count($rows),
                'status' => 'staging',
                'last_error' => null,
            ]);
            KbChunk::where('kb_source_id', $source->id)
                ->where('index_version', '<', $nextVersion)
                ->delete();
        });
    }

    // ===================== TARGETED SINGLE-ENTITY FAST CMS SYNC =====================

    public function removeAutoSource(string $entityType, int $entityId): void
    {
        KbSource::where('source_type', 'auto_cms')
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->delete();
    }

    public function syncProject(Project $project, bool $trainNow = false): ?KbSource
    {
        if (! $project->is_published) {
            $this->removeAutoSource('Project', $project->id);

            return null;
        }

        $project->loadMissing(['category:id,name_en', 'categories:id,name_en', 'skills:id,name', 'links:id,project_id,label,url']);
        $skills = $project->skills->pluck('name')->implode(', ');
        $links = $project->links->map(fn ($l) => "{$l->label}: {$l->url}")->implode(' | ');
        $metrics = collect($project->impact_metrics_json ?? [])->map(fn ($m) => ($m['label'] ?? '').': '.($m['value'] ?? ''))->implode('; ');
        $categoryNames = $project->categories->isNotEmpty()
            ? $project->categories->pluck('name_en')->implode(', ')
            : ($project->category?->name_en ?? 'Software Engineering');
        $text = implode("\n", array_filter([
            "Project Title: {$project->title_en} ({$project->title_id})",
            "Categories: {$categoryNames}",
            "Year: {$project->year} | Status: {$project->status} | Role: {$project->role_en}",
            "Tech Stack: {$skills}",
            "Summary: {$project->summary_en}",
            "Ringkasan: {$project->summary_id}",
            $project->problem_en ? "Problem Statement: {$project->problem_en}" : null,
            $project->architecture_en ? "Architecture & Approach: {$project->architecture_en}" : null,
            $metrics ? "Quantifiable Impact: {$metrics}" : null,
            $project->challenges_en ? "Key Challenges & Solutions: {$project->challenges_en}" : null,
            $links ? "Links: {$links}" : null,
        ]));

        return $this->upsertAutoSource('Project', $project->id, "Project: {$project->title_en}", 'Projects', "/projects/{$project->slug}", $text, $trainNow);
    }

    public function syncBlogPost(BlogPost $post, bool $trainNow = false): ?KbSource
    {
        if ($post->status !== 'published') {
            $this->removeAutoSource('BlogPost', $post->id);

            return null;
        }

        $post->loadMissing(['category:id,name_en']);
        $plain = trim(strip_tags((string) $post->content_en));
        $text = implode("\n", [
            "Blog Article: {$post->title_en} ({$post->title_id})",
            'Category: '.($post->category?->name_en ?? 'Engineering'),
            "Excerpt: {$post->excerpt_en}",
            "Content Summary:\n".Str::limit($plain, 3000),
        ]);

        return $this->upsertAutoSource('BlogPost', $post->id, "Blog: {$post->title_en}", 'Blog', "/blog/{$post->slug}", $text, $trainNow);
    }

    public function syncProfileBundle(bool $trainNow = false): ?KbSource
    {
        $profile = SiteProfile::first();
        if (! $profile) {
            return null;
        }

        $services = Service::where('is_active', true)->orderBy('sort_order')->get();
        $socials = SocialLink::where('is_active', true)->orderBy('sort_order')->get();
        $lines = [
            "Full Name: {$profile->full_name}",
            "Headline (EN): {$profile->headline_en}",
            "Headline (ID): {$profile->headline_id}",
            "Subheadline (EN): {$profile->subheadline_en}",
            "Location: {$profile->location}",
            "Availability: {$profile->availability_label_en} / {$profile->availability_label_id}",
            "Email: {$profile->email}",
            "WhatsApp / Phone: {$profile->phone}",
            "Biography (EN): {$profile->bio_en}",
            "Biografi (ID): {$profile->bio_id}",
            "\nCore Specializations & Services:",
        ];
        foreach ($services as $svc) {
            $lines[] = "- {$svc->title_en}: {$svc->description_en}";
        }
        $lines[] = "\nOfficial Social Media & Contact Profiles:";
        foreach ($socials as $soc) {
            $lines[] = "- {$soc->label} ({$soc->platform}): {$soc->url}";
        }

        return $this->upsertAutoSource('SiteProfile', $profile->id, 'Profile, Bio, Services & Contact of '.$profile->full_name, 'Profile', '/', implode("\n", $lines), $trainNow);
    }

    public function syncExperienceSummary(bool $trainNow = false): ?KbSource
    {
        $experiences = Experience::with('skills:id,name')->orderBy('sort_order')->get();
        if ($experiences->isEmpty()) {
            $this->removeAutoSource('ExperienceSummary', 1);

            return null;
        }
        $lines = ['Career, Internship, Bootcamp, Organization & Community Experience:'];
        foreach ($experiences as $exp) {
            $period = $exp->started_at?->format('M Y').' - '.($exp->is_current ? 'Present' : ($exp->ended_at?->format('M Y') ?? ''));
            $ach = implode(' | ', $exp->achievements_en ?? []);
            $lines[] = "- [{$exp->type}] {$exp->role_en} at {$exp->organization} ({$period}, {$exp->location}). {$exp->summary_en}. Key achievements: {$ach}";
        }

        return $this->upsertAutoSource('ExperienceSummary', 1, 'Work, Internship, Bootcamp & Organization Experience', 'Experience', '/experience', implode("\n", $lines), $trainNow);
    }

    public function syncEducationSummary(bool $trainNow = false): ?KbSource
    {
        $educations = Education::orderBy('sort_order')->get();
        if ($educations->isEmpty()) {
            $this->removeAutoSource('EducationSummary', 1);

            return null;
        }
        $lines = ['Academic & Formal Education:'];
        foreach ($educations as $edu) {
            $period = $edu->started_at?->format('Y').' - '.($edu->is_current ? 'Present' : ($edu->ended_at?->format('Y') ?? ''));
            $coursework = implode(', ', $edu->coursework_en ?? []);
            $gpaText = ($edu->show_gpa && $edu->gpa)
                ? ' | GPA: '.$edu->gpa.($edu->gpa_max ? '/'.$edu->gpa_max : '')
                : '';
            $descText = $edu->description_en ? " Summary: {$edu->description_en}" : '';
            $lines[] = "- {$edu->institution}: {$edu->degree_en} in {$edu->field_en} ({$period}{$gpaText}).{$descText} Coursework: {$coursework}.";
        }

        return $this->upsertAutoSource('EducationSummary', 1, 'Formal Education Background', 'Education', '/education', implode("\n", $lines), $trainNow);
    }

    public function syncCertificationSummary(bool $trainNow = false): ?KbSource
    {
        $certs = Certification::with('skills:id,name')->orderBy('sort_order')->get();
        if ($certs->isEmpty()) {
            $this->removeAutoSource('CertificationSummary', 1);

            return null;
        }
        $lines = ['Verified Technical Certifications & Bootcamps:'];
        foreach ($certs as $cert) {
            $skills = $cert->skills->pluck('name')->implode(', ');
            $lines[] = "- {$cert->title_en} by {$cert->issuer} ({$cert->category}). Skills: {$skills}. Verify: {$cert->credential_url}. Description: {$cert->description_en}";
        }

        return $this->upsertAutoSource('CertificationSummary', 1, 'Technical Certifications & Credentials', 'Certifications', '/certifications', implode("\n", $lines), $trainNow);
    }

    public function syncSkillSummary(bool $trainNow = false): ?KbSource
    {
        $skills = Skill::with('category:id,name_en')->orderByDesc('proficiency_score')->get();
        if ($skills->isEmpty()) {
            $this->removeAutoSource('SkillsSummary', 1);

            return null;
        }
        $lines = ['Technical & Soft Skills Inventory:'];
        foreach ($skills->groupBy(fn ($s) => $s->category?->name_en ?? 'Other') as $catName => $group) {
            $items = $group->map(fn ($s) => "{$s->name} ({$s->proficiency_tier}, {$s->years_experience}y)")->implode(', ');
            $lines[] = "- {$catName}: {$items}";
        }

        return $this->upsertAutoSource('SkillsSummary', 1, 'Technical Skills & Proficiency Matrix', 'Skills', '/skills', implode("\n", $lines), $trainNow);
    }

    public function syncFaqSummary(bool $trainNow = false): ?KbSource
    {
        $faqs = Faq::with('category:id,name_en')->where('is_active', true)->orderBy('sort_order')->get();
        if ($faqs->isEmpty()) {
            $this->removeAutoSource('FaqSummary', 1);

            return null;
        }
        $lines = ['Frequently Asked Questions (FAQ):'];
        foreach ($faqs as $faq) {
            $lines[] = "Q: {$faq->question_en} ({$faq->question_id})\nA: {$faq->answer_en}\nJawaban: {$faq->answer_id}";
        }

        return $this->upsertAutoSource('FaqSummary', 1, 'Frequently Asked Questions (Hiring, Freelance, Technical)', 'FAQ', '/faq', implode("\n\n", $lines), $trainNow);
    }

    public function syncResumeSummary(bool $trainNow = false): ?KbSource
    {
        $resumes = Resume::where('is_public', true)->get();
        if ($resumes->isEmpty()) {
            $this->removeAutoSource('ResumeSummary', 1);

            return null;
        }
        $lines = ['Available Official Curriculum Vitae / Resume Versions:'];
        foreach ($resumes as $res) {
            $lines[] = "- {$res->title_en} (Focus: {$res->role_focus}, Lang: {$res->language}, Version: {$res->version_label}) — Available at /resume";
        }

        return $this->upsertAutoSource('ResumeSummary', 1, 'CV & Resume Documents', 'Resume', '/resume', implode("\n", $lines), $trainNow);
    }

    public function syncRecognitionSummary(bool $trainNow = false): ?KbSource
    {
        $testimonials = Testimonial::where('is_active', true)->get();
        $achievements = Achievement::where('is_active', true)->get();
        if ($testimonials->isEmpty() && $achievements->isEmpty()) {
            $this->removeAutoSource('RecognitionSummary', 1);

            return null;
        }
        $lines = ['Recommendations & Achievements:'];
        foreach ($testimonials as $t) {
            $lines[] = "- Recommendation from {$t->author_name} ({$t->author_role}, {$t->author_company}): \"{$t->quote_en}\"";
        }
        foreach ($achievements as $a) {
            $lines[] = "- Achievement: {$a->title_en} ({$a->issuer}) — {$a->description_en}";
        }

        return $this->upsertAutoSource('RecognitionSummary', 1, 'Testimonials & Achievements', 'Recognition', '/', implode("\n", $lines), $trainNow);
    }

    /**
     * Full CMS Knowledge Base sync (used by Seeder & manual "Sync CMS" button).
     * Automatically skips unchanged already-trained sources via content diffing and prunes orphans!
     */
    public function syncAllCmsSources(bool $trainNow = true): array
    {
        $synced = 0;

        if ($this->syncProfileBundle($trainNow)) {
            $synced++;
        }

        $publishedProjectIds = [];
        foreach (Project::with(['category:id,name_en', 'skills:id,name', 'links:id,project_id,label,url'])->where('is_published', true)->get() as $project) {
            $publishedProjectIds[] = $project->id;
            $this->syncProject($project, $trainNow);
            $synced++;
        }
        KbSource::where('source_type', 'auto_cms')
            ->where('entity_type', 'Project')
            ->when(! empty($publishedProjectIds), fn ($q) => $q->whereNotIn('entity_id', $publishedProjectIds))
            ->delete();

        if ($this->syncExperienceSummary($trainNow)) {
            $synced++;
        }
        if ($this->syncEducationSummary($trainNow)) {
            $synced++;
        }
        if ($this->syncCertificationSummary($trainNow)) {
            $synced++;
        }
        if ($this->syncSkillSummary($trainNow)) {
            $synced++;
        }
        if ($this->syncFaqSummary($trainNow)) {
            $synced++;
        }
        if ($this->syncResumeSummary($trainNow)) {
            $synced++;
        }

        $publishedPostIds = [];
        foreach (BlogPost::with('category:id,name_en')->where('status', 'published')->get() as $post) {
            $publishedPostIds[] = $post->id;
            $this->syncBlogPost($post, $trainNow);
            $synced++;
        }
        KbSource::where('source_type', 'auto_cms')
            ->where('entity_type', 'BlogPost')
            ->when(! empty($publishedPostIds), fn ($q) => $q->whereNotIn('entity_id', $publishedPostIds))
            ->delete();

        if ($this->syncRecognitionSummary($trainNow)) {
            $synced++;
        }

        return ['ok' => true, 'synced_sources' => $synced];
    }

    public function upsertAutoSource(
        string $entityType,
        int $entityId,
        string $title,
        string $category,
        string $publicUrl,
        string $content,
        bool $trainNow = true
    ): KbSource {
        $trimmedTitle = Str::limit($title, 180, '');
        $normalizedContent = trim($content);

        $existing = KbSource::where('source_type', 'auto_cms')
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->first();

        $unchanged = $existing
            && trim((string) $existing->raw_content) === $normalizedContent
            && $existing->title === $trimmedTitle
            && $existing->public_url === $publicUrl
            && $existing->category === $category
            && $existing->is_active;

        // Hash/Content Diffing: skip completely if identical & already trained!
        if ($unchanged && $existing->status === 'trained' && (int) $existing->chunks_count > 0) {
            return $existing;
        }

        $slug = $existing?->slug ?: Str::slug("auto-{$entityType}-{$entityId}-".Str::limit($title, 40, ''));
        $source = KbSource::updateOrCreate(
            ['source_type' => 'auto_cms', 'entity_type' => $entityType, 'entity_id' => $entityId],
            [
                'title' => $trimmedTitle,
                'slug' => $slug,
                'category' => $category,
                'public_url' => $publicUrl,
                'raw_content' => $normalizedContent,
                'is_active' => true,
            ]
        );

        if ($trainNow) {
            $this->trainSource($source);
        } else {
            // Instant (<3ms) lexical chunk refresh & stage for vector embedding (0 external API calls!)
            $this->refreshLocalChunksFast($source);
        }

        return $source;
    }

    public function extractTextFromUploadedFile(string $absolutePath, string $extension): string
    {
        $ext = strtolower($extension);
        if (in_array($ext, ['md', 'txt', 'csv', 'json', 'yaml', 'yml'], true)) {
            return (string) @file_get_contents($absolutePath);
        }

        if ($ext === 'pdf' && class_exists(Parser::class)) {
            try {
                $parser = new Parser;
                $pdf = $parser->parseFile($absolutePath);

                return trim($pdf->getText());
            } catch (Throwable) {
                return '';
            }
        }

        return '';
    }
}
