import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AD_SANDBOX, AD_SIZE, adFrameSrc, adPopupPlacement, useAdsHidden } from "../lib/ads";
import { useSmallScreen } from "../lib/useSmallScreen";

/**
 * One banner in a plain dialog each time the app opens. It is never
 * remembered: every page load shows it again, and Cancel (or the backdrop, or
 * Escape) is the only thing it does — there is no "don't show again".
 * Turning ads off on the device ("Hide ads" or Profile's switch) turns it off.
 */
export function AdPopup() {
  const small = useSmallScreen();
  const hidden = useAdsHidden();
  const [open, setOpen] = useState(true);
  // Ads off when the page opened? Turning them back on this session does not bring up the popup; it returns on the next open.
  const [offAtOpen] = useState(hidden);
  const placement = adPopupPlacement(small ? "mobile" : "desktop");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const src = placement ? adFrameSrc(placement.zone, placement.size) : "";
  if (hidden || offAtOpen || !open || !placement || !src) return null;
  const { width, height } = AD_SIZE[placement.size];

  return createPortal(
    <div
      className="modal ad-pop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ad-pop-label"
      onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div className="ad-pop__card">
        <p className="ad-pop__label" id="ad-pop-label">
          Advertisement
        </p>
        <iframe
          key={placement.zone}
          className="ad-pop__frame"
          title="Advertisement"
          width={width}
          height={height}
          src={src}
          sandbox={AD_SANDBOX}
        />
        <button type="button" className="btn btn--ghost ad-pop__cancel" onClick={() => setOpen(false)} autoFocus>
          Cancel
        </button>
      </div>
    </div>,
    document.body,
  );
}
