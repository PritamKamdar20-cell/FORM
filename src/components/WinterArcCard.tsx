import { useState } from "react";
import { ArrowRight, Beef, Check, Droplets, Dumbbell, Footprints, Plus, Snowflake, Sparkles } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import { WINTER_ARC, WINTER_ARC_MISSIONS, arcDaysBetween, arcShortDate, type WinterArcMissionId } from "../data/winterArc";
import { winterArcProgress } from "../lib/winterArc";
import { hasWinterArcPlan, winterArcPlan } from "../data/plans";

const MISSION_ICONS: Record<WinterArcMissionId, typeof Dumbbell> = {
  train: Dumbbell,
  protein: Beef,
  water: Droplets,
  steps: Footprints,
};

type Props = Pick<PageAPI, "state" | "profile" | "update" | "notify" | "go"> & {
  /** Fixed date for tests and previews. Defaults to today. */
  now?: Date;
};

/**
 * Winter Arc season card: 1 December to the last day of February. Progress is
 * read straight from the logs (workouts, food, water, distance walked), so the
 * card fills itself as the days are logged. Off-season it shows the countdown
 * to 1 December.
 */
export function WinterArcCard({ state, profile, update, notify, go, now }: Props) {
  // The day the card is showing. Fixed when the card mounts (or passed in by a test),
  // so re-renders from logging stay on the same arc day.
  const [date] = useState(() => now ?? new Date());
  const progress = winterArcProgress(state, profile, date);
  const { status } = progress;
  const { season } = status;
  const planSaved = hasWinterArcPlan(state.plans);
  const inSeason = status.inSeason;

  const addPlan = () => {
    if (planSaved) {
      go("training");
      return;
    }
    const plan = winterArcPlan(date);
    update((s) => ({ ...s, plans: [plan, ...s.plans] }));
    notify(`“${plan.name}” added to Your plans.`);
  };

  // Which month of the timeline is "now", or -1 outside the season.
  const monthIndex = status.inSeason ? status.monthIndex : -1;

  const monthFill = (index: number): number => {
    if (!status.inSeason || monthIndex < 0) return 0;
    const month = season.months[index];
    if (index < monthIndex) return 100;
    if (index > monthIndex) return 0;
    const elapsed = arcDaysBetween(month.start, status.today) + 1;
    return Math.min(100, Math.max(2, Math.round((elapsed / month.days) * 100)));
  };

  return (
    <section className={`arc${inSeason ? "" : " arc--offseason"}`} aria-label="Winter Arc season">
      <span className="arc__glow" aria-hidden="true" />
      <header className="arc__head">
        <div className="arc__intro">
          <p className="kicker">
            <Snowflake size={13} /> Winter Arc · {WINTER_ARC.span}
          </p>
          <h2>{inSeason ? `${status.phase.theme}.` : "Winter Arc opens 1 December."}</h2>
          <p className="arc__brief">
            {inSeason
              ? status.phase.brief
              : `Thirteen weeks from 1 December to the end of February: train, hit protein and water, walk the goal. ${
                  status.daysToStart
                } day${status.daysToStart === 1 ? "" : "s"} until the next arc opens.`}
          </p>
        </div>
        {inSeason && (
          <div className="arc__day" aria-label={`Day ${status.day} of ${season.totalDays}, ${status.daysLeft} days left`}>
            <span className="arc__day-label">Day</span>
            <strong>
              {status.day}
              <em>/{season.totalDays}</em>
            </strong>
            <span className="arc__day-left">
              {status.daysLeft === 0 ? "Last day of the arc" : `${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"} left`}
            </span>
          </div>
        )}
      </header>

      <ol className="arc__months" aria-label="Winter Arc timeline: December, January, February">
        {season.months.map((month, i) => {
          const stateClass = monthIndex < 0 ? "is-next" : i < monthIndex ? "is-done" : i === monthIndex ? "is-now" : "is-next";
          return (
            <li key={month.id} className={stateClass} style={{ flexGrow: month.days }} aria-current={i === monthIndex ? "step" : undefined}>
              <span className="arc__month-top">
                <strong>{month.name}</strong>
                <em>{month.days} days</em>
              </span>
              <span className="arc__month-bar" aria-hidden="true">
                <i style={{ width: `${monthFill(i)}%` }} />
              </span>
              <small>{month.theme}</small>
            </li>
          );
        })}
      </ol>

      {inSeason && (
        <>
          <div className="arc__missions-head">
            <h3>This week's missions</h3>
            <span>
              {progress.metThisWeek} of {WINTER_ARC_MISSIONS.length} done · week {status.week} of {status.totalWeeks}
            </span>
          </div>
          <ul className="arc__missions">
            {progress.missions.map((mission) => {
              const Icon = MISSION_ICONS[mission.id];
              return (
                <li key={mission.id} className={mission.met ? "is-met" : ""}>
                  <span className="arc__mission-icon" aria-hidden="true">
                    {mission.met ? <Check size={15} /> : <Icon size={15} />}
                  </span>
                  <span className="arc__mission-copy">
                    <strong>{mission.label}</strong>
                    <small>{mission.hint}</small>
                  </span>
                  <span className="arc__mission-meter" aria-hidden="true">
                    <i style={{ width: `${Math.max(mission.pct, mission.done > 0 ? 8 : 0)}%` }} />
                  </span>
                  <b
                    className="arc__mission-count"
                    aria-label={`${mission.done} of ${mission.target} ${mission.unit} this week`}
                  >
                    {mission.done}
                    <em>/{mission.target}</em>
                  </b>
                </li>
              );
            })}
          </ul>
          <dl className="arc__tally">
            <div>
              <dt>Sessions</dt>
              <dd>{progress.sessions}</dd>
            </div>
            <div>
              <dt>Protein days</dt>
              <dd>{progress.proteinDays}</dd>
            </div>
            <div>
              <dt>Water days</dt>
              <dd>{progress.waterDays}</dd>
            </div>
            <div>
              <dt>Step-goal days</dt>
              <dd>{progress.stepDays}</dd>
            </div>
          </dl>
          <footer className="arc__foot">
            <p>
              <strong>{progress.rate}%</strong> of the arc's weekly targets kept since {arcShortDate(season.start)}.
            </p>
            <div className="arc__actions">
              <button type="button" className="btn btn--primary" onClick={addPlan}>
                {planSaved ? (
                  <>
                    Open your Winter Arc plan <ArrowRight size={15} />
                  </>
                ) : (
                  <>
                    <Plus size={15} /> Add the Winter Arc plan
                  </>
                )}
              </button>
              <button type="button" className="btn btn--ghost-light" onClick={() => go("coach")}>
                <Sparkles size={15} /> Ask the coach
              </button>
            </div>
          </footer>
        </>
      )}

      {!inSeason && (
        <footer className="arc__foot">
          <p>
            <strong>{arcShortDate(status.nextStart)}</strong> is {status.daysToStart} day
            {status.daysToStart === 1 ? "" : "s"} away. Get the four-day plan ready now.
          </p>
          <div className="arc__actions">
            <button type="button" className="btn btn--primary" onClick={addPlan}>
              {planSaved ? (
                <>
                  Open your Winter Arc plan <ArrowRight size={15} />
                </>
              ) : (
                <>
                  <Plus size={15} /> Add the Winter Arc plan
                </>
              )}
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
