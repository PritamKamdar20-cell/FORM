import { COACH_MODE_PROMPT, buildSystemPrompt, callAi, resolveGeminiKey, sanitizeRequest, type AiKeys } from "../shared/coach";
import { callAiVision, sanitizeImage } from "../shared/meal";
import { routeAccount } from "../shared/account";
import { deliveryConfigured, makeSender, type DeliveryEnv } from "../shared/deliver";
import { d1Store, type D1Like } from "./store";

interface Env extends DeliveryEnv {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  GEMINI_API_KEY?: string;
  /** Accepted aliases for the same Google AI Studio key. */
  GOOGLE_API_KEY?: string;
  GOOGLE_GENERATIVE_AI_API_KEY?: string;
  GROQ_API_KEY?: string;
  DB?: D1Like;
}

/**
 * The last AI error seen by this isolate, so /api/health can say *why* the
 * coach is not answering (no key, rejected key, quota) instead of only on/off.
 * Never contains the key itself.
 */
let lastAiError: string | null = null;
/** Provider that produced the last successful answer, for /api/health. */
let lastAiProvider: string | null = null;

function aiKeys(env: Env): AiKeys {
  return { gemini: resolveGeminiKey(env), groq: env.GROQ_API_KEY?.trim() || undefined };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      const keys = aiKeys(env);
      return json({
        ok: true,
        ai: Boolean(keys.gemini || keys.groq),
        provider: lastAiProvider ?? (keys.gemini ? "gemini" : keys.groq ? "groq" : null),
        reason: keys.gemini || keys.groq ? lastAiError : "missing_key",
        // Whether sign-up OTPs can really be delivered from this deployment.
        delivery: deliveryConfigured(env),
        database: Boolean(env.DB),
      });
    }

    if (url.pathname === "/api/coach") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      return coach(request, env);
    }

    if (url.pathname.startsWith("/api/auth/") || url.pathname === "/api/state") {
      return account(request, env);
    }

    if (url.pathname === "/api/meal") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      return meal(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};

async function account(request: Request, env: Env): Promise<Response> {
  if (!env.DB) {
    return json(
      {
        error:
          "Accounts are not switched on for this deployment yet: it has no accounts database attached. Your log is still kept in this browser. (Owner: create a D1 database, uncomment and fill in d1_databases in wrangler.jsonc, then publish again.)",
        code: "no_database",
      },
      503,
    );
  }

  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (rateLimited(ip)) {
    return json({ error: "Too many attempts. Try again in a few minutes.", code: "rate_limited" }, 429);
  }

  const url = new URL(request.url);
  let body: unknown = null;
  if (request.method === "POST" || request.method === "PUT") {
    const raw = await request.text();
    if (raw.length > 600_000) return json({ error: "Request too large.", code: "too_large" }, 413);
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return json({ error: "Invalid JSON body.", code: "bad_request" }, 400);
    }
  }

  const result = await routeAccount(d1Store(env.DB), {
    method: request.method,
    path: url.pathname,
    body,
    cookie: request.headers.get("cookie"),
    authorization: request.headers.get("authorization"),
    secure: url.protocol === "https:",
    sendCode: makeSender(env),
  });

  const headers: Record<string, string> = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (result.cookie) headers["Set-Cookie"] = result.cookie;
  return new Response(JSON.stringify(result.body), { status: result.status, headers });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// Best-effort per-isolate limiter: 24 coach messages per 10 minutes per IP.
const hits = new Map<string, { count: number; reset: number }>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + 10 * 60 * 1000 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > 24;
}

/** One shared key set for every device. No client-supplied keys are accepted. */
function requestKeys(env: Env): AiKeys {
  return aiKeys(env);
}

async function meal(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (rateLimited(ip)) {
    return json({ error: "Too many requests. Try again in a few minutes.", code: "rate_limited" }, 429);
  }

  let payload: any;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body.", code: "bad_request" }, 400);
  }

  const image = sanitizeImage(payload?.image);
  if (!image) {
    return json({ error: "Send a JPEG, PNG or WebP photo under 4 MB.", code: "bad_image" }, 400);
  }

  const hint = typeof payload?.hint === "string" ? payload.hint.slice(0, 200) : "";
  const result = await callAiVision(requestKeys(env), image, hint);
  lastAiError = result.ok ? null : (result.code ?? "upstream");
  if (result.ok) lastAiProvider = result.provider ?? null;

  if (!result.ok) {
    const message =
      result.code === "no_key"
        ? "Photo identification is off because this site has no AI key. Log the meal by search or portion instead."
        : result.code === "invalid_key"
          ? "The AI key on the server was rejected, so photos cannot be read."
          : result.code === "quota"
            ? "The AI is over its quota right now. Log the meal manually and try again later."
            : result.code === "blocked"
              ? "That photo was blocked by the safety filter. Try a different photo."
              : result.code === "timeout"
                ? "Reading the photo took too long. Try again."
                : "The photo could not be read. Try again or log the meal manually.";
    return json({ error: message, code: result.code }, result.status ?? 502);
  }

  return json({ items: result.items, note: result.note, model: result.model ?? "ai" });
}

async function coach(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (rateLimited(ip)) {
    return json({ error: "Too many messages. Try again in a few minutes.", code: "rate_limited" }, 429);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "Invalid JSON body.", code: "bad_request" }, 400);
  }

  const clean = sanitizeRequest(payload);
  if (!clean) {
    return json({ error: "A question between 1 and 600 characters is required.", code: "bad_request" }, 400);
  }

  const systemPrompt = [buildSystemPrompt(clean.context), COACH_MODE_PROMPT[clean.mode ?? "chat"]]
    .filter(Boolean)
    .join("\n\n");

  const result = await callAi(requestKeys(env), systemPrompt, clean.history, clean.question, fetch, { ctx: clean.context, mode: clean.mode });
  lastAiError = result.ok ? null : (result.code ?? "upstream");
  if (result.ok) lastAiProvider = result.provider ?? null;

  if (!result.ok) {
    const message =
      result.code === "missing_key"
        ? "The coach's AI key is not configured on this deployment."
        : result.code === "invalid_key"
          ? "The coach's AI key was rejected. Check the deployment secret."
          : result.code === "quota"
            ? "The coach is over its AI quota right now. Try again shortly."
            : result.code === "blocked"
              ? "That request was blocked by the safety filter. Try rephrasing it."
              : result.code === "timeout"
                ? "The coach took too long to answer. Try again."
                : "The coach is unreachable right now.";
    return json({ error: message, code: result.code }, result.status ?? 502);
  }

  return json({ text: result.text, model: result.model ?? "ai" });
}
