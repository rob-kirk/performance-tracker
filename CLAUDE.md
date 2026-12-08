# Performance Tracker — notes for Claude

A personal web app (PWA) for Rob and Tawney to track lift rep-maxes, benchmark WOD times, jumps and cardio PRs on their iPhones. Rob is new to coding: explain changes in plain language and keep each step small.

## Stack
- Plain HTML, CSS and JavaScript modules. **No build step, no npm dependencies.** Files are served as-is by GitHub Pages from the `main` branch root.
- `index.html` → `js/app.js` (views + routing via `#/...` hash), `js/catalog.js` (categories, result types, starter items), `js/store.js` (on-phone storage: profile in localStorage, results in IndexedDB), `js/results.js` (formatting, parsing, which result is better).
- `sw.js` = offline support: network first; after 2.5 s falls back to a saved copy if one exists (otherwise keeps waiting); only `res.ok` responses are cached. When adding a new file the app needs offline, add it to `SHELL` in `sw.js` and bump `CACHE`.
- `.nojekyll` must stay so GitHub Pages serves files untouched.
- App icon source is `icons/icon.svg` (barbell, chosen by Rob); the PNGs are exported from it.
- Exercise illustrations in `img/moves/` are all Rob's own art since v0.8 (made in Gemini from text descriptions only; 2048 px originals in `assets-raw/`). Every set is in `OWN_ART` (catalog.js) → `own-art` class (charcoal tile, no zoom). The RepDB images and their Settings credit were removed in v0.8; don't reintroduce RepDB images.
- Neon's file names in `assets-raw/` are not reliable for the first batch (generated_NN); the mapping in use was checked visually by Claude and approved by Rob. Hang snatch shares the hang-position start (generated_25) with hang clean; chin-up / weighted pull-up finish images were swapped relative to their file names (the weighted one has the belt and plate).
- Each movement has `<img>-start.webp` and `<img>-peak.webp` (320 px). The list icon is the peak frame, so the peak must be the recognisable "finish" pose (e.g. squat bottom, snatch overhead squat, C&J split jerk). When adding art: resize from the 2048 px originals, and shift the peak frame so the feet sit on the same line as the start frame (prevents bobbing in the crossfade).

## Data rules
- Every result is an entry (item, slot, value, date, note, parts); slot = rep count for lifts, 1 = Rx / 2 = Scaled for benchmark WODs, 0 otherwise. `date` can be null (undated Keep baseline). PRs are derived from history, never stored.
- Scaled WODs store `load` (lb): heavier load ranks first, then time/score. Timed WODs can be `capped` (value = reps completed); any finished time beats a capped one. Compare with `isBetterEntry`, not raw values.
- Olympic Total is one session: `parts = {snatch, cj}`, value = the total. Never derive it from separate snatch / C&J maxes.
- Rob's results never go in this repo (it is public). Bring data in with Settings → Import (paste code, format `pt-import`).
- Saving is triggered via `queueSave(row)` only: on leaving a row (`focusout`, with a recheck after taps inside the row because iOS doesn't focus checkboxes), and via `flushActiveRow()` on navigation, `visibilitychange` (hidden) and `pagehide`.
- Saving rules (`saveRow` in `app.js`): better value = new dated entry (history kept); same-day edit = overwrite; worse value on a later day = confirmed correction; empty = confirmed removal.
- Profiles are fully separate: Rob and Tawney never see each other's data.
- Defaults: weight in lb (kg allowed per entry), run/cycle distances in km.
- Storage: on-phone first (IndexedDB). Backup: `js/sync.js` pushes the whole profile to a Google Sheet tab via `apps-script/Code.gs` (Web app, passcode set by the first phone, stored in Script Properties). Never put the URL or passcode in this repo. A push that would shrink a tab by more than half needs confirmation; the previous tab is kept as "<name> (previous)".
- Never ship a change that could wipe or orphan saved data. Changing the data format needs a migration and a backup first.

## Design (v0.6 "Athletic Scoreboard", from Gemini's review)
- Dark-first; accent #0A84FF; cards with 1px `--line` borders. Home: category pills (state kept in `homeCat`/`homeQuery`) and PR value with date underneath.
- Movement page: compact PR card (`heroStat`/`updateHero`, fed by `listSummaryEntry` in results.js) — keep it in sync after every save. Lifts show 1RM + saved rep maxes; empty ones live in `<details class="more-slots">` (also a `.results` list, so saving works the same). WODs render Rx/Scaled as `.wod-cards` with `.badge`. New PRs get `.pr-flash`.
- v0.6.1–0.6.2: `pctStrip` (50–95% of the 1RM in 5% steps, nearest 5 lb; five visible, swipe for the rest; swipe position kept on save) under the PR card, refreshed by `updateHero`. Rows with 2+ results get a history toggle (`openHistory` set, `historyList`); Remove deletes one entry after `confirm()` and re-renders via `rerenderRow`. Tapping a row's buttons calls `queueSave(row)` first so typed values aren't lost.

## Working rules
- One feature per change. After each push, Rob tests on his iPhone.
- Bump `APP_VERSION` in `js/app.js` and `CACHE` in `sw.js` on every release.
- Must work on iPhone Safari as a Home Screen app: 44 pt touch targets, safe-area insets, light and dark mode.
- Escape any user-entered text before putting it in HTML (`esc()` in `app.js`).
