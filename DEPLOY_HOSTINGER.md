# Hostinger Shared Hosting Deployment Guide (`anggimaulana.my.id`)

> **Clean Shared-Hosting Isolation Architecture**  
> Seluruh source code Laravel (`.env`, `app/`, `vendor/`, `storage/`) ditempatkan di luar webroot `public_html` sehingga 100% mustahil diakses dari browser.

## 1. Struktur Folder di Server Hostinger

```text
~/domains/anggimaulana.my.id/
├── backup_v1_html/          # Backup aman portofolio HTML/JS/CSS lama
├── portfolio-v2/            # Source code Laravel 13 (di luar webroot)
│   ├── app/
│   ├── bootstrap/
│   ├── config/
│   ├── database/
│   ├── resources/
│   ├── routes/
│   ├── storage/
│   ├── vendor/
│   └── .env                 # APP_DEBUG=false, DB MariaDB 11.8, ADMIN_PREFIX=platform
└── public_html/             # HANYA file publik (index.php, .htaccess, build/, storage symlink)
```

## 2. Langkah Cutover Aman (Zero-Leak)

1. **Backup Portofolio Lama**:
   ```bash
   cp -r ~/domains/anggimaulana.my.id/public_html ~/domains/anggimaulana.my.id/backup_v1_html
   ```
2. **Upload / Git Pull ke `~/domains/anggimaulana.my.id/portfolio-v2`** dan build frontend:
   ```bash
   cd ~/domains/anggimaulana.my.id/portfolio-v2
   composer install --no-dev --optimize-autoloader
   export PATH=$PATH:$HOME/.nvm/versions/node/v20.19.4/bin
   npm ci && npm run build
   ```
3. **Konfigurasi `.env` Produksi**:
   - `APP_ENV=production`
   - `APP_DEBUG=false`
   - `APP_URL=https://anggimaulana.my.id`
   - `ADMIN_PREFIX=platform` *(dapat diganti ke prefix rahasia lain)*
   - `DB_CONNECTION=mariadb` (Hostinger MariaDB 11.8 credentials)
4. **Migrasi & Seed Data Awal**:
   ```bash
   php artisan migrate --force
   php artisan db:seed --class=LegacyPortfolioSeeder --force
   php artisan config:cache && php artisan route:cache && php artisan view:cache
   ```
5. **Bridge `public_html/index.php`**:
   Salin isi `portfolio-v2/public/` ke `public_html/` lalu arahkan `require` di `public_html/index.php` ke `../portfolio-v2/vendor/autoload.php` dan `../portfolio-v2/bootstrap/app.php`, serta buat symlink `public_html/storage -> ../portfolio-v2/storage/app/public`.
6. **Hostinger Cronjob (1-Menit)**:
   Tambahkan di hPanel → Advanced → Cron Jobs:
   ```bash
   * * * * * /usr/bin/php /home/u807250198/domains/anggimaulana.my.id/portfolio-v2/artisan schedule:run >> /dev/null 2>&1
   ```
7. **Konfigurasi Integrasi via Dynamic Settings Hub**:
   Masuk ke `https://anggimaulana.my.id/platform/login`, buka **Dynamic Settings Hub**, masukkan kredensial Cloudflare R2, SMTP, Webhook, Turnstile, Giscus, Vector DB, dan API Key Pool (Embedding + LLM), lalu klik tombol **Test Connection** di tiap tab untuk memverifikasi status & latensi secara real-time.
