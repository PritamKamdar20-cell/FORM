import type { WinterArcMonthId } from "../data/winterArc";

/**
 * Browser side of Arc Scout, FORM's mini AI for finding Winter Arc challenge
 * videos on YouTube. The ranking runs in the Worker (`/api/winter-arc/scout`,
 * `worker/scout.ts`); this module only calls it and shapes the answer.
 */

export interface ScoutPick {
  videoId: string;
  title: string;
  channel: string;
  /** The YouTube watch link. */
  url: string;
  views: number;
  /** Days since the video was published. */
  ageDays: number;
  /** The one-line challenge the scout wrote for this video. */
  task: string;
  /** 0–100-ish ranking score; higher is better. */
  score: number;
  /** Short reasons for the ranking, best first. */
  why: string[];
}

export type FindArcPicksResult =
  | { status: "ok"; picks: ScoutPick[]; source: "youtube-api" | "youtube-search" }
  | { status: "unavailable" }
  | { status: "error"; message: string };

export const SCOUT_API = "/api/winter-arc/scout";

/** Asks the Worker for fresh picks for one month, leaving out videos already on the list. */
export async function findArcPicks(
  params: { month: WinterArcMonthId; season: string; exclude: string[]; limit?: number },
  fetchImpl: typeof fetch = fetch,
): Promise<FindArcPicksResult> {
  const query = new URLSearchParams({
    month: params.month,
    season: params.season,
    exclude: params.exclude.slice(0, 40).join(","),
    limit: String(params.limit ?? 4),
  });
  let res: Response;
  try {
    res = await fetchImpl(`${SCOUT_API}?${query.toString()}`, { headers: { accept: "application/json" }, cache: "no-store" });
  } catch {
    return { status: "unavailable" };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    // Static hosts and a dev server without the Worker answer with HTML or nothing.
    return { status: "unavailable" };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { status: "unavailable" };
  const data = body as { picks?: unknown; source?: unknown; message?: unknown };
  if (res.status === 404 || res.status === 405) return { status: "unavailable" };
  if (!res.ok) {
    return {
      status: "error",
      message:
        typeof data.message === "string" && data.message.trim()
          ? data.message.trim()
          : "Arc Scout couldn't reach YouTube just now. Try again in a minute.",
    };
  }
  const picks = Array.isArray(data.picks) ? data.picks.filter(isScoutPick) : [];
  return { status: "ok", picks, source: data.source === "youtube-api" ? "youtube-api" : "youtube-search" };
}

function isScoutPick(value: unknown): value is ScoutPick {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.videoId === "string" &&
    /^[A-Za-z0-9_-]{11}$/.test(p.videoId) &&
    typeof p.title === "string" &&
    typeof p.channel === "string" &&
    typeof p.url === "string" &&
    p.url === `https://www.youtube.com/watch?v=${p.videoId}` &&
    typeof p.task === "string" &&
    typeof p.views === "number" &&
    typeof p.ageDays === "number"
  );
}
