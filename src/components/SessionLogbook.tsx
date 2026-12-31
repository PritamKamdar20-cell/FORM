import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, Trash2 } from "lucide-react";
import type { WorkoutSession } from "../types";
import { EXERCISE_MAP } from "../data/exercises";
import { prettyDateKey, setLabel, totalSets, volumeOf } from "../lib/calc";
import { EmptyState, Modal } from "./ui";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Months newest first; a finished session is never left out of this list. */
type MonthGroup = { key: string; label: string; sessions: WorkoutSession[] };

/** "2026-12-24" → "2026-12". Anything without a readable date falls into one "Earlier" group. */
export function sessionMonthKey(date: string): string {
  return /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : "earlier";
}

/** "2026-12" → "December 2026". */
export function sessionMonthLabel(key: string): string {
  if (key === "earlier") return "Earlier";
  const [year, month] = key.split("-").map(Number);
  const name = MONTH_NAMES[(month || 1) - 1] ?? "";
  return name ? `${name} ${year}` : "Earlier";
}

/** Newest first, then grouped by month so a long log stays easy to scan. */
export function groupSessionsByMonth(sessions: WorkoutSession[]): MonthGroup[] {
  const sorted = [...sessions].sort(
    (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0) || b.date.localeCompare(a.date),
  );
  const groups: MonthGroup[] = [];
  for (const w of sorted) {
    const key = sessionMonthKey(w.date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.sessions.push(w);
    else groups.push({ key, label: sessionMonthLabel(key), sessions: [w] });
  }
  return groups;
}

/**
 * The body of the logbook: totals, then every session grouped by month. Kept
 * separate from the modal so it can be rendered on its own in checks.
 */
export function LogbookBody({
  sessions,
  onDelete,
}: {
  sessions: WorkoutSession[];
  onDelete?: (session: WorkoutSession) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const groups = useMemo(() => groupSessionsByMonth(sessions), [sessions]);
  const totals = useMemo(() => {
    let sets = 0;
    let volume = 0;
    for (const w of sessions) {
      sets += totalSets(w);
      volume += volumeOf(w);
    }
    return { sets, volume };
  }, [sessions]);
  const oldest = groups[groups.length - 1];

  if (groups.length === 0) {
    return (
      <EmptyState
        title="No sessions yet"
        body="Build a custom session or start a day from your plan. Finished sessions stay in your logbook for good."
      />
    );
  }

  return (
    <div className="logbook">
      <dl className="logbook__totals">
        <div>
          <dt>Sessions</dt>
          <dd>{sessions.length}</dd>
        </div>
        <div>
          <dt>Sets</dt>
          <dd>{totals.sets.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Volume</dt>
          <dd>
            {Math.round(totals.volume).toLocaleString()}
            <small> kg</small>
          </dd>
        </div>
        <div>
          <dt>Logging since</dt>
          <dd className="logbook__since">{oldest?.label ?? "—"}</dd>
        </div>
      </dl>
      <p className="logbook__note">
        <BookOpen size={14} aria-hidden="true" />
        {groups.length} month{groups.length === 1 ? "" : "s"}, newest first. Open a session to see every set in it.
      </p>

      {groups.map((group) => (
        <section className="logbook__month" key={group.key} aria-label={group.label}>
          <h3>
            {group.label}
            <span>
              {group.sessions.length} session{group.sessions.length === 1 ? "" : "s"}
            </span>
          </h3>
          <ul>
            {group.sessions.map((w) => {
              const isOpen = expanded === w.id;
              const sets = totalSets(w);
              const volume = Math.round(volumeOf(w));
              return (
                <li key={w.id} className={`logbook-row ${isOpen ? "is-open" : ""}`}>
                  <div className="logbook-row__head">
                    <button
                      type="button"
                      className="logbook-row__toggle"
                      onClick={() => setExpanded(isOpen ? null : w.id)}
                      aria-expanded={isOpen}
                    >
                      <span className="logbook-row__date">{prettyDateKey(w.date)}</span>
                      <span className="logbook-row__title">
                        <strong>{w.title}</strong>
                        <small>
                          {w.exercises.length} move{w.exercises.length === 1 ? "" : "s"} · {sets} set{sets === 1 ? "" : "s"}
                          {volume > 0 ? ` · ${volume.toLocaleString()} kg` : ""}
                        </small>
                      </span>
                      <ChevronDown size={16} aria-hidden="true" className="logbook-row__chevron" />
                    </button>
                    {onDelete && (
                      <button
                        type="button"
                        className="icon-btn logbook-row__delete"
                        onClick={() => onDelete(w)}
                        aria-label={`Delete saved session: ${w.title}, ${prettyDateKey(w.date)}`}
                        title="Delete session"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  {isOpen && (
                    <ul className="logbook-row__sets">
                      {w.exercises.map((ex, i) => (
                        <li key={`${ex.exerciseId}-${i}`}>
                          <span>{EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId}</span>
                          <span className="logbook-pills">
                            {ex.sets.map((set, j) => (
                              <span className="logbook-pill" key={j}>
                                {setLabel(set)}
                              </span>
                            ))}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/**
 * The whole training log, forever: every finished session grouped by month,
 * each one opening to show its exercises and every set. Nothing is trimmed or
 * hidden — the logbook is simply the list of `state.workouts`.
 */
export function SessionLogbook({
  open,
  onClose,
  sessions,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  sessions: WorkoutSession[];
  onDelete?: (session: WorkoutSession) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Logbook"
      description="Every session you finish is kept here for good — nothing is trimmed. Delete any you don't want, and it's gone for good."
      wide
    >
      <LogbookBody sessions={sessions} onDelete={onDelete} />
    </Modal>
  );
}
