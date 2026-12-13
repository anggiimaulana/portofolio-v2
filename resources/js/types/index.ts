export interface MediaAsset {
    id: number;
    disk: string;
    folder: string;
    path: string;
    filename: string;
    original_name: string;
    mime_type: string;
    extension: string;
    size_bytes: number;
    width?: number | null;
    height?: number | null;
    alt_text_en?: string | null;
    alt_text_id?: string | null;
    visibility: 'public' | 'private';
    url: string;
    signed_url?: string;
    usages?: { module: string; count: number }[];
    created_at?: string;
}

export interface SocialLink {
    id: number;
    platform: string;
    label: string;
    handle?: string | null;
    url: string;
    icon_slug: string;
    show_in_hero: boolean;
    show_in_contact: boolean;
    show_in_footer: boolean;
    clicks_count: number;
    is_active: boolean;
    sort_order: number;
}

export interface HeroPhoto {
    media_id?: number | null;
    url: string;
    focal_point?: 'center' | 'top' | 'bottom';
    caption_en?: string;
    caption_id?: string;
}

export interface TaxonomyOption {
    id: number;
    group: 'skill_tier' | 'cert_category' | 'experience_type';
    slug: string;
    label_en: string;
    label_id: string;
    badge_variant: 'blue' | 'sky' | 'neutral' | 'success' | 'warning' | 'danger';
    sort_order: number;
    is_active: boolean;
}

export interface SiteProfile {
    id: number;
    full_name: string;
    brand_mark: string;
    brand_subtitle_en?: string | null;
    brand_subtitle_id?: string | null;
    headline_en: string;
    headline_id: string;
    subheadline_en: string;
    subheadline_id: string;
    bio_en: string;
    bio_id: string;
    availability_status: 'available' | 'open_to_offers' | 'busy';
    availability_label_en: string;
    availability_label_id: string;
    location: string;
    email?: string | null;
    phone?: string | null;
    avatar_media_id?: number | null;
    avatar_url?: string;
    hero_photos_json?: HeroPhoto[];
    hero_photo_interval_ms?: number;
    hero_stats_json?: { label_en: string; label_id: string; value: string; source?: string; icon?: string }[];
    show_hero_stats?: boolean;
    primary_cta_json?: { label_en: string; label_id: string; href: string };
    secondary_cta_json?: { label_en: string; label_id: string; href: string };
    meta_defaults_json?: Record<string, string>;
    footer_note_en?: string | null;
    footer_note_id?: string | null;
}

export interface PageHeaderConfig {
    eyebrow_en: string;
    eyebrow_id: string;
    title_en: string;
    title_id: string;
    subtitle_en: string;
    subtitle_id: string;
}

export interface HomepageSection {
    id: number;
    section_key: string;
    eyebrow_en?: string | null;
    eyebrow_id?: string | null;
    title_en: string;
    title_id: string;
    subtitle_en?: string | null;
    subtitle_id?: string | null;
    is_visible: boolean;
    sort_order: number;
    max_items: number;
}

export interface SkillCategory {
    id: number;
    name_en: string;
    name_id: string;
    slug: string;
    sort_order?: number;
    skills_count?: number;
}

export interface Skill {
    id: number;
    skill_category_id?: number | null;
    name: string;
    slug: string;
    icon_slug?: string | null;
    proficiency_tier: string;
    proficiency_score?: number;
    years_experience: number;
    is_core: boolean;
    show_on_homepage?: boolean;
    projects_count?: number;
    certifications_count?: number;
    experiences_count?: number;
    category?: { id: number; name_en: string; name_id: string; slug: string };
}

export interface Project {
    id: number;
    category_id?: number | null;
    title_en: string;
    title_id: string;
    slug: string;
    summary_en: string;
    summary_id: string;
    role_en?: string | null;
    role_id?: string | null;
    client_or_org?: string | null;
    team_size?: string | null;
    year: number;
    status: 'production' | 'completed' | 'in_progress' | 'research';
    is_featured: boolean;
    is_published: boolean;
    cover?: MediaAsset | null;
    cover_media_id?: number | null;
    category?: { id: number; name_en: string; name_id: string; slug: string } | null;
    categories?: { id: number; name_en: string; name_id: string; slug: string; pivot?: { sort_order: number } }[];
    skills?: Skill[];
    links?: { id: number; type: string; label: string; url: string }[];
    gallery?: { id: number; caption_en?: string; caption_id?: string; media?: MediaAsset }[];
    problem_en?: string | null;
    problem_id?: string | null;
    architecture_en?: string | null;
    architecture_id?: string | null;
    challenges_en?: string | null;
    challenges_id?: string | null;
    impact_metrics_json?: { label: string; value: string }[];
    body_en?: string | null;
    body_id?: string | null;
    video_embed_url?: string | null;
    live_embed_url?: string | null;
    sort_order?: number;
    views_count: number;
    claps_count: number;
}

export interface BlogPost {
    id: number;
    batch_id?: number | null;
    batch_seq?: number | null;
    category_id?: number | null;
    category?: { id: number; name_en: string; name_id: string; slug: string } | null;
    categories?: { id: number; name_en: string; name_id: string; slug: string; pivot?: { sort_order: number } }[];
    author_name?: string | null;
    series_name?: string | null;
    series_order?: number | null;
    funnel?: 'tofu' | 'mofu' | 'bofu' | null;
    sector?: string | null;
    tone?: string | null;
    target_words?: number | null;
    title_en: string;
    title_id: string;
    slug: string;
    excerpt_en?: string | null;
    excerpt_id?: string | null;
    content_en?: string | null;
    content_id?: string | null;
    tags?: string[];
    references_json?: BlogReference[];
    cover?: MediaAsset | null;
    cover_media_id?: number | null;
    cover_image_url?: string | null;
    status: 'draft' | 'generating' | 'scheduled' | 'published' | 'failed' | 'archived';
    published_at?: string | null;
    scheduled_at?: string | null;
    retry_count?: number;
    generation_error?: string | null;
    is_featured: boolean;
    focus_keyword_en?: string | null;
    focus_keyword_id?: string | null;
    meta_title_en?: string | null;
    meta_title_id?: string | null;
    meta_description_en?: string | null;
    meta_description_id?: string | null;
    canonical_url?: string | null;
    og_image?: string | null;
    noindex?: boolean;
    seo_score: number;
    seo_checks?: Record<string, boolean>;
    word_count: number;
    views_count: number;
    claps_count: number;
    last_pinged_at?: string | null;
    gsc_index_status?: 'unchecked' | 'indexed' | 'pending' | 'not_indexed' | string;
    gsc_coverage_state?: string | null;
    gsc_last_checked_at?: string | null;
}

export interface BlogReference {
    title: string;
    url: string;
    source?: string | null;
}

export interface BlogBatch {
    id: number;
    source_mode: string;
    funnel: 'tofu' | 'mofu' | 'bofu';
    sector: string;
    tone: string;
    language: string;
    target_words: number;
    cadence: string;
    publish_time_wib: string;
    start_date: string;
    total_articles: number;
    completed_articles: number;
    failed_articles: number;
    status: string;
    posts_count?: number;
    created_at?: string;
}

export interface BlogKeyword {
    id: number;
    keyword: string;
    funnel: 'tofu' | 'mofu' | 'bofu';
    sector: string;
    source: string;
    search_volume: number;
    competition: string;
    used_count: number;
    last_used_at?: string | null;
}

export interface BlogCrawlLog {
    id: number;
    url: string;
    title?: string | null;
    language?: string | null;
    summary?: string | null;
    status: string;
    error_message?: string | null;
    created_at?: string;
}

export interface HubLink {
    label_en: string;
    label_id: string;
    url: string;
    badge: string;
}

export interface Experience {
    id: number;
    type: string;
    role_en: string;
    role_id: string;
    organization: string;
    location?: string | null;
    employment_mode: string;
    started_at: string;
    ended_at?: string | null;
    is_current: boolean;
    is_featured: boolean;
    summary_en?: string | null;
    summary_id?: string | null;
    achievements_en?: string[];
    achievements_id?: string[];
    proof_url?: string | null;
    sort_order?: number;
    skills?: Skill[];
}

export interface Education {
    id: number;
    institution: string;
    degree_en: string;
    degree_id: string;
    field_en: string;
    field_id: string;
    location?: string | null;
    started_at: string;
    ended_at?: string | null;
    is_current: boolean;
    gpa?: string | null;
    gpa_max?: string | null;
    show_gpa: boolean;
    description_en?: string | null;
    description_id?: string | null;
    coursework_en?: string[];
    coursework_id?: string[];
    achievements_en?: string[];
    achievements_id?: string[];
    project_url?: string | null;
    sort_order?: number;
}

export interface Certification {
    id: number;
    title_en: string;
    title_id: string;
    slug: string;
    issuer: string;
    category: string;
    credential_id?: string | null;
    credential_url?: string | null;
    issued_at?: string | null;
    expires_at?: string | null;
    image?: MediaAsset | null;
    image_media_id?: number | null;
    description_en?: string | null;
    description_id?: string | null;
    is_featured: boolean;
    sort_order?: number;
    skills?: Skill[];
}

export interface ResumeItem {
    id: number;
    title_en: string;
    title_id: string;
    role_focus: string;
    language: string;
    version_label: string;
    media_asset_id?: number | null;
    media?: MediaAsset | null;
    is_primary: boolean;
    is_public: boolean;
    downloads_count: number;
    notes?: string | null;
}

export interface FaqItem {
    id: number;
    category_id?: number | null;
    category?: { id: number; name_en: string; name_id: string; slug: string } | null;
    categories?: { id: number; name_en: string; name_id: string; slug: string; pivot?: { sort_order: number } }[];
    slug: string;
    question_en: string;
    question_id: string;
    answer_en: string;
    answer_id: string;
    helpful_yes: number;
    helpful_no: number;
    is_featured: boolean;
    is_active: boolean;
}

export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links: { url: string | null; label: string; active: boolean }[];
}

export interface SharedPageProps {
    locale: 'en' | 'id';
    supportedLocales: string[];
    cacheEpoch?: string;
    auth: {
        user: {
            id: number;
            name: string;
            email: string;
            two_factor_enabled: boolean;
            last_login_at?: string | null;
        } | null;
        adminPrefix: string | null;
    };
    site: {
        name: string;
        tagline_en: string;
        tagline_id: string;
        show_skill_years?: boolean;
        profile: SiteProfile | null;
        socials: SocialLink[];
        primaryResume: {
            id: number;
            title_en: string;
            title_id: string;
            version_label: string;
            download_url: string;
        } | null;
        navStats: { projects: number; blogs: number; certifications: number };
        taxonomies?: {
            skill_tier: TaxonomyOption[];
            cert_category: TaxonomyOption[];
            experience_type: TaxonomyOption[];
        };
        pageHeaders?: Record<string, PageHeaderConfig>;
        theme: { primary_blue: string; accent_sky: string; canvas_light: string; default_mode: string };
        turnstileSiteKey: string;
    };
    chatbot: {
        enabled: boolean;
        bot_name: string;
        welcome_en: string;
        welcome_id: string;
        max_questions: number;
        cooldown_minutes: number;
        admin_unlimited: boolean;
        suggested_en: string[];
        suggested_id: string[];
    };
    flash: {
        success?: string | null;
        error?: string | null;
        warning?: string | null;
        info?: string | null;
    };
    [key: string]: unknown;
}
