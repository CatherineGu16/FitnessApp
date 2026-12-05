# Fitness Rep Tracker — Plan

Mobile-first **web app** (PWA) for logging sets and seeing, at a glance in the gym, what you did last time, your best, and what to start with today. Designed for phone screens first; scales up to a desktop layout from the same code. Installable to the phone home screen ("Add to Home Screen") so it opens full-screen like an app, and works offline.

## Decisions

| Area | Choice |
|---|---|
| Framework | React + TypeScript + Vite |
| App shell | PWA via `vite-plugin-pwa` (offline cache, installable, full-screen) |
| Routing | React Router |
| Styling | Tailwind CSS, mobile-first breakpoints, dark/light themes |
| Local storage | IndexedDB via Dexie (offline-first; source of truth in the browser) |
| Cloud backup/sync | Your own **private GitHub repo** via GitHub REST API (CORS-enabled, called directly from the browser) |
| Auth | GitHub fine-grained Personal Access Token |
| State | Zustand (UI state) + Dexie live queries |
| Charts | Recharts |
| Drag-to-reorder | dnd-kit (touch + mouse) |
| Search | Fuse.js (fuzzy) |
| Tests | Vitest + React Testing Library; Playwright for mobile-viewport smoke tests |
| Hosting | GitHub Pages from this public repo (built by a GitHub Actions workflow); serves app code only, never data |

Node: Vite 5 runs on the installed Node 18; upgrading to Node 22 (`mise use node@22`) lets us use the current Vite.

## Features

### Core (requested)
1. **Exercise library** — seeded with ~60 common exercises; add/edit/delete custom ones.
2. **Two grouping modes** (toggle at top of list):
   - **Body part:** Upper (Chest, Back, Shoulders, Arms), Lower (Quads, Hamstrings, Glutes, Calves), Abs/Core, Full body/Cardio
   - **Movement:** Push, Pull, Legs (Squat/Hinge), Core, Other
   - Each exercise carries both tags, so switching is instant. User can re-tag any exercise.
3. **Editable sorting** — reorder groups (drag), sort within a group by: custom order (drag), A–Z, most recent, most used. Collapsible groups; choices persist.
4. **Search** — always-visible search bar, fuzzy match on name/aliases ("bench" → Bench Press, Incline Bench), searches across all groups.
5. **Quick logging** — tap exercise → reps & weight steppers **prefilled with last set** → one tap "Log set". Edit/delete any set.
6a. **Sessions** — every set is recorded inside a session (one gym visit):
   - **Start session** from the home screen: empty ("Quick session") or from a template.
   - Logging a set with no active session auto-starts one, so it never gets in the way.
   - Active-session bar pinned at the bottom: elapsed time, exercises done, total sets/volume, "Finish".
   - Add any exercise mid-session (search); reorder or remove exercises in the session.
   - Session survives closing the tab/phone lock — reopening resumes it. Sessions idle for 4h+ prompt "Finish or keep going?".
   - **Finish** → summary: duration, exercises, sets, total volume, PRs hit; optional session note. "Save as template" from any session.
   - **History**: sessions listed by date; tap to view/edit sets; delete a session.
   - "Last" / "Start" suggestions use the most recent *session* containing that exercise (all its sets, not just one).
6. **Personal records** — per exercise: most reps (any weight), heaviest weight, best reps at each weight, estimated 1RM (Epley). New PR gets a subtle highlight.
7. **Progressive-overload glance** — every list row shows:
   `Bench Press   Last 135lb × 8   Best 140lb × 8   ▶ Start 135lb × 9`
   "Start" = last top set, +1 rep (or +weight once a rep ceiling like 12 is hit; ceiling editable).

### Added (you selected)
8. **Weight per set** — **lb by default**, toggle to kg in Settings. Weights are stored with their unit and converted for display, so switching never corrupts history. Stepper increments: 5 lb / 2.5 kg (editable). Bodyweight exercises can log reps only (or +added weight).
9. **Workout templates** — e.g. "Push Day": ordered exercise list → start → step through exercises with the same quick-log UI; session saved as history.
10. **Progress charts** — per exercise: top-set weight, reps, est. 1RM over time (4w / 3m / 1y / all).
11. **Favorites / pinning** — star exercises; pinned section at top of the list.
12. **Private GitHub repo sync** — see below.

## Screens

Phone: bottom tab bar. Desktop (≥1024px): left sidebar + two-pane list/detail.

1. **Exercises** — "Start session" button, search, Body part | Movement toggle, pinned section, grouped rows with Last / Best / Start.
2. **Exercise detail** — big "Start with" card, steppers + Log set, this session's sets, PR card, mini chart, history.
3. **Sessions** — active session view, templates list, session history, finish summary.
4. **Progress** — pick an exercise → full chart + PR timeline.
5. **Settings** — grouping/sort defaults, units, rep ceiling, manage exercises & categories, theme, GitHub sync.

UI principles: large touch targets (min 48px, one-handed), dark mode default + light, minimal text, vibration on log (where supported), safe-area insets for iPhone notch, no more than 2 taps from opening the app to logging a set.

## Data model (IndexedDB / Dexie)

- `exercises` — id, name, aliases, bodyPart, subGroup, movement, isBodyweight, isFavorite, sortIndex, isCustom, updatedAt, deleted
- `sets` — id, exerciseId, sessionId, performedAt, reps, weight, unit, updatedAt, deleted
- `sessions` — id, templateId?, startedAt, endedAt? (null = active), exerciseOrder, note, updatedAt, deleted
- `outbox` — id, table, recordId, op (upsert/delete), queuedAt, attempts (pending changes waiting to sync)
- `templates` — id, name, ordered exerciseIds, updatedAt, deleted
- `settings` — grouping mode, sort mode, group order, units, rep ceiling
- PRs are computed (memoized) from `sets`, not stored separately.

All records use UUIDs + `updatedAt` + soft-delete so sync can merge.

## GitHub sync design

- You create a **private** repo (e.g. `fitness-data`). This app's code repo is public and **never** holds workout data or tokens.
- "Login with git key" = **fine-grained PAT** limited to *only* that repo with *Contents: read/write*. (Browsers can't use SSH keys; a PAT is the equivalent. "Sign in with GitHub" via OAuth is a possible later upgrade but needs a small backend for the token exchange.)
- Token handling in the browser (no OS keychain available):
  - Default: kept for the browser session only; re-enter when the session ends.
  - Optional "Remember on this device" checkbox → stored in IndexedDB on that device, with a clear warning.
  - Never written to synced files, exports, logs, or URLs. "Disconnect" wipes it.
  - Strict Content-Security-Policy, no third-party scripts/analytics, to minimize XSS risk to the token.
  - Narrow PAT scope limits damage if leaked to one data repo.
- Data files: `data/exercises.json`, `data/sessions.json`, `data/templates.json`, `data/settings.json`, and `data/sets/YYYY-MM.json` (split by month so every file stays small).
- Sync: pull file + `sha` → merge per record by `updatedAt` (last write wins, tombstones for deletes) → push with `sha`; on conflict, re-pull and retry.
- Triggers: app open, session finished, coming back online, manual "Sync now".

### Offline saving (store locally until connection returns)
- Every entry is written to IndexedDB **first**, instantly — the network is never on the critical path of logging a set.
- Each change is also added to the `outbox`. When online, the outbox is flushed to GitHub in batches; entries are removed only after GitHub confirms the write.
- Connectivity detection: `online`/`offline` events + a real check (GitHub API reachable), since gym Wi-Fi often "connects" without internet.
- Retry with backoff (e.g. 5s → 30s → 2m → 10m) while online but failing; auto-flush on reconnect, app open, and tab focus. Background Sync API used where supported (Android/Chrome); iOS falls back to sync-on-open.
- Status pill in the header: ✓ Synced · ⏳ 12 changes pending · ⚠ Offline — saved on this device · ✕ Sync error (tap for details / retry).
- Works with no GitHub connection at all: the outbox simply holds changes until you connect.
- Data durability: request `navigator.storage.persist()` so the browser won't evict data; prompt to install to home screen (iOS Safari may clear site data for non-installed sites unused for ~7 days). Manual JSON export as a last-resort backup.
- Offline app shell: service worker caches the app so it opens with no signal.
- Setup screen validates the token, confirms the repo is **private** (refuses public repos), and shows last sync time.

## Phases

Status (2026-11-21): phases 0–8 implemented, 52 automated tests passing. Remaining: push to GitHub, enable Pages, and do the usability pass at the gym.

| # | Milestone | Done when |
|---|---|---|
| 0 | Setup: Vite + React + TS, Tailwind, PWA plugin, ESLint/Prettier, Vitest, `.gitignore` | Runs locally; opens on your phone over local network |
| 1 | Data layer (Dexie) + seed library + schema versioning | Unit tests for queries pass |
| 2 | Exercises screen: grouping toggle, sorting/reorder, search, favorites | Can find any exercise in <3s |
| 3 | Logging + PRs + Last/Best/Start rows | Log a set in ≤2 taps; PR/1RM/start-suggestion tests pass |
| 4 | Sessions (start/resume/finish, history, summary) + templates | Run a full "Push Day" session; resumes after closing the tab |
| 5 | Progress charts | Charts render smoothly for 1y of data |
| 6 | Outbox + GitHub private-repo sync | Log sets in airplane mode → reconnect → all synced; phone + desktop converge; merge tests pass |
| 7 | Polish: dark/light, offline install, empty states, accessibility, app icon | Usability pass at the gym |
| 8 | Desktop layout (two-pane) + deploy to static host | Usable in desktop browser; installed on phone |

## Resolved settings

- Default unit: **lb**, toggle to kg in Settings
- Rep ceiling before suggesting more weight: **12** (editable in Settings)
- Body-part groups: **as listed above**, sub-groups collapsible
- Hosting: **GitHub Pages**

## No sessions (2026-11-30)

Sessions, templates, the session timer and the History tab were removed. Every set stands alone; "a workout" is everything logged on one calendar day, so "Last", "Start with", PRs and charts group by day.

- **Exercises (the only screen)** — pinned exercises first, then every exercise you've done, grouped by body area (Chest, Back, Shoulders, Arms, Legs, Abs, Full body / Cardio), most recent first. Rows show Last (with how long ago), Best and ▶ Start. Search over the whole library is pinned in the header, next to a gear that opens Settings.
- **Exercise detail** — opens in a flyout over the list (full screen on phones, a right-hand drawer on wider screens; route `/exercises/:id`, so Back closes it). Last / Best / Start with, steppers + Log set, today's sets, PRs, a full line chart (Top weight / Reps, record days in gold), and history by day with every set editable.
- **Data** — `sessionId` is gone from new sets (older synced sets may still carry it; it's ignored). Dexie v3 drops the `sessionId` index; the old `sessions` / `templates` tables are left on the device, unused, so nothing is destroyed. Sync and backup only cover exercises, sets and settings; `data/sessions.json` and `data/templates.json` in the data repo are ignored, never deleted.

The separate exercise-library tab was removed too, along with its grouping modes (body part / movement), sort modes, drag-to-reorder (dnd-kit) and the Settings group-order control. Custom exercises are still added and edited in Settings.

Navigation was then cut to one screen: the bottom tab bar, the desktop sidebar and the Progress tab (date-range filter, PR timeline) were removed. Charts live only in the exercise flyout, always over all time; Settings opens from the header gear and has a Back button.

The sections above describe the original design and are kept for history; where they mention sessions or templates, this section wins.

## Exercise kinds, add button, area filter (2026-11-30)

- `Exercise.kind` replaces `isBodyweight`: `weight` · `bodyweight` · `assisted` · `time`. Dexie v4 converts old records and adds built-ins introduced since a device was set up (Assisted Pull-Up, Dead Hang); records synced from older versions are normalized on merge (`db/legacy.ts`).
- Sets keep one shape: for `assisted`, `weight` is the assistance (lower is better — the chart axis is flipped); for `time`, `reps` holds seconds and `weight` is 0. Stats compare sets through `load()` so "better" follows the kind.
- Logging inputs come from `SetInputs`: bodyweight shows reps only until "+ Add weight"; timed shows a Seconds stepper (±5s).
- Home header: search, area chips (device-local, remembered), + (new exercise), gear (Settings). Filtering to an area also lists that area's untried exercises.
- Desktop: pointer cursor restored on buttons (Tailwind v4 removed it) and hover states on rows, chips, toggles, steppers and icon buttons.

## Ranked by weight (2026-12-01)

Best, records, PRs and the chart rank by weight: heaviest set wins, more reps breaks a tie (`topSet` is both "Last" within a day and "Best" all time). Free bodyweight (no added weight) ranks by reps, assisted by least assistance, timed by longest hold. Est. 1RM was removed everywhere (best-set ranking, PR toast, records tile, chart option) because it could rank a light high-rep set above a heavier one. The records card leads with Heaviest / Least assist / Most added, then Most reps.

## Weight suggestions (2026-12-01)

"Start with" is a weight recommendation from **every working set** of the last workout (sets at its top load; warm-ups ignored) against the rep range `repCeiling − 4 … repCeiling` (8–12 by default; the Settings stepper is now "Top of rep range"):

| Last workout | Suggestion |
|---|---|
| every set ≥ 12 | one step harder (+weight, or −assistance) × 8 |
| every set ≥ 8 | same load × (weakest + 1) |
| some < 8, best ≥ 8 | same load × 8 |
| best < 8 | one step easier × 8 (never below an empty load) |

Free bodyweight: weakest + 1 rep. Timed: longest + 5s. It's computed from the most recent day before today, so it holds for the whole day and recalculates the next. The first set of the day prefills from it; later sets copy the previous set.


## Exercise library, muscles, splits, past dates (2026-12-02)

**Library (~70 → ~160).** Typical LA Fitness equipment — Life Fitness pin-stack machines, Hammer Strength plate-loaded (Iso-Lateral) machines, cable/functional trainer, Smith machine — plus common free-weight, kettlebell and bodyweight exercises. Machine names match the placards; where a placard name collides with an existing free-weight exercise the machine gets a suffix (e.g. "Lateral Raise Machine"). Combination machines are split into one exercise per movement (Hip Abductor / Hip Adductor, Pectoral Fly / Rear Deltoid, Biceps Curl / Triceps Extension, Abdominal Crunch / Back Extension). Exercises done with or without weight (Lunge, Step-Up, Split Squat, Bulgarian Split Squat) are bodyweight with optional added weight. Existing built-in ids never change, so logged history stays attached even where a name is clarified (Chest Fly → Dumbbell Fly, Machine Chest Press → Chest Press, Back Extension → 45° Back Extension, Hip Abduction → Hip Abductor). Cardio machines are out of scope.

**Muscles.** Each exercise keeps its general group (`subGroup`, e.g. Back) and gains `muscles: { target, secondary }` from a list of ~30 anatomical muscles with common names (e.g. Lat Pulldown → target Latissimus dorsi; also Biceps brachii, Teres major, Rhomboids, Posterior deltoid), and `equipment`. New general group: Adductors (inner thigh) under Legs. The detail flyout shows group, equipment, target and also-works muscles; the editor edits all of them. Search matches muscle names ("lats", "rear delt").

**Splits.** The home filter has a split selector — Body part · Push/Pull/Legs · Upper/Lower · Arnold (Chest+Back / Shoulders+Arms / Legs) — with chips for its groups (each also has Abs and Other/Full body). "All" shows one section per group; a chip shows that group in body-area sections plus its untried exercises. Push/Pull/Legs uses each exercise's movement tag; the others use its general group.

**Past dates.** The logger has a date control (default today) to log sets on an earlier date when importing history. Backdated sets go straight into history and don't trigger PR toasts. A logged set's date isn't editable (that would move it between monthly sync files); delete and re-log instead.

**Upgrade (Dexie v5).** Untouched built-ins are replaced with the new definitions; edited built-ins keep the user's edits and only gain missing muscles/equipment; new built-ins are added. Records synced from older versions get muscles/equipment filled from the built-in list by id.

## Merging custom exercises into the library (2026-12-02)

A custom exercise (e.g. one made before the library had it) can be merged into a library exercise from its edit form, or from Settings → Exercises → Added by you. The picker suggests library exercises matching its name; the confirm step shows how many sets move and warns when the two measure sets differently (e.g. weighted → bodyweight makes the weight "added weight"). Timed ↔ rep-based merges are refused, since a timed set's reps are seconds. `mergeExercise` moves every live set, carries a pin over and soft-deletes the custom exercise with `mergedInto`, in one transaction. `remapMergedSets` runs after each sync pull so sets another device logged to the merged exercise before syncing follow it (chains included).

Also fixed: disconnecting while a sync was in flight let the finishing sync re-save the sync settings and status, reconnecting the device; a pass now drops its results if the connection changed.


## UX audit (2026-12-03)

Audit of the app from a phone-in-the-gym point of view. Checked items are done.

### Priority 1 — friction or risk on every visit
- [x] **Date field.** Logging is for today; "Log for an earlier day" is a quiet link that opens a clearly marked mode (gold outline, "Logging for [date] · Back to today", button "Log set for …"), starting on yesterday.
- [x] **Undo.** Every logged set confirms ("Logged 135 lb × 8 ✓") with Undo; deleting a set is one tap with "Set deleted · Undo". Only the newest Undo is shown, for 6 s.
- [x] **First run.** Before any set is logged, home offers a button per group of the current split to browse.
- [x] **"Not tried yet" A–Z.** (Option for later: machines first, then free weights.)
- [x] Bugs found on the way: deleting a set or an exercise left its sheet open (success check misread a void result).

### Navigation (from feedback)
- [x] **Right-edge swipe reopened a closed exercise.** Closing now replaces the panel's history entry instead of stepping back, so iOS "forward" has nothing to reopen; a left-edge (back) swipe still closes the panel.
- [x] **Swipe between chips on home.** Left = next chip, right = previous, no wrap; only clearly horizontal swipes (≥ 60 px, more than 2× sideways than vertical) away from the screen edges; the list slides in from the chip's side and the chip row keeps the selection in view.

### Priority 2 — unclear or inconsistent
- [x] **"▶ 135 lb × 9" on rows is cryptic.** Now "Next 135 lb × 9".
- [x] **Rows repeat themselves.** Best only shows when it differs from Last.
- [x] **Untried rows say "No sets yet".** They show equipment and target muscle instead (e.g. "Machine · Lats"), using a short gym name per muscle (`MUSCLE_SHORT`).
- [x] **Split filter is easy to miss.** The split dropdown stays put and only the chips beside it scroll. The Push/Pull/Legs "Other" chip is now "Full body".
- [x] **"On this device" pill is ambiguous.** Now "Not backed up", in a muted gold.
- [x] **Inconsistent delete confirmations.** Deleting an exercise no longer uses `confirm()`: one tap, then "Deleted [name] · Undo" (`restoreExercise`).
- [x] **Pinned exercises appear twice.** They're listed only under Pinned; a section holding only pinned exercises is left out.

### Priority 3 — polish and accessibility
- [x] **Small tap targets.** History set chips, "+ Add weight", the chips and the Split dropdown (plus Back to today, Merge, muscle chips, backup buttons and the GitHub setup toggle) are now at least 44 px.
- [x] **Tiny labels.** Uppercase labels ("LAST", "BEST", section headers, stepper labels) use one `label` style: 13 px, in a new `text-label` colour brighter than muted. Record names went from 11 to 12 px.
- [x] **No timer for timed holds.** Timed exercises have an "Enter time | Timer" switch (remembered on the device), and show one or the other. Enter time: a min : sec field (two number-pad boxes, ±5 s; 75 seconds rolls over to 1:15). Timer: a big m:ss clock, with Start timer in the pinned footer, then Cancel / Stop & log, which logs the seconds held. The switch is locked while the clock runs, and the screen is kept awake (Wake Lock, where supported). Logging for an earlier day is always typed in. Every hold time now reads min:sec ("0:45", not "45s").
- [x] **Closing the exercise panel is a reach.** Swipe right anywhere on the panel to close it (same rules as the chip swipe; swipes inside an edit sheet opened from it don't count).
- [x] **Zoom is disabled** (by request). Kept; the larger labels and targets above offset most of the cost.

### From feedback
- [x] **Sync status is a dot** in the header: green when everything is backed up, red otherwise (changes pending, saving — pulsing — offline, error, or no backup set up). Its label and tooltip carry the words; tapping still opens sync settings.

## Workouts by time, Recents, search (2026-12-04)

**Workouts.** A workout is no longer a calendar day: sets less than an hour apart, across every exercise, are one workout (`workoutStarts`, `WORKOUT_GAP`). A session past midnight stays one workout; a morning and an evening session are two. The workout in progress ends an hour after its last set and becomes "Last". "Last", "Start with", the prefill, "This workout" (was "Today"), the chart (one point per workout) and history (one row per workout) all use it. Dates still run midnight to midnight, and times show on the 24-hour clock ("18:42") in history and on Recents.

**Recents.** The home "All" chip is now "Recents": every exercise you've done, most recently done first, under the workout it was last done in (date on the left, 24-hour start time on the right).

**Split in Settings.** The split dropdown moved from the home header to Settings → Home list → Workout split; home shows only its chips.

**Search.** Results float over the list (they no longer push it down), and the field has a ✕ (Escape clears it too). Order: name matches (every word typed starts a word of the name; plurals match, so "triceps" finds "Tricep", but "lats" doesn't find "Lateral"), then other matches (an alias like "ohp", or a target muscle), then exercises that only work the muscle secondarily ("Also works it"). Within each group, done before first, then A–Z. Fuzzy matching is only a fallback for typos ("pulup").

**Time entry.** Timed sets use one m:ss field that fills from the right, like a timer app (type 1, 3, 0 → 1:30; backspace drops the last digit; 0:90 becomes 1:30 when you leave the field), with ±5 s buttons.

**Log button.** Moved from the pinned bottom bar to right under the steppers in the logging card, and it names the set it will log ("Log 135 lb × 8", "Log 1:05", "… for Yesterday"). The hold timer's Start / Stop & log sit in the same place.

## Equipment variations (2026-12-04)

Where a movement comes in several kinds of equipment, each version leads with its equipment, and the barbell classic keeps the usual name: Cable / Dumbbell / EZ-Bar Overhead Triceps Extension and Machine Triceps Extension; Dumbbell / Cable Triceps Kickback; Skull Crusher and Dumbbell Skull Crusher; Preacher Curl and Dumbbell / Machine Preacher Curl; Dumbbell / Cable Hammer Curl; Machine Biceps Curl; Dumbbell / Machine / Cable Lateral Raise; Dumbbell / Cable Front Raise; Dumbbell / Machine / Cable Rear Delt Fly; Upright Row and Cable Upright Row; Machine Chest Press, Incline Chest Press, Shoulder Press, Pullover, Seated Row, Back Extension, Calf Raise, Crunch; Cable Seated Row, Cable Single-Arm Row; Dumbbell Romanian Deadlift. "Triceps" is spelled one way. Old and placard names stay as aliases, so search still finds them. Renamed exercises keep their ids, so logged sets stay attached. New: Cable Front Raise, Cable Upright Row, Cable Hammer Curl, Dumbbell and Machine Preacher Curl, EZ-Bar Overhead Triceps Extension, Dumbbell Skull Crusher, Cable Triceps Kickback.

Upgrade (Dexie v6, same rule as v5): untouched built-ins take the new names, edited ones keep the user's version, new ones are added. Sync can't revert a rename: when the dates tie, the device keeps its own copy.

## Drawer and desktop panel (2026-12-04)

- **Phones and tablets:** an exercise opens as a drawer sliding up from the bottom (380 ms, iOS's sheet curve, the list dimming behind it), leaving a sliver of the list visible above. It slides away on close (✕, Escape, tapping the dimmed list) instead of vanishing. Drag it down to close (a quarter of its height, 80–140 px; a shorter drag settles back), or flick it (50 px or more, quickly). Drags from the grab handle or title bar work at any scroll position; elsewhere, once scrolled to the top. This replaces swipe-right-to-close. The ✕ sits top right, after Pin and Edit, as on iOS sheets.
- **Desktop (≥ 1024 px):** no modal. The list is the left column (28–32 rem) and the right side is the exercise panel: "No exercise open" until you pick one, then the exercise (fading in), with its row highlighted in the list. No ✕ on desktop: the panel is always there; pick another exercise from the list.
- **Panel grid:** the exercise lays itself out by the width it gets (container query), keeping the one-column order: one column in the phone drawer; from 48 rem two columns (Last / Best / Start with, logger and this workout | records, chart and history); from 72 rem three (logging | records and chart | history).
