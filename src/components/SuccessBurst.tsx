import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * A short, non-blocking confirmation for a completed form.
 * The card fades itself out; callers only need to close it in onDone.
 */
export function SuccessBurst({
  show,
  title = "Saved",
  note,
  onDone,
}: {
  show: boolean;
  title?: string;
  note?: string;
  onDone?: () => void;
}) {
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!show) return;
    const id = window.setTimeout(() => done.current?.(), 1500);
    return () => window.clearTimeout(id);
  }, [show]);

  if (!show) return null;

  return createPortal(
    <div className="success-burst" role="status" aria-live="polite">
      <div className="success-burst__card">
        <svg className="success-burst__mark" viewBox="0 0 64 64" aria-hidden="true">
          <circle className="success-burst__ring" cx="32" cy="32" r="27" />
          <path className="success-burst__tick" d="M20 33.5 28.5 42 44 24" />
        </svg>
        <strong>{title}</strong>
        {note && <span>{note}</span>}
      </div>
    </div>,
    document.body,
  );
}
