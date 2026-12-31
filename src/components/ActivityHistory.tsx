import { useMemo } from "react";
import { BookOpen, Flame, Trash2 } from "lucide-react";
import type { ActivityDivision, ActivityEntry } from "../types";
import { INTENSITY } from "../data/activities";
import { EmptyState, Modal } from "./ui";
import {
  ACTIVITY_HISTORY_EMPTY,
  ACTIVITY_HISTORY_TITLE,
  activityDateText,
  groupActivitiesByMonth,
} from "../lib/activityHistory";

/**
 * History for the three activity-log divisions (games, yoga and other
 * activity): a five-entry preview inside the panel and a dialog with every
 * entry grouped by month. The sorting, grouping and copy helpers live in
 * `src/lib/activityHistory.ts`.
 */

/** One row of history: date, name, effort and burn, with an optional delete. */
function HistoryRow({
  entry,
  onDelete,
}: {
  entry: ActivityEntry;
  onDelete?: (entry: ActivityEntry) => void;
}) {
  const date = activityDateText(entry.date);
  return (
    <>
      <span className="activity-book-row__date">{date}</span>
      <span className="activity-book-row__main">
        <strong>{entry.name}</strong>
        <small>
          {entry.minutes} min · {INTENSITY[entry.intensity].label.toLowerCase()} · {entry.met} MET
        </small>
      </span>
      <span className="activity-book-row__kcal">
        <Flame size={12} aria-hidden="true" /> {entry.kcal.toLocaleString()} kcal
      </span>
      {onDelete && (
        <button
          type="button"
          className="icon-btn activity-book-row__del"
          onClick={() => onDelete(entry)}
          aria-label={`Delete ${entry.name} from ${date}`}
          title="Delete from history"
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

/**
 * The body of the history dialog: totals, then every entry grouped by month.
 * Kept separate from the modal so checks can render it on its own.
 */
export function ActivityHistoryBody({
  entries,
  division,
  onDelete,
}: {
  entries: ActivityEntry[];
  division: ActivityDivision;
  onDelete?: (entry: ActivityEntry) => void;
}) {
  const groups = useMemo(() => groupActivitiesByMonth(entries), [entries]);
  const totals = useMemo(
    () => entries.reduce((t, a) => ({ minutes: t.minutes + a.minutes, kcal: t.kcal + a.kcal }), { minutes: 0, kcal: 0 }),
    [entries],
  );
  const oldest = groups[groups.length - 1];

  if (groups.length === 0) {
    return <EmptyState title="No history yet" body={ACTIVITY_HISTORY_EMPTY[division]} />;
  }

  return (
    <div className="activity-book">
      <dl className="activity-book__totals">
        <div>
          <dt>Entries</dt>
          <dd>{entries.length}</dd>
        </div>
        <div>
          <dt>Minutes</dt>
          <dd>{totals.minutes.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Energy</dt>
          <dd>
            {totals.kcal.toLocaleString()}
            <small> kcal</small>
          </dd>
        </div>
        <div>
          <dt>Logging since</dt>
          <dd className="activity-book__since">{oldest?.label ?? "—"}</dd>
        </div>
      </dl>
      <p className="activity-book__note">
        <BookOpen size={14} aria-hidden="true" />
        {groups.length} month{groups.length === 1 ? "" : "s"}, newest first. Every entry is kept for good.
      </p>

      {groups.map((group) => (
        <section className="activity-book__month" key={group.key} aria-label={group.label}>
          <h3>
            {group.label}
            <span>
              {group.entries.length} entr{group.entries.length === 1 ? "y" : "ies"} · {group.minutes.toLocaleString()} min
            </span>
          </h3>
          <ul>
            {group.entries.map((a) => (
              <li key={a.id} className="activity-book-row">
                <HistoryRow entry={a} onDelete={onDelete} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The history dialog for one division: games, yoga or other activity. */
export function ActivityHistoryDialog({
  open,
  onClose,
  division,
  entries,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  division: ActivityDivision;
  entries: ActivityEntry[];
  onDelete?: (entry: ActivityEntry) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={ACTIVITY_HISTORY_TITLE[division]}
      description="Every game, class and session you log is kept here for good — nothing is trimmed. Delete any you don't want, and it's gone for good."
      wide
    >
      <ActivityHistoryBody entries={entries} division={division} onDelete={onDelete} />
    </Modal>
  );
}

/** The five-entry preview inside the activity panel, newest past day first. */
export function ActivityHistoryPreview({
  entries,
  today,
  onDelete,
}: {
  entries: ActivityEntry[];
  today: string;
  onDelete: (entry: ActivityEntry) => void;
}) {
  const earlier = entries.filter((a) => a.date !== today);
  if (earlier.length === 0) {
    return (
      <p className="activity-history__hint">
        {entries.length === 0
          ? "Nothing logged yet — anything you log today will be listed here tomorrow."
          : "Nothing from earlier days yet — today’s entries will be listed here once the day is over."}
      </p>
    );
  }
  return (
    <>
      <ul className="activity-history__list">
        {earlier.slice(0, 5).map((a) => (
          <li key={a.id}>
            <HistoryRow entry={a} onDelete={onDelete} />
          </li>
        ))}
      </ul>
      {earlier.length > 5 && (
        <p className="activity-history__note">
          Newest 5 from earlier days · all {entries.length} entries kept for good
        </p>
      )}
    </>
  );
}
