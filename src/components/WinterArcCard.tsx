import { useEffect, useState } from "react";
import { ArrowRight, Check, Lock, Snowflake, Sparkles, Star } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import type { ConfirmOptions } from "../lib/confirm";
import { BrandGlyph } from "./BrandGlyph";
import {
  arcCompleteKey,
  challengeSearchUrl,
  challengeUrl,
  winterArcSeasonStarting,
  winterArcStatus,
  type WinterArcMonthId,
} from "../data/winterArc";
import {
  addArcFeedback,
  arcRecordFor,
  arcReviewBoard,
  setArcComplete,
  toggleArcChallenge,
  withArcRecord,
  winterArcView,
} from "../lib/winterArc";
import { fetchArcPicks, type WinterArcPicks } from "../lib/arcPicks";
import { ArcFeedbackDialog, type ArcFeedbackDraft } from "./ArcFeedbackDialog";

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

type Props = Pick<PageAPI, "state" | "update"> & {
  /** Fixed date for tests and previews. Defaults to today. */
  now?: Date;
  /** Confirmation dialog for ticking and unticking (Today passes the app's `useConfirm()`). Without it, ticks save straight away. */
  confirm?: Confirm;
  /**
   * Automatic YouTube picks, for tests and previews. When omitted the card
   * fetches this season's picks from `/api/winter-arc`; when that is not
   * available it shows the hand-picked edition.
   */
  picks?: WinterArcPicks | null;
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
 * the last day of February. The Worker picks five fresh YouTube challenges on
 * five new topics every month (5 in November, 10 in December, 15 in January,
 * 20 in February) and the card fetches them from `/api/winter-arc`; when no
 * picks are available it shows the hand-picked edition in the data. Ticks are
 * saved in `state.arcChallenges`, so they sync and back up like every other
 * log — and ticking opens only on 18 February, for the last days of the arc.
 * Each season's counts are also copied into `state.arcRecords` (labelled by its
 * season, e.g. "2026–27"): counts only, never a video, kept for good so the
 * Profile record stays after the picks have gone from the server.
 *
 * Marking a challenge (or the whole arc) complete then asks what changed:
 * `ArcFeedbackDialog` opens once per tick, unless feedback for that tick is
 * already saved, and the answer is stored on the season's record
 * (`arcRecords[season].feedback`). Skip saves nothing.
 *
 * Once feedback exists, the card also shows a "Winter Arc reviews" block at
 * the bottom (the place of Winter Arc): only positive feedback appears as a
 * review, with bad words masked ("f***") and the rest of the note kept.
 * Feedback that is not positive stays listed as plain feedback in Profile.
 * A season's feedback is kept until 31 March after the season ends (end of
 * February) and cleared then, so the block drops it once that day has come
 * (the season's counts stay).
 */
export function WinterArcCard({ state, update, now, confirm, picks: fixedPicks }: Props) {
  // The day the card is showing. Fixed when the card mounts (or passed in by a
  // test) so re-renders from ticking stay on the same arc day.
  const [date] = useState(() => now ?? new Date());
  const seasonKey = winterArcStatus(date).season.key;
  const [loaded, setLoaded] = useState<WinterArcPicks | null>(null);
  useEffect(() => {
    if (fixedPicks !== undefined) return;
    let alive = true;
    void fetchArcPicks(seasonKey).then((doc) => {
      if (alive) setLoaded(doc);
    });
    return () => {
      alive = false;
    };
  }, [fixedPicks, seasonKey]);
  const picks = fixedPicks !== undefined ? fixedPicks : loaded;
  const view = winterArcView(state, date, picks);
  const { status, edition } = view;
  const inSeason = status.inSeason;
  const live = inSeason && view.current;
  const shownSeason = edition ? winterArcSeasonStarting(edition.startYear) : inSeason ? status.season : status.next;
  const span = `${shortDay(shownSeason.start)} – ${shortDay(shownSeason.end)}`;

  // Keep this season's record in saved data once its picks are known (and again
  // whenever the counts change): the record then outlives the picks for good.
  useEffect(() => {
    if (!picks || !view.auto) return;
    const record = arcRecordFor(seasonKey, picks, state.arcChallenges ?? {});
    if (!record) return;
    const prev = state.arcRecords?.[seasonKey];
    if (prev && prev.done === record.done && prev.total === record.total && prev.complete === record.complete && prev.auto === record.auto) return;
    update((s) => ({
      ...s,
      arcRecords: withArcRecord(s.arcRecords, seasonKey, arcRecordFor(seasonKey, picks, s.arcChallenges ?? {})),
    }));
  }, [picks, seasonKey, view.auto, state.arcChallenges, state.arcRecords, update]);

  const [month, setMonth] = useState<WinterArcMonthId>(view.openMonth);
  const active = view.months.find((m) => m.id === month) ?? view.months[0];

  const seasonLabel = edition?.season ?? (inSeason ? status.season.key : status.next.key);

  /** The tick that was just marked complete, waiting for optional feedback. */
  const [prompt, setPrompt] = useState<{ key: string; challenge: string | null; season: string } | null>(null);
  const hasFeedback = (season: string, key: string) => !!state.arcRecords?.[season]?.feedback?.some((f) => f.key === key);
  /** Positive feedback for the season shown (or the latest season with feedback), as reviews. */
  const board = arcReviewBoard(state.arcRecords, seasonLabel, date.getTime());

  /**
   * Tick or untick a challenge only after the user confirms; Cancel leaves
   * progress as it was. Ticking opens only on 18 February (until the season
   * ends), so before that nothing can be marked complete.
   */
  const toggle = async (key: string, title: string, tried: boolean) => {
    if (!view.canComplete) return;
    const ok = confirm
      ? await confirm({
          title: tried ? `Untick “${title}”?` : `Mark “${title}” as a completed challenge?`,
          body: tried
            ? `It will no longer count as a completed challenge in your ${active.name} and ${seasonLabel} Winter Arc totals.`
            : `It counts as a completed challenge toward your ${active.name} and ${seasonLabel} Winter Arc totals. You can untick it until the season ends.`,
          confirmLabel: tried ? "Untick" : "Mark completed",
          cancelLabel: "Cancel",
          destructive: tried,
        })
      : true;
    if (!ok) return;
    update((s) => {
      const arcChallenges = toggleArcChallenge(s.arcChallenges ?? {}, key);
      return {
        ...s,
        arcChallenges,
        arcRecords: withArcRecord(s.arcRecords, seasonLabel, arcRecordFor(seasonLabel, picks, arcChallenges)),
      };
    });
    // Ask what changed once per completed challenge; unticking never asks.
    if (!tried && !hasFeedback(seasonLabel, key)) setPrompt({ key, challenge: title, season: seasonLabel });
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
    update((s) => {
      const arcChallenges = setArcComplete(s.arcChallenges ?? {}, seasonLabel, complete, picks ? [picks] : []);
      return {
        ...s,
        arcChallenges,
        arcRecords: withArcRecord(s.arcRecords, seasonLabel, arcRecordFor(seasonLabel, picks, arcChallenges)),
      };
    });
    // Ask what changed over the whole arc once, when it is marked complete (not when undone).
    const completeKey = arcCompleteKey(seasonLabel);
    if (complete && !hasFeedback(seasonLabel, completeKey)) {
      setPrompt({ key: completeKey, challenge: null, season: seasonLabel });
    }
  };

  /** Save the feedback on the season's record (the tick above already wrote it). */
  const saveFeedback = (draft: ArcFeedbackDraft) => {
    const at = prompt;
    setPrompt(null);
    if (!at) return;
    update((s) => ({
      ...s,
      arcRecords: addArcFeedback(s.arcRecords, at.season, {
        key: at.key,
        changes: draft.changes,
        note: draft.note,
        at: Date.now(),
      }),
    }));
  };

  const pickMonth = (id: WinterArcMonthId) => setMonth(id);

  // Header copy: live season vs. waiting for this season's list vs. off-season.
  const headline = live
    ? `${edition!.theme}.`
    : inSeason
      ? "Winter Arc is on. The new list lands soon."
      : "Winter Arc opens 1 November.";
  const tickingNote = view.canComplete
    ? "Ticking is open until the season ends."
    : "Ticking opens on 18 February, at the end of the arc.";
  const brief = live
    ? `${edition!.trend} ${tickingNote}`
    : inSeason
      ? `The ${status.season.key} challenge list has not been picked yet, so here is the ${edition?.season ?? "latest"} edition to browse. New picks arrive automatically every November — five new challenges each month through February.`
      : `Four months, 1 November to the end of February, with a fresh list of real YouTube challenges for each month. A new list is picked from YouTube every November — showing the latest one meanwhile.`;

  return (
    <section className={`arc${live ? "" : " arc--offseason"}`} aria-label="Winter Arc challenges">
      <span className="arc__glow" aria-hidden="true" />
      <header className="arc__head">
        <div className="arc__intro">
          <p className="kicker">
            <Snowflake size={13} aria-hidden="true" /> Winter Arc · {span}
            {edition && <span className="arc__pill">{view.auto ? `${edition.season} · YouTube picks` : `${edition.season} edition`}</span>}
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
            ? `New list on the way — showing the ${edition.season} edition until the ${status.season.key} picks land this November.`
            : `Next edition: November ${status.next.startYear}. Showing the ${edition.season} edition${view.auto ? " — picked from YouTube" : ""}.`}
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
              title={m.locked ? `${m.name} challenges are locked until 1 ${m.name}` : `${m.tried} of ${m.total} tried in ${m.name}`}
              onClick={() => pickMonth(m.id)}
            >
              <span className="arc__tab-top">
                <strong>{m.name}</strong>
                <em aria-label={m.locked ? "Locked" : `${m.tried} of ${m.total} tried`}>
                  {m.locked ? <Lock size={11} aria-hidden="true" /> : `${m.tried}/${m.total}`}
                </em>
              </span>
              <span className="arc__tab-bar" aria-hidden="true">
                <i style={{ width: `${m.pct}%` }} />
              </span>
              <span className="arc__tab-note">{m.locked ? `Locked · opens 1 ${m.name}` : m.phase === "off" ? `${m.days} days` : PHASE_NOTE[m.phase]}</span>
            </button>
          );
        })}
      </div>

      {active.locked ? (
        <div className="arc__locked" id="arc-challenge-panel" role="tabpanel" aria-labelledby={`arc-tab-${active.id}`}>
          <Lock size={15} aria-hidden="true" />
          <span>
            <strong>{active.name} challenges are locked.</strong> They are picked during the 15 days before {active.name} and
            open here on 1 {active.name}.
          </span>
        </div>
      ) : active.challenges.length > 0 ? (
        <>
          <div className="arc__panel-head">
            <h3>
              <BrandGlyph kind="youtube" size={17} /> {active.name} challenges
            </h3>
            <span>
              {active.tried} of {active.total} tried ·{" "}
              {view.canComplete ? "ticking is open · videos open on YouTube" : "ticking opens 18 Feb · videos open on YouTube"}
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
                  className={`arc__challenge-tick${view.canComplete ? "" : " is-locked"}`}
                  aria-pressed={row.tried}
                  aria-label={
                    view.canComplete
                      ? `Mark “${row.challenge.title}” as ${row.tried ? "not tried" : "tried"}`
                      : `“${row.challenge.title}” — ticking opens on 18 February`
                  }
                  title={view.canComplete ? undefined : "Ticking opens on 18 February"}
                  disabled={!view.canComplete}
                  onClick={() => void toggle(row.key, row.challenge.title, row.tried)}
                >
                  {row.tried && <Check size={13} aria-hidden="true" />}
                </button>
                <div className="arc__challenge-copy">
                  {row.challenge.topicLabel && <em className="arc__topic">{row.challenge.topicLabel}</em>}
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
          {view.auto
            ? `Picked automatically from YouTube in the 15 days before each month, from videos uploaded at most 15 days earlier: five challenges on new topics, never a topic twice${edition ? ` (last pick ${shortDay(edition.refreshed)})` : ""}. Upcoming months stay locked until they start. Ticking opens on 18 February. Nothing here is medical advice.`
            : `${edition ? `List last checked against YouTube on ${shortDay(edition.refreshed)}. ` : ""}A new edition is added every November around that winter&rsquo;s trend, and each month&rsquo;s list is refreshed as new videos drop. Ticking opens on 18 February, at the end of the arc. Nothing here is medical advice.`}
        </p>
      </footer>
      {board && (
        <section className="arc-reviews" aria-label={`Winter Arc reviews for ${board.season}`}>
          <header className="arc-reviews__head">
            <p className="kicker">
              <Star size={13} aria-hidden="true" /> Winter Arc reviews
            </p>
            <h3>What changed after Winter Arc {board.season}</h3>
            <p className="arc-reviews__sub">
              {board.reviews.length > 0
                ? `${board.reviews.length} positive review${board.reviews.length === 1 ? "" : "s"} from your feedback — bad words are masked, never hidden.`
                : `No positive reviews yet. Your ${board.saved} feedback ${board.saved === 1 ? "entry is" : "entries are"} saved in Profile — nothing is hidden.`}
            </p>
          </header>
          {board.reviews.length > 0 && (
            <ul className="arc-reviews__list">
              {board.reviews.map((r) => (
                <li key={r.key} className="arc-reviews__item">
                  <div className="arc-reviews__top">
                    <em className="arc-reviews__label">{r.label}</em>
                    <span className="arc-reviews__badge">Review</span>
                  </div>
                  {r.changes.length > 0 && (
                    <div className="arc-reviews__changes">
                      {r.changes.map((change) => (
                        <span key={change} className="arc-reviews__change">
                          {change}
                        </span>
                      ))}
                    </div>
                  )}
                  {r.note && <p className="arc-reviews__note">&ldquo;{r.note}&rdquo;</p>}
                </li>
              ))}
            </ul>
          )}
          {board.reviews.length < board.saved && (
            <p className="arc-reviews__more">
              {board.saved - board.reviews.length} more feedback{" "}
              {board.saved - board.reviews.length === 1 ? "entry is" : "entries are"} kept as plain feedback in Profile — all
              feedback is shown, with bad words masked.
            </p>
          )}
        </section>
      )}
      {prompt && (
        <ArcFeedbackDialog
          key={prompt.key}
          season={prompt.season}
          challenge={prompt.challenge}
          onSave={saveFeedback}
          onSkip={() => setPrompt(null)}
        />
      )}
    </section>
  );
}
