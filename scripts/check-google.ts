/**
 * Checks that the coach can really run on Google's Gemini API with the key this
 * machine can see — the server environment (GEMINI_API_KEY, or GOOGLE_API_KEY /
 * GOOGLE_GENERATIVE_AI_API_KEY) or the local key file used by the dev server.
 *
 *   bun run ai:check
 *
 * The key is never printed. Exit code 0 means Gemini answered.
 */
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveGeminiKey } from "../shared/coach.ts";

const keyFile = process.env.FREECODE_GEMINI_KEY_FILE ?? path.join(os.homedir(), ".cache", "freecode-deps", "preview-ai", "gemini.key");
const fromEnv = resolveGeminiKey(process.env);
let key = fromEnv;
let source = "environment";
if (!key && existsSync(keyFile)) {
  key = readFileSync(keyFile, "utf8").trim() || undefined;
  source = "local key file";
}

if (!key) {
  console.error("No Google API key is visible to this machine.");
  console.error("The published site uses the GEMINI_API_KEY saved in Project Secrets; the workspace preview never receives it.");
  console.error("For a local check, set GEMINI_API_KEY in the environment or put a key in ~/.cache/freecode-deps/preview-ai/gemini.key.");
  process.exit(2);
}

if (!/^[A-Za-z0-9_-]{20,}$/.test(key)) {
  console.error(`The key from the ${source} does not look like a Google AI Studio key (expected letters, digits, - and _ only).`);
  process.exit(2);
}

const { callGemini } = await import("../shared/coach.ts");
const result = await callGemini(key, "You are a connection test. Follow the instruction exactly.", [], "Reply with the single word: ready");
if (result.ok) {
  console.log(`Google Gemini answered (${result.model ?? "gemini"}): "${(result.text ?? "").trim().slice(0, 60)}"`);
  process.exit(0);
}
const hints: Record<string, string> = {
  invalid_key: "Google rejected the key. Create or copy it again in Google AI Studio and save it as GEMINI_API_KEY.",
  quota: "The key is valid but over its quota or rate limit right now.",
  timeout: "Google did not answer within 25 seconds. Try again.",
  blocked: "Google's safety filter blocked the test prompt.",
  upstream: "Google returned an error or the model names were unavailable. Try again shortly.",
  missing_key: "No key was passed to the Gemini call.",
};
console.error(`Google Gemini did not answer: ${result.code ?? "unknown"} — ${hints[result.code ?? ""] ?? "Try again."}`);
process.exit(1);
