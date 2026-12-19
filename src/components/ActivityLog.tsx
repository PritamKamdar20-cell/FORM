import { useMemo, useState } from "react";
import { Flame, Plus, Search, Timer, Trash2 } from "lucide-react";
import type { ActivityKind, ActivityPreset, IntensityKey } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import { ACTIVITIES, ACTIVITY_KINDS, INTENSITY, KIND_LABEL, activityKcal, effectiveMet } from "../data/activities";
import { activityGuide } from "../data/activityGuides";
import { GuidePanel } from "./GuidePanel";
import { dayKey, lastNDays, uid } from "../lib/calc";
import { SectionHead, Stepper, Chip, EmptyState, Modal } from "./ui";
import { useConfirm } from "../lib/confirm";

const INTENSITIES: IntensityKey[] = ["easy", "steady", "hard"];

/**
 * Logs outdoor games and everyday movement. A game of football is training
 * too, so it belongs next to the gym work rather than in a separate tracker.
 */
export function ActivityLog({ state, profile, update, notify }: Pick<PageAPI, "state" | "profile" | "update" | "notify">) {
  const askConfirm = useConfirm();
  const [kind, setKind] = useState<"all" | ActivityKind>("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ActivityPreset | null>(null);
  const [minutes, setMinutes] = useState(45);
  const [intensity, setIntensity] = useState<IntensityKey>("steady");

  const today = dayKey();
  const week = lastNDays(7);
  const mine = state.activities.filter((a) => week.includes(a.date));
  const todayEntries = state.activities.filter((a) => a.date === today).sort((a, b) => a.id.localeCompare(b.id));
  const weekMinutes = mine.reduce((s, a) => s + a.minutes, 0);
  const weekKcal = mine.reduce((s, a) => s + a.kcal, 0);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ACTIVITIES.filter((a) => (kind === "all" || a.kind === kind) && (!q || a.name.toLowerCase().includes(q)));
  }, [kind, query]);

  const previewKcal = picked ? activityKcal(picked.met, profile.weightKg, minutes, intensity) : 0;

  const open = (activity: ActivityPreset) => {
    setPicked(activity);
    setMinutes(activity.met >= 8 ? 30 : 45);
    setIntensity("steady");
  };

  const log = () => {
    if (!picked || minutes <= 0) return;
    const entry = {
      id: uid("act"),
      date: today,
      activityId: picked.id,
      name: picked.name,
      kind: picked.kind,
      minutes,
      intensity,
      kcal: activityKcal(picked.met, profile.weightKg, minutes, intensity),
      met: effectiveMet(picked.met, intensity),
    };
    update((s) => ({ ...s, activities: [...s.activities, entry] }));
    notify(`${picked.name} logged — about ${entry.kcal} kcal.`);
    setPicked(null);
  };

  const remove = async (id: string, name: string) => {
    const ok = await askConfirm({
      title: "Remove this activity?",
      body: `${name} will be taken out of your log and its calories removed from your week.`,
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, activities: s.activities.filter((a) => a.id !== id) }));
    notify("Activity removed.");
  };

  return (
    <section className="panel activity-panel">
      <SectionHead
        title="Outdoor & activity"
        hint="Games, walks, swims and classes. Logged here, counted in your week."
        action={
          <div className="activity-summary">
            <span>
              <strong>{weekMinutes}</strong> min this week
            </span>
            <span>
              <Flame size={13} /> <strong>{weekKcal.toLocaleString()}</strong> kcal
            </span>
          </div>
        }
      />

      <div className="activity-tools">
        <label className="activity-search">
          <Search size={14} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search football, badminton, hiking…"
            aria-label="Search activities"
          />
        </label>
        <div className="filter-row filter-row--tight">
          <Chip active={kind === "all"} onClick={() => setKind("all")}>
            Everything
          </Chip>
          {ACTIVITY_KINDS.map((k) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </Chip>
          ))}
        </div>
      </div>

      <div className="activity-grid">
        {list.map((a) => (
          <button type="button" className="activity-tile" key={a.id} onClick={() => open(a)}>
            <span className={`activity-tile__kind is-${a.kind}`}>{KIND_LABEL[a.kind]}</span>
            <strong>{a.name}</strong>
            <span className="activity-tile__meta">
              <Timer size={12} /> ~{activityKcal(a.met, profile.weightKg, 60)} kcal / hour
            </span>
            <span className="activity-tile__add" aria-hidden="true">
              <Plus size={14} />
            </span>
          </button>
        ))}
        {list.length === 0 && <p className="activity-empty">Nothing matches “{query}”. Try a broader word.</p>}
      </div>

      <div className="activity-log">
        <div className="activity-log__head">
          <strong>Today</strong>
          <span>
            {todayEntries.reduce((s, a) => s + a.minutes, 0)} min ·{" "}
            {todayEntries.reduce((s, a) => s + a.kcal, 0)} kcal
          </span>
        </div>
        {todayEntries.length === 0 ? (
          <EmptyState
            title="No movement logged today"
            body="A 20-minute walk counts. Pick anything above and it lands here."
          />
        ) : (
          <ul>
            {todayEntries.map((a) => (
              <li key={a.id}>
                <div className="activity-log__main">
                  <strong>{a.name}</strong>
                  <span>
                    {a.minutes} min · {INTENSITY[a.intensity].label.toLowerCase()} · {a.met} MET
                  </span>
                </div>
                <em>{a.kcal} kcal</em>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => void remove(a.id, a.name)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={Boolean(picked)}
        onClose={() => setPicked(null)}
        title={picked?.name ?? "Log activity"}
        description="How to play, what to watch out for, the rules — then log it. Rough duration and effort is enough."
      >
        {picked && (
          <div className="activity-form">
            <div className="activity-form__row">
              <span>How long?</span>
              <Stepper value={minutes} onChange={setMinutes} step={5} min={5} max={300} suffix=" min" label="minutes" />
            </div>
            <div className="activity-form__row">
              <span>How hard?</span>
              <div className="filter-row filter-row--tight">
                {INTENSITIES.map((key) => (
                  <Chip key={key} active={intensity === key} onClick={() => setIntensity(key)}>
                    {INTENSITY[key].label}
                  </Chip>
                ))}
              </div>
            </div>
            <p className="activity-form__hint">{INTENSITY[intensity].note}</p>
            <div className="activity-form__burn">
              <Flame size={16} />
              <strong>{previewKcal} kcal</strong>
              <span>
                {minutes} min · {Math.round(picked.met * INTENSITY[intensity].factor)} MET at {Math.round(profile.weightKg)} kg
              </span>
            </div>
            {picked.tip && <p className="activity-form__tip">{picked.tip}</p>}
            <GuidePanel compact className="activity-form__guide" guide={activityGuide(picked)} />
            <button className="btn btn--primary btn--block" onClick={log}>
              <Plus size={16} /> Log {minutes} minutes
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}
