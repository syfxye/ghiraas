# Database schema

Two stores share one model: **IndexedDB** on the device (Dexie, database `ghiraas`) and **SQL** on the server
(Laravel migrations in `backend/database/migrations`, SQLite locally, PostgreSQL/MySQL in production).

## Device (IndexedDB, `frontend/src/lib/db.ts`)

| Table | Key / indexes | Purpose |
|---|---|---|
| `activity` | `id`, **unique** `idempotencyKey`, `localDate`, `itemId`, `type`, `synced`, `createdAt`, `[itemId+localDate]` | Append-only log — source of truth |
| `sessions` | `id`, `itemId`, `status`, `updatedAt` | Tasbih sessions (count re-derived from the log) |
| `goals` | `id`, `active`, `period` | Personal goals and preset plans |
| `khatmah` | `id`, `createdAt` | Khatmah plans |
| `bookmarks` | `id`, `kind`, `[surah+ayah]` | Quran bookmarks / favourites |
| `favorites` | `id`, **unique** `itemId` | Favourite duas / adhkar |
| `personalDuas` | `id`, `category` | User-written duas (labelled "not from the Sunnah") |
| `items`, `hadiths`, `rules`, `sets`, `books`, `categories` | `id` (+ status indexes) | Content library (seeded, reviewable) |
| `reviews`, `audit` | `id`, `entityId`, `at` | Local review history and audit trail |
| `meta` | `key` | contentVersion, edited ids, last Quran position, announcement |

### `ActivityLog`

| Field | Notes |
|---|---|
| `id` | UUID v4 generated on device |
| `idempotencyKey` | unique; e.g. `${sessionId}:${seq}`, `quran:${nonce}`, `set:${date}:${setId}:${round}`, `undo:${targetId}` |
| `type` | `dhikr` · `quran` · `prayer` · `fast` · `deed` · `set_complete` · `undo` |
| `itemId` | content id (e.g. `subhanallah`, `quran_reading`, `fard_prayers`, `rawatib`) |
| `count` | signed integer; corrections are negative; quran = letters |
| `localDate` | `YYYY-MM-DD` in the user's time zone after applying the day-start hour |
| `period` | `morning` · `day` · `evening` · `night` (configurable hours) |
| `tz` | IANA time zone at the moment of recording |
| `setId`, `sessionId`, `targetId` | adhkar set, tasbih session, voided entry |
| `meta` | e.g. `{entry}` for set items, `{surah, fromAyah, toAyah, ayahs, letters, pages[], planId}` for Quran, `{prayer}` / `{slot}` |
| `synced` | 0/1 |

## Server (SQL)

| Table | Key columns | Notes |
|---|---|---|
| `users` | `role` (user/editor/reviewer/admin), `timezone` | role not mass-assignable |
| `user_settings` | `user_id` unique, `day_start_hour`, `week_start`, `reminders` json | |
| `personal_access_tokens` | Sanctum | |
| `activity_logs` | `user_id`, `client_id` uuid, `idempotency_key`, `type`, `item_id`, `count`, `local_date`, `period`, `tz`, `set_id`, `session_id`, `target_client_id`, `meta` json, `occurred_at` | **unique (`user_id`, `idempotency_key`)**, index (`user_id`, `local_date`) |
| `dhikr_sessions` | uuid, `user_id`, `item_id`, `target`, `target_is_prescribed`, `count`, `status` | |
| `daily_stats` | unique (`user_id`, `local_date`), `stats` json | derived cache, rebuildable |
| `goals`, `khatmah_plans`, `bookmarks`, `favorites`, `personal_duas` | uuid PK, `user_id` FK cascade | |
| `backups` | `user_id`, `payload` (JSON), `size` | 5 most recent kept |
| `books` | `id` | hadith collections and numbering |
| `hadiths` | `id`, `text`, `narrator`, `refs` json, `source_label`, `grade`, `grader`, `disagreement`, `status`, `verification_date`, `reviewed_by` | |
| `dhikr_items` | `id`, `kind`, `title`, `text` / `quran_ref`, `hadith_ids` json, `prescribed_count` json, `review_status`, `scholarly_disagreement` | Quranic text is never stored — only references into Tanzil |
| `virtue_rules` | `id`, `item_id`, `rule_type`, `group_size`, `group_scope`, `threshold`, `reward_type`, `reward_quantity`, `reward_unit`, `hadith_id` FK, `symbol`, `calc_note`, `status` | |
| `adhkar_sets` | `id`, `items` json (ordered) | |
| `categories` | `id` (`item:` / `dua:` / `virtue:` prefix), `group` | |
| `content_reviews` | `entity`, `entity_id`, `from_status`, `to_status`, `reviewer_id`, `note` | review history |
| `content_versions` | `version` unique | bumped on publish/reject |
| `audit_logs` | `actor_id`, `role`, `action`, `entity`, `entity_id`, `before`, `after`, `ip`, `created_at` | append-only |
| `announcements` | `text` ≤200, `starts_at`, `ends_at` | |
| `push_subscriptions` | `endpoint`, `p256dh`, `auth` | for background reminders via Web Push |

## Review statuses

`draft → pending_review → verified → published`, plus `disputed` (shown with the disagreement explained) and `rejected`
(requires a reason). Visible to users: `published`, `verified`, `disputed`.

## Time zones

The device computes `localDate` with the user's IANA zone and day-start hour (e.g. 03:00 so night prayer belongs to
the previous day) and stores the zone with each entry. The server stores `local_date` as sent — it never re-derives the
user's day from UTC.
