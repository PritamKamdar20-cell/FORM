import { useMemo, useState } from "react";
import { BookOpen, ChevronRight, Flame, Pin, Plus, Search, Timer, Trash2 } from "lucide-react";
import type { ActivityDivision, ActivityEntry, ActivityKind, ActivityPreset, IntensityKey } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import {
  ACTIVITY_KINDS,
  INTENSITY,
  KIND_LABEL,
  MAX_PINS,
  activityDivision,
  activityKcal,
  activitiesForDivision,
  canPinDivision,
  effectiveMet,
  orderByPins,
  sanitizePins,
  togglePin,
} from "../data/activities";
import { dayKey, lastNDays, uid } from "../lib/calc";
import { SectionHead, Stepper, Chip, EmptyState, Modal } from "./ui";
import { useConfirm } from "../lib/confirm";
import { ActivityHistoryDialog, ActivityHistoryPreview } from "./ActivityHistory";
import { activityDateText, sortActivities } from "../lib/activityHistory";

const INTENSITIES: IntensityKey[] = ["easy", "steady", "hard"];

/** Per-division wording: each division is its own log with its own presets. */
const COPY: Record<ActivityDivision, { title: string; hint: string; search: string; empty: string }> = {
  games: {
    title: "Games",
    hint: "Team and racket games. Matches, practice and shootarounds — all of it counts toward your week.",
    search: "Search football, cricket, badminton…",
    empty: "A kickabout or a few sets count. Pick a game above and it lands here.",
  },
  yoga: {
    title: "Yoga & pilates",
    hint: "Classes and home sessions that build mobility and calm. Log minutes here, or run a flow on the mat.",
    search: "Search yoga or pilates…",
    empty: "Roll out the mat, or pick a class above to log it here.",
  },
  other: {
    title: "Other activity",
    hint: "Walks, runs, swims, rides, winter days and studio classes — everything outside the gym and games.",
    search: "Search walking, swimming, cycling…",
    empty: "A 20-minute walk counts. Pick anything above and it lands here.",
  },
};

/**
 * Logs the activities of one Training division (games, yoga or other activity).
 * Gym work has its own session logger; everything else is logged here and
 * counted toward the week.
 */
export function ActivityLog({
  state,
  profile,
  update,
  notify,
  division,
}: Pick<PageAPI, "state" | "profile" | "update" | "notify"> & { division: ActivityDivision }) {
  const askConfirm = useConfirm();
  const [kind, setKind] = useState<"all" | ActivityKind>("all");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ActivityPreset | null>(null);
  const [minutes, setMinutes] = useState(45);
  const [intensity, setIntensity] = useState<IntensityKey>("steady");
  const [histOpen, setHistOpen] = useState(false);

  const copy = COPY[division];
  const canPin = canPinDivision(division);
  const pins = useMemo(() => sanitizePins(state.pins), [state.pins]);
  const presets = useMemo(() => activitiesForDivision(division), [division]);
  // Only offer the kind chips this division actually has (yoga has a single kind).
  const kinds = useMemo(() => {
    const seen: ActivityKind[] = [];
    for (const p of presets) if (!seen.includes(p.kind)) seen.push(p.kind);
    return ACTIVITY_KINDS.filter((k) => seen.includes(k));
  }, [presets]);

  const today = dayKey();
  const week = lastNDays(7);
  const mine = state.activities.filter((a) => week.includes(a.date) && activityDivision(a) === division);
  const todayEntries = state.activities
    .filter((a) => a.date === today && activityDivision(a) === division)
    .sort((a, b) => a.id.localeCompare(b.id));
  const weekMinutes = mine.reduce((s, a) => s + a.minutes, 0);
  const weekKcal = mine.reduce((s, a) => s + a.kcal, 0);
  // Every entry of this division, all time, newest day first — the same list
  // the history dialog shows, nothing trimmed.
  const history = useMemo(
    () => sortActivities(state.activities.filter((a) => activityDivision(a) === division)),
    [state.activities, division],
  );
  const historyMinutes = history.reduce((s, a) => s + a.minutes, 0);
  const historyKcal = history.reduce((s, a) => s + a.kcal, 0);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presets.filter((a) => (kind === "all" || a.kind === kind) && (!q || a.name.toLowerCase().includes(q)));
  }, [presets, kind, query]);
  // Pinned games / activities come first, in the order they were pinned.
  const ordered = useMemo(() => (canPin ? orderByPins(list, pins) : list), [list, pins, canPin]);
  const pinnedHere = canPin ? presets.filter((a) => pins.includes(a.id)).length : 0;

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

  const pin = async (activity: ActivityPreset) => {
    const on = !pins.includes(activity.id);
    if (on && pins.length >= MAX_PINS) {
      notify(`You can pin up to ${MAX_PINS} activities. Unpin one first.`);
      return;
    }
    if (!on) {
      // Pinning is instant; unpinning asks first so a stray tap never reorders the list.
      const ok = await askConfirm({
        title: `Unpin ${activity.name}?`,
        body: `${activity.name} will go back to its usual place in the list.`,
        detail: "You can pin it again whenever you like.",
        confirmLabel: "Unpin",
      });
      if (!ok) return;
    }
    update((s) => ({ ...s, pins: sanitizePins(togglePin(s.pins, activity.id)) }));
    notify(on ? `Pinned “${activity.name}”.` : `Unpinned “${activity.name}”.`);
  };

  const remove = async (entry: ActivityEntry) => {
    const ok = await askConfirm({
      title: "Remove this activity?",
      body: `${entry.name} on ${activityDateText(entry.date)} will be taken out of your log and its calories removed from your totals.`,
      detail: "Your other entries stay exactly as they are. This cannot be undone.",
      confirmLabel: "Remove",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, activities: s.activities.filter((a) => a.id !== entry.id) }));
    notify("Activity removed from your history.");
  };

  return (
    <section className={`panel activity-panel activity-panel--${division}`} aria-label={copy.title}>
      <SectionHead
        title={copy.title}
        hint={copy.hint}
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
            placeholder={copy.search}
            aria-label={`Search ${copy.title.toLowerCase()}`}
          />
        </label>
        {kinds.length > 1 && (
          <div className="filter-row filter-row--tight">
            <Chip active={kind === "all"} onClick={() => setKind("all")}>
              Everything
            </Chip>
            {kinds.map((k) => (
              <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
                {KIND_LABEL[k]}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {canPin && pinnedHere === 0 && (
        <p className="activity-pin-hint">
          <Pin size={12} /> Pin your usual {division === "games" ? "games" : "activities"} to keep them at the top.
        </p>
      )}

      <div className="activity-grid">
        {ordered.map((a) => {
          const isPinned = canPin && pins.includes(a.id);
          return (
            <div className={`activity-tile-wrap${isPinned ? " is-pinned" : ""}`} key={a.id}>
              <button type="button" className="activity-tile" onClick={() => open(a)}>
                <span className={`activity-tile__kind is-${a.kind}`}>{KIND_LABEL[a.kind]}</span>
                <strong>{a.name}</strong>
                <span className="activity-tile__meta">
                  <Timer size={12} /> ~{activityKcal(a.met, profile.weightKg, 60)} kcal / hour
                </span>
              </button>
              {canPin && (
                <button
                  type="button"
                  className="activity-pin"
                  aria-pressed={isPinned}
                  aria-label={isPinned ? `Unpin ${a.name}` : `Pin ${a.name} to the top`}
                  title={isPinned ? "Unpin" : "Pin to the top"}
                  onClick={() => void pin(a)}
                >
                  <Pin size={13} fill={isPinned ? "currentColor" : "none"} />
                </button>
              )}
            </div>
          );
        })}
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
          <EmptyState title="No movement logged today" body={copy.empty} />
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
                  onClick={() => void remove(a)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="activity-history">
        <div className="activity-history__head">
          <strong>History</strong>
          <span>
            {history.length === 0
              ? "Nothing logged yet"
              : `${history.length} ${history.length === 1 ? "entry" : "entries"} · ${historyMinutes.toLocaleString()} min · ${historyKcal.toLocaleString()} kcal`}
          </span>
        </div>
        <ActivityHistoryPreview entries={history} today={today} onDelete={(a) => void remove(a)} />
        <button type="button" className="activity-history__all" onClick={() => setHistOpen(true)}>
          <BookOpen size={15} aria-hidden="true" />
          <span className="activity-history__all-label">Open history</span>
          <em>{history.length}</em>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      <ActivityHistoryDialog
        open={histOpen}
        onClose={() => setHistOpen(false)}
        division={division}
        entries={history}
        onDelete={(a) => void remove(a)}
      />

      <Modal
        open={Boolean(picked)}
        onClose={() => setPicked(null)}
        title={picked?.name ?? "Log activity"}
        description="Rough duration and effort is enough — calories are estimated from your weight."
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
            <button className="btn btn--primary btn--block" onClick={log}>
              <Plus size={16} /> Log {minutes} minutes
            </button>
          </div>
        )}
      </Modal>
    </section>
  );
}
