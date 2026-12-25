import { useSyncExternalStore } from "react";
import type { Tab } from "../types";

/**
 * Ads are plain Adsterra banner zones. A zone key is public — it ends up in the
 * page source — so it is read from a `VITE_` variable the same way Clerk's
 * publishable key is. With no key (or a malformed one) ads simply stay off.
 */

export type AdKind = "desktop" | "mobile";

/** 728×90 leaderboard on wider screens, 320×50 banner on phones. */
export const AD_SIZE: Record<AdKind, { width: number; height: number }> = {
  desktop: { width: 728, height: 90 },
  mobile: { width: 320, height: 50 },
};

/**
 * Only the content tabs show the banner, always at the very bottom of the page
 * below everything else. Profile (settings), About and onboarding never do.
 */
export const AD_TABS: Tab[] = ["today", "nutrition", "water", "training"];

const ZONE_KEY = /^[A-Za-z0-9]{16,64}$/;

export function isAdZoneKey(value: unknown): value is string {
  return typeof value === "string" && ZONE_KEY.test(value.trim());
}

/**
 * The zone key Vite inlined for this build. Read as literal
 * `import.meta.env.VITE_…` members so Vite can inline them.
 */
export function adZone(kind: AdKind): string {
  const raw =
    kind === "desktop" ? import.meta.env.VITE_ADSTERRA_BANNER_DESKTOP : import.meta.env.VITE_ADSTERRA_BANNER_MOBILE;
  return isAdZoneKey(raw) ? raw.trim() : "";
}

export function adsConfigured(): boolean {
  return adZone("desktop") !== "" || adZone("mobile") !== "";
}

/**
 * Adsterra's standard Banner tag, written into the ad's own document (the
 * iframe's `srcDoc`). The zone key is validated above, so it cannot break out
 * of the URL or the script here.
 */
export function adFrameDoc(zone: string, width: number, height: number): string {
  const options = JSON.stringify({ key: zone, format: "iframe", height, width, params: {} });
  return (
    "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}iframe{border:0;display:block}</style>" +
    "</head><body>" +
    `<script type="text/javascript">atOptions = ${options};</script>` +
    `<script type="text/javascript" src="https://www.highperformanceformat.com/${zone}/invoke.js"></script>` +
    "</body></html>"
  );
}

/* ---------- "Hide ads" preference (this device only, never part of the backup) ---------- */

const HIDDEN_KEY = "form.ads.v1";
const listeners = new Set<() => void>();

function emitAdsChange() {
  for (const fn of listeners) fn();
}

function readAdsHidden(): boolean {
  try {
    return window.localStorage.getItem(HIDDEN_KEY) === "hidden";
  } catch {
    return false;
  }
}

export function setAdsHidden(hidden: boolean): void {
  try {
    if (hidden) window.localStorage.setItem(HIDDEN_KEY, "hidden");
    else window.localStorage.removeItem(HIDDEN_KEY);
  } catch {
    /* Storage blocked: the choice simply isn't remembered. */
  }
  emitAdsChange();
}

function subscribeAds(fn: () => void): () => void {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** True when the visitor chose "Hide ads" on this device. */
export function useAdsHidden(): boolean {
  return useSyncExternalStore(subscribeAds, readAdsHidden, () => false);
}
