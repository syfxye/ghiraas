# Architecture

## Principles

1. **The activity log is the single source of truth.** Every statistic, garden element, report and goal is a pure function
   of the append-only log. Nothing derived is stored authoritatively, so everything can be rebuilt.
2. **Offline-first.** All writes go to IndexedDB first; the network is optional.
3. **Idempotency everywhere.** Every log entry has a unique `idempotencyKey`; repeated writes (retries, double clicks,
   two tabs recovering the same batch, sync replays) are no-ops.
4. **Content is data, reviewed before use.** Adhkar, hadith and virtue rules live in the database with a review status;
   only `published`, `verified` and `disputed` rows reach users.
5. **No invented rewards.** The Virtue Engine maps counts to what a cited text says, per reward type, and never sums
   different kinds of reward into one number.

## Frontend (`frontend/src`)

```
lib/            pure logic (no React)
  db.ts           Dexie schema (IndexedDB "ghiraas")
  activity.ts     recordActivity / voidActivity / effectiveLogs (idempotent, append-only)
  time.ts         time zone, configurable day-start hour, periods, week start, Hijri helpers
  virtue-engine.ts rule evaluation (per_recitation, per_group, thresholds, conditional, qualitative, no_numeric)
  stats.ts        daily aggregation, totals, streak, goals
  garden.ts       log → symbolic garden model (deterministic layout, render caps)
  quran.ts        Tanzil parser, page/juz index, search, range stats
  letters.ts      letter counting method (documented)
  content.ts      seeding content from /content/*.json, visibility rules
  publication.ts  publication gate + role transitions (mirrored in Laravel)
  sync.ts         batched push to /api/v1/sync/events
  backup.ts       local backup / restore / wipe
  reminders.ts    calm local notifications through the service worker
hooks/data.ts   live queries (dexie-react-hooks) → useToday, useContent, useLogs, useDaily
store/settings  Zustand (persisted): theme, effects, day config, reminders, account
features/*      one folder per screen, lazy-loaded routes
components/     UI kit (Radix primitives + cva) and Islamic components (HadithCard, QuranText, Disclaimer…)
```

### Write path of a tasbih tap

```
pointerdown → useCounter.tap()
  → UI count +1 immediately
  → batch mirrored synchronously to localStorage (sessionId + seq)
  → flush after 1.2 s idle / every 33 taps / on pagehide
      → recordActivity({ idempotencyKey: `${sessionId}:${seq}` })   (IndexedDB)
      → only then the localStorage mirror of that batch is removed
  → on next load: recoverPendingTaps() replays any mirrored batch with the same key (no loss, no duplicates)
  → the session's count is re-derived from the log
```

Undo removes a pending tap if the batch has not been flushed; otherwise it appends a `-1` correction entry.
Undoing a whole entry (adhkar sets, prayers, the record page) appends an `undo` entry referencing it.

### Read path

`useLogs()` → `effectiveLogs()` (drops undo entries and the entries they void) → `computeDaily()` → dashboards,
reports, goals, garden. Live queries re-render automatically after every write, so the dashboard is always current.

### Virtue Engine

Rules (`content/virtue_rules.json`) are loaded into IndexedDB and are editable/reviewable. `evaluateRule()` returns
`{ totalCount, completions, units, todayRemainder, … }`; `units` is `null` for qualitative/conditional rules (no number is
ever invented). `unitsByRewardType()` keys hasanat per item so different texts are never added together.
Example: «قل هو الله أحد» ×10 in one day → one group (`per_group`, size 10, scope day); 9 → no group; 20 → two.

### Garden

`buildGarden(logs, rules)` → layers `tree | palm | house | pavilion | gem` with counts and timelines (for "which day").
Above a display cap each drawn element represents several records (`renderPlan`) and the UI says so.
3D: React Three Fiber, `InstancedMesh` for vegetation and gems, Drei `<Detailed>` LOD for buildings, `AdaptiveDpr`,
lazy-loaded; an error boundary and `shouldUse3D()` (WebGL check, low-end device, reduced motion, user preference) fall back to
an SVG 2D garden.

### PWA

`vite-plugin-pwa` (Workbox, `autoUpdate`) precaches the app shell, content JSON and the Quran text/meta/tafsir; recitation audio
is runtime-cached. `public/sw-notify.js` handles notification clicks and Web Push.

## Backend (`backend/`, Laravel 11 + Sanctum)

Token auth; `POST /api/v1/sync/events` inserts events with a unique `(user_id, idempotency_key)` and answers
`{accepted, duplicates}`; the client marks both as synced. `ContentPublicationGate` and the role transition table are
identical to `frontend/src/lib/publication.ts`. Every content/role change writes `audit_logs`. `ghiraas:rebuild-stats`
recomputes `daily_stats` from `activity_logs`.

## Security & privacy

- Records are private by default and stay on the device unless the user creates an account.
- No leaderboards, no public profiles, no tracking or ads.
- Role is never mass-assignable; admin routes are role-gated server-side; the in-app role switch exists only in dev builds.
- Account deletion requires the password and cascades to all user rows.
- Shared report summaries omit the user's name by default.
