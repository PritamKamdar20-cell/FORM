import type { AppState, CoachMessage, DietType, FoodPreset, Profile } from "../types";
import {
  bmi,
  calorieTarget,
  dayKey,
  lastNDays,
  macros,
  sumActivity,
  sumFood,
  tdee,
  totalSets,
  volumeOf,
  waterTarget,
} from "./calc";
import { ageOf } from "./age";
import { isYogaSession } from "./sessions";
import { EXERCISE_MAP } from "../data/exercises";
import { FOODS } from "../data/foods";
import { SPLITS } from "../data/plans";
import {
  arcChallengeKey,
  arcCompleteKey,
  winterArcEditionFor,
  winterArcStatus,
} from "../data/winterArc";

/**
 * Client side of the AI Coach: builds the compact snapshot that each question
 * carries, calls `/api/coach` with the Clerk session token and turns the
 * Worker's answers into either a reply or a message the person can act on.
 * No Gemini key ever reaches this code — it lives only in Worker secrets.
 */

export const COACH_API = "/api/coach";
export const COACH_QUESTION_MAX = 600;
export const COACH_HISTORY_MAX = 8;
export const COACH_HISTORY_TEXT_MAX = 1200;
export const COACH_FOODS_MAX = 45;

export const COACH_SUGGESTIONS = [
  "What should I eat next to hit my protein?",
  "How can I stay near my calorie target today?",
  "What should I train today?",
  "How is my week going?",
  "Any easy wins for my water goal?",
] as const;

export type CoachTurn = { role: "user" | "coach"; text: string };

export interface CoachContext {
  profile: {
    name: string;
    sex: "male" | "female";
    age: number;
    heightCm: number;
    weightKg: number;
    activity: string;
    goal: "lose" | "maintain" | "gain";
    diet: DietType;
    units: "metric" | "imperial";
  };
  targets: {
    calories: number;
    maintenance: number;
    protein: number;
    carbs: number;
    fat: number;
    waterMl: number;
  };
  bmi: number;
  today: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
    waterMl: number;
    entries: { name: string; kcal: number; protein: number; meal: string }[];
    workouts: { title: string; sets: number; volume: number; division: "gym" | "yoga" }[];
    activities: { name: string; minutes: number; kcal: number }[];
  };
  week: { date: string; kcal: number; waterMl: number; trained: boolean; activeMinutes: number }[];
  recentSessions: { date: string; title: string; sets: number; volume: number; division: "gym" | "yoga" }[];
  plan: { name: string; split: string; days: { label: string; exercises: string[] }[] } | null;
  plansCount: number;
  flows: { name: string; minutes: number; poses: number }[];
  winterArc: { season: string; inSeason: boolean; day: number; daysLeft: number; done: number; total: number; complete: boolean } | null;
  foods: { name: string; serving: string; kcal: number; protein: number; carbs: number; fat: number; diet: DietType }[];
}

export interface CoachAskPayload {
  question: string;
  context: CoachContext;
  history: CoachTurn[];
}

export type CoachReply =
  | { kind: "ok"; text: string; model: string }
  | { kind: "unauthorized"; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; code: string; message: string };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DIET_RANK: Record<DietType, number> = { vegan: 0, veg: 1, nonveg: 2 };

/** True when the food fits the person's diet (vegan foods fit everyone, veg adds dairy/egg, nonveg adds meat/fish). */
export function foodAllowed(food: { diet: DietType }, diet: DietType): boolean {
  return DIET_RANK[food.diet] <= DIET_RANK[diet];
}

/** The foods from the library that fit a diet, in library order. */
export function foodsForDiet<T extends { diet: DietType }>(foods: T[], diet: DietType): T[] {
  return foods.filter((f) => foodAllowed(f, diet));
}

const round = (n: number) => Math.round(n);

/** Builds the snapshot sent with each question — the same facts shown under "What your coach knows". */
export function buildCoachContext(state: AppState, profile: Profile, now: Date = new Date()): CoachContext {
  const today = dayKey(now);
  const days = lastNDays(7, now);
  const todayFood = state.food.filter((f) => f.date === today);
  const totals = sumFood(todayFood);
  const m = macros(profile);
  const todayActivities = state.activities.filter((a) => a.date === today);

  const week = days.map((d) => ({
    date: d,
    kcal: round(sumFood(state.food.filter((f) => f.date === d)).kcal),
    waterMl: Math.max(0, round(state.water[d] ?? 0)),
    trained: state.workouts.some((w) => w.date === d),
    activeMinutes: round(sumActivity(state.activities.filter((a) => a.date === d)).minutes),
  }));

  const recentSessions = [...state.workouts]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0))
    .slice(0, 8)
    .map((w) => ({
      date: w.date,
      title: w.title,
      sets: totalSets(w),
      volume: round(volumeOf(w)),
      division: isYogaSession(w) ? ("yoga" as const) : ("gym" as const),
    }));

  const firstPlan = state.plans[0];
  const plan = firstPlan
    ? {
        name: firstPlan.name,
        split: SPLITS.find((s) => s.key === firstPlan.split)?.name ?? "Custom",
        days: firstPlan.days.slice(0, 7).map((d) => ({
          label: d.label,
          exercises: d.exercises.slice(0, 12).map((e) => EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId),
        })),
      }
    : null;

  const status = winterArcStatus(now);
  const pick = winterArcEditionFor(status.season.key);
  const winterArc =
    pick.current && pick.edition
      ? (() => {
          const total = pick.edition.challenges.length;
          const done = pick.edition.challenges.filter((c) => state.arcChallenges[arcChallengeKey(pick.edition!, c)] === true).length;
          return {
            season: status.season.key,
            inSeason: status.inSeason,
            day: status.day,
            daysLeft: status.daysLeft,
            done,
            total,
            complete: state.arcChallenges[arcCompleteKey(status.season.key)] === true,
          };
        })()
      : null;

  const foods: CoachContext["foods"] = foodsForDiet(FOODS, profile.diet)
    .slice(0, COACH_FOODS_MAX)
    .map((f: FoodPreset) => ({
      name: f.name,
      serving: f.serving,
      kcal: round(f.kcal),
      protein: Math.round(f.protein * 10) / 10,
      carbs: Math.round(f.carbs * 10) / 10,
      fat: Math.round(f.fat * 10) / 10,
      diet: f.diet,
    }));

  return {
    profile: {
      name: profile.name.trim().split(/\s+/)[0] || "friend",
      sex: profile.sex,
      age: ageOf(profile),
      heightCm: round(profile.heightCm),
      weightKg: Math.round(profile.weightKg * 10) / 10,
      activity: profile.activity,
      goal: profile.goal,
      diet: profile.diet,
      units: profile.units,
    },
    targets: {
      calories: calorieTarget(profile),
      maintenance: tdee(profile),
      protein: m.protein,
      carbs: m.carbs,
      fat: m.fat,
      waterMl: waterTarget(profile),
    },
    bmi: Math.round(bmi(profile.weightKg, profile.heightCm) * 10) / 10,
    today: {
      kcal: round(totals.kcal),
      protein: round(totals.protein),
      carbs: round(totals.carbs),
      fat: round(totals.fat),
      waterMl: Math.max(0, round(state.water[today] ?? 0)),
      entries: todayFood.slice(-20).map((f) => ({
        name: f.name,
        kcal: round(f.kcal),
        protein: round(f.protein),
        meal: f.meal,
      })),
      workouts: state.workouts
        .filter((w) => w.date === today)
        .map((w) => ({
          title: w.title,
          sets: totalSets(w),
          volume: round(volumeOf(w)),
          division: isYogaSession(w) ? ("yoga" as const) : ("gym" as const),
        })),
      activities: todayActivities.slice(0, 10).map((a) => ({
        name: a.name,
        minutes: round(a.minutes),
        kcal: round(a.kcal),
      })),
    },
    week,
    recentSessions,
    plan,
    plansCount: state.plans.length,
    flows: state.flows.slice(0, 20).map((f) => ({
      name: f.name,
      minutes: round(f.minutes),
      poses: f.exercises.length,
    })),
    winterArc,
    foods,
  };
}

const GOAL_LABEL: Record<Profile["goal"], string> = { lose: "lose fat", maintain: "maintain", gain: "build muscle" };
const DIET_LABEL: Record<DietType, string> = { vegan: "vegan", veg: "vegetarian", nonveg: "non-vegetarian" };

/** Short fact rows for the "What your coach knows" panel. */
export function coachSnapshot(ctx: CoachContext): { label: string; value: string }[] {
  const { profile, targets, today } = ctx;
  const trainedDays = ctx.week.filter((d) => d.trained || d.activeMinutes > 0).length;
  const weekKcal = ctx.week.reduce((sum, d) => sum + d.kcal, 0);
  const weekWater = ctx.week.reduce((sum, d) => sum + d.waterMl, 0);
  const todayTraining = [
    ...today.workouts.map((w) => `${w.title} (${w.division})`),
    ...today.activities.map((a) => `${a.name} ${a.minutes} min`),
  ];
  const saved = [
    `${ctx.plansCount} ${ctx.plansCount === 1 ? "plan" : "plans"}`,
    `${ctx.flows.length} custom ${ctx.flows.length === 1 ? "flow" : "flows"}`,
    ctx.winterArc ? `Winter Arc ${ctx.winterArc.done}/${ctx.winterArc.total}` : "Winter Arc not tracked",
  ];
  return [
    { label: "Profile", value: `${profile.sex}, ${profile.age} · ${profile.heightCm} cm · ${profile.weightKg} kg` },
    { label: "Goal", value: `${GOAL_LABEL[profile.goal]} · ${profile.activity} · ${DIET_LABEL[profile.diet]}` },
    { label: "Daily target", value: `${targets.calories} kcal · ${targets.protein} g protein` },
    { label: "Macros", value: `${targets.carbs} g carbs · ${targets.fat} g fat` },
    { label: "Water goal", value: `${targets.waterMl} ml` },
    { label: "Today so far", value: `${today.kcal} kcal · ${today.protein} g protein · ${today.waterMl} ml water` },
    { label: "Today's training", value: todayTraining.length ? todayTraining.join(" · ") : "Nothing logged yet" },
    { label: "Last 7 days", value: `${trainedDays} active ${trainedDays === 1 ? "day" : "days"} · ${Math.round(weekKcal / 7)} kcal/day avg · ${Math.round(weekWater / 7)} ml/day water avg` },
    { label: "Saved", value: saved.join(" · ") },
  ];
}

/**
 * The history to send with a question. When retrying a question that is
 * already the last saved user message, that message is left out of the
 * history because the server appends the question itself.
 */
export function historyForQuestion(chat: CoachMessage[], question: string, alreadyAsked: boolean): CoachTurn[] {
  const last = chat[chat.length - 1];
  const base = alreadyAsked && last && last.role === "user" && last.text === question ? chat.slice(0, -1) : chat;
  return base.slice(-COACH_HISTORY_MAX).map((m) => ({
    role: m.role,
    text: m.text.slice(0, COACH_HISTORY_TEXT_MAX),
  }));
}

const ERROR_COPY: Record<string, string> = {
  unauthorized: "Your sign-in needs a refresh. Sign in again from Profile, then ask again.",
  rate_limited: "You have sent a lot of messages in a short time. Try again in a few minutes.",
  missing_key:
    "The AI coach isn't set up on the server yet. Add the GEMINI_API_KEY secret in the Worker settings and redeploy — never paste it into the app.",
  invalid_key: "Google rejected the Gemini API key on the server. Replace GEMINI_API_KEY in the Worker secrets and redeploy.",
  quota: "The coach is over its Gemini quota right now. Try again later.",
  blocked: "The coach couldn't answer that one. Try asking in a different way.",
  timeout: "The coach took too long to answer. Try again.",
  offline: "No connection to the coach. Check your connection and try again.",
  upstream: "The coach is unreachable right now. Try again in a moment.",
};

/** Friendly text for a coach error code; unknown codes fall back to the generic message. */
export function coachErrorText(code: string, fallback?: string): string {
  return ERROR_COPY[code] ?? fallback ?? ERROR_COPY.upstream;
}

export const COACH_UNAVAILABLE_TEXT =
  "The coach runs on the FORM Worker, and that API isn't answering here. In a local preview, open the published site or start the Worker with `bun run dev:worker`. On the published site, check the Worker deploy and that GEMINI_API_KEY is set in its secrets.";

/**
 * Sends one question to `/api/coach` with the Clerk token. Never throws:
 * - `unauthorized`: the Worker refused the session token (sign in again).
 * - `unavailable`: `/api/coach` is not served here (Vite dev has no Worker, so
 *   it answers 404 HTML) — the page shows the preview notice.
 * - `error`: every other failure, with a code mapped to friendly copy.
 */
export async function askCoach(token: string, payload: CoachAskPayload, fetchImpl: FetchLike = (input, init) => fetch(input, init)): Promise<CoachReply> {
  const question = payload.question.trim().slice(0, COACH_QUESTION_MAX);
  if (!question) return { kind: "error", code: "bad_request", message: "Type a question first." };
  if (!token) return { kind: "unauthorized", message: ERROR_COPY.unauthorized };

  let res: Response;
  try {
    res = await fetchImpl(COACH_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        question,
        context: payload.context,
        history: payload.history.slice(-COACH_HISTORY_MAX).map((t) => ({
          role: t.role,
          text: t.text.slice(0, COACH_HISTORY_TEXT_MAX),
        })),
      }),
    });
  } catch {
    return { kind: "error", code: "offline", message: ERROR_COPY.offline };
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  const isJson = contentType.includes("application/json");
  // The FORM Worker always answers /api/coach with JSON. A plain-text/HTML 404
  // or 5xx means no Worker is serving the route here: the Vite dev server with
  // no `dev:worker` running (it answers 404 HTML or 502 text/plain from its
  // proxy), a static host, or a Worker that failed before reaching our code.
  const notServedHere = (status: number, json: boolean) => !json && (status === 404 || status >= 500);
  if (notServedHere(res.status, isJson)) return { kind: "unavailable", message: COACH_UNAVAILABLE_TEXT };

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    if (notServedHere(res.status, isJson)) return { kind: "unavailable", message: COACH_UNAVAILABLE_TEXT };
    return { kind: "error", code: "upstream", message: ERROR_COPY.upstream };
  }
  const body = data as Record<string, unknown>;
  if (res.ok && typeof body.text === "string" && body.text.trim()) {
    return { kind: "ok", text: body.text.trim(), model: typeof body.model === "string" ? body.model : "gemini" };
  }
  if (res.status === 401) return { kind: "unauthorized", message: ERROR_COPY.unauthorized };
  // The Worker answers `{ error: "rate_limited", message }` (the same shape as the backup API).
  const code =
    typeof body.error === "string" && body.error
      ? body.error
      : typeof body.code === "string" && body.code
        ? body.code
        : "upstream";
  const fallback = typeof body.message === "string" && body.message.trim() ? body.message.trim() : undefined;
  return { kind: "error", code, message: coachErrorText(code, fallback) };
}

/** Appends a saved coach message; every message is kept (chat history is unlimited). */
export function appendCoachMessage(chat: CoachMessage[], message: CoachMessage): CoachMessage[] {
  return [...chat, message];
}
