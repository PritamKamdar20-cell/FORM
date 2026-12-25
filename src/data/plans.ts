import type { PlanDay, PlanWeek, SessionTemplate, SplitKey, SplitTemplate, TrainingPlan, WorkoutSession } from "../types";
import { TEMPLATE_MAP } from "./exercises";
import { uid } from "../lib/calc";

/** Monday-first weekday labels used by plan weeks. */
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Ready-made splits with a recommended Mon–Sun week (null = rest day). */
export const SPLITS: SplitTemplate[] = [
  {
    key: "ppl",
    name: "Push / Pull / Legs",
    blurb: "The classic 3-day rotation. Hit each pattern once, then repeat — 3 or 6 sessions a week.",
    cadence: "3–6 sessions a week",
    week: [0, 1, 2, null, 0, 1, null],
    days: [
      { label: "Push", templateId: "push-a" },
      { label: "Pull", templateId: "pull-a" },
      { label: "Legs", templateId: "legs-a" },
    ],
  },
  {
    key: "upperlower",
    name: "Upper / Lower",
    blurb: "Two focused days you can run twice a week. Good when four gym visits fit your week.",
    cadence: "4 sessions a week",
    week: [0, 1, null, 0, 1, null, null],
    days: [
      { label: "Upper", templateId: "upper-strength" },
      { label: "Lower", templateId: "lower-strength" },
    ],
  },
  {
    key: "fullbody",
    name: "Full body + intervals",
    blurb: "One full-body strength day and one interval day. Best when you can only train two or three times a week.",
    cadence: "2–3 sessions a week",
    week: [0, null, 1, null, 0, null, null],
    days: [
      { label: "Full body", templateId: "cut-b" },
      { label: "Intervals", templateId: "cut-cardio" },
    ],
  },
];

const dayFromTemplate = (template: SessionTemplate, label: string): PlanDay => ({
  id: uid("day"),
  label,
  exercises: template.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, reps: e.reps })),
});

/** Monday-first index of a date (0 = Monday, 6 = Sunday). */
export function mondayIndex(date: Date = new Date()): number {
  return (date.getDay() + 6) % 7;
}

/**
 * A sensible default week for a hand-built split: the days are spread evenly
 * from Monday with rest days in between (e.g. 3 days → Mon, Wed, Fri).
 */
export function suggestWeek(dayCount: number): PlanWeek {
  const count = Math.max(0, Math.min(7, Math.floor(dayCount)));
  const week: PlanWeek = [null, null, null, null, null, null, null];
  for (let i = 0; i < count; i++) week[Math.floor((i * 7) / count)] = i;
  return week;
}

/** A saved week, but only when it is a full Mon–Sun list pointing at real days. */
export function validWeek(week: unknown, dayCount: number): PlanWeek | null {
  if (!Array.isArray(week) || week.length !== 7 || dayCount === 0) return null;
  const out: PlanWeek = [];
  for (const slot of week) {
    if (slot === null) {
      out.push(null);
      continue;
    }
    if (typeof slot !== "number" || !Number.isInteger(slot) || slot < 0 || slot >= dayCount) return null;
    out.push(slot);
  }
  return out;
}

export function planFromSplit(key: SplitKey): TrainingPlan | null {
  const split = SPLITS.find((s) => s.key === key);
  if (!split) return null;
  return {
    id: uid("plan"),
    name: split.name,
    split: key,
    days: split.days.map(({ label, templateId }) => {
      const template = TEMPLATE_MAP[templateId];
      return dayFromTemplate(template, label);
    }),
    week: [...split.week],
    createdAt: Date.now(),
  };
}

export function makeDay(label = "New day", exercises: PlanDay["exercises"] = []): PlanDay {
  return { id: uid("day"), label, exercises };
}

/** Plans rotate through their days; finished sessions advance the rotation. */
export function nextPlanDay(plan: TrainingPlan, workouts: WorkoutSession[]): { day: PlanDay; index: number } | null {
  if (plan.days.length === 0) return null;
  const done = workouts.filter((w) => w.planId === plan.id).length;
  const index = done % plan.days.length;
  return { day: plan.days[index], index };
}

export function planDaysDone(plan: TrainingPlan, workouts: WorkoutSession[]): number {
  return workouts.filter((w) => w.planId === plan.id).length;
}

export interface TodayPlan {
  /** Index of the day to train today, or null when today is a rest day. */
  index: number | null;
  /** The next workout day after a rest day (same week, wrapping), if any. */
  nextIndex: number | null;
  /** Monday-first weekday index of today. */
  weekday: number;
  /** True when the plan follows a Mon–Sun week, false when it simply rotates through its days. */
  scheduled: boolean;
}

/**
 * What a plan recommends for today. Plans with a saved week follow the calendar
 * (a null slot is a rest day); older plans without one keep rotating through
 * their days after each finished session.
 */
export function planToday(plan: TrainingPlan, workouts: WorkoutSession[], today: Date = new Date()): TodayPlan | null {
  if (plan.days.length === 0) return null;
  const weekday = mondayIndex(today);
  const week = validWeek(plan.week, plan.days.length);
  if (!week) {
    const next = nextPlanDay(plan, workouts);
    return next ? { index: next.index, nextIndex: next.index, weekday, scheduled: false } : null;
  }
  const slot = week[weekday];
  if (slot !== null) return { index: slot, nextIndex: slot, weekday, scheduled: true };
  let nextIndex: number | null = null;
  for (let step = 1; step < 7; step++) {
    const other = week[(weekday + step) % 7];
    if (other !== null) {
      nextIndex = other;
      break;
    }
  }
  return { index: null, nextIndex, weekday, scheduled: true };
}
