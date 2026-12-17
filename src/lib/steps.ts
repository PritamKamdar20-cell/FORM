import type { StepEntry } from "../types";
import { dayKey } from "./calc";

/**
 * Steps come from distance covered: you log the distance you walked and the
 * app divides it by your step length from Profile. There is no automatic
 * sensor counter and no Google Fit. Each day stores metres, so editing step
 * length in Profile recomputes the steps for the whole week.
 */

/** The daily goal most step apps use. */
export const STEP_GOAL = 10000;
export const DEFAULT_STEP_LENGTH_CM = 70;
export const MIN_STEP_LENGTH_CM = 35;
export const MAX_STEP_LENGTH_CM = 110;
export const METERS_PER_MILE = 1609.344;

/** Step length estimated from height (about 41% of height), rounded to the nearest cm. */
export function defaultStepLengthCm(heightCm: number, sex: "male" | "female", current?: number): number {
  if (typeof current === "number" && Number.isFinite(current) && current > 0) {
    return Math.min(MAX_STEP_LENGTH_CM, Math.max(MIN_STEP_LENGTH_CM, Math.round(current)));
  }
  const h = Number.isFinite(heightCm) && heightCm > 0 ? heightCm : 170;
  const factor = sex === "female" ? 0.413 : 0.415;
  return clampStepLength(Math.round(h * factor));
}

export function clampStepLength(cm: number): number {
  const n = Number(cm);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_STEP_LENGTH_CM;
  return Math.min(MAX_STEP_LENGTH_CM, Math.max(MIN_STEP_LENGTH_CM, n));
}

/** Steps for a distance in metres at a given step length. */
export function stepsFromDistance(meters: number, stepLengthCm = DEFAULT_STEP_LENGTH_CM): number {
  const m = Number(meters);
  if (!Number.isFinite(m) || m <= 0) return 0;
  return Math.round(m / (clampStepLength(stepLengthCm) / 100));
}

export function stepsForDay(
  steps: Record<string, StepEntry>,
  day: string,
  stepLengthCm = DEFAULT_STEP_LENGTH_CM,
): { count: number; meters: number; source: "distance" | null } {
  const entry = steps?.[day];
  const meters = entry && typeof entry.meters === "number" && Number.isFinite(entry.meters) ? Math.max(0, entry.meters) : 0;
  if (meters <= 0) return { count: 0, meters: 0, source: null };
  return { count: stepsFromDistance(meters, stepLengthCm), meters, source: "distance" };
}

export function weekSteps(steps: Record<string, StepEntry>, days: string[], stepLengthCm = DEFAULT_STEP_LENGTH_CM) {
  return days.map((date) => ({ date, value: stepsForDay(steps, date, stepLengthCm).count }));
}

/** Add a walked distance (metres) to a day. Non-positive or invalid input is ignored. */
export function addDistance(
  steps: Record<string, StepEntry>,
  day: string,
  meters: number,
  at = Date.now(),
): Record<string, StepEntry> {
  const add = Number(meters);
  if (!Number.isFinite(add) || add <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return steps;
  const current = stepsForDay(steps, day).meters;
  return { ...steps, [day]: { meters: Math.min(200000, Math.round(current + add)), at } };
}

export function stepBand(count: number, goal = STEP_GOAL) {
  if (count >= goal * 1.25) return { label: "Very active", tone: "good" as const };
  if (count >= goal) return { label: "Goal hit", tone: "good" as const };
  if (count >= goal * 0.5) return { label: "Halfway", tone: "warn" as const };
  if (count > 0) return { label: "Warming up", tone: "warn" as const };
  return { label: "No steps yet", tone: "low" as const };
}

/** Today's date key, re-exported so callers do not need calc for one thing. */
export { dayKey };
