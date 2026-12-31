/**
 * FORM's Worker API:
 * - `/api/backup` keeps one JSON file per signed-in email address in a GitHub
 *   repository, so signing in on a new device brings the profile and logs back.
 * - `/api/coach` asks Google Gemini for a coaching reply using the signed-in
 *   user's FORM snapshot (see `worker/coach.ts`).
 * - `/api/food-photo` asks Google Gemini to recognise the food in one photo
 *   and estimate its portion and macros (see `worker/foodPhoto.ts`).
 * - `/api/winter-arc` serves this season's Winter Arc picks from KV/YouTube.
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
import { ensureArcPicks, readAllArcPicks, readArcPicks, repickArcPicks, SEASON_KEY, visibleArcMonths, type ArcKv } from "./winterArc";
import { WINTER_ARC_MONTHS, winterArcStatus } from "../src/data/winterArc";
import {
  buildCoachPrompt,
  callGemini,
  MAX_COACH_BODY,
  resolveGeminiKey,
  sanitizeCoachRequest,
  type CoachErrorCode,
} from "./coach";
import {
  MAX_PHOTO_BODY,
  MAX_PHOTO_DATA_URL,
  photoDataTooLarge,
  recognizeFoodPhoto,
  sanitizeFoodPhotoRequest,
} from "./foodPhoto";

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
   * Only for local testing: point the API at a fake GitHub (`wrangler pages
   * dev` + a loopback server). Accepts https URLs and http on 127.0.0.1/localhost;
   * anything else falls back to https://api.github.com.
   */
  GITHUB_API_BASE?: string;
  /**
   * Workers KV namespace that stores the Winter Arc monthly picks (binding
   * `WINTER_ARC` in `wrangler.jsonc`). Without it `/api/winter-arc` answers
   * `configured: false` and the app falls back to its hand-picked edition.
   */
  WINTER_ARC?: ArcKv;
  /** Secret: YouTube Data API v3 key used by the daily Winter Arc refresh. */
  YOUTUBE_API_KEY?: string;
  /**
   * Secret: Google Gemini API key for the AI Coach tab (Google Cloud project
   * `gen-lang-client-0864764097`). Saved under the names below are accepted as
   * aliases; `GEMINI_API_KEY` is the name to set in the Worker secrets.
   */
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  GOOGLE_GENERATIVE_AI_API_KEY?: string;
}

export type WorkerDeps = {
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
};

const GITHUB_API = "https://api.github.com";
const MAX_BODY_BYTES = 4 * 1024 * 1024;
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
 * Clerk's `/v1/me` for the same session token. Clerk wraps the user there as
 * `{ response: User, client: Client }`, so unwrap `response` before reading
 * `email_addresses` (an already-unwrapped body is accepted too).
 */
type ClerkMe = {
  email_addresses?: { id?: string; email_address?: string }[];
  primary_email_address_id?: string;
  response?: ClerkMe;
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
    const body = (await res.json().catch(() => null)) as ClerkMe | null;
    me = body && typeof body.response === "object" && body.response ? body.response : body;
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
  const body = (await res.json().catch(() => null)) as
    | { type?: string; sha?: string; content?: string; encoding?: string; size?: number }
    | null;
  if (!body || body.type !== "file" || typeof body.sha !== "string" || typeof body.content !== "string") {
    return { ok: false, status: 502, error: "bad_backup", message: "The backup file in the repository could not be read." };
  }
  // The contents API only inlines files up to 1 MB; a longer log comes back
  // with an empty `content` and `encoding: "none"`. Fetch the same file as raw
  // bytes instead, so a log that grows past 1 MB keeps loading.
  let text: string;
  if (body.content.length > 0 && body.encoding !== "none") {
    text = fromBase64(body.content);
  } else {
    let rawRes: Response;
    try {
      rawRes = await deps.fetch(contentsUrl(cfg, path), {
        headers: { ...ghHeaders(cfg.token), accept: "application/vnd.github.raw+json" },
      });
    } catch {
      return { ok: false, status: 502, error: "github_unreachable", message: "GitHub could not be reached. Check your connection and try again." };
    }
    if (!rawRes.ok) return { ok: false, status: 502, error: "github_error", message: ghMessage(rawRes.status, "reading the backup") };
    text = await rawRes.text().catch(() => "");
  }
  let doc: unknown = null;
  try {
    doc = JSON.parse(text);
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
 * existed have no `pins` / `flows` / `arcChallenges` / `arcRecords` and load
 * with empty ones.
 */
/**
 * Shape of a saved Winter Arc tick: "<season>:<challenge slug>" for the
 * hand-picked edition, or "<season>:pick-<month>-<1-5>" for an automatically
 * picked challenge (its slot in that month — no video id is ever saved in the
 * user's data, only which slots count as completed).
 */
const ARC_TICK = /^\d{4}–\d{2}:(?:pick-(?:november|december|january|february)-[1-5]|(?!pick-)[a-z0-9-]{1,40})$/;

/** Season key for the forever Winter Arc record: "2026–27" (second year follows the first). */
const ARC_SEASON = /^(\d{4})–(\d{2})$/;

/**
 * Shape of a saved Winter Arc season record: `arcRecords["2026–27"]` is
 * `{ done, total, complete, auto }` plus an optional `feedback` list — counts
 * and what the user said changed, never a video id or title. Feedback entries
 * are `{ key, changes, note, at }`, where `key` is one of that season's ticks
 * ("2026–27:pick-february-3" or "2026–27:arc-complete").
 */
const ARC_FEEDBACK_KEY = /^pick-(?:november|december|january|february)-[1-5]$|^[a-z0-9-]{1,40}$/;
const ARC_FEEDBACK_NOTE_MAX = 280;
const ARC_FEEDBACK_MAX = 40;
const ARC_CHANGES = [
  "More energy",
  "Better sleep",
  "Sharper focus",
  "Better mood",
  "Fitter or stronger",
  "More confident",
  "More disciplined",
  "Less screen time",
];

interface CleanArcFeedback {
  key: string;
  changes: string[];
  note: string;
  at: number;
}

/**
 * When a season's feedback is cleared: 31 March, 00:00 UTC, of the year the
 * season ends. Winter Arc runs November–February ("2026–27" ends on the last
 * day of February 2027); its feedback is kept through the arc and the rest of
 * March, then removed on 31 March. The season's counts stay.
 */
function arcFeedbackExpiry(season: string): number {
  const m = /^(\d{4})–\d{2}$/.exec(season);
  if (!m) return 0;
  return Date.UTC(Number(m[1]) + 1, 2, 31);
}

function arcFeedbackLive(season: string, now: number): boolean {
  const end = arcFeedbackExpiry(season);
  return end > 0 && now < end;
}

function cleanArcFeedback(raw: unknown, season: string, now: number): CleanArcFeedback[] {
  if (!Array.isArray(raw) || !arcFeedbackLive(season, now)) return [];
  const out: CleanArcFeedback[] = [];
  const prefix = `${season}:`;
  for (const item of raw) {
    if (out.length >= ARC_FEEDBACK_MAX) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    const key = typeof v.key === "string" ? v.key : "";
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    if (rest !== "arc-complete" && !ARC_FEEDBACK_KEY.test(rest)) continue;
    const changes = Array.isArray(v.changes)
      ? [...new Set(v.changes.filter((c): c is string => typeof c === "string" && ARC_CHANGES.includes(c)))]
      : [];
    const note = typeof v.note === "string" ? v.note.replace(/\s+/g, " ").trim().slice(0, ARC_FEEDBACK_NOTE_MAX).trim() : "";
    if (changes.length === 0 && note === "") continue;
    const at = typeof v.at === "number" && Number.isFinite(v.at) && v.at > 0 ? Math.min(4102444800000, Math.round(v.at)) : 0;
    // An entry needs the time it was saved; a cleared season never gets here.
    if (at === 0) continue;
    const entry: CleanArcFeedback = { key, changes, note, at };
    const seen = out.findIndex((e) => e.key === key);
    if (seen >= 0) out[seen] = entry;
    else out.push(entry);
  }
  return out;
}

function cleanArcRecords(
  raw: unknown,
  now: number,
): Record<string, { done: number; total: number; complete: boolean; auto: boolean; feedback?: CleanArcFeedback[] }> {
  const out: Record<string, { done: number; total: number; complete: boolean; auto: boolean; feedback?: CleanArcFeedback[] }> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(400, Math.max(0, Math.trunc(v))) : 0);
  for (const [season, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= 60) break;
    const m = ARC_SEASON.exec(season);
    if (!m || Number(m[2]) !== (Number(m[1]) + 1) % 100) continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const v = value as Record<string, unknown>;
    const total = count(v.total);
    if (total <= 0) continue;
    const feedback = cleanArcFeedback(v.feedback, season, now);
    const base = { done: Math.min(total, count(v.done)), total, complete: v.complete === true, auto: v.auto === true };
    out[season] = feedback.length ? { ...base, feedback } : base;
  }
  return out;
}

/**
 * The coach chat messages that go into a backup: every valid message is kept,
 * each with a plain role, clean text (up to 4000 characters) and a real
 * timestamp. The chat is readable by the owner of the email backup, so junk or
 * oversized entries are dropped before they are stored.
 */
export function cleanCoachChat(raw: unknown): { role: "user" | "coach"; text: string; at: number }[] {
  if (!Array.isArray(raw)) return [];
  const out: { role: "user" | "coach"; text: string; at: number }[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    if (v.role !== "user" && v.role !== "coach") continue;
    if (typeof v.text !== "string") continue;
    const text = v.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, 4000).trim();
    if (!text) continue;
    const at = typeof v.at === "number" && Number.isFinite(v.at) && v.at > 0 ? Math.min(4102444800000, Math.round(v.at)) : 0;
    out.push({ role: v.role, text, at });
  }
  return out;
}

const COACH_TITLE_MAX = 60;
const COACH_CHAT_ID = /^[A-Za-z0-9_-]{1,48}$/;
const COACH_NEW_TITLE = "New chat";
const COACH_LEGACY_ID = "chat-legacy";
const cleanChatLine = (value: unknown, max: number): string =>
  // eslint-disable-next-line no-control-regex
  typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";
const chatTitleFrom = (text: string): string => {
  // eslint-disable-next-line no-control-regex
  const line = typeof text === "string" ? text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 600) : "";
  if (!line) return "";
  return line.length <= COACH_TITLE_MAX ? line : `${line.slice(0, COACH_TITLE_MAX - 1).trimEnd()}…`;
};
const cleanChatTime = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(4102444800000, Math.round(value)) : 0;

/**
 * The coach chat history that goes into a backup: every well-formed chat, each
 * with a safe id, a clean title (from the first question when blank), all of
 * its cleaned messages, a pinned flag and real timestamps. Pinned chats come
 * first, then the most recently updated (the same order the app keeps), so a
 * restored history matches the device it came from. There is no cap on the
 * number of chats or messages; the 4 MB backup request is the only bound. An
 * older backup with only the single `coachChat` conversation is upgraded into
 * one chat.
 */
export function cleanCoachChats(raw: unknown, legacy?: unknown): Record<string, unknown>[] {
  const time = (value: unknown) => cleanChatTime(value);
  const titleOf = (title: unknown, messages: { role: string; text: string }[]) => {
    const given = cleanChatLine(title, COACH_TITLE_MAX);
    if (given) return given;
    const first = messages.find((m) => m.role === "user");
    return (first && chatTitleFrom(first.text)) || COACH_NEW_TITLE;
  };
  const chats: { id: string; title: string; messages: { role: "user" | "coach"; text: string; at: number }[]; pinned: boolean; createdAt: number; updatedAt: number }[] = [];
  if (Array.isArray(raw)) {
    const seen = new Set<string>();
    for (const item of raw) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const v = item as Record<string, unknown>;
      const id = typeof v.id === "string" ? v.id.trim() : "";
      if (!COACH_CHAT_ID.test(id) || seen.has(id)) continue;
      const messages = cleanCoachChat(v.messages);
      if (!messages.length) continue;
      const createdAt = time(v.createdAt);
      const updatedAt = Math.max(time(v.updatedAt), createdAt, messages[messages.length - 1].at);
      seen.add(id);
      chats.push({ id, title: titleOf(v.title, messages), messages, pinned: v.pinned === true, createdAt, updatedAt });
    }
  }
  if (!chats.length) {
    const messages = cleanCoachChat(legacy);
    if (messages.length) {
      const firstAt = messages.find((m) => m.at > 0)?.at ?? 0;
      const lastAt = [...messages].reverse().find((m) => m.at > 0)?.at ?? firstAt;
      chats.push({ id: COACH_LEGACY_ID, title: titleOf("", messages), messages, pinned: false, createdAt: firstAt, updatedAt: Math.max(firstAt, lastAt) });
    }
  }
  return chats.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function cleanData(raw: unknown, now: number = Date.now()): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const isRecord = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
  const profile = src.profile === null || src.profile === undefined ? null : isRecord(src.profile) ? src.profile : undefined;
  const active = src.active === null || src.active === undefined ? null : isRecord(src.active) ? src.active : undefined;
  if (profile === undefined || active === undefined) return null;
  if (!Array.isArray(src.food) || !Array.isArray(src.workouts) || !Array.isArray(src.plans) || !Array.isArray(src.activities)) return null;
  if (!isRecord(src.water)) return null;
  const pins = Array.isArray(src.pins) ? src.pins.filter((v): v is string => typeof v === "string").slice(0, 50) : [];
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
  const arcRecords = cleanArcRecords(src.arcRecords, now);
  const coachChats = cleanCoachChats(src.coachChats, src.coachChat);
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
    arcRecords,
    coachChats,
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
    return fail(413, "too_large", "This backup is too large to save (the limit is 4 MB).");
  }
  let body: { data?: unknown } | null = null;
  try {
    body = JSON.parse(raw) as { data?: unknown };
  } catch {
    body = null;
  }
  const data = cleanData(body?.data, deps.now());
  if (!data) {
    return fail(
      400,
      "bad_request",
      "Send { data: { profile, onboarded, food, water, workouts, active, plans, activities, pins, flows, arcChallenges, arcRecords, coachChats } }.",
    );
  }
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
 * `GET /api/winter-arc?season=2026–27` — the Winter Arc challenges picked from
 * YouTube for a season, grouped by the month they were added in. Public (no
 * sign-in): the daily cron (`scheduled`) fills the list. The one exception is a
 * queued repick in KV (`arc-repick:v2:<season>`, e.g. ["november","december"]):
 * when one is waiting for this season it is handled before the answer, so the
 * repicked months come back straight away. Without a `season` parameter it
 * answers for the season in progress (or the one that just ended). `configured`
 * is false when the KV binding is missing.
 */
export async function handleArc(request: Request, env: Env, deps: WorkerDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return json({ error: "method_not_allowed", message: "Use GET." }, 405, { allow: "GET, HEAD" });
  }
  const url = new URL(request.url);
  const asked = (url.searchParams.get("season") ?? "").trim();
  if (method === "HEAD") return new Response(null, { status: 200, headers: { "cache-control": "public, max-age=300" } });
  const clock = new Date(deps.now());
  const status = winterArcStatus(clock);
  if (asked === "all") {
    const stored = await readAllArcPicks(env.WINTER_ARC);
    const seasons: Record<string, unknown> = {};
    for (const [key, doc] of Object.entries(stored)) {
      const months = visibleArcMonths(doc, clock);
      if (Object.keys(months).length > 0) seasons[key] = { season: key, months, updatedAt: doc.updatedAt };
    }
    return json({ configured: !!env.WINTER_ARC, seasons }, 200, { "cache-control": "public, max-age=300" });
  }
  const season = asked || status.season.key;
  if (!SEASON_KEY.test(season)) {
    return fail(400, "bad_request", "season must look like 2026–27.");
  }
  // A repick queued in KV (arc-repick:v2:<season>) runs now, so the next page load shows it.
  let repicked = false;
  try {
    repicked = (await repickArcPicks(env, season, clock, ((input, init) => deps.fetch(String(input), init)) as typeof fetch)) !== null;
  } catch {
    // The request stays queued and is retried on the next load or cron run.
  }
  const { configured, doc } = await readArcPicks(env.WINTER_ARC, season);
  return json(
    {
      season,
      configured,
      month: season === status.season.key && status.inSeason ? WINTER_ARC_MONTHS[status.monthIndex].id : null,
      updatedAt: doc?.updatedAt ?? null,
      // Upcoming months stay locked: only months that have already started are sent.
      months: doc ? visibleArcMonths(doc, clock) : {},
    },
    200,
    { "cache-control": repicked ? "no-store" : "public, max-age=300" },
  );
}

/* ----------------------------------------------------------- AI Coach */

const COACH_WINDOW_MS = 10 * 60 * 1000;
const COACH_LIMIT = 24;
/** Food photo recognition gets its own, smaller allowance: each call sends an image to Gemini. */
const PHOTO_LIMIT = 12;
/** Best-effort per-isolate limiters: 24 coach messages and 12 food photos per 10 minutes per signed-in Clerk user. */
const coachHits = new Map<string, number[]>();
const photoHits = new Map<string, number[]>();

/** Only for the check suites: forget every recorded coach request. */
export function resetCoachRateLimit(): void {
  coachHits.clear();
}

/** Only for the check suites: forget every recorded food photo request. */
export function resetPhotoRateLimit(): void {
  photoHits.clear();
}

/** Records one hit for `userId` when it is under `limit` in the window; true means the caller is over the limit. */
function rateLimited(hits: Map<string, number[]>, userId: string, now: number, limit: number): boolean {
  const cutoff = now - COACH_WINDOW_MS;
  const recent = (hits.get(userId) ?? []).filter((t) => t > cutoff);
  if (recent.length >= limit) {
    hits.set(userId, recent);
    return true;
  }
  recent.push(now);
  hits.set(userId, recent);
  if (hits.size > 500) {
    for (const [key, times] of hits) {
      if (!times.some((t) => t > cutoff)) hits.delete(key);
    }
  }
  return false;
}

function coachRateLimited(userId: string, now: number): boolean {
  return rateLimited(coachHits, userId, now, COACH_LIMIT);
}

function photoRateLimited(userId: string, now: number): boolean {
  return rateLimited(photoHits, userId, now, PHOTO_LIMIT);
}

const COACH_ERROR_MESSAGES: Record<CoachErrorCode, string> = {
  missing_key:
    "The AI coach is not set up yet: add the GEMINI_API_KEY secret in the Worker settings and redeploy. You never need to paste it into the app.",
  invalid_key: "Google rejected the Gemini API key on the server. Replace GEMINI_API_KEY in the Worker secrets and redeploy.",
  quota: "The AI coach is over its Gemini quota right now. Try again later.",
  blocked: "The coach could not answer that one. Try asking in a different way.",
  upstream: "The coach is unreachable right now. Try again in a moment.",
  timeout: "The coach took too long to answer. Try again.",
};

/**
 * `POST /api/coach` — body `{ question, context, history }`. Only for
 * signed-in Clerk users: the Bearer token is verified exactly as for backups,
 * then the per-user limiter runs, the body is capped at 64 KB, and the
 * snapshot/question are rebuilt by `sanitizeCoachRequest` before Gemini is
 * called with the `GEMINI_API_KEY` secret. Success: `{ text, model }`.
 */
export async function handleCoach(request: Request, env: Env, deps: WorkerDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405, { allow: "POST" });
  }
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim() ?? "";
  if (!token) return fail(401, "unauthorized", "Sign in to talk to your coach.");
  const verified = await verifyClerkToken(token, env, deps);
  if (!verified.ok) {
    const message =
      verified.error === "not_configured"
        ? "The AI coach is not set up yet: CLERK_ISSUER must be the Clerk instance URL."
        : verified.message;
    return fail(verified.status, verified.error, message);
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_COACH_BODY) {
    return fail(413, "too_large", "That message is too large. Keep questions under 600 characters.");
  }
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  const clean = sanitizeCoachRequest(body);
  if (!clean) {
    return fail(400, "bad_request", "Ask a question between 1 and 600 characters.");
  }

  if (coachRateLimited(verified.sub, deps.now())) {
    return fail(429, "rate_limited", "Too many messages. Try again in a few minutes.");
  }

  const apiKey = resolveGeminiKey(env);
  if (!apiKey) return fail(503, "missing_key", COACH_ERROR_MESSAGES.missing_key);

  const systemPrompt = buildCoachPrompt(clean.context);
  const result = await callGemini(
    apiKey,
    systemPrompt,
    clean.history,
    clean.question,
    (input, init) => deps.fetch(String(input), init),
  );
  if (!result.ok) return fail(result.status, result.code, COACH_ERROR_MESSAGES[result.code]);
  return json({ text: result.text, model: result.model });
}

/* ------------------------------------------------------- Food photo */

const PHOTO_ERROR_MESSAGES: Record<CoachErrorCode, string> = {
  missing_key:
    "Food photo recognition is not set up yet: add the GEMINI_API_KEY secret in the Worker settings and redeploy. You never need to paste it into the app.",
  invalid_key: "Google rejected the Gemini API key on the server. Replace GEMINI_API_KEY in the Worker secrets and redeploy.",
  quota: "Food photo recognition is over its Gemini quota right now. Try again later, or add the food by hand.",
  blocked: "That photo couldn't be read. Try a different photo, or add the food by hand.",
  upstream: "Food photo recognition is unreachable right now. Try again in a moment.",
  timeout: "Food photo recognition took too long. Try again.",
};

/**
 * `POST /api/food-photo` — body `{ image, note? }` where `image` is a JPEG,
 * PNG or WebP data URL made by the app (about 1024 px, under 2 MB). Only for
 * signed-in Clerk users: the Bearer token is verified exactly as for backups,
 * then the per-user limiter runs (12 photos per 10 minutes), the JSON body is
 * capped at about 2.1 MB, the image and note are re-validated by
 * `sanitizeFoodPhotoRequest`, and Gemini reads the photo with the
 * `GEMINI_API_KEY` secret. Success: `{ items, model }`; 422 `no_food` when
 * Gemini saw nothing to log. The photo is never stored on the server.
 */
export async function handleFoodPhoto(request: Request, env: Env, deps: WorkerDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "POST") {
    return json({ error: "method_not_allowed", message: "Use POST." }, 405, { allow: "POST" });
  }
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1]?.trim() ?? "";
  if (!token) return fail(401, "unauthorized", "Sign in to identify food from a photo.");
  const verified = await verifyClerkToken(token, env, deps);
  if (!verified.ok) {
    const message =
      verified.error === "not_configured"
        ? "Food photo recognition is not set up yet: CLERK_ISSUER must be the Clerk instance URL."
        : verified.message;
    return fail(verified.status, verified.error, message);
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_PHOTO_BODY) {
    return fail(413, "too_large", "That photo is too large. Pick a smaller photo and try again.");
  }
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    body = null;
  }
  if (photoDataTooLarge(body)) {
    return fail(413, "too_large", `That photo is too large. Keep the image under ${Math.round(MAX_PHOTO_DATA_URL / 100000) / 10} MB and try again.`);
  }
  const clean = sanitizeFoodPhotoRequest(body);
  if (!clean) {
    return fail(400, "bad_request", "Send { image } with a JPEG, PNG or WebP photo as a data URL, plus an optional note under 120 characters.");
  }

  if (photoRateLimited(verified.sub, deps.now())) {
    return fail(429, "rate_limited", "Too many photos in a short time. Try again in a few minutes.");
  }

  const apiKey = resolveGeminiKey(env);
  if (!apiKey) return fail(503, "missing_key", PHOTO_ERROR_MESSAGES.missing_key);

  const result = await recognizeFoodPhoto(apiKey, clean, (input, init) => deps.fetch(String(input), init));
  if (!result.ok) return fail(result.status, result.code, PHOTO_ERROR_MESSAGES[result.code]);
  if (result.items.length === 0) {
    return fail(422, "no_food", "No food was recognized in that photo. Try a closer, well-lit shot with the plate in frame, or add it by hand.");
  }
  return json({ items: result.items, model: result.model });
}

export async function handle(request: Request, env: Env, deps: Partial<WorkerDeps> = {}): Promise<Response> {
  const d: WorkerDeps = {
    fetch: deps.fetch ?? ((input, init) => fetch(input, init)),
    now: deps.now ?? (() => Date.now()),
  };
  const url = new URL(request.url);
  if (url.pathname === "/api/backup") return handleBackup(request, env, d);
  if (url.pathname === "/api/coach") return handleCoach(request, env, d);
  if (url.pathname === "/api/food-photo") return handleFoodPhoto(request, env, d);
  if (url.pathname === "/api/winter-arc") return handleArc(request, env, d);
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
  /**
   * Daily cron (`triggers.crons` in `wrangler.jsonc`): tops up this season's
   * Winter Arc picks from YouTube, five new topics per month. Off season it
   * returns without touching YouTube or KV.
   */
  scheduled(controller: { scheduledTime: number }, env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }): void {
    ctx.waitUntil(
      ensureArcPicks(env, new Date(controller.scheduledTime)).catch((error: unknown) => {
        console.error("winter-arc refresh failed", error);
      }),
    );
  },
};
