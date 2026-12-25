import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Dumbbell, Play, Plus, Trash2 } from "lucide-react";
import type { PlanDay, PlanWeek, SplitKey, TrainingPlan } from "../types";
import { EXERCISES, EXERCISE_MAP, GROUP_LABEL } from "../data/exercises";
import { SPLITS, WEEKDAYS, makeDay, mondayIndex, planFromSplit, suggestWeek, validWeek } from "../data/plans";
import { Modal, Stepper } from "./ui";
import { useConfirm } from "../lib/confirm";
import { uid } from "../lib/calc";

type Step = "pick" | "plan";

const STEP_TITLE: Record<Step, string> = {
  pick: "Pick a split",
  plan: "Plan your week & exercises",
};

const STEP_DESC: Record<Step, string> = {
  pick: "Use a split you already saved, start from a ready-made one, or build your own. Next you choose which weekdays you train and what you do in each day.",
  plan: "Choose each weekday: a session or Rest. Every day keeps its own list of exercises — add as many as you like, set reps, and save it all with the split.",
};

/** "Mon Push · Tue Pull · Wed Legs · Thu Rest …" for a Mon–Sun week. */
function weekText(week: PlanWeek, labels: string[]): string {
  return week
    .map((slot, i) => `${WEEKDAYS[i]} ${slot === null ? "Rest" : (labels[slot] || "Workout")}`)
    .join(" · ");
}

function nextTrainingSlot(week: PlanWeek, from: number): number | null {
  for (let step = 1; step < 7; step++) {
    const i = (from + step) % 7;
    if (week[i] !== null) return i;
  }
  return null;
}

export function SessionBuilder({
  open,
  onClose,
  plans,
  onCreate,
  onUpdate,
  onStart,
}: {
  open: boolean;
  onClose: () => void;
  /** Splits already saved on this device — offered first so one can be reused or changed. */
  plans: TrainingPlan[];
  onCreate: (plan: TrainingPlan) => void;
  onUpdate: (plan: TrainingPlan) => void;
  /** Starts a plan day right away; called after saving when "Save & start today" is used. */
  onStart: (plan: TrainingPlan, dayIndex?: number) => void;
}) {
  const confirm = useConfirm();
  const [step, setStep] = useState<Step>("pick");
  /** "", "saved:<plan id>", "split:<split key>" or "custom". Empty means "first saved plan, else first ready-made split". */
  const [pick, setPick] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [split, setSplit] = useState<SplitKey | null>(null);
  const [name, setName] = useState("");
  const [days, setDays] = useState<PlanDay[]>([]);
  const [week, setWeek] = useState<PlanWeek>(() => suggestWeek(1));
  /** True only for a split built from scratch: its week follows the number of days until a weekday is set by hand. */
  const [autoWeek, setAutoWeek] = useState(false);

  const defaultPick = plans[0] ? `saved:${plans[0].id}` : `split:${SPLITS[0].key}`;
  const activePick = pick || defaultPick;

  const close = () => {
    onClose();
    setStep("pick");
    setPick("");
    setEditId(null);
    setSplit(null);
    setName("");
    setDays([]);
    setWeek(suggestWeek(1));
    setAutoWeek(false);
  };

  /* ---------- step 1: pick a split ---------- */

  const continueFromPick = () => {
    if (activePick === "custom") {
      // A blank split: one starter day, its exercises picked here in the next step.
      const starter = [makeDay("Day 1", [{ exerciseId: "squat", sets: 3, reps: "8–10" }])];
      setEditId(null);
      setSplit(null);
      setName("");
      setDays(starter);
      setWeek(suggestWeek(starter.length));
      setAutoWeek(true);
      setStep("plan");
      return;
    }
    const saved = plans.find((p) => `saved:${p.id}` === activePick);
    if (saved) {
      setEditId(saved.id);
      setSplit(saved.split);
      setName(saved.name);
      setDays(saved.days);
      setWeek(validWeek(saved.week, saved.days.length) ?? suggestWeek(saved.days.length));
      setAutoWeek(false);
      setStep("plan");
      return;
    }
    const builtIn = SPLITS.find((s) => `split:${s.key}` === activePick);
    const plan = builtIn ? planFromSplit(builtIn.key) : null;
    if (!builtIn || !plan) return;
    setEditId(null);
    setSplit(builtIn.key);
    setName(plan.name);
    setDays(plan.days);
    setWeek(validWeek(plan.week, plan.days.length) ?? suggestWeek(plan.days.length));
    setAutoWeek(false);
    setStep("plan");
  };

  /* ---------- step 2: name, week and each day's own exercises ---------- */

  const patchDay = (dayId: string, patch: (day: PlanDay) => PlanDay) =>
    setDays((list) => list.map((d) => (d.id === dayId ? patch(d) : d)));

  const addExercise = (dayId: string, exerciseId: string) => {
    if (!exerciseId) return;
    patchDay(dayId, (day) =>
      day.exercises.some((e) => e.exerciseId === exerciseId)
        ? day
        : { ...day, exercises: [...day.exercises, { exerciseId, sets: 3, reps: "8–10" }] },
    );
  };

  const removeExercise = async (dayId: string, exerciseId: string) => {
    const day = days.find((d) => d.id === dayId);
    const ok = await confirm({
      title: `Remove ${EXERCISE_MAP[exerciseId]?.name ?? "this exercise"}?`,
      body: `It will be taken out of ${day?.label || "this day"}. Other days stay as they are.`,
      detail: "You can add it back before saving.",
      confirmLabel: "Remove exercise",
      destructive: true,
    });
    if (!ok) return;
    patchDay(dayId, (d) => ({ ...d, exercises: d.exercises.filter((e) => e.exerciseId !== exerciseId) }));
  };

  const addDay = () => {
    const next = [...days, makeDay(`Day ${days.length + 1}`)];
    setDays(next);
    // A from-scratch split spreads its days over the week automatically as they are added.
    if (autoWeek) setWeek(suggestWeek(next.length));
  };

  const removeDay = async (dayId: string) => {
    const index = days.findIndex((d) => d.id === dayId);
    const day = days[index];
    const scheduled = week.some((slot) => slot === index);
    const ok = await confirm({
      title: `Delete ${day?.label.trim() || "this day"}?`,
      body:
        day && day.exercises.length > 0
          ? `${day.exercises.length} exercise${day.exercises.length === 1 ? "" : "s"} in this day will also be removed.`
          : "This day will be removed from the split.",
      detail: scheduled
        ? "Weekdays that trained this day become rest days. Other days keep their exercises."
        : "Other days keep their exercises.",
      confirmLabel: "Delete day",
      destructive: true,
    });
    if (!ok) return;
    const next = days.filter((d) => d.id !== dayId);
    setDays(next);
    if (autoWeek) {
      setWeek(suggestWeek(next.length));
    } else {
      // Drop the deleted day from the week and shift the later days down by one.
      setWeek((w) => w.map((slot) => (slot === null ? null : slot === index ? null : slot > index ? slot - 1 : slot)));
    }
  };

  const weekday = mondayIndex();
  const safeSlot = (slot: number | null) => (slot !== null && slot >= 0 && slot < days.length && days[slot] ? slot : null);
  const todaySlot = safeSlot(week[weekday] ?? null);
  const trainingCount = week.filter((slot) => safeSlot(slot) !== null).length;
  const emptyDay = days.some((d) => d.label.trim().length === 0 || d.exercises.length === 0);
  const problem =
    name.trim().length < 2
      ? "Give your split a name."
      : emptyDay
        ? "Every day needs a name and at least one exercise."
        : trainingCount === 0
          ? "Give at least one weekday a workout."
          : null;

  const setSlot = (slotWeekday: number, value: string) => {
    setAutoWeek(false);
    setWeek((w) => w.map((slot, i) => (i === slotWeekday ? (value === "" ? null : Number(value)) : slot)));
  };

  const save = (andStart: boolean) => {
    if (problem) return;
    const startIndex = andStart && todaySlot !== null ? todaySlot : undefined;
    const plan: TrainingPlan = {
      id: editId ?? uid("plan"),
      name: name.trim(),
      split,
      days: days.map((d) => ({
        ...d,
        label: d.label.trim(),
        exercises: d.exercises.map((e) => ({ ...e, reps: e.reps.trim() || "8–10" })),
      })),
      week: validWeek(week, days.length) ?? suggestWeek(days.length),
      createdAt: editId ? (plans.find((p) => p.id === editId)?.createdAt ?? Date.now()) : Date.now(),
    };
    if (editId) onUpdate(plan);
    else onCreate(plan);
    close();
    if (startIndex !== undefined) onStart(plan, startIndex);
  };

  const nextSlot = todaySlot === null ? nextTrainingSlot(week, weekday) : null;
  const nextDayIndex = nextSlot === null ? null : safeSlot(week[nextSlot] ?? null);
  const todayHint =
    todaySlot !== null
      ? `Today (${WEEKDAYS[weekday]}) trains ${days[todaySlot]?.label.trim() || "this day"}.`
      : nextSlot !== null && nextDayIndex !== null
        ? `Today (${WEEKDAYS[weekday]}) is a rest day. Next session: ${WEEKDAYS[nextSlot]} · ${days[nextDayIndex]?.label.trim() || "workout"}.`
        : "Every weekday is a rest day.";

  const editingPlan = editId ? plans.find((p) => p.id === editId) : undefined;

  return (
    <Modal open={open} onClose={close} title="Custom session + split" description={STEP_DESC[step]} wide>
      <div className="plan-flow">
        <p className="plan-step__count">
          <CalendarDays size={14} aria-hidden="true" /> {STEP_TITLE[step]}
          <span>{step === "pick" ? "Step 1 of 2" : "Step 2 of 2"}</span>
        </p>

        {step === "pick" && (
          <div className="plan-pick">
            {plans.length > 0 && (
              <>
                <p className="plan-step__label">Your saved splits</p>
                <div className="split-list">
                  {plans.map((plan) => {
                    const w = validWeek(plan.week, plan.days.length);
                    const labels = plan.days.map((d) => d.label);
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        className={`split-card ${activePick === `saved:${plan.id}` ? "is-active" : ""}`}
                        onClick={() => setPick(`saved:${plan.id}`)}
                        aria-pressed={activePick === `saved:${plan.id}`}
                      >
                        <span className="split-card__top">
                          <strong>{plan.name}</strong>
                          <em>{w ? `${w.filter((slot) => slot !== null).length} days a week` : "Rotating plan"}</em>
                        </span>
                        <span className="split-card__days">
                          {plan.days.map((d) => (
                            <i key={d.id}>
                              {d.label}
                              <b>{d.exercises.length}</b>
                            </i>
                          ))}
                        </span>
                        <small className="split-card__week">
                          {w ? weekText(w, labels) : "No weekdays set yet — pick it to choose your week."}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <p className="plan-step__label">Ready-made splits</p>
            <div className="split-list">
              {SPLITS.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={`split-card ${activePick === `split:${s.key}` ? "is-active" : ""}`}
                  onClick={() => setPick(`split:${s.key}`)}
                  aria-pressed={activePick === `split:${s.key}`}
                >
                  <span className="split-card__top">
                    <strong>{s.name}</strong>
                    <em>{s.cadence}</em>
                  </span>
                  <p>{s.blurb}</p>
                  <span className="split-card__days">
                    {s.days.map((d) => (
                      <i key={d.label}>{d.label}</i>
                    ))}
                  </span>
                  <small className="split-card__week">{weekText(s.week, s.days.map((d) => d.label))}</small>
                </button>
              ))}
            </div>

            <p className="plan-step__label">Or start from scratch</p>
            <button
              type="button"
              className={`split-card split-card--custom ${activePick === "custom" ? "is-active" : ""}`}
              onClick={() => setPick("custom")}
              aria-pressed={activePick === "custom"}
            >
              <span className="split-card__top">
                <strong>
                  <Plus size={15} aria-hidden="true" /> Build a custom split
                </strong>
                <em>Your days, your exercises</em>
              </span>
              <p>Add your own days, pick one or more exercises for each day, then choose which weekdays you train.</p>
            </button>

            <div className="plan-modal__foot">
              <p className="form-actions__hint">
                <Dumbbell size={14} aria-hidden="true" /> Next: weekdays and each day&rsquo;s exercises.
              </p>
              <button type="button" className="btn btn--primary" onClick={continueFromPick}>
                {activePick === "custom" ? "Build split" : "Choose weekdays"} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}

        {step === "plan" && (
          <div className="plan-week-edit">
            <label className="field">
              <span>Split name</span>
              <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push / Pull / Legs" />
            </label>

            {editingPlan && (
              <p className="plan-week-edit__note">
                Editing your saved “{editingPlan.name}”. Saving replaces its week and each day&rsquo;s exercises.
              </p>
            )}

            <p className="plan-step__label">Your week</p>
            <div className="week-edit" role="group" aria-label="Training week">
              {WEEKDAYS.map((label, i) => {
                const slot = week[i] ?? null;
                return (
                  <label
                    key={label}
                    className={`week-edit__row ${slot === null ? "is-rest" : ""} ${i === weekday ? "is-today" : ""}`}
                  >
                    <span className="week-edit__day">
                      {label}
                      {i === weekday && <em>today</em>}
                    </span>
                    <select
                      value={slot === null ? "" : String(slot)}
                      aria-label={`${label} session`}
                      onChange={(e) => setSlot(i, e.target.value)}
                    >
                      <option value="">Rest</option>
                      {days.map((d, di) => (
                        <option key={d.id} value={di}>
                          {di + 1}. {d.label.trim() || "Day " + (di + 1)}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>

            <div className="week-edit__foot">
              <span>
                <strong>{trainingCount}</strong> training · <strong>{7 - trainingCount}</strong> rest
              </span>
              <button
                type="button"
                className="text-btn"
                onClick={() => {
                  setAutoWeek(true);
                  setWeek(suggestWeek(days.length));
                }}
              >
                Suggest a week
              </button>
            </div>

            <p className="plan-step__label plan-step__label--days">Days &amp; exercises</p>
            <div className="plan-day-list">
              {days.map((day, dayIndex) => (
                <section className="plan-day" key={day.id}>
                  <div className="plan-day__head">
                    <span className="plan-day__num">{String(dayIndex + 1).padStart(2, "0")}</span>
                    <label className="field field--tight">
                      <span>Day label</span>
                      <input
                        value={day.label}
                        maxLength={24}
                        onChange={(e) => patchDay(day.id, (d) => ({ ...d, label: e.target.value }))}
                        placeholder="Push, Legs, Upper…"
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${day.label || "day"}`}
                      onClick={() => void removeDay(day.id)}
                      disabled={days.length === 1}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  {day.exercises.length === 0 ? (
                    <p className="plan-day__empty">No exercises yet — pick one below.</p>
                  ) : (
                    <ul className="plan-ex-list">
                      {day.exercises.map((ex) => (
                        <li key={ex.exerciseId}>
                          <div className="plan-ex-list__name">
                            <strong>{EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId}</strong>
                            <small>
                              {GROUP_LABEL[EXERCISE_MAP[ex.exerciseId]?.group ?? "push"]} · {EXERCISE_MAP[ex.exerciseId]?.equipment}
                            </small>
                          </div>
                          <Stepper
                            label={`${EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId} sets`}
                            value={ex.sets}
                            min={1}
                            max={10}
                            onChange={(sets) =>
                              patchDay(day.id, (d) => ({
                                ...d,
                                exercises: d.exercises.map((e) => (e.exerciseId === ex.exerciseId ? { ...e, sets } : e)),
                              }))
                            }
                            suffix="sets"
                          />
                          <input
                            className="plan-ex-list__reps"
                            value={ex.reps}
                            maxLength={8}
                            aria-label={`${EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId} reps`}
                            onChange={(e) =>
                              patchDay(day.id, (d) => ({
                                ...d,
                                exercises: d.exercises.map((item) =>
                                  item.exerciseId === ex.exerciseId ? { ...item, reps: e.target.value } : item,
                                ),
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Remove ${EXERCISE_MAP[ex.exerciseId]?.name ?? "exercise"}`}
                            onClick={() => void removeExercise(day.id, ex.exerciseId)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <label className="plan-day__add">
                    <Plus size={14} />
                    <select
                      value=""
                      aria-label={`Add an exercise to ${day.label || "this day"}`}
                      onChange={(e) => {
                        addExercise(day.id, e.target.value);
                        e.target.value = "";
                      }}
                    >
                      <option value="">Add an exercise…</option>
                      {EXERCISES.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.name} · {GROUP_LABEL[ex.group]}
                        </option>
                      ))}
                    </select>
                  </label>
                </section>
              ))}
            </div>

            <button type="button" className="btn btn--ghost plan-add-day" onClick={addDay} disabled={days.length >= 10}>
              <Plus size={15} /> Add a day
            </button>

            <div className="plan-modal__foot">
              <p className="form-actions__hint">
                {problem ?? (
                  <>
                    <CalendarDays size={14} aria-hidden="true" /> {todayHint}
                  </>
                )}
              </p>
              <div className="plan-modal__buttons">
                <button type="button" className="btn btn--ghost" onClick={() => setStep("pick")}>
                  <ArrowLeft size={15} /> Back
                </button>
                {todaySlot !== null && (
                  <button type="button" className="btn btn--ghost" onClick={() => save(true)} disabled={Boolean(problem)}>
                    <Play size={15} /> Save &amp; start today
                  </button>
                )}
                <button type="button" className="btn btn--primary" onClick={() => save(false)} disabled={Boolean(problem)}>
                  <Check size={16} /> {editId ? "Save changes" : "Save split"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
