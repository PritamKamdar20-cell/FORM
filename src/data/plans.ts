import type { PlanDay, SessionTemplate, SplitKey, SplitTemplate, TrainingPlan, WorkoutSession } from "../types";
import { TEMPLATE_MAP } from "./exercises";
import { uid } from "../lib/calc";

/** Ready-made splits. Days reference an existing session template. */
export const SPLITS: SplitTemplate[] = [
  {
    key: "ppl",
    name: "Push / Pull / Legs",
    blurb: "The classic 3-day rotation. Hit each pattern once, then repeat — 3 or 6 sessions a week.",
    cadence: "3–6 sessions a week",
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
