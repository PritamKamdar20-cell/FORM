# Pull request: Winter Arc from YouTube every month, forever season records, and viewer-challenge picks

**Branch:** `main` (48 commits on top of `e7d294b`; bundle `form-main.bundle` is at `860d116`, sha256 `0abc3961d25672a9…`)

## Title

Winter Arc: automatic monthly YouTube picks, a record kept for every season, and end-of-arc completion

## Commits

1. `3d33e41` Bring back Winter Arc challenges with the Arc Scout mini AI
2. `dd3422c` Remove the Arc Scout mini AI
3. `9700a3f` Ask before ticking or unticking a Winter Arc challenge
4. `0d7f63c` Show two Adsterra banners and an opening popup, served from a real ad frame page
5. `b946643` Add a Mark as complete option for Winter Arc from 18 February and a Winter Arc record in Profile
6. `fb9d764` Remove hide-ads option and refresh Winter Arc from YouTube every year and month
7. `1c87166` Pick Winter Arc challenges in a 15-day preview, lock upcoming months and save slot ticks
8. `39601b2` Refresh the push bundle and pull request notes
9. `8cc37d6` Allow repicking November and December Winter Arc picks from a queued KV request
10. `200832d` Refresh the push bundle
11. `1480ce5` Keep every Winter Arc season's record for good, labelled by season, and pick viewer-challenge videos
12. `85a853a` Refresh the push bundle and pull request notes
13. `46aff8b` Refresh the built-in Winter Arc 2026–27 list to 20 real viewer-challenge videos
14. `dd5b1a1` Refresh the push bundle and pull request notes
15. `d5e271a` Let Adsterra's script use cookies and storage in the ad frame and ship the public zone keys in production builds
16. `f3b77b3` Refresh the push bundle and pull request notes
17. `abbd931` Ask what changed after a Winter Arc challenge is marked complete and show the feedback in Profile
18. `d543040` Refresh the push bundle and pull request notes
19. `842bb1d` Show positive Winter Arc feedback as reviews at the place of Winter Arc, masking bad words without hiding any feedback
20. `c9dfa97` Refresh the push bundle and pull request notes
21. `2563850` Keep Winter Arc feedback for one month, then clear it from saved data, reviews and the profile
22. `b55fe33` Refresh the push bundle and pull request notes
23. `c1b20ba` Keep Winter Arc feedback until 31 March after the season, then clear it for the whole season
24. `f6e7328` Refresh the push bundle and pull request notes
25. `2d548a5` Keep the training log for good, redesign the live session, add Previous/Next exercise and delete saved sessions
26. `32581eb` Refresh the push bundle and pull request notes
27. `7fa854c` Mirror the profile's name, birth date, gender, measurements, activity and goal to the signed-in account
28. `e01527f` Refresh the push bundle and pull request notes
29. `b6a5115` Keep games, yoga and other activity history, grouped by month, with delete
30. `85c47dc` Refresh the push bundle and pull request notes
31. `ee4b17e` Keep finished yoga sessions in Yoga's own session history, never in the gym logbook
32. `4d350be` Keep old custom-flow sessions in Yoga history even when a pose has left the library
33. Refresh the push bundle and pull request notes (this commit, on top of `4d350be`)
34. `f6bef1e` Refresh the push bundle and pull request notes
35. `ffa9289` Add an AI Coach tab on Google Gemini with a signed-in Worker route
36. `140880c` Show the Coach unavailable notice when no Worker answers, and read Worker error codes correctly
37. `3502f87` Coach chat history (rename, pin/unpin confirm, delete) and food photo recognition via Gemini
38. `5c6d30f` Unlimited coach chat history (no chat or message caps); document chat history and food photo in AGENTS.md
39. `aec230c` Close the chat history on narrow screens when the last chat is deleted, so the Coach panel never goes blank
40. Refresh the push bundle and pull request notes (this commit, on top of `aec230c`)
41. `8a78ea2` Show the Adsterra banners on the Coach tab too
42. Refresh the push bundle and pull request notes (this commit, on top of `8a78ea2`)
43. `51118f7` Use the FORM ring-and-wedge mark as the favicon (SVG, PNG sizes, Apple touch icon and ICO)
44. Refresh the push bundle and pull request notes (this commit, on top of `51118f7`)
45. `968ab7f` Comment out the placeholder KV binding so wrangler deploy succeeds before the namespace exists
46. Refresh the push bundle and pull request notes (this commit, on top of `968ab7f`)
47. `860d116` Unwrap Clerk's /v1/me response envelope so the account email resolves for backups
48. Refresh the push bundle and pull request notes (this commit, on top of `860d116`)

## What changes

### AI Coach on Google Gemini (`ffa9289`, `140880c`)

- New **Coach** tab between Training and About (six bottom tabs on phones). Signed-in Clerk users
  ask questions through `POST /api/coach`; the Worker verifies the Clerk token, caps the body at
  64 KB, allows 24 questions per 10 minutes per user and calls Gemini with the `GEMINI_API_KEY`
  Worker secret (project `gen-lang-client-0864764097`). Without the secret the route answers 503
  `missing_key`; errors map to `invalid_key`, `quota`, `blocked`, `timeout`, `upstream`. A
  plain-text/HTML 404 or 5xx (local preview with no Worker) shows the Coach-unavailable notice.
  The browser only ever sees `{ text, model }`; the snapshot shown under "What your coach knows"
  is exactly what is sent. Not medical advice.

### Coach chat history — unlimited (`3502f87`, `5c6d30f`)

- Several saved conversations in `AppState.coachChats` (backup still **thirteen** fields, now
  ending `coachChats`; an older single `coachChat` upgrades into one chat). History column with
  **New chat** (lazy, saved on first question), inline **Rename**, **Pin** (immediate) and
  **Unpin** (asks for confirmation), **Delete chat** (asks for confirmation), and a **Chats**
  toggle on screens ≤900px. Chat history sent with a question stays limited to the last 8 turns.
- **No cap** on the number of chats or messages per chat in the browser, the backup or the
  Worker (`COACH_CHATS_MAX`, `COACH_CHAT_MAX`, `COACH_BACKUP_CHAT_MAX` removed; single-message
  text still capped at 4,000 characters). Only localStorage space and the Worker's 4 MB backup
  `PUT` bound how much fits; over 4 MB the backup card shows "This backup is too large to save
  (the limit is 4 MB)." The Worker's `cleanCoachChats` mirrors the client sanitizer.

### Food photo recognition (`3502f87`)

- **Nutrition → Add food → Food photo**: a signed-in user takes or chooses a JPEG/PNG/WebP
  photo; the browser shrinks it to a ≤1024 px JPEG and posts `{ image, note? }` to
  `POST /api/food-photo` (`worker/foodPhoto.ts`). The Worker checks the Clerk token, caps the
  body at ~2.1 MB and the image data URL at 2 MB, allows 12 photos per 10 minutes per user (a
  separate limiter from the Coach) and asks Gemini (`GEMINI_API_KEY`, `inlineData` + JSON
  reply) for up to 12 foods with serving, calories (1–3000) and macros (0–300 g). The reply is
  parsed and clamped on the server; 422 `no_food` when nothing is recognised; the photo is never
  stored. The review list lets the user untick, rename, edit, rescale (0.5–10×) or remove rows
  before **Add N to <Meal>**. Signed out, the tab shows **Sign in to identify food from a photo**
  with a link to Profile; without a Worker it shows **Photo recognition not available here**.

### Profile mirrored onto the signed-in account (`7fa854c`)

- **Request:** "Sync history user first name, last name, middle name, date of birth, gender,
  measurements, activity, goal to user account". The email-keyed backup already carries the whole
  profile and history; this adds a push-only mirror of the profile's core fields onto the Clerk
  user itself, so they follow the sign-in.
- **What is written:** first and last name on the Clerk user (`firstName`, `lastName`), and a
  `formProfile` record under `unsafeMetadata` with first / middle / last name, date of birth,
  gender, height, weight, units, activity and goal. Other unsafe-metadata keys are kept.
- **How:** `splitAccountName`, `accountProfileMeta` and `accountProfilePatch` in
  `src/lib/clerk.ts` derive the record and return `null` when the account already matches
  (key-order-insensitive, no timestamp, so no repeated writes). The signed-in card on Profile
  (`src/components/AccountCard.tsx`, new `profile` prop) saves after a 900 ms pause whenever the
  profile changes, shows **Saving your profile to your account…** and then in-step status, and on
  failure shows the error with **Try again**.
- **On the card:** a new "Profile synced to your sign-in" block lists First name, Middle name,
  Last name, Date of birth, Gender, Measurements, Units, Activity and Goal.
- **One way:** FORM never reads `formProfile` back into the profile, saved state or backup; the
  12-field backup, `SyncedAccount`, `buildAccountSnapshot` and `sanitizeAccount` are unchanged.
- **Checks:** `scripts/verify.ts` 348/348, `scripts/verify-backup.ts` 115/115, both typechecks
  clean, lint 0 errors (14 existing warnings), build OK. In Chromium at desktop (1280) and phone
  (390) widths with a stand-in Clerk module: first load sends the expected patch (extra metadata
  kept); changing weight 62 → 60 sends a second patch with only `weightKg` different; a failing
  save shows the error and **Try again** completes it; no repeat writes after settling, no
  console errors, no horizontal overflow, two-column layout on both widths.
- **Not verified here:** the real `user.update` call against Clerk (no signed-in Clerk session in
  this workspace; sign-up stalls at Turnstile). The patch uses Clerk's client-writable
  `firstName`, `lastName` and `unsafeMetadata`.

### Yoga sessions keep their own history, apart from the gym logbook (`ee4b17e`)

- **Request:** "Yoga session history goes into gym history". The gym **Session history** panel
  and **Logbook** listed every finished session in `state.workouts`, and that panel sits in the
  side column that both the Gym and Yoga divisions render, so a finished flow or pose session
  showed up as gym history. Yoga now keeps its own session history and logbook; the gym panel,
  its **all-time sessions** count and the **Logbook** only list gym sessions.
- **Marking:** `WorkoutSession.division?: TrainingDivision` and `ActiveSession.division?:
  TrainingDivision` (`src/types.ts`). Starting a flow, a custom flow or a session from a pose
  sets `division: "yoga"`; finishing saves it on the session. Gym sessions carry no mark, so
  stored data and the 12-field backup are unchanged.
- **New `src/lib/sessions.ts`** (pure): `isYogaSession` (marked yoga, or — for sessions saved
  before the mark — every move is a yoga pose or cat–cow), `sortSessions` (newest first by
  start time, then day) and `splitSessionHistory` → `{ gym, yoga }`, every session in exactly
  one, newest first.
- **Training:** the Gym division's **Session history** panel is now gym-only, and the Yoga
  division gets its own **Yoga session history** panel in the same side column ("Your yoga
  logbook, newest first — kept apart from the gym one.", newest 5 rows "N poses · M sets",
  "Open the yoga logbook" with the count, its own empty text). The session logbook modal
  follows the division it was opened from: **Yoga logbook** vs **Logbook**.
- **Yoga logbook:** `LogbookBody`/`SessionLogbook` take `variant: "gym" | "yoga"`. For yoga the
  totals are Sessions / Sets / Poses (no Volume, no kg), rows read "N poses · M sets", the note
  says "…every pose and hold in it." and the empty state is "No yoga sessions yet". Expanding a
  session shows its poses and holds as before; deleting asks first with the same confirm.
- **Tests fixed while here:** `check` in `scripts/verify.ts` now calls a function argument — five
  checks written as `check("…", () => { … })` had been stored as truthy functions and never
  ran. Once they ran for real: the SafetyDialog check reads `FormDemo.tsx` itself, the
  "Session history…" check expects the split, one stale `})();` literal was dropped from the
  timed-logger check and two README/row literals were brought up to date. New checks cover yoga
  session detection (mark + pose fallback), the gym/yoga split and sort, the yoga logbook's
  rendered totals and texts, the Yoga panel and its division guards, and the README.
- **Result:** `bun run verify` 362/362, `bun run verify:backup` 115/115, tsc app + worker clean,
  lint 14 warnings / 0 errors, build passes.
- **Browser pass** (`/tmp/fcheck/yh1.mjs`, dev preview after HMR, seeded 2 gym sessions "Push
  day" / "Pull day" and 1 legacy yoga session "Wind-down (old)" with no mark; desktop 1280 and
  phone 390): gym panel and Logbook listed only the 2 gym sessions (VOLUME 640 kg, "2 all-time
  sessions"); the Yoga division showed no gym panel and listed "Wind-down (old) | 2 poses · 2
  sets" (recognised by its poses) with "Open the yoga logbook | 1". A real "Sunrise yoga flow"
  was started (safety dialog), a set logged and the session finished: stored with
  `division: "yoga"`, listed in Yoga's panel and **Yoga logbook** (SESSIONS 2 / SETS 3 / POSES
  3, no kg), and absent from the gym panel, "all-time sessions" and Logbook, which stayed at
  the 2 gym sessions. Expanding "Wind-down (old)" showed "Downward dog 40s, Child's pose 1:00";
  delete → confirm → Cancel kept 2, Delete session left 1 session and updated the totals; after
  a reload the stored sessions were 2 gym + 1 yoga with both panels unchanged. No overflow and
  no console or page errors at either width.
- **Not verified here / not changed:** ad fill, live Worker/KV picks, real Clerk `user.update`.
  "Sets this week" still counts every logged set (gym and yoga) as the overall training week.

### Old custom-flow sessions with a dropped pose stay in Yoga (`4d350be`)

- **Follow-up report:** "Still custum flow history goes to gym history rather than yoga
  history". Rebuilt the whole custom-flow path in the dev preview: **Custom flow** → name →
  add poses → **Save & start** → safety "Start flow" → log hold → finish stores
  `division: "yoga"`, and saving first (**Save flow**) then pressing **Start flow** on the
  saved card does the same. Fresh custom flows were already listed only under Yoga (they share
  `startCustomFlow` → `startFlow` with the ready-made flows).
- **The hole that was left:** an old session saved before the split that holds a pose id no
  longer in the library (for example `cat-cow` plus a pose dropped from an old custom flow)
  failed "every move passes `isFlowPose`" and fell into gym history.
- **Fix (`src/lib/sessions.ts`):** a session saved with a `division` now goes by that mark; for
  unmarked sessions every move still in the library must be a flow pose, at least one flow pose
  is required, and a move that has since left the library is skipped rather than counted
  against the session. A gym session made only of unknown ids, or with any known gym move,
  still stays in gym.
- **Checks:** new verify check for the dropped-pose custom-flow session (→ yoga) against an
  unknown-only gym session, a `division: "gym"` session holding yoga poses and an empty session
  (→ gym), plus the source literals. README "Live session and logbook" paragraph updated.
  `bun run verify` 363/363, `bun run verify:backup` 115/115, tsc app + worker clean,
  lint 14 warnings / 0 errors, build passes.
- **Browser pass** (desktop 1280 and phone 390, seed: gym "Push day", unmarked legacy custom-flow
  "Evening unwind" and unmarked legacy "Old stretch" with `cat-cow` + `pigeon-pose`, one saved
  custom flow): before the fix "Old stretch" appeared in Gym; now Gym lists only "Push day" and
  Yoga lists "Evening unwind" + "Old stretch". A new custom flow built on each viewport with
  **Save & start** was stored `division: "yoga"` and appeared first under Yoga only. No
  overflow, no console or page errors.
- **Not verified here:** ad fill, live Worker/KV picks, real Clerk `user.update`.

### Activity history for games, yoga and other activity (`b6a5115`)

- **Request:** "Yoga, game and other activity history". Before this, Games, Yoga and Other
  activity only listed today's entries; older entries counted in the week totals but were
  invisible. Each division now has a **History** block under Today and a full-history dialog;
  nothing trims `state.activities`.
- **Bug fixed on the way:** `activityDivision` in `src/data/activities.ts` looked at the
  entry's own id (`act_…`) instead of its preset id (`activityId`), so logged yoga and pilates
  classes were filed under **Other activity**. It now accepts presets or entries and reads
  `activityId` from logged entries, so yoga classes count in the Yoga division (week totals,
  today's list and history).
- **New files:** `src/lib/activityHistory.ts` (pure: dialog titles `Games history`,
  `Yoga & pilates history`, `Other activity history`; empty-state lines; month key/label;
  `activityDateText` → "Thu 31 Dec 2026"; `sortActivities` newest day first with same-day
  ties broken by id; `groupActivitiesByMonth` with minutes and kcal per month) and
  `src/components/ActivityHistory.tsx` (`ActivityHistoryPreview`, `ActivityHistoryBody`,
  `ActivityHistoryDialog` on the wide Modal).
- **UI:** under Today in Games / Yoga / Other activity — "History" head with
  `N entries · X min · Y kcal`, the five newest entries from earlier days (never today's),
  "Newest 5 from earlier days · all N entries kept for good" when there are more, and
  **Open history** with the all-time count. The dialog shows Entries, Minutes, Energy,
  Logging since, then month groups with per-month count and minutes and every entry (date,
  name, `minutes · intensity · MET`, kcal). Trash on any row asks "Remove this activity?" with
  the entry name and date, then removes that one entry, recalculates totals and the week and
  says "Activity removed from your history." Today's rows use the same confirmation.
- **Docs and tests:** README Training History paragraph; AGENTS.md section; `scripts/verify.ts`
  357/357 (logged-entry division, month grouping and sums, date/month helpers, SSR of the
  dialog body and the preview with no-delete/empty/today-only/many cases, ActivityLog source,
  CSS incl. 560 px, coarse-pointer and reduced-motion rules, README). `verify-backup.ts`
  115/115 unchanged. tsc app + worker clean, lint 14 warnings / 0 errors, build passes.
- **Browser pass** (`/tmp/fcheck/ah1.mjs`, dev preview after HMR, seeded 14 activities: 8 games
  incl. 2 today + 6 earlier over Dec/Nov/Oct, 3 yoga, 3 other; 1280 / 390 / 320):
  - Games panel "History | 8 entries · 455 min · 3,308 kcal", five earlier rows newest first
    with year, note "Newest 5 from earlier days · all 8 entries kept for good",
    "Open history | 8"; dialog "Games history" totals ENTRIES 8 / MINUTES 455 /
    ENERGY 3,308 kcal / LOGGING SINCE October 2026; months December 6 entries · 345 min,
    November 1 · 70, October 1 · 40; 8 delete buttons; no card or page overflow.
  - Deleting Squash (Mon 5 Oct 2026): confirm text shows the name and date; Cancel keeps 8;
    Remove → 7 entries / 415 min / 2,928 kcal, October group gone, "LOGGING SINCE
    November 2026", panel head and "Open history | 7" updated, the "more" note gone; after a
    reload 13 entries are stored and `act_g8` is still absent.
  - Yoga panel "3 entries · 180 min · 560 kcal" with Pilates and Yoga in the preview and the
    dialog "Yoga & pilates history"; Other panel "3 entries · 130 min · 790 kcal" and dialog
    "Other activity history" (Walking, brisk; Swimming, laps; Cycling, leisure).
  - No dialog button under 28 px, no console or page errors at any of the three widths.
- **Not verified here / not changed:** ad fill (needs approved zones), the live Worker/KV
  picks, and real Clerk `user.update`. Backup stays 12 fields; `AppState.version` stays 6.

### Forever training log, redesigned live session, delete saved sessions (`2d548a5`)

- **Log kept for good:** `state.workouts` is never trimmed on the device or in the email
  backup. The Session history panel on Training shows the newest five; **Open the logbook**
  opens the new **Logbook** (`src/components/SessionLogbook.tsx`), listing every finished
  session grouped by month, newest first, with totals (sessions, sets, volume, logging
  since). Opening a row reveals its moves and every set, including timed holds.
- **Delete a saved session:** every row in the logbook and in the Session history panel has
  a trash button. It asks for confirmation first ("Delete session", destructive), then
  removes only that session from the device, the logbook and the backup.
- **No adding moves mid-session:** the exercise picker and "Add another exercise" are gone
  from the live session. While a session runs, the library shows **Session live** instead
  of a start button; `selectExercise` only switches between moves already in the session.
- **Next exercise:** **Previous** and **Next exercise** buttons step the logger through the
  session's moves, name the neighbouring move and disable at the first / last move.
- **Session redesign:** a dark ink console with live pulse, clock and running stats, a moves
  rail beside the logger (a swipeable strip on tablet and phone), a paper-coloured logger
  stage with numbered set pills, and a footer with a quiet Discard and a lime Finish.
- **Backup capacity:** the Worker accepts backups up to 4 MB (was 512 KB) and, for files over
  GitHub's 1 MB inline limit, re-reads the same file as raw bytes so a long log still loads.
- Checks: `scripts/verify.ts` 337/337, `scripts/verify-backup.ts` 115/115 (including a 5,000
  session round-trip over 1 MB), both typechecks clean, lint 0 errors, build OK; the delete
  flow and logbook were exercised in Chromium at desktop and phone widths.

### Winter Arc feedback lasts until 31 March after the season (`c1b20ba`)

- **Kept through the arc and March, cleared on 31 March**: every feedback
  entry from a Winter Arc season (November–February) stays until 31 March,
  00:00 UTC, of the year the season ends (Winter Arc 2026–27 → 31 March
  2027) — no matter whether it was saved in November or in February. From
  then the season's feedback is removed from saved data — on load, whenever
  a season's counts change, when new feedback is added, and on backup (the
  Worker drops cleared feedback before storing a backup, using the request
  clock).
- **No longer shown anywhere**: cleared feedback disappears from Today's
  "Winter Arc reviews" block (the block goes away entirely) and from
  Profile's Winter Arc record card.
- **Counts stay for good**: only the feedback is cleared — the season's
  `done`, `total`, `complete` and `auto` and its completion mark are kept.
  (An earlier commit `2563850` made each entry last one month from when it
  was saved; `c1b20ba` replaces that with the 31 March season cutoff.)
- Checks: app checks 328/328, backup checks 109/109, type-check clean
  (app + Worker), lint 0 errors, build OK; verified in a headless browser
  on desktop and phone widths with four entries saved in Nov, Dec, Jan and
  Feb: shown (November entry included, bad words masked) on 25 Feb 2027 and
  on 30 Mar 2027 23:59:30 UTC; on 31 Mar 2027 00:00:30 UTC the reviews
  block and Profile feedback were gone and localStorage held no `feedback`
  key, while ticks and the 4-of-20 completed counts stayed; no page errors.

### Winter Arc reviews (`842bb1d`)

- **Reviews at the place of Winter Arc**: once a season has feedback, the
  bottom of the Today Winter Arc card shows a "Winter Arc reviews" block
  ("What changed after Winter Arc 2026–27"). Only positive feedback appears
  there, newest first, as review cards: challenge label, "Review" badge,
  picked changes and the quoted note. After the season ends the block keeps
  showing the most recent season with feedback.
- **Bad words censored, never hidden**: notes are shown with bad words
  masked (`f***` — the first letter stays and the rest becomes asterisks;
  word length and the rest of the note are kept). This applies in the
  reviews block and in Profile's record card. The stored note is untouched.
- **Only positive feedback is a review; nothing is hidden**: an entry counts
  as positive when a quick change was picked and the note has no negative
  wording ("not", "didn't", "hate", "worst", "terrible"…), or when a
  note-only entry has positive wording ("better", "more energy", "amazing",
  "helped"…). Bad words are masked first and never count against it ("this
  s*** is amazing" is still a positive review). Feedback that is not
  positive stays listed in Profile as plain feedback, and the reviews block
  says how many more entries are kept there.
- Checks: app checks 313/313, backup checks 106/106, type-check clean
  (app + Worker), lint 0 errors, build OK; verified in a headless browser
  on desktop and phone widths (mixed feedback seeded, then a live tick +
  feedback with a bad word showing up as a masked review, Profile listing
  every entry with masked notes, negative/neutral entries excluded from
  reviews but still in Profile).

### Winter Arc feedback (`abbd931`)

- **Asked when a challenge is marked complete**: ticking a challenge on Today
  ("Mark completed" → "Mark … as a completed challenge?"), and marking the
  whole season complete ("Mark as complete"), now opens an optional dialog:
  **"What changed after completing this challenge?"** (whole arc: "What
  changed over Winter Arc 2026–27?"). It lists eight quick changes — More
  energy, Better sleep, Sharper focus, Better mood, Fitter or stronger, More
  confident, More disciplined, Less screen time — as toggle chips, plus an
  optional note of up to 280 characters. **Save feedback** is disabled until
  at least one chip or a note is given; **Skip**, Escape, the close button
  and the backdrop save nothing. Unticking or undoing never asks, and the
  prompt is skipped when feedback for that tick is already saved.
- **Saved with the season's record**: each answer is stored as
  `arcRecords[season].feedback = [{ key, changes, note, at }]`, where `key`
  is the tick it was written for (`2026–27:pick-february-3`,
  `2026–27:couch-to-5k` or `2026–27:arc-complete`) — never a video id. Up to
  40 entries a season, a repeated key keeps its latest answer, unknown
  changes are dropped and notes are trimmed both in the app
  (`sanitizeArcFeedback`) and in the Worker backup (`cleanArcRecords`).
  Feedback rides inside `arcRecords`, so the backup still has the same twelve
  data fields and existing records keep their exact shape.
- **Shown in Profile**: the Winter Arc record lists each answer under its
  season — "What changed", the challenge label ("November challenge 3",
  "Whole arc" or the hand-picked challenge name), the picked changes as pills
  and the note. It survives reloads and follows the season's record even
  after its YouTube picks have expired.
- Checks: app checks 299/299, backup checks 106/106, type-check clean
  (app + Worker), lint 0 errors, build OK; verified in a headless browser on
  desktop and phone widths for both the built-in edition and mocked YouTube
  picks (answer, skip, Escape, untick, re-tick, mark complete, undo, Profile,
  reload).

### Ads fix (`d5e271a`)

- The ad frame's sandbox now includes `allow-same-origin`: without it the
  frame had an opaque origin, and Adsterra's `invoke.js` got `SecurityError`
  on `localStorage`, `sessionStorage` and `document.cookie` and rendered
  nothing. Top navigation, forms and modals stay blocked by the sandbox, but
  the ad script now runs with the same access as first-party code.
- `.env.production` (tracked on purpose, like the public Clerk publishable
  key) now carries the public Adsterra zone keys
  (`VITE_ADSTERRA_BANNER_DESKTOP`, `VITE_ADSTERRA_BANNER_MOBILE`), so a
  Cloudflare build from GitHub inlines them with no dashboard setup.
- README has an "If ads are still blank" checklist (keys in the build,
  Adsterra website/zone approval, ad blockers, fill vs layout).

### Winter Arc, latest state (`46aff8b`)

- **Monthly picks from YouTube**: the Worker's daily job (`worker/winterArc.ts`,
  cron `0 6 * * *` UTC) picks 5 fresh videos per month on 20 unique topics
  (5 per month: 5 November, +5 December, +5 January, +5 February). Each
  month's five are picked in the **last 15 days of the month before**
  (November from 17 October, December from 16 November, January from
  17 December, February from 17 January) from videos uploaded inside that
  window, so every video is at most 15 days old when picked. Rules: at
  least 90 seconds, no Shorts, topic keywords or "Winter Arc" in the title,
  no repeated video, channel or topic across the season.
- **Viewer-challenge videos only** (`1480ce5`): a title must hand a challenge
  to the viewer ("you", "your", "try", "join", "accept", "who's in"…) or be
  a rules / how-to explainer ("75 Soft Challenge Rules Explained", "How to
  Start Journaling"); the 75 Soft query is "75 soft challenge rules". Creator-diary titles ("I did 75 Soft for 30 days", results, transformation,
  before-and-after, recap) are rejected unless the title also invites the
  viewer in ("challenge yourself", "join me", "try this challenge", "your
  turn"…). The search queries ask for challenges in every topic (for example
  "winter arc challenge", "90 day challenge", "daily walking challenge",
  "dopamine detox challenge"). `repickMonthsInDoc` keeps a topic's previous
  pick when no fresh candidate exists, so a month never shrinks.
- **Stored in KV**: binding `WINTER_ARC`, key `arc-picks:v2:<season>`, 400-day
  TTL. **Setup needed**: create the KV namespace and paste its id into
  `wrangler.jsonc` (replacing the placeholder), add the `YOUTUBE_API_KEY`
  secret, then deploy.
- **Repick by hand** (`8cc37d6`): add the KV entry
  `arc-repick:v2:2026–27` = `["november","december"]` (KV Pairs → Add entry).
  The next `GET /api/winter-arc?season=2026–27` (or the next cron run) picks
  fresh videos for those months on the same topics, keeps every other month
  as it was, never reuses a replaced video or channel, and deletes the flag
  when done. Months whose preview has not opened yet stay queued.
- **Locked upcoming months**: picks for a month are stored when its preview
  opens but `GET /api/winter-arc` (and `?season=all`) only returns months
  whose preview window or start has arrived. In the app, upcoming tabs show a
  lock and "opens 1 January" and list no challenges.
- **No video ids saved**: automatic ticks are month + slot keys such as
  `2026–27:pick-january-3`, plus `2026–27:arc-complete`. Saved state and
  backups never contain a video id or title.
- **Record kept for good, labelled by season** (`1480ce5`): new saved field
  `arcRecords["2026–27"] = { done, total, complete, auto }` (counts only).
  `WinterArcCard` writes it once picks load and on every tick or
  completion change; `WinterRecordCard` shows each season as
  "Winter Arc 2026–27". Precedence: live picks → stored record → hand-picked
  edition. Backups now carry **twelve** fields; the Worker's `cleanData`
  validates the new field (season keys `YYYY–YY`, whole counts, done ≤ total,
  capped at 60 seasons).
- **Completion window**: ticks and Mark as complete open only on 18 February
  and run to the last day of February (28, or 29 in leap years). Before that,
  ticks are disabled and the card says when ticking opens.
- **Fallback** (`46aff8b`): if the API returns nothing (local dev or missing
  KV), the card falls back to the hand-picked edition in
  `src/data/winterArc.ts`. The built-in 2026–27 edition was refreshed on
  31 December 2026 to **20 challenges — 5 November, 5 December, 5 January,
  5 February** — one real YouTube video per topic, each uploaded in the two
  weeks before the refresh, each about taking the challenge on (rules
  explainers, habit plans, fresh-start challenges), all checked with YouTube's
  oEmbed.

### Earlier commits in this branch

- **Ads**: top and bottom Adsterra banners on Today, Nutrition, Water and
  Training only (docked above the mobile bottom nav up to 980px) and an
  opening popup with only Cancel, all served from `/ad-frame.html`. Zone keys
  are public build variables (`VITE_ADSTERRA_BANNER_DESKTOP`, `_MOBILE`,
  optional `_POPUP`). There is no way to hide ads in the app.
- **Profile**: Winter Arc record card listing every season with completed
  counts; the hide-ads switch and reset-all card are gone.
- **Removals**: Arc Scout, step counter, hand-rolled auth and old stacks.

## Checks

- `bun run verify` → 283/283
- `bun run verify:backup` → 103/103
- `npx tsc -b`, `bun run lint` (12 warnings, 0 errors), `bun run build` pass
- Browser pass at 27 December 2026 with mocked `/api/winter-arc`: Today
  writes `arcRecords["2026–27"]`; with the API then switched off, Profile
  after reload still lists "Winter Arc 2026–27" with its saved counts, and
  saved state contains no video id.
- Browser pass at 31 December 2026 with the API off: Today shows the
  refreshed built-in list (November 0/5, December 0/5, January and February
  locked), with the new YouTube links.
- Activity history (31 December 2026, seeded 14 activities at 1280 / 390 / 320): panel,
  dialog, user delete with Cancel/Remove, totals and reload persistence all pass (details in
  the activity history section above).
- Yoga session history split (31 December 2026, 2 gym sessions + 1 unmarked legacy yoga session
  + a real finished flow at 1280 and 390): gym panel/Logbook stayed gym-only, yoga panel and
  Yoga logbook listed the yoga sessions, delete and reload persisted (details above).
- Old custom-flow sessions with a dropped pose (31 December 2026, desktop 1280 + phone 390:
  legacy "Old stretch" with an unknown pose id, legacy "Evening unwind", a new custom flow
  started with Save & start): both legacy sessions moved to Yoga, the new one was stored as yoga
  and listed only under Yoga, Gym kept its one gym session (details above).
- Current suite: `bun run verify` 363/363, `bun run verify:backup` 115/115, tsc app + worker
  clean, lint 14 warnings / 0 errors, build passes.
- Not verified here: the live Worker/KV picks (no Cloudflare credentials in
  this workspace) and Adsterra fill (needs approved zones).
