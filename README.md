# FORM — fitness tracker

A personal fitness web app: BMI, calorie & macro targets, water, a food log with photo meal ID, a
training logger with form demos and custom plans, an AI coach with saved chat history, an
optional Winter Arc season (December – February), and optional accounts that sync your log.

Built with React 19, TypeScript and Vite, with a small server layer:

- `shared/` — logic shared by the dev server and the deployed server (accounts + OTP, AI coach,
  photo meals, email/SMS delivery)
- `server/devStore.ts` — file-backed account store for local development (`.data/accounts.json`)
- `worker/` — the Cloudflare Worker that serves the built app and the `/api/*` routes; accounts
  live in D1 (`worker/schema.sql`)
- `scripts/verify*.ts` — the automated check suites (no network, no credentials needed)

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # all check suites
bun run build      # type-check + production build into dist/
```

With no AI key set, the dev server starts a small local model for the coach (text only; photo
meal ID needs a real key). Codes are never printed to the screen: without an email or SMS provider
configured, sign-up says delivery is not configured.

## Features that need server secrets

Secrets are read from the server environment only and never reach the browser bundle. Save them
in the host's secret settings, never in a file in this repository.

| Feature | Secret names | Notes |
| --- | --- | --- |
| AI coach, photo meals | `GEMINI_API_KEY` (optional backup: `GROQ_API_KEY`) | |
| Email verification codes | `PLUNK_API_KEY`, `FORM_MAIL_FROM` | Open-source [Plunk](https://github.com/useplunk/plunk): `PLUNK_API_KEY` is a secret key (`sk_...`); the sender's domain must be verified in Plunk. Optional `PLUNK_API_URL` for a self-hosted Plunk. Resend (`RESEND_API_KEY`) is used only when Plunk is not configured |
| SMS verification codes | `SMS_GATEWAY_USERNAME`, `SMS_GATEWAY_PASSWORD` | Free, open-source [SMS Gateway for Android](https://github.com/capcom6/android-sms-gateway): texts from your own Android phone's SIM. Optional `SMS_GATEWAY_URL` (Local Server) and `SMS_GATEWAY_DEVICE_ID` |
| SMS (alternative) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Used only when the phone gateway is not configured |

`GET /api/health` reports which parts are live on a deployment:
`{ ok, ai, provider, reason, delivery: { email, phone }, database }`.

Accounts on the deployed Worker also need a D1 database: create one
(`npx wrangler d1 create form-accounts`), apply `worker/schema.sql`, then uncomment and fill in
`d1_databases` in `wrangler.jsonc`.

## Deploy

The app is a Cloudflare Worker with static assets (`wrangler.jsonc`):

```sh
bun run build
npx wrangler deploy
```

GitHub Pages alone cannot host it — Pages only serves static files, so `/api/*` (accounts, AI
coach, photo meals, sync) would not run there.
