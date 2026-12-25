# FORM — fitness tracker

A simple personal fitness web app: BMI, calorie & macro targets, water, a food log, a training
logger with form demos and custom plans, and activity logs for games, yoga and other activity.

Everything is saved in the browser (`localStorage`). There is no server of our own, no AI and no
backend secrets: build the app and host the `dist/` folder on any static host. Signing in with
Google or Apple through Clerk is optional, and your profile and logs never leave the browser.

Built with React 19, TypeScript and Vite.

## Pages

- **Today** — energy budget, macros, water, seven-day intake and today's meals.
- **Nutrition** — calorie and macro summary, meals, seven-day chart, water today, and a food library / custom-entry log.
- **Water** — daily hydration goal, logged a glass at a time.
- **Training** — split into four divisions:
  - **Gym / calisthenics** — live session logger and **Custom session + split** (below), plus the exercise library with a reference photo and an anatomy plate showing the worked muscles (red = primary, yellow = supporting).
  - **Games** — team and racket sports such as football, cricket, basketball, badminton and tennis.
  - **Yoga** — ready-made yoga flows, the yoga pose library, and a log for yoga and pilates classes.
  - **Other activity** — walks, runs, swims, rides, winter days and studio classes.

  Every division counts toward the same week, today's log and session history.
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

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # calculation, content, Worker backup and simple-site checks (no network needed)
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
   production) from the Clerk dashboard, put it in a `.env.local` file in the project root (it is
   gitignored) and restart the dev server:

   ```sh
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
   ```

5. Never put the **Secret Key** (`sk_test_…` / `sk_live_…`) in `.env.local`, in a `VITE_`
   variable or anywhere in this project. Vite bakes `VITE_` values into the public bundle, and
   FORM does not need Clerk's secret key at all: the backup Worker checks session tokens against
   Clerk's public keys (`/.well-known/jwks.json`).

Vite bakes the publishable key into the static bundle at build time, so set the same variable in
your host's build environment before the production build. A development key (`pk_test_…`) works
on `localhost` and preview hosts; a production key (`pk_live_…`) only works on the production
domain you configured for the Clerk instance in its dashboard (**Domains**).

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

**Changing or deleting the account**

- **Manage account** on the card opens Clerk's own account window. There a signed-in person can
  change their email address, username (their user ID), phone number and password — each change is
  verified by Clerk — and manage their connected sign-in methods. The card's rows update by
  themselves when they come back.
- **Delete account** asks for confirmation, deletes the backup file saved under the email (when
  the backup Worker is set up) and then deletes the Clerk user (username, email, phone number and
  password). The profile and logs on this device are left exactly as they are, and the saved
  account snapshot is removed.
- Dashboard settings behind these: under **User & Authentication → User model**, switch on
  **Allow users to delete their accounts** (needed for deleting from Clerk's window too) and make
  sure email address, phone number and username are editable (not restricted under
  **Restrict changes**). If deletions are switched off, the card shows a message and nothing is
  deleted.

## Backup under your email (Worker + GitHub repo)

When someone is signed in, FORM backs up their profile and logs (food, water, workouts, split
plans, activities, and a session in progress) under their **email address**, so signing in on a
new device brings everything back. Signed out, nothing leaves the browser.

- The site is served by the small Worker in `worker/index.ts` (configured in `wrangler.jsonc`):
  static files come from `dist/`, and only `/api/*` reaches the Worker.
- The browser sends the Clerk session token as `Authorization: Bearer …`. The Worker verifies it
  against the Clerk instance's public keys (`${CLERK_ISSUER}/.well-known/jwks.json`) and takes the
  email from the token's `email` claim or, when the instance does not include one, from Clerk's
  `/v1/me` for the same token. No Clerk secret key is used.
- The backup is one JSON file per email: `users/<email>.json` (for example
  `users/asha%40example.com.json`) in the GitHub repository, read and written through the GitHub
  Contents API.
- On sign-in the app reads the backup. A device with nothing saved yet loads it straight away. A
  device that already has its own data is asked **Load your saved data?** first; Cancel keeps the
  device's data and the Profile card then offers **Back up this device** and **Load saved data**.
  Once in step, every change is pushed automatically after a short pause. The Profile card shows
  the status, and **Delete account** deletes the backup file too.

To switch it on:

1. Create a **private** GitHub repository for backups (any name, any branch — set `GITHUB_BRANCH`
   to the branch name if it is not `main`). It can be empty: the Worker creates `users/` and the
   file itself.
2. Create a **fine-grained personal access token** limited to that repository with
   **Contents: Read and write** (GitHub → Settings → Developer settings → Fine-grained tokens).
3. Save the token as `GITHUB_TOKEN` in this workspace's Project Secrets form. It is a Worker
   secret — never put it in `.env.local`, a `VITE_` variable or any file in the repository.
4. In `wrangler.jsonc`, set `GITHUB_REPO` to `owner/name` (in `vars`, `env.development.vars` and
   `env.production.vars`) and `GITHUB_BRANCH` if needed. `CLERK_ISSUER` is already set to the Clerk
   instance URL (`https://…clerk.accounts.dev`; use the custom domain for a production instance).
   `GITHUB_TOKEN` is listed in `secrets.required` for the root and both environments.
5. Run `bun run build`, then press **Publish** in the workspace panel. Without `GITHUB_REPO` or
   `GITHUB_TOKEN` the site still runs and the Profile card says what is missing.

Local check without a GitHub repository: `bun run build`, then `bun run dev:worker` (runs
`bunx wrangler dev`, serving the built site and `/api/backup` on `http://localhost:8787`). The Vite
dev server proxies `/api` to `http://127.0.0.1:8787` while that is running; otherwise the app
notices there is no backup Worker and behaves as before.

Things to know:

- Changing the email with **Manage account** starts a new backup under the new address; the old
  file stays in the repository until you delete it there.
- Backups are last-write-wins: if two devices are both signed in and in step, the later save
  replaces the earlier one.
- The files are plain JSON in your repository; only the repository owner and the Worker's token
  can read them.

## Deploy

`bun run build` produces the site in `dist/`. The Worker (`wrangler.jsonc`, entry
`worker/index.ts`) serves `dist/` and `/api/backup`, so deploy the project as a Worker — Freecode
Publish does this from the workspace panel. If you want sign-in switched on, set
`VITE_CLERK_PUBLISHABLE_KEY` in the host's build settings before building, and make sure the backup
steps above are done.

Static-only hosts (any folder upload of `dist/`) still work for the app and sign-in, but `/api`
does not exist there, so nothing is backed up and the app quietly skips the backup card.

## Notes

- Estimates only — not medical advice.
- Old saves that still carry chat history, step counts, step length, Winter Arc fields or an
  account from the earlier client-side sign-in (no Clerk user id) are cleaned up automatically on
  load; those features (and their data) have been removed.
