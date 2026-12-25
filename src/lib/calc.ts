import type { ActivityKey, FoodEntry, Goal, Profile, Units, WorkoutSession, WorkoutSet } from "../types";
import { ageOf } from "./age";
import { clockText, durationText } from "../data/timed";

export const ACTIVITY: Record<ActivityKey, { label: string; short: string; factor: number; note: string }> = {
  sedentary: { label: "Mostly sitting", short: "Sedentary", factor: 1.2, note: "Desk job, little exercise" },
  light: { label: "Lightly active", short: "Light", factor: 1.375, note: "1–3 sessions a week" },
  moderate: { label: "Moderately active", short: "Moderate", factor: 1.55, note: "3–5 sessions a week" },
  high: { label: "Very active", short: "High", factor: 1.725, note: "6–7 sessions a week" },
  athlete: { label: "Athlete / physical job", short: "Athlete", factor: 1.9, note: "Twice-a-day training or manual work" },
};

export const GOALS: Record<Goal, { label: string; phase: string; delta: number; blurb: string }> = {
  lose: { label: "Lose fat", phase: "Cut", delta: -400, blurb: "A steady deficit that keeps muscle and sanity." },
  maintain: { label: "Maintain", phase: "Hold", delta: 0, blurb: "Recomp at your maintenance calories." },
  gain: { label: "Build muscle", phase: "Bulk", delta: 300, blurb: "A small surplus for quality size." },
};

export const MEALS = [
  { key: "breakfast", label: "Breakfast", share: 0.25 },
  { key: "lunch", label: "Lunch", share: 0.35 },
  { key: "dinner", label: "Dinner", share: 0.3 },
  { key: "snack", label: "Snacks", share: 0.1 },
] as const;

export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100;
  return m > 0 ? weightKg / (m * m) : 0;
}

export function bmiBand(value: number) {
  if (value < 18.5) return { label: "Underweight", tone: "low", note: "A gentle surplus and resistance training will help." };
  if (value < 25) return { label: "Healthy", tone: "good", note: "You are in the healthy range. Now build on it." };
  if (value < 30) return { label: "Overweight", tone: "watch", note: "Small, consistent changes move this fastest." };
  return { label: "Obese", tone: "high", note: "Start with walking, protein and a modest deficit." };
}

export function bmr(profile: Profile): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * ageOf(profile);
  return Math.round(base + (profile.sex === "male" ? 5 : -161));
}

export function tdee(profile: Profile): number {
  return Math.round(bmr(profile) * ACTIVITY[profile.activity].factor);
}

export function calorieTarget(profile: Profile): number {
  const floor = profile.sex === "male" ? 1500 : 1200;
  return Math.max(floor, Math.round((tdee(profile) + GOALS[profile.goal].delta) / 10) * 10);
}

export function macros(profile: Profile) {
  const kcal = calorieTarget(profile);
  const proteinPerKg = profile.goal === "lose" ? 2 : profile.goal === "gain" ? 1.8 : 1.7;
  const protein = Math.round(profile.weightKg * proteinPerKg);
  const fat = Math.round((kcal * 0.27) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { protein, carbs, fat, kcal };
}

export function waterTarget(profile: Profile): number {
  const activityBump = profile.activity === "high" || profile.activity === "athlete" ? 500 : profile.activity === "moderate" ? 300 : 0;
  return Math.round((profile.weightKg * 35 + activityBump) / 50) * 50;
}

export function healthyWeightRange(heightCm: number) {
  const m = heightCm / 100;
  return { min: Math.round(18.5 * m * m), max: Math.round(24.9 * m * m) };
}

export const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateFromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export function lastNDays(n: number, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(from);
    d.setDate(from.getDate() - i);
    out.push(dayKey(d));
  }
  return out;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function weekdayShort(key: string) {
  return WEEKDAYS[dateFromKey(key).getDay()];
}

export function prettyDate(d = new Date()) {
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function prettyDateKey(key: string) {
  const d = dateFromKey(key);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function mealLabel(meal: string) {
  return MEALS.find((m) => m.key === meal)?.label ?? meal;
}

export function sumFood(entries: FoodEntry[]) {
  return entries.reduce(
    (acc, e) => {
      acc.kcal += e.kcal;
      acc.protein += e.protein;
      acc.carbs += e.carbs;
      acc.fat += e.fat;
      return acc;
    },
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

export function roundMacro(n: number) {
  return Math.round(n * 10) / 10;
}

export function volumeOf(session: WorkoutSession | { exercises: { sets: { reps: number; weight: number }[] }[] }): number {
  return session.exercises.reduce(
    (acc, ex) => acc + ex.sets.reduce((s, set) => s + set.reps * set.weight, 0),
    0,
  );
}

/** True for a timed set (a hold or steady piece) rather than reps with weight. */
export function isTimedSet(set: WorkoutSet): boolean {
  return typeof set.seconds === "number" && Number.isFinite(set.seconds) && set.seconds > 0 && !(set.weight > 0);
}

/** Short pill text for a logged set: "45s", "1:30", "40×10", or "12 reps". */
export function setLabel(set: WorkoutSet): string {
  if (isTimedSet(set)) {
    const s = Math.round(set.seconds ?? 0);
    return s < 60 ? `${s}s` : clockText(s);
  }
  return set.weight > 0 ? `${set.weight}×${set.reps}` : `${set.reps} reps`;
}

/** Sentence piece for a logged set, used in confirmations: "Plank — 45 s hold." */
export function setSummary(set: WorkoutSet): string {
  if (isTimedSet(set)) return `${durationText(set.seconds ?? 0)} hold`;
  return set.weight > 0 ? `${set.weight} kg × ${set.reps} reps` : `${set.reps} reps`;
}

export function totalSets(session: WorkoutSession | { exercises: { sets: unknown[] }[] }): number {
  return session.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);
}

export function streakOf(daysWithData: Set<string>): number {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 400; i++) {
    const key = dayKey(d);
    if (daysWithData.has(key)) streak++;
    else if (i > 0) break;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function kgToLb(kg: number) {
  return kg * 2.20462;
}

export function lbToKg(lb: number) {
  return lb / 2.20462;
}

export function cmToIn(cm: number) {
  return cm / 2.54;
}

export function inchesToCm(inches: number) {
  return inches * 2.54;
}

export function formatWeight(kg: number, units: Units, digits = 1): string {
  return units === "imperial" ? `${(kgToLb(kg)).toFixed(digits)} lb` : `${kg.toFixed(digits)} kg`;
}

export function formatHeight(cm: number, units: Units): string {
  if (units === "metric") return `${Math.round(cm)} cm`;
  const totalIn = Math.round(cmToIn(cm));
  return `${Math.floor(totalIn / 12)}'${totalIn % 12}"`;
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function pct(value: number, target: number): number {
  return target > 0 ? clamp((value / target) * 100, 0, 100) : 0;
}

export function timeAgo(ts: number, now = Date.now()): string {
  const mins = Math.floor((now - ts) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function phaseForDay(date = new Date(), goal: Goal): string {
  if (date.getDay() === 0) return "Recovery";
  if (goal === "lose") return "Cut";
  if (goal === "gain") return "Bulk";
  return "Build";
}

/** Totals for a set of logged activity bouts. */
export function sumActivity(entries: { minutes: number; kcal: number }[]) {
  return {
    sessions: entries.length,
    minutes: entries.reduce((s, a) => s + a.minutes, 0),
    kcal: entries.reduce((s, a) => s + a.kcal, 0),
  };
}
