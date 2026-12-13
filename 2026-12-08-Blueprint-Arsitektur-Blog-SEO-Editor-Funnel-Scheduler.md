# Blueprint Arsitektur Sistem Blog, Pengaturan Funnel (TOFU/MOFU/BOFU), SEO Engine, Rich Editor, & Penjadwalan Otomatis

> **Tujuan Dokumen:** Rangkuman teknis dan arsitektural menyeluruh atas seluruh mekanisme pendukung ekosistem artikel/blog di DagangBot (di luar logika *prompting* generator LLM-nya) untuk dijadikan referensi dan *blueprint* implementasi ulang pada project blog SEO baru.
> **Cakupan:** Pengaturan Funnel (TOFU/MOFU/BOFU), Konfigurasi & Konteks, Rich-Text Editor (TipTap, Tabel Geser/Resizable, LaTeX/Rumus, Download Card, Media/WebP), Keamanan Sanitasi 2-Lapis, Dual SEO Scoring Engine, Technical SEO & Schema, serta Penjadwalan (Drip Scheduler) & Auto-Indexing.

---

## 1. Peta Arsitektur Keseluruhan (Dual-Engine Architecture)

Dalam codebase ini, pengelolaan artikel dan blog terbagi menjadi **dua subsistem** yang saling melengkapi:

1. **Subsistem Editorial & CMS Blog (`/super/blog` & `/blog/*`)**
   - Didesain sebagai mesin publikasi blog produksi yang optimal untuk Google Search.
   - Komponen inti: Rich Editor berbasis TipTap, 11-Point Strict SEO Gate (simetris frontend-backend), Live Google SERP Preview, Media & File Download Manager, Drip Scheduler berbasis zona waktu WIB, Sitemap Index modular, RSS 2.0 + WebSub, IndexNow, dan Google Search Console (GSC) URL Inspection.
2. **Subsistem Content Strategy & Funnel Pipeline (`article-gen`)**
   - Didesain untuk orkestrasi produksi konten terstruktur berbasis **Funnel (TOFU/MOFU/BOFU)**, manajemen bank *keyword*, *grounding* konteks bisnis (RAG Knowledge Base & URL Crawler), 18-Check Weighted SEO Validator V2 dengan *auto-retry loop*, ekspor massal (Markdown/HTML/ZIP/CSV), dan pengiriman ke CMS eksternal via Webhook HMAC-SHA256.

```mermaid
flowchart TB
    subgraph S1["1. Strategi & Pengaturan Konten"]
        F["Funnel Config (TOFU / MOFU / BOFU)\nMin/Max Words & Tone Presets"]
        K["Keyword Bank & Anti-Kanibalisasi\n(Slug, Exact KW, >=80% Token Overlap)"]
        C["Context Grounding\n(Manual / Website Meta / RAG KB / URL Crawl)"]
    end

    subgraph S2["2. Rich Editor & Media Pipeline"]
        E["TipTap Editor\n(StarterKit + Resizable Table + DownloadCard)"]
        L["LaTeX / Formula Engine\n(Unicode Plain + Stacked CSS Fraction)"]
        M["Media Optimizer\n(Magic-Byte Guard + Downscale + Lossy WebP)"]
    end

    subgraph S3["3. Validasi, Keamanan & SEO Gate"]
        SAN["2-Layer HTML Sanitizer\n(Backend bluemonday + Frontend sanitize-html)"]
        SEO1["11-Check Strict Gate (Publish Blocker)"]
        SEO2["18-Check Weighted V2 + Auto-Retry"]
    end

    subgraph S4["4. Penjadwalan & Distribusi Publik"]
        SCH["Drip Scheduler WIB\n(Auto-Continue Slot + Natural Jitter)"]
        WRK["Background Workers\n(Composer 12s -> Publisher 1m -> GSC 4h)"]
        PUB["Public Blog SSR\n(JSON-LD, TOC, Hub-Spoke Links, Sitemap, RSS)"]
        IDX["Instant Indexing\n(WebSub + IndexNow + GSC Indexing API)"]
    end

    F --> E
    K --> E
    C --> E
    E --> SAN
    L --> SAN
    M --> E
    SAN --> SEO1
    SAN --> SEO2
    SEO1 --> SCH
    SCH --> WRK
    WRK --> PUB
    WRK --> IDX
```

---

## 2. Pengaturan Funnel (TOFU / MOFU / BOFU), Tone, Konteks & Anti-Kanibalisasi

### 2.1. Arsitektur Funnel TOFU / MOFU / BOFU

Pengaturan funnel dikelola di `Proyek/backend/internal/service/articlegen/config.go`, `models.go`, migrasi `000359_article_gen_system_configs_seed.up.sql`, `000602_article_gen_customization_and_crawl_ledger.up.sql`, serta UI di `WritingStyleAndWebhookSection.tsx` dan `SettingsAndUsageTab.tsx`.

| Tahap Funnel | Label UI (`FUNNEL_OPTIONS`) | Tujuan Konten | Default `min_words` | Default `max_words` |
| :--- | :--- | :--- | :--- | :--- |
| **`tofu`** | Edukasi & Pengenalan | Menarik pembaca baru lewat tips, panduan dasar, dan jawaban masalah umum. | `800` kata | `0` (tanpa batas atas) |
| **`mofu`** | Perbandingan & Solusi | Membantu audiens membandingkan pendekatan/produk sebelum memilih. | `1.200` kata | `0` (tanpa batas atas) |
| **`bofu`** | Penawaran & Siap Beli | Memberi panduan siap keputusan (*decision-ready*) & langkah aksi/CTA jelas. | `1.500` kata *(di UI superadmin fallback `1000`)* | `0` (tanpa batas atas) |

**Mekanisme Resolusi Target Kata (`composer.go -> resolveWordTargets`):**
1. Prioritas 1: Override per-artikel atau per-batch (`CreateBatchKeywordSpec.MinWords` / `MaxWords` atau `CreateBatchInput.MinWords` / `MaxWords`).
2. Prioritas 2: Konfigurasi tenant/platform `min_words_{funnel}` dan `max_words_{funnel}` dari `system_configs`.
3. Guard konsistensi: Jika `maxWords > 0 && maxWords < minWords`, maka `maxWords` otomatis disamakan dengan `minWords`.
4. Penyimpanan audit: Nilai target dicatat ke kolom `target_min_words` dan `target_max_words` pada tabel `article_gen_articles` (migrasi `000602`).

### 2.2. Hierarki Pengaturan 3-Lapis & Tone Presets

Sistem pengaturan (`ConfigResolver`) menggunakan pola 3 tingkat dengan daftar whitelist `OverridableSettingKeys` (`models.go`):
- **Lapis 1 (Safety Net Defaults):** Nilai default hardcoded di `config.go` jika DB belum terisi.
- **Lapis 2 (Platform Global Config):** Disimpan di tabel `system_configs` (`merchant_id = 00000000-0000-0000-0000-000000000001`). Diatur lewat `/super/article-gen/settings` & `/super/article-gen/prompts` (untuk SaaS) atau modal `/super/blog` (`blog_ai_config.go`, kategori `platform_blog_ai`).
- **Lapis 3 (Tenant / Project / Request Override):** Tenant hanya boleh meng-override kunci yang terdaftar di `OverridableSettingKeys` (seperti `min_words_*`, `max_words_*`, `default_tone`, `brand_name`, `default_category`, `seo_checks_enabled`, `seo_category_weights`, `seo_retry_*`, dan batas-batas SEO).

**Pengaturan Gaya Bahasa & Brand:**
- `tone_presets`: `["profesional", "kasual", "persuasif", "edukatif", "friendly"]`.
- `default_tone` (per tenant atau per project `article_gen_projects.default_tone`).
- `brand_name` & `brand_voice` (di `platform_blog_ai`).
- **Pengaturan Blog CMS (`BlogAiModelSettingsModal` & `blog_ai_config.go`):** Menyimpan `default_word_count` (rentang 350–4.000, default `900`), `default_sector` (`general`, `healthcare`, `retail`, `fnb`, `services`, `agency`), `default_generate_image` (`true`/`false`), serta isolasi konfigurasi model AI (terpisah dari model chatbot WA) dengan dukungan `provider_mode` (`9router` atau `custom` OpenAI-compatible, di mana API key custom dienkripsi saat disimpan).

### 2.3. Manajemen Keyword & Anti-Kanibalisasi Topik

1. **Bank Keyword (`article_gen_keywords`):**
   - Unique index per project (`uq_article_gen_keywords_project_keyword`) mencegah keyword ganda.
   - Mendukung sumber `manual`, `ai_suggested`, dan `imported` (CSV bulk import dengan pencatatan error per baris di `article_gen_import_history`), serta pelacakan `used_count`.
   - Fitur **Suggest Keywords** & **Classify Funnel** (`keyword_engine.go`) otomatis menandai setiap keyword ke `tofu` / `mofu` / `bofu`.
2. **Engine Anti-Duplikat & Anti-Kanibalisasi SEO (`internal/service/blog/scheduler.go -> IsDuplicateOrCannibalTopic`):**
   - Sebelum batch artikel dibuat atau topik disarankan, sistem membandingkan kandidat terhadap hingga 300 artikel yang sudah ada (`ListExistingTopicFingerprints`):
     1. **Cek Slug Identik:** `Slugify(candidateTitle) == existing.Slug`.
     2. **Cek Focus Keyword Identik:** `lower(candidateKeyword) == lower(existing.FocusKeyword)`.
     3. **Cek Overlap Token ≥ 80%:** Menghapus *Indonesian stopwords* (`cara`, `untuk`, `dengan`, `yang`, `pada`, `dari`, `dalam`, `dan`, `atau`, `panduan`, `lengkap`, `terbaik`, `bisnis`, `usaha`, `anda`, `agar`, `lebih`, `tanpa`, `lewat`, `melalui`) dan kata < 3 huruf, lalu menghitung `overlap / min(len(candTokens), len(exTokens)) >= 0.80`. Jika ≥ 80%, topik ditolak untuk mencegah *keyword cannibalization* di Google.

### 2.4. Context Grounding & Website Analyzer

Agar artikel relevan dengan bisnis (tidak generik), sistem menyediakan 2 mekanisme *grounding* (`context_resolver.go` & `website_analyzer.go`):
- **Website Metadata Scanner (`WebsiteAnalyzer.FetchMeta`):** Menggunakan HTTP client berproteksi SSRF (`netguard.SafeHTTPClient`, timeout 10s, batas baca 2MB) untuk memanen `<title>`, `<html lang>`, `meta[name="description"]`, `meta[name="generator"]`, `og:title`, `og:image`, serta hingga 50 heading `h1`–`h3`.
- **Multi-Source Context Resolver (`ResolveContextText`, cap 5.000 karakter):**
  - `none` / `manual`: teks deskripsi perusahaan/produk.
  - `knowledge_base`: membaca dokumen KB pilihan (`default_kb_document_ids`, cap 4.000 karakter) atau melakukan *vector search* RAG top-5.
  - `integration`: membaca konteks katalog/dokumen dari modul integrasi terhubung.
  - `crawl_url`: mengambil halaman web target (SSRF-guarded, cap 12.000 karakter), meringkasnya dengan LLM (maks 250 kata), mencatat audit & biaya ke `article_gen_crawl_logs`, dan opsional menyimpannya permanen ke `kb_documents` untuk *embedding*.

---

## 3. Arsitektur Rich-Text Editor (`TipTapEditor`)

Implementasi utama berada di `Proyek/frontend/src/components/admin/blog/TipTapEditor.tsx` dan sub-direktori `editor/`.

### 3.1. Stack & Konfigurasi Inti Editor

- **Dependensi (`package.json`):** `@tiptap/react` (`^3.31.3`), `@tiptap/starter-kit`, `@tiptap/pm` (ProseMirror), `@tiptap/extension-table`, `table-row`, `table-header`, `table-cell`, `extension-image`, `extension-link`, `extension-code-block`, `extension-placeholder`, `extension-underline`.
- **SSR & React 19 Safety:** `immediatelyRender: false` wajib diaktifkan pada `useEditor()` untuk mencegah *hydration mismatch* di Next.js App Router.
- **Sticky Layout & Sinkronisasi Konten Eksternal:**
  - Toolbar (`EditorToolbar.tsx`) menempel di atas, area konten memakai kontainer gulir independen (`min-h-[420px] max-h-[68vh] overflow-y-auto overflow-x-auto`), dan `WordCountBar` menempel di bawah.
  - Perubahan prop `content` dari luar (misal hasil auto-fill AI atau tombol *Discard*) disinkronkan via `editor.commands.setContent(content, { emitUpdate: false })` tanpa merusak posisi kursor saat user mengetik manual.
- **Proteksi Unsaved Changes (`BlogForm.tsx`):** Menggunakan `useDirtyState(baseline, currentSnapshot)` dan `useUnsavedChangesGuard` agar navigasi tidak sengaja tidak menghilangkan draf artikel.

### 3.2. Mekanisme Tabel Dinamis & Geser Lebar Kolom (*Resizable Table*)

Salah satu detail teknis paling penting di editor ini adalah bagaimana pengguna bisa **menggeser-geser batas kolom tabel langsung secara visual** seperti di Microsoft Word/Notion dan menjaga ukurannya tetap valid hingga halaman publik:

1. **Aktivasi di TipTap (`TipTapEditor.tsx` L93-113):**
   - `Table.configure({ resizable: true })` mengaktifkan plugin resize dari `prosemirror-tables`.
   - Saat kursor masuk ke dalam sel tabel (`editor.isActive("table")`), `EditorToolbar.tsx` memunculkan bar aksi kontekstual: `+Baris` (`addRowAfter`), `+Kolom` (`addColumnAfter`), `-Baris` (`deleteRow`), `-Kolom` (`deleteColumn`), dan Hapus Tabel (`deleteTable`). Jika belum ada tabel, tombol `Tabel` menyisipkan tabel `3x3` dengan header (`insertTable({ rows: 3, cols: 3, withHeaderRow: true })`).
2. **Styling Wajib untuk Decoration Handle (`globals.css` L409-508):**
   - `prosemirror-tables` menyuntikkan elemen dekorasi `<div class="column-resize-handle">` tanpa gaya bawaan. Tanpa CSS berikut, pegangan tidak terlihat dan kolom tidak bisa digeser:
     - `th, td { position: relative; }` -> wajib agar handle `position: absolute` menempel di tepi kanan sel.
     - `.column-resize-handle { position: absolute; right: -2px; top: 0; bottom: -2px; width: 4px; z-index: 20; background-color: rgba(30, 96, 242, 0.45); pointer-events: none; }`
     - `.resize-cursor { cursor: col-resize; }` -> mengubah kursor saat hover di garis batas kolom.
     - `.column-resize-dragging, .selectedCell { background-color: rgba(30, 96, 242, 0.08); }` -> sorotan visual saat drag/seleksi sel.
   - `.tableWrapper { overflow-x: auto; max-width: 100%; }` -> mencegah wrapper bawaan `prosemirror-tables` memotong tabel lebar.
3. **Preservasi Atribut Lebar Kolom di Sanitizer (`sanitizeHtml.ts` L35, L54-57):**
   - `ARTICLE_ALLOWED_TAGS` mengizinkan `colgroup` dan `col`.
   - `ARTICLE_ALLOWED_ATTRIBUTES` mengizinkan `col: ["span", "width", "colwidth"]`, `colgroup: ["span"]`, serta `th`/`td`: `["colspan", "rowspan", "align"]`.
4. **Responsivitas Halaman Publik (`lib/seo/content.ts` L234-239 & `globals.css` L397-425):**
   - Saat dirender di `/blog/[slug]`, `formatArticleContent()` membungkus setiap `<table>...</table>` ke dalam `<div class="table-container">` dengan `overflow-x: auto` dan `-webkit-overflow-scrolling: touch` agar tabel tetap rapi digulir di layar mobile tanpa merusak layout halaman.

### 3.3. Mekanisme LaTeX & Rumus Matematika (Zero-Client-JS / SSR-Safe)

Untuk menampilkan rumus bisnis/matematika (seperti metrik SLA, ROI, konversi, pecahan bertingkat) tanpa memuat library KaTeX/MathJax di client-side pada halaman publik blog, sistem ini memakai **pipeline konversi 2 tahap**:

1. **Tahap Penulisan/Sanitasi Backend (`blog_ai_generator_seo.go` L28-194 & `composer.go` L55-165):**
   - Menangani kasus backslash JSON yang ter-escape salah dari LLM (mis. `\text` menjadi tab + `ext`, `\frac` menjadi form-feed + `rac`).
   - Fungsi `convertLatexExprToPlain` melakukan unwrap berulang makro `\text{}`, `\textbf{}`, `\textrm{}`, `\mathrm{}`, `\mathbf{}`, `\operatorname{}` hingga 8 pass.
   - Mengonversi `\frac{NUM}{DEN}` secara rekursif menjadi `(NUM ÷ DEN)`.
   - Mengganti operator LaTeX (`\times` -> `×`, `\cdot` -> `·`, `\div` -> `÷`, `\leq` -> `≤`, `\geq` -> `≥`, `\neq` -> `≠`, `\approx` -> `≈`, `\pm` -> `±`).
   - Mengonversi blok display (`$$...$$`, `\[...\]`) menjadi Markdown blockquote standar: `> **Rumus:** \`...\`` dan inline (`\(...\)`, `$...$`) menjadi `` `...` `` agar 100% kompatibel dengan editor HTML TipTap.
2. **Tahap Render Visual Frontend (`lib/seo/content.ts` L73-220 & `globals.css` L570-618):**
   - Jika artikel masih menyimpan sintaks LaTeX mentah (`$$...$$`, `\[...\]`, `\(...\)`, `\frac`, `\text{...}`) **atau** blockquote berpola `<blockquote><p><strong>Rumus:</strong> <code>...</code></p></blockquote>`:
     - `renderLatexExpressionToHTML()` mengonversi `\frac{NUM}{DEN}` menjadi HTML pecahan bertingkat sejajar vertikal:
       ```html
       <span class="blog-math-frac">
         <span class="blog-math-num">NUM</span>
         <span class="blog-math-den">DEN</span>
       </span>
       ```
     - Blok display dibungkus dalam `<div class="blog-formula-card">` (flexbox terpusat dengan border, shadow ringan, dan `overflow-x: auto`).
     - Rumus inline dibungkus `<span class="blog-math-inline">`.
     - `upgradeFormulaBlockquotesInHTML()` juga mendeteksi pola `(A ÷ B)` di dalam blockquote rumus dan langsung mengubahnya menjadi `.blog-math-frac` bertingkat.

> **Catatan untuk Project Baru:** Pendekatan ini menghasilkan **0 KB overhead JS** di halaman baca publik dan 100% lolos sanitasi HTML. Namun jika blog baru Anda bersifat sangat matematis/akademis (butuh integral, matriks, sigma, akar bertingkat) dan penulis ingin mengedit rumus secara WYSIWYG di dalam editor, tambahkan node kustom `@tiptap/extension-mathematics` + render KaTeX di sisi server (*build/SSR time*).

### 3.4. Mekanisme Kartu Unduhan (`DownloadCard`) & Tautan Unduhan Inline

Dibangun di `editor/DownloadExtensions.ts`, `editor/DownloadDialog.tsx`, `editor/ImageDialog.tsx` (`LinkDialog`), `globals.css` L1150-1344, dan `file_upload_helper.go`:

1. **Dua Bentuk Komponen Unduhan di Editor:**
   - **Block-level `DownloadCard`** (`Node.create`, `group: "block"`, `atom: true`, `draggable: true`, `selectable: true`):
     - Menghasilkan HTML semantik `<div class="dgb-download-card" data-download="card" data-download-url="..." data-download-title="..." data-download-filename="..." data-download-size="..." data-download-ext="..." data-download-desc="...">`.
     - Di dalamnya berisi `.dgb-download-card__badge` (warna dinamis via attribute selector `[data-download-ext="PDF"]` merah, `XLSX/XLS/CSV/ODS` hijau, `ZIP/RAR/7Z/GZ/TAR` oranye/amber, `PPTX/PPT` jingga), `.dgb-download-card__body` (judul + metadata deskripsi/nama file/ukuran), dan tombol `<a class="dgb-download-card__btn" download="..." target="_blank" rel="noopener noreferrer">Unduh</a>`.
   - **Inline `DownloadableLink`** (`Link.extend`):
     - Menambahkan atribut `download`, `data-download="inline"`, dan `data-download-style="link" | "button"`.
     - Pada CSS publik, mode `"link"` otomatis menambah prefix `↓ ` dan mode `"button"` tampil sebagai tombol pill inline biru.
2. **Alur Upload & Validasi Keamanan File (`file_upload_helper.go`):**
   - Batas ukuran: **25 MB**.
   - **Whitelist ekstensi (`allowedAttachmentExts`):** `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.odt`, `.ods`, `.odp`, `.rtf`, `.csv`, `.txt`, `.md`, `.json`, `.xml`, `.yaml`, `.yml`, `.zip`, `.tar`, `.gz`, `.tgz`, `.7z`, `.rar`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.mp3`, `.mp4`. Ekstensi berbahaya (`.html`, `.svg`, `.js`, `.exe`, `.sh`, `.php`) diblokir total untuk mencegah *stored XSS* dan distribusi malware.
   - **Inspeksi Payload & Magic-Byte 2-Tahap:**
     1. `isDangerousPayload()`: mendeteksi MIME berbahaya (`text/html`, `x-executable`, header ELF/PE/Mach-O) serta mencari tag aktif (`<script`, `<svg`, `<!doctype html`, `<html`, `<iframe`, `<object`, `<embed`) di 4 KB pertama file teks/data.
     2. `hasValidMagicBytes()`: memverifikasi signature biner nyata (mis. `%PDF-` untuk PDF, `PK\x03\x04` untuk ZIP/DOCX/XLSX/PPTX, header PNG/JPG/WEBP/GIF/GZ/7Z/RAR) agar file berbahaya yang di-rename tidak lolos.
   - **URL Unduhan Aman (`buildAttachmentDownloadURL` & `isSafeDownloadUrl`):**
     - Menambahkan query `?download=1&filename=...` pada route `/public-files/*` agar browser memicu `Content-Disposition: attachment`.
     - `isSafeDownloadUrl()` hanya mengizinkan `https:`, `http:`, atau path relatif `/...` (menolak `//...`, `javascript:`, `data:`, `vbscript:`).

### 3.5. Mekanisme Gambar, Paste/Drop, Re-Hosting & Optimasi WebP

1. **Interaksi di Editor (`TipTapEditor.tsx` & `ImageDialog.tsx`):**
   - **Upload langsung (Drag & Drop / File Picker):** Maks 10 MB, mendukung JPG, PNG, WEBP, GIF, HEIC/HEIF. Di sisi klien dilakukan pre-check *magic-byte* (`looksLikeImage` di 16 byte pertama).
   - **Paste dari Clipboard (`handlePaste`):** Jika user menempel screenshot/gambar dari clipboard, gambar **langsung diunggah** via `uploadBlob()` dan disisipkan dengan URL permanen. `blob:` URI dicegah masuk ke konten karena akan dibuang oleh sanitizer server.
   - **Drag-and-Drop ke Posisi Kursor (`handleDrop`):** Menghitung posisi dokumen via `view.posAtCoords({ left, top })` lalu menyisipkan node gambar tepat di lokasi drop.
   - **Tab URL & Data URI:**
     - Jika user menempel `data:image/...`, fungsi `dataUriToFile()` mendekode base64 secara manual menjadi objek `File` tanpa `fetch("data:...")` (karena `fetch` skema `data:` diblokir oleh kebijakan CSP `connect-src`), lalu mengunggahnya ke storage.
     - Mendukung prop opsional `importFromUrl` untuk menyalin gambar eksternal ke storage sendiri agar tidak terblokir CSP `img-src`.
2. **Pipeline Optimasi Gambar Server (`internal/media/optimizer.go`):**
   - **Decompression Bomb Guard:** Menolak gambar > `40_000_000` piksel (40 MP) atau sisi > `12_000` px sebelum full decode.
   - **Alpha Detection & Bilinear Downscale:** Mendeteksi kanal alpha (`hasAlpha`), lalu melakukan downscale proporsional hingga `MaxWidth: 1600`, `MaxHeight: 1600`.
   - **Normalisasi Lossy WebP:** Seluruh gambar (baik opaque maupun transparan) dikodekan ulang menjadi **Lossy WebP** (`libwebp` via CGO, kualitas default `82` atau `86` untuk cover blog), menghemat ~25–35% ukuran dibanding JPEG sambil tetap mendukung transparansi.
3. **Panel Media Cover & OG Image (`BlogMediaPanel.tsx` & `blog_ai_image.go`):**
   - Menyediakan input URL Featured Image, input terpisah OG Image (fallback ke Featured Image), preset screenshot produk siap pakai, serta generator gambar cover 16:9 dengan pipeline: generate gambar -> crop bersih 16:9 (`cropCleanEditorial16x9`, mengambil 88% area tengah-atas untuk membuang pinggiran/tepi) -> optimize WebP max `1600x900` -> upload ke Cloudflare R2 (`/blog/covers/{slug}-{ts}.webp`), dengan *fallback* render PNG `1200x630` terprogram via Go (`renderBrandedBlogCoverPNG`) jika layanan gambar gagal.

### 3.6. Ekspor & Copy Konten (`ArticleEditorDrawer.tsx`, `export.go`, `batch_handler.go`)

- **Single Article:**
  - Salin HTML bersih siap tempel (`articleToHtml`).
  - Salin Teks Bersih tanpa sintaks Markdown/HTML (`articleToPlainText`).
  - Unduh `.md` (dengan `# Title` + body Markdown) atau `.html` (dokumen HTML5 utuh via `ExportHTML` / endpoint `/articles/{id}/export?format=html|markdown`).
- **Batch Export (`ExportBatchZIP` & `ExportExcel`):**
  - Mengunduh seluruh artikel dalam satu batch sebagai arsip `.zip` (`001-{slug}.md` atau `.html`) atau rekap `.csv`.

---

## 4. Keamanan Konten: Two-Layer HTML Sanitization

Sistem menerapkan pertahanan dua lapis (*defense-in-depth*) untuk konten HTML kaya (`rich text`) agar aman dari XSS tanpa merusak elemen tabel/download/formula:

1. **Lapis 1 — Save-Time Sanitization (Backend `internal/service/blog/sanitize.go`):**
   - Menggunakan `bluemonday.UGCPolicy()` sebagai dasar (memblokir `<script>`, `<iframe>`, event handler `onload`/`onclick`/`onerror`).
   - Whitelist tambahan eksplisit:
     - `AllowAttrs("class")` pada `div`, `span`, `a`, `p`, `table`, `thead`, `tbody`, `tr`, `th`, `td`, `img`, `pre`, `code`.
     - `AllowAttrs("target", "rel", "download", "data-download", "data-download-style")` pada `a`.
     - `AllowAttrs("data-download", "data-download-url", "data-download-title", "data-download-filename", "data-download-size", "data-download-ext", "data-download-desc")` pada `div`, `span`, `a`.
2. **Lapis 2 — Render-Time Sanitization (Frontend `src/lib/security/sanitizeHtml.ts`):**
   - Menggunakan `sanitize-html` murni sinkron (menghindari *jsdom circular-init race* pada SSR/RSC Next.js concurrent requests).
   - Tag yang diizinkan (`ARTICLE_ALLOWED_TAGS`): teks semantik, heading `h1`–`h6`, list, `figure`/`figcaption`, `pre`/`code`, `table` lengkap termasuk `colgroup`/`col`/`tfoot`, serta `details`/`summary`.
   - Transformasi keamanan otomatis (`SAFE_DOWNLOAD_TRANSFORM_TAGS`):
     - Pada `<a target="_blank">`, otomatis menyuntikkan `rel="noopener noreferrer"`.
     - Menghapus `data-download-url` jika gagal lolos validasi `isSafeUrlAttr()` (hanya izinkan `http:`, `https:`, atau relative `/...`).
     - `allowProtocolRelative: false` mencegah URL `//evil.com`.

---

## 5. Sistem SEO Komprehensif (On-Page, Technical SEO, Schema & Indexing)

### 5.1. Dual SEO Evaluation Engine

#### A. Blog CMS 11-Point Strict SEO Gate
Dijalankan secara *real-time* di client (`src/lib/seo/analyzer.ts`) dan diverifikasi ulang secara identik di server (`internal/service/blog/seo_analyzer.go`):

| # | Key Indikator | Kriteria Lolos | Keterangan |
| :-: | :--- | :--- | :--- |
| 1 | `focus_keyword_present` | Panjang `focus_keyword` >= 3 karakter | Kata kunci utama target Google |
| 2 | `keyword_in_title` | `title` mengandung `focus_keyword` (case-insensitive) | Wajib untuk relevansi H1 |
| 3 | `keyword_in_meta_title` | `meta_title` mengandung `focus_keyword` | Relevansi judul SERP |
| 4 | `keyword_in_meta_description` | `meta_description` mengandung `focus_keyword` | Bold highlight di Google SERP |
| 5 | `keyword_in_excerpt` | `excerpt` mengandung `focus_keyword` | Relevansi kartu ringkasan |
| 6 | `meta_title_length` | **50 – 60 karakter** | Mencegah pemotongan judul di SERP |
| 7 | `meta_description_length` | **140 – 160 karakter** | Panjang optimal cuplikan SERP |
| 8 | `excerpt_length` | **120 – 250 karakter** | Ringkasan feed & social preview |
| 9 | `content_word_count` | **>= 350 kata** (HTML di-strip dulu) | Menghindari thin content |
| 10 | `has_primary_image` | `image` tidak kosong | Featured image untuk CTR & Discover |
| 11 | `canonical_url_valid` | Valid URI dengan skema `http`/`https` dan `Host != ""` | Mencegah duplikasi konten |

- **Hard-Block Publishing (`BlogForm.tsx` & `BlogService.ValidatePost`):** Saat status diubah ke `published` atau `scheduled`, sistem **memblokir** penyimpanan jika panjang kata < 350, excerpt di luar 120–250 karakter, meta title di luar 50–60 karakter, meta description di luar 140–160 karakter, atau canonical URL tidak valid. Mode `draft` tetap bisa disimpan tanpa memblokir.
- **Skor & Warna:** `(passed / 11) * 100`. `>= 80` hijau (`emerald`), `>= 60` kuning (`amber`), `< 60` merah (`rose`).
- **Auto-Fit Guard (`fitStringWithKeyword` di backend):** Saat AI menghasilkan metadata, server menormalisasi panjang string secara presisi ke rentang 50–60 / 140–160 / 130–230 karakter dan menyisipkan keyword bila terlewat.

#### B. Article-Gen 18-Check Weighted Validator V2 (`seo/validator.go`)
Digunakan untuk audit mendalam kualitas artikel panjang (TOFU/MOFU/BOFU) dengan bobot kategori yang dapat dikustomisasi (`seo_category_weights`):

- **Kategori `keyword` (Bobot default 40%):** `focus_keyword_present`, `keyword_in_title`, `keyword_in_meta_title`, `keyword_in_meta_description`, `keyword_in_excerpt`, `keyword_in_first_paragraph` (dalam `seo_first_paragraph_words` kata pertama, default 100), `keyword_in_h2` (minimal 1 H2 memuat keyword), `keyword_density` (rentang `1.0%` – `3.0%` memakai *word-boundary regex* `\b...\b`).
- **Kategori `meta` (Bobot default 25%):** `meta_title_length`, `meta_description_length`, `excerpt_length`, `slug_contains_keyword`.
- **Kategori `readability` (Bobot default 20%):** `content_word_count` (antara `min_words_{funnel}` hingga `max_words_{funnel}`), `paragraph_length` (setiap paragraf <= `seo_max_sentences_per_paragraph` kalimat, default 4; penghitung kalimat `CountSentences` membersihkan URL, angka desimal `100.000`, dan singkatan Indonesia seperti `Rp.`, `PT.`, `CV.`, `dll.`, `dsb.` agar tidak salah hitung titik).
- **Kategori `structure` (Bobot default 15%):** `heading_hierarchy` (wajib ada H2 sebelum H3), `internal_link_suggestion` (keberadaan pola `[internal_link: ...]`), `no_consecutive_headings` (harus ada isi antar heading), `has_subheadings` (minimal 1 subheading H2+ setiap `300` kata).
- **Toggleable & Auto-Retry:** Tiap cek bisa dimatikan lewat `seo_checks_enabled`. Jika skor < `seo_retry_threshold` (default `60`) atau melebihi `max_words`, `ArticleComposer` menjalankan *retry loop* (`seo_retry_max`) dengan menyuntikkan daftar `suggestions` yang gagal sebagai feedback perbaikan.

### 5.2. Live SERP Preview & Pre-Publish Checklist
- `BlogGoogleSerpPanel.tsx`: Simulasi visual hasil pencarian Google dengan toggle `Desktop` / `Mobile`, menampilkan breadcrumb domain + slug, judul biru `#1a0dab` (`line-clamp-2`), dan snippet deskripsi.
- `BlogChecklistPanel.tsx`: Checklist 10 item kelengkapan pra-publikasi dengan counter progres (`X/10`).
- **Auto-Slug & Auto-Canonical (`BlogForm.tsx`):** Mengubah `title` otomatis membentuk `slug` dan `canonicalUrl` (`{origin}/blog/{slug}`) selama user belum mengedit field tersebut secara manual (`slugTouched` / `canonicalTouched`).

### 5.3. Technical SEO, Schema JSON-LD, & Arsitektur Halaman Publik (`/blog/*`)

1. **Metadata Dinamis (`app/blog/[slug]/page.tsx` & `app/blog/category/[slug]/page.tsx`):**
   - Mengisi `title`, `description`, `keywords`, `alternates.canonical`, `openGraph` (`type: "article"`, `publishedTime`, `modifiedTime`, `authors`, `tags`, image `1200x630`), dan `twitter` (`summary_large_image`).
   - **Canonical & Deduplikasi:** Halaman filter pencarian kategori (`?q=...`) otomatis diberi `robots: { index: false, follow: true }` untuk mencegah index bloat. Pagination kategori (`?page=2`) menyertakan suffix halaman pada title dan `?page=N` pada canonical.
   - **Fuzzy Slug Redirect:** Jika URL `/blog/slug-terpotong` tidak ditemukan exact match, loader mencari kecocokan prefix/substring pada 12 artikel terbaru dan melakukan `307/308 redirect()` ke slug kanonik — menyelamatkan trafik dari link rusak/terpotong.
2. **Structured Data (JSON-LD dengan `safeJsonLd`):**
   - Halaman artikel (`BlogJsonLd.tsx`): Schema `BlogPosting` (`headline`, `description`, `image`, `datePublished`, `dateModified`, `inLanguage: "id-ID"`, `articleSection`, `wordCount`, `author`, `publisher`, `mainEntityOfPage`, `keywords`) + `BreadcrumbList` (Beranda > Blog > Kategori > Artikel).
   - Halaman kategori (`BlogCategoryJsonLd.tsx`): Schema `CollectionPage` dengan `mainEntity: ItemList` berisi daftar artikel di kategori tersebut + `BreadcrumbList`.
3. **Category Landing SEO (`000342_blog_category_seo.up.sql`):**
   - Setiap kategori di `blog_categories` memiliki kolom SEO khusus: `meta_title`, `meta_description`, `canonical_url`, `og_image`.
   - `ListSitemapCategories()` memfilter hanya kategori aktif dengan `posts_count > 0` agar Google tidak mengindeks halaman kategori kosong (*thin content*).
4. **Navigasi Pembaca & Optimasi Payload SSR (`lib/seo/content.ts` & `BlogArticleSidebar.tsx`):**
   - **Auto-TOC & Anchor IDs:** `extractHeadings()` mengekstrak H2/H3 dan `injectHeadingIds()` menyuntikkan `id="..."` ke HTML agar sidebar "Navigasi Cepat" (*sticky*) bisa melakukan smooth scroll.
   - **Reading Time & Payload Stripping:** Estimasi waktu baca (`200` kata/menit). Fungsi `stripPostBodyForListing()` mengosongkan `content` HTML pada list/related posts sambil mempertahankan `seo_checks.word_count`, memangkas ukuran payload HTML SSR/RSC > 70%.
   - **Prev/Next Navigation & Related Posts:** Memprioritaskan 3 artikel dari kategori yang sama, dilengkapi CTA *Conversion Box* di akhir artikel dan sidebar.
5. **Hub-and-Spoke Internal Linking:**
   - **Blog -> Produk/Fitur/Solusi:** `BlogArticleSidebar.tsx` (`resolveHubLinks`) memetakan kata kunci judul/kategori artikel ke 3 tautan fitur/solusi relevan secara kontekstual, plus `internal_links_map` dinamis di `system_configs`.
   - **Docs -> Blog (`lib/seo/docs-blog-map.ts`):** `DOCS_BLOG_MAP` + komponen `DocsRelatedArticles` menutup celah *one-way internal linking*. Hanya merender link ke artikel blog yang sudah berstatus `published` sehingga aman diisi sebelum artikelnya terbit tanpa menghasilkan 404.
6. **Modular Sitemap Index & RSS 2.0 + WebSub (`sitemap-builder.ts`, `rss-builder.ts`):**
   - Sitemap dipecah menjadi 5 child sitemap (`sitemap-pages.xml`, `sitemap-features.xml`, `sitemap-solutions.xml`, `sitemap-blog.xml`, `sitemap-docs.xml`) dengan perhitungan `lastmod` maksimum per kelompok dan cache HTTP `max-age=900, stale-while-revalidate=3600`.
   - `sitemap-blog.xml` mencakup `/blog`, seluruh artikel `published` (limit 500), dan seluruh halaman kategori aktif yang berisi artikel.
   - RSS `/blog/feed.xml` (format RSS 2.0 + `xmlns:atom` + `xmlns:dc`, maks 30 artikel terbaru) menyertakan `<atom:link href="https://pubsubhubbub.appspot.com/" rel="hub" />` untuk *real-time discovery*.

---

## 6. Mekanisme Penjadwalan (Drip Scheduler), Background Worker & Indexing

Implementasi berada di `BulkGenerateScheduleModal.tsx`, `SuperBlogPage` (`super/blog/page.tsx`), `BlogPostsTable.tsx`, `internal/service/blog/scheduler.go`, `instant_indexer.go`, dan `internal/handler/platform/blog_batch_handler.go`.

### 6.1. Alur Perencanaan Jadwal Massal (2-Step Wizard)

1. **Step 1 — Konfigurasi Batch (`BulkGenerateScheduleModal.tsx`):**
   - **Kuantitas:** `5`, `10`, atau `15` artikel per batch (dibatasi maks `15` di backend `CreateBatch` untuk keamanan laju indeks Google).
   - **4 Mode Sumber Topik (`source_mode`):**
     - `ai_mix`: Distribusi topik merata lintas sektor.
     - `sector`: Fokus 1 sektor usaha spesifik.
     - `gsc_keywords`: Mengambil query pencarian nyata dari rollup Google Search Console (`ListOpportunityGSCKeywords`) yang belum memiliki artikel khusus!
     - `manual_list`: Daftar topik manual (1 baris = 1 artikel, maks 15 baris).
   - **Pola Jadwal (`cadence`) & Jam Tayang:**
     - `daily`: Setiap hari.
     - `3x_week`: Senin, Rabu, Jumat.
     - `2x_week`: Selasa, Kamis.
     - Jam tayang berbasis zona waktu **Asia/Jakarta (WIB, `+07:00`)** (default `08:30`) + pilihan target kata (`800` / `1000` / `1300`).
2. **Step 2 — Tinjau & Edit Jadwal Sebelum Commit:**
   - User dapat mengedit judul, mengedit `focus_keyword`, mengubah waktu tayang per artikel lewat input `datetime-local` (dikonversi ke ISO `+07:00`), atau menghapus baris tertentu sebelum antrean dijalankan.

### 6.2. Algoritma Slot Penjadwalan Anti-Bentrok (`ComputeScheduleSlots`)

Logika di `internal/service/blog/scheduler.go` L69–116 memastikan jadwal tayang rapi dan tampak natural:
1. **Auto-Continue (`start_date = "auto"`):**
   - Mengecek `MaxFutureScheduledAt` di database (`MAX(scheduled_at)` pada status `scheduled`/`generating`).
   - Jika sudah ada jadwal masa depan, batch baru otomatis dimulai pada **H+1 setelah jadwal terakhir** — sehingga beberapa batch tidak pernah bertabrakan di tanggal yang sama.
   - Jika belum ada jadwal antre: bila jam tayang hari ini masih **> 15 menit dari sekarang**, slot dimulai hari ini; jika sudah mepet/lewat, dimulai besok.
2. **Cadence Filtering:** Melompati hari yang tidak sesuai `isAllowedCadenceWeekday` (`3x_week` hanya Mon/Wed/Fri; `2x_week` hanya Tue/Thu).
3. **Deterministic Natural Jitter:** Setiap slot ditambah `jitterMin = (len(slots)*7 + 3) % 17` menit (**+0 hingga +16 menit**), sehingga jam tayang menjadi organik (mis. `08:33`, `08:40`, `08:47`) alih-alih seragam `:00` yang mudah terdeteksi sebagai bot.
4. **Canonical URL Lock saat Antre:** Slug unik di-reserve saat `CreateBatch` (`UniqueSlug` + deduplikasi intra-batch) dan dipertahankan hingga artikel selesai ditulis agar URL tidak berubah sebelum tayang.

### 6.3. State Machine & 3 Background Worker Loops

**Status Artikel (`blog_posts.status`, migrasi `000510`):**
`draft` -> `generating` -> `scheduled` -> `published` (atau `failed` dengan `retry_count` & `generation_error` yang bisa di-retry dari UI, serta `archived`).

**3 Loop Worker Asinkron (`StartBackgroundWorkers` di `blog_batch_handler.go`):**
1. **Batch Composer Loop (Channel `wakeBatchCh` instan + Ticker 12 detik):**
   - Langsung bangun saat ada `POST /batches` atau `POST /posts/{id}/retry` (0ms delay), serta melanjutkan item yang tertunda jika server sempat restart.
   - Mengklaim 1 baris `generating` per siklus (`ClaimNextGeneratingPost`), menyusun konten + cover image, mengevaluasi SEO, lalu menandai `scheduled` (atau langsung `published` jika `scheduled_at <= NOW()`).
2. **Scheduled Auto-Publisher Loop (Ticker 1 menit):**
   - Menjalankan `PublishDueScheduledPosts(limit = 5)` untuk memindahkan artikel dengan `status = 'scheduled' AND scheduled_at <= NOW()` menjadi `published`.
   - Langsung memicu ping Sitemap GSC + Google Indexing API + WebSub + IndexNow.
3. **Periodic Google URL Inspection Loop (2 menit pasca-boot, lalu setiap 4 jam):**
   - Memeriksa hingga 15–25 artikel `published` yang berstatus `gsc_index_status IN ('unchecked', 'pending', 'not_indexed')` via Google URL Inspection API, lalu menyimpan hasilnya ke `gsc_index_status`, `gsc_coverage_state`, `gsc_last_crawled_at`, dan `gsc_last_checked_at`.

### 6.4. Instant Indexing Pipeline & Webhook CMS Eksternal

1. **Instant Indexing Multi-Kanal saat Publish (`instant_indexer.go`):**
   - **Google WebSub Hub:** Mengirim HTTP POST form (`hub.mode=publish`, `hub.url={baseURL}/blog/feed.xml`) ke `https://pubsubhubbub.appspot.com/`.
   - **IndexNow API:** Mengirim JSON payload (`host`, `key`, `keyLocation`, `urlList: [postURL, blogIndexURL, blogSitemapURL]`) ke `https://api.indexnow.org/indexnow` (menginformasikan Bing, Yandex, DuckDuckGo, dan ChatGPT Search).
   - **Google Search Console & Indexing API:** Submit ulang `/sitemap-blog.xml` dan notifikasi URL ke Google Indexing API (bila GSC terhubung).
   - **Cooldown & Manual Force:** Guard *in-memory* cooldown `10 menit` per slug (dengan pembersihan map otomatis jika > 1.000 entri). Admin dapat melakukan *bypass cooldown* melalui tombol **"Cek / Kirim"** (`SyncPostGoogleIndex`) di tabel dashboard.
2. **Webhook Pengiriman ke CMS Eksternal (`articlegen` — `webhook_notifier.go`):**
   - Untuk skenario *headless* (push artikel dari generator ke WordPress, Webflow, atau blog kustom):
   - Mengirim `POST` JSON dengan header keamanan **HMAC-SHA256**: `X-DagangBot-Signature: sha256=<hex>`, `X-DagangBot-Timestamp`, dan `X-DagangBot-Event`.
   - Dapat memilih ringkasan saja atau menyertakan konten penuh (`include_webhook_content`: `meta_title`, `meta_description`, `excerpt`, `category`, `tags`, `content_markdown`, `content_html`).
   - Dilindungi SSRF (`netguard.SafeHTTPClient`) dan mekanisme *exponential retry* hingga 3 kali (jeda 2m, 4m, 8m).

---

## 7. Skema Database Inti (Ringkasan Tabel & Indeks Kunci)

Untuk membangun ulang sistem ini di project baru, struktur tabel utama yang perlu direplikasi:

1. **`blog_categories` (`000049`, `000342`):** `id`, `name`, `slug` (unique), `description`, `meta_title`, `meta_description`, `canonical_url`, `og_image`, `is_active`, `sort_order`.
2. **`blog_posts` (`000049`, `000510`):**
   - Konten & relasi: `id`, `batch_id`, `batch_seq`, `title`, `slug` (unique), `category_id`, `category`, `sector`, `target_words`, `tags` (JSONB), `excerpt`, `content`, `image`, `author`, `is_featured`.
   - Status & Jadwal: `status` (`draft | generating | scheduled | published | failed | archived`), `published_at`, `scheduled_at`, `retry_count`, `generation_error`.
   - SEO & GSC Tracking: `meta_title`, `meta_description`, `focus_keyword`, `canonical_url`, `og_image`, `seo_score`, `seo_checks` (JSONB), `views_count`, `last_pinged_at`, `gsc_index_status`, `gsc_coverage_state`, `gsc_last_crawled_at`, `gsc_last_checked_at`.
   - **Partial Indexes Kritis (Hemat CPU):**
     - `idx_blog_posts_published_seo ON (published_at DESC, seo_score DESC) WHERE status = 'published'`
     - `idx_blog_posts_generating_queue ON (created_at ASC, batch_seq ASC) WHERE status = 'generating'`
     - `idx_blog_posts_scheduled_due ON (scheduled_at ASC) WHERE status = 'scheduled'`
     - `idx_blog_posts_gsc_check_queue ON (published_at DESC) WHERE status = 'published' AND gsc_index_status IN ('unchecked', 'pending', 'not_indexed')`
3. **`blog_batches` (`000510`):** `id`, `source_mode`, `sector`, `target_words`, `cadence`, `publish_time_wib`, `start_date`, `total_articles`, `completed_articles`, `failed_articles`, `status`.
4. **Tabel Strategi Funnel & Konteks (jika membuat sistem multi-project/funnel terpisah):**
   - `article_gen_projects` (`website_url`, `website_meta` JSONB, `company_context`, `default_tone`)
   - `article_gen_keywords` (`keyword`, `funnel` `tofu|mofu|bofu`, `source`, `search_volume`, `competition`, `used_count`)
   - `system_configs` (key-value JSONB untuk toggle dinamis aturan SEO, bobot skor, dan panjang kata per funnel).

---

## 8. Panduan Adaptasi & Rekomendasi untuk Project Blog Baru

Jika arsitektur ini dibawa ke **project blog mandiri** (mis. blog personal/brand/niche dengan fokus SEO maksimal), berikut rekomendasi penyederhanaan dan peningkatan (*upgrade*):

1. **Satukan Funnel (`tofu|mofu|bofu`) Langsung ke Tabel `blog_posts`:**
   - Di codebase ini, `tofu/mofu/bofu` berada di modul `article_gen`, sedangkan `blog_posts` menggunakan `sector` & `category`. Di project baru, tambahkan kolom `funnel VARCHAR(10)` (`tofu|mofu|bofu`) langsung di `blog_posts` agar kalender editorial & scheduler bisa menyeimbangkan proporsi konten edukasi (TOFU), komparasi (MOFU), dan konversi (BOFU), sekaligus menyesuaikan *CTA Conversion Box* berdasarkan funnel artikel!
2. **Aktifkan Internal Link Auto-Resolver Sebelum Publish:**
   - Validator V2 di `articlegen` baru mengecek keberadaan placeholder `[internal_link: topik]`. Pada project baru, tambahkan *post-processor* yang otomatis mencocokkan placeholder tersebut (atau keyword tertentu) ke artikel `published` yang paling relevan di database dan menggantinya menjadi tag `<a href="/blog/...">` nyata sebelum artikel tayang.
3. **Pertimbangkan `@tiptap/extension-mathematics` (Opsional) untuk LaTeX:**
   - Jika blog Anda hanya sesekali menulis rumus bisnis (ROI, rasio, diskon), pertahankan pipeline **Unicode + CSS `.blog-math-frac` (0 KB JS)** seperti yang ada di `lib/seo/content.ts`.
   - Jika blog Anda bertema sains/teknik/data-science yang butuh persamaan kompleks (integral, matriks, Sigma), pasang `@tiptap/extension-mathematics` di editor + render `katex.renderToString()` di server saat SSR agar tetap ringan di client.
4. **Upgrade Schema JSON-LD (`FAQPage` + `HowTo`):**
   - Selain `BlogPosting`, `BreadcrumbList`, dan `CollectionPage` yang sudah ada, tambahkan ekstraksi otomatis bagian `## Pertanyaan Umum (FAQ)` menjadi schema `FAQPage` JSON-LD (`FaqJsonLd`) untuk peluang *rich snippets* di Google.
5. **Pertahankan 4 Pilar Utama yang Sudah Teruji di Codebase Ini:**
   - **Simetri Validasi SEO Frontend & Backend** (`analyzer.ts` <-> `seo_analyzer.go`) dengan *hard-block* pada field krusial saat publish.
   - **Sanitasi HTML 2-Lapis** (`bluemonday` saat save + `sanitize-html` sinkron saat render) dengan whitelist khusus untuk `colgroup`/`col`/`colwidth` (tabel geser) dan `data-download*` (kartu unduhan).
   - **Optimasi Gambar ke WebP + Magic-Byte Check** saat upload agar skor Core Web Vitals (LCP) tetap hijau dan aman dari malware.
   - **Drip Scheduler dengan Auto-Continue + Natural Jitter + WebSub/IndexNow** agar konsistensi terbit harian terjaga dan artikel cepat terindeks mesin pencari.

---

## Lampiran: Daftar File Referensi Kunci di Codebase

- **Editor & Media Frontend:**
  - `Proyek/frontend/src/components/admin/blog/TipTapEditor.tsx`
  - `Proyek/frontend/src/components/admin/blog/editor/EditorToolbar.tsx`
  - `Proyek/frontend/src/components/admin/blog/editor/DownloadExtensions.ts`
  - `Proyek/frontend/src/components/admin/blog/editor/DownloadDialog.tsx`
  - `Proyek/frontend/src/components/admin/blog/editor/ImageDialog.tsx`
  - `Proyek/frontend/src/components/admin/blog/editor/WordCountBar.tsx`
  - `Proyek/frontend/src/app/globals.css` (Styling `.blog-article-content`, `.column-resize-handle`, `.blog-formula-card`, `.dgb-download-card`)
- **Form Admin, SEO & SERP Preview:**
  - `Proyek/frontend/src/components/admin/blog/BlogForm.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogSeoSection.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogSeoScorePanel.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogGoogleSerpPanel.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogMediaPanel.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogPublishSettingsPanel.tsx`
  - `Proyek/frontend/src/components/admin/blog/components/BlogChecklistPanel.tsx`
- **Public Blog Rendering, Sanitasi & Technical SEO:**
  - `Proyek/frontend/src/lib/seo/analyzer.ts`
  - `Proyek/frontend/src/lib/seo/content.ts` (LaTeX renderer, TOC, table container, reading time, payload stripping)
  - `Proyek/frontend/src/lib/security/sanitizeHtml.ts`
  - `Proyek/frontend/src/lib/seo/sitemap-builder.ts` & `rss-builder.ts` & `docs-blog-map.ts`
  - `Proyek/frontend/src/app/blog/[slug]/page.tsx` & `components/BlogJsonLd.tsx` & `BlogArticleSidebar.tsx`
  - `Proyek/frontend/src/app/blog/category/[slug]/page.tsx` & `components/blog/BlogCategoryJsonLd.tsx`
- **Funnel (TOFU/MOFU/BOFU), Settings & Export:**
  - `Proyek/backend/internal/service/articlegen/config.go` & `models.go` & `composer.go` & `keyword_engine.go` & `context_resolver.go` & `website_analyzer.go` & `export.go`
  - `Proyek/backend/internal/service/articlegen/seo/validator.go` & `helpers.go`
  - `Proyek/backend/internal/queue/articlegen/webhook_notifier.go`
  - `Proyek/frontend/src/app/app/(dashboard)/article-gen/` (`CreateArticleTab.tsx`, `SettingsAndUsageTab.tsx`, `ArticleEditorDrawer.tsx`, `WritingStyleAndWebhookSection.tsx`, `utils.ts`)
  - `Proyek/frontend/src/app/super/article-gen/settings/page.tsx` & `prompts/page.tsx`
- **Penjadwalan, Upload, Optimasi Gambar & Indexing Backend:**
  - `Proyek/backend/internal/service/blog/scheduler.go` & `seo_analyzer.go` & `sanitize.go` & `instant_indexer.go` & `blog_service.go`
  - `Proyek/backend/internal/handler/platform/blog_batch_handler.go` & `blog_ai_config.go` & `blog_ai_generator_seo.go` & `blog_ai_image.go` & `file_upload_helper.go`
  - `Proyek/backend/internal/media/optimizer.go`
  - `Proyek/frontend/src/app/super/blog/page.tsx` & `BulkGenerateScheduleModal.tsx` & `BlogPostsTable.tsx`
  - `Proyek/backend/migrations/` (`000049`, `000342`, `000357`, `000359`, `000506`, `000510`, `000602`)
