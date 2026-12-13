# portofolio-v2

Full-stack AI/ML & Software Engineering Portfolio CMS built with **Laravel 13**, **Inertia.js**, **React 19**, **TypeScript**, **Tailwind CSS**, and **Vite 8**.

## Key Capabilities

- **Public Portfolio & Career Journey**: Home insights telemetry, filterable Projects case studies, Experience, Education, Certifications, Verified Tech Stack, Live ATS & PDF Resume, FAQ, and Contact with Turnstile protection.
- **Blog & Technical SEO Engine**: Bilingual (`EN`/`ID`) TipTap article editor, 18-check weighted SEO v2 analyzer, internal link resolver, multi-item article references & JSON-LD (`BlogPosting`, `FAQPage`, `BreadcrumbList`), dynamic OG card generator, RSS 2.0 + WebSub Hub, IndexNow, and partitioned XML sitemaps.
- **Automated Blog Batch & Drip Scheduler**: Multi-topic batch generator, anti-cannibalization checks, WIB-to-UTC drip scheduler, and automated GSC URL inspection tracking.
- **Hybrid RAG Chatbot & Multi-Key Failover Pool**: Hybrid vector/BM25 retrieval knowledge base, SSE streaming assistant, prompt injection/code-request guardrails, and encrypted AES-256 multi-provider API key failover (`OpenAI`, `OpenRouter`, `Groq`, `Gemini`, `DeepSeek`, custom OpenAI-compatible).
- **Hardened Stealth Admin Console**: Non-disclosed admin prefix (`/platform/*`), 2FA TOTP & recovery codes, account lockout & rate limiting, anti-SSRF validator, strict CSP nonces, and comprehensive OWASP security test coverage.

## Local Development

```bash
composer install
npm install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
npm run dev
php artisan serve
```

## Verification

```bash
npx tsc --noEmit
npm run build
php artisan test
```
