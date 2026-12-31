import { AD_SANDBOX, AD_SIZE, adFrameSrc, adZone, type AdKind } from "../lib/ads";
import { useSmallScreen } from "../lib/useSmallScreen";

type Placement = "top" | "bottom";

/**
 * An Adsterra banner. `top` sits right under the navigation bar, `bottom` at
 * the foot of the page — and on phones (where the bottom navigation bar is
 * fixed) it is docked directly above that bar. Banners only: no ad at all when
 * no zone key is set, and there is no way to hide ads in the app.
 *
 * The ad runs in an iframe that loads a real page on FORM's own origin
 * (`public/ad-frame.html`), not a `srcDoc`, so Adsterra can see the site's
 * hostname and fill the banner. The frame is sandboxed without top navigation,
 * forms or modals, so a click can only open a new tab, never replace the app.
 * `allow-same-origin` is required by Adsterra's script (it reads cookies and
 * storage); see `AD_SANDBOX` in `src/lib/ads.ts`.
 */
export function AdSlot({ placement }: { placement: Placement }) {
  const kind: AdKind = useSmallScreen() ? "mobile" : "desktop";
  const zone = adZone(kind);
  const { width, height } = AD_SIZE[kind];
  const src = zone ? adFrameSrc(zone, kind) : "";

  if (!src) return null;

  return (
    <aside className={`ad-slot ad-slot--${placement} ad-slot--${kind}`} aria-label="Advertisement">
      <div className="ad-slot__box">
        <div className="ad-slot__bar">
          <span>Ad</span>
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
 * Profile note, shown only when ad zones are configured: what runs (two
 * banners and one opening popup, nothing else) and that ads cannot be hidden.
 */
export function AdPreference() {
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
      <p className="ad-pref__note">Ads cannot be hidden in the app. Ad blockers in your browser may stop them.</p>
    </section>
  );
}
