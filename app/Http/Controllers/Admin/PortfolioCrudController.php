<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Achievement;
use App\Models\Certification;
use App\Models\ContactMessage;
use App\Models\Education;
use App\Models\Experience;
use App\Models\Faq;
use App\Models\FaqCategory;
use App\Models\MediaAsset;
use App\Models\Project;
use App\Models\ProjectCategory;
use App\Models\ProjectLink;
use App\Models\Resume;
use App\Models\Service;
use App\Models\Skill;
use App\Models\SkillCategory;
use App\Models\SocialLink;
use App\Models\TaxonomyOption;
use App\Models\Testimonial;
use App\Services\Cache\RealtimeCacheService;
use App\Services\Media\MediaStorageService;
use App\Services\Rag\KnowledgeBaseService;
use App\Services\Security\AuditTrackerService;
use App\Services\Seo\SeoAnalyzerService;
use App\Services\Settings\SystemSettingService;
use App\Support\SearchSanitizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class PortfolioCrudController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
        private readonly KnowledgeBaseService $kbService,
        private readonly MediaStorageService $mediaService,
        private readonly SeoAnalyzerService $seoService,
        private readonly RealtimeCacheService $realtimeCache,
        private readonly SystemSettingService $settings,
    ) {}

    // ===================== PROJECTS =====================

    public function projects(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $category = trim((string) $request->query('category', ''));
        $status = trim((string) $request->query('status', ''));
        $sort = (string) $request->query('sort', 'order');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = Project::with([
            'category:id,name_en,name_id,slug',
            'categories:id,name_en,name_id,slug',
            'cover:id,disk,path,url,original_name,alt_en,alt_id',
            'skills:id,name,slug',
            'links:id,project_id,type,label,url,sort_order',
        ]);
        if ($q !== '') {
            $query->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('title_id', 'like', "%{$q}%")->orWhere('slug', 'like', "%{$q}%"));
        }
        if ($category !== '') {
            $query->where(fn ($sub) => $sub
                ->where('category_id', $category)
                ->orWhereHas('categories', fn ($cq) => $cq->where('project_categories.id', $category)));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }

        match ($sort) {
            'newest' => $query->orderByDesc('year')->orderByDesc('id'),
            'views' => $query->orderByDesc('views_count'),
            'az' => $query->orderBy('title_en'),
            default => $query->orderByDesc('is_featured')->orderBy('sort_order')->orderByDesc('id'),
        };

        return Inertia::render('Admin/Projects/Index', [
            'projects' => $query->paginate($perPage)->withQueryString(),
            'categories' => ProjectCategory::withCount(['allProjects as projects_count', 'projects as primary_projects_count'])->orderBy('sort_order')->get(),
            'skills' => Skill::orderBy('name')->get(['id', 'name', 'slug', 'skill_category_id']),
            'skillCategories' => SkillCategory::orderBy('sort_order')->get(['id', 'name_en', 'name_id']),
            'mediaImages' => MediaAsset::where('mime_type', 'like', 'image/%')
                ->orderByDesc('id')
                ->limit(80)
                ->get(['id', 'disk', 'path', 'url', 'original_name', 'alt_en', 'alt_id', 'mime_type']),
            'filters' => [
                'q' => $q,
                'category' => $category,
                'status' => $status,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Manage Projects', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function saveProject(Request $request, ?Project $project = null): RedirectResponse
    {
        $validated = $request->validate([
            'category_id' => ['nullable', 'integer', 'exists:project_categories,id'],
            'category_ids' => ['nullable', 'array'],
            'category_ids.*' => ['integer', 'exists:project_categories,id'],
            'title_en' => ['required', 'string', 'max:160'],
            'title_id' => ['required', 'string', 'max:160'],
            'slug' => ['nullable', 'string', 'max:180'],
            'summary_en' => ['required', 'string'],
            'summary_id' => ['required', 'string'],
            'role_en' => ['nullable', 'string', 'max:120'],
            'role_id' => ['nullable', 'string', 'max:120'],
            'client_or_org' => ['nullable', 'string', 'max:140'],
            'team_size' => ['nullable', 'string', 'max:40'],
            'year' => ['required', 'integer', 'min:2015', 'max:2035'],
            'status' => ['required', 'in:production,completed,in_progress,research'],
            'is_featured' => ['boolean'],
            'is_published' => ['boolean'],
            'cover_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'problem_en' => ['nullable', 'string'],
            'problem_id' => ['nullable', 'string'],
            'architecture_en' => ['nullable', 'string'],
            'architecture_id' => ['nullable', 'string'],
            'challenges_en' => ['nullable', 'string'],
            'challenges_id' => ['nullable', 'string'],
            'impact_metrics_json' => ['nullable', 'array'],
            'body_en' => ['nullable', 'string'],
            'body_id' => ['nullable', 'string'],
            'video_embed_url' => ['nullable', 'url', 'max:500'],
            'live_embed_url' => ['nullable', 'url', 'max:500'],
            'meta_title_en' => ['nullable', 'string', 'max:70'],
            'meta_title_id' => ['nullable', 'string', 'max:70'],
            'meta_description_en' => ['nullable', 'string', 'max:180'],
            'meta_description_id' => ['nullable', 'string', 'max:180'],
            'canonical_url' => ['nullable', 'url', 'max:255'],
            'noindex' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'skill_ids' => ['nullable', 'array'],
            'skill_ids.*' => ['integer', 'exists:skills,id'],
            'links' => ['nullable', 'array'],
            'links.*.type' => ['required', 'string', 'max:32'],
            'links.*.label' => ['required', 'string', 'max:80'],
            'links.*.url' => ['required', 'url', 'max:500'],
        ]);

        $slug = Str::slug(($validated['slug'] ?? '') ?: $validated['title_en']);
        $baseSlug = $slug ?: 'project';
        $i = 1;
        while (Project::where('slug', $slug)->when($project, fn ($q) => $q->where('id', '!=', $project->id))->exists()) {
            $slug = $baseSlug.'-'.$i++;
        }

        // Preserve exact order of selected categories; #1 (index 0) is ALWAYS Primary Category for statistics!
        $orderedCategoryIds = [];
        if (array_key_exists('category_ids', $validated)) {
            foreach ((array) $validated['category_ids'] as $cid) {
                $intCid = (int) $cid;
                if ($intCid > 0 && ! in_array($intCid, $orderedCategoryIds, true)) {
                    $orderedCategoryIds[] = $intCid;
                }
            }
        } elseif (! empty($validated['category_id'])) {
            $orderedCategoryIds[] = (int) $validated['category_id'];
        }

        $data = collect($validated)->except(['skill_ids', 'links', 'category_ids'])->all();
        if (array_key_exists('category_ids', $validated)) {
            $data['category_id'] = $orderedCategoryIds[0] ?? null;
        }
        $data['slug'] = $slug;
        $data['body_en'] = $this->seoService->sanitizeHtml($data['body_en'] ?? null);
        $data['body_id'] = $this->seoService->sanitizeHtml($data['body_id'] ?? null);
        $data['published_at'] = ($data['is_published'] ?? true) ? ($project?->published_at ?? now()) : null;

        $action = $project ? 'update' : 'create';
        $project = DB::transaction(function () use ($project, $data, $validated, $orderedCategoryIds) {
            if ($project) {
                $project->update($data);
            } else {
                $project = Project::create($data);
            }

            if (array_key_exists('category_ids', $validated) || ! empty($orderedCategoryIds)) {
                $pivotData = [];
                foreach ($orderedCategoryIds as $orderIdx => $cid) {
                    $pivotData[$cid] = ['sort_order' => $orderIdx];
                }
                $project->categories()->sync($pivotData);
            }

            if (isset($validated['skill_ids'])) {
                $project->skills()->sync($validated['skill_ids']);
            }

            if (isset($validated['links'])) {
                $project->links()->delete();
                if (! empty($validated['links'])) {
                    $now = now();
                    $rows = [];
                    foreach ($validated['links'] as $idx => $link) {
                        $rows[] = [
                            'project_id' => $project->id,
                            'type' => $link['type'],
                            'label' => $link['label'],
                            'url' => $link['url'],
                            'sort_order' => $idx + 1,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                    ProjectLink::insert($rows);
                }
            }

            return $project;
        });

        $this->realtimeCache->bust('project_save');
        $this->tracker->logAdmin($action, ucfirst($action)."d project: {$project->title_en}", 'Project', $project->id, null, ['slug' => $project->slug], $request);
        $this->kbService->syncProject($project, false);

        return back()->with('success', "Project {$project->title_en} berhasil disimpan & disinkronkan secara realtime.");
    }

    public function deleteProject(Request $request, Project $project): RedirectResponse
    {
        $title = $project->title_en;
        $id = $project->id;
        $project->delete();
        $this->realtimeCache->bust('project_delete');
        $this->tracker->logAdmin('delete', "Deleted project: {$title}", 'Project', $id, null, null, $request);
        $this->kbService->removeAutoSource('Project', $id);

        return back()->with('success', "Project {$title} berhasil dihapus.");
    }

    public function saveProjectCategory(Request $request, ?ProjectCategory $category = null): RedirectResponse
    {
        $validated = $request->validate([
            'name_en' => ['required', 'string', 'max:80'],
            'name_id' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:100'],
            'description_en' => ['nullable', 'string', 'max:255'],
            'description_id' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['boolean'],
        ]);

        $slug = Str::slug(($validated['slug'] ?? '') ?: $validated['name_en']) ?: 'category';
        $base = $slug;
        $n = 1;
        while (ProjectCategory::where('slug', $slug)->when($category, fn ($q) => $q->where('id', '!=', $category->id))->exists()) {
            $slug = $base.'-'.$n++;
        }
        $validated['slug'] = $slug;
        $validated['is_active'] = (bool) ($validated['is_active'] ?? true);

        $item = $category ? tap($category)->update($validated) : ProjectCategory::create($validated);
        $this->realtimeCache->bust('project_category');
        $this->tracker->logAdmin($category ? 'update' : 'create', "Saved project category: {$item->name_en}", 'ProjectCategory', $item->id, null, null, $request);

        return back()->with('success', "Kategori proyek \"{$item->name_en}\" berhasil disimpan.");
    }

    public function deleteProjectCategory(Request $request, ProjectCategory $category): RedirectResponse
    {
        $name = $category->name_en;
        $category->delete();
        $this->realtimeCache->bust('project_category_delete');
        $this->tracker->logAdmin('delete', "Deleted project category: {$name}", 'ProjectCategory', $category->id, null, null, $request);

        return back()->with('success', "Kategori proyek \"{$name}\" berhasil dihapus.");
    }

    // ===================== CAREER JOURNEY (EXPERIENCE, EDUCATION, CERTS, SKILLS) =====================

    public function journey(Request $request): Response
    {
        $tab = in_array($request->query('tab'), ['experience', 'education', 'certifications', 'skills', 'categories'], true)
            ? $request->query('tab')
            : 'experience';
        $q = trim((string) $request->query('q', ''));
        $filter = trim((string) $request->query('filter', ''));
        $sort = (string) $request->query('sort', 'default');
        $perPage = min(50, max(5, (int) $request->query('per_page', 20)));

        $expQuery = Experience::with('skills')
            ->when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('role_en', 'like', "%{$q}%")->orWhere('role_id', 'like', "%{$q}%")->orWhere('organization', 'like', "%{$q}%")))
            ->when($tab === 'experience' && $filter !== '', fn ($qb) => $qb->where('type', $filter));
        match ($tab === 'experience' ? $sort : 'default') {
            'oldest' => $expQuery->orderBy('started_at'),
            'az' => $expQuery->orderBy('role_en'),
            default => $expQuery->orderByDesc('is_current')->orderByDesc('started_at')->orderBy('sort_order'),
        };

        $eduQuery = Education::when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('institution', 'like', "%{$q}%")->orWhere('degree_en', 'like', "%{$q}%")->orWhere('field_en', 'like', "%{$q}%")));
        match ($tab === 'education' ? $sort : 'default') {
            'oldest' => $eduQuery->orderBy('started_at'),
            'az' => $eduQuery->orderBy('institution'),
            default => $eduQuery->orderByDesc('started_at')->orderBy('sort_order'),
        };

        $certQuery = Certification::with(['image', 'skills'])
            ->when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('title_id', 'like', "%{$q}%")->orWhere('issuer', 'like', "%{$q}%")))
            ->when($tab === 'certifications' && $filter !== '', fn ($qb) => $qb->where('category', $filter));
        match ($tab === 'certifications' ? $sort : 'default') {
            'oldest' => $certQuery->orderBy('issued_at'),
            'az' => $certQuery->orderBy('title_en'),
            default => $certQuery->orderByDesc('is_featured')->orderByDesc('issued_at')->orderBy('sort_order'),
        };

        $skillQuery = Skill::with('category')->withCount(['projects', 'certifications', 'experiences'])
            ->when($q !== '', fn ($qb) => $qb->where('name', 'like', "%{$q}%"))
            ->when($tab === 'skills' && $filter !== '', fn ($qb) => is_numeric($filter)
                ? $qb->where('skill_category_id', (int) $filter)
                : $qb->where('proficiency_tier', $filter));
        match ($tab === 'skills' ? $sort : 'default') {
            'az' => $skillQuery->orderBy('name'),
            'years' => $skillQuery->orderByDesc('years_experience'),
            default => $skillQuery->orderByDesc('projects_count')->orderByDesc('certifications_count')->orderBy('sort_order'),
        };

        return Inertia::render('Admin/Journey/Index', [
            'tab' => $tab,
            'filters' => [
                'q' => $q,
                'filter' => $filter,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'experiences' => $expQuery->paginate($perPage, ['*'], 'exp_page')->withQueryString(),
            'educations' => $eduQuery->paginate($perPage, ['*'], 'edu_page')->withQueryString(),
            'certifications' => $certQuery->paginate($perPage, ['*'], 'cert_page')->withQueryString(),
            'skills' => $skillQuery->paginate($perPage, ['*'], 'skill_page')->withQueryString(),
            'allSkills' => Skill::orderBy('name')->get(['id', 'name', 'slug', 'skill_category_id']),
            'skillCategories' => SkillCategory::withCount('skills')->orderBy('sort_order')->get(),
            'taxonomyOptions' => TaxonomyOption::orderBy('group')->orderBy('sort_order')->get(),
            'counts' => [
                'experience' => Experience::count(),
                'education' => Education::count(),
                'certifications' => Certification::count(),
                'skills' => Skill::count(),
            ],
            'homepageSkillsCount' => Skill::where('show_on_homepage', true)->count(),
            'homepageSkillsLimit' => 12,
            'mediaImages' => MediaAsset::where('mime_type', 'like', 'image/%')->orderByDesc('id')->limit(80)->get(),
            'seo' => ['title' => 'Manage Career Journey', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function saveExperience(Request $request, ?Experience $experience = null): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'max:60'],
            'role_en' => ['required', 'string', 'max:160'],
            'role_id' => ['required', 'string', 'max:160'],
            'organization' => ['required', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:120'],
            'employment_mode' => ['required', 'in:onsite,remote,hybrid'],
            'started_at' => ['required', 'date'],
            'ended_at' => ['nullable', 'date'],
            'is_current' => ['boolean'],
            'is_featured' => ['boolean'],
            'summary_en' => ['nullable', 'string'],
            'summary_id' => ['nullable', 'string'],
            'achievements_en' => ['nullable', 'array'],
            'achievements_id' => ['nullable', 'array'],
            'proof_url' => ['nullable', 'url', 'max:500'],
            'sort_order' => ['nullable', 'integer'],
            'skill_ids' => ['nullable', 'array'],
        ]);

        $data = collect($validated)->except(['skill_ids'])->all();
        $item = $experience ? tap($experience)->update($data) : Experience::create($data);
        if (isset($validated['skill_ids'])) {
            $item->skills()->sync($validated['skill_ids']);
        }
        $this->realtimeCache->bust('experience_save');
        $this->tracker->logAdmin($experience ? 'update' : 'create', "Saved experience: {$item->role_en}", 'Experience', $item->id, null, null, $request);
        $this->kbService->syncExperienceSummary(false);

        return back()->with('success', 'Pengalaman berhasil disimpan & disinkronkan secara realtime.');
    }

    public function deleteExperience(Request $request, Experience $experience): RedirectResponse
    {
        $experience->delete();
        $this->realtimeCache->bust('experience_delete');
        $this->tracker->logAdmin('delete', 'Deleted experience', 'Experience', $experience->id, null, null, $request);
        $this->kbService->syncExperienceSummary(false);

        return back()->with('success', 'Pengalaman berhasil dihapus.');
    }

    public function saveEducation(Request $request, ?Education $education = null): RedirectResponse
    {
        $validated = $request->validate([
            'institution' => ['required', 'string', 'max:160'],
            'degree_en' => ['required', 'string', 'max:120'],
            'degree_id' => ['required', 'string', 'max:120'],
            'field_en' => ['required', 'string', 'max:160'],
            'field_id' => ['required', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:120'],
            'started_at' => ['required', 'date'],
            'ended_at' => ['nullable', 'date'],
            'is_current' => ['boolean'],
            'gpa' => ['nullable', 'string', 'max:20'],
            'gpa_max' => ['nullable', 'string', 'max:20'],
            'show_gpa' => ['boolean'],
            'description_en' => ['nullable', 'string', 'max:500'],
            'description_id' => ['nullable', 'string', 'max:500'],
            'coursework_en' => ['nullable', 'array'],
            'coursework_id' => ['nullable', 'array'],
            'achievements_en' => ['nullable', 'array'],
            'achievements_id' => ['nullable', 'array'],
            'project_url' => ['nullable', 'url', 'max:500'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        // Normalize GPA x/y cleanly if user typed combined "3.90/4.00" into gpa field
        $rawGpa = trim((string) ($validated['gpa'] ?? ''));
        $rawMax = trim((string) ($validated['gpa_max'] ?? ''));
        if ($rawGpa !== '' && str_contains($rawGpa, '/') && $rawMax === '') {
            [$splitVal, $splitMax] = array_map('trim', explode('/', $rawGpa, 2));
            $rawGpa = $splitVal;
            $rawMax = $splitMax;
        }
        $validated['gpa'] = $rawGpa !== '' ? $rawGpa : null;
        $validated['gpa_max'] = $rawMax !== '' ? $rawMax : null;
        $validated['description_en'] = isset($validated['description_en']) && trim($validated['description_en']) !== '' ? trim($validated['description_en']) : null;
        $validated['description_id'] = isset($validated['description_id']) && trim($validated['description_id']) !== '' ? trim($validated['description_id']) : null;

        $item = $education ? tap($education)->update($validated) : Education::create($validated);
        $this->realtimeCache->bust('education_save');
        $this->tracker->logAdmin($education ? 'update' : 'create', "Saved education: {$item->institution}", 'Education', $item->id, null, null, $request);
        $this->kbService->syncEducationSummary(false);

        return back()->with('success', 'Pendidikan berhasil disimpan & disinkronkan secara realtime.');
    }

    public function deleteEducation(Request $request, Education $education): RedirectResponse
    {
        $education->delete();
        $this->realtimeCache->bust('education_delete');
        $this->tracker->logAdmin('delete', 'Deleted education', 'Education', $education->id, null, null, $request);
        $this->kbService->syncEducationSummary(false);

        return back()->with('success', 'Data pendidikan dihapus.');
    }

    public function saveCertification(Request $request, ?Certification $certification = null): RedirectResponse
    {
        $validated = $request->validate([
            'title_en' => ['required', 'string', 'max:180'],
            'title_id' => ['required', 'string', 'max:180'],
            'issuer' => ['required', 'string', 'max:140'],
            'category' => ['required', 'string', 'max:60'],
            'credential_id' => ['nullable', 'string', 'max:120'],
            'credential_url' => ['nullable', 'url', 'max:500'],
            'issued_at' => ['nullable', 'date'],
            'expires_at' => ['nullable', 'date'],
            'image_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'description_en' => ['nullable', 'string'],
            'description_id' => ['nullable', 'string'],
            'is_featured' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
            'skill_ids' => ['nullable', 'array'],
        ]);

        $data = collect($validated)->except(['skill_ids'])->all();
        $data['slug'] = $certification?->slug ?: Str::slug($validated['title_en'].'-'.Str::random(4));
        $item = $certification ? tap($certification)->update($data) : Certification::create($data);
        if (isset($validated['skill_ids'])) {
            $item->skills()->sync($validated['skill_ids']);
        }
        $this->realtimeCache->bust('cert_save');
        $this->tracker->logAdmin($certification ? 'update' : 'create', "Saved certification: {$item->title_en}", 'Certification', $item->id, null, null, $request);
        $this->kbService->syncCertificationSummary(false);

        return back()->with('success', 'Sertifikasi berhasil disimpan & disinkronkan secara realtime.');
    }

    public function deleteCertification(Request $request, Certification $certification): RedirectResponse
    {
        $certification->delete();
        $this->realtimeCache->bust('cert_delete');
        $this->tracker->logAdmin('delete', 'Deleted certification', 'Certification', $certification->id, null, null, $request);
        $this->kbService->syncCertificationSummary(false);

        return back()->with('success', 'Sertifikasi dihapus.');
    }

    public function saveSkill(Request $request, ?Skill $skill = null): RedirectResponse
    {
        $validated = $request->validate([
            'skill_category_id' => ['required', 'integer', 'exists:skill_categories,id'],
            'name' => ['required', 'string', 'max:80'],
            'icon_slug' => ['nullable', 'string', 'max:60'],
            'proficiency_tier' => ['required', 'string', 'max:60'],
            'proficiency_score' => ['nullable', 'integer', 'min:10', 'max:100'],
            'years_experience' => ['nullable', 'numeric', 'min:0.1', 'max:30'],
            'is_core' => ['boolean'],
            'show_on_homepage' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $wantHomepage = (bool) ($validated['show_on_homepage'] ?? false);
        if ($wantHomepage) {
            $currentHomepageCount = Skill::where('show_on_homepage', true)
                ->when($skill, fn ($q) => $q->where('id', '!=', $skill->id))
                ->count();
            if ($currentHomepageCount >= 12) {
                return back()
                    ->withErrors([
                        'show_on_homepage' => 'Maksimal 12 keahlian yang dapat ditampilkan di Homepage. Nonaktifkan salah satu keahlian lain terlebih dahulu.',
                    ])
                    ->withInput();
            }
        }
        $validated['show_on_homepage'] = $wantHomepage;

        $validated['proficiency_score'] = (int) ($validated['proficiency_score'] ?? ($skill?->proficiency_score ?? 80));
        $validated['years_experience'] = (float) ($validated['years_experience'] ?? ($skill?->years_experience ?? 1.0));
        $validated['slug'] = $skill?->slug ?: Str::slug($validated['name']);
        $item = $skill ? tap($skill)->update($validated) : Skill::create($validated);
        $this->realtimeCache->bust('skill_save');
        $this->tracker->logAdmin($skill ? 'update' : 'create', "Saved skill: {$item->name}", 'Skill', $item->id, null, null, $request);
        $this->kbService->syncSkillSummary(false);

        return back()->with('success', 'Keahlian berhasil disimpan secara realtime.');
    }

    public function deleteSkill(Request $request, Skill $skill): RedirectResponse
    {
        $skill->delete();
        $this->realtimeCache->bust('skill_delete');
        $this->tracker->logAdmin('delete', 'Deleted skill', 'Skill', $skill->id, null, null, $request);
        $this->kbService->syncSkillSummary(false);

        return back()->with('success', 'Keahlian dihapus.');
    }

    public function quickStoreSkill(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'skill_category_id' => ['nullable', 'integer', 'exists:skill_categories,id'],
            'icon_slug' => ['nullable', 'string', 'max:60'],
            'proficiency_tier' => ['nullable', 'string', 'max:60'],
        ]);

        $name = trim($validated['name']);
        $slug = Str::slug($name);
        if ($slug === '') {
            return response()->json(['ok' => false, 'message' => 'Nama tech stack tidak valid.'], 422);
        }

        $existing = Skill::where('slug', $slug)
            ->orWhereRaw('LOWER(name) = ?', [mb_strtolower($name)])
            ->first();

        if ($existing) {
            return response()->json([
                'ok' => true,
                'existed' => true,
                'skill' => $existing->only(['id', 'name', 'slug', 'skill_category_id']),
            ], 200);
        }

        $categoryId = $validated['skill_category_id']
            ?? SkillCategory::orderBy('sort_order')->value('id');

        if (! $categoryId) {
            $fallbackCat = SkillCategory::create([
                'name_en' => 'Tools & Platforms',
                'name_id' => 'Alat & Platform',
                'slug' => 'tools-platforms',
                'sort_order' => 99,
            ]);
            $categoryId = $fallbackCat->id;
        }

        $skill = Skill::create([
            'skill_category_id' => $categoryId,
            'name' => $name,
            'slug' => $slug,
            'icon_slug' => ! empty($validated['icon_slug']) ? trim((string) $validated['icon_slug']) : $slug,
            'proficiency_tier' => ! empty($validated['proficiency_tier']) ? trim((string) $validated['proficiency_tier']) : 'advanced',
            'proficiency_score' => 80,
            'years_experience' => 1.0,
            'is_core' => false,
            'sort_order' => (Skill::max('sort_order') ?? 0) + 1,
        ]);

        $this->realtimeCache->bust('skill_quick_create');
        $this->tracker->logAdmin('create', "Quick-created skill: {$skill->name}", 'Skill', $skill->id, null, null, $request);

        return response()->json([
            'ok' => true,
            'existed' => false,
            'skill' => $skill->only(['id', 'name', 'slug', 'skill_category_id']),
        ], 201);
    }

    public function saveSkillCategory(Request $request, ?SkillCategory $category = null): RedirectResponse
    {
        $validated = $request->validate([
            'name_en' => ['required', 'string', 'max:80'],
            'name_id' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:100'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);
        $slug = Str::slug(($validated['slug'] ?? '') ?: $validated['name_en']) ?: 'skill-category';
        $base = $slug;
        $n = 1;
        while (SkillCategory::where('slug', $slug)->when($category, fn ($q) => $q->where('id', '!=', $category->id))->exists()) {
            $slug = $base.'-'.$n++;
        }
        $validated['slug'] = $slug;
        $item = $category ? tap($category)->update($validated) : SkillCategory::create($validated);
        $this->realtimeCache->bust('skill_category');
        $this->tracker->logAdmin($category ? 'update' : 'create', "Saved skill category: {$item->name_en}", 'SkillCategory', $item->id, null, null, $request);

        return back()->with('success', "Kategori keahlian \"{$item->name_en}\" berhasil disimpan.");
    }

    public function deleteSkillCategory(Request $request, SkillCategory $category): RedirectResponse
    {
        $name = $category->name_en;
        $category->delete();
        $this->realtimeCache->bust('skill_category_delete');
        $this->tracker->logAdmin('delete', "Deleted skill category: {$name}", 'SkillCategory', $category->id, null, null, $request);

        return back()->with('success', "Kategori keahlian \"{$name}\" berhasil dihapus.");
    }

    public function saveTaxonomyOption(Request $request, ?TaxonomyOption $option = null): RedirectResponse
    {
        $validated = $request->validate([
            'group' => ['required', 'in:skill_tier,cert_category,experience_type'],
            'slug' => ['required', 'string', 'max:80'],
            'label_en' => ['required', 'string', 'max:100'],
            'label_id' => ['required', 'string', 'max:100'],
            'badge_variant' => ['nullable', 'in:blue,sky,neutral,success,warning,danger'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['boolean'],
        ]);
        $validated['badge_variant'] = $validated['badge_variant'] ?? 'sky';
        $validated['is_active'] = (bool) ($validated['is_active'] ?? true);

        $item = $option ? tap($option)->update($validated) : TaxonomyOption::updateOrCreate(
            ['group' => $validated['group'], 'slug' => $validated['slug']],
            $validated
        );
        $this->realtimeCache->bust('taxonomy_save');
        $this->tracker->logAdmin($option ? 'update' : 'create', "Saved taxonomy {$item->group}:{$item->slug}", 'TaxonomyOption', $item->id, null, null, $request);

        return back()->with('success', "Opsi kategori \"{$item->label_en}\" berhasil disimpan secara realtime.");
    }

    public function deleteTaxonomyOption(Request $request, TaxonomyOption $option): RedirectResponse
    {
        $label = $option->label_en;
        $option->delete();
        $this->realtimeCache->bust('taxonomy_delete');
        $this->tracker->logAdmin('delete', "Deleted taxonomy option: {$label}", 'TaxonomyOption', $option->id, null, null, $request);

        return back()->with('success', "Opsi kategori \"{$label}\" berhasil dihapus.");
    }

    // ===================== RESUMES / CV CRUD =====================

    public function resumes(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $roleFocus = trim((string) $request->query('role_focus', ''));
        $language = trim((string) $request->query('language', ''));
        $sort = (string) $request->query('sort', 'primary');
        $perPage = min(50, max(5, (int) $request->query('per_page', 20)));

        $query = Resume::with('media')
            ->when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('title_id', 'like', "%{$q}%")->orWhere('version_label', 'like', "%{$q}%")))
            ->when($roleFocus !== '', fn ($qb) => $qb->where('role_focus', $roleFocus))
            ->when($language !== '', fn ($qb) => $qb->where('language', $language));

        match ($sort) {
            'downloads' => $query->orderByDesc('downloads_count'),
            'oldest' => $query->orderBy('id'),
            default => $query->orderByDesc('is_primary')->orderByDesc('id'),
        };

        $resumeGroup = $this->settings->getGroup('resume', false);
        $defaultMode = (string) ($resumeGroup['default_mode'] ?? 'ats');

        return Inertia::render('Admin/Resumes/Index', [
            'resumes' => $query->paginate($perPage)->withQueryString(),
            'pdfAssets' => MediaAsset::where('extension', 'pdf')->orderByDesc('id')->get(),
            'resumeConfig' => [
                'max_active_docs' => max(1, min(10, (int) ($resumeGroup['max_active_docs'] ?? 2))),
                'default_mode' => in_array($defaultMode, ['ats', 'pdf'], true) ? $defaultMode : 'ats',
                'max_experiences' => max(1, min(15, (int) ($resumeGroup['max_experiences'] ?? 6))),
                'max_projects' => max(1, min(15, (int) ($resumeGroup['max_projects'] ?? 6))),
                'show_education' => ($resumeGroup['show_education'] ?? '1') === '1',
                'show_skills' => ($resumeGroup['show_skills'] ?? '1') === '1',
                'show_certifications' => ($resumeGroup['show_certifications'] ?? '0') === '1',
                'ats_headline_en' => (string) ($resumeGroup['ats_headline_en'] ?? ''),
                'ats_headline_id' => (string) ($resumeGroup['ats_headline_id'] ?? ''),
                'ats_summary_en' => (string) ($resumeGroup['ats_summary_en'] ?? ''),
                'ats_summary_id' => (string) ($resumeGroup['ats_summary_id'] ?? ''),
            ],
            'filters' => [
                'q' => $q,
                'role_focus' => $roleFocus,
                'language' => $language,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Manage CV / Resumes & ATS Studio', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function saveResume(Request $request, ?Resume $resume = null): RedirectResponse
    {
        $validated = $request->validate([
            'title_en' => ['required', 'string', 'max:140'],
            'title_id' => ['required', 'string', 'max:140'],
            'role_focus' => ['required', 'in:ai_ml,fullstack,mobile,general'],
            'language' => ['required', 'in:en,id'],
            'version_label' => ['required', 'string', 'max:40'],
            'media_asset_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'pdf_file' => ['nullable', 'file', 'mimes:pdf', 'max:15360'],
            'is_primary' => ['boolean'],
            'is_public' => ['boolean'],
            'notes' => ['nullable', 'string'],
        ]);

        $mediaId = $validated['media_asset_id'] ?? $resume?->media_asset_id;
        if ($request->hasFile('pdf_file')) {
            $uploaded = $this->mediaService->upload($request->file('pdf_file'), 'resumes', 'public', $validated['title_en'], $validated['title_id'], false);
            $mediaId = $uploaded->id;
        }

        if (! empty($validated['is_primary'])) {
            Resume::query()->update(['is_primary' => false]);
        }

        $data = [
            'title_en' => $validated['title_en'],
            'title_id' => $validated['title_id'],
            'role_focus' => $validated['role_focus'],
            'language' => $validated['language'],
            'version_label' => $validated['version_label'],
            'media_asset_id' => $mediaId,
            'is_primary' => (bool) ($validated['is_primary'] ?? false),
            'is_public' => (bool) ($validated['is_public'] ?? true),
            'notes' => $validated['notes'] ?? null,
        ];

        $item = $resume ? tap($resume)->update($data) : Resume::create($data);
        $this->realtimeCache->bust('resume_save');
        $this->tracker->logAdmin($resume ? 'update' : 'create', "Saved Resume {$item->version_label}", 'Resume', $item->id, null, null, $request);
        $this->kbService->syncResumeSummary(false);

        return back()->with('success', "CV/Resume {$item->version_label} berhasil disimpan.");
    }

    public function deleteResume(Request $request, Resume $resume): RedirectResponse
    {
        $resume->delete();
        $this->realtimeCache->bust('resume_delete');
        $this->tracker->logAdmin('delete', "Deleted Resume {$resume->version_label}", 'Resume', $resume->id, null, null, $request);
        $this->kbService->syncResumeSummary(false);

        return back()->with('success', 'CV/Resume berhasil dihapus.');
    }

    // ===================== CONTENT MODULES: FAQ, SOCIALS, SERVICES, TESTIMONIALS, ACHIEVEMENTS, INBOX =====================

    public function contentHub(Request $request): Response
    {
        $tab = in_array($request->query('tab'), ['socials', 'faqs', 'services', 'testimonials', 'achievements', 'faq_categories'], true)
            ? $request->query('tab')
            : 'socials';
        $q = trim((string) $request->query('q', ''));
        $filter = trim((string) $request->query('filter', ''));
        $sort = (string) $request->query('sort', 'default');
        $perPage = min(50, max(5, (int) $request->query('per_page', 20)));

        $socQuery = SocialLink::when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('label', 'like', "%{$q}%")->orWhere('platform', 'like', "%{$q}%")->orWhere('handle', 'like', "%{$q}%")));
        match ($tab === 'socials' ? $sort : 'default') {
            'clicks' => $socQuery->orderByDesc('clicks_count'),
            'az' => $socQuery->orderBy('label'),
            default => $socQuery->orderBy('sort_order'),
        };

        $faqQuery = Faq::with('category')
            ->when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('question_en', 'like', "%{$q}%")->orWhere('question_id', 'like', "%{$q}%")))
            ->when($tab === 'faqs' && $filter !== '' && is_numeric($filter), fn ($qb) => $qb->where('category_id', (int) $filter));
        match ($tab === 'faqs' ? $sort : 'default') {
            'helpful' => $faqQuery->orderByDesc('helpful_yes'),
            'az' => $faqQuery->orderBy('question_en'),
            default => $faqQuery->orderBy('sort_order'),
        };

        $svcQuery = Service::when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('title_id', 'like', "%{$q}%")->orWhere('description_en', 'like', "%{$q}%")));
        match ($tab === 'services' ? $sort : 'default') {
            'az' => $svcQuery->orderBy('title_en'),
            'newest' => $svcQuery->orderByDesc('id'),
            default => $svcQuery->orderBy('sort_order')->orderBy('id'),
        };
        $testQuery = Testimonial::when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('author_name', 'like', "%{$q}%")->orWhere('quote_en', 'like', "%{$q}%")))->orderBy('sort_order');
        $achQuery = Achievement::when($q !== '', fn ($qb) => $qb->where(fn ($s) => $s->where('title_en', 'like', "%{$q}%")->orWhere('issuer', 'like', "%{$q}%")))->orderBy('sort_order');

        return Inertia::render('Admin/Content/Index', [
            'tab' => $tab,
            'filters' => [
                'q' => $q,
                'filter' => $filter,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'socials' => $socQuery->paginate($perPage, ['*'], 'soc_page')->withQueryString(),
            'faqs' => $faqQuery->paginate($perPage, ['*'], 'faq_page')->withQueryString(),
            'faqCategories' => FaqCategory::withCount('faqs')->orderBy('sort_order')->get(),
            'services' => $svcQuery->paginate($perPage, ['*'], 'svc_page')->withQueryString(),
            'testimonials' => $testQuery->paginate($perPage, ['*'], 'test_page')->withQueryString(),
            'achievements' => $achQuery->paginate($perPage, ['*'], 'ach_page')->withQueryString(),
            'counts' => [
                'socials' => SocialLink::count(),
                'faqs' => Faq::count(),
                'services' => Service::count(),
                'testimonials' => Testimonial::count(),
                'achievements' => Achievement::count(),
            ],
            'seo' => ['title' => 'Manage Socials, FAQ & Credibility', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function saveFaqCategory(Request $request, ?FaqCategory $category = null): RedirectResponse
    {
        $validated = $request->validate([
            'name_en' => ['required', 'string', 'max:80'],
            'name_id' => ['required', 'string', 'max:80'],
            'slug' => ['nullable', 'string', 'max:100'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);
        $slug = Str::slug(($validated['slug'] ?? '') ?: $validated['name_en']) ?: 'faq-cat';
        $base = $slug;
        $n = 1;
        while (FaqCategory::where('slug', $slug)->when($category, fn ($q) => $q->where('id', '!=', $category->id))->exists()) {
            $slug = $base.'-'.$n++;
        }
        $validated['slug'] = $slug;
        $item = $category ? tap($category)->update($validated) : FaqCategory::create($validated);
        $this->realtimeCache->bust('faq_category');
        $this->tracker->logAdmin($category ? 'update' : 'create', "Saved FAQ category: {$item->name_en}", 'FaqCategory', $item->id, null, null, $request);

        return back()->with('success', "Kategori FAQ \"{$item->name_en}\" berhasil disimpan.");
    }

    public function deleteFaqCategory(Request $request, FaqCategory $category): RedirectResponse
    {
        $name = $category->name_en;
        $category->delete();
        $this->realtimeCache->bust('faq_category_delete');
        $this->tracker->logAdmin('delete', "Deleted FAQ category: {$name}", 'FaqCategory', $category->id, null, null, $request);

        return back()->with('success', "Kategori FAQ \"{$name}\" berhasil dihapus.");
    }

    public function saveSocial(Request $request, ?SocialLink $social = null): RedirectResponse
    {
        $validated = $request->validate([
            'platform' => ['required', 'string', 'max:40'],
            'label' => ['required', 'string', 'max:80'],
            'handle' => ['nullable', 'string', 'max:120'],
            'url' => ['required', 'string', 'max:500', function ($attribute, $value, $fail) {
                if (! SearchSanitizer::isSafeDisplayUrl((string) $value, false)) {
                    $fail('URL sosial media wajib menggunakan protokol http://, https://, mailto:, atau tel:.');
                }
            }],
            'icon_slug' => ['required', 'string', 'max:60'],
            'wa_template_recruiter_en' => ['nullable', 'string'],
            'wa_template_recruiter_id' => ['nullable', 'string'],
            'wa_template_client_en' => ['nullable', 'string'],
            'wa_template_client_id' => ['nullable', 'string'],
            'show_in_hero' => ['boolean'],
            'show_in_contact' => ['boolean'],
            'show_in_footer' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $item = $social ? tap($social)->update($validated) : SocialLink::create($validated);
        $this->realtimeCache->bust('social_save');
        $this->tracker->logAdmin($social ? 'update' : 'create', "Saved social link: {$item->platform}", 'SocialLink', $item->id, null, null, $request);
        $this->kbService->syncProfileBundle(false);

        return back()->with('success', "Sosial media {$item->label} berhasil disimpan.");
    }

    public function deleteSocial(Request $request, SocialLink $social): RedirectResponse
    {
        $social->delete();
        $this->realtimeCache->bust('social_delete');
        $this->tracker->logAdmin('delete', "Deleted social link: {$social->platform}", 'SocialLink', $social->id, null, null, $request);
        $this->kbService->syncProfileBundle(false);

        return back()->with('success', 'Tautan sosial media dihapus.');
    }

    public function saveFaq(Request $request, ?Faq $faq = null): RedirectResponse
    {
        $validated = $request->validate([
            'category_id' => ['nullable', 'integer', 'exists:faq_categories,id'],
            'question_en' => ['required', 'string', 'max:255'],
            'question_id' => ['required', 'string', 'max:255'],
            'answer_en' => ['required', 'string'],
            'answer_id' => ['required', 'string'],
            'is_featured' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $validated['slug'] = $faq?->slug ?: Str::slug($validated['question_en']);
        $item = $faq ? tap($faq)->update($validated) : Faq::create($validated);
        $this->realtimeCache->bust('faq_save');
        $this->tracker->logAdmin($faq ? 'update' : 'create', "Saved FAQ: {$item->slug}", 'Faq', $item->id, null, null, $request);
        $this->kbService->syncFaqSummary(false);

        return back()->with('success', 'FAQ berhasil disimpan & disinkronkan secara realtime.');
    }

    public function deleteFaq(Request $request, Faq $faq): RedirectResponse
    {
        $faq->delete();
        $this->realtimeCache->bust('faq_delete');
        $this->tracker->logAdmin('delete', "Deleted FAQ: {$faq->slug}", 'Faq', $faq->id, null, null, $request);
        $this->kbService->syncFaqSummary(false);

        return back()->with('success', 'FAQ berhasil dihapus.');
    }

    public function saveService(Request $request, ?Service $service = null): RedirectResponse
    {
        $validated = $request->validate([
            'title_en' => ['required', 'string', 'max:140'],
            'title_id' => ['required', 'string', 'max:140'],
            'description_en' => ['required', 'string'],
            'description_id' => ['required', 'string'],
            'icon_name' => ['required', 'string', 'max:60'],
            'highlights_en' => ['nullable', 'array'],
            'highlights_id' => ['nullable', 'array'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $validated['highlights_en'] = array_values(array_filter(array_map('trim', (array) ($validated['highlights_en'] ?? [])), fn ($v) => $v !== ''));
        $validated['highlights_id'] = array_values(array_filter(array_map('trim', (array) ($validated['highlights_id'] ?? [])), fn ($v) => $v !== ''));
        $validated['is_active'] = (bool) ($validated['is_active'] ?? true);
        if (! isset($validated['sort_order']) || $validated['sort_order'] === null) {
            $validated['sort_order'] = $service ? $service->sort_order : ((int) Service::max('sort_order') + 1);
        }

        $item = $service ? tap($service)->update($validated) : Service::create($validated);
        $this->realtimeCache->bust('service_save');
        $this->tracker->logAdmin($service ? 'update' : 'create', "Saved service: {$item->title_en}", 'Service', $item->id, null, null, $request);
        $this->kbService->syncProfileBundle(false);

        return back()->with('success', 'Layanan/Spesialisasi berhasil disimpan.');
    }

    public function deleteService(Request $request, Service $service): RedirectResponse
    {
        $service->delete();
        $this->realtimeCache->bust('service_delete');
        $this->tracker->logAdmin('delete', "Deleted service: {$service->title_en}", 'Service', $service->id, null, null, $request);
        $this->kbService->syncProfileBundle(false);

        return back()->with('success', 'Layanan dihapus.');
    }

    public function saveTestimonial(Request $request, ?Testimonial $testimonial = null): RedirectResponse
    {
        $validated = $request->validate([
            'author_name' => ['required', 'string', 'max:120'],
            'author_role' => ['required', 'string', 'max:140'],
            'author_company' => ['nullable', 'string', 'max:140'],
            'quote_en' => ['required', 'string'],
            'quote_id' => ['required', 'string'],
            'linkedin_url' => ['nullable', 'url', 'max:500'],
            'is_featured' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $item = $testimonial ? tap($testimonial)->update($validated) : Testimonial::create($validated);
        $this->realtimeCache->bust('testimonial_save');
        $this->tracker->logAdmin($testimonial ? 'update' : 'create', "Saved testimonial: {$item->author_name}", 'Testimonial', $item->id, null, null, $request);
        $this->kbService->syncRecognitionSummary(false);

        return back()->with('success', 'Testimoni berhasil disimpan.');
    }

    public function deleteTestimonial(Request $request, Testimonial $testimonial): RedirectResponse
    {
        $testimonial->delete();
        $this->realtimeCache->bust('testimonial_delete');
        $this->kbService->syncRecognitionSummary(false);

        return back()->with('success', 'Testimoni dihapus.');
    }

    public function saveAchievement(Request $request, ?Achievement $achievement = null): RedirectResponse
    {
        $validated = $request->validate([
            'title_en' => ['required', 'string', 'max:180'],
            'title_id' => ['required', 'string', 'max:180'],
            'issuer' => ['required', 'string', 'max:140'],
            'achieved_at' => ['nullable', 'date'],
            'category' => ['required', 'string', 'max:60'],
            'description_en' => ['nullable', 'string'],
            'description_id' => ['nullable', 'string'],
            'proof_url' => ['nullable', 'url', 'max:500'],
            'is_featured' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['nullable', 'integer'],
        ]);

        $item = $achievement ? tap($achievement)->update($validated) : Achievement::create($validated);
        $this->realtimeCache->bust('achievement_save');
        $this->tracker->logAdmin($achievement ? 'update' : 'create', "Saved achievement: {$item->title_en}", 'Achievement', $item->id, null, null, $request);
        $this->kbService->syncRecognitionSummary(false);

        return back()->with('success', 'Pencapaian berhasil disimpan.');
    }

    public function deleteAchievement(Request $request, Achievement $achievement): RedirectResponse
    {
        $achievement->delete();
        $this->realtimeCache->bust('achievement_delete');
        $this->kbService->syncRecognitionSummary(false);

        return back()->with('success', 'Pencapaian dihapus.');
    }

    // ===================== CONTACT INBOX =====================

    public function inbox(Request $request): Response
    {
        $q = trim((string) $request->query('q', ''));
        $status = trim((string) $request->query('status', ''));
        $topic = trim((string) $request->query('topic', ''));
        $sort = (string) $request->query('sort', 'latest');
        $perPage = min(50, max(10, (int) $request->query('per_page', 20)));

        $query = ContactMessage::query();
        if ($q !== '') {
            $query->where(fn ($s) => $s->where('name', 'like', "%{$q}%")->orWhere('email', 'like', "%{$q}%")->orWhere('company', 'like', "%{$q}%")->orWhere('message', 'like', "%{$q}%"));
        }
        if ($status !== '') {
            $query->where('status', $status);
        }
        if ($topic !== '') {
            $query->where('topic', $topic);
        }

        match ($sort) {
            'oldest' => $query->orderBy('id'),
            'unread' => $query->orderByRaw("CASE WHEN status = 'unread' THEN 0 ELSE 1 END")->orderByDesc('id'),
            'az' => $query->orderBy('name'),
            default => $query->orderByDesc('id'),
        };

        return Inertia::render('Admin/Inbox/Index', [
            'messages' => $query->paginate($perPage)->withQueryString(),
            'counts' => [
                'all' => ContactMessage::count(),
                'unread' => ContactMessage::where('status', 'unread')->count(),
                'replied' => ContactMessage::where('status', 'replied')->count(),
            ],
            'filters' => [
                'q' => $q,
                'status' => $status,
                'topic' => $topic,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Contact Inquiries Inbox', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function updateInboxMessage(Request $request, ContactMessage $message): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:unread,read,replied,archived,spam'],
            'admin_notes' => ['nullable', 'string'],
        ]);

        $message->update([
            'status' => $validated['status'],
            'admin_notes' => $validated['admin_notes'] ?? $message->admin_notes,
            'replied_at' => $validated['status'] === 'replied' ? now() : $message->replied_at,
        ]);

        $this->tracker->logAdmin('update', "Updated inquiry #{$message->id} status to {$validated['status']}", 'ContactMessage', $message->id, null, $validated, $request);

        return back()->with('success', 'Status pesan masuk berhasil diperbarui.');
    }

    public function deleteInboxMessage(Request $request, ContactMessage $message): RedirectResponse
    {
        $message->delete();
        $this->tracker->logAdmin('delete', "Deleted inquiry #{$message->id}", 'ContactMessage', $message->id, null, null, $request);

        return back()->with('success', 'Pesan berhasil dihapus.');
    }
}
