/**
 * Cloudflare Pages Function for `/api/*`.
 *
 * Pages routes every `/api/...` request here (only those paths — see
 * `public/_routes.json`), and the work itself lives in `worker/index.ts` so the
 * check suite can run it without the Pages runtime: `/api/backup` handles GET,
 * PUT and DELETE, and any other `/api/...` path answers 404 JSON.
 *
 * Every other path never reaches this function: Pages serves the built site
 * from `dist/` itself and falls back to `index.html` for client-side routes.
 */
import { handle, type Env } from "../../worker/index";

type PagesContext = {
  request: Request;
  env: Env;
};

export const onRequest = (context: PagesContext): Promise<Response> => handle(context.request, context.env);
