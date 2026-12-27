import type { AppState } from "../types";
import {
  WINTER_ARC_EDITIONS,
  WINTER_ARC_MONTHS,
  arcChallengeKey,
  arcChallengeKeys,
  arcCompleteKey,
  challengesForMonth,
  winterArcCompleteOpen,
  winterArcEditionFor,
  winterArcSeasonStarting,
  winterArcStatus,
  type WinterArcChallenge,
  type WinterArcEdition,
  type WinterArcMonthId,
  type WinterArcStatus,
} from "../data/winterArc";

/**
 * Winter Arc challenge progress for the Today card. Ticks live in
 * `state.arcChallenges` (keyed "season:challenge", with value `true`), so they
 * back up and sync with everything else, and a new season starts unticked.
 */

export interface WinterArcChallengeRow {
  challenge: WinterArcChallenge;
  /** Key saved in `state.arcChallenges`. */
  key: string;
  tried: boolean;
}

export interface WinterArcMonthView {
  id: WinterArcMonthId;
  name: string;
  challenges: WinterArcChallengeRow[];
  tried: number;
  total: number;
  /** Tried share of the month's list, 0–100. */
  pct: number;
  /** Where the month sits in the season being shown: "past", "now", "upcoming"; "off" when not showing a live season. */
  phase: "past" | "now" | "upcoming" | "off";
  /** Length of the month in the shown season, in days. */
  days: number;
}

export interface WinterArcView {
  status: WinterArcStatus;
  /** This season's edition, or the latest edition when this season's list is not in yet. */
  edition: WinterArcEdition | null;
  /** True when `edition` is the latest edition in the data. The card calls the arc live only when this and `status.inSeason` are both true. */
  current: boolean;
  /** True in season but this season's edition has not been added to the data yet. */
  awaitingEdition: boolean;
  months: WinterArcMonthView[];
  /** Tried challenges in the shown edition. */
  tried: number;
  total: number;
  /** Month tab to open on: the month in progress, or November. */
  openMonth: WinterArcMonthId;
  /**
   * True from 18 February to the last day of a live season: the card offers
   * "Mark as complete" for this season's edition.
   */
  canComplete: boolean;
  /** True when this edition's season has been marked as complete. */
  completed: boolean;
}

/** One line of the Profile record: an edition and how the user stands on it. */
export interface WinterArcRecordRow {
  season: string;
  theme: string;
  completed: boolean;
  tried: number;
  total: number;
}

/** Everything the Winter Arc card needs, computed from the saved ticks and a date. */
export function winterArcView(state: Pick<AppState, "arcChallenges">, now: Date = new Date()): WinterArcView {
  const status = winterArcStatus(now);
  const { edition, current } = winterArcEditionFor(status.season.key);
  const saved = state.arcChallenges ?? {};
  // Month lengths follow the edition shown; without any edition, the season
  // the arc is in (or about to open).
  const timeline = edition ? winterArcSeasonStarting(edition.startYear) : status.inSeason ? status.season : status.next;
  const live = current && status.inSeason;

  const months: WinterArcMonthView[] = WINTER_ARC_MONTHS.map((m, index) => {
    const challenges: WinterArcChallengeRow[] = edition
      ? challengesForMonth(edition, m.id).map((challenge) => {
          const key = arcChallengeKey(edition, challenge);
          return { challenge, key, tried: saved[key] === true };
        })
      : [];
    const tried = challenges.filter((c) => c.tried).length;
    const total = challenges.length;
    const phase: WinterArcMonthView["phase"] = live
      ? index < status.monthIndex
        ? "past"
        : index === status.monthIndex
          ? "now"
          : "upcoming"
      : "off";
    return { id: m.id, name: m.name, challenges, tried, total, pct: total ? Math.round((tried / total) * 100) : 0, phase, days: timeline.months[index].days };
  });

  return {
    status,
    edition: edition ?? null,
    current,
    awaitingEdition: status.inSeason && !current,
    months,
    tried: months.reduce((sum, m) => sum + m.tried, 0),
    total: months.reduce((sum, m) => sum + m.total, 0),
    openMonth: live && status.monthIndex >= 0 ? WINTER_ARC_MONTHS[status.monthIndex].id : "november",
    canComplete: live && winterArcCompleteOpen(now),
    completed: edition ? saved[arcCompleteKey(edition.season)] === true : false,
  };
}

/**
 * Marks one edition's season as complete or clears that mark. Only seasons
 * that have an edition in the data are accepted. Challenge ticks are untouched.
 */
export function setArcComplete(saved: Record<string, true>, season: string, complete: boolean): Record<string, true> {
  if (!WINTER_ARC_EDITIONS.some((e) => e.season === season)) return saved;
  const key = arcCompleteKey(season);
  const next = { ...saved };
  if (complete) next[key] = true;
  else delete next[key];
  return next;
}

/**
 * Every edition in the data, newest first, for the Profile record: whether its
 * season was marked complete and how many of its challenges were tried.
 */
export function winterArcRecord(state: Pick<AppState, "arcChallenges">): WinterArcRecordRow[] {
  const saved = state.arcChallenges ?? {};
  return WINTER_ARC_EDITIONS.map((e) => ({
    season: e.season,
    theme: e.theme,
    completed: saved[arcCompleteKey(e.season)] === true,
    tried: e.challenges.filter((c) => saved[arcChallengeKey(e, c)] === true).length,
    total: e.challenges.length,
  })).reverse();
}

/** Toggles one challenge's tick. Unknown keys (not a real challenge in the data) are ignored; a tick is removed by deleting its key. */
export function toggleArcChallenge(saved: Record<string, true>, key: string): Record<string, true> {
  const next = { ...saved };
  if (next[key]) {
    delete next[key];
    return next;
  }
  if (!arcChallengeKeys().includes(key)) return saved;
  next[key] = true;
  return next;
}
