import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// FORM is a single-page app. Data lives in the browser; the only server code
// is the backup API (`worker/index.ts`, run as a Cloudflare Worker on
// `/api/backup`; `/api/*` is sent to it first by `wrangler.jsonc`). The dev
// server proxies `/api` to `bun run dev:worker` on 127.0.0.1:8787 when it is running.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Keep the workspace preview host allowed; harmless on other machines.
    allowedHosts: process.env.FREECODE_PREVIEW_HOST ? [process.env.FREECODE_PREVIEW_HOST] : [],
    // `/api/backup` is served locally by `bun run dev:worker` (wrangler dev)
    // on 8787. When it is not running the proxy fails and the app simply skips
    // the backup card.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
});
