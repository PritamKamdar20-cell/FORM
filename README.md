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
  - **Gym / calisthenics** — live session logger (custom sessions and plan days), saved plans, custom plan builder, and the exercise library with a reference photo and an anatomy plate showing the worked muscles (red = primary, yellow = supporting).
  - **Games** — team and racket sports such as football, cricket, basketball, badminton and tennis.
  - **Yoga** — ready-made yoga flows, the yoga pose library, and a log for yoga and pilates classes.
  - **Other activity** — walks, runs, swims, rides, winter days and studio classes.

  Every division counts toward the same week, today's log and session history.
- **Profile** — optional Clerk sign-in (Google or Apple), name, date of birth, body numbers, goal, units and diet.
- **About** — who builds FORM and how to get in touch.

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # calculation, content and simple-site checks (no network needed)
bun run lint       # oxlint
bun run build      # type-check + production build into dist/
```

## Sign in with Clerk (optional)

Sign-in only tells FORM who is using the app on this screen. It is handled by
[Clerk](https://clerk.com) with Google or Apple (whichever you enable): Clerk holds the session for
this browser, while your profile and logs stay in this browser's `localStorage` and are never
uploaded. Without a publishable key the app still runs and the Sign in button is simply switched
off.

1. Create a free application at [dashboard.clerk.com](https://dashboard.clerk.com).
2. Open **User & Authentication → Social Connections** and switch on **Google** and **Apple**.
   Clerk's shared development credentials are enough for local and preview testing; a production
   instance needs your own Google / Apple credentials entered there.
3. Copy the **Publishable Key** (`pk_test_…` for a development instance, `pk_live_…` for
   production) from the Clerk dashboard, put it in a `.env.local` file in the project root (it is
   gitignored) and restart the dev server:

   ```sh
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_your_key_here
   ```

4. Never put the **Secret Key** (`sk_test_…` / `sk_live_…`) in `.env.local`, in a `VITE_`
   variable or anywhere in this project. Vite bakes `VITE_` values into the public bundle, and
   Clerk's secret key belongs on a server, which FORM does not have and does not need.

Vite bakes the publishable key into the static bundle at build time, so set the same variable in
your host's build environment before the production build. A development key (`pk_test_…`) works
on `localhost` and preview hosts; a production key (`pk_live_…`) only works on the production
domain you configured for the Clerk instance in its dashboard (**Domains**).

**Where the account lives**

The signed-in session (name, email, avatar, provider) is held by Clerk for this browser. The
account card on Profile shows it straight from Clerk, so FORM keeps no copy of the account in its
own saved data. **Sign out** on the card ends the session after a confirmation; your profile and
logs stay exactly as they are. Clearing browser data also signs you out.

## Deploy

`bun run build` produces a static site in `dist/`. Upload that folder to any static host
(GitHub Pages, Netlify, Vercel, Cloudflare Pages, or Freecode Publish). If you want sign-in
switched on, set `VITE_CLERK_PUBLISHABLE_KEY` in the host's build settings before building.

## Notes

- Estimates only — not medical advice.
- Old saves that still carry chat history, step counts, step length, Winter Arc fields or an
  account from the earlier client-side sign-in are cleaned up automatically on load; those
  features (and their data) have been removed.
