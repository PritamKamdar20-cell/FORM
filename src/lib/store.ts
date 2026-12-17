import type { AppState, Profile, StepEntry } from "../types";
import { useState, useEffect } from "react";
import { migrateLegacyChat } from "./chat";
import { birthDateFromAge } from "./age";
import { defaultStepLengthCm } from "./steps";

const KEY = "form.state.v1";

export const emptyState: AppState = {
  version: 6,
  profile: null,
  onboarded: false,
  food: [],
  water: {},
  workouts: [],
  active: null,
  threads: [],
  activeThread: null,
  plans: [],
  activities: [],
  steps: {},
  arcChallenges: {},
};

type LegacyMessage = { id: string; role: "user" | "coach"; text: string; at: number; source?: "ai" | "local" };
type StoredState = Omit<Partial<AppState>, "version"> & { version?: number; chat?: LegacyMessage[] };

/** Older profiles predate the diet and date-of-birth fields. */
function upgradeProfile(profile: Profile | null | undefined): Profile | null {
  if (!profile) return null;
  const legacy = profile as Profile & { age?: number };
  return {
    ...profile,
    diet: profile.diet ?? "nonveg",
    birthDate: profile.birthDate ?? birthDateFromAge(legacy.age ?? 30),
    stepLengthCm: defaultStepLengthCm(profile.heightCm, profile.sex, profile.stepLengthCm),
  };
}

function normalize(parsed: StoredState): AppState {
  // `steps` was a short-lived field in v4; drop it if an old save still carries it.
  const { steps: _legacySteps, ...rest } = parsed as typeof parsed & { steps?: unknown };
  const base = { ...emptyState, ...rest, version: 6 as const };
  return {
    ...base,
    profile: upgradeProfile(base.profile),
    threads: Array.isArray(parsed.threads) ? parsed.threads : [],
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities.filter((a) => a && typeof a.kcal === "number") : [],
    steps: Object.fromEntries(
      Object.entries(parsed.steps && typeof parsed.steps === "object" ? parsed.steps : {})
        .map(([day, raw]) => {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !raw || typeof raw !== "object") return null;
          const entry = raw as unknown as Record<string, unknown>;
          let meters = typeof entry.meters === "number" && Number.isFinite(entry.meters) ? entry.meters : null;
          // Older saves stored a step count (typed in or counted by the old sensor).
          // Convert once at an average 0.7 m step. Google Fit days are dropped.
          if (meters === null) {
            const legacy = entry.source === "manual" || entry.source === "sensor";
            if (legacy && typeof entry.count === "number" && Number.isFinite(entry.count)) meters = entry.count * 0.7;
          }
          if (meters === null || meters < 0) return null;
          const at = typeof entry.at === "number" && Number.isFinite(entry.at) ? entry.at : 0;
          return [day, { meters: Math.min(meters, 200000), at }];
        })
        .filter((row): row is [string, StepEntry] => row !== null),
    ),
    // Additive field (no version bump): older saves simply have none ticked yet.
    arcChallenges: Object.fromEntries(
      Object.entries(parsed.arcChallenges && typeof parsed.arcChallenges === "object" ? parsed.arcChallenges : {}).filter(
        (row): row is [string, boolean] => row[1] === true,
      ),
    ),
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
      const { chat, version: _v, ...rest } = parsed;
      return normalize({ ...rest, ...migrateLegacyChat(chat ?? []) });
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
