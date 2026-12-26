import { AD_SANDBOX, AD_SIZE, adFrameSrc, adZone, setAdsHidden, useAdsHidden, type AdKind } from "../lib/ads";
import { useSmallScreen } from "../lib/useSmallScreen";

type Placement = "top" | "bottom";

/**
 * An Adsterra banner. `top` sits right under the navigation bar, `bottom` at
 * the foot of the page — and on phones (where the bottom navigation bar is
 * fixed) it is docked directly above that bar. Banners only: no ad at all when
 * no zone key is set or the visitor pressed "Hide ads".
 *
 * The ad runs in an iframe with an opaque origin (`sandbox` without
 * `allow-same-origin`), so the third-party script cannot read FORM's saved
 * data or reach into the page. Without `allow-top-navigation` a click can only
 * open a new tab, never replace the app. The frame loads a real page on FORM's
 * own origin (`public/ad-frame.html`), not a `srcDoc`, so Adsterra can see the
 * site's hostname and fill the banner.
 */
export function AdSlot({ placement }: { placement: Placement }) {
  const kind: AdKind = useSmallScreen() ? "mobile" : "desktop";
  const hidden = useAdsHidden();
  const zone = adZone(kind);
  const { width, height } = AD_SIZE[kind];
  const src = zone ? adFrameSrc(zone, kind) : "";

  if (hidden || !src) return null;

  return (
    <aside className={`ad-slot ad-slot--${placement} ad-slot--${kind}`} aria-label="Advertisement">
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
          src={src}
          sandbox={AD_SANDBOX}
          loading="lazy"
        />
      </div>
    </aside>
  );
}

/**
 * Profile setting, shown only when ad zones are configured. Hiding ads from
 * the banner is remembered on the device; this is where it can be undone, and
 * where people can see plainly what runs (two banners and one opening popup,
 * nothing else).
 */
export function AdPreference() {
  const hidden = useAdsHidden();
  return (
    <section className="panel ad-pref" aria-labelledby="ad-pref-title">
      <p className="kicker" id="ad-pref-title">
        Ads
      </p>
      <p>
        FORM shows two small banners on the main pages — one under the top bar and one at the bottom
        (above the bottom bar on phones) — and one banner popup when the site opens. No pop-unders,
        pop-ups that open new tabs, auto-playing videos or ads over the content you are reading.
      </p>
      <label className="ad-pref__toggle">
        <input type="checkbox" checked={!hidden} onChange={(e) => setAdsHidden(!e.target.checked)} />
        <span>Show ads on this device</span>
      </label>
      <p className="ad-pref__note">Saved on this device only. It does not touch your data or backup.</p>
    </section>
  );
}
