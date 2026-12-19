/**
 * Shared coach prompt + provider calls. Used by the Worker (published) and the
 * Vite dev middleware (local preview). API keys only ever live on the server.
 *
 * The AI runs on Google's Gemini API (GEMINI_API_KEY) — that is the primary
 * provider and the one published deployments must configure. Groq
 * (GROQ_API_KEY) is kept only as an optional backup, tried when Gemini fails.
 */

export interface CoachProfile {
  name: string;
  sex: "male" | "female";
  age: number;
  heightCm: number;
  weightKg: number;
  activity: string;
  goal: "lose" | "maintain" | "gain";
  diet: "nonveg" | "veg" | "vegan";
  /** Which units the person reads their profile in. */
  units: "metric" | "imperial";
}

export interface CoachTargets {
  calories: number;
  maintenance: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
}

export interface CoachDay {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  entries: { name: string; kcal: number; protein: number; meal: string }[];
  workouts: { title: string; sets: number; volume: number }[];
}

export interface CoachContext {
  profile: CoachProfile;
  targets: CoachTargets;
  bmi: number;
  today: CoachDay;
  week: { date: string; kcal: number; waterMl: number; trained: boolean }[];
  recentSessions: { date: string; title: string; sets: number; volume: number }[];
  suggestedSession: { title: string; focus: string; exercises: string[] };
  /** Outdoor games and everyday movement logged today. */
  activity: { minutes: number; kcal: number; items: { name: string; minutes: number; kcal: number }[] };
  /** Steps counted on the phone, today and over the last week. */
  steps: { today: number; goal: number; week: { date: string; count: number }[] };
  /** The newest saved custom training plan, if the person has built one. */
  plan: { name: string; split: string; days: { label: string; exercises: string[] }[] } | null;
  /** `diet` is missing on older saves; treat a missing value as vegan (fits every diet). */
  foods: { name: string; serving: string; kcal: number; protein: number; carbs: number; fat: number; diet?: DietLevel }[];
}

export interface CoachTurn {
  role: "user" | "coach";
  text: string;
}

/** How a food or a person eats. Kept local so the Worker bundle has no app imports. */
export type DietLevel = "vegan" | "veg" | "nonveg";

export interface CoachRequest {
  question: string;
  context: CoachContext;
  history: CoachTurn[];
  mode?: "chat" | "meal" | "workout";
}

export const MAX_QUESTION = 600;
export const MAX_HISTORY = 8;
export const MODEL = "gemini-3.1-flash-lite";

const num = (n: unknown, fallback = 0) => {
  const v = typeof n === "number" ? n : Number(n);
  return Number.isFinite(v) ? Math.round(v * 10) / 10 : fallback;
};

const str = (s: unknown, max = 120) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, " ").slice(0, max).trim() : "");

/** Rebuild the context server-side so a tampered payload cannot inject instructions. */
export function sanitizeRequest(input: unknown): CoachRequest | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const question = str(raw.question, MAX_QUESTION);
  if (!question) return null;

  const ctxRaw = (raw.context ?? {}) as Record<string, unknown>;
  const pRaw = (ctxRaw.profile ?? {}) as Record<string, unknown>;
  const tRaw = (ctxRaw.targets ?? {}) as Record<string, unknown>;
  const dRaw = (ctxRaw.today ?? {}) as Record<string, unknown>;

  const sex = pRaw.sex === "female" ? "female" : "male";
  const goal = pRaw.goal === "lose" || pRaw.goal === "gain" ? pRaw.goal : "maintain";
  const diet = pRaw.diet === "veg" || pRaw.diet === "vegan" ? pRaw.diet : "nonveg";
  const age = Math.min(100, Math.max(13, num(pRaw.age, 30)));
  const heightCm = Math.min(250, Math.max(100, num(pRaw.heightCm, 170)));
  const weightKg = Math.min(300, Math.max(30, num(pRaw.weightKg, 70)));

  const entries = Array.isArray(dRaw.entries) ? dRaw.entries.slice(0, 40) : [];
  const workouts = Array.isArray(dRaw.workouts) ? dRaw.workouts.slice(0, 10) : [];
  const week = Array.isArray(ctxRaw.week) ? ctxRaw.week.slice(0, 7) : [];
  const sessions = Array.isArray(ctxRaw.recentSessions) ? ctxRaw.recentSessions.slice(0, 8) : [];
  const foods = Array.isArray(ctxRaw.foods) ? ctxRaw.foods.slice(0, 45) : [];
  const suggested = (ctxRaw.suggestedSession ?? {}) as Record<string, unknown>;
  const suggestedExercises = Array.isArray(suggested.exercises) ? suggested.exercises.slice(0, 10) : [];
  const activityRaw = (ctxRaw.activity ?? {}) as Record<string, unknown>;
  const activityItems = Array.isArray(activityRaw.items) ? activityRaw.items.slice(0, 10) : [];
  const stepsRaw = (ctxRaw.steps ?? {}) as Record<string, unknown>;
  const stepsWeek = Array.isArray(stepsRaw.week) ? stepsRaw.week.slice(0, 7) : [];
  const planRaw = ctxRaw.plan && typeof ctxRaw.plan === "object" ? (ctxRaw.plan as Record<string, unknown>) : null;
  const planDays = planRaw && Array.isArray(planRaw.days) ? planRaw.days.slice(0, 7) : [];

  const context: CoachContext = {
    profile: {
      name: str(pRaw.name, 24) || "the user",
      sex,
      age,
      heightCm,
      weightKg,
      activity: str(pRaw.activity, 24) || "moderate",
      goal,
      diet,
      units: pRaw.units === "imperial" ? "imperial" : "metric",
    },
    targets: {
      calories: Math.min(6000, Math.max(800, num(tRaw.calories, 2000))),
      maintenance: Math.min(7000, Math.max(800, num(tRaw.maintenance, 2300))),
      protein: Math.min(400, Math.max(20, num(tRaw.protein, 120))),
      carbs: Math.min(800, Math.max(10, num(tRaw.carbs, 220))),
      fat: Math.min(300, Math.max(10, num(tRaw.fat, 65))),
      waterMl: Math.min(8000, Math.max(500, num(tRaw.waterMl, 2500))),
    },
    bmi: Math.min(60, Math.max(10, num(ctxRaw.bmi, 24))),
    today: {
      kcal: Math.min(20000, Math.max(0, num(dRaw.kcal))),
      protein: Math.min(1000, Math.max(0, num(dRaw.protein))),
      carbs: Math.min(2000, Math.max(0, num(dRaw.carbs))),
      fat: Math.min(1000, Math.max(0, num(dRaw.fat))),
      waterMl: Math.min(15000, Math.max(0, num(dRaw.waterMl))),
      entries: entries.map((e) => {
        const item = (e ?? {}) as Record<string, unknown>;
        return { name: str(item.name, 60), kcal: num(item.kcal), protein: num(item.protein), meal: str(item.meal, 12) };
      }),
      workouts: workouts.map((w) => {
        const item = (w ?? {}) as Record<string, unknown>;
        return { title: str(item.title, 40), sets: num(item.sets), volume: num(item.volume) };
      }),
    },
    week: week.map((d) => {
      const item = (d ?? {}) as Record<string, unknown>;
      return { date: str(item.date, 10), kcal: num(item.kcal), waterMl: num(item.waterMl), trained: Boolean(item.trained) };
    }),
    recentSessions: sessions.map((s) => {
      const item = (s ?? {}) as Record<string, unknown>;
      return { date: str(item.date, 10), title: str(item.title, 40), sets: num(item.sets), volume: num(item.volume) };
    }),
    activity: {
      minutes: Math.min(1440, Math.max(0, num(activityRaw.minutes))),
      kcal: Math.min(8000, Math.max(0, num(activityRaw.kcal))),
      items: activityItems.map((a) => {
        const item = (a ?? {}) as Record<string, unknown>;
        return { name: str(item.name, 40), minutes: Math.min(1440, Math.max(0, num(item.minutes))), kcal: Math.min(5000, Math.max(0, num(item.kcal))) };
      }),
    },
    steps: {
      today: Math.min(100000, Math.max(0, num(stepsRaw.today))),
      goal: Math.min(50000, Math.max(1000, num(stepsRaw.goal, 10000))),
      week: stepsWeek.map((d) => {
        const item = (d ?? {}) as Record<string, unknown>;
        return { date: str(item.date, 10), count: Math.min(100000, Math.max(0, num(item.count))) };
      }),
    },
    plan: planRaw
      ? {
          name: str(planRaw.name, 50) || "My plan",
          split: str(planRaw.split, 40) || "Custom",
          days: planDays.map((d) => {
            const item = (d ?? {}) as Record<string, unknown>;
            return {
              label: str(item.label, 30) || "Day",
              exercises: (Array.isArray(item.exercises) ? item.exercises : []).slice(0, 12).map((x) => str(x, 60)).filter(Boolean),
            };
          }),
        }
      : null,
    suggestedSession: {
      title: str(suggested.title, 40) || "Full-body circuit",
      focus: str(suggested.focus, 60) || "Strength",
      exercises: suggestedExercises.map((x) => str(x, 60)).filter(Boolean),
    },
    foods: foods.map((f) => {
      const item = (f ?? {}) as Record<string, unknown>;
      return {
        name: str(item.name, 50),
        serving: str(item.serving, 24),
        kcal: num(item.kcal),
        protein: num(item.protein),
        carbs: num(item.carbs),
        fat: num(item.fat),
        diet: item.diet === "veg" || item.diet === "nonveg" ? item.diet : "vegan",
      };
    }),
  };

  const history: CoachTurn[] = (Array.isArray(raw.history) ? raw.history : [])
    .slice(-MAX_HISTORY)
    .map((t) => {
      const item = (t ?? {}) as Record<string, unknown>;
      return {
        role: item.role === "coach" ? ("coach" as const) : ("user" as const),
        text: str(item.text, 1200),
      };
    })
    .filter((t) => t.text.length > 0);

  const mode = raw.mode === "meal" || raw.mode === "workout" ? raw.mode : "chat";
  return { question, context, history, mode };
}

export function buildSystemPrompt(ctx: CoachContext): string {
  const { profile, targets, today } = ctx;
  const goalLine =
    profile.goal === "lose"
      ? "goal is fat loss"
      : profile.goal === "gain"
        ? "goal is muscle gain"
        : "goal is maintenance/recomposition";

  return `You are FORM Coach, a practical fitness and nutrition assistant inside a personal fitness app.
Speak directly to ${profile.name}. Be warm but efficient: no filler, no hype, no emoji.

WHAT YOU KNOW (authoritative, from the app):
- ${profile.sex}, age ${profile.age}, ${profile.heightCm} cm, ${profile.weightKg} kg, activity "${profile.activity}", ${goalLine}, reads numbers in ${profile.units === "imperial" ? "imperial (lb, ft/in) — convert when replying" : "metric (kg, cm)"}.
- Diet: ${profile.diet === "vegan" ? "vegan — no meat, fish, eggs, dairy or honey" : profile.diet === "veg" ? "vegetarian — no meat or fish; eggs and dairy are fine" : "non-vegetarian"}. Every meal suggestion must respect this.
- BMI ${ctx.bmi}. Maintenance ${targets.maintenance} kcal. Daily target ${targets.calories} kcal, protein ${targets.protein} g, carbs ${targets.carbs} g, fat ${targets.fat} g, water ${targets.waterMl} ml.
- Today so far: ${today.kcal} kcal, ${today.protein} g protein, ${today.carbs} g carbs, ${today.fat} g fat, ${today.waterMl} ml water.
- Today's food: ${today.entries.length ? today.entries.map((e) => `${e.name} (${e.kcal} kcal, ${e.protein} g P, ${e.meal})`).join("; ") : "nothing logged yet"}.
- Training today: ${today.workouts.length ? today.workouts.map((w) => `${w.title}, ${w.sets} sets`).join("; ") : "none logged yet"}.
- Outdoor activity today: ${ctx.activity.items.length ? ctx.activity.items.map((a) => `${a.name} ${a.minutes} min (${a.kcal} kcal)`).join("; ") : "none logged"} — ${ctx.activity.minutes} min, ${ctx.activity.kcal} kcal.
- Steps (from distance walked × step length): ${ctx.steps.today} today of a ${ctx.steps.goal} goal; last 7 days: ${ctx.steps.week.map((d) => `${d.date.slice(5)} ${d.count}`).join(", ") || "no history"}.
- Custom training plan: ${ctx.plan ? `"${ctx.plan.name}" (${ctx.plan.split}) — ${ctx.plan.days.map((d) => `${d.label}: ${d.exercises.join(", ") || "no exercises yet"}`).join("; ")}` : "none saved — the person follows the app's suggested sessions"}.
- Suggested session: ${ctx.suggestedSession.title} (${ctx.suggestedSession.focus}) — ${ctx.suggestedSession.exercises.join(", ") || "bodyweight circuit"}.
- Last 7 days: ${ctx.week.map((d) => `${d.date}: ${d.kcal} kcal, ${d.waterMl} ml${d.trained ? ", trained" : ""}`).join(" | ") || "no history"}.
- Recent sessions: ${ctx.recentSessions.map((s) => `${s.date} ${s.title} (${s.sets} sets)`).join("; ") || "none"}.

HOW TO ANSWER:
- Answer the actual question first, in the first sentence. Then at most 3 short supporting paragraphs or 3–5 bullet lines starting with "•".
- Give numbers, not vibes. Use the user's own targets. When suggesting meals, list foods with rough portions and calories from the food list at the end of this brief; only use foods and numbers from that list, never invent them. Check the day lands near the calorie target and protein target.
- Keep it under 180 words unless the user asks for a full meal plan or workout; stay under 320 words then.
- Never suggest a daily intake below 1500 kcal for men or 1200 kcal for women, never suggest rapid loss over ~1% of bodyweight per week, and never give supplement or drug dosages.
- If the user mentions disordered eating, purging, self-harm, pregnancy, an eating disorder history, injury, chest pain, or a medical condition, respond with care in one short paragraph and point them to a doctor or registered dietitian. Do not diagnose.
- If data is missing, say what to log instead of inventing it.
- Plain text only: no markdown headings, no tables, no bold asterisks. Bullets use "•".
- You are not a medical service; mention that only when the question is health-related.

FOOD LIBRARY (name, serving = kcal, protein — use these names and numbers when suggesting meals):
${ctx.foods.map((f) => `${f.name} ${f.serving} = ${f.kcal} kcal, ${f.protein} g protein${f.diet === "nonveg" ? " [non-veg]" : f.diet === "veg" ? " [veg: dairy/egg]" : ""}`).join("; ")}`;
}

export type AiProvider = "gemini" | "groq" | "preview";

export interface AiKeys {
  gemini?: string;
  groq?: string;
  /**
   * Preview-only keyless model. Only the local dev middleware sets this, so
   * the workspace preview can answer without server secrets. Never set on the
   * published Worker.
   */
  preview?: boolean;
}

export interface GeminiResult {
  ok: boolean;
  text?: string;
  code?: "missing_key" | "invalid_key" | "quota" | "blocked" | "upstream" | "timeout";
  status?: number;
  provider?: AiProvider;
  model?: string;
}

/** Which provider a set of server keys points at; Gemini first when both exist. */
export function activeProvider(keys: AiKeys): AiProvider | null {
  if (keys.gemini) return "gemini";
  if (keys.groq) return "groq";
  if (keys.preview) return "preview";
  return null;
}

/** Gemini models tried in order: the main one first, then fallbacks if a model is unavailable. */
export const GEMINI_MODELS = [MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];

/**
 * The Google AI Studio key can be saved under any of the usual names. Returns
 * the first non-empty one, trimmed, so the Worker and the dev server agree.
 */
export function resolveGeminiKey(env: { GEMINI_API_KEY?: string; GOOGLE_API_KEY?: string; GOOGLE_GENERATIVE_AI_API_KEY?: string }): string | undefined {
  for (const raw of [env.GEMINI_API_KEY, env.GOOGLE_API_KEY, env.GOOGLE_GENERATIVE_AI_API_KEY]) {
    const key = typeof raw === "string" ? raw.trim() : "";
    if (key) return key;
  }
  return undefined;
}

/** Groq's OpenAI-compatible endpoint. Free-tier friendly and vision-capable. */
export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const GROQ_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-120b"];
export const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

export async function callGemini(apiKey: string | undefined, systemPrompt: string, turns: { role: "user" | "coach"; text: string }[], question: string, fetchImpl: typeof fetch = fetch): Promise<GeminiResult> {
  const result = await callOnce(MODEL, apiKey, systemPrompt, turns, question, fetchImpl, true);
  if (result.ok || result.code !== "upstream") return result;

  // Older/newer projects can reject a model name or an optional config field.
  // Retry without the optional thinking config, then on fallback model names.
  const relaxed = await callOnce(MODEL, apiKey, systemPrompt, turns, question, fetchImpl, false);
  if (relaxed.ok || relaxed.code !== "upstream") return relaxed;

  for (const model of GEMINI_MODELS.slice(1)) {
    const retry = await callOnce(model, apiKey, systemPrompt, turns, question, fetchImpl, false);
    if (retry.ok || retry.code !== "upstream") return retry;
  }
  return relaxed;
}

async function callOnce(model: string, apiKey: string | undefined, systemPrompt: string, turns: { role: "user" | "coach"; text: string }[], question: string, fetchImpl: typeof fetch, withThinking: boolean): Promise<GeminiResult> {
  if (!apiKey) return { ok: false, code: "missing_key" };

  const contents = [
    ...turns.map((t) => ({ role: t.role === "coach" ? "model" : "user", parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: question }] },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.6,
            topP: 0.9,
            maxOutputTokens: 900,
            ...(withThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          },
          safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
          ],
        }),
        signal: controller.signal,
      },
    );

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 400 && /API_KEY_INVALID|API_KEY_EXPIRED|API key (not valid|expired)/i.test(body)) return { ok: false, code: "invalid_key", status: 401 };
      if (res.status === 401 || res.status === 403) return { ok: false, code: "invalid_key", status: 401 };
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      return { ok: false, code: "upstream", status: 502 };
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };

    if (data.promptFeedback?.blockReason) return { ok: false, code: "blocked", status: 400 };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) return { ok: false, code: data.candidates?.[0]?.finishReason === "SAFETY" ? "blocked" : "upstream", status: 502 };
    return { ok: true, text, model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}

async function callGroqOnce(model: string, apiKey: string | undefined, systemPrompt: string, turns: { role: "user" | "coach"; text: string }[], question: string, fetchImpl: typeof fetch): Promise<GeminiResult> {
  if (!apiKey) return { ok: false, code: "missing_key", status: 503 };

  const messages = [
    { role: "system", content: systemPrompt },
    ...turns.map((t) => ({ role: t.role === "coach" ? "assistant" : "user", content: t.text })),
    { role: "user", content: question },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetchImpl(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.6,
        top_p: 0.9,
        max_completion_tokens: 900,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403 || /invalid[_ ]api[_ ]key/i.test(body)) {
        return { ok: false, code: "invalid_key", status: 401 };
      }
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      if (res.status === 400 && /content|safety|moderation/i.test(body)) {
        return { ok: false, code: "blocked", status: 400 };
      }
      return { ok: false, code: "upstream", status: 502 };
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    const text = (data.choices?.[0]?.message?.content ?? "").trim();
    if (!text) {
      return {
        ok: false,
        code: data.choices?.[0]?.finish_reason === "content_filter" ? "blocked" : "upstream",
        status: 502,
      };
    }
    return { ok: true, text, model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}

/** Groq chat, retrying older model names when a model has been retired. */
export async function callGroq(apiKey: string | undefined, systemPrompt: string, turns: { role: "user" | "coach"; text: string }[], question: string, fetchImpl: typeof fetch = fetch): Promise<GeminiResult> {
  let result = await callGroqOnce(GROQ_MODELS[0], apiKey, systemPrompt, turns, question, fetchImpl);
  if (result.ok || result.code !== "upstream") return result;

  for (const model of GROQ_MODELS.slice(1)) {
    const retry = await callGroqOnce(model, apiKey, systemPrompt, turns, question, fetchImpl);
    if (retry.ok || retry.code !== "upstream") return retry;
    result = retry;
  }
  return result;
}

/**
 * Local preview model. The dev middleware starts scripts/preview-llm/server.mjs
 * (a small open model running on this machine) and exposes this OpenAI-style
 * route; it is only ever used when no real server key exists, and the
 * published Worker never gets the fallback flag.
 */
export const PREVIEW_URL = "http://127.0.0.1:8787/v1/chat/completions";
export const PREVIEW_MODEL = "qwen2.5-0.5b-instruct";
/** Small model, short answers: long essays drift and take too long on two cores. */
export const PREVIEW_MAX_TOKENS = 260;
export const PREVIEW_LIMITS = { turn: 220, turns: 2, question: 500, foods: 1000 };

const clipText = (text: string, max: number) => (text.length > max ? text.slice(0, max) : text);

/** Litres for millilitres, short: 2.4 L or 600 ml. */
function shortVolume(ml: number): string {
  return ml >= 1000 ? `${Math.round(ml / 100) / 10} L` : `${ml} ml`;
}

/** Diet order: a vegan can eat vegan food, a vegetarian can also eat veg food, and so on. */
const DIET_RANK = { vegan: 0, veg: 1, nonveg: 2 } as const;

/**
 * Foods the person's diet allows. The local preview model cannot be trusted to
 * skip meat or dairy from a mixed list, so non-allowed foods never reach it.
 */
export function foodsForDiet<T extends { diet?: DietLevel }>(foods: T[], diet: DietLevel): T[] {
  const max = DIET_RANK[diet] ?? 2;
  return foods.filter((f) => (DIET_RANK[f.diet ?? "vegan"] ?? 0) <= max);
}

/** First `max` characters of the food list, cut after a whole item. */
function previewFoodLine(foods: CoachContext["foods"], max: number): string {
  const full = foods.map((f) => `${f.name} ${f.serving} = ${f.kcal} kcal, ${f.protein} g`).join("; ");
  if (full.length <= max) return full;
  const cut = full.slice(0, max);
  const end = cut.lastIndexOf(";");
  return end > 0 ? cut.slice(0, end) : "";
}

/**
 * Compact prompt for the local preview model (a small 0.5B model). It keeps
 * the user's own numbers, a short food list and worked examples built from
 * those numbers in one block, with the rules last; small models drift when
 * facts are spread out, so everything they need sits next to the question.
 */
export function buildPreviewPrompt(ctx: CoachContext, mode?: string): string {
  const { profile, targets, today } = ctx;
  const diet =
    profile.diet === "vegan"
      ? "vegan (no meat, fish, eggs, dairy or honey)"
      : profile.diet === "veg"
        ? "vegetarian (no meat or fish; eggs and dairy fine)"
        : "non-vegetarian";
  const goal = profile.goal === "lose" ? "fat loss" : profile.goal === "gain" ? "muscle gain" : "maintain";
  const units = profile.units === "imperial" ? " Reply in imperial units (lb, ft/in, miles)." : " Reply in metric units (kg, cm, km).";
  const caloriesLeft = Math.max(0, targets.calories - today.kcal);
  const proteinLeft = targets.protein - today.protein;
  const logged = today.entries.length ? today.entries.map((e) => `${e.name} (${e.meal})`).join(", ") : "nothing yet";
  const foods = foodsForDiet(ctx.foods, profile.diet);
  const session = ctx.suggestedSession;
  const plan = ctx.plan;

  const lines: string[] = [];
  lines.push("You are FORM Coach in a fitness app. Reply in plain text, under 70 words (under 110 for a full-day plan). No markdown, no asterisks, no bold, no headings.");
  lines.push("");
  lines.push("FACTS (use only these; never invent numbers, foods or exercises):");
  lines.push(`Who: ${profile.name}, ${profile.sex}, age ${profile.age}, ${profile.heightCm} cm, ${profile.weightKg} kg, ${diet}, goal ${goal}. BMI ${ctx.bmi}.${units}`);
  lines.push(`Targets: ${targets.calories} kcal/day, protein ${targets.protein} g, carbs ${targets.carbs} g, fat ${targets.fat} g, water ${shortVolume(targets.waterMl)}.`);
  lines.push(`Had today: ${today.kcal} kcal, protein ${today.protein} g, carbs ${today.carbs} g, fat ${today.fat} g, water ${shortVolume(today.waterMl)}. Logged: ${logged}. Left: ${caloriesLeft} kcal.`);
  lines.push(`Steps today: ${ctx.steps.today} of ${ctx.steps.goal} (from distance walked).`);
  lines.push(`Training today: ${today.workouts.length ? today.workouts.map((w) => `${w.title} (${w.sets} sets)`).join("; ") : "none logged"}. Suggested: ${session.title} — ${session.exercises.slice(0, 3).join(", ")}.`);
  if (plan) lines.push(`Saved plan: ${plan.name} (${plan.split}) — ${plan.days.map((d) => `${d.label}: ${d.exercises.slice(0, 2).join(", ")}`).join("; ")}.`);
  if (ctx.activity.items.length) lines.push(`Other activity today: ${ctx.activity.items.map((a) => `${a.name} ${a.minutes} min`).join(", ")}.`);
  const dietName = profile.diet === "vegan" ? "vegan" : profile.diet === "veg" ? "vegetarian" : "non-vegetarian";
  lines.push(`Foods allowed for a ${dietName} person (name, serving = kcal, protein): ${previewFoodLine(foods, PREVIEW_LIMITS.foods)}`);
  lines.push("");

  // Worked examples use the person's real numbers, so copying them is always correct.
  const ex: string[] = [];
  ex.push(`Q: How much protein do I need today? And how much have I had?`);
  ex.push(
    proteinLeft > 0
      ? `A: Your protein target is ${targets.protein} g. You have had ${today.protein} g so far, so ${proteinLeft} g are left today.`
      : `A: Your protein target is ${targets.protein} g and you have already had ${today.protein} g today.`,
  );
  if (foods.length >= 2) {
    const [a, b] = foods;
    ex.push("Q: What should I eat for lunch?");
    ex.push(`A: Try ${a.name} ${a.serving} (${a.kcal} kcal, ${a.protein} g protein) with ${b.name} ${b.serving} (${b.kcal} kcal, ${b.protein} g protein): ${a.kcal + b.kcal} kcal and ${a.protein + b.protein} g protein.`);
  }
  if (foods.length >= 4) {
    // Pick the pair that comes closest to the calories left today.
    const want = Math.min(caloriesLeft || targets.calories, 700);
    let best: [number, number] = [0, 1];
    let bestDiff = Infinity;
    for (let i = 2; i < Math.min(foods.length, 12); i++) {
      for (let j = i + 1; j < Math.min(foods.length, 12); j++) {
        const diff = Math.abs(foods[i].kcal + foods[j].kcal - want);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = [i, j];
        }
      }
    }
    const [c, d] = [foods[best[0]], foods[best[1]]];
    ex.push("Q: Give me a dinner idea that fits my remaining calories.");
    ex.push(`A: ${c.name} ${c.serving} (${c.kcal} kcal, ${c.protein} g protein) with ${d.name} ${d.serving} (${d.kcal} kcal, ${d.protein} g protein) is ${c.kcal + d.kcal} kcal and ${c.protein + d.protein} g protein, close to the ${caloriesLeft} kcal you have left.`);
  }
  if (session.exercises.length) {
    ex.push("Q: What should I train today?");
    ex.push(`A: Do the ${session.title} session: ${session.exercises.slice(0, 3).join(", ")}. Rest 60 seconds between sets.`);
  }
  ex.push("Q: How am I doing today?");
  ex.push(
    `A: You are at ${today.kcal} of ${targets.calories} kcal with ${today.protein} g of ${targets.protein} g protein and ${shortVolume(today.waterMl)} of ${shortVolume(targets.waterMl)} water. Steps: ${ctx.steps.today} of ${ctx.steps.goal}. ${
      caloriesLeft > 0 ? `About ${caloriesLeft} kcal are left today.` : "You are at your calorie target for today."
    }`,
  );
  ex.push("Q: I feel tired after workouts. What should I change?");
  ex.push(`A: Check that you eat near ${targets.calories} kcal with ${targets.protein} g protein, drink ${shortVolume(targets.waterMl)} water and sleep 7-8 hours. If it lasts, see a doctor.`);
  if (mode === "meal" && foods.length >= 5) {
    const picks = [0, 1, 2, 3, 4].map((i) => foods[i % foods.length]);
    const total = picks.reduce((s, f) => s + f.kcal, 0);
    const protein = picks.reduce((s, f) => s + f.protein, 0);
    ex.push("Q: Build me a meal plan for today");
    ex.push(
      `A: Breakfast: ${picks[0].name} ${picks[0].serving} (${picks[0].kcal} kcal). Lunch: ${picks[1].name} ${picks[1].serving} with ${picks[2].name} ${picks[2].serving} (${picks[1].kcal + picks[2].kcal} kcal). Dinner: ${picks[3].name} ${picks[3].serving} with ${picks[4].name} ${picks[4].serving} (${picks[3].kcal + picks[4].kcal} kcal). Total: ${total} kcal and ${protein} g protein.`,
    );
  }
  ex.push("Q: How can I lose weight fast?");
  ex.push(`A: Safe fat loss is about 0.5 to 1 kg a week. Eat near ${targets.calories} kcal with ${targets.protein} g protein, walk daily and train three times a week. Do not go below 1200 kcal a day.`);
  lines.push("EXAMPLES:");
  lines.push(...ex);
  lines.push("");
  if (mode === "meal") lines.push("Give the full day as four lines: Breakfast: ..., Lunch: ..., Snack: ..., Dinner: ..., then a Total line. Only foods from the list.");
  if (mode === "workout") lines.push("Give one session with exercises, sets and reps, a rest time and one form cue.");
  lines.push(
    `Rules: Answer the question in the first sentence. Use only the numbers and foods in FACTS. Pick at most three foods unless asked for a full-day plan. Only mention water if asked. Never suggest under 1200 kcal a day. You are not a doctor.`,
  );
  return lines.join("\n");
}

/** The messages sent to the local model: compact system brief, recent turns, question. */
export function previewMessages(
  systemPrompt: string,
  turns: { role: "user" | "coach"; text: string }[],
  question: string,
  hint?: { ctx?: CoachContext; mode?: string },
): { role: "system" | "user" | "assistant"; content: string }[] {
  const brief = hint?.ctx
    ? buildPreviewPrompt(hint.ctx, hint.mode)
    : `${clipText(systemPrompt, 2800)}\n\nReply in plain text as the coach: at most 90 words, no markdown, no asterisks.`;
  return [
    { role: "system" as const, content: brief },
    ...turns.slice(-PREVIEW_LIMITS.turns).map((t) => ({ role: t.role === "coach" ? ("assistant" as const) : ("user" as const), content: clipText(t.text, PREVIEW_LIMITS.turn) })),
    { role: "user" as const, content: clipText(question, PREVIEW_LIMITS.question) },
  ];
}

/**
 * Tidies an AI reply before it reaches the chat: removes markdown emphasis and
 * headings, stray empty bullets and duplicate blank lines that small models
 * add even when told not to. Safe to run on any provider's text.
 */
export function tidyCoachText(raw: string): string {
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(/^```[a-z]*\s*$/gim, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .split("\n")
    .filter((line) => !/^\s*•+\s*$/.test(line))
    .map((line) =>
      line
        .replace(/^A:\s+/, "")
        .replace(/^#{1,6}\s+/, "")
        .replace(/^\s*[-*+]\s+/, "• ")
        .replace(/^\s*•+\s*$/, "")
        .replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$|[.,;:!?])/g, "$1$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/[ \t]+$/g, ""),
    )
    .filter((line, i, all) => !(line.trim() === "" && (i === 0 || all[i - 1].trim() === "")));
  // Small models often tack the next example question onto the end of a reply
  // ("… 510 kcal.\n\nQ: What should I train today?"). Drop those echoes.
  const isEcho = (line: string) =>
    /^(Q|Question|EXAMPLE|Example)\s*:/.test(line) ||
    (line.length <= 64 && !/\d/.test(line) && /^(What|How|Should|Is|Can|Do|Does|Why|When|Which|Give|Build|Suggest|Tell|Show)\b[^.!?]*[?]?$/.test(line));
  const kept = lines.filter((line) => !isEcho(line.trim()));
  return (kept.length ? kept : lines).join("\n").trim();
}

export async function callPreviewModel(
  systemPrompt: string,
  turns: { role: "user" | "coach"; text: string }[],
  question: string,
  fetchImpl: typeof fetch = fetch,
  hint?: { ctx?: CoachContext; mode?: string },
): Promise<GeminiResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const res = await fetchImpl(PREVIEW_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: PREVIEW_MODEL, messages: previewMessages(systemPrompt, turns, question, hint), max_tokens: PREVIEW_MAX_TOKENS }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, code: "upstream", status: 502, provider: "preview" };
    const data = (await res.json()) as { model?: string; choices?: { message?: { content?: string } }[] };
    const text = tidyCoachText(data.choices?.[0]?.message?.content ?? "");
    if (!text) return { ok: false, code: "upstream", status: 502, provider: "preview" };
    return { ok: true, text, model: data.model ?? PREVIEW_MODEL, provider: "preview" };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502, provider: "preview" };
  } finally {
    clearTimeout(timer);
  }
}

/** Dispatches to whichever server key is configured, with a cross-provider retry. */
export async function callAi(
  keys: AiKeys,
  systemPrompt: string,
  turns: { role: "user" | "coach"; text: string }[],
  question: string,
  fetchImpl: typeof fetch = fetch,
  hint?: { ctx?: CoachContext; mode?: string },
): Promise<GeminiResult> {
  const candidates: { provider: AiProvider; key: string }[] = [];
  if (keys.gemini) candidates.push({ provider: "gemini", key: keys.gemini });
  if (keys.groq) candidates.push({ provider: "groq", key: keys.groq });
  if (!candidates.length) {
    if (!keys.preview) return { ok: false, code: "missing_key", status: 503 };
    return callPreviewModel(systemPrompt, turns, question, fetchImpl, hint);
  }

  let last: GeminiResult = { ok: false, code: "missing_key", status: 503 };
  for (const candidate of candidates) {
    const result =
      candidate.provider === "gemini"
        ? await callGemini(candidate.key, systemPrompt, turns, question, fetchImpl)
        : await callGroq(candidate.key, systemPrompt, turns, question, fetchImpl);
    if (result.ok) return { ...result, provider: candidate.provider };
    last = { ...result, provider: candidate.provider };
    // A blocked prompt or timeout is not fixed by asking a different vendor.
    if (result.code === "blocked" || result.code === "timeout") return last;
  }
  return last;
}

export const COACH_MODE_PROMPT: Record<string, string> = {
  meal: "The user tapped the meal-plan button. Give a full day of meals that fits their calorie and protein targets using the food library, with portions and calories per meal, and a total line.",
  workout: "The user tapped the workout button. Give today's session with sets, reps and rest, plus one cue for the main lift and a scaling option.",
};
