/**
 * Winter Arc auto-refresh. During the season the Worker asks YouTube for fresh
 * Winter Arc challenge videos and stores them in Workers KV (binding
 * `WINTER_ARC`), so the card's list keeps growing without anyone editing the
 * hand-picked editions:
 *
 *   November: 5 challenges       December: +5 (10 in all)
 *   January:  +5 (15 in all)     February: +5 (20 in all)
 *
 * When each month is picked: in the 15-day preview at the end of the month
 * before it (November's in 17–31 October, December's in 16–30 November,
 * January's in 17–31 December, February's in 17–31 January), from videos
 * uploaded inside that window. A month's picks stay locked (not sent to the
 * app) until the 1st of that month. If a month started without its picks
 * (first deploy mid-season), the next run fills it straight away.
 *
 * Rules for every pick:
 * - 5 challenges per month, each on a different topic, and no topic is reused
 *   in another month (20 topics in all — see ARC_TOPIC_PLANS).
 * - One video per topic and one per channel, never a video already stored.
 * - The video was published at most 15 days before it was picked, is not a
 *   Short or clip (at least 90 seconds) and is not a speech, podcast or
 *   compilation.
 * - The video hands a challenge to the viewer ("try this for 30 days", "join
 *   the challenge", "you should...", or a rules / how-to explainer such as
 *   "75 Soft Challenge Rules Explained"), not a diary of the creator
 *   completing it ("I did 75 Soft for 30 days", results / transformation /
 *   recap titles are turned away).
 * - The title has to match the topic or say "Winter Arc"; the topic decides
 *   the one-line challenge task.
 *
 * A daily cron calls `ensureArcPicks`: off season it does nothing, in season it
 * fills any month up to the month in progress that has fewer than 5 picks, and
 * only then calls YouTube. With the YouTube Data API key (`YOUTUBE_API_KEY`
 * secret) it uses the official API; without one it falls back to YouTube's
 * public results page. Everything except the two fetchers and the KV calls is
 * pure, so the check suite runs on fixed data.
 */
import { WINTER_ARC_MONTHS, winterArcKey, winterArcStatus, type WinterArcMonthId } from "../src/data/winterArc";

export interface ArcTopic {
  id: string;
  label: string;
  /** YouTube search for this topic. */
  query: string;
  /** Words in a video title that show it is about this topic. */
  keywords: string[];
  /** The one-line challenge the topic turns into. */
  task: string;
}

/** Five topics for each month. Every topic belongs to one month only. */
export const ARC_TOPIC_PLANS: Record<WinterArcMonthId, ArcTopic[]> = {
  november: [
    { id: "winter-arc-rules", label: "Winter Arc rules", query: "winter arc challenge", keywords: ["winter arc", "winter lock", "lock in"], task: "Watch, then write your three winter arc rules and non-negotiables." },
    { id: "90-day-plan", label: "90-day plan", query: "90 day challenge", keywords: ["90 day", "90-day", "90 days", "90days", "three months"], task: "Block 30 minutes a day for the next 90 days." },
    { id: "november-reset", label: "November reset", query: "monthly reset challenge", keywords: ["reset", "restart", "fresh start"], task: "Do a November reset: tidy your space, plan your week, set a bedtime." },
    { id: "phone-free-mornings", label: "Phone-free mornings", query: "no phone morning challenge", keywords: ["no phone", "phone in the morning", "without your phone", "first hour"], task: "No phone for the first 30 minutes after waking." },
    { id: "daily-walk", label: "Daily walk", query: "daily walking challenge", keywords: ["walk", "walking", "steps"], task: "Walk 20 minutes outside every day." },
  ],
  december: [
    { id: "early-mornings", label: "Early mornings", query: "5am morning routine challenge", keywords: ["5am", "5 am", "6am", "6 am", "morning routine", "early morning"], task: "Wake up at 6 AM for seven days straight." },
    { id: "no-sugar", label: "No sugar", query: "no sugar challenge 30 days", keywords: ["no sugar", "quit sugar", "sugar free", "sugar-free", "without sugar", "no-sugar"], task: "Skip added sugar — sweets, soda, sugary drinks — for 30 days." },
    { id: "dopamine-detox", label: "Dopamine detox", query: "dopamine detox challenge", keywords: ["dopamine"], task: "Take a 48-hour dopamine detox: no short-form video, no endless scrolling." },
    { id: "winter-habits", label: "Winter habits", query: "build habits discipline challenge", keywords: ["habits", "habit", "discipline"], task: "Pick three habits from the video and keep them until the new year." },
    { id: "workout-streak", label: "Workout streak", query: "30 day workout challenge", keywords: ["workout", "gym", "exercise", "training"], task: "Move for 30 minutes every day this month — home workout, gym or a brisk walk." },
  ],
  january: [
    { id: "75-soft", label: "75 Soft", query: "75 soft challenge rules", keywords: ["75 soft", "75soft"], task: "Start 75 Soft: 45 minutes of movement, 3 L of water, 10 pages, no alcohol." },
    { id: "project-50", label: "Project 50", query: "project 50 challenge", keywords: ["project 50", "project50"], task: "Try Project 50: up before 8, no phone for the first hour, an hour of movement." },
    { id: "dry-january", label: "Dry January", query: "dry january", keywords: ["dry january", "alcohol", "sober"], task: "Go alcohol-free for January." },
    { id: "journaling", label: "Journaling", query: "journaling daily habit", keywords: ["journal"], task: "Write five minutes every night: one win, one lesson, tomorrow's one job." },
    { id: "daily-reading", label: "Daily reading", query: "daily reading habit books", keywords: ["reading", "read every day", "read more", "books"], task: "Read 20 minutes a day — about 10 pages is plenty." },
  ],
  february: [
    { id: "couch-to-5k", label: "Couch to 5K", query: "couch to 5k", keywords: ["couch to 5k", "c25k", "5k"], task: "Start Couch to 5K: three short run-walks a week." },
    { id: "sleep-8-hours", label: "8 hours of sleep", query: "sleep routine 8 hours", keywords: ["sleep", "8 hours", "8-hour"], task: "Same bedtime every night for two weeks, eight hours in bed." },
    { id: "plank-challenge", label: "Plank challenge", query: "plank challenge 30 days", keywords: ["plank"], task: "Plank every day and add 10 seconds whenever it starts to feel easy." },
    { id: "social-media-detox", label: "Social media detox", query: "social media detox 30 days", keywords: ["social media", "digital detox", "screen time", "phone detox"], task: "Delete the social apps for 30 days — or set a 30-minute daily cap." },
    { id: "gratitude", label: "Gratitude journal", query: "gratitude journal practice", keywords: ["gratitude", "grateful", "thankful"], task: "Write three things you're grateful for each night for the rest of the arc." },
  ],
};

export const ARC_PICK_LIMITS = {
  /** Challenges added for each month: November 5, December +5 … February +5. */
  perMonth: 5,
  /** A pick must have been published within this many days of being picked. */
  maxAgeDays: 15,
  /** Anything shorter is a Short or a teaser, not a challenge video. */
  minSeconds: 90,
  /** Search results read per topic. */
  maxResults: 15,
} as const;

export interface ArcVideo {
  videoId: string;
  title: string;
  channel: string;
  views: number;
  /** ISO date/time the video was published, or null when unknown. */
  publishedAt: string | null;
  /** Length in seconds; 0 when unknown. */
  durationSec: number;
}

export interface ArcPick {
  videoId: string;
  title: string;
  channel: string;
  /** Topic id from ARC_TOPIC_PLANS for the month it was added in. */
  topic: string;
  topicLabel: string;
  task: string;
  publishedAt: string;
  pickedAt: string;
  score: number;
}

/** What is stored per season: 5 picks for each month picked so far (locked until that month starts). */
export interface ArcPicksDoc {
  season: string;
  months: Partial<Record<WinterArcMonthId, ArcPick[]>>;
  updatedAt: string;
}

/** Just enough of Workers KV for the picks (keeps the Worker free of Cloudflare-only types). */
export interface ArcKv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  /** Optional (Workers KV has it): lists stored season keys for the Profile record. */
  list?(options?: { prefix?: string; cursor?: string }): Promise<{ keys: { name: string }[]; list_complete?: boolean; cursor?: string }>;
  /** Optional (Workers KV has it): removes a key, e.g. a repick flag that has been handled. */
  delete?(key: string): Promise<void>;
}

export interface ArcEnv {
  WINTER_ARC?: ArcKv;
  YOUTUBE_API_KEY?: string;
}

export const ARC_PICKS_PREFIX = "arc-picks:v2:";
/**
 * Queue for a manual repick of some months, separate from the picks document:
 * `arc-repick:v2:<season>` holds a JSON list such as `["november","december"]`.
 * The next refresh (or the next `GET /api/winter-arc`) replaces exactly those
 * months' videos and clears the key. Picks themselves are never edited by hand.
 */
export const ARC_REPICK_PREFIX = "arc-repick:v2:";
/** Old seasons expire from KV on their own after this long (400 days). */
export const ARC_PICKS_TTL = 60 * 60 * 24 * 400;
export const SEASON_KEY = /^\d{4}–\d{2}$/;
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function arcPicksKey(season: string): string {
  return `${ARC_PICKS_PREFIX}${season}`;
}

export function arcRepickKey(season: string): string {
  return `${ARC_REPICK_PREFIX}${season}`;
}

/**
 * Reads a repick request: `["november","december"]` or
 * `{ "season": "2026–27", "months": ["november","december"] }`. Unknown
 * entries are ignored and the months come back in season order.
 */
export function parseArcRepick(raw: string | null | undefined, season?: string): WinterArcMonthId[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  let list: unknown = data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const record = data as { season?: unknown; months?: unknown };
    if (season !== undefined && record.season !== undefined && record.season !== season) return [];
    list = record.months;
  }
  if (!Array.isArray(list)) return [];
  const wanted = new Set(list.filter((m): m is string => typeof m === "string"));
  return WINTER_ARC_MONTHS.map((m) => m.id as WinterArcMonthId).filter((id) => wanted.has(id));
}

const DAY_MS = 86_400_000;

/** Whole-word match that also works for phrases like "75 soft" and "5am". */
export function hasWords(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const before = /^[a-z0-9]/.test(phrase) ? "(?<![a-z0-9])" : "";
  const after = /[a-z0-9]$/.test(phrase) ? "(?![a-z0-9])" : "";
  return new RegExp(`${before}${escaped}${after}`, "i").test(text);
}

const ARC_WORDS = ["winter arc", "winter lock", "lock in"];
const DISCOURAGED = ["motivational speech", "speeches", "compilation", "podcast", "interview"];

/**
 * The video has to hand a challenge to the viewer: second person ("you",
 * "your", "yourself"), an invitation ("try", "join", "accept", "start",
 * "challenge yourself", "who's in"...) or a rules / how-to explainer that
 * lays the challenge out for the viewer ("75 Soft Challenge Rules Explained",
 * "How to Start Journaling", "step-by-step plan"). A title without any of
 * these is about the creator, not the viewer, and is not picked.
 */
const VIEWER_CUES: RegExp[] = [
  /\b(?:you|your|yours|yourself|yourselves|u|ur)\b/,
  /\b(?:try|join|accept|start|begin|commit|do this|let'?s|lets|who'?s in|who'?s with|your turn|here'?s (?:your|the|a) challenge|new challenge|challenge for)\b/,
  /\b(?:challenge rules|daily rules|rules explained|explained|step[- ]by[- ]step|how to (?:start|begin|do|take)|guide|what to (?:track|do|eat|expect))\b/,
];
/** A title that clearly gives the viewer a challenge to take on (scores higher). */
const CHALLENGE_INVITE: RegExp[] = [
  /\bi (?:challenge|dare) you\b/,
  /\bchallenge yourself\b/,
  /\byour turn\b/,
  /\bwho'?s (?:in|with)\b/,
  /\bjoin (?:me|us|the|this)\b/,
  /\btake (?:on |the |this |my |a )?challenge\b/,
  /\b(?:try|start|do) (?:this|it|the|your|a|my)\b[^.!?]{0,28}\bchallenge\b/,
  /\bchallenge (?:for|to) (?:you|u)\b/,
  /\btry (?:this|it)\b/,
  /\bthis is your sign\b/,
  /\bhere'?s (?:your|a) challenge\b/,
];
/**
 * Videos about the YouTuber completing the challenge themselves: "I did 75
 * Soft for 30 days", "my 30 day results", "transformation", "recap"... They
 * are only accepted when the title explicitly invites the viewer to take the
 * challenge on (CHALLENGE_INVITE); otherwise they are rejected.
 */
const CREATOR_DIARY: RegExp[] = [
  /\bi (?:did|tried|completed|finished|survived|attempted|ran|quit|gave up|started|failed)\b/,
  /\bi(?:'ve|'m| am| have)\b.{0,30}\b(?:doing|done|completed|finished|tried|started|quitting|trying|survived|failed)\b/,
  /\bmy\b.{0,28}\b(?:challenge|journey|experience|results?|transformation|progress|recap|review|update|verdict)\b/,
  /\b(?:results?|transformation|before (?:and|&) after|what happened|i survived|challenge completed|i failed|verdict|recap)\b/,
  /\bday \d+ (?:results?|update|recap)\b/,
];

/**
 * Scores one video for one topic, or returns null when it must not be picked:
 * wrong id, already used, a Short, shorter than 90 seconds, published more
 * than 15 days before `now`, not about this topic or Winter Arc at all, not
 * addressed to the viewer (no "you" / "try" / "join" / rules explainer), or a
 * creator diary ("I did it", results, transformation) without an explicit
 * challenge invite.
 */
export function scoreArcVideo(
  video: ArcVideo,
  topic: ArcTopic,
  now: Date,
  exclude: Iterable<string> = [],
  usedChannels: Iterable<string> = [],
): ArcPick | null {
  const videoId = String(video.videoId ?? "").trim();
  if (!VIDEO_ID.test(videoId)) return null;
  for (const id of exclude) if (id === videoId) return null;

  const title = String(video.title ?? "").replace(/\s+/g, " ").trim();
  if (title.length < 12) return null;
  if (/#shorts?\b/i.test(title)) return null;
  if (video.durationSec > 0 && video.durationSec < ARC_PICK_LIMITS.minSeconds) return null;

  const published = video.publishedAt ? Date.parse(video.publishedAt) : Number.NaN;
  if (!Number.isFinite(published)) return null;
  const ageDays = Math.floor((now.getTime() - published) / DAY_MS);
  if (ageDays > ARC_PICK_LIMITS.maxAgeDays) return null;

  const channel = String(video.channel ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!channel) return null;
  for (const used of usedChannels) if (used === channel.toLowerCase()) return null;

  const lower = title.toLowerCase();
  const onTopic = topic.keywords.some((k) => hasWords(lower, k));
  const arc = ARC_WORDS.some((w) => hasWords(lower, w));
  // Neither the topic nor Winter Arc wording: probably not a challenge video.
  if (!onTopic && !arc) return null;

  // A challenge for the viewer, not a diary of the creator finishing one.
  const viewer = VIEWER_CUES.some((re) => re.test(lower));
  const invite = CHALLENGE_INVITE.some((re) => re.test(lower));
  const diary = CREATOR_DIARY.some((re) => re.test(lower));
  if (!viewer) return null;
  if (diary && !invite) return null;

  let raw = 0;
  if (onTopic) raw += 25;
  if (arc) raw += 20;
  raw += 15;
  if (invite) raw += 10;

  // Views on a log scale: 1K ≈ 15, 100K ≈ 25, 1M+ ≈ 30.
  const views = Math.max(0, Math.round(Number.isFinite(video.views) ? video.views : 0));
  if (views > 0) raw += Math.min(30, Math.log10(views + 1) * 5);

  // Freshness: 25 points on the day it was published, 0 at 15 days old.
  const age = Math.max(0, ageDays);
  raw += Math.max(0, 1 - age / ARC_PICK_LIMITS.maxAgeDays) * 25;

  // Long enough to teach something, short enough to finish.
  const seconds = Math.max(0, Math.round(Number.isFinite(video.durationSec) ? video.durationSec : 0));
  if (seconds >= 120 && seconds <= 1500) raw += 8;
  else if (seconds > 1500 && seconds <= 3600) raw += 5;
  else if (seconds >= 60) raw += 2;
  else if (seconds > 3600) raw -= 4;

  if (DISCOURAGED.some((w) => hasWords(lower, w))) raw -= 8;

  const best = 25 + 20 + 15 + 10 + 30 + 25 + 8;
  const score = Math.max(0, Math.min(100, Math.round((raw / best) * 100)));
  return {
    videoId,
    title: title.slice(0, 140),
    channel,
    topic: topic.id,
    topicLabel: topic.label,
    task: topic.task,
    publishedAt: new Date(published).toISOString(),
    pickedAt: now.toISOString(),
    score,
  };
}

/** The best video for one topic's search results, or null when none qualifies. */
export function pickForTopic(
  videos: ArcVideo[],
  topic: ArcTopic,
  now: Date,
  exclude: Iterable<string> = [],
  usedChannels: Iterable<string> = [],
): ArcPick | null {
  let best: ArcPick | null = null;
  const seen = new Set<string>();
  for (const video of videos) {
    const pick = scoreArcVideo(video, topic, now, exclude, usedChannels);
    if (!pick || seen.has(pick.videoId)) continue;
    seen.add(pick.videoId);
    if (!best || pick.score > best.score) best = pick;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Reading YouTube
// ---------------------------------------------------------------------------

export type ArcPickSource = "youtube-api" | "youtube-search";

export type TopicPickOutcome =
  | { ok: true; pick: ArcPick | null; source: ArcPickSource }
  | { ok: false };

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
  return new Date(now.getTime() - ARC_PICK_LIMITS.maxAgeDays * DAY_MS).toISOString();
}

/** Official path: YouTube Data API v3 (needs the YOUTUBE_API_KEY secret). */
async function searchViaApi(query: string, apiKey: string, now: Date, fetchImpl: typeof fetch): Promise<ArcVideo[]> {
  const search = new URLSearchParams({
    part: "snippet",
    type: "video",
    maxResults: String(ARC_PICK_LIMITS.maxResults),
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
  const found = new Map<string, { videoId: string; title: string; channel: string; publishedAt: string }>();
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
  const ids = [...found.keys()].slice(0, 50);
  if (ids.length === 0) return [];
  const details = new URLSearchParams({ part: "contentDetails,statistics", id: ids.join(","), key: apiKey });
  const res2 = await fetchImpl(`https://www.googleapis.com/youtube/v3/videos?${details.toString()}`);
  if (!res2.ok) throw new Error(`YouTube videos failed (${res2.status})`);
  const data2 = (await res2.json()) as {
    items?: { id?: string; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[];
  };
  const stats = new Map<string, { seconds: number; views: number }>();
  for (const item of data2.items ?? []) {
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
export function parseSearchPage(html: string, now: Date): ArcVideo[] {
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
  const out: ArcVideo[] = [];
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

async function searchViaPage(query: string, now: Date, fetchImpl: typeof fetch): Promise<ArcVideo[]> {
  // sp=EgIQAQ%3D%3D filters the results to videos only (no channels or playlists).
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D&hl=en&gl=US`;
  const res = await fetchImpl(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.9" } });
  if (!res.ok) throw new Error(`YouTube search page failed (${res.status})`);
  return parseSearchPage(await res.text(), now);
}

/**
 * Finds the pick for one topic: YouTube Data API first when a key is set,
 * then the public results page. `ok: false` means YouTube could not be read
 * at all (so a daily retry makes sense); `pick: null` means it answered but
 * had no video new enough and on topic.
 */
export async function fetchTopicPick(opts: {
  topic: ArcTopic;
  now: Date;
  exclude?: Iterable<string>;
  usedChannels?: Iterable<string>;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<TopicPickOutcome> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const exclude = opts.exclude ?? [];
  const usedChannels = opts.usedChannels ?? [];
  if (opts.apiKey) {
    try {
      const videos = await searchViaApi(opts.topic.query, opts.apiKey, opts.now, fetchImpl);
      return { ok: true, pick: pickForTopic(videos, opts.topic, opts.now, exclude, usedChannels), source: "youtube-api" };
    } catch {
      // Quota used up, key rejected or the network blinked: try the public page next.
    }
  }
  try {
    const videos = await searchViaPage(opts.topic.query, opts.now, fetchImpl);
    return { ok: true, pick: pickForTopic(videos, opts.topic, opts.now, exclude, usedChannels), source: "youtube-search" };
  } catch {
    return { ok: false };
  }
}

// ---------------------------------------------------------------------------
// Stored picks (Workers KV)
// ---------------------------------------------------------------------------

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && Number.isFinite(Date.parse(value));
}

/**
 * Keeps only well-formed picks for the season's own months and topics; topic
 * label and task always come from the plan, never from stored text.
 */
export function cleanPicksDoc(raw: unknown, season: string): ArcPicksDoc | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  if (src.season !== season) return null;
  const monthsRaw = src.months && typeof src.months === "object" && !Array.isArray(src.months) ? (src.months as Record<string, unknown>) : {};
  const months: Partial<Record<WinterArcMonthId, ArcPick[]>> = {};
  const seenVideos = new Set<string>();
  const seenTopics = new Set<string>();
  const seenChannels = new Set<string>();
  for (const m of WINTER_ARC_MONTHS) {
    const list = monthsRaw[m.id];
    if (!Array.isArray(list) || list.length === 0) continue;
    const plan = ARC_TOPIC_PLANS[m.id];
    const picks: ArcPick[] = [];
    for (const item of list) {
      if (picks.length >= ARC_PICK_LIMITS.perMonth) break;
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const p = item as Record<string, unknown>;
      const videoId = typeof p.videoId === "string" ? p.videoId : "";
      const topicId = typeof p.topic === "string" ? p.topic : "";
      const topic = plan.find((t) => t.id === topicId);
      const title = typeof p.title === "string" ? p.title.replace(/\s+/g, " ").trim() : "";
      const channel = typeof p.channel === "string" ? p.channel.replace(/\s+/g, " ").trim() : "";
      if (!VIDEO_ID.test(videoId) || !topic || title.length < 1 || title.length > 140 || channel.length < 1 || channel.length > 80) continue;
      if (!isIsoDate(p.publishedAt) || !isIsoDate(p.pickedAt)) continue;
      const score = typeof p.score === "number" && Number.isFinite(p.score) ? Math.max(0, Math.min(100, Math.round(p.score))) : 0;
      const lowerChannel = channel.toLowerCase();
      if (seenVideos.has(videoId) || seenTopics.has(topic.id) || seenChannels.has(lowerChannel)) continue;
      seenVideos.add(videoId);
      seenTopics.add(topic.id);
      seenChannels.add(lowerChannel);
      picks.push({
        videoId,
        title,
        channel,
        topic: topic.id,
        topicLabel: topic.label,
        task: topic.task,
        publishedAt: new Date(Date.parse(p.publishedAt)).toISOString(),
        pickedAt: new Date(Date.parse(p.pickedAt)).toISOString(),
        score,
      });
    }
    if (picks.length > 0) months[m.id] = picks;
  }
  const updatedAt = isIsoDate(src.updatedAt) ? new Date(Date.parse(src.updatedAt)).toISOString() : new Date(0).toISOString();
  return { season, months, updatedAt };
}

/** Whole days in the calendar month `monthIndex` (0 = January) of `year`. */
function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * First moment a month's challenges may be picked: the start of the last 15
 * days of the month before it. November − 17 Oct, December − 16 Nov,
 * January − 17 Dec, February − 17 Jan. Picking that month then uses videos
 * uploaded at most 15 days earlier, i.e. uploaded inside this preview window.
 */
export function arcPreviewStart(seasonStartYear: number, month: WinterArcMonthId): Date {
  const index = WINTER_ARC_MONTHS.findIndex((m) => m.id === month);
  // Calendar month the arc month starts in (0 = January).
  const startMonth = (10 + index) % 12;
  const startYear = seasonStartYear + (10 + index >= 12 ? 1 : 0);
  const prevMonth = (startMonth + 11) % 12;
  const prevYear = startMonth === 0 ? startYear - 1 : startYear;
  const previewDay = daysInMonth(prevYear, prevMonth) - (ARC_PICK_LIMITS.maxAgeDays - 1);
  return new Date(prevYear, prevMonth, previewDay, 0, 0, 0, 0);
}

/**
 * Which month buckets the daily job may top up at `now`: a month enters its
 * 15-day preview at `arcPreviewStart`, and stays fillable after it starts
 * (backfill). October 17–31 belongs to the season opening that November;
 * March–mid-October has nothing to pick.
 */
export function arcPickPlan(now: Date): { season: string; allowed: WinterArcMonthId[] } | null {
  const year = now.getFullYear();
  const month = now.getMonth();
  // Before 17 October there is no preview window open yet for this year's season.
  const startYear = month >= 9 ? year : month <= 1 ? year - 1 : null;
  if (startYear === null) return null;
  const allowed = WINTER_ARC_MONTHS.map((m) => m.id as WinterArcMonthId).filter((id) => now.getTime() >= arcPreviewStart(startYear, id).getTime());
  if (allowed.length === 0) return null;
  return { season: winterArcKey(startYear), allowed };
}

/** Counts as a finished season from 1 March after its February. */
function seasonEnd(season: string): Date | null {
  if (!SEASON_KEY.test(season)) return null;
  const startYear = Number(season.slice(0, 4));
  if (String(winterArcKey(startYear)) !== season) return null;
  return new Date(startYear + 1, 2, 1, 0, 0, 0, 0);
}

/**
 * The month buckets the app may see at `now` — the "lock upcoming month
 * challenges" rule: a month is revealed on its own 1st (1 Nov, 1 Dec, 1 Jan,
 * 1 Feb), never during the preview month before it. A finished season shows
 * all four months; a future season shows none.
 */
export function visibleArcMonths(doc: ArcPicksDoc, now: Date): Partial<Record<WinterArcMonthId, ArcPick[]>> {
  const end = seasonEnd(doc.season);
  if (!end) return {};
  if (now.getTime() >= end.getTime()) return { ...doc.months };
  const startYear = Number(doc.season.slice(0, 4));
  const out: Partial<Record<WinterArcMonthId, ArcPick[]>> = {};
  for (let idx = 0; idx < WINTER_ARC_MONTHS.length; idx += 1) {
    const id = WINTER_ARC_MONTHS[idx].id as WinterArcMonthId;
    const start = idx < 2 ? new Date(startYear, 10 + idx, 1) : new Date(startYear + 1, idx - 2, 1);
    if (now.getTime() >= start.getTime() && doc.months[id]?.length) out[id] = doc.months[id];
  }
  return out;
}

export interface ArcRefreshResult {
  ok: boolean;
  season: string;
  /** Month in progress (null off season or before 1 November). */
  month: WinterArcMonthId | null;
  /** Month whose picks are being previewed for the next month (null when not in a preview window). */
  preview: WinterArcMonthId | null;
  /** Picks added by this run. */
  added: number;
  /** Picks stored for the season after this run. */
  stored: number;
  /** Picks that came from a queued repick (also counted in `added`). */
  repicked: number;
  reason?: "off-season" | "no-store" | "nothing-new";
}

/** Removes a KV key; a KV without `delete` gets an empty list instead. */
async function clearArcKey(kv: ArcKv, key: string): Promise<void> {
  if (typeof kv.delete === "function") await kv.delete(key);
  else await kv.put(key, "[]");
}

/** Reads the season's stored document, starting fresh when it is missing or unreadable. */
async function loadArcDoc(kv: ArcKv, season: string, now: Date): Promise<ArcPicksDoc> {
  const fresh: ArcPicksDoc = { season, months: {}, updatedAt: now.toISOString() };
  try {
    const raw = await kv.get(arcPicksKey(season));
    if (raw) return cleanPicksDoc(JSON.parse(raw), season) ?? fresh;
  } catch {
    // Unreadable entry: start the season's list fresh; it will be overwritten below if picks arrive.
  }
  return fresh;
}

interface ArcRepickRun {
  months: Partial<Record<WinterArcMonthId, ArcPick[]>>;
  /** Picks in the repicked months that are not the video they replace. */
  added: number;
  /** True when YouTube could not be read for at least one topic (retry later). */
  failed: boolean;
}

/**
 * Replaces the picks of `months` (a manual repick) at `now`:
 * - the month keeps its five topics, in plan order, so slot ticks still point at the same topic;
 * - every topic gets the best fresh video right now (at most 15 days old, ≥ 90 s, no Shorts);
 * - videos and channels kept in the other months are excluded, and none of the videos being
 *   replaced is picked again;
 * - if no new video qualifies for a topic, its previous pick stays as a fallback (so a repick
 *   never shrinks a month), unless YouTube could not be read at all.
 */
async function repickMonthsInDoc(
  doc: ArcPicksDoc,
  months: WinterArcMonthId[],
  now: Date,
  apiKey: string | undefined,
  fetchImpl: typeof fetch,
): Promise<ArcRepickRun> {
  const repickSet = new Set<WinterArcMonthId>(months);
  const exclude = new Set<string>();
  const usedChannels = new Set<string>();
  for (const [month, list] of Object.entries(doc.months) as [WinterArcMonthId, ArcPick[] | undefined][]) {
    if (!list) continue;
    for (const p of list) {
      // Other months are kept: their videos and channels stay off limits. A repick also never
      // picks the same video again, but its old channels are free unless a fallback keeps them.
      exclude.add(p.videoId);
      if (!repickSet.has(month)) usedChannels.add(p.channel.toLowerCase());
    }
  }
  const nextMonths: Partial<Record<WinterArcMonthId, ArcPick[]>> = { ...doc.months };
  let added = 0;
  let failed = false;
  for (const month of months) {
    const old = doc.months[month] ?? [];
    const next: ArcPick[] = [];
    for (const topic of ARC_TOPIC_PLANS[month]) {
      const outcome = await fetchTopicPick({ topic, now, exclude, usedChannels, apiKey, fetchImpl });
      let pick: ArcPick | null = null;
      if (!outcome.ok) {
        failed = true;
      } else if (outcome.pick) {
        pick = outcome.pick;
      } else {
        pick = old.find((p) => p.topic === topic.id && !next.some((n) => n.videoId === p.videoId)) ?? null;
      }
      if (!pick) continue;
      next.push(pick);
      exclude.add(pick.videoId);
      usedChannels.add(pick.channel.toLowerCase());
      if (!old.some((p) => p.videoId === pick.videoId)) added += 1;
    }
    if (next.length > 0) nextMonths[month] = next;
    else delete nextMonths[month];
  }
  return { months: nextMonths, added, failed };
}

export interface ArcRepickResult {
  season: string;
  /** Months whose picks were replaced and stored by this call. */
  repicked: WinterArcMonthId[];
  /** New picks stored by this call. */
  added: number;
  /** True when YouTube could not be read or KV could not be written; the request stays queued. */
  failed: boolean;
  /** Months still waiting in the queue afterwards. */
  pending: WinterArcMonthId[];
}

/**
 * Handles a queued repick (`arc-repick:v2:<season>`) for the current season, used by
 * `GET /api/winter-arc` so a repick shows up on the next page load instead of waiting for the
 * daily cron. Only months that are already pickable (their 15-day preview has opened) are
 * repicked; a month listed too early stays in the queue. Returns null when nothing is queued or
 * the season is not the one being picked.
 */
export async function repickArcPicks(
  env: ArcEnv,
  season: string,
  now: Date = new Date(),
  fetchImpl: typeof fetch = fetch,
): Promise<ArcRepickResult | null> {
  const kv = env.WINTER_ARC;
  const plan = arcPickPlan(now);
  if (!kv || !plan || plan.season !== season) return null;
  let queued: WinterArcMonthId[];
  try {
    queued = parseArcRepick(await kv.get(arcRepickKey(season)), season);
  } catch {
    return null;
  }
  const due = queued.filter((m) => plan.allowed.includes(m));
  const later = queued.filter((m) => !plan.allowed.includes(m));
  if (due.length === 0) return null;
  // Claim the request first so two requests do not repick the same months twice.
  try {
    if (later.length > 0) await kv.put(arcRepickKey(season), JSON.stringify(later), { expirationTtl: ARC_PICKS_TTL });
    else await clearArcKey(kv, arcRepickKey(season));
  } catch {
    return null;
  }
  const doc = await loadArcDoc(kv, season, now);
  const run = await repickMonthsInDoc(doc, due, now, env.YOUTUBE_API_KEY?.trim() || undefined, fetchImpl);
  const changed =
    run.added > 0 ||
    due.some((m) => JSON.stringify(run.months[m] ?? []) !== JSON.stringify(doc.months[m] ?? []));
  let stored = true;
  if (changed) {
    const next: ArcPicksDoc = { ...doc, months: run.months, updatedAt: now.toISOString() };
    try {
      await kv.put(arcPicksKey(season), JSON.stringify(next), { expirationTtl: ARC_PICKS_TTL });
    } catch {
      stored = false;
    }
  }
  const retry = !stored || run.failed;
  if (retry) {
    // Put the request back so the next run tries again (picks already stored stay as they are).
    try {
      await kv.put(arcRepickKey(season), JSON.stringify([...due, ...later]), { expirationTtl: ARC_PICKS_TTL });
    } catch {
      // KV is unavailable: nothing else to do here.
    }
  }
  return {
    season,
    repicked: stored ? due : [],
    added: stored ? run.added : 0,
    failed: retry,
    pending: retry ? [...due, ...later] : later,
  };
}

/**
 * The daily job. March–mid-16 October: does nothing. From 17 October (November's preview)
 * through February: first handles a queued repick (`arc-repick:v2:<season>`), then makes sure
 * every month whose preview window has opened — and every later month that already started —
 * has its 5 picks, calling YouTube only for topics that are still missing (never repeating a
 * topic or channel, never a video older than 15 days). The picks for the next month are stored
 * during its preview window but stay locked until that month starts (see `visibleArcMonths`).
 * Stores the document in KV.
 */
export async function ensureArcPicks(env: ArcEnv, now: Date = new Date(), fetchImpl: typeof fetch = fetch): Promise<ArcRefreshResult> {
  const status = winterArcStatus(now);
  const plan = arcPickPlan(now);
  const monthNow = status.inSeason ? (WINTER_ARC_MONTHS[status.monthIndex].id as WinterArcMonthId) : null;
  const preview =
    plan && monthNow
      ? (WINTER_ARC_MONTHS[status.monthIndex + 1]?.id as WinterArcMonthId | undefined) &&
        plan.allowed.includes(WINTER_ARC_MONTHS[status.monthIndex + 1].id as WinterArcMonthId)
        ? (WINTER_ARC_MONTHS[status.monthIndex + 1].id as WinterArcMonthId)
        : null
      : plan && !status.inSeason && plan.allowed.includes("november")
        ? "november"
        : null;
  if (!plan) return { ok: true, season: status.season.key, month: monthNow, preview: null, added: 0, stored: 0, repicked: 0, reason: "off-season" };
  const season = plan.season;
  const kv = env.WINTER_ARC;
  if (!kv) return { ok: false, season, month: monthNow, preview, added: 0, stored: 0, repicked: 0, reason: "no-store" };

  const base = await loadArcDoc(kv, season, now);
  const apiKey = env.YOUTUBE_API_KEY?.trim() || undefined;
  let doc = base;
  let added = 0;
  let repicked = 0;

  // A queued repick (arc-repick:v2:<season>, e.g. ["november","december"]) replaces those
  // months' videos before the top-up below; months outside their preview stay queued.
  try {
    const queued = parseArcRepick(await kv.get(arcRepickKey(season)), season);
    const due = queued.filter((m) => plan.allowed.includes(m));
    const later = queued.filter((m) => !plan.allowed.includes(m));
    if (due.length > 0) {
      const run = await repickMonthsInDoc(doc, due, now, apiKey, fetchImpl);
      const changed =
        run.added > 0 ||
        due.some((m) => JSON.stringify(run.months[m] ?? []) !== JSON.stringify(doc.months[m] ?? []));
      if (changed) doc = { ...doc, months: run.months };
      added += run.added;
      repicked += run.added;
      const leftover = run.failed ? [...due, ...later] : later;
      if (leftover.length > 0) await kv.put(arcRepickKey(season), JSON.stringify(leftover), { expirationTtl: ARC_PICKS_TTL });
      else await clearArcKey(kv, arcRepickKey(season));
    }
  } catch {
    // Unreadable queue or KV error: the daily top-up still runs and the repick retries later.
  }

  let missed = false;
  for (const month of plan.allowed) {
    const topics = ARC_TOPIC_PLANS[month];
    const existing = doc.months[month] ?? [];
    if (existing.length >= ARC_PICK_LIMITS.perMonth) continue;
    const next = [...existing];
    const haveTopics = new Set(next.map((p) => p.topic));
    const exclude = new Set<string>();
    for (const list of Object.values(doc.months)) for (const p of list ?? []) exclude.add(p.videoId);
    const usedChannels = new Set<string>();
    for (const list of Object.values(doc.months)) for (const p of list ?? []) usedChannels.add(p.channel.toLowerCase());
    for (const topic of topics) {
      if (next.length >= ARC_PICK_LIMITS.perMonth) break;
      if (haveTopics.has(topic.id)) continue;
      const outcome = await fetchTopicPick({ topic, now, exclude, usedChannels, apiKey, fetchImpl });
      if (outcome.ok && outcome.pick) {
        next.push(outcome.pick);
        exclude.add(outcome.pick.videoId);
        usedChannels.add(outcome.pick.channel.toLowerCase());
        added += 1;
      } else {
        missed = true;
      }
    }
    if (next.length !== existing.length) doc.months[month] = next;
  }

  const stored = Object.values(doc.months).reduce((n, list) => n + (list?.length ?? 0), 0);
  if (added > 0) {
    doc = { ...doc, updatedAt: now.toISOString() };
    try {
      await kv.put(arcPicksKey(season), JSON.stringify(doc), { expirationTtl: ARC_PICKS_TTL });
    } catch {
      return { ok: false, season, month: monthNow, preview, added: 0, stored: stored - added, repicked: 0, reason: "no-store" };
    }
  }
  return { ok: true, season, month: monthNow, preview, added, stored, repicked, ...(added === 0 && missed ? { reason: "nothing-new" as const } : {}) };
}

/** Reads a season's stored picks for `GET /api/winter-arc`. */
export async function readArcPicks(
  kv: ArcKv | undefined,
  season: string,
): Promise<{ configured: boolean; doc: ArcPicksDoc | null }> {
  if (!kv) return { configured: false, doc: null };
  try {
    const raw = await kv.get(arcPicksKey(season));
    if (!raw) return { configured: true, doc: null };
    return { configured: true, doc: cleanPicksDoc(JSON.parse(raw), season) };
  } catch {
    return { configured: true, doc: null };
  }
}

/**
 * Every stored season's picks (`GET /api/winter-arc?season=all`), for the
 * Profile record. There are at most two seasons in KV at a time (each expires
 * after 400 days); a KV without `list` just answers with none.
 */
export async function readAllArcPicks(kv: ArcKv | undefined): Promise<Record<string, ArcPicksDoc>> {
  const out: Record<string, ArcPicksDoc> = {};
  if (!kv || typeof kv.list !== "function") return out;
  try {
    let cursor: string | undefined;
    for (let page = 0; page < 5; page += 1) {
      const listed = await kv.list({ prefix: ARC_PICKS_PREFIX, ...(cursor ? { cursor } : {}) });
      for (const key of listed.keys ?? []) {
        const season = key.name.startsWith(ARC_PICKS_PREFIX) ? key.name.slice(ARC_PICKS_PREFIX.length) : "";
        if (!SEASON_KEY.test(season)) continue;
        const raw = await kv.get(key.name);
        if (!raw) continue;
        const doc = cleanPicksDoc(JSON.parse(raw), season);
        if (doc && Object.keys(doc.months).length > 0) out[season] = doc;
      }
      if (!listed.list_complete || !listed.cursor) break;
      cursor = listed.cursor;
    }
  } catch {
    // Unreadable list: the record falls back to the hand-picked editions.
  }
  return out;
}
