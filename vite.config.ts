import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// FORM is a static single-page app: everything is saved in the browser, so
// there is no server, no API and no secrets.
// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Keep the workspace preview host allowed; harmless on other machines.
    allowedHosts: process.env.FREECODE_PREVIEW_HOST ? [process.env.FREECODE_PREVIEW_HOST] : [],
  },
});
