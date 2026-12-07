# Deployment guide

## 1. Frontend (static PWA)

```bash
cd frontend
npm ci
VITE_API_URL=https://api.example.com npm run build     # VITE_API_URL optional — omit for a local-only app
# deploy frontend/dist/ to any static host (Nginx, Netlify, Cloudflare Pages, S3+CloudFront…)
```

Requirements for the host:

- **HTTPS** (service workers, notifications, `crypto.randomUUID` and wake lock require a secure context).
- **SPA fallback**: unknown paths → `/index.html` (e.g. Nginx `try_files $uri /index.html;`).
- Cache headers: `sw.js` and `index.html` → `no-cache`; `/assets/*` → `max-age=31536000, immutable`.
- Content-Security-Policy suggestion:
  `default-src 'self'; img-src 'self' data:; media-src 'self' https://cdn.islamic.network; connect-src 'self' https://api.example.com https://cdn.islamic.network; style-src 'self' 'unsafe-inline'; font-src 'self'`.

The first visit downloads the content library (~0.5 MB) and the Quran text, Tafsir and metadata (~7 MB total precache);
afterwards the app runs offline. A new deployment updates automatically (`registerType: autoUpdate`).

### Updating content

Edit `scripts/content/*.mjs`, then `node scripts/build-content.mjs` (validates and fails on problems), bump is automatic
via `contentVersion`; rebuild and redeploy. Devices re-seed on next launch while keeping rows edited in the local admin panel.

## 2. Backend (Laravel 11) — not yet executed, test first

```bash
composer create-project laravel/laravel ghiraas-api "^11.0" && cd ghiraas-api
php artisan install:api
# overlay backend/app, backend/bootstrap/app.php, backend/database, backend/routes, backend/tests
cp ../backend/.env.example .env && php artisan key:generate
# configure DB_* (PostgreSQL recommended), MAIL_*, FRONTEND_URL, SANCTUM_STATEFUL_DOMAINS
php artisan migrate --force
GHIRAAS_CONTENT_DIR=/path/to/content php artisan db:seed --force    # content + optional first admin
php artisan test
```

Production checklist:

- PHP 8.2+, `APP_DEBUG=false`, HTTPS only, `config/cors.php` allows only the PWA origin.
- Queue worker for password-reset mail (`php artisan queue:work`) and the scheduler (`* * * * * php artisan schedule:run`)
  which runs `ghiraas:rebuild-stats` daily.
- Rate limits are set on auth (10/min) and sync (120/min) routes.
- Create reviewers: `PUT /api/v1/admin/users/{id}/role` as admin (audited). Roles are never assignable at registration.
- Backups: database dumps daily; `audit_logs` and `activity_logs` are append-only — do not prune `activity_logs`.

## 3. Optional: background reminders (Web Push)

In-app reminders work while the PWA is open or installed. To deliver them when it is fully closed:

1. Generate VAPID keys (`npx web-push generate-vapid-keys`), store the private key on the server only.
2. Add a subscribe endpoint that stores `PushSubscription` in `push_subscriptions` (table already migrated).
3. Send pushes from a scheduled job (e.g. `minishlink/web-push`); `frontend/public/sw-notify.js` already displays them
   silently and RTL and opens the reminder's link.

## 4. Pre-launch sharia checklist

- [ ] A qualified reviewer has approved every published hadith in the admin panel (see ISLAMIC_CONTENT_VERIFICATION.md).
- [ ] The 8 pending hadith are either verified or remain hidden.
- [ ] The disclaimer appears on dashboard, tasbih, record, reports and evidence dialogs.
- [ ] No music/instrument audio; recitation only.
