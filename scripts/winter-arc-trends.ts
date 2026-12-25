/**
 * Winter Arc trends — the yearly refresh helper.
 *
 *   bun scripts/winter-arc-trends.ts                 # all four months, current scout queries
 *   bun scripts/winter-arc-trends.ts --month=january # one month
 *   bun scripts/winter-arc-trends.ts --queries="75 soft 2027|project 50 2027" --month=january
 *   bun scripts/winter-arc-trends.ts --json
 *
 * It asks YouTube for the month's queries and prints the candidate videos the
 * Arc Scout would rank, with views, age, score and whether the video is
 * already in `src/data/winterArc.ts`. Every November: bump each month's
 * `queries` in `worker/scout.ts` to that winter's trend, run this, then copy
 * the best new videos into a new edition at the top of `WINTER_ARC_EDITIONS`
 * (replacing the theme, trend and refreshed date). Check each pick's real
 * title and channel with YouTube's oEmbed (`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=<id>&format=json`).
 *
 * Needs no API key: it reads YouTube's public results page, so run it from a
 * normal machine or the workspace shell, not from the Worker.
 */
import { SCOUT_MONTHS, SCOUT_PLANS, scoutYouTube, type ScoutMonth } from "../worker/scout";
import { WINTER_ARC_EDITIONS, challengesForMonth, latestWinterArcEdition } from "../src/data/winterArc";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const asJson = args.includes("--json");

const monthArg = flag("month");
const months: ScoutMonth[] = monthArg && SCOUT_MONTHS.includes(monthArg as ScoutMonth) ? [monthArg as ScoutMonth] : [...SCOUT_MONTHS];
if (monthArg && months.length !== 1) {
  console.error(`Unknown month “${monthArg}”. Use one of: ${SCOUT_MONTHS.join(", ")}.`);
  process.exit(1);
}
const customQueries = flag("queries")?.split("|").map((q) => q.trim()).filter(Boolean);

const latest = latestWinterArcEdition();
const knownVideoIds = new Set(WINTER_ARC_EDITIONS.flatMap((e) => e.challenges.map((c) => c.videoId)));
const now = new Date();
const report: Record<string, unknown> = {};

for (const month of months) {
  const plan = SCOUT_PLANS[month];
  const queries = customQueries?.length ? customQueries : plan.queries;
  const outcome = await scoutYouTube({ month, now, limit: 8 });
  const picks = outcome.ok ? outcome.picks : [];
  report[month] = { queries, source: outcome.ok ? outcome.source : "unreachable", picks };

  if (asJson) continue;
  console.log(`\n${plan.label} — queries: ${queries.map((q) => `“${q}”`).join(", ")}`);
  if (!outcome.ok) {
    console.log("  Could not reach YouTube. Check your connection and try again.");
    continue;
  }
  if (picks.length === 0) {
    console.log("  No fresh picks matched. Try broader queries with --queries=\"…|…\".");
    continue;
  }
  for (const p of picks) {
    const inList = knownVideoIds.has(p.videoId) ? "  [already in an edition]" : "";
    console.log(`  ${String(p.score).padStart(3)}  ${p.videoId}  ${p.channel.slice(0, 22).padEnd(22)}  ${p.title.slice(0, 70)}${inList}`);
    console.log(`       ${String(p.views).padStart(10)} views · ${p.ageDays} days old · ${p.task}`);
  }
}

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else if (latest) {
  console.log(`\nLatest edition in src/data/winterArc.ts: ${latest.season} “${latest.theme}” (refreshed ${latest.refreshed}).`);
  for (const m of months) {
    console.log(`  ${SCOUT_PLANS[m].label}: ${challengesForMonth(latest, m).length} challenges in the data`);
  }
  console.log("Add a new edition above it every November — see the header of scripts/winter-arc-trends.ts.");
}
