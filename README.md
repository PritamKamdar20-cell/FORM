# FORM — fitness tracker

A simple personal fitness web app: BMI, calorie & macro targets, water, a food log, a training
logger with form demos and custom plans, and activity logs for games, yoga and other activity.
Signed-in users also get an **AI Coach** tab powered by Google Gemini that answers questions from
their own FORM numbers, keeps several conversations (pin, rename or delete them), and can identify
the food in a meal photo and estimate its calories and macros.

Everything is saved in the browser (`localStorage`). Signing in with Clerk (Google, Apple,
Microsoft, email and more) is optional; while you are signed in, your profile and logs are also
backed up under your email address in a private GitHub repository, so they come back on a new
device. The app is hosted on Cloudflare Workers straight from GitHub — the built files plus one
small Worker script that handles that backup. Signed out, nothing leaves the browser.

Built with React 19, TypeScript and Vite.

## Pages

- **Today** — energy budget, macros, water, seven-day intake, today's meals and the **Winter Arc** challenge card (below).
- **Nutrition** — calorie and macro summary, meals, seven-day chart, water today, and a food library / custom-entry / **food photo** log (photo recognition needs sign-in; see **Food photo recognition** below).
- **Water** — daily hydration goal, logged a glass at a time.
- **Training** — split into four divisions:
  - **Gym / calisthenics** — live session console, **Custom session + split** (below), and the **Logbook** with every gym session ever finished (finished yoga sessions have their own logbook under Yoga), plus the exercise library with a reference photo and an anatomy plate showing the worked muscles (red = primary, yellow = supporting).
  - **Games** — team and racket sports such as football, cricket, basketball, badminton and tennis.
    Pin a game (the pin on its card) to keep it at the top of the list.
  - **Yoga** — ready-made yoga flows, **Custom flow** (below), the yoga pose library, a log for
    yoga and pilates classes, and **Yoga session history**: every finished flow or pose session is
    kept here in the **Yoga logbook**, never in the gym one.
  - **Other activity** — walks, runs, swims, rides, winter days and studio classes. Pin your usual
    ones to keep them at the top, just like games.

  Every division counts toward the same week and today's log. **History** under
  each activity list keeps every entry you log for that division — nothing is trimmed. The panel
  shows the five newest entries from earlier days; **Open history** opens the full log (`Games
  history`, `Yoga & pilates history` or `Other activity history`), grouped by month, newest first,
  with totals (entries, minutes, energy and logging since). Trash on any row removes that one entry
  after a confirmation and recalculates the totals and the week.
- **Coach** — **AI Coach** on Google Gemini for signed-in users: several saved conversations (start a new chat, rename, pin, delete), and answers about meals, protein, training, hydration or the week built from a snapshot shown beside the chat (see **AI Coach** below).
- **Profile** — optional Clerk sign-in or sign-up (Google, Apple, Microsoft, email, phone number, username), name, date of birth, body numbers, goal, units and diet.
- **About** — who builds FORM and how to get in touch.

## Custom session + split

The **Custom session** button on Training (gym) opens one flow that merges sessions, splits, the
week and each day's exercises:

1. **Pick a split** — a split you already saved, one of the ready-made splits (Push / Pull / Legs,
   Upper / Lower, Full body + intervals — each with a recommended week), or **Build a custom split**
   from scratch.
2. **Plan your week & exercises** — name the split and choose what you do on each weekday, Monday
   to Sunday: a session or **Rest**. Then edit each day's own exercise list: ready-made and saved
   splits come prefilled, and for every day you can add several exercises, change sets and reps,
   remove exercises, rename the day or add and delete days. Every day's exercises are saved
   separately with the split. Save the split, or **Save & start today** when today is a training
   day.

Each saved split is stored on this device and shown as a card with its seven-day week, each day and
its exercises (next to the weekdays that train it), what today recommends (`Start today · Push`),
or **Rest day today** with a **Start … early** button for the next session. Starting a day loads
that day's exercises into the session logger. Splits saved before weekdays existed keep rotating
through their days after each finished session; pick one and save it to give it a weekday schedule.
Finishing a scheduled session does not move the plan on — the weekday decides.

## Custom flow (yoga)

The **Custom flow** button on Training → Yoga opens a one-step builder — the yoga counterpart of
Custom session, without a split: name the flow, choose the rest between poses (10, 15, 20 or 30
seconds), then add yoga poses in the order you want them and move them up or down (removing a pose
asks first). **Save flow** stores it on this device under **Your flows** in the Yoga division; it
also goes into the email backup. Each saved flow card shows its poses, length and rest, and can be
started in the same pose logger as the ready-made flows (rest timer, form demo, session history),
edited, or deleted after a confirmation. The length is estimated at about two minutes per pose.
Cat–cow is allowed in custom flows even though the gym library files it under mobility, because the
ready-made yoga flows use it too.

## Timed moves and safety warnings

Moves and poses that are done for time rather than counted in reps (plank, side plank, hollow
hold, carries, wall sit, stretches, machine cardio and every yoga pose) show a **countdown** in the
set logger instead of weight and reps. Set the hold time (5 seconds to 1 hour, starting from a
suggested time or your last logged hold), press **Start**, pause, resume or reset, and press
**Log hold** when the countdown ends. Holds are stored in seconds with no weight, so they count as
sets but add nothing to volume; session history leaves out "kg" when a session had no weight.

Before an exercise or yoga pose is started, FORM shows a safety warning:
the same basic warning for every move (warm up, move with control, stop on sharp or joint pain,
chest pain, dizziness, unusual breathlessness or numbness, and check with a doctor first if you
are pregnant, under 18, over 65, recovering from injury or surgery, or have a heart,
blood-pressure, joint or bone condition) and a list of who should skip or check first for that
move or pose. When a whole flow or plan day is about to start, the warning lists every move in
it. Cancelling does nothing. This is general guidance, not medical advice.

## Live session and logbook

An active session is a dark console card above the rest of Training. Its top bar shows the session
name, a ticking clock and running totals (**Sets**, **Kg lifted**, **Move n / N**). Below it, the
**moves rail** lists only the exercises already in this session, in order, with the live one marked
(vertical on desktop; a swipeable strip on tablet and phone); the trash icon on a move removes it
from the session after a confirmation. The **stage** on the right is the logger for the current
move: its sets so far as numbered pills (click a pill to delete that set), the form hint, the
reps/weight steppers or the countdown ring for timed moves, **Log set** / **Log hold**, and the
rest timer after each set. **Previous** and **Next exercise** step the logger through the moves
in the session and show the neighbouring move's name; they are disabled on the first and last
move. The footer holds **Discard session** (asks first) and **Finish session**, which saves the
session to history.

A live session cannot have moves added to it: there is no exercise picker inside the session, and
the library shows **Session live** instead of a start button while one is running. Finish or
discard the session, then start the next one from a split, the library or **Custom session**.

Every finished session is kept for good. `state.workouts` is never trimmed on this device or in
the email backup. The **Session history** panel on the Gym division shows the newest five gym
sessions; below them, **Open the logbook** opens the **Logbook**, which lists every gym session
ever saved, grouped by month (newest first) with totals for sessions, sets, volume and the month
logging began. Open any session in the logbook to see its moves and every set logged in it.

Yoga sessions stay in Yoga. Flows, custom flows and sessions started from a pose are saved with
`division: "yoga"`, so the Gym division's **Session history** panel, its **all-time sessions**
count and the **Logbook** never list them. Under Yoga, the **Yoga session history** panel shows
the newest five finished yoga sessions, and **Open the yoga logbook** opens the **Yoga logbook**:
the same month-grouped log, counting poses and sets instead of kilos (no volume), with each
session opening to its poses and holds. Yoga sessions finished before this split are recognised
as yoga when every move in them that is still in the library is a yoga pose, so they move to
the yoga logbook by themselves. A move that has since left the library (a dropped pose from an
old custom flow, say) is skipped rather than counted against the session, and a session saved
with a division always goes by that mark.

Finished sessions are only removed when you delete them. Every row in the logbook and in the
**Session history** panel has a delete button (the trash icon); it asks for confirmation first,
then removes that one session from the device, the logbook and the email backup for good.

## Winter Arc challenges (November–February)

Winter Arc is a season-long challenge list on the Today page. The season runs from
**1 November to the last day of February** (28 days, or 29 in a leap year — 120 or 121 days).
The challenge list is **refreshed automatically from YouTube every year and every month** by the
Worker's daily job (`worker/winterArc.ts`): five challenges on five new topics land each month, so
the list grows **5 in November → 10 in December → 15 in January → 20 in February**. Each month's
five are picked in the **last 15 days of the month before** (November's from 17 October,
December's from 16 November, January's from 17 December, February's from 17 January) from videos
uploaded inside that window, so every video is **at most 15 days old** when it is picked, and a
month's picks stay **locked** in the app until 1st of that month. The topics are fixed in `ARC_TOPIC_PLANS` (twenty
different ones — no topic is ever reused) and each video becomes a one-line task you can do
yourself. Every challenge names the creator, links to the video on YouTube (a new tab; nothing is
embedded) and gives a Search link in case a video is ever taken down. Until the Worker has picks
for a season (no KV namespace, local dev, or before the first run), the app shows the hand-picked
edition in `src/data/winterArc.ts` instead.

- The tabs along the top of the card switch months, and the month in progress opens by default.
  Each month lists everything picked so far (the November picks stay in December's list, and so on).
  Automatic picks carry a topic badge above the title. Upcoming months are locked: their tab shows
  a lock and "opens 1 January" until that month starts, and their challenges are not sent by the
  API before then.
- **Ticking opens only at the end of the arc: 18 February to the last day of the season** (28 Feb,
  or 29 in a leap year). Before that the ticks are shown but cannot be pressed, and the card says
  "Ticking opens on 18 February". In that window, ticking a challenge and unticking it both ask for
  confirmation first ("Mark … as a completed challenge?" / "Untick …?"); Cancel leaves progress
  unchanged. Ticks are saved per season as a record of what was completed, never with a video:
  `season:challenge` for the hand-picked list, or `season:pick-<month>-<1-5>` for an automatic
  pick's slot in its month (for example `2026–27:pick-january-3`). A new season starts unticked and
  past seasons keep their ticks.
- In the same window the card's footer offers **Mark as complete**. Confirming saves the season as
  a completed challenge (key `season:arc-complete`, kept beside that season's ticks) and shows an
  Undo button until the season closes; Cancel or Escape leaves everything unchanged. Each season
  needs its own mark, so every year is recorded separately and a new season starts unmarked.
- **Feedback after completing a challenge.** As soon as you tick a challenge, and again when you
  mark the whole arc complete, an optional dialog asks **What changed after completing this
  challenge?** (or "What changed over Winter Arc 2026–27?" for the whole arc). Pick any of the
  eight quick changes (More energy, Better sleep, Sharper focus, Better mood, Fitter or stronger,
  More confident, More disciplined, Less screen time), add a note of up to 280 characters, then
  press Save feedback; Skip, Escape, the close button and the backdrop close it and save nothing.
  The prompt appears once per completed challenge (at most 40 entries a season), never when you
  untick or undo, and is skipped if feedback for that tick is already saved. Each answer is saved
  with the season's record as `arcRecords[season].feedback`, an entry `{ key, changes, note, at }`
  where `key` is the tick it was written for (`2026–27:pick-february-3` or
  `2026–27:arc-complete`) — still no video id or title. Unknown changes are dropped and the note
  is trimmed on load and on backup, like every other saved field.
- **Feedback lasts until 31 March after the season.** A season's feedback is kept through Winter
  Arc (November–February) and the rest of March, then cleared on 31 March, 00:00 UTC, of the year
  the season ends (Winter Arc 2026–27 → 31 March 2027) — no matter whether an entry was saved in
  November or in February. From then it is removed from saved data: dropped when the app loads,
  when a season's counts change, when new feedback is added, and on backup (the Worker drops
  cleared feedback before storing a backup). It also stops showing in Today's reviews block and
  in Profile. The season's counts and completion stay for good — only the feedback is cleared.
- **Reviews at the place of Winter Arc.** As soon as a season has feedback, the bottom of the
  Today Winter Arc card shows a **Winter Arc reviews** block ("What changed after Winter Arc
  2026–27"). Only positive feedback is shown there, newest first, as review cards with the
  challenge label, the picked changes and the note. Bad words in a note are masked (`f***`: the
  first letter stays and the rest becomes asterisks) while the rest of the note is kept. A review
  counts as positive when a quick change was picked and the note has no negative wording ("not",
  "didn't", "hate", "worst", "terrible"…), or when a note-only entry has positive wording
  ("better", "more energy", "amazing", "helped"…); bad words are masked first and never count
  against it. Feedback that is not positive is not shown as a review but is **not hidden**: it
  stays listed in Profile and the block says how many more entries are kept as plain feedback.
  After the season ends the block keeps showing the most recent season with feedback, right up to
  30 March; on 31 March that season's feedback is cleared (see above) and the block disappears.
- Profile has a **Winter Arc record** card listing every season, newest first. A season marked
  complete shows a tick, "Challenge completed · x of y tried" and a Completed tag; the others show
  how many of their challenges were completed. Automatic seasons count their pick ticks, so the
  record stays a count of completed challenges even though no video is ever saved in user data.
  When feedback was saved for a season, it is listed under that season too: "What changed", the
  challenge label ("February challenge 3", "Whole arc" or the hand-picked challenge name), the
  picked change pills and any note — with bad words masked there too, never removed. Once the
  season's feedback is cleared on 31 March it is no longer listed; the season and its counts stay.
- Every season's record is kept **for good, labelled by its season** (for example
  "Winter Arc 2026–27"). The card copies each season's counts and completion mark into your saved
  data as `arcRecords["2026–27"] = { done, total, complete, auto }` (plus the optional `feedback`
  list above) — whole counts and your own feedback, never a video id or title — as soon as the
  picks load and again on every tick or completion change. It
  syncs and backs up with everything else (the backup has thirteen data fields), so a season stays
  listed in Profile with its counts even after its YouTube picks have expired from the Worker. When
  a season's picks are live they are counted directly; without picks the stored record is shown;
  seasons with neither fall back to the hand-picked editions.
- Off season the card counts down to 1 November and shows the latest list. In a new season before
  the first picks land it says the list is on the way and still shows the last one.
- Ticks are saved and backed up like everything else. Unknown ticks (anything that is not a
  real challenge in the data, a well-formed pick tick `season:pick-<month>-<1-5>`, or a complete
  marker) are dropped on load, and older saves keep their real Winter Arc ticks.

### Refreshing the list (every year and every month)

**Automatic (the default once the Worker is set up).** The Worker keeps a small Workers KV
document per season (`arc-picks:v2:<season>`, expiring after 400 days) and a daily cron
(`0 6 * * *` UTC) runs `ensureArcPicks` in `worker/winterArc.ts`:

- The job is idle from 1 March to 16 October. From 17 October (November's preview) through
  February it tops up any month whose 15-day preview has opened — or that already started — to five
  picks, so a deployment mid-season fills the earlier months on its first run. A month's picks are
  stored as soon as its preview opens, but `visibleArcMonths` keeps them out of the API until the
  1st of that month: upcoming months stay locked.
- Each pick is one video for one topic from `ARC_TOPIC_PLANS` (five per month, twenty in all), and
  the title must match the topic or say "Winter Arc". The video has to **give a challenge to the
  viewer**, not show the creator completing one: a title needs a second-person or invitation cue
  ("you", "your", "try", "join", "accept", "who's in"…) or be a rules / how-to explainer
  ("75 Soft Challenge Rules Explained", "How to Start Journaling", "step-by-step plan"), and
  creator-diary titles ("I did 75 Soft
  for 30 days", results, transformation, before-and-after, recap) are turned away unless the title
  also invites the viewer in ("challenge yourself", "join me", "try this challenge", "your turn"…).
  The search queries ask for challenges in every topic (for example "winter arc challenge",
  "90 day challenge", "daily walking challenge", "dopamine detox challenge"). One video per topic
  and per channel, never a video already stored, at least 90 seconds long (no Shorts or clips), and
  published **at most 15 days before it was picked**. The highest-scoring fresh video wins.
- With the `YOUTUBE_API_KEY` secret (YouTube Data API v3 key, restricted to YouTube Data API v3)
  the job uses the official search + videos endpoints; without it, or if the API quota runs out, it
  reads YouTube's public results page instead.
- `GET /api/winter-arc?season=2026–27` serves the season's picks as JSON
  (`{ season, configured, month, updatedAt, months }`) with only months that have already started;
  `?season=all` returns every stored season for the Profile record, filtered the same way. The Today card and the Profile record fetch these routes; when the route
  is unavailable they fall back to the hand-picked list.

One-time setup in Cloudflare:

1. Create the KV namespace: `npx wrangler kv namespace create WINTER_ARC` (or **Storage & Databases
   → KV → Create** in the dashboard). The `kv_namespaces` block in `wrangler.jsonc` is commented
   out so the site deploys without it (until then the Today card shows its hand-picked list). To
   turn the automatic picks on, uncomment that block and paste the real namespace id it prints in
   place of the placeholder — a made-up or placeholder id makes Cloudflare reject the deploy.
2. In the Worker's dashboard under **Settings → Variables and Secrets**, add a secret named
   `YOUTUBE_API_KEY` with a YouTube Data API v3 key (Google Cloud console → enable *YouTube Data
   API v3* → Credentials → API key, restricted to that API). Never put it in `.env` files or a
   `VITE_` variable — `VITE_` values are baked into the public site.
3. Deploy. The cron runs daily; to fill the current season straight away open
   `https://<your-worker>/api/winter-arc?season=2026–27` after triggering the Worker once (or wait
   for the next 06:00 UTC run).

### Repicking November and December by hand

A month's picks can be redone without editing the picks document. The queue is one KV entry:
`arc-repick:v2:<season>` holding a JSON list of months, for example `["november","december"]`.

1. In the Cloudflare dashboard open **Storage & Databases → KV →** the `WINTER_ARC` namespace →
   **KV Pairs → Add entry**. Key: `arc-repick:v2:2026–27`; value: `["november","december"]`.
   Save.
2. Open the app and reload Today. The first `GET /api/winter-arc?season=2026–27` handles the
   queue before answering (the response is uncached), so the new picks show up straight away and
   the entry is deleted once it has run. If nobody opens the app, the next 06:00 UTC cron run
   does the same.
3. What a repick does: each listed month keeps its five topics in the same order (so slot ticks
   such as `2026–27:pick-november-1` still mean the same topic), and each topic gets the best
   video published in the last 15 days at the moment of the repick. Videos and channels kept in
   the other months are off limits, and none of the replaced videos comes back. If YouTube has no
   new video for a topic, that topic's previous pick stays, so a month never shrinks. Months whose
   15-day preview has not opened yet (for example February in December) stay queued until it
   opens.
4. If YouTube or KV fails, the existing picks stay and the request stays queued for the next
   request or cron run.

**Fallback list (hand-picked data).** When no picks exist for a season, the app shows
`src/data/winterArc.ts`. The built-in `2026–27` edition currently lists 20 challenges — 5 for
November, 5 for December, 5 for January and 5 for February, one per topic, each video about taking
the challenge on — and was refreshed on 31 December 2026. It is refreshed in two rhythms:

**Every November — a new edition.** Add a new edition at the top of `WINTER_ARC_EDITIONS` so
the fallback follows that winter's trends:

1. Search YouTube for each month's current trend (for example "winter arc 2027 habits",
   "75 soft 2027", "project 50 2027", "dry january 2027") and shortlist four or five good videos
   per month — ones with a clear habit or routine you can turn into a one-line task.
2. Check each one's real title and channel with YouTube's oEmbed
   (`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`).
3. Add the edition above the previous one: `season` (for example "2027–28"), `startYear`,
   `endYear`, `theme` (mention the year, for example "Lock in before 2028"), `trend` (a sentence
   on what the winter is about) and `refreshed` (today's date). Each challenge needs a unique
   slug `id`, `month`, `title`, `channel`, `videoId` and a one-line `task`.
4. Run `bun run verify`, which checks every edition (four months, 4+ challenges each, unique
   slugs and ids, 11-character YouTube ids), then commit and push.

**Every month while the season is on (November–February) — the latest challenges.** Refresh the
current month's list inside the live edition:

1. Search YouTube for that month's current trend and look for new videos worth adding to that
   month, and use each challenge's **Search** link (or oEmbed) to check that existing videos are
   still up.
2. Add new challenges to that month (same `month` id) or swap any that were taken down, keeping
   slugs and video ids unique.
3. Update the edition's `refreshed` date, run `bun run verify`, then commit and push.

## Ads (Adsterra)

FORM shows three Adsterra banners and nothing else — no pop-unders, social bar, in-page push,
smartlinks or interstitials:

- **Top banner** directly under the navigation bar on Today, Nutrition, Water, Training and
  Coach.
- **Bottom banner** at the foot of those pages. On screens up to 980px wide, where the bottom
  navigation bar is fixed to the bottom of the screen, it docks directly above that bar.
- **Opening popup**: one banner in a dialog each time the site opens, with a single **Cancel**
  button. It is never remembered, so it shows again on every visit; Cancel, Escape or clicking
  outside closes it. There is no "don't show again".

Profile (settings), About and onboarding never show a banner. Both banners are labelled "Ad".
There is no hide-ads or show-ads option: ads cannot be hidden in the app (Profile's Ads note says
so), and the popup appears on every load with Cancel as its only button. Each banner runs in a
frame that loads `public/ad-frame.html` from the site's own address, so Adsterra can see which
site it is. The frame may run scripts and open ad clicks in new tabs and is same-origin, because
Adsterra's script reads cookies and browser storage (without same-origin it throws and shows
nothing); it cannot navigate the page or open forms and modals on its own.

To turn ads on:

1. In the Adsterra publisher panel, add the site (your Worker's address, for example
   `form-fuel.your-name.workers.dev`) and create two **Banner** zones: a 728×90 one for desktop
   and a 320×50 one for mobile. Optionally create a third, 300×250, zone for the opening popup.
   Copy each zone's key.
2. Put the keys in `.env.local` for local development:

   ```
   VITE_ADSTERRA_BANNER_DESKTOP=your_728x90_zone_key
   VITE_ADSTERRA_BANNER_MOBILE=your_320x50_zone_key
   VITE_ADSTERRA_BANNER_POPUP=your_300x250_zone_key
   ```

   The popup key is optional: without it, the popup shows the 728×90 or 320×50 banner for the
   screen size instead.
3. For production, the keys live in `.env.production` (tracked on purpose, like the public Clerk
   publishable key — a zone key is public: it is sent to every browser and sits in the built
   JavaScript). Vite loads that file on every `bun run build`, so a Cloudflare Workers Build from
   GitHub picks the keys up without any dashboard setup. If you would rather keep them out of
   the repo, remove them from `.env.production` and instead add the same names to your Worker →
   Settings → Build → Build variables and secrets (plain text, not secrets).

Leave a key out and that size simply shows no ad (no empty box). With no key set at all the app
behaves exactly as before and the "Ads" card is not shown on Profile.

**If ads are still blank**, check these in order:

1. Is the ad code in the live site at all? On the deployed site open the page source (or search
   the built JavaScript for `ad-frame`). If nothing about ads appears in the browser, the build
   did not have the keys — make sure the commit with `.env.production` was pushed and the Worker
   redeployed.
2. In the Adsterra publisher panel, is the site added and approved, and are the zones themselves
   active (not paused, not pending moderation)? New sites and new zones can serve blank for a
   while.
3. An ad blocker or a browser's tracking protection will stop the banners; a private test
   browser or a server/cloud IP is never served ads, so test in a normal browser.
4. If you see the "Ad" box (or the opening popup) but its inside is empty, the ad code ran and
   Adsterra filled nothing — that is an Adsterra-side fill question, not a layout bug.

If you expect visitors from the EU or UK, ad networks need consent before tracking, so check
Adsterra's consent (CMP/GDPR) requirements in your publisher account before sharing there.
Adsterra fills banners from its own advertisers; if a creative is inappropriate, report it in
the Adsterra panel.

## AI Coach (Google Gemini)

The **Coach** tab (between Training and About) is a chat with FORM Coach. It is powered by
**Google Gemini** through the FORM Worker, and it only answers signed-in Clerk users.

- **Where the key lives:** the Gemini API key is the Worker secret `GEMINI_API_KEY` (Google Cloud
  project `gen-lang-client-0864764097`; create the key in Google AI Studio → *Get API key*). Add
  it in the Cloudflare dashboard under **Settings → Variables and Secrets**, or on the secure
  secret card when publishing, then redeploy. The project id is public; the key is not — it is
  never sent to the browser, never put in a `VITE_` variable and never stored in the repository.
  Without the secret, the coach answers "not set up yet" and names `GEMINI_API_KEY`.
- **Sign-in required:** the browser sends the Clerk session token with each question. The Worker
  (`/api/coach`) checks it the same way as for backups, caps the request at 64 KB and allows
  **24 questions per 10 minutes per Clerk user**. Signed out, the Coach tab shows the snapshot
  and a **Sign in to talk to FORM Coach** button that opens Profile.
- **What is sent to Gemini:** only when you press **Ask** — your question, up to the last 8 chat
  turns and a compact snapshot of FORM data: first name, sex, age, height, weight, self-reported
  activity level, goal, diet, units, calorie/macro/water targets, BMI, today's food entries,
  water, workouts and activities, the last 7 days, the 8 most recent finished sessions (gym and
  yoga labelled separately), the saved training plan, custom flow names, Winter Arc counts and up
  to 45 foods from the food library that fit your diet. The snapshot is rebuilt and clamped on the
  server. Your full name, email, Clerk account and account details are not sent. The same facts
  are shown under **What your coach knows** beside the chat.
- **What comes back:** plain-text guidance, usually under 180 words, from a system prompt that
  tells the model to use only your numbers, suggest only diet-allowed foods, never go below
  1500 kcal a day for men or 1200 kcal for women, never advise losing more than about 1% of
  bodyweight a week, never give medicine or supplement dosages, and point medical, pregnancy,
  injury or eating-disorder topics to a doctor or registered dietitian. It is general fitness and
  nutrition guidance, **not medical advice**. If the data is missing, it says what to log in FORM
  instead of inventing it.
- **Chat history (unlimited):** the Coach tab keeps as many conversations and messages as you
  like in this browser as `coachChats` (pinned chats first, then the most recently updated) and
  backs them all up with everything else as the thirteenth backup field — there is no cap on
  chats or on messages per chat, in the browser or in the backup. Only storage sets the real
  limit: the browser's save space, and the Worker's 4 MB backup request, which answers "This
  backup is too large to save (the limit is 4 MB)" if a very long history outgrows it. A chat is
  only saved once its first question is sent and takes its title from that question (up to 60
  characters); **Rename** changes the title inline. **Pin** keeps a chat at the top; unpinning
  asks for confirmation first. **Delete chat** asks for confirmation, then removes the
  conversation from the device and the next backup — your profile and logs stay. On narrow
  screens a **Chats** button folds the history away. The history sent with a question is still
  limited to the last 8 turns so replies stay focused and small. An older save with the single
  `coachChat` conversation is upgraded into one chat automatically.
- **Errors you may see:** "Sign in to talk to your coach" (401), "The AI coach isn't set up on
  the server yet" (`GEMINI_API_KEY` missing), "Google rejected the Gemini API key" (replace the
  secret), "over its Gemini quota" (try later), "too long to answer" (try again) and "unreachable
  right now". A failed question shows **Try again**, which resends the same question.
- **In a local preview:** the Vite dev server has no Worker, so the Coach tab shows **Coach not
  available here**. Use the published site, or run `bun run dev:worker` with
  `--binding GEMINI_API_KEY=…` (and real Clerk sign-in) to try it locally.

## Food photo recognition (Google Gemini)

In **Nutrition → Add food → Food photo**, a signed-in user can take a photo of a plate or pick
one from their device. FORM asks Google Gemini to list each food with a portion and an estimate
of calories, protein, carbs and fat, and shows the results as an editable checklist before
anything is added to the meal.

- **Sign-in required:** the same Clerk sign-in as the AI Coach and backup. Signed out, the
  **Food photo** tab says **Sign in to identify food from a photo** and links to Profile.
- **Where it runs:** the same Worker and the same `GEMINI_API_KEY` secret as the AI Coach
  (project `gen-lang-client-0864764097`). The new route `POST /api/food-photo` checks the Clerk
  token like `/api/coach`, accepts `{ image, note? }` only, caps the JSON body at about 2.1 MB
  and the image data URL at 2 MB, and allows **12 photos per 10 minutes per Clerk user** (its
  own allowance; asking the Coach does not use it up).
- **What leaves the browser:** only when a photo is chosen. FORM first shrinks it in the browser
  to a JPEG of at most 1024 px on the long side (lower quality if needed, transparent areas
  filled white), then sends it with an optional note of up to 120 characters. The Worker passes
  the image and note to Gemini with the key in the server header only. **The photo is never
  stored** on the server, in the backup or in this browser's save — only the food rows you
  confirm are added to your log.
- **What comes back:** at most 12 items, each with a short name (60 characters), a serving
  (40 characters, for example "1 bowl (~250 g)"), calories (1–3000, rounded) and macros in
  grams (0–300, one decimal). Every row in the review list can be unticked, renamed, given a
  different serving count (0.5–10×, which scales the calories and macros), edited or removed.
  **Add N to Breakfast/Lunch/Dinner/Snack** logs the ticked rows to that meal on the day shown.
  Estimates are a guide, not exact nutrition — check the portion against what you ate.
- **When nothing is found:** if Gemini sees no food or drink, the Worker answers 422 `no_food`
  and the panel suggests a closer, well-lit photo or adding the food by hand.
- **Errors you may see:** "That photo is too large" (over about 2 MB, or a file over 20 MB
  picked from the device), "Use a JPEG, PNG or WebP photo", "Food photo recognition isn't set up
  on the server yet" (`GEMINI_API_KEY` missing), "Google rejected the Gemini API key", "over its
  Gemini quota", "You've sent a lot of photos in a short time" (rate limit), "No food was
  recognized in that photo", "Reading that photo took too long" and "Photo recognition is
  unreachable right now". **Try again** resends the same photo; **Choose another photo** starts
  over.
- **In a local preview:** like the Coach, photo recognition needs the Worker. Without it the
  panel shows **Photo recognition not available here**; use the published site or
  `bun run dev:worker` with `--binding GEMINI_API_KEY=…` and real Clerk sign-in.

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # calculation, content, backup API and simple-site checks (no network needed)
bun run dev:worker # built site + /api/backup on http://localhost:8787 (bunx wrangler dev)
bun run lint       # oxlint
bun run build      # type-check + production build into dist/
```

## Sign in with Clerk (optional)

Sign-in and sign-up are handled by [Clerk](https://clerk.com) with whichever methods you enable —
Google, Apple, Microsoft, email address, phone number or username. Clerk holds the session for
this browser, and your profile and logs are kept in this browser's `localStorage`. While you are
signed in they are also backed up under your email address, so signing in on a new device brings
everything back — see **Backup under your email** below. Without a publishable key the app still
runs and the Sign in button is simply switched off.

1. Create a free application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Under **User & Authentication → Social Connections**, switch on **Google**, **Apple** and
   **Microsoft**. Clerk's shared development credentials are enough for local and preview testing;
   a production instance needs your own credentials entered there.
3. Under **User & Authentication → Email, phone, username**, switch on **Email address**,
   **Phone number** and **Username** (and **Password** if you want people to sign up with them).
   Clerk's sign-up window asks for exactly the fields marked **Required** there, so to let people
   sign up with **one of email address or phone number, or both**, set **Username** to optional and
   set **Email address** and **Phone number** to optional as well — Clerk still needs at least one
   identifier per account. If only one of email/phone can be optional, the prebuilt window will
   always ask for the other one. Clerk's test emails (`you+clerk_test@example.com`) and test
   phone numbers verify with the code `424242`; connect your own email/SMS provider for
   production. Phone sign-up needs a paid Clerk plan in production and only accepts numbers from
   countries on the **SMS allowlist** (US and Canada by default).
4. Copy the **Publishable Key** (`pk_test_…` for a development instance, `pk_live_…` for
   production) from the Clerk dashboard. It goes in two places:

   - `.env.production` in the repository root — **tracked in git**. Vite loads it for every
     `bun run build`, so Cloudflare builds (and anyone who clones the repo) get sign-in without
     extra setup. It holds only this one public value; the file is the one exception to the
     ignored `.env.*` pattern in `.gitignore`.
   - `.env.local` — gitignored, overrides `.env.production` on your own machine. Restart the dev
     server after changing it.

   Both use the same line:

   ```sh
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
   ```

   Keep the key in step with the Clerk instance in `wrangler.jsonc` (`CLERK_ISSUER`): the
   publishable key names the same instance, and the backup API checks session tokens against it.
5. Never put the **Secret Key** (`sk_test_…` / `sk_live_…`) in `.env.production`, `.env.local`,
   in a `VITE_` variable or anywhere in this project. Vite bakes `VITE_` values into the public
   bundle, and FORM does not need Clerk's secret key at all: the backup API checks session tokens
   against Clerk's public keys (`/.well-known/jwks.json`). The same goes for GitHub tokens.

Vite bakes the publishable key into the static bundle at build time. The key is public by design —
every visitor's browser downloads it — so tracking it in `.env.production` gives nothing away.
To change it without a commit (rotating the key, or moving to a production Clerk instance), set
a `VITE_CLERK_PUBLISHABLE_KEY` build variable on the host; it overrides `.env.production`. A
development key (`pk_test_…`) works on `localhost` and preview hosts; a production key
(`pk_live_…`) only works on the production domain you configured for the Clerk instance in its
dashboard (**Domains**). If sign-in is off on a deployed site (Profile shows "Sign-in switches on
once a Clerk publishable key is set for this site"), the build ran without the key: check that
`.env.production` is in the repository at the build's root directory.

The Sign in button opens Clerk's sign-in window, which lets people sign in **or sign up** with any
method enabled above. Which methods appear there is decided in the Clerk dashboard, not in the app.

**Where the account lives**

The signed-in session is held by Clerk for this browser. The account card on Profile shows it
straight from Clerk and mirrors a snapshot into FORM's own saved data (`localStorage`) next to the
profile and logs: Clerk user id, name, email, phone number, username, avatar, linked sign-in
methods and the current session's status and expiry. Clerk stays the source of truth — the
snapshot is rewritten whenever the Clerk user changes and is display data only (it is not a
credential, and the backup never includes it). **Sign out** on the card ends the Clerk session and
removes the snapshot after a confirmation; your profile and logs stay exactly as they are.
Clearing browser data also signs you out.

**Profile on the account.** When you are signed in, FORM also mirrors the core of your profile
onto your Clerk account: your first and last name on the Clerk user itself, and your middle name,
date of birth, gender, measurements (height, weight, units), activity level and goal under the
user's `unsafeMetadata.formProfile` (any other unsafe metadata is kept as it is). It happens by
itself a moment after you change your profile — the card shows **Saving your profile to your
account…** and then that it is in step. If the save fails, the card says so and offers **Try
again**. This is a one-way copy for your account record: FORM reads your profile from this
browser and from the email backup, which still holds the whole profile and your history (food,
water, sessions, plans, activities, flows and Winter Arc). Signing in on a new device brings
them back through that backup.

**Changing or deleting the account**

- **Manage account** on the card opens Clerk's own account window. There a signed-in person can
  change their email address, username (their user ID), phone number and password — each change is
  verified by Clerk — and manage their connected sign-in methods. The card's rows update by
  themselves when they come back.
- **Delete account** asks for confirmation, deletes the backup file saved under the email (when
  the backup API is set up) and then deletes the Clerk user (username, email, phone number and
  password). The profile and logs on this device are left exactly as they are, and the saved
  account snapshot is removed.
- Dashboard settings behind these: under **User & Authentication → User model**, switch on
  **Allow users to delete their accounts** (needed for deleting from Clerk's window too) and make
  sure email address, phone number and username are editable (not restricted under
  **Restrict changes**). If deletions are switched off, the card shows a message and nothing is
  deleted.

## Backup under your email (Cloudflare Worker + GitHub repo)

When someone is signed in, FORM backs up their profile and logs (food, water, workouts, split
plans, activities, pinned activities, custom yoga flows, Winter Arc challenge ticks and records,
the coach chat history, and a session in progress) under their **email address**, so signing in
on a new device brings everything back. Signed out, nothing leaves the browser. The backup has
thirteen data fields.

- The site is hosted on **Cloudflare Workers** with static assets, built from the project's
  GitHub repository. Cloudflare serves the built files in `dist/` itself, and `worker/index.ts`
  (the Worker entry named in `wrangler.jsonc`) runs only for `/api/*`: `/api/backup` talks to
  GitHub, `/api/coach` talks to Google Gemini for the AI Coach, `/api/food-photo` talks to
  Google Gemini for food photo recognition, `/api/winter-arc` serves the Winter Arc picks, and
  any other `/api/*` path answers 404 JSON. The app uses hash routing (`#/training`),
  so every page is the same `index.html` and reloading any page works.
- The browser sends the Clerk session token as `Authorization: Bearer …`. The Worker verifies
  it against the Clerk instance's public keys (`${CLERK_ISSUER}/.well-known/jwks.json`) and takes
  the email from the token's `email` claim or, when the instance does not include one, from
  Clerk's `/v1/me` for the same token. No Clerk secret key is used.
- The backup is one JSON file per email: `users/<email>.json` (for example
  `users/asha%40example.com.json`) in the backup GitHub repository, read and written through the
  GitHub Contents API.
- The whole workout log goes into the backup with no trimming. A backup can be up to **4 MB**
  (the Worker answers `413 too_large` above that): roughly five thousand sessions of sets and
  holds. GitHub's contents API only inlines files up to 1 MB, so for a longer backup the Worker
  re-reads the same file as raw bytes; a log that grows past 1 MB keeps loading on a new device.
- On sign-in the app reads the backup. A device with nothing saved yet loads it straight away. A
  device that already has its own data is asked **Load your saved data?** first; Cancel keeps the
  device's data and the Profile card then offers **Back up this device** and **Load saved data**.
  Once in step, every change is pushed automatically after a short pause. The Profile card shows
  the status, and **Delete account** deletes the backup file too.

### One-time setup

1. **On GitHub:** create two repositories (both can be private; the backup one can be empty):
   - the project repository, for example `form`, which holds this code;
   - the backup repository, for example `form-backups`, where each signed-in user gets one file.
2. **In `wrangler.jsonc`:** set `GITHUB_REPO` to `owner/name` of the backup repository, for
   example `"yourname/form-backups"`, and set `GITHUB_BRANCH` if its default branch is not `main`.
   Commit and push that change. `CLERK_ISSUER` is already set to the Clerk instance URL
   (`https://…clerk.accounts.dev`; use the custom domain for a production instance). This file is
   the source of truth for these runtime variables — the dashboard shows them read-only. The
   top-level `name` (`form-fuel`) must match the Worker's name in the Cloudflare dashboard.
3. **Backup token:** create a **fine-grained personal access token** limited to the backup
   repository with **Contents: Read and write** (GitHub → Settings → Developer settings →
   Fine-grained tokens). It is stored only as a secret in Cloudflare (step 4).
4. **On Cloudflare:** connect the project repository to a **Worker** (Workers Builds): in the
   dashboard open **Workers & Pages → Create**, choose the Git import option and pick the
   repository. Workers Builds already knows Bun and `.lock` files, so the settings are:
   - Build command: `bun run build`; deploy command: `npx wrangler deploy` (the default).
   - Worker name: `form-fuel` — it must be the same as `name` in `wrangler.jsonc`, otherwise
     the deploy stops with "The name in your Wrangler configuration file … must match the name
     of your Worker".
   - Under **Settings → Build → Build variables and secrets**, add (optional):
     - `VITE_CLERK_PUBLISHABLE_KEY` — plain build variable, the Clerk publishable key
       (`pk_test_…` or `pk_live_…`). The repository already tracks it in `.env.production`, so set
       this only to override that key (for example after switching to a production Clerk
       instance). It is baked into the browser bundle at build time and is public. (The two
       `VITE_ADSTERRA_BANNER_*` keys from the Ads section go here too.)
   - Under **Settings → Variables and Secrets**, add:
     - `GITHUB_TOKEN` — secret, the token from step 3. The Worker reads it at runtime. Never put
       it in `.env.local`, a `VITE_` variable or any file in the repository.
     - `GEMINI_API_KEY` — secret, the Google Gemini API key for the AI Coach and food photo recognition (see **AI Coach** and **Food photo recognition**).
       `GOOGLE_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` work as alternative secret names.
       Never put it in `.env.local`, a `VITE_` variable or any file in the repository.
5. Push to `main`. Workers Builds runs `bun run build` and then `npx wrangler deploy`, which
   uploads the Worker and the files in `dist/`. Without `GITHUB_REPO` or `GITHUB_TOKEN` the site
   still runs, and the Profile backup card says what is missing.

Local check without GitHub or Cloudflare: `bun run build`, then `bun run dev:worker` (runs
`bunx wrangler dev`, serving the built site and `/api/backup` on `http://localhost:8787`
with the variables from `wrangler.jsonc`; add `--binding GITHUB_TOKEN=…` to try real backups and
`--binding GEMINI_API_KEY=…` to try the AI Coach and food photo recognition). The Vite dev
server proxies `/api` to `http://127.0.0.1:8787` while that is running; otherwise the app notices
there is no backup API and behaves as before, and the Coach tab and the Food photo tab explain
that they are not available in that preview.

Things to know:

- Changing the email with **Manage account** starts a new backup under the new address; the old
  file stays in the repository until you delete it there.
- Backups are last-write-wins: if two devices are both signed in and in step, the later save
  replaces the earlier one.
- The files are plain JSON in your backup repository; only the repository owner and the Worker's
  token can read them.

## Deploy (GitHub → Cloudflare Workers)

`bun run build` produces the site in `dist/`, and `worker/index.ts` is the Worker that serves
`/api/backup`. Cloudflare Workers Builds builds and deploys from GitHub on every push to `main`,
using the settings from step 4 above. The site is then at `https://form-fuel.<your-subdomain>.workers.dev`
(or your custom domain).

- The Worker needs access to the project repository: allow it in the Cloudflare GitHub App prompt
  when you connect the repository.
- `wrangler.jsonc` in the repository is the Worker configuration: `main` is `worker/index.ts`,
  `assets` serves `./dist` and sends `/api/*` to the Worker first, and `vars` holds
  `CLERK_ISSUER`, `GITHUB_REPO`, `GITHUB_BRANCH`. The secrets `GITHUB_TOKEN` and `GEMINI_API_KEY`
  and the build-time `VITE_*` values are set in the Cloudflare dashboard, not in the file.
- If you create the Worker by hand with a different name, either rename it or change `name` in
  `wrangler.jsonc` to match, then push again.
- Any static host (or a plain folder upload of `dist/`) still works for the app and sign-in, but
  `/api` does not exist there, so nothing is backed up and the app quietly skips the backup card.

## Notes

- Estimates only — not medical advice. FORM Coach gives general fitness and nutrition guidance,
  not medical advice. Calories and macros estimated from a photo are a starting point to check
  and edit, not exact values.
- Old saves that still carry chat history, step counts, step length or an account from the
  earlier client-side sign-in (no Clerk user id) are cleaned up automatically on load; those
  features (and their data) have been removed. Winter Arc challenge ticks that match a real
  challenge are kept — the challenge list is back, as YouTube picks (see **Winter Arc
  challenges**).
