import { Check, Droplets, Minus, Plus, TimerReset } from "lucide-react";
import type { PageAPI } from "../lib/pageTypes";
import {
  dayKey,
  lastNDays,
  pct,
  prettyDate,
  waterTarget,
  weekdayShort,
} from "../lib/calc";
import { Meter, MiniBars } from "../components/ui";
import { useConfirm } from "../lib/confirm";

export function Water({ state, profile, update, notify }: PageAPI) {
  const confirm = useConfirm();
  const today = dayKey();
  const goal = waterTarget(profile);
  const current = state.water[today] ?? 0;
  const percent = Math.round(pct(current, goal));
  const left = Math.max(0, goal - current);
  const glassMl = 250;
  const glasses = Math.ceil(goal / glassMl);
  const filled = Math.min(glasses, Math.round(current / glassMl));

  const add = (ml: number) => {
    update((s) => ({ ...s, water: { ...s.water, [today]: Math.max(0, (s.water[today] ?? 0) + ml) } }));
    if (ml > 0) notify(`+${ml} ml logged. ${left - ml > 0 ? `${left - ml} ml to go.` : "Daily goal hit."}`);
    else notify(`${Math.abs(ml)} ml removed.`);
  };

  const undo = async () => {
    const amount = Math.min(250, current);
    if (amount <= 0) return;
    const ok = await confirm({
      title: "Remove 250 ml from today?",
      body: `This takes today's water from ${(current / 1000).toFixed(2)} L to ${(Math.max(0, current - amount) / 1000).toFixed(2)} L.`,
      confirmLabel: "Remove 250 ml",
      destructive: true,
    });
    if (ok) add(-amount);
  };

  const week = lastNDays(7);
  const weekData = week.map((d) => ({
    label: weekdayShort(d),
    value: state.water[d] ?? 0,
  }));
  const hitDays = week.filter((d) => (state.water[d] ?? 0) >= goal).length;
  const loggedDays = week.filter((d) => (state.water[d] ?? 0) > 0);
  const avg = loggedDays.length
    ? Math.round(loggedDays.reduce((s, d) => s + (state.water[d] ?? 0), 0) / loggedDays.length)
    : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Hydration · {prettyDate()}</p>
          <h1>
            Water wins.
            <span className="page-head__sub">Most people are one bottle behind.</span>
          </h1>
        </div>
        <button className="btn btn--primary" onClick={() => add(250)}>
          <Plus size={17} /> 250 ml
        </button>
      </header>

      <section className="water-hero">
        <div className="water-hero__copy">
          <span className="water-hero__badge">
            <Droplets size={15} /> {percent >= 100 ? "Goal reached" : "Today's hydration"}
          </span>
          <div className="water-hero__number">
            <strong>{(current / 1000).toFixed(2)}</strong>
            <span>
              L
              <em>of {(goal / 1000).toFixed(1)} L target</em>
            </span>
          </div>
          <Meter value={current} max={goal} tone="water" height={10} label="Water progress" />
          <div className="water-hero__meta">
            <span>{percent}% complete</span>
            <span>{left > 0 ? `${left} ml to go` : "Target cleared ✓"}</span>
          </div>

          <div className="water-buttons">
            {[200, 250, 500].map((ml) => (
              <button key={ml} className={ml === 250 ? "btn btn--primary" : "btn btn--ghost-light"} onClick={() => add(ml)}>
                <Plus size={15} /> {ml} ml
              </button>
            ))}
            <button className="btn btn--ghost-light" onClick={() => void undo()} disabled={current <= 0} aria-label="Undo 250 millilitres" title={current <= 0 ? "Nothing logged yet" : "Remove 250 ml"}>
              <Minus size={15} /> Undo
            </button>
          </div>

          <p className="water-hero__target-note">
            Target = 35 ml per kg of bodyweight{profile.activity === "moderate" || profile.activity === "high" || profile.activity === "athlete" ? ", plus an activity allowance." : "."} On hot or very sweaty days, add another 500 ml.
          </p>
        </div>

        <div className="water-hero__visual" aria-hidden="true">
          <div className="bottle">
            <div className="bottle__cap" />
            <div className="bottle__neck" />
            <div className="bottle__body">
              <div className="bottle__liquid" style={{ height: `${Math.min(100, percent)}%` }}>
                <div className="bottle__surface" />
              </div>
              <div className="bottle__fill-label">
                <strong>{percent}%</strong>
                <span>full</span>
              </div>
            </div>
          </div>
          <div className="glass-count">
            {Array.from({ length: glasses }).map((_, i) => (
              <i key={i} className={i < filled ? "is-full" : ""} />
            ))}
          </div>
          <span className="glass-count__caption">
            {filled} of {glasses} glasses · 250 ml each
          </span>
        </div>
      </section>

      <div className="water-grid">
        <section className="panel water-week">
          <div className="section-head">
            <div>
              <p className="kicker">The week</p>
              <h2>Daily intake</h2>
            </div>
            <span className="chart-average">
              avg <strong>{(avg / 1000).toFixed(1)} L</strong>
            </span>
          </div>
          <MiniBars data={weekData} target={goal} tone="water" unit=" ml" height={170} highlight={weekdayShort(today)} />
          <div className="water-week__foot">
            <div>
              <strong>{hitDays}<small>/7</small></strong>
              <span>days on target</span>
            </div>
            <div>
              <strong>{glasses}</strong>
              <span>glasses a day</span>
            </div>
            <div>
              <strong>{Math.ceil(left / 250)}</strong>
              <span>left today</span>
            </div>
          </div>
        </section>

        <section className="panel water-rhythm">
          <div className="section-head">
            <div>
              <p className="kicker">Simple system</p>
              <h2>A day of sipping</h2>
            </div>
            <TimerReset size={18} />
          </div>
          <ul className="rhythm-list">
            <li>
              <span className="rhythm-time">7:00</span>
              <div>
                <strong>500 ml on waking</strong>
                <p>Before coffee, before your phone.</p>
              </div>
              <Check size={15} className={current >= 500 ? "is-done" : ""} />
            </li>
            <li>
              <span className="rhythm-time">12:30</span>
              <div>
                <strong>One glass with lunch</strong>
                <p>Water first, then the plate.</p>
              </div>
              <Check size={15} className={current >= goal * 0.4 ? "is-done" : ""} />
            </li>
            <li>
              <span className="rhythm-time">17:30</span>
              <div>
                <strong>500 ml around training</strong>
                <p>Sip before and after, not only mid-set.</p>
              </div>
              <Check size={15} className={current >= goal * 0.7 ? "is-done" : ""} />
            </li>
            <li>
              <span className="rhythm-time">21:00</span>
              <div>
                <strong>Top up to target</strong>
                <p>Slow down an hour before bed.</p>
              </div>
              <Check size={15} className={current >= goal ? "is-done" : ""} />
            </li>
          </ul>
          <div className="water-fact">
            <Droplets size={16} />
            <p>
              A 2% drop in body water can show up as fatigue and weaker gym numbers. Pale-straw urine is a better
              gauge than thirst.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
