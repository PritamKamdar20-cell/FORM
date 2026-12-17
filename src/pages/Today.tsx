import { ArrowRight, Check, Droplets, Dumbbell, Flame, Plus, Sparkles, Timer, TrendingUp } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import {
  ACTIVITY,
  GOALS,
  bmi,
  bmiBand,
  calorieTarget,
  dayKey,
  greeting,
  lastNDays,
  macros,
  prettyDate,
  sumActivity,
  sumFood,
  tdee,
  volumeOf,
  waterTarget,
  weekdayShort,
  streakOf,
} from "../lib/calc";
import { suggestTemplate, EXERCISE_MAP } from "../data/exercises";
import { MacroRow, Meter, MiniBars } from "../components/ui";
import { StepsCard } from "../components/StepsCard";
import { WinterArcCard } from "../components/WinterArcCard";

export function Today({ state, profile, update, notify, go }: PageAPI) {
  const today = dayKey();
  const food = state.food.filter((f) => f.date === today);
  const totals = sumFood(food);
  const target = calorieTarget(profile);
  const macro = macros(profile);
  const bmiValue = bmi(profile.weightKg, profile.heightCm);
  const band = bmiBand(bmiValue);
  const maintenance = tdee(profile);
  const water = state.water[today] ?? 0;
  const waterGoal = waterTarget(profile);
  const remaining = target - totals.kcal;
  const suggestion = suggestTemplate(profile, today);
  const active = state.active;
  const todaySessions = state.workouts.filter((w) => w.date === today);
  const week = lastNDays(7);
  const todayActivity = sumActivity(state.activities.filter((a) => a.date === today));
  const weekActivity = sumActivity(state.activities.filter((a) => week.includes(a.date)));
  const weekData = week.map((d) => ({
    label: weekdayShort(d),
    value: Math.round(sumFood(state.food.filter((f) => f.date === d)).kcal),
  }));
  const weekSessions = state.workouts.filter((w) => week.includes(w.date));
  const weekVolume = weekSessions.reduce((s, w) => s + volumeOf(w), 0);
  const loggedDays = new Set<string>();
  state.food.forEach((f) => loggedDays.add(f.date));
  Object.entries(state.water).forEach(([d, ml]) => ml > 0 && loggedDays.add(d));
  state.workouts.forEach((w) => loggedDays.add(w.date));
  const streak = streakOf(loggedDays);
  const firstName = profile.name.trim().split(/\s+/)[0] || "friend";
  // The gauge runs a little past the target so the target line reads as a line,
  // not as the end of the bar. Eating past the target grows the scale instead.
  const scaleMax = Math.max(Math.round(target * 1.15), Math.round(totals.kcal), 1);
  const eatenPct = Math.min(100, Math.max(1.5, (totals.kcal / scaleMax) * 100));
  const targetPct = Math.min(97, (target / scaleMax) * 100);
  const pctOfTarget = Math.round((totals.kcal / target) * 100);
  // One bar per glass of water. This used to divide millilitres by 8, which
  // produced hundreds of bars and stretched the whole hero to ~1270px.
  const GLASS_ML = 250;
  const glasses = Math.min(12, Math.max(6, Math.ceil(waterGoal / GLASS_ML)));
  const filledGlasses = Math.min(glasses, Math.round((water / waterGoal) * glasses));

  const addWater = (ml: number) => {
    update((s) => ({ ...s, water: { ...s.water, [today]: (s.water[today] ?? 0) + ml } }));
    notify(`+${ml} ml water logged.`);
  };

  const startSession = () => {
    if (active) {
      go("training");
      return;
    }
    update((s) => ({
      ...s,
      active: {
        title: suggestion.title,
        startedAt: Date.now(),
        exercises: suggestion.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: [] })),
      },
    }));
    go("training");
    notify(`“${suggestion.title}” started. Log your first set.`);
  };

  const sessionItems = active
    ? active.exercises.slice(0, 4).map((e) => ({
        id: e.exerciseId,
        name: EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId,
        detail: `${e.sets.length} set${e.sets.length === 1 ? "" : "s"} logged`,
      }))
    : suggestion.exercises.slice(0, 4).map((e) => ({
        id: e.exerciseId,
        name: EXERCISE_MAP[e.exerciseId]?.name ?? e.exerciseId,
        detail: `${e.sets} sets × ${e.reps}`,
      }));

  const nudge =
    totals.protein < macro.protein * 0.5
      ? `You still need ${macro.protein - Math.round(totals.protein)} g of protein. Make the next plate a protein-first one.`
      : water < waterGoal * 0.5
        ? `You are ${waterGoal - water} ml short on water. Fill a bottle now and sip through the afternoon.`
        : todaySessions.length === 0
          ? `${suggestion.title} is queued and takes ${suggestion.minutes} minutes. Something beats nothing.`
          : "Budget on track, session logged. Eat, walk, sleep — that is the whole game.";

  return (
    <div className="page">
      <header className="page-head page-head--today">
        <div>
          <p className="kicker">
            {prettyDate()} · {GOALS[profile.goal].phase} phase
          </p>
          <h1>
            {greeting()}, {firstName}.<br />
            <span className="page-head__sub">Make today count.</span>
          </h1>
        </div>
        <div className="head-badges">
          <div className="streak-pill">
            <Flame size={15} />
            <span>
              <strong>{streak}</strong> day streak
            </span>
          </div>
          <button className="btn btn--ink" onClick={() => go("nutrition")}>
            <Plus size={16} /> Log food
          </button>
        </div>
      </header>

      <section className="hero" aria-label="Today's calorie and macro budget">
        <div className="hero__main">
          <div className="hero__eyebrow">
            <Flame size={16} />
            Energy budget
            <span className="hero__tag">{GOALS[profile.goal].phase} · {target.toLocaleString()} kcal</span>
          </div>
          <div className="hero__number">
            <strong className={remaining < 0 ? "is-over" : ""}>{Math.abs(Math.round(remaining)).toLocaleString()}</strong>
            <span>
              kcal
              <em>{remaining >= 0 ? "left today" : "over today"}</em>
            </span>
          </div>
          <div className="hero__budget">
            <div className="hero__budget-top">
              <span className="hero__budget-label">
                <Flame size={12} /> Intake vs target
              </span>
              <span className={`hero__budget-pct ${remaining < 0 ? "is-over" : ""}`}>
                {pctOfTarget}% of target
              </span>
            </div>
            <div
              className={`fuel-gauge ${remaining < 0 ? "is-over" : ""}`}
              role="img"
              aria-label={`${Math.round(totals.kcal)} of ${target} kcal eaten, ${Math.abs(Math.round(remaining))} ${remaining >= 0 ? "left" : "over"} today`}
            >
              <span className="fuel-gauge__fill" style={{ width: `${eatenPct}%` }} />
              <i className="fuel-gauge__target" style={{ left: `${targetPct}%` }} />
            </div>
            <dl className="hero__ledger">
              <div className="is-eaten">
                <dt>Eaten</dt>
                <dd>
                  {Math.round(totals.kcal).toLocaleString()}
                  <em>kcal</em>
                </dd>
              </div>
              <div className="is-target">
                <dt>Target</dt>
                <dd>
                  {target.toLocaleString()}
                  <em>kcal</em>
                </dd>
              </div>
              <div className={remaining < 0 ? "is-over" : "is-left"}>
                <dt>{remaining >= 0 ? "Left" : "Over"}</dt>
                <dd>
                  {Math.abs(Math.round(remaining)).toLocaleString()}
                  <em>kcal</em>
                </dd>
              </div>
            </dl>
          </div>
          <div className="hero__actions">
            <button className="btn btn--primary" onClick={() => go("nutrition")}>
              Log a meal <ArrowRight size={16} />
            </button>
            <button className="btn btn--ghost-light" onClick={startSession}>
              <Dumbbell size={16} /> {active ? "Resume session" : "Start today's session"}
            </button>
          </div>
        </div>

        <div className="hero__side">
          <div className="hero__side-head">
            <span>Macros</span>
            <em>{MacroLeft(macro.protein - totals.protein, "protein")}</em>
          </div>
          <div className="hero__macros">
            <MacroRow label="Protein" value={totals.protein} target={macro.protein} tone="lime" />
            <MacroRow label="Carbs" value={totals.carbs} target={macro.carbs} tone="water" />
            <MacroRow label="Fat" value={totals.fat} target={macro.fat} tone="orange" />
          </div>
          <div className="hero__water">
            <div className="hero__water-head">
              <span>
                <Droplets size={15} /> Water
              </span>
              <strong>
                {(water / 1000).toFixed(2)} <small>/ {(waterGoal / 1000).toFixed(1)} L</small>
              </strong>
            </div>
            <div className="glass-row" aria-hidden="true">
              {Array.from({ length: glasses }).map((_, i) => (
                <i key={i} className={i < filledGlasses ? "is-full" : ""} />
              ))}
            </div>
            <div className="hero__water-foot">
              <span>{Math.max(0, waterGoal - water)} ml to go</span>
              <button onClick={() => addWater(250)} className="mini-action">
                <Plus size={13} /> 250 ml
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="stat-strip">
        <button className="stat-cell" onClick={() => go("profile")}>
          <span className="stat-cell__label">Body mass index</span>
          <div className="stat-cell__main">
            <strong>{bmiValue.toFixed(1)}</strong>
            <em className={`tag tag--${band.tone}`}>{band.label}</em>
          </div>
          <div className="bmi-scale" aria-hidden="true">
            <span style={{ left: `${Math.min(100, Math.max(0, ((bmiValue - 14) / 22) * 100))}%` }} />
          </div>
          <small>Healthy 18.5–24.9</small>
        </button>
        <button className="stat-cell" onClick={() => go("profile")}>
          <span className="stat-cell__label">Maintenance</span>
          <div className="stat-cell__main">
            <strong>{maintenance.toLocaleString()}</strong>
            <em className="stat-cell__unit">kcal</em>
          </div>
          <small>
            BMR {Math.round(maintenance / ACTIVITY[profile.activity].factor)} · {ACTIVITY[profile.activity].short.toLowerCase()} activity
          </small>
        </button>
        <div className="stat-cell">
          <span className="stat-cell__label">Training this week</span>
          <div className="stat-cell__main">
            <strong>{weekSessions.length}</strong>
            <em className="stat-cell__unit">sessions</em>
          </div>
          <small>{weekVolume > 0 ? `${Math.round(weekVolume).toLocaleString()} kg total volume` : "First one is the hardest."}</small>
        </div>
        <div className="stat-cell">
          <span className="stat-cell__label">Logged today</span>
          <div className="stat-cell__main">
            <strong>{food.length}</strong>
            <em className="stat-cell__unit">meals</em>
          </div>
          <small>{food.length ? `${Math.round(totals.protein)} g protein in the books` : "Nothing yet — start with protein."}</small>
        </div>
      </section>

      <div className="today-grid">
        <section className="panel session-tease">
          <div className="section-head">
            <div>
              <p className="kicker">On the plan</p>
              <h2>{active ? "Session in progress" : "Today's training"}</h2>
            </div>
            <span className={`tag tag--${suggestion.intensity === "Hard" ? "high" : suggestion.intensity === "Easy" ? "good" : "watch"}`}>
              {active ? "Active" : suggestion.intensity}
            </span>
          </div>

          <h3 className="session-tease__title">{active ? active.title : suggestion.title}</h3>
          <p className="session-tease__focus">{active ? `${active.exercises.reduce((s, e) => s + e.sets.length, 0)} sets logged so far` : suggestion.focus}</p>

          <div className="session-meta">
            <span><Timer size={15} /> {suggestion.minutes} min</span>
            <span><Dumbbell size={15} /> {suggestion.exercises.length} moves</span>
            <span><Flame size={15} /> {suggestion.rest}s rest</span>
          </div>

          <ul className="exercise-mini-list">
            {sessionItems.map((item) => (
              <li key={item.id}>
                <span className="exercise-mini-list__tick"><Check size={12} /></span>
                <div>
                  <strong>{item.name}</strong>
                  <small>{item.detail}</small>
                </div>
              </li>
            ))}
          </ul>

          <div className="session-tease__foot">
            <span className="session-tease__hint">
              {active ? "Your sets are saved in this browser." : "Warm up two minutes. Leave a rep in reserve."}
            </span>
            <button className="btn btn--primary" onClick={startSession}>
              {active ? "Resume" : "Start session"} <ArrowRight size={16} />
            </button>
          </div>
        </section>

        <section className="panel intake-panel">
          <div className="section-head">
            <div>
              <p className="kicker">The last seven days</p>
              <h2>Intake rhythm</h2>
            </div>
            <span className="chart-average">
              <TrendingUp size={14} /> avg {Math.round(weekData.reduce((s, d) => s + d.value, 0) / 7)}
            </span>
          </div>
          <MiniBars data={weekData} target={target} unit=" kcal" height={148} highlight={weekdayShort(today)} />
          <div className="intake-foot">
            <div>
              <strong>{weekData.filter((d) => d.value > 0 && Math.abs(d.value - target) <= target * 0.1).length}/7</strong>
              <span>days near target</span>
            </div>
            <p>{weekData.filter((d) => d.value > 0).length === 0 ? "No days logged yet. The chart fills itself as you log." : "Aim for the weekly average, not a perfect Tuesday."}</p>
          </div>

          <button className="coach-nudge" onClick={() => go("coach")}>
            <span className="coach-nudge__icon"><Sparkles size={17} /></span>
            <span>
              <strong>Coach's nudge</strong>
              <em>{nudge}</em>
            </span>
            <ArrowRight size={16} className="coach-nudge__arrow" />
          </button>
        </section>
      </div>

      <WinterArcCard state={state} profile={profile} update={update} notify={notify} go={go} />

      <StepsCard state={state} profile={profile} update={update} notify={notify} go={go} />

      <section className="activity-strip">
        <div className="activity-strip__lead">
          <span className="activity-strip__icon">
            <Timer size={18} />
          </span>
          <div>
            <p className="kicker">Off the gym floor</p>
            <h2>Outdoor & activity</h2>
            <p>Football, a walk, a swim — real movement counts, even when it is not a session.</p>
          </div>
        </div>
        <div className="activity-strip__figures">
          <div>
            <strong>{todayActivity.minutes}</strong>
            <span>min today</span>
          </div>
          <div>
            <strong>{todayActivity.kcal}</strong>
            <span>kcal burned</span>
          </div>
          <div>
            <strong>{weekActivity.minutes}</strong>
            <span>min this week</span>
          </div>
        </div>
        <button className="btn btn--ink" onClick={() => go("training")}>
          <Plus size={15} /> Log activity
        </button>
      </section>

      <section className="week-strip">
        <div className="week-strip__copy">
          <p className="kicker">Actions, not vibes</p>
          <h2>Small things, stacked.</h2>
          <p>
            Three habits carry most of the result: hit protein, log honestly, and train two to four times a
            week. Everything else is decoration.
          </p>
          <div className="week-strip__buttons">
            <button className="btn btn--ghost" onClick={() => go("water")}>
              <Droplets size={16} /> Water log
            </button>
            <button className="btn btn--ghost" onClick={() => go("coach")}>
              <Sparkles size={16} /> Ask the coach
            </button>
          </div>
        </div>
        <div className="week-strip__stats">
          <div>
            <span>Water today</span>
            <strong>{Math.round((water / waterGoal) * 100)}%</strong>
            <Meter value={water} max={waterGoal} tone="water" />
          </div>
          <div>
            <span>Protein today</span>
            <strong>{Math.round((totals.protein / macro.protein) * 100)}%</strong>
            <Meter value={totals.protein} max={macro.protein} tone="lime" />
          </div>
          <div>
            <span>Week's training</span>
            <strong>{weekSessions.length}<small>/4</small></strong>
            <Meter value={weekSessions.length} max={4} tone="orange" />
          </div>
        </div>
      </section>
    </div>
  );
}

function MacroLeft(left: number, label: string) {
  if (left <= 0) return `${label} goal hit`;
  return `${Math.round(left)}g ${label} left`;
}
