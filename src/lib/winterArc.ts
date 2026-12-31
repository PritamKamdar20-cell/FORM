import type { AppState, ArcFeedback, ArcSeasonRecord } from "../types";
import { picksCount, type WinterArcPick, type WinterArcPicks } from "./arcPicks";
import { censorWords, isPositiveFeedback } from "./reviews";
import {
  WINTER_ARC_EDITIONS,
  WINTER_ARC_MONTHS,
  arcChallengeKey,
  arcChallengeKeys,
  arcCompleteKey,
  arcFeedbackLive,
  arcPickKey,
  arcSeasonKeyOk,
  challengesForMonth,
  sanitizeArcFeedback,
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
  /** What the user said changed after completing challenges (or the whole arc), oldest first. */
  feedback: ArcFeedback[];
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
  return arcSeasonKeyOk(season);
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
 * Completed / total count for one season from saved ticks. With the season's
 * automatic picks it counts pick slots; otherwise it counts the hand-picked
 * edition's challenges. { done: 0, total: 0 } when the season has neither.
 */
export function arcSeasonTally(
  season: string,
  picks: WinterArcPicks | null | undefined,
  saved: Record<string, true>,
): { done: number; total: number } {
  if (picks && picks.season === season && picksCount(picks) > 0) {
    const { tried, total } = autoTally(season, picks, saved);
    return { done: tried, total };
  }
  const edition = WINTER_ARC_EDITIONS.find((e) => e.season === season);
  if (edition) {
    return {
      done: edition.challenges.filter((c) => saved[arcChallengeKey(edition, c)] === true).length,
      total: edition.challenges.length,
    };
  }
  return { done: 0, total: 0 };
}

/**
 * The record to keep for a season: its counts and whether it was marked
 * complete (plus whether its list came from automatic YouTube picks, so the
 * record can be shown by its season label without the picks). Null when the
 * season has no list yet.
 */
export function arcRecordFor(
  season: string,
  picks: WinterArcPicks | null | undefined,
  saved: Record<string, true>,
): ArcSeasonRecord | null {
  const auto = !!picks && picks.season === season && picksCount(picks) > 0;
  const { done, total } = arcSeasonTally(season, picks, saved);
  if (total <= 0) return null;
  return { done, total, complete: saved[arcCompleteKey(season)] === true, auto };
}

/**
 * `records` with the season's record stored; the same object when it already
 * matches. Feedback saved on the season's record is always carried over: the
 * counts are rebuilt from ticks, the feedback is not.
 */
export function withArcRecord(
  records: Record<string, ArcSeasonRecord> | undefined,
  season: string,
  record: ArcSeasonRecord | null,
  now: number = Date.now(),
): Record<string, ArcSeasonRecord> {
  const current = records ?? {};
  if (!record) return current;
  const prev = current[season];
  // Feedback is cleared on 31 March after the season: drop the stored list once that day has come, reuse it before.
  const prevFb = prev?.feedback;
  const keptFb = prevFb?.length && arcFeedbackLive(season, now) ? prevFb : undefined;
  const kept: ArcSeasonRecord = keptFb ? { ...record, feedback: keptFb } : record;
  if (prev && prev.done === kept.done && prev.total === kept.total && prev.complete === kept.complete && prev.auto === kept.auto && prev.feedback === kept.feedback) {
    return current;
  }
  return { ...current, [season]: kept };
}

/**
 * `records` with one feedback entry added to the season's record (replacing an
 * earlier entry for the same tick). The season needs a record already — the
 * tick that opens the feedback prompt writes it — so unknown seasons are left
 * alone. The entry is sanitized like everything else loaded from saved data.
 */
export function addArcFeedback(
  records: Record<string, ArcSeasonRecord> | undefined,
  season: string,
  entry: ArcFeedback,
  now: number = Date.now(),
): Record<string, ArcSeasonRecord> {
  const current = records ?? {};
  const prev = current[season];
  if (!prev) return current;
  // Adding also clears feedback once the season's 31 March cutoff has passed.
  const feedback = sanitizeArcFeedback([...(prev.feedback ?? []).filter((f) => f.key !== entry.key), entry], season, now);
  if (feedback.length === 0) {
    if (!prev.feedback?.length) return current;
    // Nothing left to keep (the season's feedback was cleared on 31 March, or the entry was empty): drop the stale list.
    const { feedback: _cleared, ...rest } = prev;
    return { ...current, [season]: rest };
  }
  return { ...current, [season]: { ...prev, feedback } };
}

/**
 * A short label for a feedback entry's tick key: "Whole arc" for the season
 * marker, "February challenge 3" for an automatic pick slot, or the hand-picked
 * slug in sentence case ("Journaling").
 */
export function arcFeedbackLabel(key: string): string {
  const rest = key.includes(":") ? key.slice(key.indexOf(":") + 1) : key;
  if (rest === "arc-complete") return "Whole arc";
  const pick = /^pick-(november|december|january|february)-([1-5])$/.exec(rest);
  if (pick) return `${pick[1][0].toUpperCase()}${pick[1].slice(1)} challenge ${pick[2]}`;
  const words = rest.replace(/-/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Challenge";
}

/** One positive feedback entry shown as a review on the Today Winter Arc card. */
export interface ArcReview {
  /** The tick the feedback was written for. */
  key: string;
  /** Short label for the challenge ("February challenge 3", "Whole arc", "Couch to 5k"). */
  label: string;
  changes: string[];
  /** The note with bad words censored ("f***"), never removed. */
  note: string;
  at: number;
}

/** What the Winter Arc card shows after the arc: the season's positive feedback as reviews. */
export interface ArcReviewBoard {
  season: string;
  /** Positive feedback, newest first, notes censored. */
  reviews: ArcReview[];
  /** Every feedback entry saved for the season, positive or not (none is hidden). */
  saved: number;
}

/**
 * Positive feedback for a season, newest first, with bad words censored and
 * the rest of the note kept. Feedback that is not positive is left out of the
 * reviews but still counted in `saved` and still listed in Profile.
 */
export function arcReviews(feedback: ArcFeedback[] | undefined, season: string, now: number = Date.now()): ArcReview[] {
  return [...(feedback ?? [])]
    .filter((f) => arcFeedbackLive(season, now) && f.at > 0 && isPositiveFeedback(f))
    .reverse()
    .map((f) => ({
      key: f.key,
      label: arcFeedbackLabel(f.key),
      changes: f.changes,
      note: censorWords(f.note),
      at: f.at,
    }));
}

/**
 * The review board for the Today Winter Arc card: the season the card is
 * showing when it has any feedback, otherwise the most recent season that
 * does (so the reviews stay at the place of Winter Arc once the season is
 * over). Null when no season has feedback yet.
 */
export function arcReviewBoard(
  records: Record<string, ArcSeasonRecord> | undefined,
  preferredSeason: string,
  now: number = Date.now(),
): ArcReviewBoard | null {
  const kept = records ?? {};
  // Only seasons whose feedback is still kept count — cleared on 31 March, they are gone.
  const live = (s: string) => (arcFeedbackLive(s, now) ? (kept[s]?.feedback ?? []) : []);
  const seasons = Object.keys(kept)
    .filter((season) => live(season).length > 0)
    .sort((a, b) => b.localeCompare(a));
  if (seasons.length === 0) return null;
  const season = live(preferredSeason).length > 0 ? preferredSeason : seasons[0];
  const feedback = live(season);
  return { season, reviews: arcReviews(feedback, season, now), saved: feedback.length };
}

/**
 * Every season for the Profile record, newest first, labelled by its season
 * key (e.g. "Winter Arc 2026–27"): whether its season was marked complete and
 * how many of its challenges were completed. The record is kept for good in
 * `state.arcRecords`, so a season stays listed with its counts even after its
 * YouTube picks have expired from the server. While a season's picks are at
 * hand (`/api/winter-arc?season=all`) its live pick ticks are counted; without
 * picks the stored record is used, and older seasons with neither fall back to
 * the hand-picked editions in the data.
 */
export function winterArcRecord(
  state: Pick<AppState, "arcChallenges"> & { arcRecords?: Record<string, ArcSeasonRecord> },
  picksList: WinterArcPicks[] | null = null,
  now: number = Date.now(),
): WinterArcRecordRow[] {
  const saved = state.arcChallenges ?? {};
  const kept = state.arcRecords ?? {};
  const docs = new Map<string, WinterArcPicks>();
  for (const p of picksList ?? []) {
    if (p && seasonKeyOk(p.season) && picksCount(p) > 0) docs.set(p.season, p);
  }
  const seasons = new Set<string>([
    ...WINTER_ARC_EDITIONS.map((e) => e.season),
    ...Object.keys(kept),
    ...docs.keys(),
  ]);
  const rows: WinterArcRecordRow[] = [];
  for (const season of seasons) {
    if (!seasonKeyOk(season)) continue;
    const edition = WINTER_ARC_EDITIONS.find((e) => e.season === season);
    const doc = docs.get(season);
    const rec = kept[season];
    const marked = saved[arcCompleteKey(season)] === true;
    // Feedback is kept until 31 March after the season, then cleared; the season's counts stay for good.
    const feedback = arcFeedbackLive(season, now) ? (rec?.feedback ?? []) : [];
    if (doc) {
      const { tried, total } = autoTally(season, doc, saved);
      rows.push({ season, theme: edition?.theme ?? AUTO_ARC_THEME, completed: marked, tried, total, feedback });
    } else if (rec) {
      // The stored record is what the season finished with: it outlives the picks in KV.
      rows.push({
        season,
        theme: !rec.auto && edition ? edition.theme : AUTO_ARC_THEME,
        completed: rec.complete || marked,
        tried: rec.done,
        total: rec.total,
        feedback,
      });
    } else if (edition) {
      rows.push({
        season,
        theme: edition.theme,
        completed: marked,
        tried: edition.challenges.filter((c) => saved[arcChallengeKey(edition, c)] === true).length,
        total: edition.challenges.length,
        feedback,
      });
    }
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
