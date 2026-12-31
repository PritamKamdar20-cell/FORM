/**
 * FORM Coach on Google Gemini.
 *
 * This module is self-contained on purpose (no app imports): the Worker bundle
 * only needs these functions, and the check suites can exercise them without a
 * browser. The route itself lives in `worker/index.ts` (`handleCoach`), which
 * checks the Clerk session, applies the per-user rate limit and then calls
 * `callGemini` here with the `GEMINI_API_KEY` Worker secret.
 *
 * The browser sends the user's question, a short chat history and a compact
 * snapshot of their FORM data. Everything is re-validated and clamped here
 * before it reaches the prompt, so a tampered request cannot smuggle in
 * instructions or huge values.
 */

export type CoachDiet = "vegan" | "veg" | "nonveg";

export interface CoachProfile {
  name: string;
  sex: "male" | "female";
  age: number;
  heightCm: number;
  weightKg: number;
  activity: string;
  goal: "lose" | "maintain" | "gain";
  diet: CoachDiet;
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

export interface CoachToday {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  waterMl: number;
  entries: { name: string; kcal: number; protein: number; meal: string }[];
  workouts: { title: string; sets: number; volume: number; division: "gym" | "yoga" }[];
  activities: { name: string; minutes: number; kcal: number }[];
}

export interface CoachWeekDay {
  date: string;
  kcal: number;
  waterMl: number;
  trained: boolean;
  activeMinutes: number;
}

export interface CoachSession {
  date: string;
  title: string;
  sets: number;
  volume: number;
  division: "gym" | "yoga";
}

export interface CoachPlan {
  name: string;
  split: string;
  days: { label: string; exercises: string[] }[];
}

export interface CoachFlow {
  name: string;
  minutes: number;
  poses: number;
}

export interface CoachArc {
  season: string;
  inSeason: boolean;
  day: number;
  daysLeft: number;
  done: number;
  total: number;
  complete: boolean;
}

export interface CoachFood {
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  diet: CoachDiet;
}

export interface CoachContext {
  profile: CoachProfile;
  targets: CoachTargets;
  bmi: number;
  today: CoachToday;
  week: CoachWeekDay[];
  recentSessions: CoachSession[];
  plan: CoachPlan | null;
  plansCount: number;
  flows: CoachFlow[];
  winterArc: CoachArc | null;
  foods: CoachFood[];
}

export interface CoachTurn {
  role: "user" | "coach";
  text: string;
}

export interface CoachRequest {
  question: string;
  context: CoachContext;
  history: CoachTurn[];
}

export const MAX_QUESTION = 600;
export const MAX_HISTORY = 8;
export const MAX_HISTORY_TEXT = 1200;
export const MAX_COACH_BODY = 64 * 1024;
export const MODEL = "gemini-3.1-flash-lite";
/** Gemini models tried in order: the main one first, then fallbacks if a model name is retired. */
export const GEMINI_MODELS = [MODEL, "gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-2.5-flash-lite"];
export const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

export type CoachErrorCode = "missing_key" | "invalid_key" | "quota" | "blocked" | "upstream" | "timeout";

export type GeminiResult =
  | { ok: true; text: string; model: string }
  | { ok: false; code: CoachErrorCode; status: number };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DIET_RANK: Record<CoachDiet, number> = { vegan: 0, veg: 1, nonveg: 2 };

const record = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Clean one short line: no control characters, collapsed spaces, at most `max` characters. */
const str = (v: unknown, max = 120): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

const num = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 10) / 10;
};

const bool = (v: unknown) => v === true;

/** A food is allowed when its smallest diet still fits inside the person's diet. */
export function foodAllowed(food: { diet: CoachDiet }, diet: CoachDiet): boolean {
  return DIET_RANK[food.diet] <= DIET_RANK[diet];
}

/** Rebuilds the whole request server-side so a tampered payload cannot inject instructions. */
export function sanitizeCoachRequest(input: unknown): CoachRequest | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const question = str(raw.question, MAX_QUESTION);
  if (!question) return null;

  const ctx = record(raw.context);
  const pRaw = record(ctx.profile);
  const tRaw = record(ctx.targets);
  const todayRaw = record(ctx.today);

  const diet: CoachDiet = pRaw.diet === "veg" || pRaw.diet === "vegan" ? pRaw.diet : "nonveg";
  const profile: CoachProfile = {
    name: str(pRaw.name, 24) || "the user",
    sex: pRaw.sex === "female" ? "female" : "male",
    age: Math.round(num(pRaw.age, 30, 13, 100)),
    heightCm: Math.round(num(pRaw.heightCm, 170, 100, 250)),
    weightKg: num(pRaw.weightKg, 70, 30, 300),
    activity: str(pRaw.activity, 24) || "moderate",
    goal: pRaw.goal === "lose" || pRaw.goal === "gain" ? pRaw.goal : "maintain",
    diet,
    units: pRaw.units === "imperial" ? "imperial" : "metric",
  };

  const targets: CoachTargets = {
    calories: Math.round(num(tRaw.calories, 2000, 800, 6000)),
    maintenance: Math.round(num(tRaw.maintenance, 2300, 800, 7000)),
    protein: Math.round(num(tRaw.protein, 120, 20, 400)),
    carbs: Math.round(num(tRaw.carbs, 220, 10, 800)),
    fat: Math.round(num(tRaw.fat, 65, 10, 300)),
    waterMl: Math.round(num(tRaw.waterMl, 2500, 500, 8000)),
  };

  const entries = (Array.isArray(todayRaw.entries) ? todayRaw.entries : []).slice(0, 40).map((e) => {
    const item = record(e);
    return {
      name: str(item.name, 60),
      kcal: Math.round(num(item.kcal, 0, 0, 5000)),
      protein: Math.round(num(item.protein, 0, 0, 500)),
      meal: str(item.meal, 12),
    };
  }).filter((e) => e.name.length > 0);

  const workouts = (Array.isArray(todayRaw.workouts) ? todayRaw.workouts : []).slice(0, 10).map((w) => {
    const item = record(w);
    return {
      title: str(item.title, 40) || "Workout",
      sets: Math.round(num(item.sets, 0, 0, 200)),
      volume: Math.round(num(item.volume, 0, 0, 100000)),
      division: item.division === "yoga" ? ("yoga" as const) : ("gym" as const),
    };
  });

  const activities = (Array.isArray(todayRaw.activities) ? todayRaw.activities : []).slice(0, 10).map((a) => {
    const item = record(a);
    return {
      name: str(item.name, 40) || "Activity",
      minutes: Math.round(num(item.minutes, 0, 0, 1440)),
      kcal: Math.round(num(item.kcal, 0, 0, 5000)),
    };
  });

  const week = (Array.isArray(ctx.week) ? ctx.week : []).slice(0, 7).map((d) => {
    const item = record(d);
    return {
      date: str(item.date, 10),
      kcal: Math.round(num(item.kcal, 0, 0, 20000)),
      waterMl: Math.round(num(item.waterMl, 0, 0, 15000)),
      trained: bool(item.trained),
      activeMinutes: Math.round(num(item.activeMinutes, 0, 0, 1440)),
    };
  });

  const recentSessions = (Array.isArray(ctx.recentSessions) ? ctx.recentSessions : []).slice(0, 8).map((s) => {
    const item = record(s);
    return {
      date: str(item.date, 10),
      title: str(item.title, 40) || "Session",
      sets: Math.round(num(item.sets, 0, 0, 200)),
      volume: Math.round(num(item.volume, 0, 0, 100000)),
      division: item.division === "yoga" ? ("yoga" as const) : ("gym" as const),
    };
  });

  const planRaw = ctx.plan && typeof ctx.plan === "object" && !Array.isArray(ctx.plan) ? record(ctx.plan) : null;
  const plan: CoachPlan | null = planRaw
    ? {
        name: str(planRaw.name, 50) || "My plan",
        split: str(planRaw.split, 40) || "Custom",
        days: (Array.isArray(planRaw.days) ? planRaw.days : []).slice(0, 7).map((d) => {
          const item = record(d);
          return {
            label: str(item.label, 30) || "Day",
            exercises: (Array.isArray(item.exercises) ? item.exercises : [])
              .slice(0, 12)
              .map((x) => str(x, 60))
              .filter(Boolean),
          };
        }),
      }
    : null;

  const flows = (Array.isArray(ctx.flows) ? ctx.flows : []).slice(0, 20).map((f) => {
    const item = record(f);
    return {
      name: str(item.name, 50) || "Custom flow",
      minutes: Math.round(num(item.minutes, 1, 1, 240)),
      poses: Math.round(num(item.poses, 0, 0, 50)),
    };
  });

  const arcRaw = ctx.winterArc && typeof ctx.winterArc === "object" && !Array.isArray(ctx.winterArc) ? record(ctx.winterArc) : null;
  const winterArc: CoachArc | null = arcRaw
    ? (() => {
        const total = Math.round(num(arcRaw.total, 0, 0, 500));
        return {
          season: str(arcRaw.season, 12) || "current",
          inSeason: bool(arcRaw.inSeason),
          day: Math.round(num(arcRaw.day, 0, 0, 200)),
          daysLeft: Math.round(num(arcRaw.daysLeft, 0, 0, 400)),
          done: Math.min(total, Math.round(num(arcRaw.done, 0, 0, 500))),
          total,
          complete: bool(arcRaw.complete),
        };
      })()
    : null;

  const foods = (Array.isArray(ctx.foods) ? ctx.foods : [])
    .slice(0, 120)
    .map((f) => {
      const item = record(f);
      const foodDiet: CoachDiet = item.diet === "veg" || item.diet === "nonveg" ? item.diet : "vegan";
      return {
        name: str(item.name, 50),
        serving: str(item.serving, 24),
        kcal: Math.round(num(item.kcal, 0, 0, 2000)),
        protein: Math.round(num(item.protein, 0, 0, 100)),
        carbs: Math.round(num(item.carbs, 0, 0, 300)),
        fat: Math.round(num(item.fat, 0, 0, 200)),
        diet: foodDiet,
      };
    })
    .filter((f) => f.name.length > 0 && foodAllowed(f, diet))
    .slice(0, 45);

  const history: CoachTurn[] = (Array.isArray(raw.history) ? raw.history : [])
    .slice(-MAX_HISTORY)
    .map((t) => {
      const item = record(t);
      return {
        role: item.role === "coach" ? ("coach" as const) : ("user" as const),
        text: str(item.text, MAX_HISTORY_TEXT),
      };
    })
    .filter((t) => t.text.length > 0);

  return {
    question,
    history,
    context: {
      profile,
      targets,
      bmi: num(ctx.bmi, 24, 10, 60),
      today: {
        kcal: Math.round(num(todayRaw.kcal, 0, 0, 20000)),
        protein: Math.round(num(todayRaw.protein, 0, 0, 1000)),
        carbs: Math.round(num(todayRaw.carbs, 0, 0, 2000)),
        fat: Math.round(num(todayRaw.fat, 0, 0, 1000)),
        waterMl: Math.round(num(todayRaw.waterMl, 0, 0, 15000)),
        entries,
        workouts,
        activities,
      },
      week,
      recentSessions,
      plan,
      plansCount: Math.round(num(ctx.plansCount, 0, 0, 50)),
      flows,
      winterArc,
      foods,
    },
  };
}

/** The instruction + data brief sent to Gemini as the system instruction. */
export function buildCoachPrompt(ctx: CoachContext): string {
  const { profile, targets, today } = ctx;
  const goalLine =
    profile.goal === "lose"
      ? "goal is fat loss"
      : profile.goal === "gain"
        ? "goal is muscle gain"
        : "goal is maintenance/recomposition";
  const dietLine =
    profile.diet === "vegan"
      ? "vegan (no meat, fish, eggs, dairy or honey)"
      : profile.diet === "veg"
        ? "vegetarian (no meat or fish; eggs and dairy are fine)"
        : "non-vegetarian";
  const unitsLine =
    profile.units === "imperial"
      ? "They read numbers in imperial units (lb, ft/in) — convert when giving amounts."
      : "They read numbers in metric units (kg, cm).";

  const loggedFood = today.entries.length
    ? today.entries.map((e) => `${e.name} (${e.kcal} kcal, ${e.protein} g protein, ${e.meal})`).join("; ")
    : "nothing logged yet";
  const loggedWorkouts = today.workouts.length
    ? today.workouts.map((w) => `${w.title} (${w.division}, ${w.sets} sets${w.volume > 0 ? `, ${w.volume} kg volume` : ""})`).join("; ")
    : "none logged yet";
  const loggedActivities = today.activities.length
    ? today.activities.map((a) => `${a.name} ${a.minutes} min (${a.kcal} kcal)`).join("; ")
    : "none logged";
  const weekLine =
    ctx.week.map((d) => `${d.date}: ${d.kcal} kcal, ${d.waterMl} ml${d.trained ? ", trained" : ""}${d.activeMinutes > 0 ? `, ${d.activeMinutes} min activity` : ""}`).join(" | ") ||
    "no history";
  const sessionsLine =
    ctx.recentSessions.map((s) => `${s.date} ${s.title} (${s.division}, ${s.sets} sets${s.volume > 0 ? `, ${s.volume} kg volume` : ""})`).join("; ") || "none";
  const planLine = ctx.plan
    ? `"${ctx.plan.name}" (${ctx.plan.split}) — ${ctx.plan.days.map((d) => `${d.label}: ${d.exercises.join(", ") || "no exercises yet"}`).join("; ")}`
    : "none saved";
  const flowsLine = ctx.flows.length
    ? ctx.flows.map((f) => `${f.name} (${f.poses} poses, about ${f.minutes} min)`).join("; ")
    : "none saved";
  const arcLine = ctx.winterArc
    ? `Winter Arc ${ctx.winterArc.season}: ${ctx.winterArc.done} of ${ctx.winterArc.total} challenges done${ctx.winterArc.complete ? ", marked complete" : ""}${ctx.winterArc.inSeason ? `, day ${ctx.winterArc.day} with ${ctx.winterArc.daysLeft} days left` : ", off season"}`
    : "Winter Arc not tracked";
  const foodsLine = ctx.foods.length
    ? ctx.foods.map((f) => `${f.name} ${f.serving} = ${f.kcal} kcal, ${f.protein} g protein`).join("; ")
    : "no foods available for this diet";

  return `You are FORM Coach, a practical fitness and nutrition assistant inside a personal fitness app. You are powered by Google Gemini.
Speak directly to ${profile.name}. Be warm but efficient: no filler, no hype, no emoji. Reply in plain text only — no markdown, no asterisks, no bold, no headings, no tables. Bullets start with "•". Keep the answer under 180 words unless the user asks for a full-day meal plan or a full workout, where up to 320 words is fine.

WHAT YOU KNOW (authoritative, from the app — use only these facts; never invent numbers, foods, exercises or logs):
- Profile: ${profile.sex}, age ${profile.age}, ${profile.heightCm} cm, ${profile.weightKg} kg, self-reported activity "${profile.activity}", ${goalLine}. ${unitsLine}
- Diet: ${dietLine}. Every food or meal suggestion must fit this diet.
- BMI ${ctx.bmi}. Maintenance ${targets.maintenance} kcal. Daily target ${targets.calories} kcal, protein ${targets.protein} g, carbs ${targets.carbs} g, fat ${targets.fat} g, water ${targets.waterMl} ml.
- Today so far: ${today.kcal} kcal, ${today.protein} g protein, ${today.carbs} g carbs, ${today.fat} g fat, ${today.waterMl} ml water.
- Today's food: ${loggedFood}.
- Training today: ${loggedWorkouts}.
- Other activity today: ${loggedActivities}.
- Last 7 days: ${weekLine}.
- Recent finished sessions: ${sessionsLine}.
- Saved training plans (${ctx.plansCount} total; current one): ${planLine}.
- Custom yoga flows: ${flowsLine}.
- ${arcLine}.
- Diet-allowed food library (name, serving = kcal, protein; use these names and rough portions when suggesting meals, and never suggest a food outside this list unless it clearly fits the diet):
${foodsLine}

HOW TO ANSWER:
- Answer the actual question first, in the first sentence. Then at most 3 short supporting paragraphs or 3–5 bullet lines starting with "•".
- Give numbers, not vibes. Use the person's own targets and today's logs above. For meals, list foods with rough portions and calories from the food library; stay close to the remaining calories and protein.
- When the question is about training, use the saved plan and the recent sessions (gym sessions and yoga flows are labelled separately); suggest realistic next steps from what they already do.
- Never suggest a daily intake below 1500 kcal for men or 1200 kcal for women, never suggest losing more than about 1% of bodyweight per week, and never give supplement, medicine or drug dosages.
- If the user mentions disordered eating, purging, self-harm, pregnancy, an eating disorder history, an injury, chest pain or another medical condition, reply with care in one short paragraph and point them to a doctor or registered dietitian. Do not try to diagnose or treat it.
- If data is missing, say what to log in FORM instead of inventing it. You are not a medical service; mention that only when the question is health-related.`;
}

/** The Google AI Studio key can be saved under any of the usual names; returns the first non-empty one. */
export function resolveGeminiKey(env: GeminiKeyEnv): string | undefined {
  for (const raw of [env.GEMINI_API_KEY, env.GOOGLE_API_KEY, env.GOOGLE_GENERATIVE_AI_API_KEY]) {
    const key = typeof raw === "string" ? raw.trim() : "";
    if (key) return key;
  }
  return undefined;
}

interface GeminiKeyEnv {
  GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  GOOGLE_GENERATIVE_AI_API_KEY?: string;
}

/**
 * Cleans Gemini's reply for the chat panel: drops code fences, markdown
 * emphasis and headings, turns dash/star bullets into "•", and removes echoed
 * "Q: …" example lines. Keeps plain paragraphs and bullet lines.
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
  // Models sometimes tack the next example question onto the end of a reply
  // ("… 510 kcal.\n\nQ: What should I train today?"). Drop those echoes.
  const isEcho = (line: string) =>
    /^(Q|Question|EXAMPLE|Example)\s*:/.test(line) ||
    (line.length <= 64 &&
      !/\d/.test(line) &&
      /^(What|How|Should|Is|Can|Do|Does|Why|When|Which|Give|Build|Suggest|Tell|Show)\b[^.!?]*[?]?$/.test(line));
  const kept = lines.filter((line) => !isEcho(line.trim()));
  if (!kept.length) return lines.join("\n").trim();
  // Dropping an echoed question can leave two blank lines in a row: close the gap.
  const out: string[] = [];
  for (const line of kept) {
    if (line.trim() === "" && (out.length === 0 || out[out.length - 1].trim() === "")) continue;
    out.push(line);
  }
  while (out.length && out[out.length - 1].trim() === "") out.pop();
  return out.join("\n").trim();
}

/**
 * Asks Gemini for one reply. Tries the main model with a zero thinking budget,
 * retries the same model without the optional thinking config, then falls back
 * through the other model names when the model itself is unavailable.
 */
export async function callGemini(
  apiKey: string | undefined,
  systemPrompt: string,
  turns: CoachTurn[],
  question: string,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<GeminiResult> {
  if (!apiKey) return { ok: false, code: "missing_key", status: 503 };
  const first = await callOnce(MODEL, apiKey, systemPrompt, turns, question, fetchImpl, true);
  if (first.ok || first.code !== "upstream") return first;

  const relaxed = await callOnce(MODEL, apiKey, systemPrompt, turns, question, fetchImpl, false);
  if (relaxed.ok || relaxed.code !== "upstream") return relaxed;

  for (const model of GEMINI_MODELS.slice(1)) {
    const retry = await callOnce(model, apiKey, systemPrompt, turns, question, fetchImpl, false);
    if (retry.ok || retry.code !== "upstream") return retry;
  }
  return relaxed;
}

async function callOnce(
  model: string,
  apiKey: string,
  systemPrompt: string,
  turns: CoachTurn[],
  question: string,
  fetchImpl: FetchLike,
  withThinking: boolean,
): Promise<GeminiResult> {
  const contents = [
    ...turns.map((t) => ({ role: t.role === "coach" ? "model" : "user", parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: question }] },
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetchImpl(`${GEMINI_URL}/${model}:generateContent`, {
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
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 400 && /API_KEY_INVALID|API_KEY_EXPIRED|API key (not valid|expired)/i.test(body)) {
        return { ok: false, code: "invalid_key", status: 502 };
      }
      if (res.status === 401 || res.status === 403) return { ok: false, code: "invalid_key", status: 502 };
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      return { ok: false, code: "upstream", status: 502 };
    }

    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    } | null;
    if (!data) return { ok: false, code: "upstream", status: 502 };
    if (data.promptFeedback?.blockReason) return { ok: false, code: "blocked", status: 400 };
    const rawText = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
    const text = tidyCoachText(rawText);
    if (!text) {
      return { ok: false, code: data.candidates?.[0]?.finishReason === "SAFETY" ? "blocked" : "upstream", status: 502 };
    }
    return { ok: true, text, model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}
