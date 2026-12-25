import type { AppState, ArcPick } from "../types";
import {
  WINTER_ARC_MONTHS,
  arcChallengeKey,
  arcChallengeKeys,
  arcMonthKey,
  arcPickTickKey,
  challengesForMonth,
  sanitizeArcPicks,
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
 * `state.arcChallenges` (keyed "season:challenge", with value `true`), and
 * challenges added from Arc Scout live in `state.arcPicks`, so both back up
 * and sync with everything else, and a new season starts unticked.
 */

export interface WinterArcChallengeRow {
  challenge: WinterArcChallenge;
  /** Key saved in `state.arcChallenges`. */
  key: string;
  tried: boolean;
  /** "edition" for the list that ships with FORM, "scout" for one the user added from Arc Scout. */
  source: "edition" | "scout";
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
  /** True when `edition` is the list for the season in progress. */
  current: boolean;
  /** True in season but this season's edition has not been added to the data yet. */
  awaitingEdition: boolean;
  months: WinterArcMonthView[];
  /** Tried challenges in the shown edition, including Arc Scout picks that were added. */
  tried: number;
  total: number;
  /** Month tab to open on: the month in progress, or November. */
  openMonth: WinterArcMonthId;
}

/** Everything the Winter Arc card needs, computed from the saved ticks, picks and a date. */
export function winterArcView(state: Pick<AppState, "arcChallenges" | "arcPicks">, now: Date = new Date()): WinterArcView {
  const status = winterArcStatus(now);
  const { edition, current } = winterArcEditionFor(status.season.key);
  const saved = state.arcChallenges ?? {};
  const picks = state.arcPicks ?? [];
  // Month lengths follow the edition shown; without any edition, the season
  // the arc is in (or about to open).
  const timeline = edition ? winterArcSeasonStarting(edition.startYear) : status.inSeason ? status.season : status.next;
  const live = current && status.inSeason;

  const months: WinterArcMonthView[] = WINTER_ARC_MONTHS.map((m, index) => {
    const challenges: WinterArcChallengeRow[] = [];
    if (edition) {
      for (const challenge of challengesForMonth(edition, m.id)) {
        const key = arcChallengeKey(edition, challenge);
        challenges.push({ challenge, key, tried: saved[key] === true, source: "edition" });
      }
      const monthKey = arcMonthKey(edition.season, m.id);
      for (const pick of picks) {
        if (pick.monthKey !== monthKey) continue;
        const key = arcPickTickKey(pick);
        challenges.push({
          challenge: { id: `pick:${pick.videoId}`, month: m.id, title: pick.title, channel: pick.channel, videoId: pick.videoId, task: pick.task },
          key,
          tried: saved[key] === true,
          source: "scout",
        });
      }
    }
    const tried = challenges.filter((c) => c.tried).length;
    const total = challenges.length;
    const phase: WinterArcMonthView["phase"] = live
      ? index < status.monthIndex
        ? "past"
        : index === status.monthIndex
          ? "now"
          : "upcoming"
      : "off";
    return {
      id: m.id,
      name: m.name,
      challenges,
      tried,
      total,
      pct: total ? Math.round((tried / total) * 100) : 0,
      phase,
      days: timeline.months[index].days,
    };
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
  };
}

/** True when every key is a real challenge or one of the user's Arc Scout picks. */
function isKnownTick(key: string, picks: ArcPick[]): boolean {
  if (arcChallengeKeys().includes(key)) return true;
  return picks.some((p) => arcPickTickKey(p) === key);
}

/** Toggles one challenge's tick. Unknown keys are ignored; a tick is removed by deleting its key. */
export function toggleArcChallenge(saved: Record<string, true>, key: string, picks: ArcPick[] = []): Record<string, true> {
  const next = { ...saved };
  if (next[key]) {
    delete next[key];
    return next;
  }
  if (!isKnownTick(key, picks)) return saved;
  next[key] = true;
  return next;
}

/** True when this video is already saved in the given edition month. */
export function isPickAdded(picks: ArcPick[], monthKey: string, videoId: string): boolean {
  return picks.some((p) => p.monthKey === monthKey && p.videoId === videoId);
}

/**
 * Adds an Arc Scout pick to a month. Repeats are ignored, and the saved list
 * is cleaned by `sanitizeArcPicks` (which keeps the most recent MAX_ARC_PICKS).
 */
export function addArcPick(picks: ArcPick[], pick: ArcPick): ArcPick[] {
  if (isPickAdded(picks, pick.monthKey, pick.videoId)) return picks;
  return sanitizeArcPicks([...picks, pick]);
}
