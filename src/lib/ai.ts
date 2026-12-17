import type { AppState, Profile } from "../types";
import { bmi, calorieTarget, dayKey, lastNDays, macros, sumActivity, sumFood, totalSets, tdee, volumeOf, waterTarget } from "./calc";
import { sessionPreview, suggestTemplate } from "../data/exercises";
import { FOODS } from "../data/foods";
import type { CoachContext, CoachRequest } from "../../shared/coach";
import { ageOf } from "./age";
import { STEP_GOAL, stepsForDay, weekSteps } from "./steps";
import { SPLITS } from "../data/plans";
import { EXERCISE_MAP } from "../data/exercises";

export function buildContext(state: AppState, profile: Profile): CoachContext {
  const today = dayKey();
  const todayFood = state.food.filter((f) => f.date === today);
  const totals = sumFood(todayFood);
  const m = macros(profile);
  const t = suggestTemplate(profile, today);
  const days = lastNDays(7);
  const todayActivity = sumActivity(state.activities.filter((a) => a.date === today));

  return {
    profile: {
      name: profile.name.trim().split(/\s+/)[0] || "friend",
      sex: profile.sex,
      age: ageOf(profile),
      heightCm: Math.round(profile.heightCm),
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
      kcal: Math.round(totals.kcal),
      protein: Math.round(totals.protein),
      carbs: Math.round(totals.carbs),
      fat: Math.round(totals.fat),
      waterMl: state.water[today] ?? 0,
      entries: todayFood.slice(-20).map((f) => ({
        name: f.name,
        kcal: Math.round(f.kcal),
        protein: Math.round(f.protein),
        meal: f.meal,
      })),
      workouts: state.workouts
        .filter((w) => w.date === today)
        .map((w) => ({ title: w.title, sets: totalSets(w), volume: Math.round(volumeOf(w)) })),
    },
    week: days.map((d) => ({
      date: d,
      kcal: Math.round(sumFood(state.food.filter((f) => f.date === d)).kcal),
      waterMl: state.water[d] ?? 0,
      trained: state.workouts.some((w) => w.date === d),
    })),
    recentSessions: [...state.workouts]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5)
      .map((w) => ({ date: w.date, title: w.title, sets: totalSets(w), volume: Math.round(volumeOf(w)) })),
    suggestedSession: {
      title: t.title,
      focus: t.focus,
      exercises: sessionPreview(t).map((e) => `${e.name} ${e.sets}×${e.reps}`),
    },
    activity: {
      minutes: todayActivity.minutes,
      kcal: todayActivity.kcal,
      items: state.activities
        .filter((a) => a.date === today)
        .slice(0, 8)
        .map((a) => ({ name: a.name, minutes: a.minutes, kcal: a.kcal })),
    },
    steps: {
      today: stepsForDay(state.steps ?? {}, today, profile.stepLengthCm).count,
      goal: STEP_GOAL,
      week: weekSteps(state.steps ?? {}, days, profile.stepLengthCm).map((d) => ({ date: d.date, count: d.value })),
    },
    plan: (() => {
      const plan = state.plans?.[0];
      if (!plan) return null;
      return {
        name: plan.name,
        split: SPLITS.find((sp) => sp.key === plan.split)?.name ?? "Custom",
        days: plan.days.map((d) => ({
          label: d.label,
          exercises: d.exercises.map((e) => EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId),
        })),
      };
    })(),
    foods: FOODS.map((f) => ({
      name: f.name,
      serving: f.serving,
      kcal: f.kcal,
      protein: f.protein,
      carbs: f.carbs,
      fat: f.fat,
      diet: f.diet,
    })),
  };
}

export interface AiReply {
  ok: boolean;
  text?: string;
  error?: string;
  code?: string;
}

export async function askCoach(
  state: AppState,
  profile: Profile,
  question: string,
  history: { role: "user" | "coach"; text: string }[],
  mode: "chat" | "meal" | "workout" = "chat",
  signal?: AbortSignal,
): Promise<AiReply> {
  const body: CoachRequest = {
    question,
    context: buildContext(state, profile),
    history: history.slice(-6),
    mode,
  };

  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string; code?: string };
    if (!res.ok || !data.text) {
      return { ok: false, error: data.error ?? "The coach is unreachable right now.", code: data.code };
    }
    return { ok: true, text: data.text };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return { ok: false, code: "aborted" };
    return { ok: false, error: "No connection to the coach.", code: "offline" };
  }
}

export interface AiHealth {
  ai: boolean;
  /** Preview-only keyless model, or which provider is preferred. */
  provider?: string | null;
  /** Why it is off: missing_key, invalid_key, quota, upstream, starting (local preview model booting) — null when fine. */
  reason: string | null;
}

export async function aiStatus(): Promise<AiHealth> {
  try {
    const res = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!res.ok) return { ai: false, reason: "offline" };
    const data = (await res.json()) as { ai?: boolean; provider?: string | null; reason?: string | null };
    return { ai: Boolean(data.ai), provider: data.provider ?? null, reason: data.reason ?? null };
  } catch {
    return { ai: false, provider: null, reason: "offline" };
  }
}

export async function checkAi(): Promise<boolean> {
  return (await aiStatus()).ai;
}

/**
 * True inside the workspace preview (localhost or the *.freecode.build
 * preview host). Those servers intentionally do not receive Publish secrets,
 * so a missing key there is expected and says nothing about the live site.
 */
export function isPreviewHost(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".freecode.build");
}

/**
 * Turns a failed coach/photo response into something the person can act on.
 * "AI is not working" is useless on its own; the code tells us which of the
 * four real causes it is.
 */
export function aiFailureReason(code?: string, error?: string): { title: string; body: string; fixable: boolean } {
  switch (code) {
    case "missing_key":
    case "no_key":
      return {
        title: isPreviewHost() ? "The preview has no AI key" : "This copy has no AI key",
        body: isPreviewHost()
          ? "The workspace preview never receives server secrets, so it answers from the built-in guide. Your key is saved for the published site — publish, then open the published link to chat with the real AI."
          : "The server has no AI key, so answers come from the built-in guide. Add GROQ_API_KEY or GEMINI_API_KEY in the project secrets and publish again — it never needs to be pasted into the app.",
        fixable: false,
      };
    case "invalid_key":
      return {
        title: "The AI key was rejected",
        body: "The AI provider refused the key on the server. It may have been revoked or copied incorrectly. Replace it in the server secrets and republish.",
        fixable: false,
      };
    case "quota":
    case "rate_limited":
      return {
        title: "AI quota reached",
        body: "The AI provider is refusing more requests for now. This resets on its own; the guide still answers in the meantime.",
        fixable: false,
      };
    case "blocked":
      return {
        title: "That answer was blocked",
        body: "The safety filter stopped the reply. Try rephrasing the question.",
        fixable: true,
      };
    case "timeout":
      return {
        title: "The AI took too long",
        body: "The AI did not finish the answer in time. Retrying usually works.",
        fixable: true,
      };
    case "upstream":
      return {
        title: "The AI did not answer",
        body: "The AI service is briefly unavailable. Retrying usually works.",
        fixable: true,
      };
    case "offline":
      return {
        title: "No connection to the AI",
        body: "This browser could not reach the app's server. Check your connection and retry.",
        fixable: true,
      };
    default:
      return {
        title: "The AI coach is unreachable",
        body: error ?? "Answering from the built-in guide instead.",
        fixable: true,
      };
  }
}
