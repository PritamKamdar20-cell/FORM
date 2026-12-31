/**
 * Winter Arc: FORM's November–February challenge list, built from real YouTube
 * videos. A season runs from 1 November to the last day of February (28, or 29
 * in a leap year) and has its own edition — "2026–27" — with a fresh list for
 * each month, following what YouTube is doing that winter.
 *
 * Every November a new edition is added at the top of `WINTER_ARC_EDITIONS`
 * for that winter (search YouTube for the month's current trend, check each
 * title and channel with YouTube's oEmbed, then add it). Until it exists, the
 * card shows the latest edition and says so. Everything here is plain data and
 * pure date logic so it can be unit-tested with fixed dates.
 */
import type { ArcFeedback, ArcSeasonRecord } from "../types";

/** The four arc months, in season order. `month` is the JS month index. */
export const WINTER_ARC_MONTHS = [
  { id: "november", name: "November", month: 10 },
  { id: "december", name: "December", month: 11 },
  { id: "january", name: "January", month: 0 },
  { id: "february", name: "February", month: 1 },
] as const;

export type WinterArcMonthId = (typeof WINTER_ARC_MONTHS)[number]["id"];

export interface WinterArcChallenge {
  /** Short slug, unique inside its edition. */
  id: string;
  month: WinterArcMonthId;
  /** The video's real YouTube title at the time the edition was put together. */
  title: string;
  /** The channel that published the video. */
  channel: string;
  /** The 11-character YouTube video id. */
  videoId: string;
  /** The real-world thing to do — one line. */
  task: string;
  /** Automatic YouTube picks only: the topic badge shown above the title (e.g. "No sugar"). */
  topicLabel?: string;
  /** Automatic YouTube picks only: the pick's 1–5 slot inside its own month (its saved tick key, so no video id is stored). */
  slot?: number;
}

export interface WinterArcEdition {
  /** Season key, e.g. "2026–27". Also the prefix of this edition's saved ticks. */
  season: string;
  /** Year the season opens (November). */
  startYear: number;
  /** Year the season closes (February). */
  endYear: number;
  /** The trend or slogan this year's list follows, shown as the card headline. */
  theme: string;
  /** A line or two on what this year's list is about. */
  trend: string;
  /** Day the list was last checked against YouTube, "YYYY-MM-DD". */
  refreshed: string;
  challenges: WinterArcChallenge[];
}

export const WINTER_ARC_EDITIONS: WinterArcEdition[] = [
  {
    season: "2026–27",
    startYear: 2026,
    endYear: 2027,
    theme: "Lock in before 2027",
    trend:
      "This winter's arc is about locking in before 2027: winter arc rules, 90-day plans, early mornings, a sugar reset, 75 Soft, Project 50 and Couch to 5K. Every video below is about giving the challenge to you — rules explainers, habit plans and fresh-start challenges — and was uploaded in the two weeks before this list was refreshed on 31 December 2026.",
    refreshed: "2026-12-31",
    challenges: [
      // November — start the arc
      {
        id: "winter-arc-rules",
        month: "november",
        title: "Your Winter Arc Didn't Fail. You Did This First",
        channel: "Habits Frame",
        videoId: "z-5to1LOxxE",
        task: "Watch, then write your three winter arc rules and non-negotiables.",
      },
      {
        id: "90-day-plan",
        month: "november",
        title: "HOW TO TRANSFORM YOUR LIFE IN 90 DAYS | rebrand & enter your best era ✨",
        channel: "Love Your Natural",
        videoId: "bXfMQCG62Fk",
        task: "Block 30 minutes a day for the next 90 days.",
      },
      {
        id: "november-reset",
        month: "november",
        title: "HOW TO RESET YOUR ENTIRE LIFE IN 7 DAYS",
        channel: "New You",
        videoId: "4d_cXur4WCI",
        task: "Do a November reset: tidy your space, plan your week, set a bedtime.",
      },
      {
        id: "phone-free-mornings",
        month: "november",
        title: "Your Phone Is Stealing Your Morning | No Phone for the First Hour",
        channel: "Descipline Before Sunlight",
        videoId: "_lEmddJyhyQ",
        task: "No phone for the first 30 minutes after waking.",
      },
      {
        id: "daily-walk",
        month: "november",
        title: "What Happens When You Walk 30 Minutes Every Day for 30 Days",
        channel: "Towards BetterLife",
        videoId: "jNDS19TvR_A",
        task: "Walk 20 minutes outside every day.",
      },
      // December — habits and discipline
      {
        id: "early-mornings",
        month: "december",
        title: "Why I Wake Up at 5 AM in Winter (And You Should Too) ❄️",
        channel: "Soulful Wisdom",
        videoId: "6xjHscGKU-Y",
        task: "Wake up at 6 AM for seven days straight.",
      },
      {
        id: "no-sugar",
        month: "december",
        title: "What Happens to Your Body After 30 Days Without Sugar?",
        channel: "Bug Explorer",
        videoId: "UGodbcMZ-YQ",
        task: "Skip added sugar — sweets, soda, sugary drinks — for 30 days.",
      },
      {
        id: "dopamine-detox",
        month: "december",
        title: "30 Days of Dopamine Detox - What Actually Happens to Your Brain?",
        channel: "Mentally Strong",
        videoId: "-bl2V39xTas",
        task: "Take a 48-hour dopamine detox: no short-form video, no endless scrolling.",
      },
      {
        id: "winter-habits",
        month: "december",
        title: "10 winter arc habits that (silently) transform your life forever",
        channel: "Will Pedley",
        videoId: "TKgva4GtGq8",
        task: "Pick three habits from the video and keep them until the new year.",
      },
      {
        id: "workout-streak",
        month: "december",
        title: "NEW WORKOUT CHALLENGE - HYROX FIT AT HOME are you in?",
        channel: "growingannanas",
        videoId: "26Q8-ePcqGM",
        task: "Move for 30 minutes every day this month — home workout, gym or a brisk walk.",
      },
      // January — the fresh-start challenges
      {
        id: "75-soft",
        month: "january",
        title: "75 Soft Challenge Rules Explained: The 6 Daily Rules + What to Track",
        channel: "Shredded Systems",
        videoId: "Y1zAxe8NBP8",
        task: "Start 75 Soft: 45 minutes of movement, 3 L of water, 10 pages, no alcohol.",
      },
      {
        id: "project-50",
        month: "january",
        title: "Project 50 Exercise & Diet Rules: A Plan You’ll Actually Keep | Part 3",
        channel: "Mind Architect Life",
        videoId: "q3zhckvEhR0",
        task: "Try Project 50: up before 8, no phone for the first hour, an hour of movement.",
      },
      {
        id: "dry-january",
        month: "january",
        title: "Thinking about dry January? A psychiatrist explains who should try it and how to succeed",
        channel: "KPRC 2 Click2Houston",
        videoId: "GN8EDZPgjlk",
        task: "Go alcohol-free for January.",
      },
      {
        id: "journaling",
        month: "january",
        title: "Before You Start a New Journal, Watch This",
        channel: "Melissa Lambert",
        videoId: "S5jJPdC1_J0",
        task: "Write five minutes every night: one win, one lesson, tomorrow's one job.",
      },
      {
        id: "daily-reading",
        month: "january",
        title: "How to Start Reading Books as a Beginner? | 5 Simple Tips to Build a Reading Habit",
        channel: "Sarmistha Reads",
        videoId: "_hRsXpVzl7E",
        task: "Read 20 minutes a day — about 10 pages is plenty.",
      },
      // February — finish the arc strong
      {
        id: "couch-to-5k",
        month: "february",
        title: "Your First 5K Run: How Fast Should You Start?",
        channel: "Run The Race | Running for Beginners",
        videoId: "pO8rpgMJQpM",
        task: "Start Couch to 5K: three short run-walks a week.",
      },
      {
        id: "sleep-8-hours",
        month: "february",
        title: "Can You Really Fix Your Sleep Schedule in 3 Days?",
        channel: "Ryan O'Donnell",
        videoId: "eAvAF6zI1N4",
        task: "Same bedtime every night for two weeks, eight hours in bed.",
      },
      {
        id: "plank-challenge",
        month: "february",
        title: "What Happens If You Do 1 Min Plank Every Day?",
        channel: "Captain Home Workout",
        videoId: "_74bW3wIFOc",
        task: "Plank every day and add 10 seconds whenever it starts to feel easy.",
      },
      {
        id: "social-media-detox",
        month: "february",
        title: "What Happens to Your Brain When You Stop Using Social Media?",
        channel: "SANQ4",
        videoId: "Dx-SKOsMLsI",
        task: "Delete the social apps for 30 days — or set a 30-minute daily cap.",
      },
      {
        id: "gratitude",
        month: "february",
        title: "The Magic | Day 24 - Your Whole World Will Change! | 28-Day Gratitude Challenge",
        channel: "Priti S | UnleashWithPritii",
        videoId: "MRCooEEU5m0",
        task: "Write three things you're grateful for each night for the rest of the arc.",
      },
    ],
  },
];

/** YouTube ids are exactly 11 URL-safe characters. */
export const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

function utcOf(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Date-only key like "2026-11-01" in local time (same shape as dayKey). */
export function arcDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days from `from` to `to`, both "YYYY-MM-DD" (positive when `to` is later). */
export function arcDaysBetween(from: string, to: string): number {
  return Math.round((utcOf(to) - utcOf(from)) / DAY_MS);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** "2026–27": the season that opens in November of `startYear`. */
export function winterArcKey(startYear: number): string {
  return `${startYear}–${pad((startYear + 1) % 100)}`;
}

export interface WinterArcSeasonMonth {
  id: WinterArcMonthId;
  name: string;
  /** First and last day of the month inside this season, "YYYY-MM-DD". */
  start: string;
  end: string;
  days: number;
}

export interface WinterArcSeason {
  /** "2026–27" — also the prefix of this season's saved ticks. */
  key: string;
  startYear: number;
  endYear: number;
  /** First day, "2026-11-01", and last day, "2027-02-28" (or "…-02-29"). */
  start: string;
  end: string;
  /** 120 days, or 121 when February has 29. */
  totalDays: number;
  months: WinterArcSeasonMonth[];
}

/** The season from 1 November of `startYear` to the last day of February `startYear + 1`. */
export function winterArcSeasonStarting(startYear: number): WinterArcSeason {
  const endYear = startYear + 1;
  const start = `${startYear}-11-01`;
  const end = `${endYear}-02-${isLeapYear(endYear) ? "29" : "28"}`;
  const months: WinterArcSeasonMonth[] = WINTER_ARC_MONTHS.map((m) => {
    const year = m.month >= 10 ? startYear : endYear;
    const first = new Date(Date.UTC(year, m.month, 1));
    const last = new Date(Date.UTC(year, m.month + 1, 0));
    const startKey = `${year}-${pad(m.month + 1)}-01`;
    const endKey = `${year}-${pad(m.month + 1)}-${pad(last.getUTCDate())}`;
    return {
      id: m.id,
      name: m.name,
      start: startKey,
      end: endKey,
      days: Math.round((last.getTime() - first.getTime()) / DAY_MS) + 1,
    };
  });
  return { key: winterArcKey(startYear), startYear, endYear, start, end, totalDays: arcDaysBetween(start, end) + 1, months };
}

export interface WinterArcStatus {
  /** True from 1 November to the last day of February. */
  inSeason: boolean;
  /** In season: this season. Off-season: the season that just ended. */
  season: WinterArcSeason;
  /** In season: this season. Off-season: the season that opens next on 1 November. */
  next: WinterArcSeason;
  /** Today as "YYYY-MM-DD" in local time. */
  today: string;
  /** 1-based day of the season while in season; 0 off-season. */
  day: number;
  /** Days still to go in the season, 0 on the last day and off-season. */
  daysLeft: number;
  /** November = 0 … February = 3 while in season; -1 off-season. */
  monthIndex: number;
  /** Days until 1 November while off-season; 0 in-season. */
  daysToStart: number;
}

/** Where `now` sits in the Winter Arc calendar. Pure local-date logic. */
export function winterArcStatus(now: Date = new Date()): WinterArcStatus {
  const today = arcDateKey(now);
  const year = now.getFullYear();
  const month = now.getMonth();
  const inSeason = month >= 10 || month <= 1;
  if (inSeason) {
    const season = winterArcSeasonStarting(month >= 10 ? year : year - 1);
    const day = arcDaysBetween(season.start, today) + 1;
    return {
      inSeason: true,
      season,
      next: season,
      today,
      day,
      daysLeft: season.totalDays - day,
      monthIndex: month >= 10 ? month - 10 : month + 2,
      daysToStart: 0,
    };
  }
  const season = winterArcSeasonStarting(year - 1);
  const next = winterArcSeasonStarting(year);
  return { inSeason: false, season, next, today, day: 0, daysLeft: 0, monthIndex: -1, daysToStart: arcDaysBetween(today, next.start) };
}

/** The edition for a season key, if it is in the data. */
export function winterArcEdition(seasonKey: string): WinterArcEdition | undefined {
  return WINTER_ARC_EDITIONS.find((e) => e.season === seasonKey);
}

/** The most recent edition in the data. */
export function latestWinterArcEdition(): WinterArcEdition | undefined {
  return WINTER_ARC_EDITIONS[WINTER_ARC_EDITIONS.length - 1];
}

/**
 * The edition to show for a season: this season's own list when it exists,
 * otherwise the latest edition, flagged `current: false` so the card can say
 * a new list is on the way.
 */
export function winterArcEditionFor(seasonKey: string): { edition: WinterArcEdition | undefined; current: boolean } {
  const own = winterArcEdition(seasonKey);
  if (own) return { edition: own, current: true };
  return { edition: latestWinterArcEdition(), current: false };
}

export function challengesForMonth(edition: WinterArcEdition, month: WinterArcMonthId): WinterArcChallenge[] {
  return edition.challenges.filter((c) => c.month === month);
}

/** The YouTube watch link for a challenge. */
export function challengeUrl(challenge: Pick<WinterArcChallenge, "videoId">): string {
  return `https://www.youtube.com/watch?v=${challenge.videoId}`;
}

/** Search link on YouTube for the challenge, a fallback if a video is ever removed. */
export function challengeSearchUrl(challenge: Pick<WinterArcChallenge, "title" | "channel">): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${challenge.title} ${challenge.channel}`)}`;
}

/** Key an edition's tick under, e.g. "2026–27:no-sugar-30", so next winter starts clean. */
export function arcChallengeKey(edition: Pick<WinterArcEdition, "season">, challenge: Pick<WinterArcChallenge, "id">): string {
  return `${edition.season}:${challenge.id}`;
}

/** Every tick key the data knows about. */
export function arcChallengeKeys(): string[] {
  return WINTER_ARC_EDITIONS.flatMap((e) => e.challenges.map((c) => arcChallengeKey(e, c)));
}

/**
 * The "marked as complete" key for a season, stored next to the challenge ticks
 * in `state.arcChallenges` (e.g. "2026–27:arc-complete"). It is a marker, not a
 * challenge, so it never counts toward tried totals.
 */
export function arcCompleteKey(season: string): string {
  return `${season}:arc-complete`;
}

/** Every marker key for the editions in the data. */
export function arcCompleteKeys(): string[] {
  return WINTER_ARC_EDITIONS.map((e) => arcCompleteKey(e.season));
}

/**
 * Day of February from which the card offers "Mark as complete": the 18th, so
 * the option is there for the last days of the season (18–28 February, or
 * 18–29 in a leap year), and gone again on 1 March.
 */
export const WINTER_ARC_COMPLETE_FROM = 18;

/** True from 18 February to the last day of the season (18–28 Feb, or 18–29 in a leap year). */
export function winterArcCompleteOpen(now: Date = new Date()): boolean {
  const status = winterArcStatus(now);
  return status.inSeason && now.getMonth() === 1 && now.getDate() >= WINTER_ARC_COMPLETE_FROM;
}

/**
 * Tick key for a challenge picked automatically from YouTube:
 * "<season>:pick-<month>-<1-5>" (e.g. "2026–27:pick-january-3"). Saved ticks
 * never contain a video id — only that a slot in a month was completed — so
 * the record stays a count of completed challenges.
 */
export function arcPickKey(season: string, month: WinterArcMonthId, slot: number): string {
  return `${season}:pick-${month}-${slot}`;
}

/** True for a saved tick of an automatic YouTube pick: "season:pick-<month>-<1-5>". */
export function isArcPickTickKey(key: string): boolean {
  return /^\d{4}–\d{2}:pick-(?:november|december|january|february)-[1-5]$/.test(key);
}

/** True for a season key like "2026–27" (en dash, the second year follows the first). */
export function arcSeasonKeyOk(season: string): boolean {
  const m = /^(\d{4})–(\d{2})$/.exec(season);
  return !!m && Number(m[2]) === (Number(m[1]) + 1) % 100;
}

/** At most this many seasons are kept in the forever record. */
export const ARC_RECORD_MAX = 60;

/**
 * Quick-pick answers for the feedback asked when a challenge is marked
 * complete: the changes people notice after finishing a Winter Arc challenge.
 * Kept in this fixed list (and copied in worker/index.ts) so saved feedback
 * can be validated and old wording still loads.
 */
export const ARC_FEEDBACK_CHANGES = [
  "More energy",
  "Better sleep",
  "Sharper focus",
  "Better mood",
  "Fitter or stronger",
  "More confident",
  "More disciplined",
  "Less screen time",
] as const;

/** Longest feedback note kept, in characters. */
export const ARC_FEEDBACK_NOTE_MAX = 280;
/** At most this many feedback entries are kept per season. */
export const ARC_FEEDBACK_MAX = 40;

/**
 * When a Winter Arc season's feedback is cleared: 31 March, 00:00 UTC, of the
 * year the season ends. Winter Arc runs November–February, so season "2026–27"
 * ends on the last day of February 2027 and its feedback is kept through the
 * arc and the rest of March, then removed on 31 March — no matter whether it
 * was saved in November or in February. The season's counts stay for good.
 */
export function arcFeedbackExpiry(season: string): number {
  const m = /^(\d{4})–\d{2}$/.exec(season);
  if (!m) return 0;
  return Date.UTC(Number(m[1]) + 1, 2, 31);
}

/** True while a season's feedback is still kept at `now` (before its 31 March 00:00 UTC cutoff). */
export function arcFeedbackLive(season: string, now: number = Date.now()): boolean {
  const end = arcFeedbackExpiry(season);
  return end > 0 && now < end;
}

/** True when `key` is a tick of `season`: its complete marker, an automatic pick slot or a hand-picked slug. */
function arcFeedbackKeyForSeason(key: string, season: string): boolean {
  if (!key.startsWith(`${season}:`)) return false;
  const rest = key.slice(season.length + 1);
  return rest === "arc-complete" || isArcPickTickKey(key) || /^[a-z0-9-]{1,40}$/.test(rest);
}

/**
 * Keeps only well-formed, unexpired feedback for one season: the key must be
 * that season's tick (never a video id), changes must come from
 * `ARC_FEEDBACK_CHANGES`, the note is trimmed to `ARC_FEEDBACK_NOTE_MAX`, and
 * `at` is a whole epoch time. Entries without a change or a note are dropped,
 * a repeated key keeps its latest entry, at most `ARC_FEEDBACK_MAX` are kept,
 * and every entry is removed once the season's feedback is cleared on 31 March
 * (see `arcFeedbackLive`). Entries need the time they were saved (`at`).
 */
export function sanitizeArcFeedback(raw: unknown, season: string, now: number = Date.now()): ArcFeedback[] {
  if (!Array.isArray(raw) || !arcSeasonKeyOk(season) || !arcFeedbackLive(season, now)) return [];
  const out: ArcFeedback[] = [];
  for (const item of raw) {
    if (out.length >= ARC_FEEDBACK_MAX) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    const key = typeof v.key === "string" ? v.key : "";
    if (!arcFeedbackKeyForSeason(key, season)) continue;
    const changes = Array.isArray(v.changes)
      ? [...new Set(v.changes.filter((c): c is string => typeof c === "string" && (ARC_FEEDBACK_CHANGES as readonly string[]).includes(c)))]
      : [];
    const note = typeof v.note === "string" ? v.note.replace(/\s+/g, " ").trim().slice(0, ARC_FEEDBACK_NOTE_MAX).trim() : "";
    if (changes.length === 0 && note === "") continue;
    const at = typeof v.at === "number" && Number.isFinite(v.at) && v.at > 0 ? Math.min(4102444800000, Math.round(v.at)) : 0;
    // An entry needs the time it was saved; a cleared season never gets here.
    if (at === 0) continue;
    const entry: ArcFeedback = { key, changes, note, at };
    const seen = out.findIndex((e) => e.key === key);
    if (seen >= 0) out[seen] = entry;
    else out.push(entry);
  }
  return out;
}

/**
 * Keeps only well-formed Winter Arc records: a season key like "2026–27" and
 * whole-number counts, done never above total, plus optional sanitized
 * feedback about what changed (removed once the season's feedback is cleared on 31 March).
 * Anything else is dropped. Records never hold a video id or a title.
 */
export function sanitizeArcRecords(raw: unknown, now: number = Date.now()): Record<string, ArcSeasonRecord> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, ArcSeasonRecord> = {};
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(400, Math.max(0, Math.trunc(v))) : 0);
  for (const [season, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= ARC_RECORD_MAX) break;
    if (!arcSeasonKeyOk(season) || !value || typeof value !== "object" || Array.isArray(value)) continue;
    const v = value as Record<string, unknown>;
    const total = count(v.total);
    if (total <= 0) continue;
    const feedback = sanitizeArcFeedback(v.feedback, season, now);
    out[season] = feedback.length
      ? { done: Math.min(total, count(v.done)), total, complete: v.complete === true, auto: v.auto === true, feedback }
      : { done: Math.min(total, count(v.done)), total, complete: v.complete === true, auto: v.auto === true };
  }
  return out;
}

/**
 * Keeps only real ticks: keys must be a challenge in the hand-picked data
 * ("season:challenge"), an automatically picked challenge
 * ("season:pick-<month>-<1-5>") or a season's complete marker
 * ("season:arc-complete"), and the value must be `true`. Anything else is dropped.
 */
export function sanitizeArcChallenges(raw: unknown): Record<string, true> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const known = new Set([...arcChallengeKeys(), ...arcCompleteKeys()]);
  const out: Record<string, true> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === true && (known.has(key) || isArcPickTickKey(key))) out[key] = true;
  }
  return out;
}
