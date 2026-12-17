/**
 * Tiny local model server for the workspace preview only.
 *
 * The published Worker calls Gemini or Groq with server keys. The local preview
 * has no keys, so instead of leaving the coach dead (or sending the user's
 * health context to a random free endpoint) it runs a small open model on this
 * machine and exposes an OpenAI-compatible /v1/chat/completions route. The
 * model weights and the node-llama-cpp package are cached outside the project
 * in PREVIEW_LLM_HOME (default ~/.cache/freecode-deps/preview-llm) and fetched
 * by scripts/preview-llm/bootstrap.sh when missing.
 *
 * Usage: node scripts/preview-llm/server.mjs [port]   (default 8787)
 */
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const port = Number(process.argv[2] ?? process.env.PREVIEW_LLM_PORT ?? 8787);
const home = process.env.PREVIEW_LLM_HOME ?? path.join(os.homedir(), ".cache", "freecode-deps", "preview-llm");
const modelFile = path.join(home, process.env.PREVIEW_LLM_MODEL_FILE ?? "qwen2.5-0.5b-instruct-q4_k_m.gguf");
const moduleEntry = path.join(home, "node_modules", "node-llama-cpp", "dist", "index.js");

if (!existsSync(modelFile) || !existsSync(moduleEntry)) {
  console.error(`[preview-llm] missing model or package in ${home}; run scripts/preview-llm/bootstrap.sh`);
  process.exit(2);
}

const { getLlama } = await import(pathToFileURL(moduleEntry).href);

// Two threads is the sweet spot here: leaving it unset ran at a third of a token a second.
const llama = await getLlama({ gpu: false, maxThreads: Math.min(2, os.availableParallelism?.() ?? os.cpus().length) });
const model = await llama.loadModel({ modelPath: modelFile });
const context = await model.createContext({ contextSize: 3072, sequences: 1 });
// One reusable sequence: each request starts a fresh chat on it (which clears
// the previous conversation), and the sequence itself is never disposed.
const sequence = context.getSequence();

let chain = Promise.resolve();

function reply(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) });
  res.end(data);
}

async function complete(messages, maxTokens) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const rest = messages.filter((m) => m.role !== "system");
  const { LlamaChatSession } = await import(pathToFileURL(moduleEntry).href);
  const chat = new LlamaChatSession({
    contextSequence: sequence,
    systemPrompt: system || undefined,
  });
  let prompt = "";
  for (let i = 0; i < rest.length; i++) {
    const m = rest[i];
    if (m.role === "user") prompt += m.content;
    else if (m.role === "assistant") prompt += `\n\n${m.content}\n\n`;
  }
  const text = await chat.prompt(prompt, {
    maxTokens: Math.min(Math.max(maxTokens || 320, 32), 520),
    temperature: 0.25,
    topP: 0.85,
    repeatPenalty: { penalty: 1.2 },
  });
  return text.trim();
}

const server = http.createServer((req, res) => {
  if (req.method === "GET" && (req.url === "/health" || req.url === "/v1/models")) {
    return reply(res, 200, req.url === "/health" ? { ok: true, model: path.basename(modelFile) } : { object: "list", data: [{ id: "preview-local", object: "model" }] });
  }
  if (req.method !== "POST" || !req.url?.startsWith("/v1/chat/completions")) {
    return reply(res, 404, { error: { message: "not found" } });
  }
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
    if (raw.length > 200_000) req.destroy();
  });
  req.on("end", () => {
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(res, 400, { error: { message: "bad json" } });
    }
    const messages = Array.isArray(body.messages) ? body.messages : [];
    // One generation at a time: a single sequence, and it keeps the little CPU calm.
    chain = chain
      .then(async () => {
        try {
          const text = await complete(messages, body.max_tokens);
          reply(res, 200, {
            id: `preview-${Date.now()}`,
            object: "chat.completion",
            model: "qwen2.5-0.5b-instruct",
            choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }],
          });
        } catch (error) {
          reply(res, 500, { error: { message: String(error?.message ?? error) } });
        }
      })
      .catch(() => {});
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[preview-llm] ready on http://127.0.0.1:${port} (${path.basename(modelFile)})`);
});
