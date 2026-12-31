import type { TrainingDivision, WorkoutSession } from "../types";
import { EXERCISE_MAP } from "../data/exercises";
import { isFlowPose } from "../data/flows";

/**
 * Whether a finished session belongs to Yoga's history instead of the gym's.
 * Flows, custom flows and sessions started from a pose are marked
 * `division: "yoga"` when they start, and a marked session goes by its mark.
 *
 * Sessions saved before that mark are recognised by their moves: every move
 * still in the library has to be a yoga pose (or cat–cow), and there has to
 * be at least one of them. A move that is no longer in the library — the pose
 * from an old custom flow, say — is skipped rather than counted against the
 * session, so an old custom-flow session still lands in Yoga's history.
 */
export function isYogaSession(
  session: Pick<WorkoutSession, "exercises"> & { division?: TrainingDivision },
): boolean {
  if (session.division) return session.division === "yoga";
  let poses = 0;
  for (const move of session.exercises) {
    if (isFlowPose(move.exerciseId)) poses += 1;
    else if (EXERCISE_MAP[move.exerciseId]) return false;
  }
  return poses > 0;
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
