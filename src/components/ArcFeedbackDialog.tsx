import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Snowflake, X } from "lucide-react";
import { ARC_FEEDBACK_CHANGES, ARC_FEEDBACK_NOTE_MAX } from "../data/winterArc";

export interface ArcFeedbackDraft {
  changes: string[];
  note: string;
}

type Props = {
  /** Season key, e.g. "2026–27". */
  season: string;
  /** Title of the challenge that was just marked complete, or null when the whole arc was. */
  challenge: string | null;
  /** Called with the picked changes and note; the dialog closes either way. */
  onSave: (draft: ArcFeedbackDraft) => void;
  /** Called by Skip, the close button, Escape or a backdrop click. Saves nothing. */
  onSkip: () => void;
};

/**
 * Asks what changed after a Winter Arc challenge was marked complete: pick any
 * of the quick changes, add an optional note, or skip. Shown after ticking a
 * challenge and after marking the whole arc complete; the answer is saved on
 * the season's record (`state.arcRecords[season].feedback`) and shown in the
 * Profile record. Rendered in a portal to `document.body` in the browser (the
 * Arc card's stacking context would otherwise trap a fixed dialog), and plain
 * inline markup when rendered without a DOM for tests.
 */
export function ArcFeedbackDialog({ season, challenge, onSave, onSkip }: Props) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const cleanNote = note.replace(/\s+/g, " ").trim();
  const canSave = picked.length > 0 || cleanNote.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);

  const toggle = (change: string) =>
    setPicked((prev) => (prev.includes(change) ? prev.filter((c) => c !== change) : [...prev, change]));

  const save = () => {
    if (!canSave) return;
    // Keep the quick picks in the fixed order they are shown, whatever order they were tapped.
    onSave({
      changes: ARC_FEEDBACK_CHANGES.filter((c) => picked.includes(c)),
      note: cleanNote.slice(0, ARC_FEEDBACK_NOTE_MAX),
    });
  };

  const title = challenge ? "What changed after completing this challenge?" : `What changed over Winter Arc ${season}?`;
  const dialog = (
    <div
      className="modal arc-fb"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arc-fb-title"
      onMouseDown={(e) => e.target === e.currentTarget && onSkip()}
    >
      <div className="modal__card arc-fb__card">
        <p className="kicker">
          <Snowflake size={13} aria-hidden="true" /> Winter Arc feedback
        </p>
        <h2 id="arc-fb-title">{title}</h2>
        {challenge ? (
          <p className="arc-fb__challenge">&ldquo;{challenge}&rdquo;</p>
        ) : (
          <p className="arc-fb__challenge">Winter Arc {season} · whole arc</p>
        )}
        <p className="arc-fb__body">
          A challenge counts as complete once you have ticked it. Did it change anything for you? Pick what fits, add a
          note, or skip — it is optional and saved with your Winter Arc record in Profile.
        </p>

        <span className="arc-fb__label" id="arc-fb-changes-label">
          What changed?
        </span>
        <div className="arc-fb__chips" role="group" aria-labelledby="arc-fb-changes-label">
          {ARC_FEEDBACK_CHANGES.map((change) => {
            const on = picked.includes(change);
            return (
              <button
                key={change}
                type="button"
                className={`chip arc-fb__chip${on ? " is-active" : ""}`}
                aria-pressed={on}
                onClick={() => toggle(change)}
              >
                {on && <span aria-hidden="true">✓</span>}
                {change}
              </button>
            );
          })}
        </div>

        <label className="arc-fb__label" htmlFor="arc-fb-note">
          Anything else? <span>(optional)</span>
        </label>
        <textarea
          id="arc-fb-note"
          className="arc-fb__note"
          rows={3}
          maxLength={ARC_FEEDBACK_NOTE_MAX}
          placeholder="e.g. I stopped scrolling before bed and wake up easier."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <span className="arc-fb__count" aria-hidden="true">
          {note.length}/{ARC_FEEDBACK_NOTE_MAX}
        </span>

        <div className="confirm-actions arc-fb__actions">
          <button type="button" className="btn btn--ghost" onClick={onSkip} autoFocus>
            Skip
          </button>
          <button type="button" className="btn btn--primary" onClick={save} disabled={!canSave}>
            Save feedback
          </button>
        </div>
        <button type="button" className="confirm__close" onClick={onSkip} aria-label="Close feedback and skip">
          <X size={16} />
        </button>
      </div>
    </div>
  );

  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}
