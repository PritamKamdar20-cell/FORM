/**
 * Winter Arc: FORM's cold-season arc. It runs from 1 December to the last day
 * of February (28 or 29 in a leap year) — three months, thirteen weeks — and
 * then closes until the next December. Everything here is pure date logic so
 * the season can be unit-tested with fixed dates.
 */

export type SeasonMonth = 11 | 0 | 1;

export interface WinterArcPhase {
  id: "december" | "january" | "february";
  /** JS month index: December = 11, January = 0, February = 1. */
  month: SeasonMonth;
  name: string;
  /** The month's one-job theme, shown as the card headline. */
  theme: string;
  brief: string;
}

export const WINTER_ARC = {
  id: "winter-arc",
  name: "Winter Arc",
  span: "December – February",
  firstDay: "1 December",
  lastDay: "28 February",
  /** Every habit is scored per arc week (7 days), Sunday night to Sunday night. */
  weekDays: 7,
  totalWeeks: 13,
} as const;

export const WINTER_ARC_PHASES: WinterArcPhase[] = [
  {
    id: "december",
    month: 11,
    name: "December",
    theme: "Lay the track",
    brief:
      "The arc opens with consistency. Train three times a week, keep protein and water honest, walk the goal — and do it again next week.",
  },
  {
    id: "january",
    month: 0,
    name: "January",
    theme: "Add weight",
    brief:
      "January is for progression. Add a little load or a rep to your Winter Arc sessions and hold the food habits through the coldest weeks.",
  },
  {
    id: "february",
    month: 1,
    name: "February",
    theme: "Finish strong",
    brief:
      "The last stretch. Protect the streak, keep the sessions, and finish the arc the way you said you would in December.",
  },
];

/**
 * Winter Arc challenges: real YouTube videos to try during the arc, grouped by
 * the month they suit best. Every link is a public video that YouTube's oEmbed
 * endpoint confirmed exists and allows embedding (checked December 2026).
 * Titles and channels are the video's own, so the card can credit them.
 */
export interface WinterArcChallenge {
  id: string;
  /** Which arc month the challenge belongs to. */
  month: WinterArcPhase["id"];
  title: string;
  channel: string;
  /** 11-character YouTube video id. */
  videoId: string;
  /** One line on what to do in the app after watching. */
  task: string;
}

export const WINTER_ARC_CHALLENGES: WinterArcChallenge[] = [
  {
    id: "lock-in",
    month: "december",
    title: "how to change your life in 90 days | enter your winter arc and *actually* LEVEL UP by 2025",
    channel: "LenaLifts",
    videoId: "jR2JXogiTuw",
    task: "Watch, then pick your three non-negotiables and add the Winter Arc plan.",
  },
  {
    id: "habits",
    month: "december",
    title: "13 Winter Arc Habits That (Silently) Transform Your Life Forever",
    channel: "RelentX",
    videoId: "NQ1ReB-DYts",
    task: "Steal at least two habits for your daily routine and log them for a week.",
  },
  {
    id: "fullbody",
    month: "december",
    title: "20 min TOTAL BEGINNER FULL BODY Workout (No Equipment)",
    channel: "MadFit",
    videoId: "ZeJLIdQenTo",
    task: "Follow along on a rest day or as your first session, then log it in Training.",
  },
  {
    id: "yoga",
    month: "december",
    title: "Day 1 - Ease Into It - 30 Days of Yoga",
    channel: "Yoga With Adriene",
    videoId: "oBu-pQG6sTY",
    task: "Do day 1 on a rest day and tick off each day you show up on the mat.",
  },
  {
    id: "fiveam",
    month: "december",
    title: "THE 5AM CLUB by Robin Sharma – Animated Book Summary",
    channel: "Upgraded Mentality",
    videoId: "Kxvp3eOYphY",
    task: "Watch the summary, then try one early start this week and log the workout after it.",
  },
  {
    id: "squats",
    month: "january",
    title: "10,000 SQUAT Challenge in 30 Days | Joanna Soh",
    channel: "Joanna Soh Official",
    videoId: "g83v1m2P4_g",
    task: "Do day 1 today; add a little load or a rep each week the way January asks.",
  },
  {
    id: "pushups",
    month: "january",
    title: "What Happens To Your Body After 100 Push-Ups a Day For 30 Days",
    channel: "Jeremy Ethier",
    videoId: "euPXf2hqU3s",
    task: "Test your max, then add the push-up challenge to your push day.",
  },
  {
    id: "plank",
    month: "january",
    title: "I did plank for 30 days… here's what happened",
    channel: "Yellow Dude",
    videoId: "lg6sbVg159k",
    task: "Hold a plank after every workout; see what a daily habit did for him and start your own ladder.",
  },
  {
    id: "project50",
    month: "january",
    title: "PROJECT 50 | A 50 DAY LIFESTYLE CHALLENGE | 7 Rules, 50 Days | Project 50 Challenge",
    channel: "Leviza Mur",
    videoId: "yy48oS1JrUA",
    task: "Start the 7 rules on 1 January; 50 days lands inside the arc, so tick it off in February.",
  },
  {
    id: "seventyfive",
    month: "january",
    title: "I COMPLETED 75 HARD.... and it transformed my entire life. (My Full Journey)",
    channel: "Jennifer Madison",
    videoId: "uKlYtkBRzno",
    task: "Borrow the two-workout, gallon-water, reading rhythm for January at a pace you can keep.",
  },
  {
    id: "dopamine",
    month: "january",
    title: "Dopamine Detox Protocol — Reset Your Brain & Motivation | 40Hz Gamma Deep Focus Session (2 Hours)",
    channel: "Hyper Focus",
    videoId: "IE1MYvkFIbY",
    task: "Run the focus session while you work or study, then log one phone-free hour.",
  },
  {
    id: "steps",
    month: "february",
    title: "Do you really need to take 10,000 steps a day? - Shannon Odell",
    channel: "TED-Ed",
    videoId: "eEWa7cpiyD8",
    task: "Watch, then walk your step goal on 4 days this week and log the distance.",
  },
  {
    id: "cold",
    month: "february",
    title: "What Happens To Body After 30 Days Cold Showers (Science Explained)",
    channel: "Jeremy Ethier",
    videoId: "fxICyViHCSw",
    task: "Finish your shower cold for the 30 days left and tick the streak off.",
  },
  {
    id: "sugar",
    month: "february",
    title: "I quit sugar for 30 days",
    channel: "Matt D'Avella",
    videoId: "Ufm0yPA-kWc",
    task: "Try it until the end of the arc and log the meals you replace it with.",
  },
  {
    id: "couch5k",
    month: "february",
    title: "Couch To 5K: Week 1 | Starting Running For The First Time",
    channel: "Global Triathlon Network",
    videoId: "YACmfwcBDnM",
    task: "Start week 1 of Couch to 5K and log the walk-run sessions under Activities.",
  },
  {
    id: "sleep",
    month: "february",
    title: "Do You Really Need 8 Hours of Sleep Every Night? | Body Stuff with Dr. Jen Gunter | TED",
    channel: "TED",
    videoId: "fQUeDdaVoWo",
    task: "Watch, then set a wind-down alarm and aim for 7–9 hours for the rest of the arc.",
  },
  {
    id: "water",
    month: "february",
    title: "I Drank A Gallon Of Water A Day For 365 Days",
    channel: "Joey Saves",
    videoId: "hNO-1CVPvSg",
    task: "Hit your water goal 5 days this week and log it on Today.",
  },
];

/** Watch link for a challenge (opens the YouTube video; no embed runs inside FORM). */
export function challengeUrl(challenge: Pick<WinterArcChallenge, "videoId">): string {
  return `https://www.youtube.com/watch?v=${challenge.videoId}`;
}

/** Search link on YouTube for the challenge, a fallback if a video is ever removed. */
export function challengeSearchUrl(challenge: Pick<WinterArcChallenge, "title" | "channel">): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${challenge.title} ${challenge.channel}`)}`;
}

/** The month the card should lead with for a challenge list: the current arc month. */
export function challengesForMonth(month: WinterArcPhase["id"]): WinterArcChallenge[] {
  return WINTER_ARC_CHALLENGES.filter((c) => c.month === month);
}

/** Weekly missions. Every one is measured from logs the app already keeps. */
export const WINTER_ARC_MISSIONS = [
  { id: "train", label: "Train", hint: "3 sessions a week", unit: "sessions", target: 3 },
  { id: "protein", label: "Hit protein", hint: "5 days a week", unit: "days", target: 5 },
  { id: "water", label: "Hit water", hint: "5 days a week", unit: "days", target: 5 },
  { id: "steps", label: "Walk the goal", hint: "4 days a week (10,000 steps)", unit: "days", target: 4 },
] as const;

export type WinterArcMissionId = (typeof WINTER_ARC_MISSIONS)[number]["id"];

export interface WinterArcMonth {
  id: WinterArcPhase["id"];
  name: string;
  theme: string;
  start: string;
  end: string;
  /** Days in this month (December 31, January 31, February 28 or 29). */
  days: number;
}

export interface WinterArcSeason {
  /** 1 December, YYYY-MM-DD. */
  start: string;
  /** Last day of February, YYYY-MM-DD. */
  end: string;
  /** 90 days, or 91 when February has 29 days. */
  totalDays: number;
  /** e.g. "2026–27". */
  label: string;
  months: WinterArcMonth[];
}

export type WinterArcStatus =
  | {
      inSeason: true;
      season: WinterArcSeason;
      today: string;
      /** 1 on 1 December. */
      day: number;
      daysLeft: number;
      /** Arc week, 1 to 13. */
      week: number;
      totalWeeks: number;
      phase: WinterArcPhase;
      /** 0 December, 1 January, 2 February. */
      monthIndex: number;
      /** 0–1 share of the arc elapsed. */
      progress: number;
    }
  | {
      inSeason: false;
      /** The next arc that will open. */
      season: WinterArcSeason;
      nextStart: string;
      daysToStart: number;
      today: string;
    };

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD. */
export function arcDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function utc(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function keyFromUtc(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** Calendar-safe day arithmetic on YYYY-MM-DD keys. */
export function addArcDays(key: string, n: number): string {
  return keyFromUtc(utc(key) + n * DAY_MS);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function arcDaysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** The arc that starts on 1 December of `startYear` and ends with February. */
export function winterArcSeasonStarting(startYear: number): WinterArcSeason {
  const start = `${startYear}-12-01`;
  const end = `${startYear + 1}-02-${isLeapYear(startYear + 1) ? "29" : "28"}`;
  const months: WinterArcMonth[] = WINTER_ARC_PHASES.map((phase) => {
    const year = phase.month === 11 ? startYear : startYear + 1;
    const lastDay = new Date(Date.UTC(year, phase.month + 1, 0)).getUTCDate();
    return {
      id: phase.id,
      name: phase.name,
      theme: phase.theme,
      start: `${year}-${pad(phase.month + 1)}-01`,
      end: `${year}-${pad(phase.month + 1)}-${pad(lastDay)}`,
      days: lastDay,
    };
  });
  return {
    start,
    end,
    totalDays: arcDaysBetween(start, end) + 1,
    label: `${startYear}–${String(startYear + 1).slice(-2)}`,
    months,
  };
}

/** The arc in progress on `now`, or null from March to November. */
export function winterArcSeason(now: Date = new Date()): WinterArcSeason | null {
  const month = now.getMonth();
  if (month === 11) return winterArcSeasonStarting(now.getFullYear());
  if (month === 0 || month === 1) return winterArcSeasonStarting(now.getFullYear() - 1);
  return null;
}

/** Where `now` sits in the season, or how long until the next arc opens. */
export function winterArcStatus(now: Date = new Date()): WinterArcStatus {
  const today = arcDateKey(now);
  const season = winterArcSeason(now);
  if (!season) {
    const next = winterArcSeasonStarting(now.getFullYear());
    return { inSeason: false, season: next, nextStart: next.start, daysToStart: arcDaysBetween(today, next.start), today };
  }
  const day = arcDaysBetween(season.start, today) + 1;
  const totalWeeks = Math.ceil(season.totalDays / WINTER_ARC.weekDays);
  const week = Math.min(totalWeeks, Math.floor((day - 1) / WINTER_ARC.weekDays) + 1);
  const found = season.months.findIndex((m) => today >= m.start && today <= m.end);
  const monthIndex = found >= 0 ? found : 0;
  return {
    inSeason: true,
    season,
    today,
    day,
    daysLeft: season.totalDays - day,
    week,
    totalWeeks,
    phase: WINTER_ARC_PHASES[monthIndex],
    monthIndex,
    progress: day / season.totalDays,
  };
}

/** Short "1 Dec" style label for a YYYY-MM-DD key. */
export function arcShortDate(key: string): string {
  const [, m, d] = key.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
}
