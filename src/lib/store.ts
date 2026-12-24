import type { AppState, Profile } from "../types";
import { useState, useEffect } from "react";
import { birthDateFromAge } from "./age";

const KEY = "form.state.v1";

export const emptyState: AppState = {
  version: 6,
  profile: null,
  onboarded: false,
  food: [],
  water: {},
  workouts: [],
  active: null,
  plans: [],
  activities: [],
};

type LegacyState = {
  chat?: unknown;
  threads?: unknown;
  activeThread?: unknown;
  steps?: unknown;
  arcChallenges?: unknown;
  account?: unknown;
};
type StoredState = Omit<Partial<AppState>, "version"> & { version?: number } & LegacyState;

/** Older profiles predate the diet and date-of-birth fields, and may carry retired ones. */
function upgradeProfile(profile: Profile | null | undefined): Profile | null {
  if (!profile) return null;
  const legacy = profile as Profile & { age?: number; stepLengthCm?: unknown };
  const { age, stepLengthCm: _stepLengthCm, ...rest } = legacy;
  return {
    ...rest,
    diet: profile.diet ?? "nonveg",
    birthDate: profile.birthDate ?? birthDateFromAge(age ?? 30),
  };
}

function normalize(parsed: StoredState): AppState {
  // Older saves may still carry chat history, a v4 step counter, Winter Arc
  // challenges or the hand-rolled sign-in account; all of those features are
  // gone (sign-in is Clerk's session now), so drop their fields on load.
  const {
    chat: _chat,
    threads: _threads,
    activeThread: _activeThread,
    steps: _steps,
    arcChallenges: _arcChallenges,
    account: _account,
    ...rest
  } = parsed;
  const base = { ...emptyState, ...rest, version: 6 as const };
  return {
    ...base,
    profile: upgradeProfile(base.profile),
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities.filter((a) => a && typeof a.kcal === "number") : [],
    workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
    food: Array.isArray(parsed.food) ? parsed.food : [],
    water: parsed.water && typeof parsed.water === "object" ? parsed.water : {},
    active: parsed.active ?? null,
  };
}

/** Public wrapper so check suites can test how older saves are upgraded. */
export function normalizeState(parsed: Partial<AppState> & { version?: number }): AppState {
  return normalize(parsed as StoredState);
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState;
    const parsed = JSON.parse(raw) as StoredState;
    if (!parsed) return emptyState;

    if (parsed.version === 1) {
      const { chat: _chat, version: _v, ...rest } = parsed;
      return normalize(rest);
    }

    if (![2, 3, 4, 5, 6].includes(parsed.version ?? 0)) return emptyState;
    return normalize(parsed);
  } catch {
    return emptyState;
  }
}

export function useAppStore() {
  const [state, setState] = useState<AppState>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      // Storage may be unavailable in private mode; the app still works in memory.
    }
  }, [state]);

  return [state, setState] as const;
}
