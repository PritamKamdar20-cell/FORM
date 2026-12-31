/**
 * Checks for the email-keyed backup: the API (`worker/index.ts`) run against
 * a fake Clerk (own RSA key, JWKS and /v1/me) and a fake GitHub Contents API,
 * plus the client helpers in `src/lib/backup.ts`, the Worker config
 * (`wrangler.jsonc`), the Worker entry, the copy and the README.
 * No network needed.  Run: `bun scripts/verify-backup.ts`
 */
import { existsSync, readFileSync } from "node:fs";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { cleanData, cleanEmail, handle, handleArc, backupPath, type Env, type WorkerDeps } from "../worker/index";
import {
  ARC_PICKS_PREFIX,
  ARC_PICKS_TTL,
  ARC_PICK_LIMITS,
  ARC_REPICK_PREFIX,
  ARC_TOPIC_PLANS,
  arcPickPlan,
  arcPicksKey,
  arcPreviewStart,
  arcRepickKey,
  cleanPicksDoc,
  ensureArcPicks,
  parseArcRepick,
  parseIsoDuration,
  parseSearchPage,
  repickArcPicks,
  scoreArcVideo,
  visibleArcMonths,
  type ArcKv,
  type ArcPicksDoc,
  type ArcVideo,
} from "../worker/winterArc";
import {
  backupData,
  backupTimeText,
  canonicalJson,
  deleteBackupFile,
  fetchBackup,
  hasLocalData,
  isBackupFile,
  pushBackup,
  stateFromBackup,
  type BackupData,
  type BackupFile,
} from "../src/lib/backup";
import { emptyState, normalizeState, sanitizeAccount } from "../src/lib/store";
import type { AppState, SyncedAccount } from "../src/types";
import { WINTER_ARC_EDITIONS, arcChallengeKey, challengesForMonth } from "../src/data/winterArc";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
const publicJwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256", use: "sig" };
const ISSUER = "https://clerk.test";
const NOW = 1_800_000_000_000;

async function signToken(claims: Record<string, unknown>, opts: { sub?: string; iss?: string; exp?: string } = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(opts.iss ?? ISSUER)
    .setSubject(opts.sub ?? "user_2abc")
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? "5m")
    .sign(privateKey);
}

/* --------------------------------------------------- fake GitHub + Clerk */

type Repo = Map<string, { text: string; sha: string }>;
let shaCounter = 0;

function makeFakes() {
  const repo: Repo = new Map();
  const calls: string[] = [];
  const me = { email_addresses: [{ id: "ema_primary", email_address: "Asha@Example.com" }, { id: "ema_other", email_address: "other@example.com" }], primary_email_address_id: "ema_primary" };
  const state = { meStatus: 200, me, ghStatus: 0, ghString: "", conflictOnce: false, jwksDown: false, meCalls: 0, rawCalls: 0, ghToken: "gh_test" };
  const repoPath = (url: string) => url.replace("https://api.github.com/repos/owner/form-backups/contents/", "").replace(/\?ref=.*$/, "");
  const fetchImpl = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const method = (init.method ?? "GET").toUpperCase();
    calls.push(`${method} ${input}`);
    if (input === `${ISSUER}/.well-known/jwks.json`) {
      if (state.jwksDown) return new Response("down", { status: 503 });
      return Response.json({ keys: [publicJwk] });
    }
    if (input === `${ISSUER}/v1/me`) {
      state.meCalls += 1;
      const auth = new Headers(init.headers).get("authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return Response.json({ errors: [{ code: "signed_out" }] }, { status: 401 });
      return Response.json(state.me, { status: state.meStatus });
    }
    if (input.startsWith("https://api.github.com/repos/owner/form-backups/contents/")) {
      const auth = new Headers(init.headers).get("authorization") ?? "";
      if (state.ghStatus) return new Response(JSON.stringify({ message: "boom" }), { status: state.ghStatus, headers: { "content-type": "application/json" } });
      if (auth !== `Bearer ${state.ghToken}`) return Response.json({ message: "Bad credentials" }, { status: 401 });
      const key = repoPath(input);
      const existing = repo.get(key);
      if (method === "GET") {
        if (!existing) return Response.json({ message: "Not Found" }, { status: 404 });
        // Like GitHub: the raw media type returns the bytes; JSON inlines
        // content only up to 1 MB and answers `encoding: "none"` above that.
        const accept = new Headers(init.headers).get("accept") ?? "";
        if (accept.includes("application/vnd.github.raw")) {
          state.rawCalls += 1;
          return new Response(existing.text, { status: 200, headers: { "content-type": "application/json" } });
        }
        if (Buffer.byteLength(existing.text, "utf8") > 1024 * 1024) {
          return Response.json({ type: "file", sha: existing.sha, encoding: "none", content: "", size: Buffer.byteLength(existing.text, "utf8") });
        }
        const b64 = Buffer.from(existing.text, "utf8").toString("base64");
        return Response.json({ type: "file", sha: existing.sha, encoding: "base64", content: b64.replace(/(.{60})/g, "$1\n") });
      }
      if (method === "PUT") {
        const body = JSON.parse(String(init.body ?? "{}")) as { content?: string; sha?: string; branch?: string; message?: string };
        if (state.conflictOnce) {
          state.conflictOnce = false;
          return Response.json({ message: "sha mismatch" }, { status: 409 });
        }
        if (existing && body.sha !== existing.sha) return Response.json({ message: "sha mismatch" }, { status: 409 });
        if (!existing && body.sha) return Response.json({ message: "sha given for a new file" }, { status: 422 });
        shaCounter += 1;
        const text = Buffer.from(String(body.content ?? ""), "base64").toString("utf8");
        repo.set(key, { text, sha: `sha${shaCounter}` });
        return Response.json({ content: { sha: `sha${shaCounter}` } }, { status: existing ? 200 : 201 });
      }
      if (method === "DELETE") {
        const body = JSON.parse(String(init.body ?? "{}")) as { sha?: string };
        if (!existing) return Response.json({ message: "Not Found" }, { status: 404 });
        if (body.sha !== existing.sha) return Response.json({ message: "sha mismatch" }, { status: 409 });
        repo.delete(key);
        return Response.json({ commit: { sha: "c" } });
      }
    }
    throw new Error(`unexpected fetch ${method} ${input}`);
  };
  return { repo, calls, state, fetchImpl };
}

function envFor(overrides: Partial<Env> = {}): Env {
  return { CLERK_ISSUER: ISSUER, GITHUB_REPO: "owner/form-backups", GITHUB_BRANCH: "main", GITHUB_TOKEN: "gh_test", ...overrides };
}

const ARC_EDITION = WINTER_ARC_EDITIONS[0];
const ARC_TICK = arcChallengeKey(ARC_EDITION, challengesForMonth(ARC_EDITION, "december")[0]);
const TEN_FIELDS = ["profile", "onboarded", "food", "water", "workouts", "active", "plans", "activities", "pins", "flows"];
const TWELVE_FIELDS = [...TEN_FIELDS, "arcChallenges", "arcRecords"];

function sampleState(over: Partial<AppState> = {}): AppState {
  return {
    ...emptyState,
    profile: { name: "Asha Rao", sex: "female", birthDate: "1996-05-02", heightCm: 164, weightKg: 62, activity: "moderate", goal: "maintain", units: "metric", diet: "veg" },
    onboarded: true,
    food: [{ id: "f1", name: "Poha", kcal: 270, protein: 6, carbs: 48, fat: 7, qty: 1, serving: "plate", meal: "breakfast", date: "2026-12-25" }],
    water: { "2026-12-25": 750 },
    workouts: [{ id: "w1", date: "2026-12-24", title: "Push", exercises: [] }],
    plans: [{ id: "p1", name: "My split", split: null, createdAt: 1, days: [{ id: "d1", label: "Upper", exercises: [{ exerciseId: "squat", sets: 3, reps: "8–10" }] }] }],
    activities: [{ id: "a1", date: "2026-12-23", activityId: "football", name: "Football", kind: "field", minutes: 40, intensity: "hard", kcal: 320, met: 7 }],
    pins: ["football", "walk"],
    flows: [{ id: "flow1", name: "Morning stretch", rest: 15, minutes: 6, exercises: ["yoga-mountain", "cat-cow", "yoga-fold"], createdAt: 1700000000000 }],
    arcChallenges: { [ARC_TICK]: true },
    arcRecords: { "2026–27": { done: 3, total: 20, complete: false, auto: true } },
    ...over,
  };
}

const deps = (f: ReturnType<typeof makeFakes>): WorkerDeps => ({ fetch: (input, init) => f.fetchImpl(input, init), now: () => NOW });
const req = (method: string, path: string, token?: string, body?: unknown) =>
  new Request(`https://form.example${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

/* ----------------------------------------------- 1. paths and validation */

check("cleanEmail lower-cases and trims, and rejects junk", cleanEmail("  Asha@Example.COM ") === "asha@example.com" && cleanEmail("not-an-email") === "" && cleanEmail("a b@c.d") === "" && cleanEmail("") === "" && cleanEmail(null) === "");
check("backupPath stores one file per email under users/", backupPath("Asha@Example.com") === "users/asha%40example.com.json" && backupPath("a+b@x.com") === "users/a%2Bb%40x.com.json", backupPath("Asha@Example.com"));
check("cleanData keeps the twelve data fields only (never the Clerk account snapshot)", (() => {
  const d = cleanData({ ...backupData(sampleState()), account: { userId: "user_1" }, extra: 1 }) as Record<string, unknown> | null;
  return !!d && JSON.stringify(Object.keys(d)) === JSON.stringify(TWELVE_FIELDS) && JSON.stringify(d.pins) === JSON.stringify(["football", "walk"]) && JSON.stringify(d.flows) === JSON.stringify(sampleState().flows) && JSON.stringify(d.arcChallenges) === JSON.stringify({ [ARC_TICK]: true }) && JSON.stringify(d.arcRecords) === JSON.stringify({ "2026–27": { done: 3, total: 20, complete: false, auto: true } }) && !("account" in d) && !("extra" in d);
})());
check("cleanData: an older backup without pins, flows, Winter Arc ticks or records loads with empty ones, and junk pins are dropped", (() => {
  const { pins: _pins, flows: _flows, arcChallenges: _arc, arcRecords: _rec, ...legacy } = backupData(sampleState());
  const old = cleanData(legacy) as Record<string, unknown> | null;
  const junk = cleanData({ ...backupData(sampleState()), pins: ["walk", 4, null, "swim"] }) as Record<string, unknown> | null;
  return !!old && JSON.stringify(old.pins) === "[]" && JSON.stringify(old.flows) === "[]" && JSON.stringify(old.arcChallenges) === "{}" && JSON.stringify(old.arcRecords) === "{}" && !!junk && JSON.stringify(junk.pins) === JSON.stringify(["walk", "swim"]);
})());
check("cleanData keeps only well-formed Winter Arc records (season keys like 2026–27, whole counts, done never above total, counts only — no video ids or titles)", (() => {
  const { arcRecords: _rec, ...base } = backupData(sampleState());
  const d = cleanData({
    ...base,
    arcRecords: {
      "2026–27": { done: 30, total: 20, complete: true, auto: true, videoId: "dQw4w9WgXcQ", title: "x" },
      "2025–26": { done: 4, total: 19, complete: false, auto: false },
      "2024-25": { done: 1, total: 19, complete: false, auto: false },
      "2026–29": { done: 1, total: 19, complete: false, auto: false },
      "junk": { done: 1, total: 19, complete: false, auto: false },
      "2028–29": { done: -3, total: "many", complete: "yes", auto: 1 },
      "2029–30": { done: 2.7, total: 12.9, complete: 1, auto: "true" },
      "2030–31": { done: 1 },
    },
  });
  const rec = d ? (d as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  return !!d && JSON.stringify(Object.keys(rec)) === JSON.stringify(["2026–27", "2025–26", "2029–30"]) && JSON.stringify(rec["2026–27"]) === JSON.stringify({ done: 20, total: 20, complete: true, auto: true }) && JSON.stringify(rec["2025–26"]) === JSON.stringify({ done: 4, total: 19, complete: false, auto: false }) && JSON.stringify(rec["2029–30"]) === JSON.stringify({ done: 2, total: 12, complete: false, auto: false }) && !JSON.stringify(d).includes("dQw4w9WgXcQ");
})());
check("cleanData keeps Winter Arc feedback on the season's record: known changes only, trimmed note capped at 280, season-prefixed tick keys, latest per key, junk dropped, no video ids (entries without a usable time are dropped as expired)", (() => {
  const { arcRecords: _rec, ...base } = backupData(sampleState());
  const d = cleanData({
    ...base,
    arcRecords: {
      "2026–27": {
        done: 2,
        total: 20,
        complete: true,
        auto: true,
        videoId: "dQw4w9WgXcQ",
        feedback: [
          { key: "2026–27:arc-complete", changes: ["Better sleep", "Fitter or stronger", "Nope", "Better sleep"], note: "  Slept   better  ", at: 1790000000000 },
          { key: "2026–27:pick-february-3", changes: ["More energy"], note: "", at: -5 },
          { key: "2026–27:pick-january-2", changes: [], note: "   ", at: 5 },
          { key: "2025–26:arc-complete", changes: ["More energy"], note: "", at: 5 },
          { key: "2026–27:has_underscore", changes: ["More energy"], note: "", at: 5 },
          { key: "2026–27:arc-complete", changes: ["Better mood"], note: "x".repeat(400), at: 7 },
        ],
      },
      "2025–26": { done: 2, total: 20, complete: false, auto: false, feedback: [{ key: "bad", changes: ["More energy"], note: "", at: 1 }] },
    },
  }, 10);
  const rec = d ? (d as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  const want = [
    { key: "2026–27:arc-complete", changes: ["Better mood"], note: "x".repeat(280), at: 7 },
  ];
  return !!d && JSON.stringify(rec["2026–27"].feedback) === JSON.stringify(want) && JSON.stringify(Object.keys(rec["2026–27"])) === JSON.stringify(["done", "total", "complete", "auto", "feedback"]) && JSON.stringify(rec["2025–26"]) === JSON.stringify({ done: 2, total: 20, complete: false, auto: false }) && !JSON.stringify(d).includes("dQw4w9WgXcQ") && !JSON.stringify(d).includes("Better sleep");
})());
check("cleanData caps a season's Winter Arc feedback at 40 entries and keeps records without feedback free of an empty feedback key", (() => {
  const { arcRecords: _rec, ...base } = backupData(sampleState());
  const many = Array.from({ length: 60 }, (_, i) => ({ key: `2026–27:slug-${i}`, changes: ["More energy"], note: "", at: i + 1 }));
  const d = cleanData({ ...base, arcRecords: { "2026–27": { done: 1, total: 20, complete: false, auto: true, feedback: many } } }, 100);
  const rec = d ? (d as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  const list = Array.isArray(rec["2026–27"]?.feedback) ? (rec["2026–27"].feedback as { key: string }[]) : [];
  const plain = cleanData({ ...base, arcRecords: { "2026–27": { done: 1, total: 20, complete: false, auto: true, feedback: [{ key: "bad", changes: [], note: "", at: 1 }] } } }, 100);
  const plainRec = plain ? (plain as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  return list.length === 40 && list[0]?.key === "2026–27:slug-0" && list[39]?.key === "2026–27:slug-39" && JSON.stringify(plainRec["2026–27"]) === JSON.stringify({ done: 1, total: 20, complete: false, auto: true });
})());
check("cleanData clears a season's Winter Arc feedback once its 31 March cutoff has passed and keeps the season's counts, while a live season keeps feedback saved in any month (November and February alike)", (() => {
  const { arcRecords: _rec, ...base } = backupData(sampleState());
  const DAY = 86_400_000;
  const CUTOFF = Date.UTC(2027, 2, 31);
  const raw = {
    ...base,
    arcRecords: {
      "2026–27": { done: 5, total: 20, complete: true, auto: true, feedback: [
        { key: "2026–27:arc-complete", changes: ["Better sleep"], note: "From November.", at: NOW - 60 * DAY },
        { key: "2026–27:pick-february-3", changes: ["More energy"], note: "From February.", at: NOW - DAY },
      ] },
      "2025–26": { done: 20, total: 20, complete: true, auto: false, feedback: [{ key: "2025–26:arc-complete", changes: ["Better mood"], note: "Cleared before.", at: NOW - DAY }] },
    },
  };
  const live = cleanData(raw, NOW);
  const cleared = cleanData(raw, CUTOFF);
  const before = cleanData(raw, CUTOFF - 1);
  const liveRec = live ? (live as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  const clearedRec = cleared ? (cleared as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  const beforeRec = before ? (before as Record<string, unknown>).arcRecords as Record<string, Record<string, unknown>> : {};
  const kept = liveRec["2026–27"]?.feedback as { key: string; note: string }[] | undefined;
  const keptBefore = beforeRec["2026–27"]?.feedback as unknown[] | undefined;
  return !!live && !!cleared && !!before && Array.isArray(kept) && kept.length === 2 && kept[0].note === "From November." && kept[1].note === "From February." && JSON.stringify(liveRec["2025–26"]) === JSON.stringify({ done: 20, total: 20, complete: true, auto: false }) && JSON.stringify(clearedRec["2026–27"]) === JSON.stringify({ done: 5, total: 20, complete: true, auto: true }) && JSON.stringify(clearedRec["2025–26"]) === JSON.stringify({ done: 20, total: 20, complete: true, auto: false }) && Array.isArray(keptBefore) && keptBefore.length === 2 && !JSON.stringify(live).includes("Cleared before.") && !JSON.stringify(cleared).includes("From November.");
})());
check("cleanData keeps only well-formed Winter Arc ticks and drops junk (including old Arc Scout pick keys)", (() => {
  const { arcChallenges: _arc, ...base } = backupData(sampleState());
  const d = cleanData({
    ...base,
    arcChallenges: { [ARC_TICK]: true, "2026–27:not-a-real-challenge": true, "2025–26:Six AM": true, "no-season": true, junk: true, "2026–27:december": "yes", "2026–27:december:pick:abcdefghijk": true },
    arcPicks: [{ monthKey: "2026–27:november", videoId: "dQw4w9WgXcQ", title: "x", channel: "y", task: "z", addedAt: 1 }],
    arcChallengesExtra: 1,
  });
  const ticks = d ? (d as Record<string, unknown>).arcChallenges as Record<string, unknown> : {};
  // The Worker checks the shape (any well-formed season:slug tick); the client's sanitizeArcChallenges then keeps only
  // ticks for real challenges on load. Arc Scout is gone, so picks are never stored.
  return !!d && JSON.stringify(Object.keys(ticks)) === JSON.stringify([ARC_TICK, "2026–27:not-a-real-challenge"]) && !("arcPicks" in d) && !("arcChallengesExtra" in d);
})());
check("cleanData keeps only well-formed custom flows, drops junk ones and normalises missing numbers", (() => {
  const d = cleanData({
    ...backupData(sampleState()),
    flows: [
      { id: "f1", name: "Evening", rest: 20, minutes: 8, exercises: ["yoga-child", "yoga-fold"], createdAt: 5 },
      { id: "f2", name: "No poses", rest: 15, minutes: 1, exercises: [] },
      { id: "", name: "No id", rest: 15, minutes: 1, exercises: ["yoga-child"] },
      { id: "f3", name: "Junk poses", rest: "x", minutes: "y", exercises: ["yoga-child", 4, null, "cat-cow"] },
      "nope",
      null,
    ],
  }) as { flows?: Record<string, unknown>[] } | null;
  const flows = d?.flows ?? [];
  return flows.length === 2 && flows[0].id === "f1" && flows[1].id === "f3" && JSON.stringify(flows[1].exercises) === JSON.stringify(["yoga-child", "cat-cow"]) && flows[1].rest === 15 && flows[1].minutes === 1 && flows[1].createdAt === 0;
})());
check("cleanData rejects missing or misshapen fields", cleanData(null) === null && cleanData([]) === null && cleanData({ food: [] }) === null && cleanData({ ...backupData(sampleState()), food: "nope" }) === null && cleanData({ ...backupData(sampleState()), water: [] }) === null && cleanData({ ...backupData(sampleState()), active: "x" }) === null && cleanData({ ...backupData(sampleState()), onboarded: "yes" })?.onboarded === false);

/* ------------------------------------------------------ 2. Clerk identity */

{
  const f = makeFakes();
  const r1 = await handle(req("GET", "/api/backup"), envFor(), deps(f));
  check("no token → 401 JSON", r1.status === 401 && (await r1.json()).error === "unauthorized");
  const r2 = await handle(req("GET", "/api/backup", "not-a-jwt"), envFor(), deps(f));
  check("garbage token → 401", r2.status === 401);
  const expired = await signToken({ email: "asha@example.com" }, { exp: "-1m" });
  check("expired token → 401", (await handle(req("GET", "/api/backup", expired), envFor(), deps(f))).status === 401);
  const wrongIssuer = await signToken({ email: "asha@example.com" }, { iss: "https://evil.test" });
  check("token from another issuer → 401", (await handle(req("GET", "/api/backup", wrongIssuer), envFor(), deps(f))).status === 401);
  const badSub = await signToken({ email: "asha@example.com" }, { sub: "org_123" });
  check("token without a Clerk user id → 401", (await handle(req("GET", "/api/backup", badSub), envFor(), deps(f))).status === 401);
  const good = await signToken({ email: "Asha@Example.com" });
  const r3 = await handle(req("GET", "/api/backup", good), envFor(), deps(f));
  const b3 = await r3.json();
  check("valid token with no saved file → 404 not_found", r3.status === 404 && b3.error === "not_found");
  check("the email claim is used directly (no /v1/me call)", f.state.meCalls === 0);
  check("no Clerk secret key anywhere in the Worker", !/sk_(test|live)_|CLERK_SECRET/.test(readFileSync("worker/index.ts", "utf8")));
}

/* ------------------------------------------------- 3. save, read, delete */

{
  const f = makeFakes();
  const token = await signToken({ email: "Asha@Example.com" });
  const state = sampleState();

  const bad = await handle(req("PUT", "/api/backup", token, { data: { food: "nope" } }), envFor(), deps(f));
  check("PUT with a bad body → 400 and nothing stored", bad.status === 400 && f.repo.size === 0);
  const big = await handle(req("PUT", "/api/backup", token, { data: { ...backupData(state), water: { big: "x".repeat(5 * 1024 * 1024) } } }), envFor(), deps(f));
  const bigBody = await big.json();
  check("PUT over 4 MB → 413", big.status === 413 && bigBody.error === "too_large" && /4 MB/.test(bigBody.message ?? "") && f.repo.size === 0);

  const put = await handle(req("PUT", "/api/backup", token, { data: { ...backupData(state), account: { userId: "user_2abc" } } }), envFor(), deps(f));
  const saved = await put.json();
  const stored = f.repo.get("users/asha%40example.com.json");
  const doc = stored ? (JSON.parse(stored.text) as BackupFile) : null;
  check("PUT saves the backup under users/<email>.json", put.status === 200 && !!doc && doc.app === "form" && doc.version === 1 && doc.email === "asha@example.com" && doc.userId === "user_2abc" && doc.updatedAt === NOW, JSON.stringify(saved).slice(0, 120));
  check("the file holds the profile, all logs, Winter Arc ticks and records, but not the Clerk snapshot", !!doc && doc.data.profile?.name === "Asha Rao" && doc.data.food.length === 1 && doc.data.water["2026-12-25"] === 750 && doc.data.workouts.length === 1 && doc.data.plans.length === 1 && doc.data.activities.length === 1 && JSON.stringify(doc.data.pins) === JSON.stringify(["football", "walk"]) && doc.data.flows.length === 1 && doc.data.flows[0].name === "Morning stretch" && JSON.stringify(doc.data.flows[0].exercises) === JSON.stringify(["yoga-mountain", "cat-cow", "yoga-fold"]) && JSON.stringify(doc.data.arcChallenges) === JSON.stringify({ [ARC_TICK]: true }) && JSON.stringify(doc.data.arcRecords) === JSON.stringify({ "2026–27": { done: 3, total: 20, complete: false, auto: true } }) && !("account" in (doc.data as Record<string, unknown>)) && JSON.stringify(Object.keys(doc.data)) === JSON.stringify(TWELVE_FIELDS));
  check("the Worker response carries the saved backup", saved.backup.updatedAt === NOW && saved.backup.email === "asha@example.com");

  const get = await handle(req("GET", "/api/backup", token), envFor(), deps(f));
  const got = await get.json();
  check("a new device GETs the same backup back", get.status === 200 && canonicalJson(got.backup.data) === canonicalJson(doc?.data));

  {
    const DAY = 86_400_000;
    const CUTOFF = Date.UTC(2027, 2, 31);
    const withFb = {
      ...backupData(state),
      arcRecords: {
        "2026–27": { done: 3, total: 20, complete: false, auto: true, feedback: [
          { key: "2026–27:arc-complete", changes: ["Better sleep"], note: "Saved in November.", at: NOW - 60 * DAY },
          { key: "2026–27:pick-february-3", changes: ["More energy"], note: "Saved in February.", at: NOW - 2 * DAY },
        ] },
        "2025–26": { done: 20, total: 20, complete: true, auto: false, feedback: [{ key: "2025–26:arc-complete", changes: ["Better mood"], note: "Cleared before.", at: NOW - 2 * DAY }] },
      },
    };
    const putAt = async (clock: number) => {
      const r = await handle(req("PUT", "/api/backup", token, { data: withFb }), envFor(), { fetch: (input, init) => f.fetchImpl(input, init), now: () => clock });
      const text = f.repo.get("users/asha%40example.com.json")?.text ?? "";
      const doc = text ? (JSON.parse(text) as BackupFile) : null;
      const rec = doc ? (doc.data.arcRecords as unknown as Record<string, { done: number; total: number; complete: boolean; auto: boolean; feedback?: { key: string; note: string }[] }>) : {};
      return { status: r.status, text, rec };
    };
    const live = await putAt(NOW);
    const before = await putAt(CUTOFF - 1);
    const atCutoff = await putAt(CUTOFF);
    // Restore the earlier backup for the checks that follow.
    if (stored) f.repo.set("users/asha%40example.com.json", stored);
    const liveKept = live.rec["2026–27"]?.feedback ?? [];
    const beforeKept = before.rec["2026–27"]?.feedback ?? [];
    check("PUT /api/backup keeps a live season's feedback (November and February entries alike), drops feedback for a season already cleared on 31 March using the Worker clock, and keeps the counts", live.status === 200 && liveKept.length === 2 && liveKept[0].note === "Saved in November." && liveKept[1].note === "Saved in February." && live.rec["2026–27"].done === 3 && !("feedback" in (live.rec["2025–26"] ?? {})) && live.rec["2025–26"]?.done === 20 && !live.text.includes("Cleared before.") && beforeKept.length === 2 && JSON.stringify(live.rec["2026–27"]) === JSON.stringify(before.rec["2026–27"]), JSON.stringify(liveKept));
    check("PUT /api/backup drops a season's feedback on 31 March 00:00 UTC (it is still saved one millisecond earlier) and leaves the season's counts", atCutoff.status === 200 && atCutoff.rec["2026–27"]?.feedback === undefined && JSON.stringify(atCutoff.rec["2026–27"]) === JSON.stringify({ done: 3, total: 20, complete: false, auto: true }) && !atCutoff.text.includes("Saved in November.") && !atCutoff.text.includes("Saved in February."), JSON.stringify(atCutoff.rec["2026–27"]));
  }

  f.state.conflictOnce = true;
  const putsBefore = f.calls.filter((c) => c.startsWith("PUT ")).length;
  const second = sampleState({ water: { "2026-12-25": 1500 } });
  const put2 = await handle(req("PUT", "/api/backup", token, { data: backupData(second) }), envFor(), deps(f));
  const putsAfter = f.calls.filter((c) => c.startsWith("PUT ")).length;
  const doc2 = JSON.parse(f.repo.get("users/asha%40example.com.json")!.text) as BackupFile;
  check("a 409 from GitHub (file changed mid-save) is retried once with the fresh sha", put2.status === 200 && putsAfter - putsBefore === 2 && doc2.data.water["2026-12-25"] === 1500, `${put2.status} puts=${putsAfter - putsBefore}`);

  const other = await signToken({ email: "someone@else.com" });
  const otherGet = await handle(req("GET", "/api/backup", other), envFor(), deps(f));
  check("another email sees no backup (each email has its own file)", otherGet.status === 404 && !f.repo.has("users/someone%40else.com.json"));

  const del = await handle(req("DELETE", "/api/backup", token), envFor(), deps(f));
  const del2 = await handle(req("DELETE", "/api/backup", token), envFor(), deps(f));
  check("DELETE removes the file, and again reports nothing to delete", del.status === 200 && (await del.json()).deleted === true && !f.repo.has("users/asha%40example.com.json") && del2.status === 200 && (await del2.json()).deleted === false);
}

/* ----------------------------------- 3b. a long workout log beyond 1 MB */

{
  const f = makeFakes();
  const token = await signToken({ email: "Asha@Example.com" });
  // 5,000 finished sessions is decades of training — past GitHub's 1 MB inline limit.
  const sessions = Array.from({ length: 5000 }, (_, i) => ({
    id: `w${i}`,
    date: `2026-01-01`,
    title: `Push day ${i}`,
    exercises: [
      { exerciseId: "bench", sets: [{ reps: 8, weight: 40 + (i % 30), done: true }, { reps: 8, weight: 42.5, done: true }] },
      { exerciseId: "plank", sets: [{ seconds: 60, done: true }] },
    ],
  }));
  const state = sampleState({ workouts: sessions });
  const payload = { ...backupData(state), profile: { ...state.profile, name: "Asha Rao" } };
  const text = JSON.stringify(payload);
  check("the long-log fixture is over 1 MB", Buffer.byteLength(text, "utf8") > 1024 * 1024, String(Buffer.byteLength(text, "utf8")));
  const put = await handle(req("PUT", "/api/backup", token, { data: payload }), envFor(), deps(f));
  check("a log over 1 MB still saves (200)", put.status === 200);
  const stored = f.repo.get("users/asha%40example.com.json");
  check("every session is stored, none trimmed", !!stored && (JSON.parse(stored.text) as BackupFile).data.workouts.length === 5000);
  const get = await handle(req("GET", "/api/backup", token), envFor(), deps(f));
  const got = await get.json();
  check("a log over 1 MB loads back in full via the raw fallback", get.status === 200 && f.state.rawCalls === 1 && got.backup.data.workouts.length === 5000 && got.backup.data.workouts[4999].id === "w4999" && canonicalJson(got.backup.data) === canonicalJson(payload));

  // Over the 4 MB ceiling is still refused.
  const huge = { ...payload, workouts: [...sessions, ...sessions, ...sessions, ...sessions] };
  const tooBig = await handle(req("PUT", "/api/backup", token, { data: huge }), envFor(), deps(f));
  check("a log over 4 MB is refused with 413", tooBig.status === 413 && Buffer.byteLength(JSON.stringify(huge), "utf8") > 4 * 1024 * 1024);
  const still = await handle(req("GET", "/api/backup", token), envFor(), deps(f));
  check("the refused save left the stored log untouched", still.status === 200 && (await still.json()).backup.data.workouts.length === 5000);
}

/* ------------------------------------------- 4. email from Clerk /v1/me */

{
  const f = makeFakes();
  // A default Clerk session token has no email claim: the Worker asks /v1/me.
  const token = await signToken({ sid: "sess_1" });
  const put = await handle(req("PUT", "/api/backup", token, { data: backupData(sampleState()) }), envFor(), deps(f));
  const meCall = f.calls.find((c) => c.endsWith("/v1/me"));
  check("token without an email claim → email comes from Clerk's /v1/me (primary address)", put.status === 200 && f.state.meCalls === 1 && !!meCall && f.repo.has("users/asha%40example.com.json"), `${put.status} me=${f.state.meCalls}`);
  check("…and the backup records that email", put.status === 200 && (await put.json()).backup.email === "asha@example.com");

  f.state.me = { email_addresses: [], primary_email_address_id: "" };
  const noEmail = await handle(req("GET", "/api/backup", token), envFor(), deps(f));
  const noEmailBody = await noEmail.json();
  check("account with no email address → 409 no_email with a clear message", noEmail.status === 409 && noEmailBody.error === "no_email" && /Add an email address/.test(noEmailBody.message));
}

/* ---------------------------------------------- 5. configuration failuress */

{
  const f = makeFakes();
  const token = await signToken({ email: "asha@example.com" });
  const noRepo = await handle(req("GET", "/api/backup", token), envFor({ GITHUB_REPO: "" }), deps(f));
  const noRepoBody = await noRepo.json();
  check("no GITHUB_REPO → 503 not_configured naming GITHUB_REPO", noRepo.status === 503 && noRepoBody.error === "not_configured" && /GITHUB_REPO/.test(noRepoBody.message));
  const noToken = await handle(req("GET", "/api/backup", token), envFor({ GITHUB_TOKEN: "" }), deps(f));
  check("no GITHUB_TOKEN → 503 not_configured naming GITHUB_TOKEN", noToken.status === 503 && /GITHUB_TOKEN/.test((await noToken.json()).message));
  const noClerk = await handle(req("GET", "/api/backup", token), envFor({ CLERK_ISSUER: "" }), deps(f));
  check("no CLERK_ISSUER → 503 not_configured naming CLERK_ISSUER", noClerk.status === 503 && /CLERK_ISSUER/.test((await noClerk.json()).message));
  const badToken = await handle(req("GET", "/api/backup", token), envFor({ GITHUB_TOKEN: "wrong" }), deps(f));
  const badBody = await badToken.json();
  check("GitHub refusing the token → 502 with a message that names GITHUB_TOKEN", badToken.status === 502 && /GITHUB_TOKEN/.test(badBody.message), badBody.message);
  f.state.ghStatus = 404;
  const noBranch = await handle(req("PUT", "/api/backup", token, { data: backupData(sampleState()) }), envFor(), deps(f));
  const noBranchBody = await noBranch.json();
  check("missing repository/branch → 502 naming GITHUB_REPO and GITHUB_BRANCH", noBranch.status === 502 && /GITHUB_REPO/.test(noBranchBody.message) && /GITHUB_BRANCH/.test(noBranchBody.message), noBranchBody.message);
  f.state.ghStatus = 0;
  f.state.jwksDown = true;
  const cold = makeFakes();
  cold.state.jwksDown = true;
  const unknownKid = await new SignJWT({ email: "x@y.z" }).setProtectedHeader({ alg: "RS256", kid: "other-key" }).setIssuer(ISSUER).setSubject("user_9").setExpirationTime("5m").sign(privateKey);
  const r = await handle(req("GET", "/api/backup", unknownKid), envFor(), deps(cold));
  check("Clerk keys unavailable → 502 clerk_unreachable", r.status === 502 && (await r.json()).error === "clerk_unreachable");
  const wrongMethod = await handle(req("POST", "/api/backup", token, {}), envFor(), deps(f));
  check("POST → 405 with Allow: GET, PUT, DELETE", wrongMethod.status === 405 && wrongMethod.headers.get("allow") === "GET, PUT, DELETE");
  const unknownApi = await handle(req("GET", "/api/nope"), envFor(), deps(f));
  check("unknown /api path → 404 JSON", unknownApi.status === 404 && (await unknownApi.json()).error === "not_found");
  let assetHit = "";
  const assets = { fetch: async (request: Request) => { assetHit = new URL(request.url).pathname; return new Response("spa", { status: 200 }); } };
  const page = await handle(new Request("https://form.example/training"), { ...envFor(), ASSETS: assets }, deps(f));
  check("non-/api requests go to the static site (ASSETS)", page.status === 200 && assetHit === "/training");
}

/* ------------------------------------------------ 6. client helpers */

{
  const acc: SyncedAccount = sanitizeAccount({ userId: "user_2abc", name: "Asha Rao", email: "asha@example.com", methods: ["email"], signedInAt: 5 })!;
  const state = { ...sampleState(), active: { title: "Push", startedAt: 99, exercises: [] }, account: acc };
  const data = backupData(state);
  check("backupData carries profile, onboarding, food, water, workouts, active, plans, activities, pins, flows, Winter Arc ticks and records — no account/version",
    JSON.stringify(Object.keys(data)) === JSON.stringify(TWELVE_FIELDS) && JSON.stringify(data.pins) === JSON.stringify(["football", "walk"]) && JSON.stringify(data.flows) === JSON.stringify(sampleState().flows) && JSON.stringify(data.arcChallenges) === JSON.stringify({ [ARC_TICK]: true }) && JSON.stringify(data.arcRecords) === JSON.stringify({ "2026–27": { done: 3, total: 20, complete: false, auto: true } }) && !("account" in (data as Record<string, unknown>)) && !("version" in (data as Record<string, unknown>)));
  check("hasLocalData is false only on a truly fresh device", hasLocalData(emptyState) === false && hasLocalData({ ...emptyState, water: { "2026-12-25": 250 } }) === true && hasLocalData({ ...emptyState, plans: sampleState().plans }) === true && hasLocalData({ ...emptyState, arcChallenges: { [ARC_TICK]: true } }) === true && hasLocalData({ ...emptyState, arcRecords: sampleState().arcRecords }) === true && hasLocalData(sampleState()) === true);
  check("canonicalJson ignores key order but not values", canonicalJson({ b: 1, a: [2, { d: 4, c: 3 }] }) === canonicalJson({ a: [2, { c: 3, d: 4 }], b: 1 }) && canonicalJson({ a: 1 }) !== canonicalJson({ a: 2 }));
  const restored = stateFromBackup(data as BackupData, emptyState);
  check("stateFromBackup restores every log, the profile, Winter Arc ticks and records", restored.profile?.name === "Asha Rao" && restored.onboarded && restored.food.length === 1 && restored.water["2026-12-25"] === 750 && restored.workouts.length === 1 && restored.plans.length === 1 && restored.activities.length === 1 && JSON.stringify(restored.pins) === JSON.stringify(["football", "walk"]) && restored.flows.length === 1 && restored.flows[0].name === "Morning stretch" && JSON.stringify(restored.flows[0].exercises) === JSON.stringify(["yoga-mountain", "cat-cow", "yoga-fold"]) && JSON.stringify(restored.arcChallenges) === JSON.stringify({ [ARC_TICK]: true }) && JSON.stringify(restored.arcRecords) === JSON.stringify({ "2026–27": { done: 3, total: 20, complete: false, auto: true } }) && restored.active?.title === "Push" && restored.version === 6);
  check("Backup round-trips Winter Arc feedback inside arcRecords (still twelve fields) and older records without feedback load unchanged", (() => {
  const recent = Date.now() - 60_000;
  const records = { "2026–27": { done: 2, total: 20, complete: true, auto: true, feedback: [{ key: "2026–27:arc-complete", changes: ["Better sleep"], note: "Slept better", at: recent }, { key: "2026–27:pick-february-3", changes: ["More energy", "Sharper focus"], note: "", at: recent + 1 }] } };
  const data = backupData(sampleState({ arcRecords: records }));
  const cleaned = cleanData(data);
  const restored = cleaned ? stateFromBackup(cleaned as BackupData, emptyState) : null;
  const old = stateFromBackup({ ...(data as BackupData), arcRecords: { "2026–27": { done: 3, total: 20, complete: false, auto: true } } } as BackupData, emptyState);
  return JSON.stringify(Object.keys(data)) === JSON.stringify(TWELVE_FIELDS) && !!restored && JSON.stringify(restored.arcRecords) === JSON.stringify(records) && !!old && JSON.stringify(old.arcRecords) === JSON.stringify({ "2026–27": { done: 3, total: 20, complete: false, auto: true } }) && !("feedback" in old.arcRecords["2026–27"]);
})());
check("an older backup without Winter Arc fields restores with empty ticks and records, and junk ticks, junk records or stray arcPicks are dropped on load", (() => {
    const old = stateFromBackup({ ...(data as BackupData), arcChallenges: undefined, arcRecords: undefined } as unknown as BackupData, emptyState);
    const dirty = stateFromBackup({ ...(data as BackupData), arcChallenges: { "2026–27:not-a-challenge": true, "2025–26:six-am-reset": true, junk: true }, arcRecords: { "2026–27": { done: 9, total: 20, complete: true, auto: true, videoId: "dQw4w9WgXcQ" }, "bad": { done: 1, total: 2, complete: true, auto: false }, "2025–26": { done: 99, total: 19, complete: "yes", auto: 1 } }, arcPicks: [{ monthKey: "2026–27:november", videoId: "dQw4w9WgXcQ", title: "x", channel: "y", task: "z", addedAt: 1 }] } as unknown as BackupData, emptyState);
    return JSON.stringify(old.arcChallenges) === "{}" && JSON.stringify(old.arcRecords) === "{}" && !("arcPicks" in old) && JSON.stringify(dirty.arcChallenges) === "{}" && JSON.stringify(dirty.arcRecords) === JSON.stringify({ "2026–27": { done: 9, total: 20, complete: true, auto: true }, "2025–26": { done: 19, total: 19, complete: false, auto: false } }) && !JSON.stringify(dirty).includes("dQw4w9WgXcQ") && !("arcPicks" in dirty);
  })());
  check("timed holds (seconds, no reps or weight) survive the backup clean and a restore unchanged", (() => {
    const timed = sampleState({
      workouts: [{ id: "w1", date: "2026-12-24", title: "Morning stretch", exercises: [{ exerciseId: "plank", sets: [{ reps: 0, weight: 0, seconds: 45 }, { reps: 0, weight: 0, seconds: 90 }] }, { exerciseId: "goblet", sets: [{ reps: 10, weight: 20 }] }] }],
      active: { title: "Yoga", startedAt: 1, rest: 20, exercises: [{ exerciseId: "yoga-child", sets: [{ reps: 0, weight: 0, seconds: 60 }] }] },
    });
    const cleaned = cleanData(backupData(timed));
    const back = stateFromBackup(cleaned as BackupData, emptyState);
    const holds = cleaned?.workouts[0]?.exercises[0]?.sets ?? [];
    const reps = cleaned?.workouts[0]?.exercises[1]?.sets ?? [];
    return JSON.stringify(cleaned?.workouts) === JSON.stringify(timed.workouts) && JSON.stringify(cleaned?.active) === JSON.stringify(timed.active)
      && JSON.stringify(back.workouts) === JSON.stringify(timed.workouts) && JSON.stringify(back.active?.exercises) === JSON.stringify(timed.active?.exercises)
      && holds.length === 2 && holds[0]?.seconds === 45 && holds[1]?.seconds === 90 && holds[0]?.reps === 0 && holds[0]?.weight === 0
      && reps.length === 1 && !("seconds" in reps[0]);
  })());
  check("pins are cleaned on load: only real, pin-able activities survive (no yoga, no junk)", JSON.stringify(normalizeState({ pins: ["walk", "yoga", "nope", 3, "walk", "football"] }).pins) === JSON.stringify(["walk", "football"]) && JSON.stringify(normalizeState({}).pins) === "[]" && JSON.stringify(stateFromBackup({ ...(data as BackupData), pins: ["yoga", "swim"] }, emptyState).pins) === JSON.stringify(["swim"]));
  check("pins alone count as local data, so a pins-only device is never overwritten silently", hasLocalData({ ...emptyState, pins: ["walk"] }) === true);
  check("custom flows are cleaned on load: flow poses only (yoga + cat–cow, never gym moves), named flows only, length re-estimated", (() => {
    const clean = normalizeState({
      flows: [
        { id: "f1", name: "  Morning   stretch ", rest: 999, minutes: 99, exercises: ["yoga-child", "squat", "cat-cow", "yoga-child", "nope"], createdAt: 7 },
        { id: "f2", name: "X", exercises: ["yoga-child"] },
        { id: "f3", name: "No poses", exercises: ["squat"] },
        { id: "f4", name: "Tiny rest", rest: 1, exercises: ["yoga-fold"] },
        { id: "f1", name: "Duplicate id", exercises: ["cat-cow"] },
        "junk",
      ],
    }).flows;
    return clean.length === 2 && clean[0].id === "f1" && clean[0].name === "Morning stretch" && clean[0].rest === 60 && clean[0].minutes === 4 && JSON.stringify(clean[0].exercises) === JSON.stringify(["yoga-child", "cat-cow"]) && clean[0].createdAt === 7 && clean[1].id === "f4" && clean[1].rest === 5 && clean[1].minutes === 2 && JSON.stringify(normalizeState({}).flows) === "[]";
  })());
  check("flows alone count as local data, so a flows-only device is never overwritten silently", hasLocalData({ ...emptyState, flows: sampleState().flows }) === true);
  const restoredWithAccount = stateFromBackup(data as BackupData, state);
  check("loading a backup on a signed-in device keeps that device's Clerk snapshot", restoredWithAccount.account?.userId === "user_2abc" && stateFromBackup(data as BackupData, emptyState).account === undefined);
  const { diet: _diet, birthDate: _birthDate, ...oldProfile } = data.profile!;
  const oldBackup = stateFromBackup({ ...(data as BackupData), onboarded: false, profile: oldProfile as typeof data.profile }, emptyState);
  check("an older backup (no diet or date of birth) is upgraded on load like local data", oldBackup.onboarded === false && oldBackup.profile?.diet === "nonveg" && /^\d{4}-\d{2}-\d{2}$/.test(oldBackup.profile?.birthDate ?? ""), JSON.stringify(oldBackup.profile));
  const json = (status: number, body: unknown, type = "application/json") => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": type } });
  const fakeFetch = (handler: (url: string, init: RequestInit) => Response | Promise<Response>) =>
    (async (input: RequestInfo | URL, init?: RequestInit) => handler(String(input), init ?? {})) as typeof fetch;

  const file: BackupFile = { app: "form", version: 1, email: "asha@example.com", userId: "user_2abc", updatedAt: 123, data };
  check("fetchBackup: static host answering HTML → unavailable", (await fetchBackup("t", fakeFetch(() => new Response("<!doctype html>", { status: 200, headers: { "content-type": "text/html" } })))).status === "unavailable");
  check("fetchBackup: 404 not_found → none", (await fetchBackup("t", fakeFetch(() => json(404, { error: "not_found" })))).status === "none");
  check("fetchBackup: 401 → unauthorized", (await fetchBackup("t", fakeFetch(() => json(401, { error: "unauthorized" })))).status === "unauthorized");
  const okRes = await fetchBackup("tok_1", fakeFetch((url, init) => { check("fetchBackup calls /api/backup with the Clerk bearer token", url === "/api/backup" && new Headers(init.headers).get("authorization") === "Bearer tok_1"); return json(200, { backup: file }); }));
  check("fetchBackup: 200 → ok with the backup", okRes.status === "ok" && okRes.backup.updatedAt === 123 && okRes.backup.data.profile?.name === "Asha Rao");
  const errRes = await fetchBackup("t", fakeFetch(() => json(503, { error: "not_configured", message: "Backups are not set up yet: GITHUB_REPO must be set." })));
  check("fetchBackup: a Worker error keeps its message", errRes.status === "error" && /GITHUB_REPO must be set/.test(errRes.message));
  check("fetchBackup: network failure → friendly error", /Couldn't reach your backup/.test(((await fetchBackup("t", fakeFetch(() => { throw new TypeError("offline"); }))) as { message?: string }).message ?? ""));
  let putInit: RequestInit | null = null;
  const putRes = await pushBackup("tok_2", state, fakeFetch((url, init) => { putInit = init; return json(200, { backup: { ...file, updatedAt: 456 } }); }));
  const sent = putInit ? (JSON.parse(String((putInit as RequestInit).body)) as { data: BackupData }) : null;
  check("pushBackup PUTs { data } (no account) with the bearer token", putRes.status === "ok" && putRes.backup.updatedAt === 456 && (putInit as RequestInit | null)?.method === "PUT" && new Headers((putInit as RequestInit).headers).get("authorization") === "Bearer tok_2" && !!sent && canonicalJson(sent.data) === canonicalJson(data) && !("account" in (sent.data as Record<string, unknown>)));
  check("deleteBackupFile: true when deleted, true when already gone, false on error", (await deleteBackupFile("t", fakeFetch(() => json(200, { deleted: true })))) === true && (await deleteBackupFile("t", fakeFetch(() => json(200, { deleted: false })))) === true && (await deleteBackupFile("t", fakeFetch(() => json(500, { error: "x", message: "no" })))) === false && (await deleteBackupFile("t", fakeFetch(() => new Response("oops", { status: 500, headers: { "content-type": "text/plain" } })))) === false);
  check("isBackupFile rejects shapes that are not a FORM backup", isBackupFile(null) === false && isBackupFile({ ...file, app: "other" }) === false && isBackupFile({ ...file, data: { ...data, food: "x" } }) === false && isBackupFile(file) === true);
  check("backupTimeText formats a saved time and is empty for 0", backupTimeText(0) === "" && backupTimeText(NOW).length > 8);
  check("normalizeState keeps a restored backup intact", normalizeState({ ...(data as BackupData), version: 6 }).plans.length === 1);
}

/* ------------------------------------------------- 7. wiring and copy */

const read = (p: string) => readFileSync(p, "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");
{
  const bridge = read("src/components/CloudBridge.tsx");
  const card = read("src/components/CloudCard.tsx");
  const accountCard = read("src/components/AccountCard.tsx");
  const app = read("src/App.tsx");
  const onboarding = read("src/components/Onboarding.tsx");
  const profile = read("src/pages/Profile.tsx");
  const about = read("src/pages/About.tsx");
  const readme = read("README.md");
  const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string> };
  const wrangler = read("wrangler.jsonc");
  const wranglerNoComments = wrangler.replace(/^\s*\/\/.*$/gm, "");
  const cfg = JSON.parse(wranglerNoComments) as {
    name: string;
    main?: string;
    assets?: { directory?: string; binding?: string; run_worker_first?: string[] | boolean };
    secrets?: unknown;
    pages_build_output_dir?: string;
    compatibility_date?: string;
    vars: Record<string, string>;
    env?: unknown;
  };
  const workerSrc = read("worker/index.ts");

  check("CloudBridge: a fresh device (no local data) loads the backup without asking", bridge.includes("if (!hasLocalData(local)) {") && bridge.includes("applyDownload(backup.data, backup.updatedAt);") && bridge.includes("Welcome back — your data was restored from your backup."));
  check("CloudBridge: a device with different data is asked before anything is replaced", bridge.includes('title: "Load your saved data?"') && bridge.includes('cancelLabel: "Keep this device\'s data"') && bridge.includes('setCloud({ kind: "paused", email, updatedAt: backup.updatedAt })') && bridge.includes('title: "Back up this device\'s data?"') && bridge.includes('confirmLabel: "Overwrite backup"'));
  check("CloudBridge pushes changes automatically after a pause, only while in step", bridge.includes("r.timer = window.setTimeout(() => void push(), 1200);") && bridge.includes("if (!syncing || saving) return;") && bridge.includes("if (dataCanon === r.pushed) return;"));
  check("CloudBridge ignores late answers after sign-out and stops on sign-out", bridge.includes("r.epoch += 1;") && bridge.includes('if (epoch !== r.epoch) return;') && bridge.includes('setCloud({ kind: "off" });'));
  check("CloudCard lists backup states and the two paused actions", card.includes('state.kind === "checking"') && card.includes('state.kind === "synced"') && card.includes('state.kind === "paused"') && card.includes('state.kind === "error"') && card.includes("Back up this device") && card.includes("Load saved data") && card.includes("Try again") && card.includes("Saved with your email"));
  check("Profile shows the backup card next to the account card", profile.includes('<AccountCard account={state.account} onSync={syncAccount} notify={notify} profile={state.profile} />\n          <CloudCard />'));
  check("App wraps both onboarding and the app in CloudBridge only when Clerk is configured", app.includes('const clerkOn = clerkPublishableKey() !== "";') && app.includes("<ConfirmProvider>{wrap(<Onboarding onDone={completeOnboarding} />)}</ConfirmProvider>") && app.includes("{wrap(\n      <div className=\"shell\">") && app.includes("</CloudBridge>"));
  check("Onboarding offers 'Already have an account?' sign-in to bring back a backup (only when Clerk is configured), plus Load saved data when the device has different data", onboarding.includes("function OnboardCloud()") && onboarding.includes("if (!clerkPublishableKey()) return null;") && onboarding.includes('className="onboard__cloud onboard__cloud--account"') && onboarding.includes("Already have an account?") && onboarding.includes("Sign in and your profile, logs and plans from your other device come back on this one.") && onboarding.includes('mode="modal"') && onboarding.includes("<OnboardCloud />") && onboarding.includes("Signed in as <strong>{state.email}</strong>") && onboarding.includes("Load saved data"));
  check("Delete account also deletes the email backup before the Clerk user", accountCard.includes("await cloud.deleteBackup().catch(() => false);\n      await user.delete();") && accountCard.includes("and the backup saved under your email.") && accountCard.includes("If\n          you change your email, backups continue under the new address."));
  check("Account card hint: signing in backs up under your email", accountCard.includes("Signing in backs up your profile and logs under your email, so they come back when you sign in on a new device."));
  check("About explains the optional sign-in and the email backup", flat(about).includes("Signed out, your profile and logs stay in this browser on this device and are never uploaded.") && flat(about).includes("When you sign in, FORM backs up your profile and logs under your email address in the site owner&rsquo;s private GitHub repository, so signing in on a new device brings everything back.") && about.includes("Sign-in is optional.") && flat(about).includes("Clerk handles it with Google, Apple or Microsoft") && flat(about).includes("You can change your email, username, phone number or password — or delete your account — from Profile."));
  check("Footer and onboarding privacy line mention the backup", app.includes("Saved in this browser, backed up under your email when you sign in.") && onboarding.includes("Saved in this browser; sign in to back it up under your email."));
  check("wrangler.jsonc: Worker config (main + static assets from dist, /api/* runs the Worker first, no Pages or preview fields), same public vars, no GITHUB_TOKEN", cfg.name === "form-fuel" && cfg.main === "worker/index.ts" && cfg.pages_build_output_dir === undefined && cfg.secrets === undefined && cfg.env === undefined && cfg.assets !== undefined && cfg.assets.directory === "./dist" && cfg.assets.binding === "ASSETS" && JSON.stringify(cfg.assets.run_worker_first) === JSON.stringify(["/api/*"]) && /^\d{4}-\d{2}-\d{2}$/.test(cfg.compatibility_date ?? "") && Object.keys(cfg.vars).join(",") === "CLERK_ISSUER,GITHUB_REPO,GITHUB_BRANCH" && cfg.vars.CLERK_ISSUER === "https://sought-molly-7194.clerk.accounts.dev" && cfg.vars.GITHUB_BRANCH === "main" && cfg.vars.GITHUB_REPO === "" && !("GITHUB_TOKEN" in cfg.vars), JSON.stringify(cfg).slice(0, 200));
  check("worker/index.ts is the Worker entry (default export hands requests to handle(), ASSETS fallback kept); the Pages Function and _routes.json are gone; no _redirects rewrite that could catch assets", workerSrc.includes("export default {") && /fetch\(request: Request, env: Env\): Promise<Response> \{\s*return handle\(request, env\);/.test(workerSrc) && workerSrc.includes("if (env.ASSETS) return env.ASSETS.fetch(request);") && !existsSync("functions") && !existsSync("public/_routes.json") && !existsSync("public/_redirects") && !existsSync("dist/_redirects"));
  check("the Worker config explains that name must match the dashboard and GITHUB_TOKEN is a dashboard secret, not a var", flat(wrangler).includes("GITHUB_TOKEN") && flat(wrangler).includes("must match the Worker") && /Settings → Variables\s*\/\/\s*and Secrets/.test(wrangler) && flat(wrangler).includes("NOT set here"));
  check("the old Pages-only config fields are gone from wrangler.jsonc", !/pages_build_output_dir|"env"\s*:|preview|"secrets"\s*:|"observability"|"development"\s*:/.test(wranglerNoComments));
  check("jose is a runtime dependency, verify runs both suites, dev:worker runs wrangler dev", /^\^?\d/.test(pkg.dependencies.jose ?? "") && pkg.scripts.verify === "bun scripts/verify.ts && bun scripts/verify-backup.ts" && pkg.scripts["dev:worker"] === "bun run build && bunx wrangler dev --port 8787" && pkg.scripts["dev:pages"] === undefined);
  check("README documents the email backup, Cloudflare Worker setup, build settings and the GITHUB_TOKEN secret", readme.includes("## Backup under your email (Cloudflare Worker + GitHub repo)") && readme.includes("users/<email>.json") && readme.includes("GITHUB_TOKEN") && readme.includes("Contents: Read and write") && readme.includes("GITHUB_REPO") && readme.includes("CLERK_ISSUER") && flat(readme).includes("Build command: `bun run build`; deploy command: `npx wrangler deploy`") && flat(readme).includes("Settings → Build → Build variables and secrets") && flat(readme).includes("`VITE_CLERK_PUBLISHABLE_KEY` — plain build variable") && flat(readme).includes("**Settings → Variables and Secrets**") && readme.includes("## Deploy (GitHub → Cloudflare Workers)") && readme.includes("bun run dev:worker") && readme.includes("worker/index.ts") && readme.includes("`assets` serves `./dist` and sends `/api/*` to the Worker first") && readme.includes(".env.production") && readme.includes("tracked in git") && !readme.includes("dev:pages") && !readme.includes("functions/api/[[path]].ts") && !readme.includes("public/_routes.json") && !readme.includes("Cloudflare Pages") && !readme.includes("pages.dev") && !readme.includes("secrets.required") && !readme.includes("Project Secrets"));
  const envProd = read(".env.production");
  const envProdKey = (envProd.match(/^VITE_CLERK_PUBLISHABLE_KEY=(.+)$/m)?.[1] ?? "").trim();
  let envProdHost = "";
  try {
    envProdHost = Buffer.from(envProdKey.replace(/^pk_(test|live)_/, ""), "base64").toString("utf8").replace(/\$+$/, "");
  } catch {
    envProdHost = "";
  }
  const envProdVars = envProd.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")).map((l) => l.split("=")[0]);
  const gitignore = read(".gitignore");
  check(".env.production tracks only public browser keys — the Clerk publishable key for CLERK_ISSUER and the Adsterra banner zone keys (never a secret key or token) — and .gitignore un-ignores just that file", /^pk_(test|live)_[A-Za-z0-9+/=_-]{16,}$/.test(envProdKey) && envProdHost === new URL(cfg.vars.CLERK_ISSUER).host && JSON.stringify(envProdVars.filter((v) => !/^VITE_ADSTERRA_BANNER_(DESKTOP|MOBILE|POPUP)$/.test(v))) === JSON.stringify(["VITE_CLERK_PUBLISHABLE_KEY"]) && (envProd.match(/^VITE_ADSTERRA_BANNER_(DESKTOP|MOBILE|POPUP)=(.+)$/gm) ?? []).length >= 2 && (envProd.match(/^VITE_ADSTERRA_BANNER_(DESKTOP|MOBILE|POPUP)=(.+)$/gm) ?? []).every((l) => /^[A-Za-z0-9]{16,64}$/.test(l.split("=")[1].trim())) && /^VITE_ADSTERRA_BANNER_DESKTOP=/m.test(envProd) && /^VITE_ADSTERRA_BANNER_MOBILE=/m.test(envProd) && !/sk_(test|live)_|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/.test(envProd) && gitignore.includes(".env.*") && gitignore.includes("!.env.production") && gitignore.indexOf("!.env.production") > gitignore.indexOf(".env.*"));
  check("no secret token shapes in the backup API, config or backup code", !/ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk_(test|live)_[A-Za-z0-9]/.test(read("worker/index.ts") + wrangler + read("src/lib/backup.ts") + bridge));
}

// Winter Arc automatic YouTube refresh: 15-day preview windows, 5 new topics a month, locked upcoming months, /api/winter-arc
{
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
  // Schedule: each month is picked in the last 15 days of the month before it.
  check("Winter Arc preview windows: November picks from 17 Oct, December from 16 Nov, January from 17 Dec, February from 17 Jan (and ends of February/March closed)", arcPreviewStart(2026, "november").getMonth() === 9 && arcPreviewStart(2026, "november").getDate() === 17 && arcPreviewStart(2026, "december").getMonth() === 10 && arcPreviewStart(2026, "december").getDate() === 16 && arcPreviewStart(2026, "january").getMonth() === 11 && arcPreviewStart(2026, "january").getDate() === 17 && arcPreviewStart(2026, "january").getFullYear() === 2026 && arcPreviewStart(2026, "february").getMonth() === 0 && arcPreviewStart(2026, "february").getDate() === 17 && arcPreviewStart(2026, "february").getFullYear() === 2027);
  const plan = (d: Date) => arcPickPlan(d);
  check("Winter Arc picking plan: opens on 17 October for November, adds the next month only inside the 15-day preview, and is closed 1 March–16 October", plan(at(2026, 10, 16)) === null && plan(at(2026, 10, 17))?.season === "2026–27" && plan(at(2026, 10, 17))?.allowed.join() === "november" && plan(at(2026, 11, 15))?.allowed.join() === "november" && plan(at(2026, 11, 16))?.allowed.join() === "november,december" && plan(at(2026, 12, 16))?.allowed.join() === "november,december" && plan(at(2026, 12, 17))?.allowed.join() === "november,december,january" && plan(at(2027, 1, 17))?.allowed.join() === "november,december,january,february" && plan(at(2027, 2, 28))?.allowed.length === 4 && plan(at(2027, 3, 1)) === null && plan(at(2028, 10, 16)) === null && plan(at(2028, 10, 17))?.season === "2028–29");

  // Fake KV + fake YouTube that answers each topic query with a fresh video.
  const makeKv = (initial: Record<string, string> = {}) => {
    const store = new Map<string, string>(Object.entries(initial));
    const puts: { key: string; ttl?: number }[] = [];
    const kv: ArcKv = {
      async get(key) { return store.get(key) ?? null; },
      async put(key, value, options) { store.set(key, value); puts.push({ key, ttl: options?.expirationTtl }); },
      async list(options) { return { keys: [...store.keys()].filter((k) => k.startsWith(options?.prefix ?? "")).map((name) => ({ name })), list_complete: true }; },
      async delete(key) { store.delete(key); },
    };
    return { kv, store, puts };
  };
  let nextVideo = 0;
  const ytFetch = (now: Date) => {
    const calls: string[] = [];
    const fn = (async (input: string) => {
      const url = new URL(input);
      calls.push(url.pathname + (url.searchParams.get("q") ? `?q=${url.searchParams.get("q")}` : ""));
      if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/search") {
        const q = url.searchParams.get("q") ?? "";
        const id = `yt${String(nextVideo++).padStart(9, "0")}`;
        return Response.json({ items: [{ id: { videoId: id }, snippet: { title: `Try this Winter Arc ${q} challenge today`, channelTitle: `Creator ${id}`, publishedAt: new Date(now.getTime() - 2 * 86_400_000).toISOString() } }] });
      }
      if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/videos") {
        const ids = (url.searchParams.get("id") ?? "").split(",").filter(Boolean);
        return Response.json({ items: ids.map((id) => ({ id, contentDetails: { duration: "PT10M5S" }, statistics: { viewCount: "120000" } })) });
      }
      return new Response("nope", { status: 404 });
    }) as unknown as typeof fetch;
    return { fn, calls };
  };

  // Pure selection rules
  const topic0 = ARC_TOPIC_PLANS.november[0];
  const fresh = (over: Partial<ArcVideo> = {}): ArcVideo => ({ videoId: "abcdefghijk", title: "Try these Winter Arc rules for 30 days", channel: "Fresh Creator", views: 50_000, publishedAt: new Date(at(2026, 10, 20).getTime() - 3 * 86_400_000).toISOString(), durationSec: 600, ...over });
  check("Winter Arc pick rules: rejects videos older than 15 days, Shorts, clips under 90 seconds, off-topic titles and reused channels; accepts a fresh on-topic video", scoreArcVideo(fresh(), topic0, at(2026, 10, 20)) !== null && scoreArcVideo(fresh({ publishedAt: new Date(at(2026, 10, 20).getTime() - 16 * 86_400_000).toISOString() }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(fresh({ publishedAt: new Date(at(2026, 10, 20).getTime() - 15 * 86_400_000).toISOString() }), topic0, at(2026, 10, 20)) !== null && scoreArcVideo(fresh({ durationSec: 45 }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(fresh({ title: "Winter Arc rules #shorts" }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(fresh({ title: "My cooking recipe for pasta" }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(fresh(), topic0, at(2026, 10, 20), [], ["fresh creator"]) === null && scoreArcVideo(fresh(), topic0, at(2026, 10, 20), ["abcdefghijk"]) === null && parseIsoDuration("PT1H2M3S") === 3723 && parseIsoDuration("PT10M5S") === 605);
  const janTopic = ARC_TOPIC_PLANS.january[0];
  const decNow = at(2026, 12, 20);
  const decFresh = (title: string) => fresh({ title, publishedAt: new Date(decNow.getTime() - 3 * 86_400_000).toISOString() });
  check("Winter Arc pick rules: titles must hand a challenge to the viewer (Try / Join / you / a rules explainer), not a creator's diary (I did X for 30 days, results, transformation, recap) unless the title invites the viewer in", scoreArcVideo(fresh({ title: "Winter Arc rules that changed my life" }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(decFresh("I did 75 Soft for 30 days"), janTopic, decNow) === null && scoreArcVideo(decFresh("My 30 day challenge results (before and after)"), janTopic, decNow) === null && scoreArcVideo(decFresh("My 75 Soft transformation"), janTopic, decNow) === null && scoreArcVideo(fresh({ title: "I completed the Winter Arc challenge — here's what you should know" }), topic0, at(2026, 10, 20)) === null && scoreArcVideo(decFresh("Try this 75 Soft challenge for 30 days"), janTopic, decNow) !== null && scoreArcVideo(decFresh("Join the 75 Soft challenge with me"), janTopic, decNow) !== null && scoreArcVideo(decFresh("I did 75 Soft for 30 days — challenge yourself"), janTopic, decNow) !== null && scoreArcVideo(decFresh("You should try 75 Soft for 30 days"), janTopic, decNow) !== null && scoreArcVideo(decFresh("75 Soft Challenge Rules Explained: The 6 Daily Rules + What to Track"), janTopic, decNow) !== null && scoreArcVideo(decFresh("How to Start Journaling for Beginners"), janTopic, decNow) === null);
  const pageHtml = `<script>var ytInitialData = {"contents":{"twoColumnSearchResultsRenderer":{"primaryContents":{"sectionListRenderer":{"contents":[{"itemSectionRenderer":{"contents":[{"videoRenderer":{"videoId":"zzzzzzzzzz1","title":{"runs":[{"text":"Try these Winter Arc rules for 30 days"}]},"ownerText":{"runs":[{"text":"Page Channel"}]},"publishedTimeText":{"simpleText":"2 days ago"},"viewCountText":{"simpleText":"1,200 views"},"lengthText":{"simpleText":"12:30"}}}]}}]}}}}};</script>`;
  const parsed = parseSearchPage(pageHtml, at(2026, 10, 20));
  check("Winter Arc public-page fallback parses video id, title, channel, age, views and length", parsed.length === 1 && parsed[0].videoId === "zzzzzzzzzz1" && parsed[0].channel === "Page Channel" && parsed[0].views === 1200 && parsed[0].durationSec === 750 && !!parsed[0].publishedAt && Math.round((at(2026, 10, 20).getTime() - Date.parse(parsed[0].publishedAt!)) / 86_400_000) === 2);

  // Daily job: October preview picks November (5); December preview picks January, which stays locked until 1 January.
  const kv1 = makeKv();
  const yt10 = ytFetch(at(2026, 10, 20));
  const rOct = await ensureArcPicks({ WINTER_ARC: kv1.kv, YOUTUBE_API_KEY: "test-key" }, at(2026, 10, 20), yt10.fn);
  const storedOct = JSON.parse(kv1.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc | null;
  check("Winter Arc job in October: picks 5 November challenges (one per topic, none repeated) and stores them in KV under arc-picks:v2:2026–27 with a 400-day TTL", rOct.ok && rOct.season === "2026–27" && rOct.preview === "november" && rOct.added === 5 && rOct.stored === 5 && storedOct !== null && storedOct.months.november?.length === 5 && Object.keys(storedOct.months).join() === "november" && new Set(storedOct.months.november!.map((p) => p.topic)).size === 5 && new Set(storedOct.months.november!.map((p) => p.videoId)).size === 5 && new Set(storedOct.months.november!.map((p) => p.channel)).size === 5 && storedOct.months.november!.every((p) => p.topic in Object.fromEntries(ARC_TOPIC_PLANS.november.map((t) => [t.id, 1])) && p.pickedAt === at(2026, 10, 20).toISOString()) && kv1.puts.length === 1 && kv1.puts[0].key === `${ARC_PICKS_PREFIX}2026–27` && kv1.puts[0].ttl === ARC_PICKS_TTL && yt10.calls.length === 10);
  const ytAgain = ytFetch(at(2026, 10, 21));
  const rAgain = await ensureArcPicks({ WINTER_ARC: kv1.kv, YOUTUBE_API_KEY: "test-key" }, at(2026, 10, 21), ytAgain.fn);
  check("Winter Arc job does not call YouTube again once a month has its 5 picks", rAgain.ok && rAgain.added === 0 && rAgain.stored === 5 && ytAgain.calls.length === 0 && kv1.puts.length === 1);

  // December 20: January is picked in its preview window and is NOT visible in the API yet.
  const ytDec = ytFetch(at(2026, 12, 20));
  const rDec = await ensureArcPicks({ WINTER_ARC: kv1.kv, YOUTUBE_API_KEY: "test-key" }, at(2026, 12, 20), ytDec.fn);
  const storedDec = JSON.parse(kv1.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc;
  check("Winter Arc job on 20 December: fills December (from its November preview) and picks 5 January challenges in December, one per January topic", rDec.ok && rDec.month === "december" && rDec.preview === "january" && rDec.added === 10 && rDec.stored === 15 && storedDec.months.december?.length === 5 && storedDec.months.january?.length === 5 && storedDec.months.february === undefined && storedDec.months.january!.every((p) => p.pickedAt === at(2026, 12, 20).toISOString()) && new Set([...storedDec.months.november!, ...storedDec.months.december!, ...storedDec.months.january!].map((p) => p.topic)).size === 15 && new Set([...storedDec.months.november!, ...storedDec.months.december!, ...storedDec.months.january!].map((p) => p.videoId)).size === 15);
  const visDec = visibleArcMonths(storedDec, at(2026, 12, 20));
  const visJan1 = visibleArcMonths(storedDec, at(2027, 1, 1));
  check("Upcoming months stay locked: on 20 December the API shows only November and December, and January unlocks on 1 January", Object.keys(visDec).join() === "november,december" && Object.keys(visJan1).join() === "november,december,january" && visDec.november?.length === 5 && visDec.december?.length === 5 && visJan1.january?.length === 5 && Object.keys(visibleArcMonths(storedDec, at(2026, 10, 25))).length === 0 && Object.keys(visibleArcMonths(storedDec, at(2027, 3, 20))).length === 3);

  // Off season: no calls, nothing added.
  const ytMar = ytFetch(at(2027, 3, 5));
  const rMar = await ensureArcPicks({ WINTER_ARC: kv1.kv, YOUTUBE_API_KEY: "test-key" }, at(2027, 3, 5), ytMar.fn);
  check("Winter Arc job is idle from 1 March to 16 October", rMar.ok && rMar.added === 0 && rMar.reason === "off-season" && ytMar.calls.length === 0);
  const rNoKv = await ensureArcPicks({}, at(2026, 11, 20), ytFetch(at(2026, 11, 20)).fn);
  check("Winter Arc job without the WINTER_ARC KV binding reports no-store and does not call YouTube", !rNoKv.ok && rNoKv.reason === "no-store" && rNoKv.added === 0);
  const badKv: ArcKv = { async get() { return "not json"; }, async put() { throw new Error("kv down"); } };
  const ytNov = ytFetch(at(2026, 11, 20));
  const rBadKv = await ensureArcPicks({ WINTER_ARC: badKv, YOUTUBE_API_KEY: "test-key" }, at(2026, 11, 20), ytNov.fn);
  check("Winter Arc job survives a broken KV entry (starts fresh) and reports a failed write without crashing", !rBadKv.ok && rBadKv.reason === "no-store" && (await ensureArcPicks({ WINTER_ARC: makeKv().kv }, at(2026, 11, 20), (async () => new Response("x", { status: 500 })) as unknown as typeof fetch)).ok === true);

  // Manual repick: arc-repick:v2:<season> queues months to repick (e.g. ["november","december"]).
  check("Repick request parser accepts a month list or { season, months }, ignores unknown months and keeps season order", parseArcRepick('["december","november","march",1]').join() === "november,december" && parseArcRepick('{"season":"2026–27","months":["february"]}', "2026–27").join() === "february" && parseArcRepick('{"season":"2025–26","months":["february"]}', "2026–27").length === 0 && parseArcRepick("not json").length === 0 && parseArcRepick(null).length === 0 && parseArcRepick("[]").length === 0 && arcRepickKey("2026–27") === `${ARC_REPICK_PREFIX}2026–27`);

  // Start from a season with November, December and January picked (Dec 20 run above used kv1; build a fresh one).
  const kv2 = makeKv();
  const decEnv = { WINTER_ARC: kv2.kv, YOUTUBE_API_KEY: "test-key" };
  const seed = await ensureArcPicks(decEnv, at(2026, 12, 20), ytFetch(at(2026, 12, 20)).fn);
  const before = JSON.parse(kv2.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc;
  const oldIds = new Set(Object.values(before.months).flat().map((p) => p!.videoId));
  const janBefore = JSON.stringify(before.months.january);
  kv2.store.set(arcRepickKey("2026–27"), JSON.stringify(["november", "december"]));
  const ytRepick = ytFetch(at(2026, 12, 27));
  const rRepick = await ensureArcPicks(decEnv, at(2026, 12, 27), ytRepick.fn);
  const after = JSON.parse(kv2.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc;
  const afterAll = Object.values(after.months).flat();
  check("Queued repick (November and December): replaces those 10 videos with fresh picks on the same topics, keeps January as it was, never reuses a stored video or channel, and clears the queue", seed.stored === 15 && rRepick.ok && rRepick.repicked === 10 && rRepick.added === 10 && rRepick.stored === 15 && after.months.november?.length === 5 && after.months.december?.length === 5 && after.months.january?.length === 5 && after.months.november!.every((p) => !oldIds.has(p.videoId) && p.pickedAt === at(2026, 12, 27).toISOString()) && after.months.december!.every((p) => !oldIds.has(p.videoId) && p.pickedAt === at(2026, 12, 27).toISOString()) && after.months.november!.map((p) => p.topic).join() === ARC_TOPIC_PLANS.november.map((t) => t.id).join() && after.months.december!.map((p) => p.topic).join() === ARC_TOPIC_PLANS.december.map((t) => t.id).join() && JSON.stringify(after.months.january) === janBefore && new Set(afterAll.map((p) => p!.videoId)).size === 15 && new Set(afterAll.map((p) => p!.channel.toLowerCase())).size === 15 && !kv2.store.has(arcRepickKey("2026–27")) && ytRepick.calls.filter((c) => c.includes("?q=")).length === 10 && ytRepick.calls.filter((c) => c.includes("?q=")).every((c) => ARC_TOPIC_PLANS.november.some((t) => c.includes(t.query)) || ARC_TOPIC_PLANS.december.some((t) => c.includes(t.query))));

  // A month whose 15-day preview has not opened yet stays queued and is not repicked.
  kv2.store.set(arcRepickKey("2026–27"), JSON.stringify(["december", "february"]));
  const ytEarly = ytFetch(at(2026, 12, 27));
  const rEarly = await ensureArcPicks(decEnv, at(2026, 12, 27), ytEarly.fn);
  const afterEarly = JSON.parse(kv2.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc;
  check("Repick request for a month still locked in preview (February in December): only December is repicked, February stays queued", rEarly.ok && rEarly.repicked === 5 && rEarly.added === 5 && ytEarly.calls.filter((c) => c.includes("?q=")).length === 5 && ytEarly.calls.filter((c) => c.includes("?q=")).every((c) => ARC_TOPIC_PLANS.december.some((t) => c.includes(t.query))) && afterEarly.months.february === undefined && JSON.stringify(afterEarly.months.november) === JSON.stringify(after.months.november) && kv2.store.get(arcRepickKey("2026–27")) === JSON.stringify(["february"]));

  // Failed YouTube read: the old picks stay and the request stays queued for a retry.
  const kvFail = makeKv({ [arcPicksKey("2026–27")]: JSON.stringify(before), [arcRepickKey("2026–27")]: JSON.stringify(["november"]) });
  const deadFetch = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
  const rFail = await ensureArcPicks({ WINTER_ARC: kvFail.kv, YOUTUBE_API_KEY: "test-key" }, at(2026, 12, 27), deadFetch);
  check("Repick when YouTube is down keeps the existing picks and leaves the request queued", rFail.ok && rFail.repicked === 0 && rFail.added === 0 && kvFail.store.get(arcRepickKey("2026–27")) === JSON.stringify(["november"]) && JSON.stringify((JSON.parse(kvFail.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc).months.november) === JSON.stringify(before.months.november));

  // GET /api/winter-arc handles a queued repick before answering (no waiting for the cron), then stops.
  const kv3 = makeKv({ [arcPicksKey("2026–27")]: kv2.store.get(arcPicksKey("2026–27")) ?? "", [arcRepickKey("2026–27")]: JSON.stringify(["december"]) });
  const ytRoute = ytFetch(at(2026, 12, 27));
  const routeEnv = { ...envFor(), WINTER_ARC: kv3.kv, YOUTUBE_API_KEY: "test-key" };
  const routeNow: WorkerDeps = { fetch: ytRoute.fn, now: () => at(2026, 12, 27).getTime() };
  const decBefore = JSON.stringify((JSON.parse(kv3.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc).months.december);
  const resRepick = await handleArc(new Request("https://form.example/api/winter-arc?season=2026%E2%80%9327"), routeEnv, routeNow);
  const bodyRepick = (await resRepick.json()) as { months: Record<string, { videoId: string }[]> };
  const decAfterIds = (bodyRepick.months.december ?? []).map((p) => p.videoId);
  const decBeforeIds = new Set((JSON.parse(decBefore) as { videoId: string }[]).map((p) => p.videoId));
  const resPlain = await handleArc(new Request("https://form.example/api/winter-arc?season=2026%E2%80%9327"), routeEnv, routeNow);
  check("GET /api/winter-arc runs a queued repick straight away: returns the new December videos uncached, clears the flag, and later answers are cached normally with no extra YouTube calls", resRepick.status === 200 && resRepick.headers.get("cache-control") === "no-store" && decAfterIds.length === 5 && decAfterIds.every((id) => !decBeforeIds.has(id)) && bodyRepick.months.november?.length === 5 && bodyRepick.months.january === undefined && JSON.stringify((JSON.parse(kv3.store.get(arcPicksKey("2026–27")) ?? "null") as ArcPicksDoc).months.january) === janBefore && !kv3.store.has(arcRepickKey("2026–27")) && ytRoute.calls.filter((c) => c.includes("?q=")).length === 5 && resPlain.status === 200 && resPlain.headers.get("cache-control") === "public, max-age=300" && ytRoute.calls.filter((c) => c.includes("?q=")).length === 5 && (await repickArcPicks(routeEnv, "2026–27", at(2026, 12, 27), ytRoute.fn)) === null);

  // Sanitising stored picks (server side).
  const dirtyDoc = { season: "2026–27", months: { november: [{ ...storedDec.months.november![0], topicLabel: "hacked", task: "hacked task" }, { ...storedDec.months.november![1], videoId: "short" }, { ...storedDec.months.november![2], channel: storedDec.months.november![0].channel }, ...storedDec.months.november!.slice(3), ...storedDec.months.november!], march: storedDec.months.november }, updatedAt: storedDec.updatedAt };
  const cleaned = cleanPicksDoc(dirtyDoc, "2026–27");
  check("Stored picks are re-cleaned on read: caps 5 a month, drops bad ids, duplicate channels and unknown months, and restores topic label and task from the plan", cleaned !== null && cleaned.months.november?.length === 5 && Object.keys(cleaned.months).join() === "november" && cleaned.months.november?.[0].topicLabel === ARC_TOPIC_PLANS.november[0].label && cleaned.months.november?.[0].task === ARC_TOPIC_PLANS.november[0].task && cleanPicksDoc({ ...dirtyDoc, season: "2025–26" }, "2026–27") === null);

  // HTTP route
  const arcEnv = { ...envFor(), WINTER_ARC: kv1.kv };
  const routeDeps: WorkerDeps = { fetch: ytFetch(at(2027, 1, 10)).fn, now: () => at(2027, 1, 10).getTime() };
  const resJan = await handleArc(new Request("https://form.example/api/winter-arc?season=2026%E2%80%9327"), arcEnv, routeDeps);
  const bodyJan = (await resJan.json()) as { season: string; configured: boolean; month: string | null; months: Record<string, unknown[]>; updatedAt: string | null };
  const resNoKv = await handleArc(new Request("https://form.example/api/winter-arc?season=2026%E2%80%9327"), envFor(), routeDeps);
  const bodyNoKv = (await resNoKv.json()) as { configured: boolean; months: Record<string, unknown[]> };
  const resBad = await handleArc(new Request("https://form.example/api/winter-arc?season=2026-27"), arcEnv, routeDeps);
  const resPost = await handleArc(new Request("https://form.example/api/winter-arc", { method: "POST" }), arcEnv, routeDeps);
  const resAll = await handleArc(new Request("https://form.example/api/winter-arc?season=all"), arcEnv, routeDeps);
  const bodyAll = (await resAll.json()) as { configured: boolean; seasons: Record<string, { months: Record<string, unknown[]> }> };
  const resDefault = await handle(new Request("https://form.example/api/winter-arc"), arcEnv, routeDeps);
  const bodyDefault = (await resDefault.json()) as { season: string; month: string | null; months: Record<string, unknown[]> };
  const vFeb = visibleArcMonths(storedDec, at(2027, 2, 10));
  const resFeb = await handleArc(new Request("https://form.example/api/winter-arc?season=2026%E2%80%9327"), arcEnv, { ...routeDeps, now: () => at(2027, 2, 10).getTime() });
  const bodyFeb = (await resFeb.json()) as { months: Record<string, unknown[]> };
  check("GET /api/winter-arc serves the live season's picks as public JSON, hides upcoming months, defaults to the current season, and handles missing KV, bad season and other methods", resJan.status === 200 && bodyJan.season === "2026–27" && bodyJan.configured === true && bodyJan.month === "january" && Object.keys(bodyJan.months).join() === "november,december,january" && bodyJan.months.january?.length === 5 && bodyJan.updatedAt !== null && resJan.headers.get("cache-control") === "public, max-age=300" && resNoKv.status === 200 && bodyNoKv.configured === false && Object.keys(bodyNoKv.months).length === 0 && resBad.status === 400 && resPost.status === 405 && resPost.headers.get("allow") === "GET, HEAD" && resAll.status === 200 && bodyAll.configured === true && bodyAll.seasons["2026–27"]?.months.january?.length === 5 && Object.keys(bodyAll.seasons["2026–27"]!.months).join() === "november,december,january" && resDefault.status === 200 && bodyDefault.season === "2026–27" && bodyDefault.month === "january" && bodyDefault.months.november?.length === 5 && Object.keys(bodyFeb.months).join() === "november,december,january" && Object.keys(vFeb).join() === "november,december,january");
  const tickSrc = read("worker/index.ts");
  check("Backup keeps Winter Arc slot ticks (2026–27:pick-january-3) and complete markers, and rejects old video-id pick ticks", (() => { const clean = cleanData({ ...sampleState(), arcChallenges: { "2026–27:pick-january-3": true, "2026–27:pick-february-5": true, "2026–27:arc-complete": true, "2026–27:pick-pk0s0ABCDEF": true, "2026–27:pick-january-6": true, "2026–27:pick-march-1": true } }); const ticks = clean && (clean.arcChallenges as Record<string, true>); return !!ticks && JSON.stringify(ticks) === JSON.stringify({ "2026–27:pick-january-3": true, "2026–27:pick-february-5": true, "2026–27:arc-complete": true }); })() && /"binding": "WINTER_ARC"/.test(read("wrangler.jsonc")) && /"crons": \["0 6 \* \* \*"\]/.test(read("wrangler.jsonc")) && /scheduled\(controller/.test(tickSrc) && tickSrc.includes("ensureArcPicks(env, new Date(controller.scheduledTime))"));
  const mod = await import("../worker/index");
  check("Worker default export has a daily scheduled handler that runs the Winter Arc refresh via waitUntil", typeof (mod.default as { scheduled?: unknown }).scheduled === "function" && await (async () => { const done: Promise<unknown>[] = []; (mod.default as { scheduled: (c: { scheduledTime: number }, e: Env, x: { waitUntil(p: Promise<unknown>): void }) => void }).scheduled({ scheduledTime: at(2027, 3, 5).getTime() }, envFor(), { waitUntil: (p) => { done.push(p); } }); return done.length === 1 && (await done[0] as { reason?: string }).reason === "off-season"; })());
  check("Topic plans: 20 unique topics, five per month, each with its own query, keywords and one-line task", (() => { const all = Object.values(ARC_TOPIC_PLANS).flat(); const ids = all.map((t) => t.id); return Object.keys(ARC_TOPIC_PLANS).join() === "november,december,january,february" && Object.values(ARC_TOPIC_PLANS).every((list) => list.length === ARC_PICK_LIMITS.perMonth && list.every((t) => t.query.length > 3 && t.keywords.length > 0 && t.task.length > 10 && t.label.length > 1)) && new Set(ids).size === 20 && ARC_PICK_LIMITS.maxAgeDays === 15 && ARC_PICK_LIMITS.minSeconds === 90; })());
}

console.log(`\n${passed}/${passed + failures.length} backup checks passed`);
if (failures.length) process.exit(1);
