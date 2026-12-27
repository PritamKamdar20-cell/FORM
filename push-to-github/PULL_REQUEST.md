# Pull request: ads that actually load, plus the Winter Arc and onboarding fixes

**Branch:** `ads-banners-popup` (4 commits on top of `main` at `e7d294b`)

## Title

Show two Adsterra banners and an opening popup, served from a real ad frame page

## Description

### What changes

- **Ads load from a real page of the site.** Each ad frame now loads
  `/ad-frame.html?zone=<key>&size=desktop|mobile|popup` (`public/ad-frame.html`)
  instead of an inline `srcDoc` frame. The old frame had no address of its own
  (`about:srcdoc`, empty hostname), so Adsterra's script could not tell which site
  it was running on. The new page validates the zone key and size, sets
  `window.atOptions` and writes the Adsterra `invoke.js` tag at parse time. The
  frame stays sandboxed (`allow-scripts allow-popups
  allow-popups-to-escape-sandbox`) and cannot read FORM's saved data.
- **Three placements** (`src/components/AdSlot.tsx`, `src/components/AdPopup.tsx`):
  - top banner directly under the navigation bar, and a bottom banner at the foot
    of the page, on Today, Nutrition, Water and Training only;
  - on screens up to 980px the bottom banner docks directly above the 62px
    bottom navigation bar, with page padding and toasts clearing it only while
    it is shown;
  - an opening popup on every visit with a single **Cancel** button (Escape or
    the backdrop also close it). Nothing is remembered.
- **Hide ads** (per device, `form.ads.v1`, never in saved state or cloud backup)
  turns all three off; Profile has a "Show ads on this device" switch.
- Optional `VITE_ADSTERRA_BANNER_POPUP` (300×250 zone). Without it the popup reuses
  the screen's banner zone.
- **Onboarding:** the "Already have an account?" sign-in is a clear card that loads
  the previous device's data.
- **Winter Arc:** challenges restored, the Arc Scout mini AI removed, and ticking
  or unticking a challenge now asks for confirmation first.

### Testing

- `bun run verify` — 254 + 80 checks pass
- `npx tsc -b` clean, `bun run lint` 12 baseline warnings / 0 errors
- `bun run build` succeeds and copies `ad-frame.html` to `dist/`
- Headless browser pass at 1280, 900, 390 and 320px widths: the frame reports the
  site hostname and requests Adsterra's `invoke.js`; popup returns on every
  reload; banners sit under the header and above the footer / mobile nav with no
  horizontal overflow; About and Profile show none.

### After merging

Add `VITE_ADSTERRA_BANNER_DESKTOP` and `VITE_ADSTERRA_BANNER_MOBILE` (and
optionally `VITE_ADSTERRA_BANNER_POPUP`) under the Worker's Settings → Build →
Build variables and secrets in Cloudflare, then redeploy.
