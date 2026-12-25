import { useEffect, useMemo, useState } from "react";
import { AD_SIZE, adFrameDoc, adZone, setAdsHidden, useAdsHidden, type AdKind } from "../lib/ads";

const SMALL_SCREEN = "(max-width: 799px)";

function readSmallScreen(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(SMALL_SCREEN).matches;
}

/** Phones get the 320×50 banner, wider screens get the 728×90 leaderboard. */
function useSmallScreen(): boolean {
  const [small, setSmall] = useState(readSmallScreen);
  useEffect(() => {
    const mq = window.matchMedia(SMALL_SCREEN);
    const onChange = () => setSmall(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return small;
}

/**
 * One quiet banner at the foot of the page. Banners only — no pop-unders,
 * social bar, push or interstitial — and no ad at all when no zone key is set
 * or the visitor pressed "Hide ads".
 *
 * The ad runs in an iframe with an opaque origin (`sandbox` without
 * `allow-same-origin`), so the third-party script cannot read FORM's saved
 * data or reach into the page. Without `allow-top-navigation` a click can only
 * open a new tab, never replace the app.
 */
export function AdSlot() {
  const kind: AdKind = useSmallScreen() ? "mobile" : "desktop";
  const hidden = useAdsHidden();
  const zone = adZone(kind);
  const { width, height } = AD_SIZE[kind];
  const doc = useMemo(() => (zone ? adFrameDoc(zone, width, height) : ""), [zone, width, height]);

  if (hidden || !doc) return null;

  return (
    <aside className={`ad-slot ad-slot--${kind}`} aria-label="Advertisement">
      <div className="ad-slot__box">
        <div className="ad-slot__bar">
          <span>Ad</span>
          <button type="button" className="ad-slot__hide" onClick={() => setAdsHidden(true)}>
            Hide ads
          </button>
        </div>
        <iframe
          key={zone}
          className="ad-slot__frame"
          title="Advertisement"
          width={width}
          height={height}
          srcDoc={doc}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          loading="lazy"
        />
      </div>
    </aside>
  );
}

/**
 * Profile setting, shown only when ad zones are configured. Hiding ads from
 * the banner is remembered on the device; this is where it can be undone, and
 * where people can see plainly what runs (one banner, nothing else).
 */
export function AdPreference() {
  const hidden = useAdsHidden();
  return (
    <section className="panel ad-pref" aria-labelledby="ad-pref-title">
      <p className="kicker" id="ad-pref-title">
        Ads
      </p>
      <p>
        FORM may show one small banner at the bottom of a page to support the app. It always sits below the
        content, never over it, and there are no pop-ups, pop-unders or auto-playing videos.
      </p>
      <label className="ad-pref__toggle">
        <input type="checkbox" checked={!hidden} onChange={(e) => setAdsHidden(!e.target.checked)} />
        <span>Show ads on this device</span>
      </label>
      <p className="ad-pref__note">Saved on this device only. It does not touch your data or backup.</p>
    </section>
  );
}
