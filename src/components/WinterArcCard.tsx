import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Radar, Snowflake, Sparkles } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import { BrandGlyph } from "./BrandGlyph";
import {
  challengeSearchUrl,
  challengeUrl,
  winterArcSeasonStarting,
  type WinterArcMonthId,
} from "../data/winterArc";
import { addArcPick, isPickAdded, toggleArcChallenge, winterArcView } from "../lib/winterArc";
import { findArcPicks, type ScoutPick } from "../lib/scout";

type Props = Pick<PageAPI, "state" | "update" | "notify"> & {
  /** Fixed date for tests and previews. Defaults to today. */
  now?: Date;
};

const PHASE_NOTE: Record<"now" | "past" | "upcoming" | "off", string> = {
  now: "This month",
  past: "Done",
  upcoming: "Up next",
  off: "Last edition",
};

/** "2026-11-01" → "1 Nov" (fixed en-GB so tests and screenshots read the same). */
function shortDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function viewCount(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(views >= 10_000_000 ? 0 : 1)}M views`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}K views`;
  return `${views} views`;
}

function ageText(days: number): string {
  if (days < 14) return `${Math.max(1, days)} day${days === 1 ? "" : "s"} old`;
  if (days < 60) return `${Math.round(days / 7)} weeks old`;
  return `${Math.round(days / 30.44)} months old`;
}

type ScoutState =
  | { status: "loading"; month: WinterArcMonthId; picks: [] }
  | { status: "done"; month: WinterArcMonthId; picks: ScoutPick[]; source: string }
  | { status: "error"; month: WinterArcMonthId; picks: []; message: string };

/**
 * Winter Arc challenges card for Today. The arc season runs from 1 November to
 * the last day of February; each season is an edition ("2026–27") with a fresh
 * list of real YouTube challenges for each month. Ticks are saved in
 * `state.arcChallenges`, so they sync and back up like every other log.
 * "Scout fresh picks" asks the Worker's mini AI (Arc Scout) for more videos
 * for the open month; picks can be added to the list and ticked like the rest.
 */
export function WinterArcCard({ state, update, notify, now }: Props) {
  // The day the card is showing. Fixed when the card mounts (or passed in by a
  // test) so re-renders from ticking stay on the same arc day.
  const [date] = useState(() => now ?? new Date());
  const view = winterArcView(state, date);
  const { status, edition } = view;
  const inSeason = status.inSeason;
  const live = inSeason && view.current;
  const shownSeason = edition ? winterArcSeasonStarting(edition.startYear) : inSeason ? status.season : status.next;
  const span = `${shortDay(shownSeason.start)} – ${shortDay(shownSeason.end)}`;

  const [month, setMonth] = useState<WinterArcMonthId>(view.openMonth);
  const active = view.months.find((m) => m.id === month) ?? view.months[0];

  const [scout, setScout] = useState<ScoutState | null>(null);
  // Only the newest scout request may land (someone may switch months or leave while it runs).
  const scoutTicket = useRef(0);
  useEffect(() => () => void (scoutTicket.current += 1), []);

  const toggle = (key: string) => {
    update((s) => ({ ...s, arcChallenges: toggleArcChallenge(s.arcChallenges ?? {}, key, s.arcPicks ?? []) }));
  };

  const pickMonth = (id: WinterArcMonthId) => {
    setMonth(id);
    if (scout && scout.month !== id) setScout(null);
  };

  const runScout = () => {
    if (!edition) return;
    const ticket = ++scoutTicket.current;
    const target = active.id;
    setScout({ status: "loading", month: target, picks: [] });
    const season = shownSeason.key;
    const exclude = [
      ...edition.challenges.map((c) => c.videoId),
      ...(state.arcPicks ?? []).filter((p) => p.monthKey === `${edition.season}:${target}`).map((p) => p.videoId),
    ];
    void findArcPicks({ month: target, season, exclude, limit: 4 }).then((result) => {
      if (ticket !== scoutTicket.current) return;
      if (result.status === "ok") {
        setScout({ status: "done", month: target, picks: result.picks, source: result.source });
      } else {
        setScout({
          status: "error",
          month: target,
          picks: [],
          message:
            result.status === "error"
              ? result.message
              : "Arc Scout isn't available right now. It runs on this site's Worker — try again once the site is deployed (or `bun run dev:worker` is running locally).",
        });
      }
    });
  };

  const addPick = (pick: ScoutPick) => {
    if (!edition) return;
    const monthKey = `${edition.season}:${active.id}`;
    update((s) => ({ ...s, arcPicks: addArcPick(s.arcPicks ?? [], { monthKey, ...pick, addedAt: Date.now() }) }));
    notify(`“${pick.title}” added to ${active.name}.`);
  };

  // Header copy: live season vs. waiting for this season's list vs. off-season.
  const headline = live
    ? `${edition!.theme}.`
    : inSeason
      ? "Winter Arc is on. The new list lands soon."
      : "Winter Arc opens 1 November.";
  const brief = live
    ? `${edition!.trend} Tick what you try — the list refreshes every month.`
    : inSeason
      ? `The ${status.season.key} challenge list has not been added yet, so here is the ${edition?.season ?? "latest"} edition to browse. A new edition lands every November, following what YouTube is doing that winter.`
      : `Four months, 1 November to the end of February, with a fresh list of real YouTube challenges for each month. The next edition lands in November — browse the latest one meanwhile.`;

  const addedHere = (videoId: string) =>
    edition ? isPickAdded(state.arcPicks ?? [], `${edition.season}:${active.id}`, videoId) : false;

  return (
    <section className={`arc${live ? "" : " arc--offseason"}`} aria-label="Winter Arc challenges">
      <span className="arc__glow" aria-hidden="true" />
      <header className="arc__head">
        <div className="arc__intro">
          <p className="kicker">
            <Snowflake size={13} aria-hidden="true" /> Winter Arc · {span}
            {edition && <span className="arc__pill">{edition.season} edition</span>}
          </p>
          <h2>{headline}</h2>
          <p className="arc__brief">{brief}</p>
        </div>
        {inSeason ? (
          <div className="arc__day" aria-label={`Day ${status.day} of ${shownSeason.totalDays}, ${status.daysLeft} days left`}>
            <span className="arc__day-label">Day</span>
            <strong>
              {status.day}
              <em>/{shownSeason.totalDays}</em>
            </strong>
            <span className="arc__day-left">
              {status.daysLeft === 0 ? "Last day of the arc" : `${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"} left`}
            </span>
          </div>
        ) : (
          <div className="arc__day arc__day--count" aria-label={`${status.daysToStart} days until Winter Arc opens on 1 November`}>
            <span className="arc__day-label">Starts in</span>
            <strong>
              {status.daysToStart}
              <em>{status.daysToStart === 1 ? "day" : "days"}</em>
            </strong>
            <span className="arc__day-left">1 November · {status.next.key}</span>
          </div>
        )}
      </header>

      {!live && edition && (
        <p className="arc__notice">
          <Sparkles size={14} aria-hidden="true" />
          {inSeason
            ? `New list on the way — showing the ${edition.season} edition until the ${status.season.key} challenges land this November.`
            : `Next edition: November ${status.next.startYear}. Showing the ${edition.season} edition.`}
        </p>
      )}

      <div className="arc__tabs" role="tablist" aria-label="Winter Arc challenges by month">
        {view.months.map((m) => {
          const selected = m.id === active.id;
          return (
            <button
              key={m.id}
              id={`arc-tab-${m.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="arc-challenge-panel"
              className={`arc__tab is-${m.phase}${selected ? " is-active" : ""}`}
              title={`${m.tried} of ${m.total} tried in ${m.name}`}
              onClick={() => pickMonth(m.id)}
            >
              <span className="arc__tab-top">
                <strong>{m.name}</strong>
                <em aria-label={`${m.tried} of ${m.total} tried`}>
                  {m.tried}/{m.total}
                </em>
              </span>
              <span className="arc__tab-bar" aria-hidden="true">
                <i style={{ width: `${m.pct}%` }} />
              </span>
              <span className="arc__tab-note">{m.phase === "off" ? `${m.days} days` : PHASE_NOTE[m.phase]}</span>
            </button>
          );
        })}
      </div>

      {active.challenges.length > 0 ? (
        <>
          <div className="arc__panel-head">
            <h3>
              <BrandGlyph kind="youtube" size={17} /> {active.name} challenges
            </h3>
            <span>
              {active.tried} of {active.total} tried · videos open on YouTube
            </span>
          </div>
          <ul
            className="arc__challenge-list"
            id="arc-challenge-panel"
            role="tabpanel"
            aria-labelledby={`arc-tab-${active.id}`}
          >
            {active.challenges.map((row) => (
              <li key={row.key} className={row.tried ? "is-done" : ""}>
                <button
                  type="button"
                  className="arc__challenge-tick"
                  aria-pressed={row.tried}
                  aria-label={`Mark “${row.challenge.title}” as ${row.tried ? "not tried" : "tried"}`}
                  onClick={() => toggle(row.key)}
                >
                  {row.tried && <Check size={13} aria-hidden="true" />}
                </button>
                <div className="arc__challenge-copy">
                  <strong>
                    {row.challenge.title}
                    {row.source === "scout" && <em className="arc__badge">Scout pick</em>}
                  </strong>
                  <small>
                    {row.challenge.channel} · {row.challenge.task}
                  </small>
                </div>
                <a
                  className="arc__challenge-link"
                  href={challengeUrl(row.challenge)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Watch “${row.challenge.title}” by ${row.challenge.channel} on YouTube (opens in a new tab)`}
                >
                  Watch on YouTube <ArrowRight size={13} aria-hidden="true" />
                </a>
                <a
                  className="arc__challenge-more"
                  href={challengeSearchUrl(row.challenge)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Search YouTube for “${row.challenge.title}” if the video has moved (opens in a new tab)`}
                  title="Video moved? Search YouTube for it"
                >
                  Search
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="arc__empty" id="arc-challenge-panel" role="tabpanel" aria-labelledby={`arc-tab-${active.id}`}>
          {edition
            ? `No ${active.name} challenges in this edition yet.`
            : `The first ${active.name} challenges land in November.`}
        </div>
      )}

      {edition && (
        <div className="arc__scout">
          <div className="arc__scout-bar">
            <div className="arc__scout-copy">
              <h3>
                <Radar size={15} aria-hidden="true" /> Arc Scout
                <em>mini AI</em>
              </h3>
              <p>
                Searches YouTube for {active.name} challenge videos, scores them on topic, views, freshness and length,
                and turns the best into one-line challenges.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--ghost-light arc__scout-btn"
              onClick={runScout}
              disabled={scout?.status === "loading"}
              aria-busy={scout?.status === "loading"}
            >
              <Sparkles size={15} aria-hidden="true" />
              {scout?.status === "loading"
                ? "Scouting YouTube…"
                : scout?.status === "done" && scout.month === active.id
                  ? "Scout again"
                  : `Find fresh ${active.name} picks`}
            </button>
          </div>

          {scout && scout.month === active.id && scout.status === "error" && (
            <p className="arc__scout-message" role="status">
              {scout.message}
            </p>
          )}
          {scout && scout.month === active.id && scout.status === "done" && scout.picks.length === 0 && (
            <p className="arc__scout-message" role="status">
              No fresh {active.name} picks turned up this time. Try again in a day or two.
            </p>
          )}
          {scout && scout.month === active.id && scout.status === "done" && scout.picks.length > 0 && (
            <>
              <p className="arc__scout-meta" role="status">
                {scout.picks.length} fresh pick{scout.picks.length === 1 ? "" : "s"} for {active.name} · found through YouTube
                search ({scout.source === "youtube-api" ? "YouTube Data API" : "public search page"}) · add the ones you want,
                then tick them when you try them
              </p>
              <ol className="arc__scout-list" aria-label={`Arc Scout picks for ${active.name}`}>
                {scout.picks.map((pick, i) => {
                  const added = addedHere(pick.videoId);
                  return (
                    <li key={pick.videoId}>
                      <span className="arc__scout-rank" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="arc__challenge-copy">
                        <strong>{pick.title}</strong>
                        <small>
                          {pick.channel} · {viewCount(pick.views)} · {ageText(pick.ageDays)}
                        </small>
                        <small className="arc__scout-task">{pick.task}</small>
                      </div>
                      <div className="arc__scout-actions">
                        <button
                          type="button"
                          className={`arc__scout-add${added ? " is-added" : ""}`}
                          disabled={added}
                          onClick={() => addPick(pick)}
                          aria-label={added ? `“${pick.title}” is already in ${active.name}` : `Add “${pick.title}” to ${active.name} challenges`}
                        >
                          {added ? (
                            <>
                              <Check size={13} aria-hidden="true" /> Added
                            </>
                          ) : (
                            `Add to ${active.name}`
                          )}
                        </button>
                        <a
                          className="arc__challenge-link"
                          href={`https://www.youtube.com/watch?v=${pick.videoId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Watch “${pick.title}” by ${pick.channel} on YouTube (opens in a new tab)`}
                        >
                          Watch <ArrowRight size={13} aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      )}

      <footer className="arc__foot">
        <p className="arc__foot-count">
          <strong>
            {view.tried}/{view.total}
          </strong>{" "}
          challenges tried in the {edition?.season ?? "latest"} edition
          {live && (
            <>
              {" "}· day {status.day} of {shownSeason.totalDays}
              {status.daysLeft === 0 ? " · last day" : ` · ${status.daysLeft} to go`}
            </>
          )}
        </p>
        <p className="arc__foot-note">
          {edition
            ? `List last checked against YouTube on ${shortDay(edition.refreshed)}. `
            : ""}
          A new edition is added every November around that winter&rsquo;s trend, and each month&rsquo;s list is refreshed
          as new videos drop. Nothing here is medical advice.
        </p>
      </footer>
    </section>
  );
}
