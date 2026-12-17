import type { AppState, Profile } from "../types";
import { macros, waterTarget } from "./calc";
import { STEP_GOAL, stepsForDay } from "./steps";
import {
  WINTER_ARC_MISSIONS,
  WINTER_ARC,
  addArcDays,
  winterArcStatus,
  type WinterArcMissionId,
  type WinterArcStatus,
} from "../data/winterArc";

export interface WinterArcMission {
  id: WinterArcMissionId;
  label: string;
  hint: string;
  unit: string;
  target: number;
  /** Count inside the current arc week, capped at the target. */
  done: number;
  /** 0–100 for the meter. */
  pct: number;
  met: boolean;
}

export interface WinterArcProgress {
  status: WinterArcStatus;
  /** This week's missions (arc week, 7 days from the season start). Empty until the arc opens. */
  missions: WinterArcMission[];
  metThisWeek: number;
  /** 0–100: share of weekly targets kept across every week of the arc so far. */
  rate: number;
  /** Season totals from 1 December (or 1 March) through today. */
  sessions: number;
  proteinDays: number;
  waterDays: number;
  stepDays: number;
}

const emptyCounts = (): Record<WinterArcMissionId, number> => ({ train: 0, protein: 0, water: 0, steps: 0 });

/**
 * Winter Arc progress computed from the logs the app already keeps:
 * sessions from `workouts`, protein from `food`, water from `water`, step-goal
 * days from distance walked ÷ step length. No extra check-ins to remember and
 * nothing new to sync.
 */
export function winterArcProgress(state: AppState, profile: Profile, now: Date = new Date()): WinterArcProgress {
  const status = winterArcStatus(now);
  const season = status.season;
  const missions = WINTER_ARC_MISSIONS.map((m) => ({ ...m, done: 0, pct: 0, met: false }));

  if (!status.inSeason) {
    return { status, missions, metThisWeek: 0, rate: 0, sessions: 0, proteinDays: 0, waterDays: 0, stepDays: 0 };
  }

  const { today } = status;
  const proteinTarget = macros(profile).protein;
  const waterGoal = waterTarget(profile);
  const stepLength = profile.stepLengthCm;

  // Per-day facts for the season up to today, built in one pass over the logs.
  const proteinByDay = new Map<string, number>();
  for (const f of state.food) {
    if (f.date < season.start || f.date > today) continue;
    proteinByDay.set(f.date, (proteinByDay.get(f.date) ?? 0) + (Number(f.protein) || 0));
  }
  const sessionsByDay = new Map<string, number>();
  for (const w of state.workouts) {
    if (w.date < season.start || w.date > today) continue;
    sessionsByDay.set(w.date, (sessionsByDay.get(w.date) ?? 0) + 1);
  }

  const tally = emptyCounts();
  let sessions = 0;
  let proteinDays = 0;
  let waterDays = 0;
  let stepDays = 0;
  let kept = 0;
  let possible = 0;

  const weeksPlayed = Math.min(status.week, Math.ceil(season.totalDays / WINTER_ARC.weekDays));
  for (let week = 1; week <= weeksPlayed; week += 1) {
    const weekStart = addArcDays(season.start, (week - 1) * WINTER_ARC.weekDays);
    const weekEndUncapped = addArcDays(weekStart, WINTER_ARC.weekDays - 1);
    const weekEnd = weekEndUncapped < today ? weekEndUncapped : today;
    const end = weekEnd > season.end ? season.end : weekEnd;

    const counts = emptyCounts();
    for (let key = weekStart; key <= end; key = addArcDays(key, 1)) {
      const protein = proteinByDay.get(key) ?? 0;
      if (protein >= proteinTarget) {
        counts.protein += 1;
        proteinDays += 1;
      }
      const water = state.water[key] ?? 0;
      if (water >= waterGoal) {
        counts.water += 1;
        waterDays += 1;
      }
      if (stepsForDay(state.steps, key, stepLength).count >= STEP_GOAL) {
        counts.steps += 1;
        stepDays += 1;
      }
      const trained = sessionsByDay.get(key) ?? 0;
      counts.train += trained;
      sessions += trained;
    }

    // Every arc week that has started adds the same four targets to the rate;
    // a habit only earns credit up to its target, so one huge week cannot carry a quiet one.
    for (const mission of WINTER_ARC_MISSIONS) {
      const raw = counts[mission.id];
      const credit = Math.min(raw, mission.target);
      kept += credit;
      possible += mission.target;
      tally[mission.id] = raw;
    }
  }

  const missionsOut: WinterArcMission[] = WINTER_ARC_MISSIONS.map((m) => {
    const done = Math.min(tally[m.id], m.target);
    return {
      ...m,
      done,
      pct: Math.round((done / m.target) * 100),
      met: tally[m.id] >= m.target,
    };
  });

  return {
    status,
    missions: missionsOut,
    metThisWeek: missionsOut.filter((m) => m.met).length,
    rate: possible > 0 ? Math.round((kept / possible) * 100) : 0,
    sessions,
    proteinDays,
    waterDays,
    stepDays,
  };
}
