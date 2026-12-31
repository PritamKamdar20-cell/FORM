import type { AppState, CoachMessage, Profile, SignInMethod, SyncedAccount } from "../types";
import { useState, useEffect } from "react";
import { birthDateFromAge } from "./age";
import { sanitizePins } from "../data/activities";
import { sanitizeFlows } from "../data/flows";
import { sanitizeArcChallenges, sanitizeArcRecords } from "../data/winterArc";

const KEY = "form.state.v1";

/** Most recent coach messages kept in the browser; the Worker keeps the last 40 in a backup. */
export const COACH_CHAT_MAX = 60;
/** Longest reply we keep; questions are capped at 600 characters when sent. */
export const COACH_MESSAGE_MAX = 4000;

/** Keeps only well-formed AI Coach messages: user/coach roles, clean non-empty text, last 60. */
export function sanitizeCoachChat(raw: unknown): CoachMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    if (v.role !== "user" && v.role !== "coach") continue;
    if (typeof v.text !== "string") continue;
    const text = v.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, COACH_MESSAGE_MAX).trim();
    if (!text) continue;
    const at = typeof v.at === "number" && Number.isFinite(v.at) && v.at > 0 ? Math.min(4102444800000, Math.round(v.at)) : 0;
    out.push({ role: v.role, text, at });
  }
  return out.slice(-COACH_CHAT_MAX);
}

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
  pins: [],
  flows: [],
  arcChallenges: {},
  arcRecords: {},
  coachChat: [],
};

type LegacyState = {
  chat?: unknown;
  threads?: unknown;
  activeThread?: unknown;
  steps?: unknown;
  arcPicks?: unknown;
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
  // Older saves may still carry chat history, a v4 step counter or Arc Scout
  // picks; those features are gone, so drop their fields on load. Winter Arc
  // ticks are kept only for challenges in the data. The account is re-read
  // through sanitizeAccount rather than trusted as-is; accounts from the old
  // hand-rolled sign-in have no Clerk user id and drop.
  const {
    chat: _chat,
    threads: _threads,
    activeThread: _activeThread,
    steps: _steps,
    account: _account,
    arcPicks: _arcPicks,
    ...rest
  } = parsed;
  const base = { ...emptyState, ...rest, version: 6 as const };
  const account = sanitizeAccount(parsed.account);
  return {
    ...base,
    profile: upgradeProfile(base.profile),
    plans: Array.isArray(parsed.plans) ? parsed.plans : [],
    activities: Array.isArray(parsed.activities) ? parsed.activities.filter((a) => a && typeof a.kcal === "number") : [],
    pins: sanitizePins(parsed.pins),
    flows: sanitizeFlows(parsed.flows),
    arcChallenges: sanitizeArcChallenges(parsed.arcChallenges),
    arcRecords: sanitizeArcRecords(parsed.arcRecords),
    coachChat: sanitizeCoachChat(parsed.coachChat),
    workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
    food: Array.isArray(parsed.food) ? parsed.food : [],
    water: parsed.water && typeof parsed.water === "object" ? parsed.water : {},
    active: parsed.active ?? null,
    ...(account ? { account } : {}),
  };
}

const SIGN_IN_METHODS: SignInMethod[] = ["google", "apple", "microsoft", "email", "phone", "username", "other"];

function accountText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function accountTime(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/**
 * Keeps only the fields a synced Clerk account should have. Anything
 * malformed — or an account saved by the old hand-rolled sign-in, which has no
 * Clerk `userId` — is dropped rather than trusted. The account card and the
 * check suite both build snapshots through this function, so its field order
 * is the one that gets saved.
 */
export function sanitizeAccount(raw: unknown): SyncedAccount | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const userId = accountText(value.userId, 120);
  if (!/^user_[A-Za-z0-9]+$/.test(userId)) return null;
  const name = accountText(value.name, 120);
  const username = accountText(value.username, 61).replace(/^@+/, "").slice(0, 60);
  const emailRaw = accountText(value.email, 254).toLowerCase();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : "";
  const phoneRaw = accountText(value.phone, 24);
  const phone = /^\+?[0-9 ()-]{5,22}$/.test(phoneRaw) ? phoneRaw : "";
  const pictureRaw = accountText(value.picture, 600);
  const picture = /^https:\/\//.test(pictureRaw) ? pictureRaw : "";
  const rawMethods = Array.isArray(value.methods) ? value.methods : [];
  const methods: SignInMethod[] = [];
  for (const method of rawMethods) {
    if (SIGN_IN_METHODS.includes(method as SignInMethod) && !methods.includes(method as SignInMethod)) {
      methods.push(method as SignInMethod);
    }
  }
  if (methods.length === 0) methods.push("other");
  const sessionRaw = value.session && typeof value.session === "object" ? (value.session as Record<string, unknown>) : null;
  const sessionId = sessionRaw ? accountText(sessionRaw.id, 120) : "";
  const session =
    sessionRaw && sessionId
      ? {
          id: sessionId,
          status: accountText(sessionRaw.status, 24) || "active",
          lastActiveAt: accountTime(sessionRaw.lastActiveAt),
          expireAt: accountTime(sessionRaw.expireAt),
        }
      : undefined;
  return {
    userId,
    name,
    ...(username ? { username } : {}),
    ...(email ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(picture ? { picture } : {}),
    methods,
    ...(session ? { session } : {}),
    signedInAt: accountTime(value.signedInAt),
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
