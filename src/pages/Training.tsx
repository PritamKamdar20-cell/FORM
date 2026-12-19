import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Eye,
  Dumbbell,
  Flame,
  ListChecks,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import type { Exercise, ExerciseGroup, SessionTemplate, TrainingPlan } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import {
  dayKey,
  lastNDays,
  pct,
  prettyDate,
  prettyDateKey,
  totalSets,
  uid,
  volumeOf,
  weekdayShort,
} from "../lib/calc";
import { EXERCISES, EXERCISE_MAP, GROUP_LABEL, filterExercises, sessionPreview, suggestTemplate } from "../data/exercises";
import { SPLITS, nextPlanDay, planDaysDone } from "../data/plans";
import { PlanBuilder } from "../components/PlanBuilder";
import { ActivityLog } from "../components/ActivityLog";
import { FormDemo } from "../components/FormDemo";
import { GuidePanel } from "../components/GuidePanel";
import { exerciseGuide } from "../data/exerciseGuides";
import { SuccessBurst } from "../components/SuccessBurst";
import { Chip, EmptyState, Meter, MiniBars, Modal, Ring, SectionHead, Stepper } from "../components/ui";
import { useConfirm } from "../lib/confirm";

const GROUPS: ("all" | ExerciseGroup)[] = ["all", "push", "pull", "legs", "core", "cardio", "mobility", "yoga"];

function playBeep() {
  try {
    const win = window as Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const Ctx = win.AudioContext ?? win.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.55);
    window.setTimeout(() => void ctx.close(), 800);
  } catch {
    // Sound is a bonus; timers still work without it.
  }
}

export function Training({ state, profile, update, notify }: PageAPI) {
  const askConfirm = useConfirm();
  const today = dayKey();
  const active = state.active;
  const suggestion = suggestTemplate(profile, today);

  const [filter, setFilter] = useState<"all" | ExerciseGroup>("all");
  const [libQuery, setLibQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(10);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState(90);
  const [restLeft, setRestLeft] = useState(0);
  const [tick, setTick] = useState(Date.now());
  const [confirm, setConfirm] = useState<null | "finish" | "discard">(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planSaved, setPlanSaved] = useState<string | null>(null);
  const [demo, setDemo] = useState<Exercise | null>(null);

  const inSession = active?.exercises.map((e) => e.exerciseId) ?? [];
  const currentExerciseId = selected && EXERCISE_MAP[selected] ? selected : inSession[0] ?? "";
  const currentExercise = EXERCISE_MAP[currentExerciseId];

  useEffect(() => {
    if (!active) {
      setRestEnd(null);
      return;
    }
    const id = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!restEnd) return;
    const updateLeft = () => {
      const left = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000));
      setRestLeft(left);
      if (left <= 0) {
        setRestEnd(null);
        playBeep();
      }
    };
    updateLeft();
    const id = window.setInterval(updateLeft, 250);
    return () => window.clearInterval(id);
  }, [restEnd]);

  useEffect(() => {
    if (!currentExerciseId) return;
    const last = [...state.workouts]
      .reverse()
      .flatMap((w) => w.exercises)
      .find((e) => e.exerciseId === currentExerciseId && e.sets.length > 0);
    if (last) {
      const lastSet = last.sets[last.sets.length - 1];
      setWeight(lastSet.weight);
      setReps(lastSet.reps);
    } else {
      setWeight(currentExercise?.equipment === "Bodyweight" || currentExercise?.equipment === "Mat" ? 0 : 20);
      setReps(10);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentExerciseId]);

  const elapsed = active ? Math.max(0, Math.floor((tick - active.startedAt) / 1000)) : 0;
  const elapsedLabel = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  const activeSets = active ? totalSets(active) : 0;
  const activeVolume = active ? volumeOf(active) : 0;
  const sessionStarted = Boolean(active);

  const todaySessions = state.workouts.filter((w) => w.date === today);
  const todaySets = todaySessions.reduce((s, w) => s + totalSets(w), 0) + activeSets;

  const startRest = (seconds: number) => {
    setRestTotal(seconds);
    setRestLeft(seconds);
    setRestEnd(Date.now() + seconds * 1000);
  };

  const startTemplate = (template: SessionTemplate) => {
    update((s) => ({
      ...s,
      active: {
        title: template.title,
        startedAt: Date.now(),
        rest: template.rest,
        exercises: template.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [] })),
      },
    }));
    setSelected(template.exercises[0]?.exerciseId ?? "");
    setRestEnd(null);
    notify(`“${template.title}” started. Log the first set.`);
  };

  const startPlan = (plan: TrainingPlan) => {
    const next = nextPlanDay(plan, state.workouts);
    if (!next) {
      notify("This plan has no days yet.", "warn");
      return;
    }
    if (active) {
      notify("Finish or discard the current session before starting a plan day.", "warn");
      return;
    }
    update((s) => ({
      ...s,
      active: {
        title: `${plan.name} · ${next.day.label}`,
        startedAt: Date.now(),
        rest: 90,
        planId: plan.id,
        planDayId: next.day.id,
        exercises: next.day.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [] })),
      },
    }));
    setSelected(next.day.exercises[0]?.exerciseId ?? "");
    setRestEnd(null);
    notify(`“${next.day.label}” started from ${plan.name}.`);
  };

  const createPlan = (plan: TrainingPlan) => {
    update((s) => ({ ...s, plans: [plan, ...s.plans] }));
    setPlanSaved(plan.name);
    notify(`“${plan.name}” saved. Start it whenever you are ready.`);
  };

  const removePlan = async (plan: TrainingPlan) => {
    const ok = await askConfirm({
      title: `Delete “${plan.name}”?`,
      body: `${plan.days.length} day${plan.days.length === 1 ? "" : "s"} of planned work will be removed.`,
      detail: "Sessions you already logged stay in your history.",
      confirmLabel: "Delete plan",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== plan.id) }));
    notify("Plan deleted.", "warn");
  };

  const startWithExercise = (exerciseId: string) => {
    update((s) => ({
      ...s,
      active: { title: "Custom session", startedAt: Date.now(), rest: 90, exercises: [{ exerciseId, sets: [] }] },
    }));
    setSelected(exerciseId);
    notify("Custom session started. Add sets as you go.");
  };

  const startEmpty = () => {
    update((s) => ({
      ...s,
      active: { title: "Custom session", startedAt: Date.now(), rest: 90, exercises: [{ exerciseId: "squat", sets: [] }] },
    }));
    setSelected("squat");
    notify("Custom session ready. Swap the exercise in the logger.");
  };

  const chooseExercise = (value: string) => {
    if (!active) return;
    if (value.startsWith("lib:")) {
      const id = value.slice(4);
      update((s) => {
        if (!s.active) return s;
        if (s.active.exercises.some((e) => e.exerciseId === id)) return s;
        return { ...s, active: { ...s.active, exercises: [...s.active.exercises, { exerciseId: id, sets: [] }] } };
      });
      setSelected(id);
      notify(`${EXERCISE_MAP[id]?.name ?? "Exercise"} added to this session.`);
    } else {
      setSelected(value);
    }
  };

  const logSet = () => {
    if (!active) {
      notify("Start a session before logging sets.", "warn");
      return;
    }
    if (!currentExerciseId) {
      notify("Choose an exercise first.", "warn");
      return;
    }
    const w = Math.max(0, Number(weight) || 0);
    const r = Math.max(1, Math.round(Number(reps) || 1));
    update((s) => {
      if (!s.active) return s;
      const exists = s.active.exercises.some((e) => e.exerciseId === currentExerciseId);
      const exercises = exists
        ? s.active.exercises.map((e) =>
            e.exerciseId === currentExerciseId ? { ...e, sets: [...e.sets, { reps: r, weight: w }] } : e,
          )
        : [...s.active.exercises, { exerciseId: currentExerciseId, sets: [{ reps: r, weight: w }] }];
      return { ...s, active: { ...s.active, exercises } };
    });
    setSelected(currentExerciseId);
    startRest(active.rest ?? 90);
    notify(`Set logged — ${w > 0 ? `${w} kg × ` : ""}${r} reps. Rest ${active.rest ?? 90}s.`);
  };

  const removeSet = async (exerciseId: string, index: number) => {
    const exercise = active?.exercises.find((e) => e.exerciseId === exerciseId);
    const set = exercise?.sets[index];
    if (!exercise || !set) return;
    const ok = await askConfirm({
      title: "Delete this set?",
      body: `${EXERCISE_MAP[exerciseId]?.name ?? "Exercise"} — ${set.weight > 0 ? `${set.weight} kg × ` : ""}${set.reps} reps.`,
      detail: "The rest of the session stays as it is.",
      confirmLabel: "Delete set",
      destructive: true,
    });
    if (!ok) return;
    update((s) => {
      if (!s.active) return s;
      return {
        ...s,
        active: {
          ...s.active,
          exercises: s.active.exercises.map((e) =>
            e.exerciseId === exerciseId ? { ...e, sets: e.sets.filter((_, i) => i !== index) } : e,
          ),
        },
      };
    });
    notify("Set deleted.");
  };

  const removeExercise = async (exerciseId: string) => {
    const exercise = active?.exercises.find((e) => e.exerciseId === exerciseId);
    const ok = await askConfirm({
      title: `Remove ${EXERCISE_MAP[exerciseId]?.name ?? "exercise"}?`,
      body: exercise && exercise.sets.length > 0
        ? `${exercise.sets.length} logged set${exercise.sets.length === 1 ? "" : "s"} for this movement will also be deleted.`
        : "This movement will be taken out of the current session.",
      confirmLabel: "Remove exercise",
      destructive: true,
    });
    if (!ok) return;
    update((s) => {
      if (!s.active) return s;
      return { ...s, active: { ...s.active, exercises: s.active.exercises.filter((e) => e.exerciseId !== exerciseId) } };
    });
    notify("Exercise removed from the session.");
  };

  const finishSession = () => {
    if (!active) return;
    const cleaned = {
      ...active,
      exercises: active.exercises.filter((e) => e.sets.length > 0),
    };
    if (cleaned.exercises.length === 0) {
      notify("Log at least one set before finishing.", "warn");
      setConfirm(null);
      return;
    }
    const volume = Math.round(volumeOf(cleaned));
    update((s) => ({
      ...s,
      active: null,
      workouts: [
        ...s.workouts,
        {
          id: uid("wo"),
          date: today,
          title: cleaned.title,
          exercises: cleaned.exercises,
          startedAt: cleaned.startedAt,
          ...(cleaned.planId ? { planId: cleaned.planId } : {}),
        },
      ],
    }));
    setConfirm(null);
    setRestEnd(null);
    setSelected("");
    notify(`Session saved — ${totalSets(cleaned)} sets, ${volume.toLocaleString()} kg of work.`);
  };

  const discardSession = () => {
    update((s) => ({ ...s, active: null }));
    setConfirm(null);
    setRestEnd(null);
    setSelected("");
    notify("Session discarded.", "warn");
  };

  const library = useMemo(() => filterExercises(EXERCISES, filter, libQuery), [filter, libQuery]);
  const libraryFiltered = filter !== "all" || libQuery.trim().length > 0;

  const week = lastNDays(7);
  const weekSets = week.map((d) => ({
    label: weekdayShort(d),
    value: state.workouts.filter((w) => w.date === d).reduce((s, w) => s + totalSets(w), 0),
  }));
  const history = [...state.workouts].sort(
    (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0) || b.date.localeCompare(a.date),
  );

  const bestSet = useMemo(() => {
    let best = 0;
    for (const w of state.workouts) {
      for (const e of w.exercises) {
        for (const set of e.sets) best = Math.max(best, set.weight);
      }
    }
    return best;
  }, [state.workouts]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Training · {prettyDate()}</p>
          <h1>
            Do the work.
            <span className="page-head__sub">Sets, reps and a plan you can follow.</span>
          </h1>
        </div>
        <div className="head-badges">
          <div className="streak-pill">
            <Flame size={15} />
            <span><strong>{todaySets}</strong> sets today</span>
          </div>
          {!sessionStarted && (
            <button className="btn btn--ink" onClick={startEmpty}>
              <Dumbbell size={16} /> Custom session
            </button>
          )}
        </div>
      </header>

      {active ? (
        <section className="panel active-session">
          <div className="active-session__head">
            <div>
              <p className="kicker"><span className="live-dot" /> Session live · {elapsedLabel}</p>
              <h2>{active.title}</h2>
            </div>
            <div className="active-stats">
              <div><strong>{activeSets}</strong><span>sets</span></div>
              <div><strong>{Math.round(activeVolume).toLocaleString()}</strong><span>kg volume</span></div>
              <div><strong>{active.exercises.length}</strong><span>moves</span></div>
            </div>
          </div>

          <div className="active-session__grid">
            <div className="active-exercises">
              {active.exercises.map((ex) => {
                const info = EXERCISE_MAP[ex.exerciseId];
                const isCurrent = ex.exerciseId === currentExerciseId;
                return (
                  <div className={`active-exercise ${isCurrent ? "is-current" : ""}`} key={ex.exerciseId}>
                    <button className="active-exercise__pick" onClick={() => setSelected(ex.exerciseId)}>
                      <span className="active-exercise__group">{info ? GROUP_LABEL[info.group] : "Move"}</span>
                      <strong>{info?.name ?? ex.exerciseId}</strong>
                      <small>{ex.sets.length} sets logged</small>
                    </button>
                    <div className="set-pills">
                      {ex.sets.map((set, i) => (
                        <button key={i} className="set-pill" onClick={() => void removeSet(ex.exerciseId, i)} title="Delete this set">
                          {set.weight > 0 ? `${set.weight}×${set.reps}` : `${set.reps} reps`}
                          <X size={10} />
                        </button>
                      ))}
                      {ex.sets.length === 0 && <span className="set-pill set-pill--empty">No sets yet</span>}
                    </div>
                    <button className="icon-btn active-exercise__remove" onClick={() => void removeExercise(ex.exerciseId)} aria-label={`Remove ${info?.name ?? "exercise"}`} title="Remove this exercise">
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="set-logger">
              <div className="set-logger__head">
                <div>
                  <p className="kicker">Set logger</p>
                  <h3>Log the next one.</h3>
                </div>
                <span className="small-label">rest {active.rest ?? 90}s</span>
              </div>

              <label className="field field--tight">
                <span>Exercise</span>
                <select value={currentExerciseId} onChange={(e) => chooseExercise(e.target.value)}>
                  <optgroup label="In this session">
                    {active.exercises.map((e) => (
                      <option key={e.exerciseId} value={e.exerciseId}>
                        {EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Add another exercise">
                    {EXERCISES.filter((e) => !active.exercises.some((s) => s.exerciseId === e.id)).map((e) => (
                      <option key={e.id} value={`lib:${e.id}`}>
                        {e.name} · {GROUP_LABEL[e.group]}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>

              {currentExercise && (
                <p className="exercise-cue">
                  {currentExercise.cue}
                  <button type="button" className="text-btn exercise-cue__form" onClick={() => setDemo(currentExercise)}>
                    See form
                  </button>
                </p>
              )}

              {currentExercise && (
                <details className="logger-guide" key={currentExercise.id}>
                  <summary>
                    <span>
                      <ListChecks size={14} aria-hidden="true" /> Instructions, warning &amp; rules
                    </span>
                    <em>{exerciseGuide(currentExercise).instructions.length} steps</em>
                  </summary>
                  <GuidePanel compact guide={exerciseGuide(currentExercise)} />
                </details>
              )}

              <div className="logger-inputs">
                <div className="logger-input">
                  <span>Weight</span>
                  <Stepper label="weight" value={weight} onChange={setWeight} step={2.5} min={0} max={500} suffix="kg" />
                  <small>{weight === 0 ? "bodyweight" : "add 2.5 kg a side"}</small>
                </div>
                <div className="logger-input">
                  <span>Reps</span>
                  <Stepper label="reps" value={reps} onChange={setReps} step={1} min={1} max={100} suffix="reps" />
                  <small>aim for clean form</small>
                </div>
              </div>

              <button className="btn btn--primary btn--block" onClick={logSet}>
                <Check size={17} /> Log set
              </button>

              {restEnd ? (
                <div className="rest-timer">
                  <Ring value={restLeft} max={restTotal} size={64} stroke={6} color="var(--orange)">
                    <strong>{restLeft}</strong>
                    <span>sec</span>
                  </Ring>
                  <div>
                    <strong>Rest, then go again.</strong>
                    <p>Breathe through your nose. Shake the arms out.</p>
                  </div>
                  <div className="rest-timer__actions">
                    <button className="mini-action" onClick={() => startRest(restLeft + 30)}>+30s</button>
                    <button className="mini-action" onClick={() => setRestEnd(null)}>Skip</button>
                  </div>
                </div>
              ) : (
                <div className="rest-hint">
                  <Timer size={15} /> A {active.rest ?? 90}-second rest starts after each logged set.
                </div>
              )}

              <div className="active-session__actions">
                <button className="btn btn--ghost" onClick={() => setConfirm("discard")}>
                  Discard
                </button>
                <button className="btn btn--ink" onClick={() => setConfirm("finish")}>
                  Finish session <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="train-banner">
          <div className="train-banner__copy">
            <p className="kicker">{state.plans.length ? "Or train something else" : "Today's suggestion"}</p>
            <h2>{suggestion.title}</h2>
            <p className="train-banner__focus">{suggestion.focus} · {suggestion.minutes} min · {suggestion.rest}s rest</p>
            <div className="train-banner__meta">
              <span><Dumbbell size={15} /> {suggestion.exercises.length} exercises</span>
              <span><Timer size={15} /> ~{suggestion.minutes} min</span>
              <span><Flame size={15} /> {suggestion.intensity}</span>
            </div>
            <div className="train-banner__actions">
              <button className="btn btn--primary" onClick={() => startTemplate(suggestion)}>
                <Play size={16} /> Start session
              </button>
              <button className="btn btn--ghost-light" onClick={startEmpty}>
                Build my own
              </button>
            </div>
            <p className="train-banner__note">A {profile.goal === "lose" ? "cut-friendly" : profile.goal === "gain" ? "hypertrophy" : "balanced"} session, picked from your goal and the weekday. Change it any time.</p>
          </div>

          <div className="train-banner__list">
            <div className="train-banner__list-head">
              <span>The work</span>
              <span>Sets × reps</span>
            </div>
            {sessionPreview(suggestion).map((e, i) => (
              <div className="preview-row" key={`${e.id}-${i}`}>
                <span className="preview-row__index">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <strong>{e.name}</strong>
                  <small>{e.equipment} · {GROUP_LABEL[e.group]}</small>
                </div>
                <em>{e.sets} × {e.reps}</em>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel plan-panel">
        <SectionHead
          title="Your plans"
          hint="A split or your own days. Each finished session moves the plan to its next day."
        />
        {state.plans.length === 0 ? (
          <div className="plan-empty">
            <div>
              <strong>No plan yet.</strong>
              <p>
                Start with push/pull/legs, upper/lower or full body — or build your own days from the exercise
                library.
              </p>
            </div>
            <button className="btn btn--primary" onClick={() => setPlanOpen(true)}>
              <Plus size={16} /> Create a plan
            </button>
          </div>
        ) : (
          <>
            <div className="plan-grid">
              {state.plans.map((plan) => {
                const next = nextPlanDay(plan, state.workouts);
                const done = planDaysDone(plan, state.workouts);
                const splitName = /^winter arc\b/i.test(plan.name)
                  ? "Season"
                  : plan.split
                    ? (SPLITS.find((s) => s.key === plan.split)?.name ?? "Split")
                    : "Custom";
                return (
                  <article className="plan-card" key={plan.id}>
                    <div className="plan-card__top">
                      <div>
                        <span className="plan-card__badge">{splitName}</span>
                        <h3>{plan.name}</h3>
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${plan.name}`}
                        onClick={() => void removePlan(plan)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div className="plan-card__days">
                      {plan.days.map((day, i) => (
                        <span key={day.id} className={next?.index === i ? "is-next" : ""}>
                          {day.label}
                          <em>{day.exercises.length}</em>
                        </span>
                      ))}
                    </div>
                    <p className="plan-card__meta">
                      {done === 0 ? "Not started" : `${done} session${done === 1 ? "" : "s"} done`}
                      {next ? ` · next: ${next.day.label}` : ""}
                    </p>
                    <button
                      className="btn btn--ink btn--block"
                      onClick={() => startPlan(plan)}
                      disabled={Boolean(active) || !next}
                    >
                      <Play size={15} /> Start {next?.day.label ?? "plan"}
                    </button>
                  </article>
                );
              })}
            </div>
            <div className="plan-panel__actions">
              <button className="btn btn--ghost" onClick={() => setPlanOpen(true)}>
                <Plus size={15} /> New plan
              </button>
              <span>{state.plans.length} saved · split changes apply to new plans only</span>
            </div>
          </>
        )}
      </section>

      <ActivityLog state={state} profile={profile} update={update} notify={notify} />

      <div className="train-grid">
        <section className="panel library-panel">
          <SectionHead
            title="Exercise library"
            hint={active ? "Add any move to the live session." : "Browse moves and start a custom session."}
          />
          <label className="search-box library-search">
            <Search size={15} />
            <input
              type="search"
              value={libQuery}
              onChange={(e) => setLibQuery(e.target.value)}
              placeholder="Search exercises — name, muscle or equipment"
              aria-label="Search exercises"
            />
            {libQuery && (
              <button type="button" onClick={() => setLibQuery("")} aria-label="Clear exercise search">
                <X size={14} />
              </button>
            )}
          </label>
          <div className="filter-row">
            {GROUPS.map((g) => (
              <Chip key={g} active={filter === g} onClick={() => setFilter(g)}>
                {g === "all" ? "All moves" : GROUP_LABEL[g]}
              </Chip>
            ))}
          </div>
          {libraryFiltered && (
            <p className="library-count" role="status">
              Showing <strong>{library.length}</strong> of {EXERCISES.length} moves
              {libQuery.trim() && (
                <>
                  {" "}for “{libQuery.trim()}”
                  <button type="button" className="text-btn" onClick={() => { setLibQuery(""); setFilter("all"); }}>
                    Clear search
                  </button>
                </>
              )}
            </p>
          )}
          {library.length === 0 && (
            <p className="library-empty">
              No exercise matches “{libQuery.trim()}”{filter !== "all" ? ` in ${GROUP_LABEL[filter]}` : ""}. Try a different word, or{" "}
              <button type="button" className="text-btn" onClick={() => { setLibQuery(""); setFilter("all"); }}>
                clear the search
              </button>
              .
            </p>
          )}
          <div className="library-grid">
            {library.map((ex) => (
              <article className="library-card" key={ex.id}>
                <div className="library-card__top">
                  <span className={`group-tag group-tag--${ex.group}`}>{GROUP_LABEL[ex.group]}</span>
                  <span className="library-card__equip">{ex.equipment}</span>
                </div>
                <h3>{ex.name}</h3>
                <p>{ex.cue}</p>
                <div className="library-card__actions">
                  <button
                    className="text-btn"
                    onClick={() => (active ? chooseExercise(`lib:${ex.id}`) : startWithExercise(ex.id))}
                  >
                    {active ? <><Plus size={14} /> Add to session</> : <><Play size={13} /> Start with this</>}
                  </button>
                  <button className="text-btn" onClick={() => setDemo(ex)}>
                    <Eye size={13} /> Form
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="train-side">
          <section className="panel volume-panel">
            <SectionHead title="Sets this week" hint="Consistency beats intensity." />
            <MiniBars data={weekSets} target={12} unit=" sets" height={120} highlight={weekdayShort(today)} />
            <div className="volume-panel__foot">
              <div><strong>{weekSets.reduce((s, d) => s + d.value, 0)}</strong><span>sets logged</span></div>
              <div><strong>{state.workouts.length}</strong><span>all-time sessions</span></div>
              {bestSet > 0 && <div><strong>{bestSet} kg</strong><span>heaviest set</span></div>}
            </div>
          </section>

          <section className="panel history-panel">
            <SectionHead title="Session history" hint="Your logbook, newest first." />
            {history.length === 0 ? (
              <EmptyState
                title="No sessions yet"
                body="Start today's suggestion or build a custom session. Logged sets appear here."
              />
            ) : (
              <ul className="history-list">
                {history.slice(0, 8).map((w) => (
                  <li key={w.id}>
                    <div className="history-list__date">
                      <strong>{prettyDateKey(w.date).split(" ").slice(0, 2).join(" ")}</strong>
                      <span>{prettyDateKey(w.date).split(" ").slice(2).join(" ")}</span>
                    </div>
                    <div className="history-list__body">
                      <strong>{w.title}</strong>
                      <span>
                        {w.exercises.length} moves · {totalSets(w)} sets · {Math.round(volumeOf(w)).toLocaleString()} kg
                      </span>
                    </div>
                    <span className="history-list__pct">{Math.round(pct(totalSets(w), 15))}%</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel train-tip">
            <Sparkles size={17} />
            <h3>Rest is training.</h3>
            <p>
              {profile.goal === "lose"
                ? "Keep rest at 60–75 seconds on circuits, but do not rush heavy sets. Form first."
                : profile.goal === "gain"
                  ? "Take 2–3 minutes on your top sets. More rest means more quality reps."
                  : "90 seconds is a good default. Add time when your next set would fail on form."}
            </p>
            <Meter value={pct(todaySets, 15)} max={100} tone="orange" />
            <small>{todaySets}/15 sets today</small>
          </section>
        </aside>
      </div>

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === "finish" ? "Finish this session?" : "Discard this session?"}
        description={confirm === "finish" ? "It will be saved to your session history." : "Everything logged in this session will be lost."}
      >
        {active && (
          <div className="finish-summary">
            <div><span>Session</span><strong>{active.title}</strong></div>
            <div><span>Sets</span><strong>{activeSets}</strong></div>
            <div><span>Volume</span><strong>{Math.round(activeVolume).toLocaleString()} kg</strong></div>
            <div><span>Time</span><strong>{elapsedLabel}</strong></div>
          </div>
        )}
        <div className="confirm-actions">
          <button className="btn btn--ghost" onClick={() => setConfirm(null)}>
            <RotateCcw size={15} /> Keep going
          </button>
          {confirm === "finish" ? (
            <button className="btn btn--primary" onClick={finishSession}>
              <Check size={16} /> Save session
            </button>
          ) : (
            <button className="btn btn--danger" onClick={discardSession}>
              <Trash2 size={16} /> Discard
            </button>
          )}
        </div>
      </Modal>

      <Modal
        open={demo !== null}
        onClose={() => setDemo(null)}
        title={demo ? demo.name : "Form"}
        description={demo ? `${GROUP_LABEL[demo.group]} · ${demo.equipment} · instructions, warning, rules, photo form and working muscles` : undefined}
        wide
      >
        {demo && <FormDemo exercise={demo} />}
      </Modal>

      <PlanBuilder open={planOpen} onClose={() => setPlanOpen(false)} onCreate={createPlan} />
      <SuccessBurst
        show={planSaved !== null}
        title="Plan saved"
        note={planSaved ? `${planSaved} is ready in Your plans.` : undefined}
        onDone={() => setPlanSaved(null)}
      />
    </div>
  );
}
