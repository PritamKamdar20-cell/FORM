import { useMemo, useState } from "react";
import { Footprints, Plus, RotateCcw, Ruler } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import { dayKey, lastNDays, weekdayShort } from "../lib/calc";
import { cmToIn } from "../lib/calc";
import {
  METERS_PER_MILE,
  STEP_GOAL,
  addDistance,
  clampStepLength,
  stepBand,
  stepsForDay,
  stepsFromDistance,
  weekSteps,
} from "../lib/steps";
import { useConfirm } from "../lib/confirm";
import { Meter, SectionHead } from "./ui";

function formatDistance(meters: number, units: "metric" | "imperial"): string {
  if (units === "imperial") return `${(meters / METERS_PER_MILE).toFixed(2)} mi`;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

/**
 * Steps from distance covered. You log the distance you walked; the app
 * divides it by the step length saved in Profile. No sensor counter, no
 * Google Fit, no server — each day stores metres and the step count is
 * recomputed whenever step length changes.
 */
export function StepsCard({ state, profile, update, notify, go }: Pick<PageAPI, "state" | "profile" | "update" | "notify" | "go">) {
  const today = dayKey();
  const days = useMemo(() => lastNDays(7), []);
  const confirm = useConfirm();
  const units = profile?.units ?? "metric";
  const stepLength = clampStepLength(profile?.stepLengthCm ?? 70);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);

  const todayData = stepsForDay(state.steps, today, stepLength);
  const goal = STEP_GOAL;
  const band = stepBand(todayData.count, goal);
  const week = useMemo(() => weekSteps(state.steps, days, stepLength), [state.steps, days, stepLength]);
  const weekTotal = week.reduce((s, d) => s + d.value, 0);

  const unitLabel = units === "metric" ? "km" : "mi";
  const maxDistance = units === "metric" ? 100 : 62;

  const addWalk = () => {
    const value = Number(draft);
    if (!draft.trim() || !Number.isFinite(value) || value <= 0) {
      setDraftError(`Enter a distance greater than zero (${unitLabel}).`);
      return;
    }
    if (value > maxDistance) {
      setDraftError(`That is more than ${maxDistance} ${unitLabel} in a day. Check the number and try again.`);
      return;
    }
    const meters = Math.round(units === "metric" ? value * 1000 : value * METERS_PER_MILE);
    const steps = stepsFromDistance(meters, stepLength);
    const at = Date.now();
    update((s) => ({ ...s, steps: addDistance(s.steps, dayKey(), meters, at) }));
    setDraft("");
    setDraftError(null);
    notify(`Added ${formatDistance(meters, units)} — about ${steps.toLocaleString()} steps.`);
  };

  const resetToday = async () => {
    if (todayData.meters <= 0) return;
    const ok = await confirm({
      title: "Reset today's walking?",
      body: `This clears the ${formatDistance(todayData.meters, units)} logged for today (about ${todayData.count.toLocaleString()} steps). The rest of your week is kept.`,
      confirmLabel: "Reset today",
      destructive: true,
    });
    if (!ok) return;
    update((s) => {
      const next = { ...s.steps };
      delete next[today];
      return { ...s, steps: next };
    });
    notify("Today's distance was reset.");
  };

  const stepLengthLabel = units === "metric" ? `${Math.round(stepLength)} cm` : `${(cmToIn(stepLength)).toFixed(1)} in`;

  return (
    <section className="panel steps-card">
      <SectionHead
        title="Steps"
        hint="Steps from the distance you cover and your step length."
        action={<span className={`steps-source is-${todayData.source ?? "empty"}`}>{todayData.source ? "From distance" : "No distance yet"}</span>}
      />

      <div className="steps-headline">
        <div>
          <strong>{todayData.count.toLocaleString()}</strong>
          <span>of {goal.toLocaleString()} steps</span>
        </div>
        <Meter value={todayData.count} max={goal} tone={todayData.count >= goal ? "lime" : "orange"} height={7} />
        <p className="steps-band">
          <Footprints size={13} /> {band.label}
          {todayData.meters > 0 && <em>· {formatDistance(todayData.meters, units)} covered today</em>}
        </p>
      </div>

      <div className="steps-week" aria-label="Steps in the last seven days">
        {week.map((d) => {
          const height = Math.max(3, Math.round((d.value / Math.max(goal, ...week.map((w) => w.value))) * 46));
          return (
            <div key={d.date} className={`steps-week__day ${d.date === today ? "is-today" : ""}`}>
              <span className="steps-week__bar" style={{ height }} title={`${d.value.toLocaleString()} steps · ${formatDistance(stepsForDay(state.steps, d.date, stepLength).meters, units)}`} />
              <em>{weekdayShort(d.date).slice(0, 1)}</em>
            </div>
          );
        })}
        <span className="steps-week__total">{weekTotal.toLocaleString()} this week</span>
      </div>

      <form
        className="steps-add"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          addWalk();
        }}
      >
        <label className="steps-add__label" htmlFor="steps-distance-input">
          Distance covered ({unitLabel})
        </label>
        <div className="steps-add__row">
          <input
            id="steps-distance-input"
            type="number"
            inputMode="decimal"
            min={0}
            max={maxDistance}
            step="0.1"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setDraftError(null);
            }}
            placeholder={units === "metric" ? "e.g. 2.4" : "e.g. 1.5"}
            aria-describedby={draftError ? "steps-distance-error" : "steps-formula"}
          />
          <button type="submit" className="btn btn--primary" disabled={!draft.trim()}>
            <Plus size={15} /> Add walk
          </button>
          {todayData.meters > 0 && (
            <button type="button" className="btn btn--ghost" onClick={() => void resetToday()}>
              <RotateCcw size={15} /> Reset today
            </button>
          )}
        </div>
        {draftError && (
          <p className="steps-error" id="steps-distance-error" role="alert">
            {draftError}
          </p>
        )}
        <p className="steps-formula" id="steps-formula">
          <Ruler size={13} /> Steps = distance ÷ step length ({stepLengthLabel}).{" "}
          <button type="button" className="text-btn" onClick={() => go("profile")}>
            Change step length
          </button>
        </p>
      </form>

      <p className="steps-privacy">
        Each walk you add is saved with your log as distance. Steps use your Profile step length, so editing it updates
        the whole week. Nothing is sent to a server.
      </p>
    </section>
  );
}
