# FORM — fitness tracker

A simple personal fitness web app: BMI, calorie & macro targets, water, a food log, a training
logger with form demos and custom plans, activities, steps from the distance you walk, and a
Winter Arc season (December – February).

Everything is saved in the browser (`localStorage`). There is no server, no account, no AI and no
API keys: build the app and host the `dist/` folder on any static host.

Built with React 19, TypeScript and Vite.

## Pages

- **Today** — energy budget, macros, water, today's training, seven-day intake, Winter Arc card and steps.
- **Nutrition** — calorie and macro summary, meals, seven-day chart, a meal plan that follows your diet choice (non-veg, veg or vegan), and a food library / custom-entry log.
- **Water** — daily hydration goal, logged a glass at a time.
- **Training** — ready-made sessions, live session logger, exercise library with a reference photo and an anatomy plate showing the worked muscles (red = primary, yellow = supporting), custom plan builder, activities and history.
- **Profile** — name, date of birth, body numbers, goal, units, diet, step length and a reset button.
- **About** — who builds FORM and how to get in touch.

## Run locally

```sh
bun install
bun run dev        # http://localhost:3000
bun run verify     # calculation, content and simple-site checks (no network needed)
bun run lint       # oxlint
bun run build      # type-check + production build into dist/
```

## Deploy

`bun run build` produces a static site in `dist/`. Upload that folder to any static host
(GitHub Pages, Netlify, Vercel, Cloudflare Pages, or Freecode Publish).

## Notes

- Estimates only — not medical advice.
- Steps come from distance ÷ your step length; there is no sensor or wearable connection.
- Old saves that still carry chat history or account fields are cleaned up automatically on load.
