<?php

use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\BlogAdminController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\MediaLibraryController;
use App\Http\Controllers\Admin\PortfolioCrudController;
use App\Http\Controllers\Admin\RagAdminController;
use App\Http\Controllers\Admin\SettingsController;
use App\Http\Controllers\Admin\TrackingLogController;
use App\Http\Controllers\Public\BlogController;
use App\Http\Controllers\Public\ChatbotController;
use App\Http\Controllers\Public\HomeController;
use App\Http\Controllers\Public\OgImageController;
use App\Http\Controllers\Public\PortfolioController;
use App\Http\Controllers\Public\TelemetryController;
use Illuminate\Support\Facades\Route;

// ===================== PUBLIC PORTFOLIO ROUTES =====================
Route::get('/', [HomeController::class, 'index'])->name('home');
Route::get('/projects', [PortfolioController::class, 'projects'])->name('projects.index');
Route::get('/projects/{slug}', [PortfolioController::class, 'projectDetail'])->name('projects.show');
Route::get('/experience', [PortfolioController::class, 'experience'])->name('experience');
Route::get('/education', [PortfolioController::class, 'education'])->name('education');
Route::get('/certifications', [PortfolioController::class, 'certifications'])->name('certifications');
Route::get('/skills', [PortfolioController::class, 'skills'])->name('skills');
Route::get('/resume', [PortfolioController::class, 'resume'])->name('resume');
Route::get('/resume/{resume}/download', [PortfolioController::class, 'downloadResume'])->middleware('throttle:public-read-heavy')->name('resume.download');
Route::get('/faq', [PortfolioController::class, 'faq'])->name('faq');
Route::get('/contact', [PortfolioController::class, 'contact'])->name('contact');
Route::post('/contact', [PortfolioController::class, 'submitContact'])->middleware('throttle:contact-submit')->name('contact.submit');
Route::get('/social/{platform}/go', [PortfolioController::class, 'socialRedirect'])->middleware('throttle:public-read-heavy')->name('social.go');
Route::get('/media/private/{media}', [PortfolioController::class, 'servePrivateMedia'])->middleware('throttle:public-read-heavy')->name('media.private.serve');
Route::get('/public-files/{media}', [PortfolioController::class, 'servePublicFile'])->middleware('throttle:public-read-heavy')->name('media.public.download');

// ===================== PUBLIC BLOG & TECHNICAL SEO ENGINE =====================
Route::get('/blog', [BlogController::class, 'index'])->name('blog.index');
Route::get('/blog/feed.xml', [BlogController::class, 'rssFeed'])->middleware('throttle:public-read-heavy')->name('blog.feed');
Route::get('/blog/category/{slug}', [BlogController::class, 'index'])->name('blog.category');
Route::get('/blog/{slug}', [BlogController::class, 'show'])->name('blog.show');

Route::middleware('throttle:public-read-heavy')->group(function () {
    Route::get('/sitemap.xml', [BlogController::class, 'sitemapIndex']);
    Route::get('/sitemap-pages.xml', [BlogController::class, 'sitemapPages']);
    Route::get('/sitemap-projects.xml', [BlogController::class, 'sitemapProjects']);
    Route::get('/sitemap-blog.xml', [BlogController::class, 'sitemapBlog']);
    Route::get('/sitemap-journey.xml', [BlogController::class, 'sitemapJourney']);
    Route::get('/og-card/page/{page}.jpg', [OgImageController::class, 'page'])->where('page', '[a-z0-9\-]+');
    Route::get('/og-card/project/{slug}.jpg', [OgImageController::class, 'project'])->where('slug', '[a-zA-Z0-9\-_]+');
    Route::get('/og-card/blog/{slug}.jpg', [OgImageController::class, 'blog'])->where('slug', '[a-zA-Z0-9\-_]+');
});
Route::get('/robots.txt', [BlogController::class, 'robotsTxt']);
Route::get('/llms.txt', [BlogController::class, 'llmsTxt']);
Route::get('/{key}.txt', [BlogController::class, 'indexNowKeyFile'])->where('key', '[a-zA-Z0-9\-]{8,64}');

// ===================== PUBLIC INTERACTIVE API & SSE CHATBOT =====================
Route::prefix('api')->group(function () {
    Route::get('/search', [HomeController::class, 'commandSearch'])->middleware('throttle:public-engage');
    Route::post('/telemetry/hit', [TelemetryController::class, 'hit'])->middleware('throttle:telemetry-hit');
    Route::post('/engage/clap', [TelemetryController::class, 'clap'])->middleware('throttle:public-engage');
    Route::post('/engage/faq/{faq}/helpful', [TelemetryController::class, 'faqHelpful'])->middleware('throttle:public-engage');

    Route::get('/chatbot/status', [ChatbotController::class, 'status'])->middleware('throttle:chatbot-status');
    Route::post('/chatbot/stream', [ChatbotController::class, 'stream'])->middleware('throttle:chatbot-ask');
    Route::post('/chatbot/feedback', [ChatbotController::class, 'feedback'])->middleware('throttle:public-engage');
});

// ===================== STEALTH SUPER ADMIN (SECURITY BY NON-DISCLOSURE) =====================
// Default: /platform/login & /platform/* — NEVER exposed at /login or /admin
$adminPrefix = config('portfolio.admin_prefix', 'platform');

Route::prefix($adminPrefix)->group(function () {
    // Only the exact full login URL renders the login form
    Route::get('/login', [AuthController::class, 'showLogin'])->name('stealth.login');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:admin-login');
    Route::get('/2fa', [AuthController::class, 'showTwoFactorChallenge']);
    Route::post('/2fa', [AuthController::class, 'verifyTwoFactor'])->middleware('throttle:admin-2fa');
    Route::post('/logout', [AuthController::class, 'logout']);

    // Every other route under /{admin_prefix}/* returns 404 unless authenticated!
    Route::middleware(['stealth.admin'])->group(function () {
        Route::get('/dashboard', [DashboardController::class, 'index']);
        Route::post('/cache/clear', [DashboardController::class, 'clearCache']);

        // Security Profile, 2FA & Active Sessions
        Route::get('/security', [AuthController::class, 'showSecurityProfile']);
        Route::post('/security/password', [AuthController::class, 'updatePassword']);
        Route::post('/security/2fa/init', [AuthController::class, 'initTwoFactor']);
        Route::post('/security/2fa/confirm', [AuthController::class, 'confirmTwoFactor']);
        Route::post('/security/2fa/cancel', [AuthController::class, 'cancelTwoFactor']);
        Route::post('/security/2fa/recovery-codes', [AuthController::class, 'regenerateRecoveryCodes']);
        Route::post('/security/2fa/disable', [AuthController::class, 'disableTwoFactor']);
        Route::delete('/security/sessions/others', [AuthController::class, 'revokeOtherSessions']);
        Route::delete('/security/sessions/{sessionId}', [AuthController::class, 'revokeSession']);

        // Dynamic Settings Hub + Universal Test Connection Probes
        Route::get('/settings', [SettingsController::class, 'index']);
        Route::put('/settings/profile', [SettingsController::class, 'updateProfile']);
        Route::put('/settings/sections', [SettingsController::class, 'updateSections']);
        Route::put('/settings/group/{group}', [SettingsController::class, 'updateGroup']);
        Route::post('/settings/test/{target}', [SettingsController::class, 'testConnection'])->middleware('throttle:test-connection');

        // Media Library R2
        Route::get('/media', [MediaLibraryController::class, 'index']);
        Route::post('/media/upload', [MediaLibraryController::class, 'upload']);
        Route::put('/media/{media}', [MediaLibraryController::class, 'update']);
        Route::get('/media/{media}/download', [MediaLibraryController::class, 'download']);
        Route::get('/media/{media}/preview-text', [MediaLibraryController::class, 'previewText']);
        Route::delete('/media/{media}', [MediaLibraryController::class, 'destroy']);

        // Projects CRUD + Dynamic Project Categories
        Route::get('/projects', [PortfolioCrudController::class, 'projects']);
        Route::post('/projects', [PortfolioCrudController::class, 'saveProject']);
        Route::put('/projects/{project}', [PortfolioCrudController::class, 'saveProject']);
        Route::delete('/projects/{project}', [PortfolioCrudController::class, 'deleteProject']);
        Route::post('/projects/categories', [PortfolioCrudController::class, 'saveProjectCategory']);
        Route::put('/projects/categories/{category}', [PortfolioCrudController::class, 'saveProjectCategory']);
        Route::delete('/projects/categories/{category}', [PortfolioCrudController::class, 'deleteProjectCategory']);

        // Career Journey CRUD (Experience, Education, Certifications, Skills, Skill Categories & Dynamic Taxonomies)
        Route::get('/journey', [PortfolioCrudController::class, 'journey']);
        Route::post('/journey/experience', [PortfolioCrudController::class, 'saveExperience']);
        Route::put('/journey/experience/{experience}', [PortfolioCrudController::class, 'saveExperience']);
        Route::delete('/journey/experience/{experience}', [PortfolioCrudController::class, 'deleteExperience']);
        Route::post('/journey/education', [PortfolioCrudController::class, 'saveEducation']);
        Route::put('/journey/education/{education}', [PortfolioCrudController::class, 'saveEducation']);
        Route::delete('/journey/education/{education}', [PortfolioCrudController::class, 'deleteEducation']);
        Route::post('/journey/certification', [PortfolioCrudController::class, 'saveCertification']);
        Route::put('/journey/certification/{certification}', [PortfolioCrudController::class, 'saveCertification']);
        Route::delete('/journey/certification/{certification}', [PortfolioCrudController::class, 'deleteCertification']);
        Route::post('/journey/skill', [PortfolioCrudController::class, 'saveSkill']);
        Route::post('/journey/skill/quick', [PortfolioCrudController::class, 'quickStoreSkill']);
        Route::put('/journey/skill/{skill}', [PortfolioCrudController::class, 'saveSkill']);
        Route::delete('/journey/skill/{skill}', [PortfolioCrudController::class, 'deleteSkill']);
        Route::post('/journey/skill-categories', [PortfolioCrudController::class, 'saveSkillCategory']);
        Route::put('/journey/skill-categories/{category}', [PortfolioCrudController::class, 'saveSkillCategory']);
        Route::delete('/journey/skill-categories/{category}', [PortfolioCrudController::class, 'deleteSkillCategory']);

        // Dynamic Taxonomy Options (Skill Tiers, Certification Categories, Experience Types)
        Route::post('/taxonomy', [PortfolioCrudController::class, 'saveTaxonomyOption']);
        Route::put('/taxonomy/{option}', [PortfolioCrudController::class, 'saveTaxonomyOption']);
        Route::delete('/taxonomy/{option}', [PortfolioCrudController::class, 'deleteTaxonomyOption']);

        // CV / Resume CRUD
        Route::get('/resumes', [PortfolioCrudController::class, 'resumes']);
        Route::post('/resumes', [PortfolioCrudController::class, 'saveResume']);
        Route::put('/resumes/{resume}', [PortfolioCrudController::class, 'saveResume']);
        Route::delete('/resumes/{resume}', [PortfolioCrudController::class, 'deleteResume']);

        // Socials, FAQ (+ FAQ Categories), Services, Testimonials, Achievements
        Route::get('/content', [PortfolioCrudController::class, 'contentHub']);
        Route::post('/content/social', [PortfolioCrudController::class, 'saveSocial']);
        Route::put('/content/social/{social}', [PortfolioCrudController::class, 'saveSocial']);
        Route::delete('/content/social/{social}', [PortfolioCrudController::class, 'deleteSocial']);
        Route::post('/content/faq', [PortfolioCrudController::class, 'saveFaq']);
        Route::put('/content/faq/{faq}', [PortfolioCrudController::class, 'saveFaq']);
        Route::delete('/content/faq/{faq}', [PortfolioCrudController::class, 'deleteFaq']);
        Route::post('/content/faq-categories', [PortfolioCrudController::class, 'saveFaqCategory']);
        Route::put('/content/faq-categories/{category}', [PortfolioCrudController::class, 'saveFaqCategory']);
        Route::delete('/content/faq-categories/{category}', [PortfolioCrudController::class, 'deleteFaqCategory']);
        Route::post('/content/service', [PortfolioCrudController::class, 'saveService']);
        Route::put('/content/service/{service}', [PortfolioCrudController::class, 'saveService']);
        Route::delete('/content/service/{service}', [PortfolioCrudController::class, 'deleteService']);
        Route::post('/content/testimonial', [PortfolioCrudController::class, 'saveTestimonial']);
        Route::put('/content/testimonial/{testimonial}', [PortfolioCrudController::class, 'saveTestimonial']);
        Route::delete('/content/testimonial/{testimonial}', [PortfolioCrudController::class, 'deleteTestimonial']);
        Route::post('/content/achievement', [PortfolioCrudController::class, 'saveAchievement']);
        Route::put('/content/achievement/{achievement}', [PortfolioCrudController::class, 'saveAchievement']);
        Route::delete('/content/achievement/{achievement}', [PortfolioCrudController::class, 'deleteAchievement']);

        // Contact Inbox
        Route::get('/inbox', [PortfolioCrudController::class, 'inbox']);
        Route::put('/inbox/{message}', [PortfolioCrudController::class, 'updateInboxMessage']);
        Route::delete('/inbox/{message}', [PortfolioCrudController::class, 'deleteInboxMessage']);

        // Enterprise Blog & SEO Engine
        Route::get('/blog', [BlogAdminController::class, 'index']);
        Route::get('/blog/create', [BlogAdminController::class, 'create']);
        Route::post('/blog', [BlogAdminController::class, 'store']);
        Route::post('/blog/evaluate', [BlogAdminController::class, 'evaluatePreview']);
        Route::post('/blog/evaluate-v2', [BlogAdminController::class, 'evaluateV2Preview']);
        Route::post('/blog/ai-seo', [BlogAdminController::class, 'generateAiSeo'])->middleware('throttle:test-connection');
        Route::post('/blog/import-image', [BlogAdminController::class, 'importImageFromUrl'])->middleware('throttle:test-connection');
        Route::get('/blog/export/csv', [BlogAdminController::class, 'exportCsv']);
        Route::post('/blog/batches/preview', [BlogAdminController::class, 'previewBatch']);
        Route::post('/blog/batches', [BlogAdminController::class, 'storeBatch']);
        Route::post('/blog/batches/{batch}/compose-now', [BlogAdminController::class, 'composeBatchNow']);
        Route::get('/blog/batches/{batch}/export', [BlogAdminController::class, 'exportBatch']);
        Route::post('/blog/keywords', [BlogAdminController::class, 'storeKeyword']);
        Route::post('/blog/keywords/suggest', [BlogAdminController::class, 'suggestKeywords'])->middleware('throttle:test-connection');
        Route::post('/blog/keywords/import', [BlogAdminController::class, 'importKeywords']);
        Route::delete('/blog/keywords/{keyword}', [BlogAdminController::class, 'deleteKeyword']);
        Route::post('/blog/analyzer/meta', [BlogAdminController::class, 'analyzeWebsiteMeta'])->middleware('throttle:test-connection');
        Route::post('/blog/analyzer/crawl', [BlogAdminController::class, 'crawlUrlContext'])->middleware('throttle:test-connection');
        Route::post('/blog/categories', [BlogAdminController::class, 'saveCategory']);
        Route::put('/blog/categories/{category}', [BlogAdminController::class, 'saveCategory']);
        Route::delete('/blog/categories/{category}', [BlogAdminController::class, 'deleteCategory']);
        Route::get('/blog/{post}/edit', [BlogAdminController::class, 'edit']);
        Route::put('/blog/{post}', [BlogAdminController::class, 'update']);
        Route::delete('/blog/{post}', [BlogAdminController::class, 'destroy']);
        Route::post('/blog/{post}/ping', [BlogAdminController::class, 'pingSearchEngines'])->middleware('throttle:test-connection');
        Route::post('/blog/{post}/retry', [BlogAdminController::class, 'retryPost']);
        Route::post('/blog/{post}/generate-cover', [BlogAdminController::class, 'generateCover']);
        Route::get('/blog/{post}/export', [BlogAdminController::class, 'exportSingle']);

        // RAG Chatbot, Knowledge Base, Dual Key Pools, Prompt Studio & Live Sandbox
        Route::get('/knowledge-base', [RagAdminController::class, 'knowledgeBase']);
        Route::post('/knowledge-base', [RagAdminController::class, 'storeManualSource']);
        Route::post('/knowledge-base/{source}/train', [RagAdminController::class, 'trainSource']);
        Route::post('/knowledge-base/train-staging', [RagAdminController::class, 'trainAllStaging']);
        Route::post('/knowledge-base/train-selected', [RagAdminController::class, 'trainSelectedSources']);
        Route::post('/knowledge-base/delete-selected', [RagAdminController::class, 'deleteSelectedSources']);
        Route::post('/knowledge-base/sync-cms', [RagAdminController::class, 'syncCmsSources']);
        Route::get('/knowledge-base/{source}/chunks', [RagAdminController::class, 'sourceChunks']);
        Route::delete('/knowledge-base/{source}', [RagAdminController::class, 'deleteSource']);

        Route::get('/chatbot/keys', [RagAdminController::class, 'keys']);
        Route::post('/chatbot/keys', [RagAdminController::class, 'saveKey']);
        Route::post('/chatbot/keys/test-draft', [RagAdminController::class, 'testDraftKey'])->middleware('throttle:test-connection');
        Route::post('/chatbot/keys/test-all', [RagAdminController::class, 'testAllKeys'])->middleware('throttle:test-connection');
        Route::put('/chatbot/keys/{key}', [RagAdminController::class, 'saveKey']);
        Route::post('/chatbot/keys/{key}/test', [RagAdminController::class, 'testKey'])->middleware('throttle:test-connection');
        Route::post('/chatbot/keys/{key}/reset-cooldown', [RagAdminController::class, 'resetKeyCooldown']);
        Route::delete('/chatbot/keys/{key}', [RagAdminController::class, 'deleteKey']);

        Route::get('/chatbot/prompts', [RagAdminController::class, 'prompts']);
        Route::put('/chatbot/prompts/{template}', [RagAdminController::class, 'updatePrompt']);
        Route::post('/chatbot/prompts/{template}/rollback/{version}', [RagAdminController::class, 'rollbackPrompt']);

        Route::get('/chatbot/playground', [RagAdminController::class, 'playground']);
        Route::post('/chatbot/playground/stream', [RagAdminController::class, 'sandboxStream']);
        Route::delete('/chatbot/quotas/{id}', [RagAdminController::class, 'clearIpQuota']);

        // Separated Tracking & Audit Logs (Admin vs Guest vs Error Logs)
        Route::get('/logs', [TrackingLogController::class, 'index']);
        Route::post('/logs/errors/{id}/resolve', [TrackingLogController::class, 'resolveError']);
        Route::get('/logs/export', [TrackingLogController::class, 'exportCsv']);
    });
});
