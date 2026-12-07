# Ghiraas API (Laravel 11 + Sanctum)

> **Status: source written, not executed here.** The development machine used to build Ghiraas had no PHP/Composer,
> so this backend has not been run or tested yet. The PWA works fully without it (offline-first, guest mode).
> Run the steps below and `php artisan test` before deploying.

The API adds: accounts, cross-device sync of the activity log, server backups, and the content review workflow
(editor → reviewer → admin) with a publication gate and audit log.

## Install (overlay on a fresh Laravel 11 skeleton)

```bash
composer create-project laravel/laravel ghiraas-api "^11.0"
cd ghiraas-api
php artisan install:api                     # installs Sanctum + routes/api.php
# copy this folder's app/, bootstrap/app.php, database/, routes/, tests/ over the skeleton
cp .env.example .env && php artisan key:generate
touch database/database.sqlite             # or configure pgsql/mysql in .env
php artisan migrate --seed                  # seeds the content library from ../content/*.json
php artisan test
php artisan serve
```

Set `VITE_API_URL` in the frontend (or the server address in the app's Settings → Account) to this API's URL.

## Endpoints (`/api/v1`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `content/bundle` | – | Published/verified/disputed content only |
| GET | `content/version` | – | Current content version |
| GET | `announcements` | – | Current announcements |
| POST | `auth/register`, `auth/login` | – | Returns `{token, user}` |
| POST | `auth/forgot-password`, `auth/reset-password` | – | Password reset |
| GET/POST | `auth/me`, `auth/logout` | token | |
| POST | `sync/events` | token | Push activity batch → `{accepted, duplicates}` (idempotent) |
| GET | `sync/events?after=` | token | Pull events from other devices |
| GET | `me/stats?from&to` | token | Daily statistics derived from the log |
| GET | `me/export` | token | Full data export |
| GET/POST | `me/backups`, `me/backups/{id}` | token | Server backups (5 most recent kept) |
| DELETE | `account` | token + password | Permanent account deletion |
| GET | `admin/queue`, `admin/content/{entity}`, `admin/audit` | editor/reviewer/admin | Review |
| POST | `admin/content/{entity}/{id}/transition` | role-checked | Status change through the publication gate |
| POST/PUT | `admin/content/{entity}[/{id}]` | editor/admin | Create/edit (edits of live content → back to review) |
| PUT | `admin/users/{user}/role` | admin | Role change (audited) |
| POST | `admin/announcements` | admin | Global announcement |

## Commands

`php artisan ghiraas:rebuild-stats [user]` rebuilds `daily_stats` from `activity_logs` (scheduled daily 03:30).
