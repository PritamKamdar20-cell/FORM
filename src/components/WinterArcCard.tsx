import { useState } from "react";
import { ArrowRight, Check, Snowflake, Sparkles } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import type { ConfirmOptions } from "../lib/confirm";
import { BrandGlyph } from "./BrandGlyph";
import {
  challengeSearchUrl,
  challengeUrl,
  winterArcSeasonStarting,
  type WinterArcMonthId,
} from "../data/winterArc";
import { setArcComplete, toggleArcChallenge, winterArcView } from "../lib/winterArc";

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

type Props = Pick<PageAPI, "state" | "update"> & {
  /** Fixed date for tests and previews. Defaults to today. */
  now?: Date;
  /** Confirmation dialog for ticking and unticking (Today passes the app's `useConfirm()`). Without it, ticks save straight away. */
  confirm?: Confirm;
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

/**
 * Winter Arc challenges card for Today. The arc season runs from 1 November to
 * the last day of February; each season is an edition ("2026–27") with a fresh
 * list of real YouTube challenges for each month. Ticks are saved in
 * `state.arcChallenges`, so they sync and back up like every other log.
 */
export function WinterArcCard({ state, update, now, confirm }: Props) {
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

  const seasonLabel = edition?.season ?? (inSeason ? status.season.key : status.next.key);

  /** Tick or untick a challenge only after the user confirms; Cancel leaves progress as it was. */
  const toggle = async (key: string, title: string, tried: boolean) => {
    const ok = confirm
      ? await confirm({
          title: tried ? `Untick “${title}”?` : `Mark “${title}” as a completed challenge?`,
          body: tried
            ? `It will no longer count as a completed challenge in your ${active.name} and ${seasonLabel} Winter Arc totals.`
            : `It counts as a completed challenge toward your ${active.name} and ${seasonLabel} Winter Arc totals. You can untick it anytime.`,
          confirmLabel: tried ? "Untick" : "Mark completed",
          cancelLabel: "Cancel",
          destructive: tried,
        })
      : true;
    if (!ok) return;
    update((s) => ({ ...s, arcChallenges: toggleArcChallenge(s.arcChallenges ?? {}, key) }));
  };

  /** Mark this season complete, or undo that, only after the user confirms. */
  const markComplete = async (complete: boolean) => {
    const lastDay = shortDay(shownSeason.end);
    const ok = confirm
      ? await confirm(
          complete
            ? {
                title: `Mark Winter Arc ${seasonLabel} as complete?`,
                body: `It is saved as a completed challenge in your profile, with ${view.tried} of ${view.total} challenges tried. You can undo this until ${lastDay}.`,
                confirmLabel: "Mark as complete",
                cancelLabel: "Cancel",
              }
            : {
                title: `Unmark Winter Arc ${seasonLabel} as complete?`,
                body: `It is removed from the completed Winter Arc list in your profile. Your ${view.tried} of ${view.total} tried challenges stay ticked, and you can mark it complete again until ${lastDay}.`,
                confirmLabel: "Undo",
                cancelLabel: "Cancel",
                destructive: true,
              },
        )
      : true;
    if (!ok) return;
    update((s) => ({ ...s, arcChallenges: setArcComplete(s.arcChallenges ?? {}, seasonLabel, complete) }));
  };

  const pickMonth = (id: WinterArcMonthId) => setMonth(id);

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
                  onClick={() => void toggle(row.key, row.challenge.title, row.tried)}
                >
                  {row.tried && <Check size={13} aria-hidden="true" />}
                </button>
                <div className="arc__challenge-copy">
                  <strong>{row.challenge.title}</strong>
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

      <footer className="arc__foot">
        {view.canComplete && (
          <div className={`arc__complete${view.completed ? " is-done" : ""}`}>
            <p className="arc__complete-copy">
              <strong>
                {view.completed ? (
                  <>
                    <Check size={15} aria-hidden="true" /> Winter Arc {seasonLabel} complete
                  </>
                ) : (
                  "Finished the arc?"
                )}
              </strong>
              <small>
                {view.completed
                  ? `Challenge completed · ${view.tried} of ${view.total} tried · saved in your profile`
                  : `The season ends ${shortDay(shownSeason.end)}. Mark it complete to keep it in your profile as a completed challenge.`}
              </small>
            </p>
            {view.completed ? (
              <button type="button" className="arc__complete-btn" onClick={() => void markComplete(false)}>
                Undo
              </button>
            ) : (
              <button type="button" className="arc__complete-btn arc__complete-btn--primary" onClick={() => void markComplete(true)}>
                Mark as complete
              </button>
            )}
          </div>
        )}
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
