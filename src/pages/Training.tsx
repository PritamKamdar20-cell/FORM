import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Dumbbell,
  Flame,
  Flower2,
  Moon,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import type { CustomFlow, Exercise, ExerciseGroup, SessionTemplate, TrainingDivision, TrainingPlan, WorkoutSession, WorkoutSet } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import {
  dayKey,
  isTimedSet,
  lastNDays,
  pct,
  prettyDate,
  prettyDateKey,
  setLabel,
  setSummary,
  totalSets,
  uid,
  volumeOf,
  weekdayShort,
} from "../lib/calc";
import { splitSessionHistory } from "../lib/sessions";
import { EXERCISES, EXERCISE_MAP, GROUP_LABEL, TEMPLATES, filterExercises } from "../data/exercises";
import { WEEKDAYS, planDaysDone, planToday, validWeek } from "../data/plans";
import { flowToTemplate } from "../data/flows";
import {
  MAX_HOLD,
  MIN_HOLD,
  clampHold,
  clockText,
  durationText,
  holdSeconds,
  holdStep,
  isTimedExercise,
} from "../data/timed";
import { SessionBuilder } from "../components/SessionBuilder";
import { SessionLogbook } from "../components/SessionLogbook";
import { FlowBuilder } from "../components/FlowBuilder";
import { ActivityLog } from "../components/ActivityLog";
import { FormDemo } from "../components/FormDemo";
import { SuccessBurst } from "../components/SuccessBurst";
import { SafetyDialog, type SafetyRequest } from "../components/SafetyDialog";
import { Chip, EmptyState, Meter, MiniBars, Modal, Ring, SectionHead, Stepper } from "../components/ui";
import { useConfirm } from "../lib/confirm";

type GymGroup = "all" | Exclude<ExerciseGroup, "yoga">;

/** Gym / calisthenics library chips. Yoga poses have their own division. */
const GROUPS: GymGroup[] = ["all", "push", "pull", "legs", "core", "cardio", "mobility"];

/** Training is split into four divisions, each its own tab. */
const DIVISIONS: { id: TrainingDivision; label: string; note: string; icon: typeof Dumbbell }[] = [
  { id: "gym", label: "Gym / calisthenics", note: "Plans, sessions and the exercise library.", icon: Dumbbell },
  { id: "games", label: "Games", note: "Football, cricket, badminton, tennis and more.", icon: Trophy },
  { id: "yoga", label: "Yoga", note: "Flows, poses and classes on the mat.", icon: Flower2 },
  { id: "other", label: "Other activity", note: "Walks, runs, swims, rides and classes.", icon: Activity },
];

/** The two mat sequences in the template library (sunrise flow and wind-down). */
const YOGA_TEMPLATES = TEMPLATES.filter((t) => t.id.startsWith("yoga-"));
const YOGA_POSE_COUNT = EXERCISES.filter((e) => e.group === "yoga").length;

/** Countdown for a timed move (hold or steady piece). `endsAt` is null while idle or paused. */
type HoldTimer = { total: number; left: number; endsAt: number | null };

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

  const [division, setDivision] = useState<TrainingDivision>("gym");
  const [filter, setFilter] = useState<GymGroup>("all");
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
  const [flowOpen, setFlowOpen] = useState(false);
  const [flowEdit, setFlowEdit] = useState<CustomFlow | null>(null);
  const [flowSaved, setFlowSaved] = useState<string | null>(null);
  const [demo, setDemo] = useState<Exercise | null>(null);
  const [hold, setHold] = useState<HoldTimer | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [safety, setSafety] = useState<SafetyRequest | null>(null);
  const safetyResolver = useRef<((ok: boolean) => void) | null>(null);

  /** Shows the safety warning and resolves true only when the person confirms they want to go ahead. */
  const askSafety = (request: SafetyRequest) =>
    new Promise<boolean>((resolve) => {
      safetyResolver.current?.(false);
      safetyResolver.current = resolve;
      setSafety(request);
    });

  const closeSafety = (ok: boolean) => {
    safetyResolver.current?.(ok);
    safetyResolver.current = null;
    setSafety(null);
  };

  const inSession = active?.exercises.map((e) => e.exerciseId) ?? [];
  const currentExerciseId = selected && EXERCISE_MAP[selected] ? selected : inSession[0] ?? "";
  const currentExercise = EXERCISE_MAP[currentExerciseId];
  /** Timed moves (planks, holds, yoga poses, machine cardio) count down instead of taking reps. */
  const isTimed = Boolean(currentExerciseId && isTimedExercise(currentExerciseId));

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
    const endsAt = hold?.endsAt ?? null;
    if (!endsAt) return;
    const updateLeft = () => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      if (left <= 0) {
        setHold((h) => (h ? { ...h, left: 0, endsAt: null } : h));
        playBeep();
      } else {
        setHold((h) => (h && h.left !== left ? { ...h, left } : h));
      }
    };
    updateLeft();
    const id = window.setInterval(updateLeft, 200);
    return () => window.clearInterval(id);
  }, [hold?.endsAt]);

  useEffect(() => {
    if (!currentExerciseId) {
      setHold(null);
      return;
    }
    const last = [...state.workouts]
      .reverse()
      .flatMap((w) => w.exercises)
      .find((e) => e.exerciseId === currentExerciseId && e.sets.length > 0);
    const lastSet = last?.sets[last.sets.length - 1];
    if (lastSet && !isTimedSet(lastSet)) {
      setWeight(lastSet.weight);
      setReps(lastSet.reps);
    } else if (!lastSet) {
      setWeight(currentExercise?.equipment === "Bodyweight" || currentExercise?.equipment === "Mat" ? 0 : 20);
      setReps(10);
    }
    if (isTimedExercise(currentExerciseId)) {
      // Pick up where the last hold left off; otherwise start from the suggested time.
      const suggested = holdSeconds(currentExerciseId);
      const total = lastSet && isTimedSet(lastSet) ? clampHold(lastSet.seconds ?? suggested) : suggested;
      setHold({ total, left: total, endsAt: null });
    } else {
      setHold(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentExerciseId]);

  const elapsed = active ? Math.max(0, Math.floor((tick - active.startedAt) / 1000)) : 0;
  const elapsedLabel = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  const activeSets = active ? totalSets(active) : 0;
  const activeVolume = active ? volumeOf(active) : 0;
  const sessionStarted = Boolean(active);

  // Where the logger is in the session's running order, for Previous / Next exercise.
  const currentIndex = active && currentExerciseId ? active.exercises.findIndex((e) => e.exerciseId === currentExerciseId) : -1;
  const currentInSession = currentIndex >= 0 ? active?.exercises[currentIndex] : undefined;
  const prevExercise = currentIndex > 0 ? active?.exercises[currentIndex - 1] : undefined;
  const nextExercise = currentIndex >= 0 ? active?.exercises[currentIndex + 1] : undefined;
  const moveCount = active?.exercises.length ?? 0;

  const todaySessions = state.workouts.filter((w) => w.date === today);
  const todaySets = todaySessions.reduce((s, w) => s + totalSets(w), 0) + activeSets;

  const startRest = (seconds: number) => {
    setRestTotal(seconds);
    setRestLeft(seconds);
    setRestEnd(Date.now() + seconds * 1000);
  };

  /* ---------- countdown for timed moves ---------- */

  const startHold = () =>
    setHold((h) => (h && !h.endsAt && h.left > 0 ? { ...h, endsAt: Date.now() + h.left * 1000 } : h));

  const pauseHold = () =>
    setHold((h) =>
      h && h.endsAt ? { ...h, left: Math.max(0, Math.ceil((h.endsAt - Date.now()) / 1000)), endsAt: null } : h,
    );

  const rewindHold = () => setHold((h) => (h ? { ...h, left: h.total, endsAt: null } : h));

  const setHoldTotal = (seconds: number) =>
    setHold((h) => (h ? { total: clampHold(seconds), left: clampHold(seconds), endsAt: null } : h));

  /**
   * Starts a plan day. Without a day index it follows what the split recommends
   * for today: the weekday schedule, or the rotation for older splits without one.
   */
  const startPlan = async (plan: TrainingPlan, dayIndex?: number) => {
    if (plan.days.length === 0) {
      notify("This split has no days yet.", "warn");
      return;
    }
    const todayChoice = planToday(plan, state.workouts);
    const index = dayIndex ?? todayChoice?.index ?? null;
    if (index === null) {
      notify("Rest day today — recover, or start the next workout early.", "warn");
      return;
    }
    const day = plan.days[index];
    if (!day) return;
    if (active) {
      notify("Finish or discard the current session before starting a plan day.", "warn");
      return;
    }
    const planIds = day.exercises.map((e) => e.exerciseId);
    const planOk = await askSafety({
      title: `Before you start ${plan.name} · ${day.label}`,
      subtitle: `${planIds.length} exercise${planIds.length === 1 ? "" : "s"} in this workout. Check the warnings for each move.`,
      moves: planIds,
      confirmLabel: "Start workout",
    });
    if (!planOk) return;
    update((s) => ({
      ...s,
      active: {
        title: `${plan.name} · ${day.label}`,
        startedAt: Date.now(),
        rest: 90,
        planId: plan.id,
        planDayId: day.id,
        exercises: day.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [] })),
      },
    }));
    setSelected(day.exercises[0]?.exerciseId ?? "");
    setRestEnd(null);
    setHold(null);
    notify(`“${day.label}” started from ${plan.name}.`);
  };

  const createPlan = (plan: TrainingPlan) => {
    update((s) => ({ ...s, plans: [plan, ...s.plans.filter((p) => p.id !== plan.id)] }));
    setPlanSaved(plan.name);
    notify(`“${plan.name}” saved.`);
  };

  const updatePlan = (plan: TrainingPlan) => {
    update((s) => ({ ...s, plans: s.plans.map((p) => (p.id === plan.id ? plan : p)) }));
    notify(`“${plan.name}” updated.`);
  };

  const removePlan = async (plan: TrainingPlan) => {
    const ok = await askConfirm({
      title: `Delete “${plan.name}”?`,
      body: `${plan.days.length} day${plan.days.length === 1 ? "" : "s"} of planned work will be removed.`,
      detail: "Sessions you already logged stay in your history.",
      confirmLabel: "Delete split",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, plans: s.plans.filter((p) => p.id !== plan.id) }));
    notify("Split deleted.", "warn");
  };

  /* ---------- custom yoga flows (no split, no weekdays) ---------- */

  const openFlow = (flow: CustomFlow | null) => {
    setFlowEdit(flow);
    setFlowOpen(true);
  };

  const createFlow = (flow: CustomFlow) => {
    update((s) => ({ ...s, flows: [flow, ...s.flows.filter((f) => f.id !== flow.id)] }));
    setFlowSaved(flow.name);
    notify(`“${flow.name}” saved to Yoga flows.`);
  };

  const updateFlow = (flow: CustomFlow) => {
    update((s) => ({ ...s, flows: s.flows.map((f) => (f.id === flow.id ? flow : f)) }));
    notify(`“${flow.name}” updated.`);
  };

  const removeFlow = async (flow: CustomFlow) => {
    const ok = await askConfirm({
      title: `Delete “${flow.name}”?`,
      body: `${flow.exercises.length} pose${flow.exercises.length === 1 ? "" : "s"} in this flow will be removed.`,
      detail: "Sessions you already logged stay in your history.",
      confirmLabel: "Delete flow",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, flows: s.flows.filter((f) => f.id !== flow.id) }));
    notify("Flow deleted.", "warn");
  };

  const startWithExercise = async (exerciseId: string) => {
    const info = EXERCISE_MAP[exerciseId];
    const yoga = info?.group === "yoga";
    const ok = await askSafety({
      title: `Before you start ${info?.name ?? "this exercise"}`,
      subtitle: yoga
        ? "A custom yoga session with this pose. It starts a countdown so you can log the hold."
        : "A custom session with this move. Log sets as you go.",
      moves: [exerciseId],
      confirmLabel: yoga ? "Start pose" : "Start exercise",
    });
    if (!ok) return;
    update((s) => ({
      ...s,
      active: {
        title: yoga ? "Custom yoga session" : "Custom session",
        startedAt: Date.now(),
        rest: yoga ? 20 : 90,
        ...(yoga ? { division: "yoga" as const } : {}),
        exercises: [{ exerciseId, sets: [] }],
      },
    }));
    setSelected(exerciseId);
    setHold(null);
    notify(yoga ? "Yoga session started. Log each pose as you hold it." : "Custom session started. Log a set to begin.");
  };

  const startFlow = async (template: SessionTemplate) => {
    if (active) {
      notify("Finish or discard the current session before starting a flow.", "warn");
      return;
    }
    const flowIds = template.exercises.map((e) => e.exerciseId);
    const flowOk = await askSafety({
      title: `Before you start ${template.title}`,
      subtitle: `${flowIds.length} pose${flowIds.length === 1 ? "" : "s"} · about ${template.minutes} minutes. Check the warnings for each pose.`,
      moves: flowIds,
      confirmLabel: "Start flow",
    });
    if (!flowOk) return;
    update((s) => ({
      ...s,
      active: {
        title: template.title,
        startedAt: Date.now(),
        rest: template.rest,
        // Every flow is a yoga session, so it is saved to Yoga's history, not the gym logbook.
        division: "yoga",
        exercises: template.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [] })),
      },
    }));
    setSelected(template.exercises[0]?.exerciseId ?? "");
    setRestEnd(null);
    setHold(null);
    notify(`“${template.title}” started — ${template.exercises.length} poses, about ${template.minutes} minutes.`);
  };

  /** Starts a saved custom flow in the same logger the ready-made flows use. */
  const startCustomFlow = (flow: CustomFlow) => startFlow(flowToTemplate(flow));

  /** Moves the logger to another exercise that is already in the session. */
  const selectExercise = (exerciseId: string) => {
    if (!active?.exercises.some((e) => e.exerciseId === exerciseId)) return;
    setSelected(exerciseId);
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

  /** Logs the hold for a timed move — stored as seconds, with no reps or weight. */
  const logHold = () => {
    if (!active) {
      notify("Start a session before logging sets.", "warn");
      return;
    }
    if (!currentExerciseId || !isTimedExercise(currentExerciseId)) {
      notify("Choose an exercise first.", "warn");
      return;
    }
    const seconds = clampHold(hold?.total ?? holdSeconds(currentExerciseId));
    const held: WorkoutSet = { reps: 0, weight: 0, seconds };
    const name = EXERCISE_MAP[currentExerciseId]?.name ?? "Exercise";
    update((s) => {
      if (!s.active) return s;
      const exists = s.active.exercises.some((e) => e.exerciseId === currentExerciseId);
      const exercises = exists
        ? s.active.exercises.map((e) =>
            e.exerciseId === currentExerciseId ? { ...e, sets: [...e.sets, held] } : e,
          )
        : [...s.active.exercises, { exerciseId: currentExerciseId, sets: [held] }];
      return { ...s, active: { ...s.active, exercises } };
    });
    setSelected(currentExerciseId);
    setHold((h) => (h ? { ...h, left: h.total, endsAt: null } : h));
    startRest(active.rest ?? 90);
    notify(`Hold logged — ${name} for ${durationText(seconds)}. Rest ${active.rest ?? 90}s.`);
  };

  const removeSet = async (exerciseId: string, index: number) => {
    const exercise = active?.exercises.find((e) => e.exerciseId === exerciseId);
    const set = exercise?.sets[index];
    if (!exercise || !set) return;
    const ok = await askConfirm({
      title: "Delete this set?",
      body: `${EXERCISE_MAP[exerciseId]?.name ?? "Exercise"} — ${setSummary(set)}.`,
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
    const list = active?.exercises ?? [];
    const at = list.findIndex((e) => e.exerciseId === exerciseId);
    // Stay next to where the removed move was, so the logger never points at a move that left.
    const neighbour = list[at + 1] ?? list[at - 1];
    update((s) => {
      if (!s.active) return s;
      return { ...s, active: { ...s.active, exercises: s.active.exercises.filter((e) => e.exerciseId !== exerciseId) } };
    });
    if (currentExerciseId === exerciseId) setSelected(neighbour?.exerciseId ?? "");
    notify("Exercise removed from the session.");
  };

  /** Deletes a finished session from the logbook, after asking. */
  const removeWorkout = async (w: WorkoutSession) => {
    const sets = totalSets(w);
    const ok = await askConfirm({
      title: "Delete this session?",
      body: `${w.title} from ${prettyDateKey(w.date)} — ${sets} set${sets === 1 ? "" : "s"} — will be removed from your logbook for good. This cannot be undone.`,
      confirmLabel: "Delete session",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, workouts: s.workouts.filter((x) => x.id !== w.id) }));
    notify("Session deleted from your logbook.");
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
    const setCount = totalSets(cleaned);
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
          ...(cleaned.division ? { division: cleaned.division } : {}),
        },
      ],
    }));
    setConfirm(null);
    setRestEnd(null);
    setSelected("");
    setHold(null);
    // Holds, stretches and steady cardio carry no weight, so leave the kg out when volume is zero.
    notify(
      volume > 0
        ? `Session saved — ${setCount} set${setCount === 1 ? "" : "s"}, ${volume.toLocaleString()} kg of work.`
        : `Session saved — ${setCount} set${setCount === 1 ? "" : "s"} of holds and movement.`,
    );
  };

  const discardSession = () => {
    update((s) => ({ ...s, active: null }));
    setConfirm(null);
    setRestEnd(null);
    setSelected("");
    setHold(null);
    notify("Session discarded.", "warn");
  };

  // The library shows gym moves in the gym division and yoga poses in the yoga division.
  const libraryGroup: "all" | ExerciseGroup = division === "yoga" ? "yoga" : filter;
  const library = useMemo(() => filterExercises(EXERCISES, libraryGroup, libQuery), [libraryGroup, libQuery]);
  const libraryFiltered = libraryGroup !== "all" || libQuery.trim().length > 0;
  const libUnit = division === "yoga" ? "poses" : "moves";
  const libTotal = division === "yoga" ? YOGA_POSE_COUNT : EXERCISES.length;

  const week = lastNDays(7);
  const weekSets = week.map((d) => ({
    label: weekdayShort(d),
    value: state.workouts.filter((w) => w.date === d).reduce((s, w) => s + totalSets(w), 0),
  }));
  // Gym and Yoga keep separate session histories; yoga sessions never land in the gym logbook.
  const sessionHistory = useMemo(() => splitSessionHistory(state.workouts), [state.workouts]);
  const history = sessionHistory.gym;
  const yogaHistory = sessionHistory.yoga;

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
          {!sessionStarted && (division === "gym" || division === "yoga") && (
            <button
              className="btn btn--ink"
              onClick={() => (division === "yoga" ? openFlow(null) : setPlanOpen(true))}
            >
              {division === "yoga" ? <Flower2 size={16} /> : <Dumbbell size={16} />}{" "}
              {division === "yoga" ? "Custom flow" : "Custom session"}
            </button>
          )}
        </div>
      </header>

      {active && (
        <section className="panel session" aria-label="Live session">
          <header className="session__bar">
            <div className="session__id">
              <p className="session__live">
                <span className="live-dot" aria-hidden="true" /> Session live
                <span className="session__clock">{elapsedLabel}</span>
              </p>
              <h2 className="session__title">{active.title}</h2>
            </div>
            <dl className="session__stats">
              <div><dt>Sets</dt><dd>{activeSets}</dd></div>
              <div><dt>Kg lifted</dt><dd>{Math.round(activeVolume).toLocaleString()}</dd></div>
              <div><dt>Move</dt><dd>{currentInSession ? currentIndex + 1 : 0}<small>/{moveCount}</small></dd></div>
            </dl>
          </header>

          {currentInSession ? (
            <div className="session__body">
              <nav className="session-rail" aria-label="Exercises in this session">
                <p className="session-rail__label">Your moves</p>
                <ol className="session-rail__list">
                  {active.exercises.map((ex, i) => {
                    const info = EXERCISE_MAP[ex.exerciseId];
                    const isCurrent = ex.exerciseId === currentExerciseId;
                    const logged = ex.sets.length;
                    return (
                      <li key={ex.exerciseId} className={`session-move ${isCurrent ? "is-current" : ""} ${logged > 0 ? "is-logged" : ""}`}>
                        <button
                          type="button"
                          className="session-move__pick"
                          onClick={() => selectExercise(ex.exerciseId)}
                          aria-current={isCurrent ? "step" : undefined}
                        >
                          <span className="session-move__no" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                          <span className="session-move__copy">
                            <small>{info ? GROUP_LABEL[info.group] : "Move"}</small>
                            <strong>{info?.name ?? ex.exerciseId}</strong>
                            <em>{logged === 0 ? "No sets yet" : `${logged} set${logged === 1 ? "" : "s"} logged`}</em>
                          </span>
                          {logged > 0 && <Check className="session-move__flag" size={14} aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          className="icon-btn session-move__remove"
                          onClick={() => void removeExercise(ex.exerciseId)}
                          aria-label={`Remove ${info?.name ?? "exercise"} from this session`}
                          title="Remove this exercise"
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>

              <div className="session-stage">
                <div className="session-stage__head">
                  <div>
                    <p className="kicker">Now lifting · Exercise {currentIndex + 1} of {moveCount}</p>
                    <h3>{currentExercise?.name ?? currentExerciseId}</h3>
                    {currentExercise && (
                      <p className="session-stage__meta">{GROUP_LABEL[currentExercise.group]} · {currentExercise.equipment}</p>
                    )}
                  </div>
                  {currentExercise && (
                    <button type="button" className="chip chip--ghost session-stage__form" onClick={() => setDemo(currentExercise)}>
                      <Eye size={13} aria-hidden="true" /> See form
                    </button>
                  )}
                </div>

                <div className="session-sets">
                  <span className="session-sets__label">This session</span>
                  <div className="set-pills">
                    {currentInSession.sets.map((set, i) => (
                      <button
                        key={i}
                        type="button"
                        className="set-pill"
                        onClick={() => void removeSet(currentInSession.exerciseId, i)}
                        title="Delete this set"
                        aria-label={`Delete set ${i + 1}: ${setLabel(set)}`}
                      >
                        <span className="set-pill__no" aria-hidden="true">{i + 1}</span>
                        {setLabel(set)}
                        <X size={11} aria-hidden="true" />
                      </button>
                    ))}
                    {currentInSession.sets.length === 0 && <span className="set-pill set-pill--empty">Nothing logged yet</span>}
                  </div>
                </div>

                {currentExercise && <p className="exercise-cue">{currentExercise.cue}</p>}

                {isTimed && hold ? (
                  <div className={`hold-logger ${hold.endsAt ? "is-running" : ""} ${hold.left === 0 ? "is-done" : ""}`}>
                    <div className="hold-logger__clock">
                      <Ring
                        value={hold.left}
                        max={hold.total}
                        size={112}
                        stroke={8}
                        color={hold.left === 0 ? "var(--ink)" : "var(--orange)"}
                        label={`${clockText(hold.left)} of ${clockText(hold.total)} remaining`}
                      >
                        <strong>{clockText(hold.left)}</strong>
                        <span>{hold.left === 0 ? "done" : hold.endsAt ? "holding" : hold.left < hold.total ? "paused" : "ready"}</span>
                      </Ring>
                      <div className="hold-logger__controls">
                        {hold.endsAt ? (
                          <button type="button" className="btn btn--ghost" onClick={pauseHold}>
                            <Pause size={15} /> Pause
                          </button>
                        ) : (
                          <button type="button" className="btn btn--primary" onClick={startHold} disabled={hold.left === 0}>
                            <Play size={15} /> {hold.left > 0 && hold.left < hold.total ? "Resume" : "Start"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--ghost"
                          onClick={rewindHold}
                          disabled={hold.endsAt !== null || hold.left === hold.total}
                        >
                          <RotateCcw size={15} /> Reset
                        </button>
                      </div>
                    </div>
                    <div className="logger-input hold-logger__pick">
                      <span>Hold time</span>
                      <Stepper
                        label="hold time"
                        value={hold.total}
                        onChange={setHoldTotal}
                        step={holdStep(hold.total)}
                        min={MIN_HOLD}
                        max={MAX_HOLD}
                        suffix="sec"
                      />
                      <small>
                        Countdown {clockText(hold.total)} · suggested {durationText(holdSeconds(currentExerciseId))}
                      </small>
                    </div>
                    <p className="hold-logger__hint">
                      <Timer size={14} aria-hidden="true" />
                      {hold.left === 0
                        ? "Time's up. Log the hold, or press Reset to go again."
                        : "Press Start, hold with good form, and log the hold when the countdown ends."}
                    </p>
                    <button className="btn btn--primary btn--block" onClick={logHold}>
                      <Check size={17} /> Log hold
                    </button>
                  </div>
                ) : (
                  <>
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
                  </>
                )}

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

                <div className="session-steps" aria-label="Move between exercises">
                  <button
                    type="button"
                    className="session-step session-step--prev"
                    onClick={() => prevExercise && selectExercise(prevExercise.exerciseId)}
                    disabled={!prevExercise}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                    <span>
                      <small>Previous</small>
                      <strong>{prevExercise ? (EXERCISE_MAP[prevExercise.exerciseId]?.name ?? prevExercise.exerciseId) : "First exercise"}</strong>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="session-step session-step--next"
                    onClick={() => nextExercise && selectExercise(nextExercise.exerciseId)}
                    disabled={!nextExercise}
                  >
                    <span>
                      <small>Next exercise</small>
                      <strong>{nextExercise ? (EXERCISE_MAP[nextExercise.exerciseId]?.name ?? nextExercise.exerciseId) : "Last exercise"}</strong>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="session-empty">No exercises left in this session. Discard it to start again from a split or the library.</p>
          )}

          <footer className="session__foot">
            <button type="button" className="session-discard" onClick={() => setConfirm("discard")}>
              <Trash2 size={14} aria-hidden="true" /> Discard session
            </button>
            <button type="button" className="session-finish" onClick={() => setConfirm("finish")}>
              Finish session <ChevronRight size={17} aria-hidden="true" />
            </button>
          </footer>
        </section>
      )}

      <nav className="division-tabs" aria-label="Training divisions">
        {DIVISIONS.map((d) => {
          const Icon = d.icon;
          const isActive = division === d.id;
          return (
            <button
              key={d.id}
              type="button"
              className={`division-tab ${isActive ? "is-active" : ""}`}
              onClick={() => setDivision(d.id)}
              aria-pressed={isActive}
            >
              <span className="division-tab__icon" aria-hidden="true">
                <Icon size={17} />
              </span>
              <span className="division-tab__copy">
                <strong>{d.label}</strong>
                <small>{d.note}</small>
              </span>
            </button>
          );
        })}
      </nav>

      {division === "yoga" && (
        <section className="panel yoga-panel">
          <SectionHead
            title="Yoga flows"
            hint="Start a ready-made sequence, or use Custom flow above to pick your own poses and order. Log each pose as you hold it, with a form demo for every move."
          />
          {state.flows.length > 0 && (
            <>
              <p className="plan-step__label">Your flows</p>
              <div className="flow-grid">
                {state.flows.map((flow) => (
                  <article className="flow-card flow-card--custom" key={flow.id}>
                    <div className="flow-card__top">
                      <span className="flow-card__focus">Your flow</span>
                      <span className="flow-card__meta">
                        {flow.minutes} min · {flow.exercises.length} poses
                      </span>
                    </div>
                    <h3>{flow.name}</h3>
                    <p className="flow-card__poses">
                      {flow.exercises.map((id) => EXERCISE_MAP[id]?.name ?? id).join(" · ")}
                    </p>
                    <div className="flow-card__foot">
                      <span>rest {flow.rest}s</span>
                      <span className="flow-card__actions">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Edit ${flow.name}`}
                          title="Edit flow"
                          onClick={() => openFlow(flow)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Delete ${flow.name}`}
                          title="Delete flow"
                          onClick={() => void removeFlow(flow)}
                        >
                          <Trash2 size={15} />
                        </button>
                        <button className="btn btn--ink" onClick={() => startCustomFlow(flow)} disabled={Boolean(active)}>
                          <Play size={14} /> Start flow
                        </button>
                      </span>
                    </div>
                  </article>
                ))}
              </div>
              <p className="plan-step__label flow-grid__label">Ready-made flows</p>
            </>
          )}
          <div className="flow-grid">
            {YOGA_TEMPLATES.map((t) => (
              <article className="flow-card" key={t.id}>
                <div className="flow-card__top">
                  <span className="flow-card__focus">{t.focus}</span>
                  <span className="flow-card__meta">
                    {t.minutes} min · {t.exercises.length} poses
                  </span>
                </div>
                <h3>{t.title}</h3>
                <p className="flow-card__poses">
                  {t.exercises.map((e) => EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId).join(" · ")}
                </p>
                <div className="flow-card__foot">
                  <span>
                    {t.intensity} · rest {t.rest}s
                  </span>
                  <button className="btn btn--ink" onClick={() => startFlow(t)} disabled={Boolean(active)}>
                    <Play size={14} /> Start flow
                  </button>
                </div>
              </article>
            ))}
          </div>
          {state.flows.length === 0 && (
            <p className="flow-note">
              Want your own sequence? Choose <strong>Custom flow</strong> above, add your poses and save it — it will
              show up here.
            </p>
          )}
          {active && <p className="flow-note">Finish or discard the live session above before starting a flow.</p>}
        </section>
      )}

      {division === "gym" && (
        <section className="panel plan-panel">
          <SectionHead
            title="Custom session + split"
            hint="Pick a split, set which weekdays you train and rest, and your card says what to do today."
          />
          {state.plans.length === 0 ? (
            <div className="plan-empty">
              <div>
                <strong>No split saved yet.</strong>
                <p>
                  Open a custom session, pick push/pull/legs, upper/lower or full body — or build your own days — then
                  choose the weekdays you train and rest.
                </p>
              </div>
              <button className="btn btn--primary" onClick={() => setPlanOpen(true)}>
                <Plus size={16} /> Custom session
              </button>
            </div>
          ) : (
            <>
              <div className="plan-grid">
                {state.plans.map((plan) => {
                  const todayChoice = planToday(plan, state.workouts);
                  const week = validWeek(plan.week, plan.days.length);
                  const scheduled = Boolean(todayChoice?.scheduled);
                  const index = todayChoice?.index ?? null;
                  const todayLabel = index === null ? null : (plan.days[index]?.label ?? "Workout");
                  const earlyIndex = index === null ? (todayChoice?.nextIndex ?? null) : null;
                  const earlyLabel = earlyIndex === null ? null : (plan.days[earlyIndex]?.label ?? "workout");
                  const done = planDaysDone(plan, state.workouts);
                  return (
                    <article className="plan-card" key={plan.id}>
                      <div className="plan-card__top">
                        <div>
                          <span className="plan-card__badge">
                            {plan.split ? "Split" : "Custom split"} · {week ? "weekly" : "rotating"}
                          </span>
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
                      {week ? (
                        <ol className="plan-week" aria-label={`${plan.name} week`}>
                          {week.map((slot, i) => (
                            <li
                              key={WEEKDAYS[i]}
                              className={`${slot === null ? "is-rest" : ""} ${
                                scheduled && todayChoice?.weekday === i ? "is-today" : ""
                              }`}
                            >
                              <span>{WEEKDAYS[i]}</span>
                              <strong>{slot === null ? "Rest" : (plan.days[slot]?.label ?? "—")}</strong>
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <div className="plan-card__days">
                          {plan.days.map((day, i) => (
                            <span key={day.id} className={!scheduled && index === i ? "is-next" : ""}>
                              {day.label}
                              <em>{day.exercises.length}</em>
                            </span>
                          ))}
                        </div>
                      )}
                      <ul className="plan-days" aria-label={`Exercises in ${plan.name}`}>
                        {plan.days.map((day, i) => {
                          const weekdays = week
                            ? week
                                .map((slot, wd) => (slot === i ? WEEKDAYS[wd] : null))
                                .filter((d): d is (typeof WEEKDAYS)[number] => d !== null)
                            : [];
                          return (
                            <li key={day.id}>
                              <div className="plan-days__head">
                                <strong>{day.label}</strong>
                                <span>
                                  {week
                                    ? weekdays.length > 0
                                      ? weekdays.join(" · ")
                                      : "Not scheduled"
                                    : `${day.exercises.length} exercise${day.exercises.length === 1 ? "" : "s"}`}
                                </span>
                              </div>
                              <p>
                                {day.exercises.length === 0
                                  ? "No exercises yet"
                                  : day.exercises
                                      .map(
                                        (ex) =>
                                          `${EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId} ${ex.sets} × ${ex.reps}`,
                                      )
                                      .join(" · ")}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      <p className="plan-card__meta">
                        {done === 0 ? "Not started" : `${done} session${done === 1 ? "" : "s"} done`}
                        {todayLabel
                          ? scheduled
                            ? ` · today: ${todayLabel}`
                            : ` · next: ${todayLabel}`
                          : todayChoice
                            ? " · rest day today"
                            : ""}
                      </p>
                      {todayLabel ? (
                        <button
                          className="btn btn--ink btn--block"
                          onClick={() => startPlan(plan)}
                          disabled={Boolean(active)}
                        >
                          <Play size={15} /> {scheduled ? `Start today · ${todayLabel}` : `Start ${todayLabel}`}
                        </button>
                      ) : (
                        <button className="btn btn--ink btn--block" disabled>
                          <Moon size={15} /> Rest day today
                        </button>
                      )}
                      {earlyIndex !== null && earlyLabel && (
                        <button
                          className="btn btn--ghost btn--block plan-card__early"
                          onClick={() => startPlan(plan, earlyIndex)}
                          disabled={Boolean(active)}
                        >
                          Start {earlyLabel} early
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
              <div className="plan-panel__actions">
                <button className="btn btn--ghost" onClick={() => setPlanOpen(true)}>
                  <Plus size={15} /> Custom session
                </button>
                <span>{state.plans.length} saved · schedules stay on this device</span>
              </div>
            </>
          )}
        </section>
      )}

      {(division === "gym" || division === "yoga") && (
        <div className="train-grid">
          <section className="panel library-panel">
            <SectionHead
              title={division === "yoga" ? "Yoga poses" : "Exercise library"}
              hint={
                division === "yoga"
                  ? active
                    ? "A session is live above. Finish or discard it before starting a flow from here."
                    : "Browse poses and start a custom floor session."
                  : active
                    ? "A session is live above. Finish or discard it before starting another from here."
                    : "Browse moves and start a custom session."
              }
            />
            <label className="search-box library-search">
              <Search size={15} />
              <input
                type="search"
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder={
                  division === "yoga"
                    ? "Search poses — name, muscle or cue"
                    : "Search exercises — name, muscle or equipment"
                }
                aria-label={division === "yoga" ? "Search yoga poses" : "Search exercises"}
              />
              {libQuery && (
                <button type="button" onClick={() => setLibQuery("")} aria-label="Clear exercise search">
                  <X size={14} />
                </button>
              )}
            </label>
            {division === "gym" && (
              <div className="filter-row">
                {GROUPS.map((g) => (
                  <Chip key={g} active={filter === g} onClick={() => setFilter(g)}>
                    {g === "all" ? "All moves" : GROUP_LABEL[g]}
                  </Chip>
                ))}
              </div>
            )}
            {libraryFiltered && (
              <p className="library-count" role="status">
                Showing <strong>{library.length}</strong> of {libTotal} {libUnit}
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
                No {division === "yoga" ? "pose" : "exercise"} matches “{libQuery.trim()}”{division === "gym" && filter !== "all" ? ` in ${GROUP_LABEL[filter]}` : ""}. Try a different word, or{" "}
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
                    {active ? (
                      <span className="library-card__live">
                        <span className="live-dot" aria-hidden="true" /> Session live
                      </span>
                    ) : (
                      <button className="text-btn" onClick={() => startWithExercise(ex.id)}>
                        <Play size={13} /> Start with this
                      </button>
                    )}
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
                <div><strong>{history.length}</strong><span>all-time sessions</span></div>
                {bestSet > 0 && <div><strong>{bestSet} kg</strong><span>heaviest set</span></div>}
              </div>
            </section>

            {division === "gym" && (
              <section className="panel history-panel">
                <SectionHead title="Session history" hint="Your logbook, newest first." />
                {history.length === 0 ? (
                  <EmptyState
                    title="No sessions yet"
                    body="Build a custom session or start a day from your plan. Logged sets appear here."
                  />
                ) : (
                  <>
                  <ul className="history-list">
                    {history.slice(0, 5).map((w) => (
                      <li key={w.id}>
                        <div className="history-list__date">
                          <strong>{prettyDateKey(w.date).split(" ").slice(0, 2).join(" ")}</strong>
                          <span>{prettyDateKey(w.date).split(" ").slice(2).join(" ")}</span>
                        </div>
                        <div className="history-list__body">
                          <strong>{w.title}</strong>
                          <span>
                            {w.exercises.length} moves · {totalSets(w)} sets
                            {Math.round(volumeOf(w)) > 0 ? ` · ${Math.round(volumeOf(w)).toLocaleString()} kg` : ""}
                          </span>
                        </div>
                        <span className="history-list__pct">{Math.round(pct(totalSets(w), 15))}%</span>
                        <button
                          type="button"
                          className="icon-btn history-list__del"
                          onClick={() => void removeWorkout(w)}
                          aria-label={`Delete session: ${w.title}`}
                          title="Delete session"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {history.length > 5 && (
                    <p className="history-panel__note">
                      Newest 5 shown · all {history.length} sessions kept for good
                    </p>
                  )}
                  <button type="button" className="history-panel__all" onClick={() => setLogOpen(true)}>
                    <BookOpen size={15} aria-hidden="true" />
                    <span className="history-panel__all-label">Open the logbook</span>
                    <em>{history.length}</em>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                  </>
                )}
              </section>
            )}

            {division === "yoga" && (
              <section className="panel history-panel yoga-history" aria-label="Yoga session history">
                <SectionHead
                  title="Yoga session history"
                  hint="Your yoga logbook, newest first — kept apart from the gym one."
                />
                {yogaHistory.length === 0 ? (
                  <EmptyState
                    title="No yoga sessions yet"
                    body="Start a flow above, or a session from a pose. Finished yoga sessions appear here, never in the gym logbook."
                  />
                ) : (
                  <>
                    <ul className="history-list">
                      {yogaHistory.slice(0, 5).map((w) => (
                        <li key={w.id}>
                          <div className="history-list__date">
                            <strong>{prettyDateKey(w.date).split(" ").slice(0, 2).join(" ")}</strong>
                            <span>{prettyDateKey(w.date).split(" ").slice(2).join(" ")}</span>
                          </div>
                          <div className="history-list__body">
                            <strong>{w.title}</strong>
                            <span>
                              {w.exercises.length} pose{w.exercises.length === 1 ? "" : "s"} · {totalSets(w)} set
                              {totalSets(w) === 1 ? "" : "s"}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn history-list__del"
                            onClick={() => void removeWorkout(w)}
                            aria-label={`Delete session: ${w.title}`}
                            title="Delete session"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    {yogaHistory.length > 5 && (
                      <p className="history-panel__note">
                        Newest 5 shown · all {yogaHistory.length} sessions kept for good
                      </p>
                    )}
                    <button type="button" className="history-panel__all" onClick={() => setLogOpen(true)}>
                      <BookOpen size={15} aria-hidden="true" />
                      <span className="history-panel__all-label">Open the yoga logbook</span>
                      <em>{yogaHistory.length}</em>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  </>
                )}
              </section>
            )}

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
      )}

      {division !== "gym" && (
        <ActivityLog
          key={division}
          division={division}
          state={state}
          profile={profile}
          update={update}
          notify={notify}
        />
      )}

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
        description={demo ? `${GROUP_LABEL[demo.group]} · ${demo.equipment} · photo form and working muscles` : undefined}
        wide
      >
        {demo && <FormDemo exercise={demo} />}
      </Modal>

      <SessionLogbook
        open={logOpen}
        onClose={() => setLogOpen(false)}
        sessions={division === "yoga" ? yogaHistory : history}
        onDelete={(w) => void removeWorkout(w)}
        variant={division === "yoga" ? "yoga" : "gym"}
      />
      <SessionBuilder
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        plans={state.plans}
        onCreate={createPlan}
        onUpdate={updatePlan}
        onStart={startPlan}
      />
      {flowOpen && (
        <FlowBuilder
          editing={flowEdit}
          onClose={() => setFlowOpen(false)}
          onCreate={createFlow}
          onUpdate={updateFlow}
          onStart={startCustomFlow}
        />
      )}
      <SafetyDialog request={safety} onCancel={() => closeSafety(false)} onConfirm={() => closeSafety(true)} />
      <SuccessBurst
        show={planSaved !== null}
        title="Split saved"
        note={planSaved ? `${planSaved} is ready in Custom session + split.` : undefined}
        onDone={() => setPlanSaved(null)}
      />
      <SuccessBurst
        show={flowSaved !== null}
        title="Flow saved"
        note={flowSaved ? `${flowSaved} is ready in Yoga flows.` : undefined}
        onDone={() => setFlowSaved(null)}
      />
    </div>
  );
}
