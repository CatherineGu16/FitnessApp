# Rep Tracker

A mobile-first web app for the gym: log sets, see your last, best, and what to start with today, and track progress over time. It works offline, can be installed to your phone's home screen, and can back up to a private GitHub repo you own.

See [PLAN.md](PLAN.md) for the full design.

## Features

- **Every row shows** `Last 135 lb × 8 · Best 140 lb × 8 · ▶ 135 lb × 9`. ▶ is today's suggestion, from every working set of your last workout against an 8–12 rep range: all sets hit 12 → one weight step up at 8 reps; all hit 8 → same weight, one more rep than your weakest set; only some hit 8 → same weight, aim for 8; none did → one step down. It stays fixed for the day and prefills your first set.
- **Logging** uses big +/- steppers that are prefilled for you, so recording a set takes one tap. A PR toast and a vibration fire when you beat a record.
- **One screen lists every exercise you've done, grouped by body part**, with pinned favorites first and fuzzy search over the whole library pinned at the top (searching "rdl" finds Romanian Deadlift). There are no sessions or timers: each set stands on its own, and everything logged on one day counts as that day's workout.
- **Tap an exercise** to open its details in a flyout: log sets and see a line chart of your progress (top weight or reps, with record days highlighted) plus your full history.
- **Four kinds of exercise**: weighted (weight × reps), bodyweight (reps; "+ Add weight" for weighted variations), assisted (assistance × reps, where less assistance counts as progress, e.g. Assisted Pull-Up vs. Pull-Up), and timed holds (seconds, e.g. Dead Hang). Records, suggestions and charts follow each kind's rules.
- **Best and records are ranked by weight** (heaviest wins, more reps breaks a tie); free bodyweight ranks by reps, assisted by least assistance, timed by longest hold.
- **~160 built-in exercises** covering typical LA Fitness equipment (Life Fitness pin-stack machines, Hammer Strength Iso-Lateral plate-loaded machines, cable stations, Smith machine) plus free-weight, kettlebell and bodyweight moves. Machines use their placard names, and combination machines (e.g. Hip Abductor / Hip Adductor) are separate exercises.
- **Muscles:** every exercise has a general group (e.g. Back) plus its specific target and also-works muscles (e.g. Lat Pulldown → Latissimus dorsi; also biceps, teres major, rhomboids, rear delts) and its equipment, all shown in its details and editable. Search matches muscle names too ("lats", "rear delt").
- **+ in the header** adds a new exercise to the library. The **split selector** — Body part, Push / Pull / Legs, Upper / Lower, Arnold — and its chips narrow the page to one training day, including that day's exercises you haven't tried yet.
- **Merging:** an exercise you added yourself (say, before the library had it) can be merged into its library equivalent from its edit form (or Settings → Exercises → Added by you). Its sets move over, a pin carries over, and it's removed; sets another device logged to it are moved when they sync.
- **Past dates:** pick a date in the logger to import sets you recorded elsewhere; they go straight into history.
- **No tab bar** — Settings (units, theme, custom exercises, GitHub sync, backup) is the gear in the top header.
- **Units** are lb by default, with kg available in Settings.
- **Offline-first.** Every entry is saved on the device first and queued. It uploads when you're back online, and the header pill shows the sync status.
- **Private GitHub backup** (optional). It refuses to sync to public repos, and you can also export or import a JSON backup file.

## Develop

Requires Node 22 (pinned in `mise.toml`).

```bash
npm install
npm run dev        # http://localhost:5173 (this machine only)
npm test           # unit + UI tests
npm run lint
npm run build      # production build in dist/
```

## Deploy (GitHub Pages)

1. Push this repo to GitHub.
2. In the repo, go to **Settings → Pages → Source** and choose **GitHub Actions**.
3. Each push to `main` runs lint, tests, and the build, then publishes to `https://<you>.github.io/<repo>/`.

The published site contains only the app's code. Your workout data is never in this repo.

On your phone, open the site and choose **Share → Add to Home Screen** (iOS) or **Install app** (Android). Installing also stops iOS Safari from clearing the app's data after about 7 days without use.

## Sync to a private repo

In the app, open **Settings (gear) → Sync across devices**. The steps are also shown there, with links:

1. [Create a new repo](https://github.com/new) named **`fitness-data`**. Choose **Private** and leave everything else empty.
2. [Create a fine-grained access key](https://github.com/settings/personal-access-tokens/new). Under Repository access pick **Only select repositories** and choose `fitness-data`. Under Permissions, set **Contents** to **Read and write**. Pick an expiration date and copy the key.
3. Enter your GitHub username and paste the key, then tap **Connect**. Do this once on each device (on iPhone/iPad, inside the installed app rather than Safari).

The app checks the repo is private and that the key can save to it before connecting. When a key expires, Settings asks for a new one.

How the access key is handled:

- It stays on this device (in the app's local database) and is only ever sent to `api.github.com`, which is enforced by a Content-Security-Policy.
- It is never synced, exported, logged, or put in a URL. **Disconnect…** removes it from the device; your data stays on the device and in the repo.

Data layout in the repo:

```
data/exercises.json   data/settings.json
data/sets/2026-11.json   (one file per month)
```

Conflicts are merged per record, and the most recent edit wins.
