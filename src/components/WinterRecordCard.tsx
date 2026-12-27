import { Check, Snowflake } from "lucide-react";
import type { AppState } from "../types";
import { winterArcRecord } from "../lib/winterArc";

/**
 * Profile card: one row for every Winter Arc edition in the data, newest first.
 * A season the user marked complete on Today (from 18 February to the season's
 * last day) is flagged as a completed challenge; the others show how many of
 * their challenges were tried.
 */
export function WinterRecordCard({ state }: { state: Pick<AppState, "arcChallenges"> }) {
  const rows = winterArcRecord(state);
  const done = rows.filter((r) => r.completed).length;
  return (
    <section className="winter-record" aria-label="Winter Arc record">
      <p className="kicker">
        <Snowflake size={13} aria-hidden="true" /> Winter Arc record
      </p>
      <ul className="winter-record__list">
        {rows.map((row) => (
          <li key={row.season} className={row.completed ? "is-complete" : ""}>
            <span className="winter-record__icon" aria-hidden="true">
              {row.completed ? <Check size={14} /> : <Snowflake size={14} />}
            </span>
            <div className="winter-record__copy">
              <strong>Winter Arc {row.season}</strong>
              <small>
                {row.completed
                  ? `Challenge completed · ${row.tried} of ${row.total} tried`
                  : `${row.tried} of ${row.total} challenges tried`}
              </small>
            </div>
            {row.completed && <em className="winter-record__tag">Completed</em>}
          </li>
        ))}
      </ul>
      <p className="winter-record__note">
        {done > 0 ? `${done} completed season${done === 1 ? "" : "s"} saved with your data. ` : ""}
        Mark a season complete on Today from 18 February to its last day. Every season stays listed here.
      </p>
    </section>
  );
}
