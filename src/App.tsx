import { useEffect, useRef, useState, type ReactNode } from "react";
import { Droplets, Dumbbell, Flame, Info, LayoutDashboard, Sparkles, Utensils } from "lucide-react";
import type { AppState, Profile, Tab } from "./types";
import { useAppStore } from "./lib/store";
import { GOALS, formatWeight } from "./lib/calc";
import { Onboarding } from "./components/Onboarding";
import { Toast } from "./components/ui";
import { ConfirmProvider } from "./lib/confirm";
import { clerkPublishableKey } from "./lib/clerk";
import { CloudBridge } from "./components/CloudBridge";
import { AdSlot } from "./components/AdSlot";
import { AdPopup } from "./components/AdPopup";
import { AD_TABS } from "./lib/ads";
import { Today } from "./pages/Today";
import { Nutrition } from "./pages/Nutrition";
import { Water } from "./pages/Water";
import { Training } from "./pages/Training";
import { Coach } from "./pages/Coach";
import { ProfilePage } from "./pages/Profile";
import { About } from "./pages/About";

const TABS: { id: Tab; label: string; short: string; icon: typeof Flame }[] = [
  { id: "today", label: "Today", short: "Today", icon: LayoutDashboard },
  { id: "nutrition", label: "Nutrition", short: "Food", icon: Utensils },
  { id: "water", label: "Water", short: "Water", icon: Droplets },
  { id: "training", label: "Training", short: "Train", icon: Dumbbell },
  { id: "coach", label: "Coach", short: "Coach", icon: Sparkles },
  { id: "about", label: "About", short: "About", icon: Info },
];

const VALID_TABS: Tab[] = ["today", "nutrition", "water", "training", "coach", "profile", "about"];

function readTab(): Tab {
  const hash = window.location.hash.replace("#", "");
  return VALID_TABS.includes(hash as Tab) ? (hash as Tab) : "today";
}

export default function App() {
  const [state, setState] = useAppStore();
  const [tab, setTab] = useState<Tab>(readTab);
  const [toast, setToast] = useState<{ message: string; tone: "good" | "warn" } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = (message: string, tone: "good" | "warn" = "good") => {
    setToast({ message, tone });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    const onHash = () => setTab(readTab());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [tab]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const go = (next: Tab) => {
    setTab(next);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, "", `#${next}`);
    }
  };

  const completeOnboarding = (profile: Profile) => {
    setState((s) => ({ ...s, profile, onboarded: true }));
    go("today");
    notify(`Welcome, ${profile.name.split(" ")[0]}. Your targets are ready.`);
  };

  // Signing in is also the restore step: CloudBridge lives inside ClerkProvider and
  // wraps whichever screen is showing, so onboarding can sign in to load a backup.
  const clerkOn = clerkPublishableKey() !== "";
  const wrap = (screen: ReactNode) =>
    clerkOn ? (
      <CloudBridge state={state} setState={setState} notify={notify}>
        {screen}
      </CloudBridge>
    ) : (
      screen
    );

  if (!state.profile || !state.onboarded) {
    return <ConfirmProvider>{wrap(<Onboarding onDone={completeOnboarding} />)}</ConfirmProvider>;
  }

  const profile = state.profile;
  const initials = profile.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const update = (updater: (s: AppState) => AppState) => setState(updater);
  const api = { state, profile, update, notify, go };

  return (
    <ConfirmProvider>
      {wrap(
      <div className="shell">
        <a href="#main" className="skip-link">Skip to content</a>

        <header className="topbar">
          <div className="topbar__inner">
            <button className="brand" onClick={() => go("today")} aria-label="FORM home">
              <span className="brand__mark" aria-hidden="true"><i /></span>
              <span className="brand__word">FORM</span>
            </button>

            <nav className="topnav" aria-label="Main">
              {TABS.map(({ id, label, icon: Icon }) => {
                const isActive = tab === id;
                return (
                  <button
                    key={id}
                    className={`topnav__link ${isActive ? "is-active" : ""}`}
                    onClick={() => go(id)}
                    aria-current={isActive ? "page" : undefined}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              className={`topbar__profile ${tab === "profile" ? "is-active" : ""}`}
              onClick={() => go("profile")}
              aria-label="Profile and settings"
              aria-current={tab === "profile" ? "page" : undefined}
            >
              <span className="topbar__profile-copy">
                <strong>{profile.name}</strong>
                <small>{GOALS[profile.goal].label} · {formatWeight(profile.weightKg, profile.units)}</small>
              </span>
              <span className="avatar" aria-hidden="true">{initials}</span>
            </button>
          </div>
        </header>

        {/* One banner directly under the navigation bar, only on the content tabs. */}
        {AD_TABS.includes(tab) && <AdSlot key={`top-${tab}`} placement="top" />}

        <main className="main" id="main">
          {tab === "today" && <Today {...api} />}
          {tab === "nutrition" && <Nutrition {...api} />}
          {tab === "water" && <Water {...api} />}
          {tab === "training" && <Training {...api} />}
          {tab === "coach" && <Coach {...api} />}
          {tab === "profile" && <ProfilePage {...api} />}
          {tab === "about" && <About {...api} />}
          {/* One banner at the bottom: at the foot of the page, docked above the bottom navigation bar on phones. */}
          {AD_TABS.includes(tab) && <AdSlot key={`bottom-${tab}`} placement="bottom" />}
          <footer className="site-foot">
            <span>FORM — train, fuel, repeat. Saved in this browser, backed up under your email when you sign in.</span>
            <span>Estimates only · not medical advice</span>
          </footer>
        </main>

        <nav className="mobile-nav" aria-label="Main">
          {TABS.map(({ id, short, icon: Icon }) => (
            <button
              key={id}
              className={tab === id ? "is-active" : ""}
              onClick={() => go(id)}
              aria-current={tab === id ? "page" : undefined}
            >
              <Icon size={19} aria-hidden="true" />
              <span>{short}</span>
            </button>
          ))}
        </nav>

        {/* One banner popup each time the app opens; Cancel is its only button. */}
        <AdPopup />

        {toast && <Toast message={toast.message} tone={toast.tone} />}
      </div>
      )}
    </ConfirmProvider>
  );
}
