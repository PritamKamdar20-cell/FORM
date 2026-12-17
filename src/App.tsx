import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Droplets,
  Dumbbell,
  Flame,
  Info,
  LayoutDashboard,
  Settings2,
  Sparkles,
  Utensils,
} from "lucide-react";
import type { AppState, Profile, Tab } from "./types";
import { useAppStore } from "./lib/store";
import { calorieTarget, dayKey, formatWeight, GOALS, macros, sumFood, waterTarget } from "./lib/calc";
import { Onboarding } from "./components/Onboarding";
import { Meter, Toast } from "./components/ui";
import { ConfirmProvider } from "./lib/confirm";
import { AccountProvider } from "./lib/account";
import { Today } from "./pages/Today";
import { Nutrition } from "./pages/Nutrition";
import { Water } from "./pages/Water";
import { Training } from "./pages/Training";
import { Coach } from "./pages/Coach";
import { ProfilePage } from "./pages/Profile";
import { About } from "./pages/About";

const TABS: { id: Tab; label: string; icon: typeof Flame; short: string }[] = [
  { id: "today", label: "Today", short: "Today", icon: LayoutDashboard },
  { id: "nutrition", label: "Nutrition", short: "Fuel", icon: Utensils },
  { id: "water", label: "Water", short: "Water", icon: Droplets },
  { id: "training", label: "Training", short: "Train", icon: Dumbbell },
  { id: "coach", label: "Coach", short: "Coach", icon: Sparkles },
  { id: "about", label: "About", short: "About", icon: Info },
];

function readTab(): Tab {
  const hash = window.location.hash.replace("#", "");
  return (["today", "nutrition", "water", "training", "coach", "profile", "about"] as Tab[]).includes(hash as Tab)
    ? (hash as Tab)
    : "today";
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

  if (!state.profile || !state.onboarded) {
    return <Onboarding onDone={completeOnboarding} />;
  }

  const profile = state.profile;
  const today = dayKey();
  const target = calorieTarget(profile);
  const macro = macros(profile);
  const totals = sumFood(state.food.filter((f) => f.date === today));
  const remaining = Math.round(target - totals.kcal);
  const water = state.water[today] ?? 0;
  const waterGoal = waterTarget(profile);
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
    <AccountProvider state={state} setState={setState} notify={notify}>
    <div className="shell">
      <a href="#main" className="skip-link">Skip to content</a>

      <aside className="rail">
        <button className="brand" onClick={() => go("today")} aria-label="FORM home">
          <span className="brand__mark" aria-hidden="true"><i /></span>
          <span className="brand__word">FORM</span>
          <small className="brand__tag">train · fuel · repeat</small>
        </button>

        <div className="rail__budget">
          <div className="rail__budget-top">
            <span>Today's budget</span>
            <em className={`tag tag--${profile.goal === "lose" ? "watch" : profile.goal === "gain" ? "good" : "neutral"}`}>
              {GOALS[profile.goal].phase}
            </em>
          </div>
          <strong>
            {Math.abs(remaining).toLocaleString()} <small>kcal {remaining >= 0 ? "left" : "over"}</small>
          </strong>
          <Meter value={totals.kcal} max={target} tone="orange" height={5} />
          <span className="rail__budget-sub">{Math.round(totals.kcal).toLocaleString()} / {target.toLocaleString()} kcal</span>
        </div>

        <nav className="rail__nav" aria-label="Main">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = tab === id;
            const badge =
              id === "nutrition" && totals.protein >= macro.protein
                ? "Protein hit"
                : id === "water" && water >= waterGoal
                  ? "Goal hit"
                  : null;
            return (
              <button
                key={id}
                className={`rail__link ${isActive ? "is-active" : ""}`}
                onClick={() => go(id)}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={18} />
                <span>{label}</span>
                {badge ? <em className="rail__link-badge">{badge}</em> : <i className="rail__link-arrow">↗</i>}
              </button>
            );
          })}
        </nav>

        <div className="rail__foot">
          {state.active && (
            <button className="rail__active" onClick={() => go("training")}>
              <span className="live-dot" />
              <span>
                <strong>Session live</strong>
                <small>{state.active.title}</small>
              </span>
              <ArrowUpRight size={15} />
            </button>
          )}
          <button className="rail__profile" onClick={() => go("profile")}>
            <span className="avatar">{initials}</span>
            <span className="rail__profile-copy">
              <strong>{profile.name}</strong>
              <small>{formatWeight(profile.weightKg, profile.units)} · {GOALS[profile.goal].label}</small>
            </span>
            <Settings2 size={16} />
          </button>
          <p className="rail__stamp">Data stays in this browser. No account needed.</p>
        </div>
      </aside>

      <div className="mobile-bar">
        <button className="brand brand--mobile" onClick={() => go("today")} aria-label="FORM home">
          <span className="brand__mark" aria-hidden="true"><i /></span>
          <span className="brand__word">FORM</span>
        </button>
        <button className="mobile-avatar" onClick={() => go("profile")} aria-label="Profile">
          {initials}
        </button>
      </div>

      <main className="main" id="main">
        {tab === "today" && <Today {...api} />}
        {tab === "nutrition" && <Nutrition {...api} />}
        {tab === "water" && <Water {...api} />}
        {tab === "training" && <Training {...api} />}
        {tab === "coach" && <Coach {...api} />}
        {tab === "profile" && <ProfilePage {...api} />}
        {tab === "about" && <About {...api} />}
        <footer className="site-foot">
          <span>
            FORM — a personal training desk.
            {tab !== "about" && (
              <>
                {" "}
                <button type="button" className="site-foot__link" onClick={() => go("about")}>
                  About &amp; contact
                </button>
              </>
            )}
          </span>
          <span>Estimates only · not medical advice · saved in your browser.</span>
        </footer>
      </main>

      <nav className="mobile-nav" aria-label="Main">
        {TABS.map(({ id, short, icon: Icon }) => (
          <button key={id} className={tab === id ? "is-active" : ""} onClick={() => go(id)} aria-current={tab === id ? "page" : undefined}>
            <Icon size={19} />
            <span>{short}</span>
          </button>
        ))}
      </nav>

      {toast && <Toast message={toast.message} tone={toast.tone} />}
    </div>
    </AccountProvider>
    </ConfirmProvider>
  );
}
