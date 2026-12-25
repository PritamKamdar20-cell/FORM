import { useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Dumbbell, Play, Plus, Trash2 } from "lucide-react";
import type { PlanDay, PlanWeek, SplitKey, TrainingPlan } from "../types";
import { EXERCISES, EXERCISE_MAP, GROUP_LABEL } from "../data/exercises";
import { SPLITS, WEEKDAYS, makeDay, mondayIndex, planFromSplit, suggestWeek, validWeek } from "../data/plans";
import { Modal, Stepper } from "./ui";
import { useConfirm } from "../lib/confirm";
import { uid } from "../lib/calc";

type Step = "pick" | "days" | "week";

const STEP_TITLE: Record<Step, string> = {
  pick: "Pick a split",
  days: "Build the days",
  week: "Plan your week",
};

const STEP_DESC: Record<Step, string> = {
  pick: "Use a split you already saved, start from a ready-made one, or build your own. Next you choose which weekdays you train.",
  days: "Name your split and lay out its days. Each day is one workout session.",
  week: "Choose what you do on each weekday. Your card then recommends today's session — or a rest day.",
};

/** "Mon Push · Tue Pull · Wed Legs · Thu Rest …" for a Mon–Sun week. */
function weekText(week: PlanWeek, labels: string[]): string {
  return week
    .map((slot, i) => `${WEEKDAYS[i]} ${slot === null ? "Rest" : (labels[slot] ?? "Rest")}`)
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
  /** Splits already saved on this device — offered first so one can be reused or have its week edited. */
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
  const [customName, setCustomName] = useState("");
  const [customDays, setCustomDays] = useState<PlanDay[]>(() => [makeDay("Day 1", [{ exerciseId: "squat", sets: 3, reps: "8–10" }])]);
  const [editId, setEditId] = useState<string | null>(null);
  /** True when the week step was reached through the custom-days step ("Back" returns there). */
  const [fromCustom, setFromCustom] = useState(false);
  const [split, setSplit] = useState<SplitKey | null>(null);
  const [name, setName] = useState("");
  const [days, setDays] = useState<PlanDay[]>([]);
  const [week, setWeek] = useState<PlanWeek>(() => suggestWeek(1));

  const defaultPick = plans[0] ? `saved:${plans[0].id}` : `split:${SPLITS[0].key}`;
  const activePick = pick || defaultPick;

  const resetCustomDays = () => setCustomDays([makeDay("Day 1", [{ exerciseId: "squat", sets: 3, reps: "8–10" }])]);

  const close = () => {
    onClose();
    setStep("pick");
    setPick("");
    setCustomName("");
    resetCustomDays();
    setEditId(null);
    setFromCustom(false);
    setSplit(null);
    setName("");
    setDays([]);
    setWeek(suggestWeek(1));
  };

  /* ---------- step 1: pick a split ---------- */

  const continueFromPick = () => {
    if (activePick === "custom") {
      setEditId(null);
      setFromCustom(true);
      setStep("days");
      return;
    }
    const saved = plans.find((p) => `saved:${p.id}` === activePick);
    if (saved) {
      setEditId(saved.id);
      setFromCustom(false);
      setSplit(saved.split);
      setName(saved.name);
      setDays(saved.days);
      setWeek(validWeek(saved.week, saved.days.length) ?? suggestWeek(saved.days.length));
      setStep("week");
      return;
    }
    const builtIn = SPLITS.find((s) => `split:${s.key}` === activePick);
    const plan = builtIn ? planFromSplit(builtIn.key) : null;
    if (!builtIn || !plan) return;
    setEditId(null);
    setFromCustom(false);
    setSplit(builtIn.key);
    setName(plan.name);
    setDays(plan.days);
    setWeek(validWeek(plan.week, plan.days.length) ?? suggestWeek(plan.days.length));
    setStep("week");
  };

  /* ---------- step 2: build custom days ---------- */

  const patchCustomDay = (dayId: string, patch: (day: PlanDay) => PlanDay) =>
    setCustomDays((list) => list.map((d) => (d.id === dayId ? patch(d) : d)));

  const addExercise = (dayId: string, exerciseId: string) => {
    if (!exerciseId) return;
    patchCustomDay(dayId, (day) =>
      day.exercises.some((e) => e.exerciseId === exerciseId)
        ? day
        : { ...day, exercises: [...day.exercises, { exerciseId, sets: 3, reps: "8–10" }] },
    );
  };

  const removeExercise = async (dayId: string, exerciseId: string) => {
    const day = customDays.find((d) => d.id === dayId);
    const ok = await confirm({
      title: `Remove ${EXERCISE_MAP[exerciseId]?.name ?? "this exercise"}?`,
      body: `It will be taken out of ${day?.label || "this day"}. Other days stay as they are.`,
      detail: "You can add it back before saving.",
      confirmLabel: "Remove exercise",
      destructive: true,
    });
    if (!ok) return;
    patchCustomDay(dayId, (d) => ({ ...d, exercises: d.exercises.filter((e) => e.exerciseId !== exerciseId) }));
  };

  const removeDay = async (dayId: string) => {
    const day = customDays.find((d) => d.id === dayId);
    const ok = await confirm({
      title: `Delete ${day?.label || "this day"}?`,
      body:
        day && day.exercises.length > 0
          ? `${day.exercises.length} exercise${day.exercises.length === 1 ? "" : "s"} in this day will also be removed.`
          : "This day will be removed from the split.",
      confirmLabel: "Delete day",
      destructive: true,
    });
    if (!ok) return;
    setCustomDays((list) => list.filter((d) => d.id !== dayId));
  };

  const customProblem =
    customName.trim().length < 2
      ? "Give your split a name."
      : customDays.length === 0
        ? "Add at least one day."
        : customDays.some((d) => d.label.trim().length === 0 || d.exercises.length === 0)
          ? "Every day needs a name and at least one exercise."
          : null;

  const continueFromDays = () => {
    if (customProblem) return;
    setEditId(null);
    setFromCustom(true);
    setSplit(null);
    setName(customName.trim());
    setDays(customDays.map((d) => ({ ...d, label: d.label.trim() })));
    setWeek(suggestWeek(customDays.length));
    setStep("week");
  };

  /* ---------- step 3: the week ---------- */

  const todayIdx = mondayIndex();
  const todaySlot = week[todayIdx] ?? null;
  const trainingCount = week.filter((slot) => slot !== null).length;
  const nameProblem =
    name.trim().length < 2
      ? "Give your split a name."
      : trainingCount === 0
        ? "Give at least one weekday a workout."
        : null;

  const setSlot = (weekday: number, value: string) =>
    setWeek((w) => w.map((slot, i) => (i === weekday ? (value === "" ? null : Number(value)) : slot)));

  const save = (andStart: boolean) => {
    if (nameProblem) return;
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
      week: validWeek(week, days.length) ?? [...week],
      createdAt: editId ? (plans.find((p) => p.id === editId)?.createdAt ?? Date.now()) : Date.now(),
    };
    if (editId) onUpdate(plan);
    else onCreate(plan);
    close();
    if (startIndex !== undefined) onStart(plan, startIndex);
  };

  const nextSlot = todaySlot === null ? nextTrainingSlot(week, todayIdx) : null;
  const todayHint =
    todaySlot !== null
      ? `Today (${WEEKDAYS[todayIdx]}) trains ${days[todaySlot]?.label ?? "your first day"}.`
      : nextSlot !== null
        ? `Today (${WEEKDAYS[todayIdx]}) is a rest day. Next session: ${WEEKDAYS[nextSlot]} · ${days[week[nextSlot] as number]?.label ?? ""}.`
        : "Every weekday is a rest day.";

  const editingPlan = editId ? plans.find((p) => p.id === editId) : undefined;

  return (
    <Modal open={open} onClose={close} title="Custom session + split" description={STEP_DESC[step]} wide>
      <div className="plan-flow">
        <p className="plan-step__count">
          <CalendarDays size={14} aria-hidden="true" /> {STEP_TITLE[step]}
          <span>
            {step === "pick" ? "Step 1" : step === "days" ? "Step 2 of 3" : fromCustom ? "Step 3 of 3" : "Step 2 of 2"}
          </span>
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
                            <i key={d.id}>{d.label}</i>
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
              <p>Add your own days and pick each exercise from the library. Then choose which weekdays you train.</p>
            </button>

            <div className="plan-modal__foot">
              <p className="form-actions__hint">
                <Dumbbell size={14} aria-hidden="true" /> Next: choose what you do each weekday.
              </p>
              <button type="button" className="btn btn--primary" onClick={continueFromPick}>
                {activePick === "custom" ? "Build days" : "Choose weekdays"} <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}

        {step === "days" && (
          <div className="plan-custom">
            <label className="field">
              <span>Split name</span>
              <input
                value={customName}
                maxLength={40}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Home dumbbell split"
              />
            </label>

            <div className="plan-day-list">
              {customDays.map((day, dayIndex) => (
                <section className="plan-day" key={day.id}>
                  <div className="plan-day__head">
                    <span className="plan-day__num">{String(dayIndex + 1).padStart(2, "0")}</span>
                    <label className="field field--tight">
                      <span>Day label</span>
                      <input
                        value={day.label}
                        maxLength={24}
                        onChange={(e) => patchCustomDay(day.id, (d) => ({ ...d, label: e.target.value }))}
                        placeholder="Push, Legs, Upper…"
                      />
                    </label>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${day.label || "day"}`}
                      onClick={() => void removeDay(day.id)}
                      disabled={customDays.length === 1}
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
                              patchCustomDay(day.id, (d) => ({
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
                              patchCustomDay(day.id, (d) => ({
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

            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setCustomDays((list) => [...list, makeDay(`Day ${list.length + 1}`)])}
              disabled={customDays.length >= 10}
            >
              <Plus size={15} /> Add a day
            </button>

            <div className="plan-modal__foot">
              <p className="form-actions__hint">
                {customProblem ?? (
                  <>
                    <Dumbbell size={14} aria-hidden="true" /> {customDays.length} day{customDays.length === 1 ? "" : "s"} · next:
                    choose your weekdays.
                  </>
                )}
              </p>
              <div className="plan-modal__buttons">
                <button type="button" className="btn btn--ghost" onClick={() => setStep("pick")}>
                  <ArrowLeft size={15} /> Back
                </button>
                <button type="button" className="btn btn--primary" onClick={continueFromDays} disabled={Boolean(customProblem)}>
                  Choose weekdays <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "week" && (
          <div className="plan-week-edit">
            <label className="field">
              <span>Split name</span>
              <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push / Pull / Legs" />
            </label>

            {editingPlan && (
              <p className="plan-week-edit__note">
                Editing your saved “{editingPlan.name}”. Saving replaces its days and week.
              </p>
            )}

            <div className="week-edit" role="group" aria-label="Training week">
              {WEEKDAYS.map((label, i) => {
                const slot = week[i] ?? null;
                return (
                  <label
                    key={label}
                    className={`week-edit__row ${slot === null ? "is-rest" : ""} ${i === todayIdx ? "is-today" : ""}`}
                  >
                    <span className="week-edit__day">
                      {label}
                      {i === todayIdx && <em>today</em>}
                    </span>
                    <select
                      value={slot === null ? "" : String(slot)}
                      aria-label={`${label} session`}
                      onChange={(e) => setSlot(i, e.target.value)}
                    >
                      <option value="">Rest</option>
                      {days.map((d, di) => (
                        <option key={d.id} value={di}>
                          {di + 1}. {d.label}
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
              <button type="button" className="text-btn" onClick={() => setWeek(suggestWeek(days.length))}>
                Suggest a week
              </button>
            </div>

            <div className="plan-modal__foot">
              <p className="form-actions__hint">
                {nameProblem ?? (
                  <>
                    <CalendarDays size={14} aria-hidden="true" /> {todayHint}
                  </>
                )}
              </p>
              <div className="plan-modal__buttons">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setStep(fromCustom ? "days" : "pick")}
                >
                  <ArrowLeft size={15} /> Back
                </button>
                {todaySlot !== null && (
                  <button type="button" className="btn btn--ghost" onClick={() => save(true)} disabled={Boolean(nameProblem)}>
                    <Play size={15} /> Save &amp; start today
                  </button>
                )}
                <button type="button" className="btn btn--primary" onClick={() => save(false)} disabled={Boolean(nameProblem)}>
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
