import type { TrainingDivision, WorkoutSession } from "../types";
import { isFlowPose } from "../data/flows";

/**
 * Whether a finished session belongs to Yoga's history instead of the gym's.
 * Flows, custom flows and sessions started from a pose are marked
 * `division: "yoga"` when they start. Sessions saved before that mark are
 * recognised by their moves: when every move in one is a yoga pose, it was a
 * yoga session.
 */
export function isYogaSession(
  session: Pick<WorkoutSession, "exercises"> & { division?: TrainingDivision },
): boolean {
  return (
    session.division === "yoga" ||
    (session.exercises.length > 0 && session.exercises.every((e) => isFlowPose(e.exerciseId)))
  );
}

/** Finished sessions, newest first (by start time, then by day). */
export function sortSessions(sessions: WorkoutSession[]): WorkoutSession[] {
  return [...sessions].sort(
    (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0) || b.date.localeCompare(a.date),
  );
}

/**
 * Splits the finished sessions into gym history and yoga history, each newest
 * first. Nothing is dropped: every session lands in exactly one of the two.
 */
export function splitSessionHistory(sessions: WorkoutSession[]): {
  gym: WorkoutSession[];
  yoga: WorkoutSession[];
} {
  const gym: WorkoutSession[] = [];
  const yoga: WorkoutSession[] = [];
  for (const w of sortSessions(sessions)) (isYogaSession(w) ? yoga : gym).push(w);
  return { gym, yoga };
}
