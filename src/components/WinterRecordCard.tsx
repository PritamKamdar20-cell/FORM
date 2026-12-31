import { useEffect, useState } from "react";
import { Check, Snowflake } from "lucide-react";
import type { AppState, ArcSeasonRecord } from "../types";
import { fetchAllArcPicks, type WinterArcPicks } from "../lib/arcPicks";
import { arcFeedbackLabel, winterArcRecord } from "../lib/winterArc";
import { censorWords } from "../lib/reviews";

/**
 * Profile card: one row for every Winter Arc season, newest first, labelled by
 * its season ("Winter Arc 2026–27") and keeping only the record — how many
 * challenges were completed. The record is stored with the user's data
 * (`state.arcRecords`) and kept for good, so a season stays listed even after
 * its YouTube picks are gone from the server. Saved ticks never contain a
 * video: an automatic pick is stored as month + slot. A season the user marked
 * complete on Today (from 18 February to the last day of February) is flagged
 * as a completed challenge. Seasons picked automatically from YouTube
 * (`/api/winter-arc?season=all`) count their pick ticks; the hand-picked
 * editions fill in when the Worker has no picks for a season. When the user
 * answered the feedback prompt after marking a challenge (or the whole arc)
 * complete, their answers are listed under the season: the challenge label,
 * the picked changes and any note. Bad words in a note are masked ("f***")
 * but the feedback is never hidden or dropped.
 */
export function WinterRecordCard({
  state,
}: {
  state: Pick<AppState, "arcChallenges"> & { arcRecords?: Record<string, ArcSeasonRecord> };
}) {
  const [picks, setPicks] = useState<WinterArcPicks[]>([]);
  useEffect(() => {
    let alive = true;
    void fetchAllArcPicks().then((docs) => {
      if (alive) setPicks(Object.values(docs));
    });
    return () => {
      alive = false;
    };
  }, []);
  const rows = winterArcRecord(state, picks);
  const done = rows.filter((r) => r.completed).length;
  return (
    <section className="winter-record" aria-label="Winter Arc record">
      <p className="kicker">
        <Snowflake size={13} aria-hidden="true" /> Winter Arc record
      </p>
      <ul className="winter-record__list">
        {rows.map((row) => (
          <li key={row.season} className={row.completed ? "is-complete" : ""}>
            <div className="winter-record__row">
              <span className="winter-record__icon" aria-hidden="true">
                {row.completed ? <Check size={14} /> : <Snowflake size={14} />}
              </span>
              <div className="winter-record__copy">
                <strong>Winter Arc {row.season}</strong>
                <small>
                  {row.completed
                    ? `Challenge completed · ${row.tried} of ${row.total} completed`
                    : `${row.tried} of ${row.total} challenges completed`}
                </small>
              </div>
              {row.completed && <em className="winter-record__tag">Completed</em>}
            </div>
            {row.feedback.length > 0 && (
              <div className="winter-record__feedback">
                <span className="winter-record__feedback-title">What changed</span>
                <ul aria-label={`What changed in Winter Arc ${row.season}`}>
                  {row.feedback.map((f) => (
                    <li key={f.key} className="winter-record__fb">
                      <em className="winter-record__fb-label">{arcFeedbackLabel(f.key)}</em>
                      {f.changes.length > 0 && (
                        <span className="winter-record__changes">
                          {f.changes.map((change) => (
                            <span key={change} className="winter-record__change">
                              {change}
                            </span>
                          ))}
                        </span>
                      )}
                      {f.note && <p className="winter-record__fb-note">{censorWords(f.note)}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="winter-record__note">
        {done > 0 ? `${done} completed season${done === 1 ? "" : "s"} saved with your data. ` : ""}
        Tick challenges on Today from 18 February to the season&rsquo;s last day, then mark the season complete. Every
        season&rsquo;s record is saved with your data for good, labelled by its season.
      </p>
    </section>
  );
}
