import { EXERCISES } from "./exercises";

/**
 * Timed moves — exercises and poses that are held or done for a stretch of time
 * rather than counted in reps. The logger shows a countdown for these instead
 * of weight and reps, and logs the hold in seconds.
 *
 * One entry per move id: a sensible starting hold in seconds. It is only a
 * suggestion — people can pick their own hold time in the logger (5 s to 1 h).
 */
export const TIMED_SECONDS: Record<string, number> = {
  // ---- legs
  "wall-sit": 40,
  // ---- core
  plank: 30,
  "side-plank": 25,
  "hollow-hold": 20,
  "farmers-carry": 40,
  "suitcase-carry": 40,
  // ---- cardio (intervals, machine work and long steady pieces)
  treadmill: 120,
  "incline-walk": 600,
  bike: 600,
  rower: 120,
  "jump-rope": 60,
  "stair-climb": 300,
  elliptical: 600,
  sprint: 10,
  "battle-ropes": 30,
  swimming: 600,
  walking: 900,
  // ---- mobility and stretches that are held
  "hip-flow": 60,
  hamstring: 30,
  "couch-stretch": 60,
  "calf-stretch": 45,
  // ---- yoga
  "down-dog": 40,
  "yoga-mountain": 45,
  "yoga-low-lunge": 30,
  "yoga-cobra": 20,
  "yoga-warrior1": 30,
  "yoga-warrior2": 30,
  "yoga-triangle": 30,
  "yoga-tree": 30,
  "yoga-bridge": 30,
  "yoga-fold": 45,
  "yoga-butterfly": 60,
  "yoga-twist": 45,
  "yoga-child": 60,
};

/** Shortest and longest hold a person can log, in seconds. */
export const MIN_HOLD = 5;
export const MAX_HOLD = 3600;
/** Hold used when a timed move somehow has no suggestion. */
export const FALLBACK_HOLD = 30;

/** The suggested hold for a move, or the fallback when the id is unknown. */
export function holdSeconds(id: string): number {
  return TIMED_SECONDS[id] ?? FALLBACK_HOLD;
}

/** True when a move is done for time (held or steady) instead of reps. */
export function isTimedExercise(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(TIMED_SECONDS, id);
}

/** Rounds and clamps a hold to something that can actually be logged. */
export function clampHold(seconds: number): number {
  if (!Number.isFinite(seconds)) return FALLBACK_HOLD;
  return Math.min(MAX_HOLD, Math.max(MIN_HOLD, Math.round(seconds)));
}

/** m:ss clock text — "0:45", "1:30", "10:00". */
export function clockText(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Plain length — "45 s", "2 min", "1 min 30 s". */
export function durationText(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest === 0 ? `${m} min` : `${m} min ${rest} s`;
}

/** How much one tap of the hold stepper moves: 5 s, 15 s or 30 s. */
export function holdStep(seconds: number): number {
  return seconds < 60 ? 5 : seconds < 300 ? 15 : 30;
}

/** True when at least one library move is timed (used by checks). */
export function timedExerciseIds(): string[] {
  return EXERCISES.filter((e) => isTimedExercise(e.id)).map((e) => e.id);
}
