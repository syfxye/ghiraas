# Test report — 2026-12-07

## Summary

| Suite | Tool | Result |
|---|---|---|
| Unit / integration (frontend logic on fake IndexedDB) | Vitest 3 | **47 / 47 passed** |
| End-to-end (desktop + mobile) | Playwright 1.65 on local Google Chrome | **18 / 18 passed** |
| Type check | `tsc -b` (strict) | **0 errors** |
| Production build | `vite build` + Workbox | **passes** (97 precached entries) |
| Content validation | `node scripts/build-content.mjs` | **passes** (106 hadith, 125 items, 38 rules, 9 sets) |
| Manual browser check | Claude desktop browser pane | done — see below |
| Backend feature tests | PHPUnit (`backend/tests/Feature`) | **written, not run** — no PHP on the build machine |

Commands: `npm test`, `npm run e2e` (in `frontend/`), `php artisan test` (in the backend once installed).

## Required scenarios → evidence

| Requirement | Test |
|---|---|
| Each tap recorded exactly once | e2e `every tap is recorded once…`; unit `idempotent recordActivity` |
| Undo works | e2e (−1 correction persisted); unit `undo voids…`, `goals… undo lowers it` |
| Dashboard updates live | e2e `dashboard updates from the record` |
| Data survives reload / closing the tab | e2e reload check; unit `Tap recovery after the page closes mid-write` |
| Groups computed correctly (Ikhlas 9→0, 10→1, 20→2, per day) | unit `Virtue Engine › per group…` |
| Sync never duplicates | unit `sync idempotency after a dropped connection`; PHPUnit `test_replaying_a_batch_never_duplicates` (not run) |
| Offline | e2e `works offline` (desktop + mobile) |
| Day rollover / time zones / day-start hour | unit `time zone and day start`, `midnight split`, `week and month boundaries` |
| Report calculations / export | unit `computeDaily`, `totals`, `CSV has a BOM…` |
| Quran position saved; no double counting | e2e `Quran reading is logged only after confirmation…`; unit `reading session confirmed twice…`, `pages read twice…` |
| Garden matches the record | unit `garden matches the record`; manual: 4 tasbih → 4 trees |
| RTL, mobile, desktop | e2e `RTL Arabic document…`, `no horizontal overflow on any main page` (both projects) |
| Permissions / admin | e2e `admin panel is closed to ordinary users`; unit role transitions; PHPUnit `test_roles_and_audit` (not run) |
| Content review; unverified content never published | unit `a weak hadith can never be verified or published`, `pending content hidden`, `editor changing published text sends it back to review`, `rejection requires a reason` |
| No summing of reward types; no number for either/or texts | unit `never sums different reward types together`, `an either/or text… never turned into a number` |

## Bugs found and fixed during testing

1. **Taps could be lost when the tab was closed or reloaded within ~1 s of the last tap.** The localStorage safety copy was
   cleared *before* the IndexedDB write committed. Fixed: each batch is kept (keyed by session + sequence) until the write
   commits, recovery replays it with the same idempotency key, and the session count is re-derived from the log.
   Reproduced manually (3 taps → reload → 0) and verified after the fix (3 taps → reload → 3, exactly one entry).
2. **Horizontal overflow on phones** (page 406 px wide on a 375 px screen): grid children took their content's min width.
   Fixed globally (`.grid > * { min-width: 0 }`); now covered by an e2e test on every main page.
3. **Non-UUID client ids outside secure contexts** would be rejected by the server's UUID validation. Fixed with an RFC 4122
   v4 fallback; unit tested.
4. **Sharia accuracy:** «سبحان الله» ×100 displayed "1000 hasanat", but the text is «ألف حسنة أو يُحطّ عنه ألف خطيئة»
   (either/or). The rule is now qualitative — the text is quoted, no number is shown.
5. Earlier phases: basmala prefix in Tanzil inflating letter counts (fixed in the parser), once-a-day adhkar sets resetting after
   completion (fixed), Quran dua text validation by consonantal skeleton.

## Manual verification (browser pane, dev server)

- Dashboard, tasbih, garden (3D renders; trees equal logged tasbih), adhkar, Quran index/reader, duas, virtues, wird, record,
  reports, settings and admin pages: no console errors.
- Tasbih: 3 clicks + 2 Space presses → one batched entry of 5; `Z` → −1 correction; reload resumes at 4.
- Quran: select 18:1–10 → confirmation dialog shows 10 ayahs, 2 pages, 422 letters (estimate) and the cited hadith with grade;
  confirmed → record page shows 10 ayahs / 2 pages.
- Mobile (375×812) dark mode: layout fits, bottom navigation, admin queue shows 15 hidden items for a reviewer.

## Not covered / known limits

- Backend never executed (no PHP). Run `php artisan test` before deploying.
- Service-worker offline *reload* is not tested in e2e (the dev server has no service worker); offline writes are tested.
- Recitation audio depends on `cdn.islamic.network` and needs a connection.
- Background reminders while the app is fully closed need Web Push from the backend (endpoint table exists; sender not implemented).
- Hadith content still needs a human scholar's sign-off (see ISLAMIC_CONTENT_VERIFICATION.md).
