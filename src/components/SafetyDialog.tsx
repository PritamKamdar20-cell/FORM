import { useEffect } from "react";
import { createPortal } from "react-dom";
import { Ban, HeartPulse, ShieldAlert, X } from "lucide-react";
import { EXERCISE_MAP } from "../data/exercises";
import { MOVE_BASICS, avoidFor } from "../data/safety";

/**
 * A safety warning shown before a move or yoga pose is added to a session or
 * started. It has three parts: the basic warning for every move, the specific
 * "skip or check first if…" list for the move (or one list per move when a
 * whole flow or plan day is about to start), and a plain "not medical advice"
 * note.
 *
 * Kept separate from the form demo on purpose: the demo only shows the photo
 * form and the muscles worked.
 */
export interface SafetyRequest {
  /** Heading, e.g. "Before you start Plank" or "Before you start Sunrise flow". */
  title: string;
  /** One line about what is about to happen. */
  subtitle?: string;
  /** Exercise ids involved, in order. Duplicates are folded together. */
  moves: string[];
  /** Label of the primary button ("Start exercise", "Add to session", …). */
  confirmLabel: string;
}

export function SafetyDialog({
  request,
  onCancel,
  onConfirm,
}: {
  request: SafetyRequest | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Handled in the capture phase and stopped here, so the dialog underneath
      // (the flow builder, where poses are added) stays open.
      e.stopImmediatePropagation();
      onCancel();
    };
    document.addEventListener("keydown", onKey, true);
    document.body.classList.add("no-scroll");
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.classList.remove("no-scroll");
      // A dialog opened underneath (the flow builder) still needs the page behind it locked.
      if (document.querySelector(".modal")) document.body.classList.add("no-scroll");
    };
  }, [request, onCancel]);

  if (!request) return null;

  const moves = Array.from(new Set(request.moves)).map((id) => ({
    id,
    name: EXERCISE_MAP[id]?.name ?? id,
    avoid: avoidFor(id),
  }));
  const single = moves.length === 1;

  return createPortal(
    <div
      className="modal safety-modal"
      role="alertdialog"
      aria-modal="true"
      aria-label={request.title}
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div className="modal__card safety-modal__card">
        <div className="safety-modal__head">
          <span className="safety-modal__icon" aria-hidden="true">
            <ShieldAlert size={20} />
          </span>
          <div className="safety-modal__title">
            <h2>{request.title}</h2>
            {request.subtitle && <p>{request.subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close safety warning">
            <X size={18} />
          </button>
        </div>

        <section className="safety-block safety-block--basics" aria-label="Before you move">
          <h3>
            <HeartPulse size={15} aria-hidden="true" /> Before you move
          </h3>
          <ul className="safety-list">
            {MOVE_BASICS.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className="safety-block safety-block--avoid" aria-label="Who should skip or check first">
          <h3>
            <Ban size={15} aria-hidden="true" /> Skip or check with a doctor first if…
          </h3>
          {moves.length > 0 &&
            (single ? (
              <ul className="safety-list">
                {moves[0].avoid.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : (
              <ul className="safety-moves">
                {moves.map((m) => (
                  <li key={m.id}>
                    <strong>{m.name}</strong>
                    <ul className="safety-list">
                      {m.avoid.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            ))}
          <p className="safety-note">
            This is general guidance, not medical advice. If anything here applies to you — or you are unsure — ask a
            doctor or qualified instructor before you start.
          </p>
        </section>

        <div className="safety-modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onCancel} autoFocus>
            Cancel
          </button>
          <button type="button" className="btn btn--primary" onClick={onConfirm}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
