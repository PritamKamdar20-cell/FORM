# Pull request: ads that load, Winter Arc from YouTube every month, and the follow-up rules

**Branch:** `ads-banners-popup` (7 commits on top of `main` at `e7d294b`)

## Title

Winter Arc: automatic monthly YouTube picks, locked upcoming months, and end-of-arc completion

## Commits

1. `3d33e41` Winter Arc challenges restored
2. `dd3422c` Remove Arc Scout
3. `9700a3f` Tick/untick confirm dialog
4. `0d7f63c` Show two Adsterra banners and an opening popup, served from a real ad frame page
5. `b946643` Mark as complete for Winter Arc (18 February to season end) and a Winter Arc record in Profile
6. `fb9d764` Remove the hide-ads option and refresh Winter Arc from YouTube every year and month
7. `1c87166` Pick Winter Arc challenges in a 15-day preview, lock upcoming months and save slot ticks

## What changes

### Winter Arc (latest commit `1c87166`)

- **Monthly picks from YouTube**: the Worker's daily job (`worker/winterArc.ts`,
  cron `0 6 * * *`) picks 5 fresh videos per month on 20 unique topics (5 per
  month). Each month's five are picked in the **last 15 days of the month
  before** (November from 17 October, December from 16 November, January from
  17 December, February from 17 January) from videos uploaded inside that
  window, so every video is at most 15 days old when picked. Rules: at least
  90 seconds, no Shorts, topic keywords or "Winter Arc" in the title, no
  repeated video, channel or topic across the season.
- **Stored in KV**: binding `WINTER_ARC`, key `arc-picks:v2:<season>`, 400-day
  TTL. **Setup needed**: create the KV namespace and paste its id into
  `wrangler.jsonc` (replacing the placeholder), add the `YOUTUBE_API_KEY`
  secret, then deploy.
- **Locked upcoming months**: picks for a month are stored when its preview
  opens but `GET /api/winter-arc` (and `?season=all`) only returns months that
  have already started. In the app, upcoming tabs show a lock and
  "opens 1 January" and list no challenges.
- **No video ids saved**: automatic ticks are month + slot keys such as
  `2026–27:pick-january-3`, plus `2026–27:arc-complete`. The Profile record
  shows only counts of completed challenges.
- **Completion window**: ticks and Mark as complete open only on 18 February
  and run to the last day of February (28, or 29 in leap years). Before that,
  ticks are disabled and the card says when ticking opens.
- **Fallback**: if the API returns nothing (local dev or missing KV), the
  card falls back to the hand-picked edition in `src/data/winterArc.ts`.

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

- `bun run verify` → 277/277
- `bun run verify:backup` → 96/96
- `npx tsc -b`, `bun run lint` (0 errors), `bun run build` pass
- Browser pass with mocked `/api/winter-arc` at 15 December 2026 and
  25 February 2027 (locked January tab, 20 enabled ticks, slot tick saved,
  Mark as complete, Profile record shows 1 of 20).
