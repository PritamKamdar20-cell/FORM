import type { AppState } from "../types";
import { picksCount, type WinterArcPick, type WinterArcPicks } from "./arcPicks";
import {
  WINTER_ARC_EDITIONS,
  WINTER_ARC_MONTHS,
  arcChallengeKey,
  arcChallengeKeys,
  arcCompleteKey,
  arcPickKey,
  challengesForMonth,
  isArcPickTickKey,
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
 *
 * When the Worker has picked this season's challenges from YouTube (see
 * `src/lib/arcPicks.ts`), those picks replace the hand-picked edition and
 * build up month by month: November shows the 5 November picks, December the
 * same 5 plus 5 new ones (10), January 15 and February 20. Without picks the
 * hand-picked edition in `src/data/winterArc.ts` is shown instead.
 */

/** Headline for the automatic YouTube edition (the hand-picked editions have their own theme). */
export const AUTO_ARC_THEME = "Fresh from YouTube, five every month";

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
  /** True for a month that has not started yet in the live season: its challenges are hidden ("locked") until its 1st. */
  locked: boolean;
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
  /** True when the shown edition was built from automatic YouTube picks (`/api/winter-arc`). */
  auto: boolean;
}

/** One line of the Profile record: an edition and how the user stands on it. */
export interface WinterArcRecordRow {
  season: string;
  theme: string;
  completed: boolean;
  tried: number;
  total: number;
}

/** The automatic season's challenges: every pick, in season order (November first), with its 1–5 slot in its month. */
function autoChallenges(picks: WinterArcPicks): WinterArcChallenge[] {
  const out: WinterArcChallenge[] = [];
  for (const m of WINTER_ARC_MONTHS) {
    (picks.months[m.id] ?? []).forEach((p, index) => {
      if (index >= 5) return;
      out.push({
        id: `pick-${m.id}-${index + 1}`,
        month: m.id,
        title: p.title,
        channel: p.channel,
        videoId: p.videoId,
        task: p.task,
        topicLabel: p.topicLabel,
        slot: index + 1,
      });
    });
  }
  return out;
}

/** Builds this season's edition from YouTube picks, or null when there are none for the season in progress. */
function autoEditionFor(picks: WinterArcPicks | null | undefined, status: WinterArcStatus): WinterArcEdition | null {
  if (!picks || picks.season !== status.season.key || picksCount(picks) === 0) return null;
  const challenges = autoChallenges(picks);
  if (challenges.length === 0) return null;
  let latest = "";
  for (const m of WINTER_ARC_MONTHS) {
    for (const p of picks.months[m.id] ?? []) if (p.pickedAt > latest) latest = p.pickedAt;
  }
  const { season } = status;
  return {
    season: season.key,
    startYear: season.startYear,
    endYear: season.endYear,
    theme: AUTO_ARC_THEME,
    trend: `Five new challenges on new topics are picked in the 15 days before each month — 5 in November, 10 in December, 15 in January, 20 in February — from videos uploaded at most 15 days earlier. Upcoming months stay locked until they start.`,
    refreshed: latest.slice(0, 10),
    challenges,
  };
}

/** "2026–27" style key check for seasons coming from the picks document. */
function seasonKeyOk(season: string): boolean {
  return /^\d{4}–\d{2}$/.test(season);
}

/**
 * Everything the Winter Arc card needs, computed from the saved ticks, a date
 * and optionally this season's automatic picks. Without picks (or for a season
 * with none yet) it behaves exactly as before: the hand-picked edition.
 */
export function winterArcView(
  state: Pick<AppState, "arcChallenges">,
  now: Date = new Date(),
  picks: WinterArcPicks | null = null,
): WinterArcView {
  const status = winterArcStatus(now);
  const saved = state.arcChallenges ?? {};
  const autoEdition = autoEditionFor(picks, status);
  const { edition: staticEdition, current: staticCurrent } = winterArcEditionFor(status.season.key);
  const edition = autoEdition ?? staticEdition ?? null;
  const isAuto = autoEdition !== null;
  const current = isAuto ? true : staticCurrent;
  // Month lengths follow the edition shown; without any edition, the season
  // the arc is in (or about to open).
  const timeline = edition ? winterArcSeasonStarting(edition.startYear) : status.inSeason ? status.season : status.next;
  const live = current && status.inSeason;

  // Automatic picks build up: each month lists everything added up to it.
  const autoRows: WinterArcChallenge[][] = [];
  if (autoEdition && picks) {
    let sofar: WinterArcChallenge[] = [];
    for (const m of WINTER_ARC_MONTHS) {
      sofar = [...sofar, ...challengesForMonth(autoEdition, m.id)];
      autoRows.push(sofar);
    }
  }

  const months: WinterArcMonthView[] = WINTER_ARC_MONTHS.map((m, index) => {
    // Upcoming months are locked: nothing from them is shown until the month starts.
    const locked = live && index > status.monthIndex;
    const list: WinterArcChallenge[] = locked
      ? []
      : isAuto
        ? autoRows[index] ?? []
        : edition
          ? challengesForMonth(edition, m.id)
          : [];
    const challenges: WinterArcChallengeRow[] = edition && !locked
      ? list.map((challenge) => {
          const key = challenge.slot ? arcPickKey(edition.season, challenge.month, challenge.slot) : arcChallengeKey(edition, challenge);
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
    return { id: m.id, name: m.name, challenges, tried, total, pct: total ? Math.round((tried / total) * 100) : 0, phase, locked, days: timeline.months[index].days };
  });

  // Automatic picks repeat earlier months inside later tabs, so the season
  // totals come from the latest unlocked month, not the sum of all tabs.
  const counted = isAuto ? months.filter((m) => !m.locked && m.total > 0).at(-1) : undefined;

  return {
    status,
    edition: edition ?? null,
    current,
    awaitingEdition: status.inSeason && !current,
    months,
    tried: counted ? counted.tried : months.reduce((sum, m) => sum + m.tried, 0),
    total: counted ? counted.total : months.reduce((sum, m) => sum + m.total, 0),
    openMonth: live && status.monthIndex >= 0 ? WINTER_ARC_MONTHS[status.monthIndex].id : "november",
    canComplete: live && winterArcCompleteOpen(now),
    completed: edition ? saved[arcCompleteKey(edition.season)] === true : false,
    auto: isAuto,
  };
}

/**
 * Marks one season as complete or clears that mark. Accepted for seasons that
 * have a hand-picked edition in the data, or an automatic YouTube edition when
 * its picks are passed in. Challenge ticks are untouched.
 */
export function setArcComplete(
  saved: Record<string, true>,
  season: string,
  complete: boolean,
  picksList: WinterArcPicks[] | WinterArcPicks | null = null,
): Record<string, true> {
  const list = Array.isArray(picksList) ? picksList : picksList ? [picksList] : [];
  const known =
    WINTER_ARC_EDITIONS.some((e) => e.season === season) ||
    (seasonKeyOk(season) && list.some((p) => p && p.season === season && picksCount(p) > 0));
  if (!known) return saved;
  const key = arcCompleteKey(season);
  const next = { ...saved };
  if (complete) next[key] = true;
  else delete next[key];
  return next;
}

/** Tried / total for one automatic season's picks, read from its saved pick ticks. */
function autoTally(season: string, picks: WinterArcPicks, saved: Record<string, true>): { tried: number; total: number } {
  let tried = 0;
  let total = 0;
  for (const m of WINTER_ARC_MONTHS) {
    ((picks.months[m.id] ?? []) as WinterArcPick[]).slice(0, 5).forEach((_, index) => {
      total += 1;
      if (saved[arcPickKey(season, m.id, index + 1)] === true) tried += 1;
    });
  }
  return { tried, total };
}

/**
 * Every season for the Profile record, newest first: whether its season was
 * marked complete and how many of its challenges were tried. Seasons with
 * automatic YouTube picks (passed in from `/api/winter-arc?season=all`) count
 * their pick ticks; the rest use the hand-picked editions in the data.
 */
export function winterArcRecord(
  state: Pick<AppState, "arcChallenges">,
  picksList: WinterArcPicks[] | null = null,
): WinterArcRecordRow[] {
  const saved = state.arcChallenges ?? {};
  const docs = new Map<string, WinterArcPicks>();
  for (const p of picksList ?? []) {
    if (p && seasonKeyOk(p.season) && picksCount(p) > 0) docs.set(p.season, p);
  }
  const rows: WinterArcRecordRow[] = WINTER_ARC_EDITIONS.map((e) => {
    const completed = saved[arcCompleteKey(e.season)] === true;
    const auto = docs.get(e.season);
    if (auto) {
      const { tried, total } = autoTally(e.season, auto, saved);
      return { season: e.season, theme: e.theme, completed, tried, total };
    }
    return {
      season: e.season,
      theme: e.theme,
      completed,
      tried: e.challenges.filter((c) => saved[arcChallengeKey(e, c)] === true).length,
      total: e.challenges.length,
    };
  });
  for (const [season, doc] of docs) {
    if (WINTER_ARC_EDITIONS.some((e) => e.season === season)) continue;
    const { tried, total } = autoTally(season, doc, saved);
    rows.push({ season, theme: AUTO_ARC_THEME, completed: saved[arcCompleteKey(season)] === true, tried, total });
  }
  return rows.sort((a, b) => (a.season < b.season ? 1 : a.season > b.season ? -1 : 0));
}

/**
 * Toggles one challenge's tick: a hand-picked challenge ("season:slug") or an
 * automatic YouTube pick ("season:pick-<videoId>"). Unknown keys are ignored;
 * a tick is removed by deleting its key.
 */
export function toggleArcChallenge(saved: Record<string, true>, key: string): Record<string, true> {
  const next = { ...saved };
  if (next[key]) {
    delete next[key];
    return next;
  }
  if (!arcChallengeKeys().includes(key) && !isArcPickTickKey(key)) return saved;
  next[key] = true;
  return next;
}
