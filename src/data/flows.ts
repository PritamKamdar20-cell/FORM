import type { CustomFlow, SessionTemplate } from "../types";
import { EXERCISES, EXERCISE_MAP } from "./exercises";

/**
 * Custom yoga flows: a named list of yoga poses someone builds themselves,
 * the yoga counterpart of a custom session — but without splits, days or
 * weekdays. Saved on the device and carried in the email backup.
 */

/** Most custom flows one person can keep. */
export const MAX_FLOWS = 20;
/** Most poses in one custom flow. */
export const MAX_FLOW_POSES = 20;
/** Rest between poses when nothing else is picked (seconds). */
export const FLOW_REST = 15;
/** Rest choices offered in the builder (seconds). */
export const FLOW_RESTS = [10, 15, 20, 30] as const;

/**
 * Cat–cow is filed under mobility in the gym library, but both ready-made yoga
 * flows open with it, so custom flows may use it too.
 */
const FLOW_EXTRA_POSES = ["cat-cow"];

/** True for a pose a custom flow may use: any yoga pose, plus cat–cow. */
export function isFlowPose(id: string): boolean {
  return EXERCISE_MAP[id]?.group === "yoga" || FLOW_EXTRA_POSES.includes(id);
}

/** Every pose offered in the flow builder, in library order. */
export const YOGA_POSES = EXERCISES.filter((e) => e.group === "yoga" || FLOW_EXTRA_POSES.includes(e.id));

/** Rough length of a flow, matching the ready-made yoga templates (~2 min per pose). */
export function flowMinutes(poseCount: number): number {
  return Math.max(1, Math.round(poseCount * 2));
}

/** Keeps only flow pose ids (yoga poses and cat–cow), in order and without duplicates. */
export function sanitizeFlowPoses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string" || out.includes(value)) continue;
    if (!isFlowPose(value)) continue;
    out.push(value);
    if (out.length >= MAX_FLOW_POSES) break;
  }
  return out;
}

const cleanName = (raw: unknown) => (typeof raw === "string" ? raw.trim().replace(/\s+/g, " ").slice(0, 40) : "");

/** Keeps only well-formed custom flows: named, 1+ flow poses, sensible rest and length. */
export function sanitizeFlows(raw: unknown): CustomFlow[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomFlow[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const f = item as Partial<CustomFlow>;
    const id = typeof f.id === "string" ? f.id.trim().slice(0, 60) : "";
    const name = cleanName(f.name);
    const exercises = sanitizeFlowPoses(f.exercises);
    if (!id || ids.has(id) || name.length < 2 || exercises.length === 0) continue;
    ids.add(id);
    const rest = typeof f.rest === "number" && Number.isFinite(f.rest) ? Math.min(60, Math.max(5, Math.round(f.rest))) : FLOW_REST;
    out.push({
      id,
      name,
      rest,
      minutes: flowMinutes(exercises.length),
      exercises,
      createdAt: typeof f.createdAt === "number" && Number.isFinite(f.createdAt) ? f.createdAt : 0,
    });
    if (out.length >= MAX_FLOWS) break;
  }
  return out;
}

/** Moves a pose one place earlier (dir -1) or later (dir 1); no-op at the ends. */
export function moveFlowPose(poses: string[], index: number, dir: -1 | 1): string[] {
  const to = index + dir;
  if (index < 0 || index >= poses.length || to < 0 || to >= poses.length) return poses;
  const next = [...poses];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Builds the template the session logger starts from a saved custom flow. */
export function flowToTemplate(flow: CustomFlow): SessionTemplate {
  return {
    id: flow.id,
    title: flow.name,
    focus: "Your flow",
    intensity: "Easy",
    minutes: flow.minutes,
    rest: flow.rest,
    exercises: flow.exercises.map((exerciseId) => ({ exerciseId, sets: 1, reps: "" })),
  };
}
