import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// FORM is a single-page app. Data lives in the browser; the only server code
// is the optional backup Worker (`worker/index.ts`, `/api/backup`), which the
// dev server proxies to on 127.0.0.1:8787.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Keep the workspace preview host allowed; harmless on other machines.
    allowedHosts: process.env.FREECODE_PREVIEW_HOST ? [process.env.FREECODE_PREVIEW_HOST] : [],
    // `/api/backup` is served by the backup Worker (`bun run dev:worker` on 8787).
    // When it is not running the proxy fails and the app simply skips the backup card.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
});
