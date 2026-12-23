# FORM — fitness tracker

A simple personal fitness web app: BMI, calorie & macro targets, water, a food log, a training
logger with form demos and custom plans, and activity logs for games, yoga and other activity.

Everything is saved in the browser (`localStorage`). There is no server, no AI and no backend
secrets: build the app and host the `dist/` folder on any static host. Signing in with Google or
Apple is optional and also happens entirely in the browser.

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
- **Profile** — optional Google / Apple sign-in, name, date of birth, body numbers, goal, units and diet.
- **About** — who builds FORM and how to get in touch.

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # calculation, content and simple-site checks (no network needed)
bun run lint       # oxlint
bun run build      # type-check + production build into dist/
```

## Sign in with Google and Apple (optional)

Sign-in only tells FORM who is using the app on this screen. Your profile and logs stay in this
browser on this device and are never uploaded. Both buttons stay disabled until their public
client ids are configured, and nothing here is a secret.

Create a `.env.local` file in the project root (it is gitignored) and restart the dev server:

```sh
VITE_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
VITE_APPLE_SERVICE_ID=com.example.form.web
# Optional. Defaults to the page URL without the #fragment.
VITE_APPLE_REDIRECT_URI=https://your-site.example/
```

Vite bakes these values into the static bundle at build time, so set the same variables in your
host's build environment before the production build.

**Google**

1. In Google Cloud Console, create or pick a project, then open *APIs & Services → Credentials*
   and create an **OAuth client ID** of type *Web application*.
2. Add every origin where FORM is served (for example `http://localhost:3000` and
   `https://your-site.example`) to **Authorized JavaScript origins**. No redirect URI is needed.
3. Copy the client ID into `VITE_GOOGLE_CLIENT_ID`.

Only the client ID is needed. If you download the OAuth client JSON from Google Cloud it also
contains a **client secret** — FORM never uses it (the token flow runs in the browser), so do not
put it in `.env.local` or anywhere in this project. If a secret was ever shared or committed,
reset it in Google Cloud Console (*Credentials → your OAuth client → Reset secret*); the client
ID keeps working.

If sign-in closes straight away with "was cancelled", open the browser console or the popup to
check for *no registered origin* / *origin_mismatch*: the address you are viewing FORM on is not
yet listed under **Authorized JavaScript origins** (the preview is on a `*.freecode.build`
address as well as `http://localhost:3000` in local dev — add every origin you use).

FORM uses Google Identity Services' token flow with the `openid email profile` scope, then reads
the basic profile (id, email, name, picture) from Google's userinfo endpoint.

**Apple**

1. In the Apple Developer portal, create a **Services ID** (not an App ID) and enable
   *Sign in with Apple* for it.
2. Register the domain FORM is served on and set the **Return URL** to the page URL without a
   hash or query, for example `https://your-site.example/`.
3. Put the Services ID in `VITE_APPLE_SERVICE_ID` and, if the Return URL differs from the page
   URL, the same URL in `VITE_APPLE_REDIRECT_URI`.

Apple's popup must run on HTTPS or `localhost`. It returns an ID token (a JWT) that FORM checks
in the browser against Apple's published signing keys — signature, issuer, audience and expiry —
before the account is kept.

**Where the account lives**

There is no backend, so the account (provider, subject id, name, email and optional picture) is
stored only in this browser's `localStorage`, next to the rest of FORM's data. **Sign out**
forgets it; clearing browser data signs you out.

## Deploy

`bun run build` produces a static site in `dist/`. Upload that folder to any static host
(GitHub Pages, Netlify, Vercel, Cloudflare Pages, or Freecode Publish). If you want sign-in
switched on, set the `VITE_` variables above in the host's build settings (and register the
deployed origin with Google and Apple) before building.

## Notes

- Estimates only — not medical advice.
- Old saves that still carry chat history, step counts, step length or Winter Arc fields are
  cleaned up automatically on load; those features (and their data) have been removed.
