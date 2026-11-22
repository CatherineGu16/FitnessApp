# Rep Tracker

A mobile-first web app for the gym: log sets in sessions, see your last, best, and what to start with today, and track progress over time. It works offline, can be installed to your phone's home screen, and can back up to a private GitHub repo you own.

See [PLAN.md](PLAN.md) for the full design.

## Features

- **Exercises** grouped by body part (Upper / Lower / Abs / Full body) or by movement (Push / Pull / Legs / Core). You can reorder groups and exercises, collapse groups, pin favorites, and use fuzzy search (searching "rdl" finds Romanian Deadlift).
- **Every row shows** `Last 135 lb × 8 · Best 140 lb × 8 · ▶ 135 lb × 9`. "Start" adds one rep each session until you reach the rep ceiling (12 by default), then adds one weight step.
- **Logging** uses big +/- steppers that are prefilled for you, so recording a set takes one tap. A PR toast and a vibration fire when you beat a record.
- **Sessions** start empty or from a template. Logging a set starts one automatically, and the session survives closing the app. Finishing shows a summary with PRs, a note, and an option to save it as a template.
- **History, templates, and progress charts** (top weight, reps, estimated 1RM) with a PR timeline.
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

1. Create a **private** GitHub repo, e.g. `fitness-data`.
2. Create a **fine-grained personal access token**:
   - **Repository access:** only that repo.
   - **Permissions:** Contents: Read and write, and nothing else.
   - Set an expiry date.
3. In the app, open **Settings → Backup to GitHub** and enter your username, the repo name, and the token.

How the token is handled:

- By default it's kept only for the current app session.
- If you choose "Remember on this device", it's stored in this browser's local database.
- It is never uploaded, exported, logged, or put in a URL.
- The app talks only to `api.github.com`, which is enforced by a Content-Security-Policy.

Data layout in the repo:

```
data/exercises.json   data/sessions.json   data/templates.json   data/settings.json
data/sets/2026-11.json   (one file per month)
```

Conflicts are merged per record, and the most recent edit wins.
