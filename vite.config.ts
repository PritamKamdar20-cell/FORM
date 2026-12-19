import react from "@vitejs/plugin-react";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { COACH_MODE_PROMPT, buildSystemPrompt, callAi, resolveGeminiKey, sanitizeRequest, type AiKeys } from "./shared/coach.ts";
import { callAiVision, sanitizeImage } from "./shared/meal.ts";
import { routeAccount } from "./shared/account.ts";
import { deliveryConfigured, makeSender, type DeliveryEnv } from "./shared/deliver.ts";
import { fileStore } from "./server/devStore.ts";

/**
 * Real OTP delivery in the preview when provider credentials are present in
 * the environment (Plunk, or Resend as fallback, for email; SMS Gateway for
 * Android or Twilio for SMS). Codes are never shown on screen; without
 * credentials sign-up reports that delivery is not configured.
 */
function deliveryEnv(): DeliveryEnv {
  return {
    PLUNK_API_KEY: process.env.PLUNK_API_KEY,
    PLUNK_API_URL: process.env.PLUNK_API_URL,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    FORM_MAIL_FROM: process.env.FORM_MAIL_FROM,
    SMS_GATEWAY_USERNAME: process.env.SMS_GATEWAY_USERNAME,
    SMS_GATEWAY_PASSWORD: process.env.SMS_GATEWAY_PASSWORD,
    SMS_GATEWAY_URL: process.env.SMS_GATEWAY_URL,
    SMS_GATEWAY_DEVICE_ID: process.env.SMS_GATEWAY_DEVICE_ID,
    TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
    TWILIO_FROM: process.env.TWILIO_FROM,
    TWILIO_MESSAGING_SERVICE_SID: process.env.TWILIO_MESSAGING_SERVICE_SID,
  };
}

/* ---------- local preview model (no keys needed) ---------- */

const LLM_PORT = 8787;
const LLM_BASE = `http://127.0.0.1:${LLM_PORT}`;
const LLM_SCRIPT = fileURLToPath(new URL("./scripts/preview-llm/server.mjs", import.meta.url));
const LLM_BOOTSTRAP = fileURLToPath(new URL("./scripts/preview-llm/bootstrap.sh", import.meta.url));
/**
 * Local dev key for the preview: GEMINI_API_KEY from the environment, or a
 * single-line key file kept outside the project in the workspace cache so it is
 * never saved with the source. The published Worker uses its Project Secret.
 */
const LOCAL_KEY_FILE = process.env.FREECODE_GEMINI_KEY_FILE ?? path.join(os.homedir(), ".cache", "freecode-deps", "preview-ai", "gemini.key");
function geminiKey(): string | undefined {
  // GEMINI_API_KEY (or the GOOGLE_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY aliases)
  // in the server environment, else the single-line key file kept outside the
  // project for local runs. Preview never receives Project Secrets.
  const fromEnv = resolveGeminiKey(process.env);
  if (fromEnv) return fromEnv;
  try {
    const fromFile = readFileSync(LOCAL_KEY_FILE, "utf8").trim();
    return fromFile || undefined;
  } catch {
    return undefined;
  }
}

let llmChild: ChildProcess | null = null;
let llmLaunch: Promise<void> | null = null;
/** Where the local preview model stands, so /api/health can report the truth. */
let llmState: "idle" | "starting" | "ready" | "failed" = "idle";

async function llmHealthy(): Promise<boolean> {
  try {
    const res = await fetch(`${LLM_BASE}/health`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Makes sure the small local model is running for this dev/preview process.
 * The first coach message in a fresh workspace may wait a few seconds while the
 * model loads (or downloads, once, through bootstrap.sh). Returns false when
 * the model cannot be started, so the route can say so plainly.
 */
async function ensurePreviewLlm(): Promise<boolean> {
  if (await llmHealthy()) {
    llmState = "ready";
    return true;
  }
  if (!llmLaunch) {
    llmState = "starting";
    llmLaunch = (async () => {
      const home = process.env.PREVIEW_LLM_HOME ?? path.join(os.homedir(), ".cache", "freecode-deps", "preview-llm");
      const installed = existsSync(path.join(home, "node_modules/node-llama-cpp/dist/index.js")) && existsSync(path.join(home, "qwen2.5-0.5b-instruct-q4_k_m.gguf"));
      if (!installed) {
        console.log("[preview-llm] fetching the local model (one time)…");
        await new Promise<void>((resolve) => {
          const boot = spawn("bash", [LLM_BOOTSTRAP], { stdio: "inherit", env: process.env });
          boot.on("exit", () => resolve());
          boot.on("error", () => resolve());
        });
      }
      if (!existsSync(path.join(home, "node_modules/node-llama-cpp/dist/index.js"))) return;
      // A child that is still loading the model is left alone; the wait loop
      // below picks it up as soon as it listens. Spawning a second one would
      // only fight over the port (two health checks can overlap).
      if (llmChild && llmChild.exitCode === null) return;
      const child = spawn(process.execPath, [LLM_SCRIPT, String(LLM_PORT)], { stdio: "inherit", env: process.env });
      llmChild = child;
      child.on("exit", () => {
        if (llmChild === child) llmChild = null;
      });
      process.once("exit", () => child.kill());
    })().finally(() => {
      llmLaunch = null;
    });
  }
  await llmLaunch;
  for (let i = 0; i < 80; i++) {
    if (await llmHealthy()) {
      llmState = "ready";
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  llmState = "failed";
  return false;
}

/**
 * Serves /api/coach during `bun run dev` and `vite preview`, mirroring the Worker.
 * The key is read from the server environment only and never reaches the client.
 */
function coachApi(): Plugin {
  const send = (res: any, status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };

  const readBody = async (req: any, res: any, limit: number): Promise<string | null> => {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > limit) {
        send(res, 413, { error: "Request too large.", code: "too_large" });
        return null;
      }
    }
    return raw;
  };

  /**
   * Shared keys for every device: the server's environment variables. With no
   * key at all, the local preview uses a keyless model so the coach still
   * answers here; the published Worker never gets this fallback.
   */
  const keysFor = (): AiKeys => {
    const groq = process.env.GROQ_API_KEY?.trim() || undefined;
    return { gemini: geminiKey(), groq, preview: !geminiKey() && !groq };
  };

  /** Mirrors the Worker: lets the client say why the AI is off. */
  let lastAiError: string | null = null;
  /** Provider that produced the last successful answer. */
  let lastAiProvider: string | null = null;

  const healthHandler = async (_req: any, res: any) => {
    const keys = keysFor();
    const preferred = keys.gemini ? "gemini" : keys.groq ? "groq" : "preview";
    // With a server key the AI is ready as soon as the key exists. Without one
    // the preview answers from the local model, so only report AI as online
    // when that model is really running: kick off its start (not awaited, so a
    // first-time download never holds up the account panel) and say "starting"
    // until it answers a health probe. A failed start reports "upstream".
    let ai = true;
    let reason = lastAiError;
    if (keys.preview) {
      if (await llmHealthy()) {
        ai = true;
        reason = lastAiError;
      } else {
        void ensurePreviewLlm();
        ai = false;
        reason = llmState === "failed" ? "upstream" : "starting";
      }
    } else if (!keys.gemini && !keys.groq) {
      ai = false;
      reason = "missing_key";
    }
    send(res, 200, {
      ok: true,
      ai,
      provider: lastAiProvider ?? preferred,
      reason,
      delivery: deliveryConfigured(deliveryEnv()),
      database: true,
    });
  };

  const handler = async (req: any, res: any) => {
    if (req.method !== "POST") return send(res, 405, { error: "Use POST." });

    const raw = await readBody(req, res, 200_000);
    if (raw === null) return;

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: "Invalid JSON body.", code: "bad_request" });
    }

    const clean = sanitizeRequest(payload);
    if (!clean) return send(res, 400, { error: "A question between 1 and 600 characters is required.", code: "bad_request" });

    const systemPrompt = [buildSystemPrompt(clean.context), COACH_MODE_PROMPT[clean.mode ?? "chat"]]
      .filter(Boolean)
      .join("\n\n");
    const keys = keysFor();
    if (keys.preview && !(await ensurePreviewLlm())) {
      lastAiError = "upstream";
      return send(res, 503, { error: "The local preview model could not start. Check the dev server log.", code: "upstream" });
    }
    const result = await callAi(keys, systemPrompt, clean.history, clean.question, fetch, { ctx: clean.context, mode: clean.mode });
    lastAiError = result.ok ? null : (result.code ?? "upstream");
    if (result.ok) lastAiProvider = result.provider ?? null;

    if (!result.ok) {
      const message =
        result.code === "missing_key"
          ? "AI is not configured in this local environment."
          : result.code === "invalid_key"
            ? "The AI key was rejected."
            : result.code === "quota"
              ? "The AI quota is exhausted right now."
              : result.code === "blocked"
                ? "That request was blocked by the safety filter."
                : result.code === "timeout"
                  ? "The AI took too long to answer."
                  : result.provider === "preview"
                    ? "The local preview model did not answer. It may still be starting up; try again in a few seconds."
                    : "The AI service is unreachable right now.";
      return send(res, result.status ?? 502, { error: message, code: result.code });
    }

    return send(res, 200, { text: result.text, model: result.model ?? "ai" });
  };

  const accountHandler = async (req: any, res: any) => {
    const method = String(req.method ?? "GET").toUpperCase();
    const raw = String(req.originalUrl ?? req.url ?? "/");
    const path = new URL(raw, "http://localhost").pathname;
    let body: unknown = null;

    if (method === "POST" || method === "PUT") {
      const raw = await readBody(req, res, 600_000);
      if (raw === null) return;
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        return send(res, 400, { error: "Invalid JSON body.", code: "bad_request" });
      }
    }

    const sender = makeSender(deliveryEnv());
    const result = await routeAccount(fileStore(), {
      method,
      path,
      body,
      cookie: req.headers.cookie ?? null,
      authorization: req.headers.authorization ?? null,
      secure: false,
      // Codes are only ever delivered by email (Plunk, or Resend) or SMS (SMS
      // Gateway for Android, or Twilio). They are never returned to the page: without
      // provider credentials sign-up answers 503 "not configured" instead of
      // showing a code on screen.
      sendCode: sender,
      allowDevCode: false,
    });

    res.statusCode = result.status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    if (result.cookie) res.setHeader("Set-Cookie", result.cookie);
    res.end(JSON.stringify(result.body));
  };

  const mealHandler = async (req: any, res: any) => {
    if (req.method !== "POST") return send(res, 405, { error: "Use POST." });

    const raw = await readBody(req, res, 9_000_000);
    if (raw === null) return;

    let payload: any;
    try {
      payload = JSON.parse(raw);
    } catch {
      return send(res, 400, { error: "Invalid JSON body.", code: "bad_request" });
    }

    const image = sanitizeImage(payload?.image);
    if (!image) return send(res, 400, { error: "Send a JPEG, PNG or WebP photo under 4 MB.", code: "bad_image" });

    const hint = typeof payload?.hint === "string" ? payload.hint.slice(0, 200) : "";
    const result = await callAiVision(keysFor(), image, hint);
    lastAiError = result.ok ? null : (result.code ?? "upstream");
    if (result.ok) lastAiProvider = result.provider ?? null;

    if (!result.ok) {
      const message =
        result.code === "no_key"
          ? "Photo identification is not available in this preview. Log the meal by search or portion instead."
          : result.code === "invalid_key"
            ? "The AI key on the server was rejected, so photos cannot be read."
            : result.code === "quota"
              ? "The AI is over its quota right now. Log the meal manually and try again later."
              : result.code === "blocked"
                ? "That photo was blocked by the safety filter. Try a different photo."
                : result.code === "timeout"
                  ? "Reading the photo took too long. Try again."
                  : "The photo could not be read. Try again or log the meal manually.";
      return send(res, result.status ?? 502, { error: message, code: result.code });
    }

    return send(res, 200, { items: result.items, note: result.note, model: result.model ?? "ai" });
  };

  return {
    name: "form-coach-api",
    configureServer(server) {
      server.middlewares.use("/api/coach", handler);
      server.middlewares.use("/api/meal", mealHandler);
      server.middlewares.use("/api/auth", accountHandler);
      server.middlewares.use("/api/state", accountHandler);
      server.middlewares.use("/api/health", healthHandler);
    },
    configurePreviewServer(server) {
      server.middlewares.use("/api/coach", handler);
      server.middlewares.use("/api/meal", mealHandler);
      server.middlewares.use("/api/auth", accountHandler);
      server.middlewares.use("/api/state", accountHandler);
      server.middlewares.use("/api/health", healthHandler);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), coachApi()],
  server: {
    allowedHosts: process.env.FREECODE_PREVIEW_HOST ? [process.env.FREECODE_PREVIEW_HOST] : [],
  },
});
