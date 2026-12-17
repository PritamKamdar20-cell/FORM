import { useState } from "react";
import { ArrowRight, Check, Dumbbell, Plus, Trash2 } from "lucide-react";
import type { PlanDay, SplitKey, TrainingPlan } from "../types";
import { EXERCISES, EXERCISE_MAP, GROUP_LABEL } from "../data/exercises";
import { SPLITS, makeDay, planFromSplit } from "../data/plans";
import { Modal, Stepper } from "./ui";
import { useConfirm } from "../lib/confirm";
import { uid } from "../lib/calc";

export function PlanBuilder({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (plan: TrainingPlan) => void;
}) {
  const confirm = useConfirm();
  const [tab, setTab] = useState<"split" | "custom">("split");
  const [split, setSplit] = useState<SplitKey>("ppl");
  const [name, setName] = useState("");
  const [days, setDays] = useState<PlanDay[]>(() => [makeDay("Day 1", [{ exerciseId: "squat", sets: 3, reps: "8–10" }])]);

  const close = () => {
    onClose();
    setTab("split");
    setName("");
    setDays([makeDay("Day 1", [{ exerciseId: "squat", sets: 3, reps: "8–10" }])]);
  };

  const useSplit = () => {
    const plan = planFromSplit(split);
    if (plan) {
      onCreate(plan);
      close();
    }
  };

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

  const removeDay = async (dayId: string) => {
    const day = days.find((d) => d.id === dayId);
    const ok = await confirm({
      title: `Delete ${day?.label || "this day"}?`,
      body:
        day && day.exercises.length > 0
          ? `${day.exercises.length} exercise${day.exercises.length === 1 ? "" : "s"} in this day will also be removed.`
          : "This day will be removed from the plan.",
      confirmLabel: "Delete day",
      destructive: true,
    });
    if (!ok) return;
    setDays((list) => list.filter((d) => d.id !== dayId));
  };

  const namedDays = days.filter((d) => d.label.trim().length > 0);
  const filledDays = namedDays.filter((d) => d.exercises.length > 0);
  const problem =
    name.trim().length < 2
      ? "Give the plan a name."
      : days.length === 0
        ? "Add at least one day."
        : filledDays.length !== days.length
          ? "Every day needs a name and at least one exercise."
          : null;

  const saveCustom = () => {
    if (problem) return;
    onCreate({
      id: uid("plan"),
      name: name.trim(),
      split: null,
      days: days.map((d) => ({
        ...d,
        label: d.label.trim(),
        exercises: d.exercises.map((e) => ({ ...e, reps: e.reps.trim() || "8–10" })),
      })),
      createdAt: Date.now(),
    });
    close();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Build a training plan"
      description="Use a proven split or lay out your own week. A plan rotates through its days each session."
      wide
    >
      <div className="plan-tabs" role="tablist" aria-label="Plan type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "split"}
          className={tab === "split" ? "is-active" : ""}
          onClick={() => setTab("split")}
        >
          Start from a split
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "custom"}
          className={tab === "custom" ? "is-active" : ""}
          onClick={() => setTab("custom")}
        >
          Build my own
        </button>
      </div>

      {tab === "split" ? (
        <div className="split-list">
          {SPLITS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`split-card ${split === s.key ? "is-active" : ""}`}
              onClick={() => setSplit(s.key)}
              aria-pressed={split === s.key}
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
            </button>
          ))}
          <div className="plan-modal__foot">
            <p className="form-actions__hint">Exercises and set counts come from the session library — edit any day later by building your own.</p>
            <button className="btn btn--primary" onClick={useSplit}>
              <Check size={16} /> Use this split
            </button>
          </div>
        </div>
      ) : (
        <div className="plan-custom">
          <label className="field">
            <span>Plan name</span>
            <input
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Winter strength block"
            />
          </label>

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
                          <small>{GROUP_LABEL[EXERCISE_MAP[ex.exerciseId]?.group ?? "push"]} · {EXERCISE_MAP[ex.exerciseId]?.equipment}</small>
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

          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setDays((list) => [...list, makeDay(`Day ${list.length + 1}`)])}
            disabled={days.length >= 10}
          >
            <Plus size={15} /> Add a day
          </button>

          <div className="plan-modal__foot">
            <p className="form-actions__hint">
              {problem ?? <><Dumbbell size={14} /> {filledDays.length} day{filledDays.length === 1 ? "" : "s"} · saves to this device and your account.</>}
            </p>
            <button className="btn btn--primary" onClick={saveCustom} disabled={Boolean(problem)}>
              <Check size={16} /> Save plan <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
