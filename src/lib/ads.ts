import type { Tab } from "../types";

/**
 * Ads are plain Adsterra banner zones. A zone key is public — it ends up in the
 * page source — so it is read from a `VITE_` variable the same way Clerk's
 * publishable key is. With no key (or a malformed one) ads simply stay off.
 */

export type AdKind = "desktop" | "mobile" | "popup";

/** 728×90 leaderboard on wider screens, 320×50 banner on phones, 300×250 for the opening popup. */
export const AD_SIZE: Record<AdKind, { width: number; height: number }> = {
  desktop: { width: 728, height: 90 },
  mobile: { width: 320, height: 50 },
  popup: { width: 300, height: 250 },
};

/**
 * Ads only appear on the content tabs (including Coach): one banner right
 * under the top navigation bar, one at the bottom of the page (docked directly
 * above the bottom navigation bar on phones) and the opening popup. Profile
 * (settings), About and onboarding never show a banner.
 */
export const AD_TABS: Tab[] = ["today", "nutrition", "water", "training", "coach"];

/**
 * Sandbox for every ad frame. `allow-same-origin` has to be there: without it
 * the frame has an opaque origin, and Adsterra's invoke.js gets `SecurityError`
 * on `localStorage`, `sessionStorage` and `document.cookie` and renders
 * nothing (that was the second "ads are not working" report). The rest stays
 * as tight as an ad can take: no top navigation, forms or modals. Because the
 * frame is now same-origin with the app, treat Adsterra's script as trusted
 * first-party code — it runs with the same access any script on the page has.
 */
export const AD_SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";

const ZONE_KEY = /^[A-Za-z0-9]{16,64}$/;

export function isAdZoneKey(value: unknown): value is string {
  return typeof value === "string" && ZONE_KEY.test(value.trim());
}

/**
 * The zone key Vite inlined for this build. Read as literal
 * `import.meta.env.VITE_…` members so Vite can inline them. A zone key is
 * public: it is sent to every browser.
 */
export function adZone(kind: AdKind): string {
  const raw =
    kind === "desktop"
      ? import.meta.env.VITE_ADSTERRA_BANNER_DESKTOP
      : kind === "mobile"
        ? import.meta.env.VITE_ADSTERRA_BANNER_MOBILE
        : import.meta.env.VITE_ADSTERRA_BANNER_POPUP;
  return isAdZoneKey(raw) ? raw.trim() : "";
}

export function adsConfigured(): boolean {
  return adZone("desktop") !== "" || adZone("mobile") !== "" || adZone("popup") !== "";
}

/**
 * The static page that carries Adsterra's standard Banner tag. It has to be a
 * real page on FORM's own origin: Adsterra checks the hostname, and a `srcDoc`
 * frame reports an empty one (its URL is `about:srcdoc`), so nothing fills.
 */
export const AD_FRAME_PATH = "/ad-frame.html";

/**
 * Where an ad iframe points. The zone key is validated above, so it cannot
 * break out of the query. An invalid key gives "" (no ad).
 */
export function adFrameSrc(zone: string, size: AdKind): string {
  return isAdZoneKey(zone) ? `${AD_FRAME_PATH}?zone=${zone.trim()}&size=${size}` : "";
}

/** Zone and size for the popup shown when the app opens. */
export interface AdPlacement {
  zone: string;
  size: AdKind;
}

/**
 * The opening popup uses its own 300×250 zone (`VITE_ADSTERRA_BANNER_POPUP`)
 * when one is configured, and otherwise the banner zone for this screen size
 * (728×90 on desktop, 320×50 on phones). Null when no zone is set at all.
 */
export function adPopupPlacement(screen: "desktop" | "mobile"): AdPlacement | null {
  const own = adZone("popup");
  if (own) return { zone: own, size: "popup" };
  const zone = adZone(screen);
  return zone ? { zone, size: screen } : null;
}
