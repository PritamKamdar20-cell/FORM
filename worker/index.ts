/**
 * FORM's backup API: `/api/backup` keeps one JSON file per signed-in email
 * address in a GitHub repository, so signing in on a new device brings the
 * profile and logs back.
 *
 * It runs as a Cloudflare Worker with static assets (see `wrangler.jsonc`): the
 * default export at the bottom of this file is the Worker entry, and
 * `assets.run_worker_first` sends `/api/*` to it first. Every other request is
 * served straight from `dist/` by Cloudflare, without running this code.
 *
 * - Identity comes from the Clerk session token the browser sends as
 *   `Authorization: Bearer <token>`. The API verifies it against the
 *   instance's public keys (`${CLERK_ISSUER}/.well-known/jwks.json`) and reads
 *   the email from the token's `email` claim, or from Clerk's `/v1/me` when the
 *   instance does not put the email in the token. No Clerk secret key is used.
 * - Storage goes through the GitHub Contents API with the `GITHUB_TOKEN`
 *   secret (fine-grained token with Contents: read and write) into
 *   `users/<email>.json` on `GITHUB_BRANCH` of `GITHUB_REPO`.
 * - Any other `/api/...` path answers 404 JSON. `handle()` still hands
 *   non-/api requests to `env.ASSETS` when that binding is present (kept for
 *   running the same code as a plain Worker).
 *
 * `handle()` takes its `fetch` and clock as arguments so the check suite can
 * run it against a fake Clerk and a fake GitHub. It also hands non-/api
 * requests to `env.ASSETS` when that binding is present, so the same code
 * still serves the site if it is ever called as a plain Worker entry.
 */
import { decodeProtectedHeader, importJWK, jwtVerify, type JWK, type JWTPayload } from "jose";

import { SCOUT_LIMITS, SCOUT_MONTHS, scoutYouTube, type ScoutMonth } from "./scout";

export interface Env {
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
  /** Clerk instance URL, e.g. https://your-app.clerk.accounts.dev */
  CLERK_ISSUER?: string;
  /** Repository that stores backups as "owner/name". */
  GITHUB_REPO?: string;
  /** Branch of that repository (default "main"). */
  GITHUB_BRANCH?: string;
  /** Secret: fine-grained GitHub token with Contents: read and write. */
  GITHUB_TOKEN?: string;
  /**
   * Optional secret: YouTube Data API v3 key for Arc Scout. Without it the
   * scout reads YouTube's public search results page instead.
   */
  YOUTUBE_API_KEY?: string;
  /**
   * Only for local testing: point the API at a fake GitHub (`wrangler pages
   * dev` + a loopback server). Accepts https URLs and http on 127.0.0.1/localhost;
   * anything else falls back to https://api.github.com.
   */
  GITHUB_API_BASE?: string;
}

export type WorkerDeps = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
};

const GITHUB_API = "https://api.github.com";
const MAX_BODY_BYTES = 512 * 1024;
const JWKS_MIN_AGE_MS = 30_000;

function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function fail(status: number, error: string, message: string): Response {
  return json({ error, message }, status);
}

/** A plain, lower-case email address, or "" when the value is not one. */
export function cleanEmail(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length > 0 && email.length <= 254 && /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/.test(email) ? email : "";
}

/** Where a user's backup lives in the repository: one file per email address. */
export function backupPath(email: string): string {
  return `users/${encodeURIComponent(cleanEmail(email))}.json`;
}

/** The GitHub API root: the real one, or a loopback/https override for local tests. */
export function githubApiBase(env: Env): string {
  const raw = (env.GITHUB_API_BASE ?? "").trim().replace(/\/+$/, "");
  if (/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._/-]*)?$/.test(raw)) return raw;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(raw)) return raw;
  return GITHUB_API;
}

/** The storage settings, or the message that tells the owner what is missing. */
export function repoConfig(env: Env): { repo: string; branch: string; token: string; api: string } | { error: string } {
  const repo = (env.GITHUB_REPO ?? "").trim();
  const branch = (env.GITHUB_BRANCH ?? "").trim() || "main";
  const token = (env.GITHUB_TOKEN ?? "").trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    return { error: "Backups are not set up yet: GITHUB_REPO must be set to owner/name of the repository that stores them." };
  }
  if (!token) {
    return {
      error:
        "Backups are not set up yet: the GITHUB_TOKEN secret is missing. Add a fine-grained GitHub token with Contents: read and write for the backup repository.",
    };
  }
  return { repo, branch, token, api: githubApiBase(env) };
}

/* ------------------------------------------------------------------ Clerk */

const jwksCache = new Map<string, { keys: JWK[]; fetchedAt: number }>();

async function loadJwks(issuer: string, deps: WorkerDeps, force: boolean): Promise<JWK[] | null> {
  const cached = jwksCache.get(issuer);
  if (cached && !force) return cached.keys;
  if (cached && deps.now() - cached.fetchedAt < JWKS_MIN_AGE_MS) return cached.keys;
  let res: Response;
  try {
    res = await deps.fetch(`${issuer}/.well-known/jwks.json`, { headers: { accept: "application/json" } });
  } catch {
    return cached?.keys ?? null;
  }
  if (!res.ok) return cached?.keys ?? null;
  const body = (await res.json().catch(() => null)) as { keys?: unknown } | null;
  const keys = Array.isArray(body?.keys)
    ? (body.keys as JWK[]).filter((k) => k && typeof k === "object" && (k as { kty?: string }).kty === "RSA")
    : [];
  if (keys.length === 0) return cached?.keys ?? null;
  jwksCache.set(issuer, { keys, fetchedAt: deps.now() });
  return keys;
}

export type VerifyResult =
  | { ok: true; sub: string; claims: JWTPayload }
  | { ok: false; status: number; error: string; message: string };

/** Checks a Clerk session token against the instance's public keys. */
export async function verifyClerkToken(token: string, env: Env, deps: WorkerDeps): Promise<VerifyResult> {
  const issuer = (env.CLERK_ISSUER ?? "").trim().replace(/\/+$/, "");
  if (!issuer) {
    return {
      ok: false,
      status: 503,
      error: "not_configured",
      message: "Backups are not set up yet: CLERK_ISSUER must be the Clerk instance URL, for example https://your-app.clerk.accounts.dev.",
    };
  }
  const invalid: VerifyResult = { ok: false, status: 401, error: "unauthorized", message: "Your session is not valid. Sign in again." };
  let kid = "";
  try {
    kid = decodeProtectedHeader(token).kid ?? "";
  } catch {
    return invalid;
  }
  if (!kid) return invalid;
  const pick = (keys: JWK[] | null) => keys?.find((k) => (k as { kid?: string }).kid === kid) ?? null;
  let jwk = pick(await loadJwks(issuer, deps, false));
  if (!jwk) jwk = pick(await loadJwks(issuer, deps, true));
  if (!jwk) {
    return { ok: false, status: 502, error: "clerk_unreachable", message: "Clerk's sign-in keys could not be fetched. Try again in a moment." };
  }
  try {
    const key = await importJWK(jwk, "RS256");
    const { payload } = await jwtVerify(token, key, { issuer, algorithms: ["RS256"] });
    const sub = typeof payload.sub === "string" ? payload.sub : "";
    if (!/^user_[A-Za-z0-9]+$/.test(sub)) return invalid;
    return { ok: true, sub, claims: payload };
  } catch {
    return invalid;
  }
}

/**
 * The email address a Clerk account is stored under: the token's `email`
 * claim when the instance includes one, otherwise the primary email from
 * Clerk's `/v1/me` for the same session token.
 */
type ClerkMe = {
  email_addresses?: { id?: string; email_address?: string }[];
  primary_email_address_id?: string;
};

export async function resolveEmail(token: string, claims: JWTPayload, issuer: string, deps: WorkerDeps): Promise<string> {
  const fromToken = cleanEmail((claims as Record<string, unknown>).email);
  if (fromToken) return fromToken;
  let me: ClerkMe | null = null;
  try {
    const res = await deps.fetch(`${issuer}/v1/me`, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    if (!res.ok) return "";
    me = (await res.json().catch(() => null)) as ClerkMe | null;
  } catch {
    return "";
  }
  const list = Array.isArray(me?.email_addresses) ? me!.email_addresses : [];
  const primary = list.find((e) => e && e.id === me?.primary_email_address_id) ?? list[0];
  return cleanEmail(primary?.email_address);
}

/* ----------------------------------------------------------------- GitHub */

type RepoCfg = { repo: string; branch: string; token: string; api: string };
type GhFailure = { ok: false; status: number; error: string; message: string };

function ghHeaders(token: string, withBody = false): Record<string, string> {
  return {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "form-backup",
    ...(withBody ? { "content-type": "application/json" } : {}),
  };
}

function contentsUrl(cfg: RepoCfg, path: string): string {
  return `${cfg.api}/repos/${cfg.repo}/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`;
}

function ghMessage(status: number, doing: string): string {
  if (status === 401) return "GitHub refused the backup token (GITHUB_TOKEN). Check that it is valid and has not expired.";
  if (status === 403) return "GitHub refused the backup repository (GITHUB_TOKEN needs Contents: read and write on it).";
  if (status === 404) return `The backup repository or branch was not found while ${doing}. Check GITHUB_REPO and GITHUB_BRANCH.`;
  return `GitHub answered ${status} while ${doing}. Try again in a moment.`;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64.replace(/\s+/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

type Stored = { ok: true; sha: string; doc: Record<string, unknown> | null } | GhFailure;

async function readBackup(cfg: RepoCfg, path: string, deps: WorkerDeps): Promise<Stored> {
  let res: Response;
  try {
    res = await deps.fetch(contentsUrl(cfg, path), { headers: ghHeaders(cfg.token) });
  } catch {
    return { ok: false, status: 502, error: "github_unreachable", message: "GitHub could not be reached. Check your connection and try again." };
  }
  if (res.status === 404) return { ok: true, sha: "", doc: null };
  if (!res.ok) return { ok: false, status: 502, error: "github_error", message: ghMessage(res.status, "reading the backup") };
  const body = (await res.json().catch(() => null)) as { type?: string; sha?: string; content?: string } | null;
  if (!body || body.type !== "file" || typeof body.sha !== "string" || typeof body.content !== "string") {
    return { ok: false, status: 502, error: "bad_backup", message: "The backup file in the repository could not be read." };
  }
  let doc: unknown = null;
  try {
    doc = JSON.parse(fromBase64(body.content));
  } catch {
    doc = null;
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { ok: false, status: 502, error: "bad_backup", message: "The backup file in the repository is not valid JSON." };
  }
  return { ok: true, sha: body.sha, doc: doc as Record<string, unknown> };
}

async function writeBackup(
  cfg: RepoCfg,
  path: string,
  docText: string,
  sha: string,
  deps: WorkerDeps,
): Promise<{ ok: true; sha: string } | GhFailure> {
  let res: Response;
  try {
    res = await deps.fetch(contentsUrl(cfg, path), {
      method: "PUT",
      headers: ghHeaders(cfg.token, true),
      body: JSON.stringify({
        message: `FORM backup: ${path}`,
        content: toBase64(docText),
        branch: cfg.branch,
        ...(sha ? { sha } : {}),
      }),
    });
  } catch {
    return { ok: false, status: 502, error: "github_unreachable", message: "GitHub could not be reached. Check your connection and try again." };
  }
  if (!res.ok) {
    const status = res.status === 409 || res.status === 422 ? 409 : 502;
    return {
      ok: false,
      status,
      error: status === 409 ? "conflict" : "github_error",
      message: status === 409 ? "The backup changed at the same moment. Try again." : ghMessage(res.status, "saving the backup"),
    };
  }
  const body = (await res.json().catch(() => null)) as { content?: { sha?: string } } | null;
  return { ok: true, sha: body?.content?.sha ?? "" };
}

/* ------------------------------------------------------------------ routes */

/**
 * Keeps only the twelve data fields of a backup, in a fixed order, or returns
 * null when the shape is wrong (the browser's Clerk snapshot is never stored).
 * Backups saved before pinned activities, custom flows or Winter Arc progress
 * existed have no `pins` / `flows` / `arcChallenges` / `arcPicks` and load with
 * empty ones.
 */
/** Shape of a saved Winter Arc tick: "<season>:<challenge slug>" or "<season>:<month>:pick:<videoId>". */
const ARC_TICK = /^\d{4}–\d{2}:(?:[a-z0-9-]{1,40}|(?:november|december|january|february):pick:[A-Za-z0-9_-]{11})$/;

export function cleanData(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const isRecord = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  const profile = src.profile === null || src.profile === undefined ? null : isRecord(src.profile) ? src.profile : undefined;
  const active = src.active === null || src.active === undefined ? null : isRecord(src.active) ? src.active : undefined;
  if (profile === undefined || active === undefined) return null;
  if (!Array.isArray(src.food) || !Array.isArray(src.workouts) || !Array.isArray(src.plans) || !Array.isArray(src.activities)) return null;
  if (!isRecord(src.water)) return null;
  const pins = Array.isArray(src.pins) ? src.pins.filter((v): v is string => typeof v === "string").slice(0, 50) : [];
  const arcPicks = Array.isArray(src.arcPicks)
    ? src.arcPicks
        .filter((v): v is Record<string, unknown> => isRecord(v))
        .map((p) => ({
          monthKey: typeof p.monthKey === "string" ? p.monthKey : "",
          videoId: typeof p.videoId === "string" ? p.videoId : "",
          title: typeof p.title === "string" ? p.title.slice(0, 140) : "",
          channel: typeof p.channel === "string" ? p.channel.slice(0, 80) : "",
          task: typeof p.task === "string" ? p.task.slice(0, 160) : "",
          addedAt: typeof p.addedAt === "number" && Number.isFinite(p.addedAt) && p.addedAt > 0 ? Math.round(p.addedAt) : 0,
        }))
        .filter((p) => /^\d{4}–\d{2}:(november|december|january|february)$/.test(p.monthKey) && /^[A-Za-z0-9_-]{11}$/.test(p.videoId) && p.title.trim() !== "" && p.channel.trim() !== "" && p.task.trim() !== "")
        .slice(-24)
    : [];
  const rawTicks: Record<string, unknown> | null = src.arcChallenges && typeof src.arcChallenges === "object" && !Array.isArray(src.arcChallenges) ? (src.arcChallenges as Record<string, unknown>) : null;
  const arcChallenges: Record<string, true> = {};
  if (rawTicks) {
    let kept = 0;
    for (const [key, value] of Object.entries(rawTicks)) {
      if (value !== true || !ARC_TICK.test(key)) continue;
      arcChallenges[key] = true;
      if ((kept += 1) >= 400) break;
    }
  }
  const flows = Array.isArray(src.flows)
    ? src.flows
        .filter((v): v is Record<string, unknown> => isRecord(v))
        .map((f) => ({
          id: typeof f.id === "string" ? f.id : "",
          name: typeof f.name === "string" ? f.name : "",
          rest: typeof f.rest === "number" && Number.isFinite(f.rest) ? f.rest : 15,
          minutes: typeof f.minutes === "number" && Number.isFinite(f.minutes) ? f.minutes : 1,
          exercises: Array.isArray(f.exercises) ? f.exercises.filter((v): v is string => typeof v === "string").slice(0, 50) : [],
          createdAt: typeof f.createdAt === "number" && Number.isFinite(f.createdAt) ? f.createdAt : 0,
        }))
        .filter((f) => f.id !== "" && f.name !== "" && f.exercises.length > 0)
        .slice(0, 50)
    : [];
  return {
    profile,
    onboarded: src.onboarded === true,
    food: src.food,
    water: src.water,
    workouts: src.workouts,
    active,
    plans: src.plans,
    activities: src.activities,
    pins,
    flows,
    arcChallenges,
    arcPicks,
  };
}

export async function handleBackup(request: Request, env: Env, deps: WorkerDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "PUT" && method !== "DELETE") {
    return json({ error: "method_not_allowed", message: "Use GET, PUT or DELETE." }, 405, { allow: "GET, PUT, DELETE" });
  }
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim() ?? "";
  if (!token) return fail(401, "unauthorized", "Sign in first.");
  const verified = await verifyClerkToken(token, env, deps);
  if (!verified.ok) return fail(verified.status, verified.error, verified.message);
  const issuer = (env.CLERK_ISSUER ?? "").trim().replace(/\/+$/, "");
  const email = await resolveEmail(token, verified.claims, issuer, deps);
  if (!email) {
    return fail(
      409,
      "no_email",
      "Your Clerk account has no email address, so there is nowhere to save the backup. Add an email address in Manage account.",
    );
  }
  const cfg = repoConfig(env);
  if ("error" in cfg) return fail(503, "not_configured", cfg.error);
  const path = backupPath(email);

  if (method === "GET") {
    const stored = await readBackup(cfg, path, deps);
    if (!stored.ok) return fail(stored.status, stored.error, stored.message);
    if (!stored.doc) return fail(404, "not_found", "No backup is saved for this email yet.");
    return json({ backup: stored.doc });
  }

  if (method === "DELETE") {
    const stored = await readBackup(cfg, path, deps);
    if (!stored.ok) return fail(stored.status, stored.error, stored.message);
    if (!stored.doc) return json({ deleted: false });
    let res: Response;
    try {
      res = await deps.fetch(contentsUrl(cfg, path), {
        method: "DELETE",
        headers: ghHeaders(cfg.token, true),
        body: JSON.stringify({ message: `FORM backup: delete ${path}`, sha: stored.sha, branch: cfg.branch }),
      });
    } catch {
      return fail(502, "github_unreachable", "GitHub could not be reached. Check your connection and try again.");
    }
    if (!res.ok && res.status !== 404) return fail(502, "github_error", ghMessage(res.status, "deleting the backup"));
    return json({ deleted: true });
  }

  // PUT: the browser sends { data } and the API stamps who and when.
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return fail(413, "too_large", "This backup is too large to save (the limit is 512 KB).");
  }
  let body: { data?: unknown } | null = null;
  try {
    body = JSON.parse(raw) as { data?: unknown };
  } catch {
    body = null;
  }
  const data = cleanData(body?.data);
  if (!data) return fail(400, "bad_request", "Send { data: { profile, onboarded, food, water, workouts, active, plans, activities } }.");
  const doc = { app: "form", version: 1, email, userId: verified.sub, updatedAt: deps.now(), data };
  const docText = JSON.stringify(doc);

  // Read first for the file's sha; retry once if someone else wrote in between.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const stored = await readBackup(cfg, path, deps);
    if (!stored.ok) return fail(stored.status, stored.error, stored.message);
    const written = await writeBackup(cfg, path, docText, stored.sha, deps);
    if (written.ok) return json({ backup: doc });
    if (written.error !== "conflict" || attempt === 1) return fail(written.status, written.error, written.message);
  }
  return fail(409, "conflict", "The backup changed at the same moment. Try again.");
}

/**
 * Arc Scout: `GET /api/winter-arc/scout?month=december&season=2026–27&exclude=<ids>&limit=4`.
 * Read-only and needs no sign-in. Answers `{ month, season, source, picks }`
 * with the ranked YouTube picks (see worker/scout.ts), or 502 when YouTube
 * cannot be reached at all.
 */
export async function handleScout(request: Request, env: Env, deps: WorkerDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") return fail(405, "method_not_allowed", "Use GET.");
  const url = new URL(request.url);
  const q = url.searchParams;
  const month = q.get("month") ?? "";
  if (!SCOUT_MONTHS.includes(month as ScoutMonth)) {
    return fail(400, "bad_request", "Send ?month=november, december, january or february.");
  }
  const rawSeason = q.get("season") ?? "";
  const season = /^\d{4}–\d{2}$/.test(rawSeason) ? rawSeason : "";
  const exclude = (q.get("exclude") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => /^[A-Za-z0-9_-]{11}$/.test(v))
    .slice(0, SCOUT_LIMITS.maxExclude);
  const rawLimit = Number(q.get("limit") ?? SCOUT_LIMITS.defaultLimit);
  const limit = Number.isFinite(rawLimit) ? Math.min(SCOUT_LIMITS.maxLimit, Math.max(1, Math.floor(rawLimit))) : SCOUT_LIMITS.defaultLimit;

  const outcome = await scoutYouTube({
    month: month as ScoutMonth,
    now: new Date(deps.now()),
    exclude,
    limit,
    apiKey: env.YOUTUBE_API_KEY?.trim() || undefined,
    // WorkerDeps.fetch takes a URL string; widen it back to the standard fetch shape for the scout.
    fetchImpl: ((input: RequestInfo | URL, init?: RequestInit) =>
      deps.fetch(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url, init)) as typeof fetch,
  });
  if (!outcome.ok) {
    return json({ error: "youtube_unreachable", message: "Arc Scout couldn't reach YouTube just now. Try again in a minute." }, 502);
  }
  return json({
    month,
    season,
    source: outcome.source,
    queries: outcome.queries,
    picks: outcome.picks,
  });
}

export async function handle(request: Request, env: Env, deps: Partial<WorkerDeps> = {}): Promise<Response> {
  const d: WorkerDeps = {
    fetch: deps.fetch ?? ((input, init) => fetch(input, init)),
    now: deps.now ?? (() => Date.now()),
  };
  const url = new URL(request.url);
  if (url.pathname === "/api/backup") return handleBackup(request, env, d);
  if (url.pathname === "/api/winter-arc/scout") return handleScout(request, env, d);
  if (url.pathname.startsWith("/api/")) return fail(404, "not_found", "Unknown API route.");
  if (env.ASSETS) return env.ASSETS.fetch(request);
  return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
}

/**
 * Worker entry (see `wrangler.jsonc`). Cloudflare runs this for `/api/*` first
 * and serves everything else from `dist/` itself; `handle()` answers the API
 * and falls back to `env.ASSETS` for any other request that reaches it.
 */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env);
  },
};
