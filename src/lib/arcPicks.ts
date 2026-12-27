import { WINTER_ARC_MONTHS, type WinterArcMonthId } from "../data/winterArc";

/**
 * Winter Arc challenges picked automatically from YouTube by the Worker's
 * daily job (`GET /api/winter-arc`). The Worker stores five picks per month in
 * Workers KV (five new topics every month, every video at most 15 days old
 * when picked) and this module fetches and re-checks them for the browser.
 *
 * Everything here fails soft: in local dev, offline, or when the Worker has
 * no KV binding the fetch returns null and the card keeps its hand-picked
 * edition from `src/data/winterArc.ts`.
 */

export interface WinterArcPick {
  videoId: string;
  title: string;
  channel: string;
  topic: string;
  topicLabel: string;
  task: string;
  publishedAt: string;
  pickedAt: string;
  score: number;
}

/** What `/api/winter-arc` returns for one season: 5 picks per month added so far. */
export interface WinterArcPicks {
  season: string;
  months: Partial<Record<WinterArcMonthId, WinterArcPick[]>>;
  updatedAt: string;
}

export interface WinterArcPicksResponse {
  season?: string;
  configured?: boolean;
  month?: WinterArcMonthId | null;
  updatedAt?: string | null;
  months?: unknown;
  seasons?: unknown;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const SEASON = /^\d{4}–\d{2}$/;
/** Same cap as the Worker: 5 challenges per month. */
export const PICKS_PER_MONTH = 5;
const MAX_PICKS = PICKS_PER_MONTH * WINTER_ARC_MONTHS.length;

function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && value.length >= 10 && Number.isFinite(Date.parse(value));
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/**
 * Keeps only well-formed picks for a season's own months: real 11-character
 * video ids, no duplicate video, topic or channel, at most 5 per month. The
 * Worker already cleans what it stores; this protects the page from a broken
 * or unexpected response.
 */
export function sanitizeArcPicks(raw: unknown, season: string): WinterArcPicks | null {
  if (!SEASON.test(season) || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  if (src.season !== season) return null;
  const monthsRaw = src.months && typeof src.months === "object" && !Array.isArray(src.months) ? (src.months as Record<string, unknown>) : {};
  const months: Partial<Record<WinterArcMonthId, WinterArcPick[]>> = {};
  const seenVideos = new Set<string>();
  const seenTopics = new Set<string>();
  const seenChannels = new Set<string>();
  let total = 0;
  for (const m of WINTER_ARC_MONTHS) {
    const list = monthsRaw[m.id];
    if (!Array.isArray(list)) continue;
    const picks: WinterArcPick[] = [];
    for (const item of list) {
      if (picks.length >= PICKS_PER_MONTH || total >= MAX_PICKS) break;
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const p = item as Record<string, unknown>;
      const videoId = typeof p.videoId === "string" ? p.videoId : "";
      const topic = text(p.topic, 40);
      const topicLabel = text(p.topicLabel, 40);
      const title = text(p.title, 140);
      const channel = text(p.channel, 80);
      const task = text(p.task, 200);
      if (!VIDEO_ID.test(videoId) || !topic || !topicLabel || !title || !channel || !task) continue;
      if (!isIsoDate(p.publishedAt) || !isIsoDate(p.pickedAt)) continue;
      const lowerChannel = channel.toLowerCase();
      if (seenVideos.has(videoId) || seenTopics.has(topic) || seenChannels.has(lowerChannel)) continue;
      seenVideos.add(videoId);
      seenTopics.add(topic);
      seenChannels.add(lowerChannel);
      const score = typeof p.score === "number" && Number.isFinite(p.score) ? Math.max(0, Math.min(100, Math.round(p.score))) : 0;
      picks.push({
        videoId,
        title,
        channel,
        topic,
        topicLabel,
        task,
        publishedAt: new Date(Date.parse(p.publishedAt)).toISOString(),
        pickedAt: new Date(Date.parse(p.pickedAt)).toISOString(),
        score,
      });
      total += 1;
    }
    if (picks.length > 0) months[m.id] = picks;
  }
  if (total === 0) return null;
  const updatedAt = isIsoDate(src.updatedAt) ? new Date(Date.parse(src.updatedAt)).toISOString() : new Date(0).toISOString();
  return { season, months, updatedAt };
}

/** Number of picks in a season's document. */
export function picksCount(picks: WinterArcPicks | null | undefined): number {
  if (!picks) return 0;
  return Object.values(picks.months).reduce((n, list) => n + (list?.length ?? 0), 0);
}

async function getJson(url: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // no-store: a repick replaces picks under the same URL, so never reuse an earlier answer.
    const res = await fetchImpl(url, { headers: { accept: "application/json" }, cache: "no-store", signal: controller.signal });
    // Local dev serves index.html for unknown paths: only trust real JSON answers.
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("application/json")) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Reads this season's picks from `/api/winter-arc`; null when unavailable or empty. */
export async function fetchArcPicks(
  season: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 6000,
): Promise<WinterArcPicks | null> {
  if (!SEASON.test(season)) return null;
  const data = await getJson(`/api/winter-arc?season=${encodeURIComponent(season)}`, fetchImpl, timeoutMs);
  if (!data || typeof data !== "object") return null;
  return sanitizeArcPicks(data, season);
}

/** Reads every stored season's picks (`?season=all`) for the Profile record; empty when unavailable. */
export async function fetchAllArcPicks(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 6000,
): Promise<Record<string, WinterArcPicks>> {
  const data = await getJson("/api/winter-arc?season=all", fetchImpl, timeoutMs);
  if (!data || typeof data !== "object") return {};
  const seasons = (data as WinterArcPicksResponse).seasons;
  if (!seasons || typeof seasons !== "object" || Array.isArray(seasons)) return {};
  const out: Record<string, WinterArcPicks> = {};
  for (const [season, doc] of Object.entries(seasons as Record<string, unknown>)) {
    const clean = sanitizeArcPicks(doc, season);
    if (clean) out[season] = clean;
  }
  return out;
}
