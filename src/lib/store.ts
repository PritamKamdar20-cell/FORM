import type { AppState, AuthAccount, Profile } from "../types";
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
  // Older saves may still carry chat history, a v4 step counter or Winter Arc
  // challenges; all of those features are gone, so drop their fields on load.
  // The account is re-read through sanitizeAccount rather than trusted as-is.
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
  const account = sanitizeAccount(parsed.account);
  return {
    ...base,
    profile: upgradeProfile(base.profile),
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities.filter((a) => a && typeof a.kcal === "number") : [],
    workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
    food: Array.isArray(parsed.food) ? parsed.food : [],
    water: parsed.water && typeof parsed.water === "object" ? parsed.water : {},
    active: parsed.active ?? null,
    ...(account ? { account } : {}),
  };
}

/**
 * Keeps only the fields a signed-in account should have. Anything malformed,
 * overlong or from an unknown provider is dropped rather than trusted.
 * Exported so the check suite can test it directly.
 */
export function sanitizeAccount(raw: unknown): AuthAccount | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const provider = value.provider === "google" || value.provider === "apple" ? value.provider : null;
  if (!provider) return null;
  const sub = typeof value.sub === "string" ? value.sub.trim().slice(0, 255) : "";
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase().slice(0, 254) : "";
  if (!sub || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const name = typeof value.name === "string" ? value.name.trim().slice(0, 120) : "";
  const pictureRaw = typeof value.picture === "string" ? value.picture.trim() : "";
  const picture = pictureRaw.length > 0 && pictureRaw.length <= 600 && /^https:\/\//.test(pictureRaw) ? pictureRaw : undefined;
  const signedInAt =
    typeof value.signedInAt === "number" && Number.isFinite(value.signedInAt) && value.signedInAt > 0 ? value.signedInAt : 0;
  return picture
    ? { provider, sub, email, name, picture, signedInAt }
    : { provider, sub, email, name, signedInAt };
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
