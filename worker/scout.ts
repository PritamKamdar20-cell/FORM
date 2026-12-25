/**
 * Arc Scout — FORM's "mini AI" for finding Winter Arc challenge videos on
 * YouTube. It is a small, readable ranking recipe, not a language model:
 *
 *   1. Search YouTube for the month's two queries — with the YouTube Data API
 *      v3 when the Worker has a `YOUTUBE_API_KEY` secret, otherwise by reading
 *      YouTube's public search results page.
 *   2. Drop Shorts, clips under 90 seconds, videos older than 15 months,
 *      repeats and anything already on the challenge list.
 *   3. Score what is left: Winter Arc wording, a recognisable challenge topic,
 *      views, freshness and a length you can actually follow along with.
 *   4. Keep one video per channel, take the best few and write a one-line
 *      challenge from the topic the video matched.
 *
 * Everything here is pure except the two fetchers, so the check suite runs the
 * ranking on fixed data and the fetchers against a fake `fetch`.
 */

export const SCOUT_MONTHS = ["november", "december", "january", "february"] as const;
export type ScoutMonth = (typeof SCOUT_MONTHS)[number];

export interface ScoutTopic {
  id: string;
  /** Short name for the topic, used in the reasons list. */
  label: string;
  /** Words that mark a title as this kind of challenge. */
  keywords: string[];
  /** The one-line challenge the topic turns into. */
  task: string;
}

export interface ScoutMonthPlan {
  label: string;
  /** Two searches per scout: each YouTube Data API search costs 100 quota units. */
  queries: string[];
  topics: ScoutTopic[];
}

export const SCOUT_PLANS: Record<ScoutMonth, ScoutMonthPlan> = {
  november: {
    label: "November",
    queries: ["winter arc", "winter arc 90 day plan"],
    topics: [
      {
        id: "winter-arc-rules",
        label: "winter arc rules",
        keywords: ["winter arc", "winter lock", "lock in"],
        task: "Watch, then write your three winter arc rules and non-negotiables.",
      },
      {
        id: "90-days",
        label: "90-day plan",
        keywords: ["90 day", "90-day", "90 days", "90days"],
        task: "Block 30 minutes a day for the next 90 days.",
      },
      {
        id: "reset",
        label: "monthly reset",
        keywords: ["reset", "routine", "plan"],
        task: "Do a November reset: tidy your space, plan your week, set a bedtime.",
      },
    ],
  },
  december: {
    label: "December",
    queries: ["winter arc habits", "winter arc morning routine"],
    topics: [
      {
        id: "early-mornings",
        label: "early mornings",
        keywords: ["5am", "5 am", "6am", "6 am", "morning routine", "early morning"],
        task: "Wake up at 6 AM for seven days straight.",
      },
      {
        id: "no-sugar",
        label: "no sugar",
        keywords: ["no sugar", "quit sugar", "sugar free", "sugar-free", "without sugar", "no-sugar"],
        task: "Skip added sugar — sweets, soda, sugary drinks — for 30 days.",
      },
      {
        id: "dopamine-detox",
        label: "dopamine detox",
        keywords: ["dopamine detox", "dopamine fast", "dopamine"],
        task: "Take a 48-hour dopamine detox: no short-form video, no endless scrolling.",
      },
      {
        id: "habits",
        label: "winter arc habits",
        keywords: ["habits", "winter arc", "discipline"],
        task: "Pick three habits from the video and keep them until the new year.",
      },
    ],
  },
  january: {
    label: "January",
    queries: ["75 soft challenge", "project 50 challenge"],
    topics: [
      {
        id: "75-soft",
        label: "75 Soft",
        keywords: ["75 soft", "75soft"],
        task: "Start 75 Soft: 45 minutes of movement, 3 L of water, 10 pages, no alcohol.",
      },
      {
        id: "project-50",
        label: "Project 50",
        keywords: ["project 50", "project50"],
        task: "Try Project 50: up before 8, no phone for the first hour, an hour of movement.",
      },
      {
        id: "dry-january",
        label: "Dry January",
        keywords: ["dry january", "alcohol", "sober"],
        task: "Go alcohol-free for January.",
      },
      {
        id: "journaling",
        label: "journaling",
        keywords: ["journal", "journaling"],
        task: "Write five minutes every night: one win, one lesson, tomorrow's one job.",
      },
      {
        id: "reading",
        label: "daily reading",
        keywords: ["reading", "read", "books"],
        task: "Read 20 minutes a day — about 10 pages is plenty.",
      },
    ],
  },
  february: {
    label: "February",
    queries: ["couch to 5k", "winter arc february"],
    topics: [
      {
        id: "couch-to-5k",
        label: "Couch to 5K",
        keywords: ["couch to 5k", "c25k", "5k"],
        task: "Start Couch to 5K: three short run-walks a week.",
      },
      {
        id: "sleep",
        label: "8 hours of sleep",
        keywords: ["sleep", "8 hours"],
        task: "Same bedtime every night for two weeks, eight hours in bed.",
      },
      {
        id: "plank",
        label: "plank challenge",
        keywords: ["plank"],
        task: "Plank every day and add 10 seconds whenever it starts to feel easy.",
      },
      {
        id: "steps",
        label: "10,000 steps",
        keywords: ["10,000 steps", "10000 steps", "10k steps", "10,000"],
        task: "Walk 10,000 steps a day for the last 28 days of the arc.",
      },
      {
        id: "digital-detox",
        label: "social media detox",
        keywords: ["social media", "digital detox", "phone", "screen time"],
        task: "Delete the social apps for 30 days — or set a 30-minute daily cap.",
      },
    ],
  },
};

export const SCOUT_LIMITS = {
  /** Videos older than this are not "latest" any more. */
  maxAgeDays: 456,
  /** Shorter than this is a Short or a teaser, not a challenge video. */
  minSeconds: 90,
  defaultLimit: 4,
  maxLimit: 8,
  maxExclude: 40,
} as const;

export interface ScoutVideo {
  videoId: string;
  title: string;
  channel: string;
  views: number;
  /** ISO date/time the video was published, or null when unknown. */
  publishedAt: string | null;
  /** Length in seconds; 0 when unknown. */
  durationSec: number;
}

export interface ScoutPick {
  videoId: string;
  title: string;
  channel: string;
  url: string;
  views: number;
  ageDays: number;
  task: string;
  /** 0–100: the weighted score, normalised so the best possible video is 100. */
  score: number;
  /** Short reasons for the score, best first. */
  why: string[];
  /** The topic id the title matched, or null for a generic Winter Arc pick. */
  topic: string | null;
}

const DAY_MS = 86_400_000;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** Whole-word match that also works for phrases like "75 soft" and "5am". */
export function hasWords(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const before = /^[a-z0-9]/.test(phrase) ? "(?<![a-z0-9])" : "";
  const after = /[a-z0-9]$/.test(phrase) ? "(?![a-z0-9])" : "";
  return new RegExp(`${before}${escaped}${after}`, "i").test(text);
}

function viewsLabel(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(views >= 10_000_000 ? 0 : 1)}M`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K`;
  return String(views);
}

function ageLabel(days: number): string {
  if (days <= 1) return "published today";
  if (days < 14) return `${days} days old`;
  if (days < 60) return `${Math.round(days / 7)} weeks old`;
  return `${Math.round(days / 30.44)} months old`;
}

const ARC_WORDS = ["winter arc", "winter lock", "lock in"];

/** Ranks one video, or returns null when it should not be picked at all. */
export function scoreScoutVideo(
  video: ScoutVideo,
  plan: ScoutMonthPlan,
  now: Date,
  exclude: Iterable<string> = [],
): ScoutPick | null {
  const videoId = video.videoId.trim();
  if (!VIDEO_ID.test(videoId)) return null;
  for (const id of exclude) if (id === videoId) return null;

  const title = video.title.replace(/\s+/g, " ").trim();
  if (title.length < 12) return null;
  if (/#shorts?\b/i.test(title)) return null;
  if (video.durationSec > 0 && video.durationSec < SCOUT_LIMITS.minSeconds) return null;

  const published = video.publishedAt ? Date.parse(video.publishedAt) : Number.NaN;
  if (!Number.isFinite(published)) return null;
  const ageDays = Math.max(0, Math.floor((now.getTime() - published) / DAY_MS));
  if (ageDays > SCOUT_LIMITS.maxAgeDays) return null;

  const lower = title.toLowerCase();
  const why: string[] = [];
  let raw = 0;

  // Winter Arc wording: the season's own videos come first.
  const arc = ARC_WORDS.some((w) => hasWords(lower, w));
  if (arc) {
    raw += 35;
    why.push("Winter Arc video");
  }

  // A recognisable challenge topic: this also decides the one-line task.
  const topic = plan.topics.find((t) => t.keywords.some((k) => hasWords(lower, k))) ?? null;
  if (topic) {
    raw += 25;
    why.push(`matches “${topic.label}”`);
  } else if (!arc) {
    // Neither Winter Arc wording nor a known challenge: probably not a challenge.
    raw -= 20;
  }

  // Views, on a log scale: 1K ≈ 15, 100K ≈ 25, 1M+ ≈ 30.
  const views = Math.max(0, Math.round(Number.isFinite(video.views) ? video.views : 0));
  if (views > 0) {
    raw += Math.min(32, Math.log10(views + 1) * 5);
    why.push(`${viewsLabel(views)} views`);
  }

  // Freshness: full marks this month, fading to zero at the age limit.
  raw += Math.max(0, 1 - ageDays / SCOUT_LIMITS.maxAgeDays) * 18;
  why.push(ageLabel(ageDays));

  // Length: long enough to teach something, short enough to finish.
  const seconds = Math.max(0, Math.round(Number.isFinite(video.durationSec) ? video.durationSec : 0));
  if (seconds >= 120 && seconds <= 1500) raw += 8;
  else if (seconds > 1500 && seconds <= 3600) raw += 5;
  else if (seconds >= 60) raw += 2;
  else if (seconds > 3600) raw -= 4;

  // Speeches, compilations and podcasts rarely hand you a plan.
  if (["motivational speech", "speeches", "compilation", "podcast", "interview"].some((w) => hasWords(lower, w))) raw -= 8;

  const best = 35 + 25 + 32 + 18 + 8;
  const score = Math.max(0, Math.min(100, Math.round((raw / best) * 100)));

  return {
    videoId,
    title,
    channel: String(video.channel ?? "").replace(/\s+/g, " ").trim().slice(0, 80),
    url: `https://www.youtube.com/watch?v=${videoId}`,
    views,
    ageDays,
    task: topic ? topic.task : "Watch, pick one rule from it and run it for a week.",
    score,
    why: why.slice(0, 4),
    topic: topic?.id ?? null,
  };
}

/** Ranks candidate videos for one month: best score first, one pick per channel. */
export function scoutPicks(
  videos: ScoutVideo[],
  opts: { month: ScoutMonth; now: Date; exclude?: string[]; limit?: number },
): ScoutPick[] {
  const plan = SCOUT_PLANS[opts.month];
  const limit = Math.min(SCOUT_LIMITS.maxLimit, Math.max(1, Math.floor(opts.limit ?? SCOUT_LIMITS.defaultLimit)));
  const seenVideos = new Set<string>();
  const scored: ScoutPick[] = [];
  for (const video of videos) {
    const pick = scoreScoutVideo(video, plan, opts.now, opts.exclude ?? []);
    if (!pick || seenVideos.has(pick.videoId)) continue;
    seenVideos.add(pick.videoId);
    scored.push(pick);
  }
  scored.sort((a, b) => b.score - a.score || b.views - a.views || a.title.localeCompare(b.title));
  const picks: ScoutPick[] = [];
  const seenChannels = new Set<string>();
  for (const pick of scored) {
    const channel = pick.channel.toLowerCase();
    if (channel && seenChannels.has(channel)) continue;
    if (channel) seenChannels.add(channel);
    picks.push(pick);
    if (picks.length >= limit) break;
  }
  return picks;
}

// ---------------------------------------------------------------------------
// Reading YouTube
// ---------------------------------------------------------------------------

export type ScoutSource = "youtube-api" | "youtube-search";

export type ScoutOutcome =
  | { ok: true; picks: ScoutPick[]; source: ScoutSource; queries: string[] }
  | { ok: false; reason: "unreachable" };

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/** "PT15M46S" / "PT1H2M3S" → seconds. */
export function parseIsoDuration(value: string): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i.exec(value.trim());
  if (!m) return 0;
  return Math.round(Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0));
}

/** "15:46" / "1:02:18" → seconds. */
export function parseClock(value: string): number {
  const parts = value.trim().split(":").map(Number);
  if (parts.length === 0 || parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

/** "1,365,169 views" / "1.3M views" / "No views" → 1365169 / 1300000 / 0. */
export function parseViewCount(value: string): number {
  const m = /([\d.,]+)\s*([KMB])?/i.exec(value.replace(/\u00a0/g, " "));
  if (!m) return 0;
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return 0;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] ?? "").toUpperCase() as "K" | "M" | "B"] ?? 1;
  return Math.round(n * mult);
}

/** "2 months ago" / "3w ago" / "1 day ago" → approximate publish date. */
export function publishedFromAge(text: string, now: Date): string | null {
  const m = /(\d+)\s*(mo|[smhdwy]|second|minute|hour|day|week|month|year)s?\s+ago/i.exec(text);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const days =
    unit === "y" || unit === "year" ? 365 * n
    : unit === "mo" || unit === "month" ? 30.44 * n
    : unit === "w" || unit === "week" ? 7 * n
    : unit === "d" || unit === "day" ? n
    : n / 24;
  return new Date(now.getTime() - days * DAY_MS).toISOString();
}

function publishedAfterIso(now: Date): string {
  return new Date(now.getTime() - SCOUT_LIMITS.maxAgeDays * DAY_MS).toISOString();
}

/** Official path: YouTube Data API v3 (needs the YOUTUBE_API_KEY secret). */
async function searchViaApi(
  queries: string[],
  apiKey: string,
  now: Date,
  fetchImpl: typeof fetch,
): Promise<ScoutVideo[]> {
  const found = new Map<string, { videoId: string; title: string; channel: string; publishedAt: string }>();
  for (const query of queries) {
    const search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "25",
      order: "relevance",
      publishedAfter: publishedAfterIso(now),
      relevanceLanguage: "en",
      q: query,
      key: apiKey,
    });
    const res = await fetchImpl(`https://www.googleapis.com/youtube/v3/search?${search.toString()}`);
    if (!res.ok) throw new Error(`YouTube search failed (${res.status})`);
    const data = (await res.json()) as {
      items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; publishedAt?: string } }[];
    };
    for (const item of data.items ?? []) {
      const id = item.id?.videoId ?? "";
      if (!VIDEO_ID.test(id) || found.has(id)) continue;
      found.set(id, {
        videoId: id,
        title: item.snippet?.title ?? "",
        channel: item.snippet?.channelTitle ?? "",
        publishedAt: item.snippet?.publishedAt ?? "",
      });
    }
  }
  const ids = [...found.keys()].slice(0, 50);
  if (ids.length === 0) return [];
  const details = new URLSearchParams({ part: "contentDetails,statistics", id: ids.join(","), key: apiKey });
  const res = await fetchImpl(`https://www.googleapis.com/youtube/v3/videos?${details.toString()}`);
  if (!res.ok) throw new Error(`YouTube videos failed (${res.status})`);
  const data = (await res.json()) as {
    items?: { id?: string; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[];
  };
  const stats = new Map<string, { seconds: number; views: number }>();
  for (const item of data.items ?? []) {
    if (!item.id) continue;
    stats.set(item.id, {
      seconds: parseIsoDuration(item.contentDetails?.duration ?? ""),
      views: Number(item.statistics?.viewCount ?? 0) || 0,
    });
  }
  return [...found.values()].map((v) => ({
    ...v,
    durationSec: stats.get(v.videoId)?.seconds ?? 0,
    views: stats.get(v.videoId)?.views ?? 0,
  }));
}

interface YtText {
  simpleText?: string;
  runs?: { text?: string }[];
}

function ytText(value: YtText | undefined): string {
  if (!value) return "";
  if (typeof value.simpleText === "string") return value.simpleText;
  return (value.runs ?? []).map((r) => r.text ?? "").join("");
}

/** Reads the public YouTube results page — no API key, but only as stable as the page markup. */
export function parseSearchPage(html: string, now: Date): ScoutVideo[] {
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) return [];
  const body = html.slice(start + marker.length);
  const end = body.indexOf("};</script>");
  if (end < 0) return [];
  let data: unknown;
  try {
    data = JSON.parse(`${body.slice(0, end + 1)}`);
  } catch {
    return [];
  }
  const out: ScoutVideo[] = [];
  const seen = new Set<string>();
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const renderer = record.videoRenderer as Record<string, unknown> | undefined;
    if (renderer && typeof renderer === "object") {
      const videoId = typeof renderer.videoId === "string" ? renderer.videoId : "";
      const title = ytText(renderer.title as YtText | undefined);
      const published = publishedFromAge(ytText(renderer.publishedTimeText as YtText | undefined), now);
      if (VIDEO_ID.test(videoId) && !seen.has(videoId) && published) {
        seen.add(videoId);
        out.push({
          videoId,
          title,
          channel: ytText(renderer.ownerText as YtText | undefined),
          views: parseViewCount(ytText(renderer.viewCountText as YtText | undefined)),
          publishedAt: published,
          durationSec: parseClock(ytText(renderer.lengthText as YtText | undefined)),
        });
      }
    }
    for (const value of Object.values(record)) visit(value);
  };
  visit(data);
  return out;
}

async function searchViaPage(queries: string[], now: Date, fetchImpl: typeof fetch): Promise<ScoutVideo[]> {
  const out: ScoutVideo[] = [];
  for (const query of queries) {
    // sp=EgIQAQ%3D%3D filters the results to videos only (no channels or playlists).
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D&hl=en&gl=US`;
    const res = await fetchImpl(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
    if (!res.ok) throw new Error(`YouTube search page failed (${res.status})`);
    out.push(...parseSearchPage(await res.text(), now));
  }
  return out;
}

/**
 * Finds fresh picks for one month. Tries the YouTube Data API when an API key
 * is available, then YouTube's public results page; returns `unreachable`
 * only when both fail.
 */
export async function scoutYouTube(opts: {
  month: ScoutMonth;
  now: Date;
  exclude?: string[];
  limit?: number;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<ScoutOutcome> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const plan = SCOUT_PLANS[opts.month];
  const rank = (videos: ScoutVideo[]) => scoutPicks(videos, { month: opts.month, now: opts.now, exclude: opts.exclude, limit: opts.limit });

  let answered: { picks: ScoutPick[]; source: ScoutSource } | null = null;
  if (opts.apiKey) {
    try {
      const videos = await searchViaApi(plan.queries, opts.apiKey, opts.now, fetchImpl);
      answered = { picks: rank(videos), source: "youtube-api" };
      if (answered.picks.length > 0) return { ok: true, ...answered, queries: plan.queries };
    } catch {
      // Quota used up, key rejected or the network blinked: try the public page next.
    }
  }
  try {
    const videos = await searchViaPage(plan.queries, opts.now, fetchImpl);
    const picks = rank(videos);
    if (picks.length > 0 || !answered) answered = { picks, source: "youtube-search" };
    return { ok: true, ...answered, queries: plan.queries };
  } catch {
    if (answered) return { ok: true, ...answered, queries: plan.queries };
    return { ok: false, reason: "unreachable" };
  }
}
