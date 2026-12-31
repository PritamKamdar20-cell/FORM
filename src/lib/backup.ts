import type { AppState } from "../types";
import { normalizeState } from "./store";

/**
 * Email-keyed backup: `/api/backup` (worker/index.ts) stores one JSON file per
 * signed-in email address, so signing in on a new device brings the profile
 * and logs back. Everything here is plain data handling and `fetch` calls so
 * the check suite can exercise it without Clerk or the network.
 */

/** The part of the app's state that is backed up (the Clerk snapshot is not). */
export type BackupData = Pick<
  AppState,
  | "profile" | "onboarded" | "food" | "water" | "workouts" | "active" | "plans" | "activities" | "pins" | "flows" | "arcChallenges" | "arcRecords" | "coachChats"
>;

/** The file the backup API keeps at `users/<email>.json`. */
export type BackupFile = {
  app: "form";
  version: 1;
  email: string;
  userId: string;
  /** When the backup API saved it (epoch ms). */
  updatedAt: number;
  data: BackupData;
};

export const BACKUP_API = "/api/backup";

export function backupData(state: AppState): BackupData {
  return {
    profile: state.profile,
    onboarded: state.onboarded,
    food: state.food,
    water: state.water,
    workouts: state.workouts,
    active: state.active,
    plans: state.plans,
    activities: state.activities,
    pins: state.pins,
    flows: state.flows,
    arcChallenges: state.arcChallenges,
    arcRecords: state.arcRecords,
    coachChats: state.coachChats,
  };
}

/** JSON with object keys sorted, so equal data always compares equal. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** True when this browser has anything worth keeping; a fresh device answers false. */
export function hasLocalData(state: AppState): boolean {
  return !!(
    state.profile ||
    state.onboarded ||
    state.food.length ||
    state.workouts.length ||
    state.plans.length ||
    state.activities.length ||
    state.pins.length ||
    state.flows.length ||
    Object.keys(state.arcChallenges).length ||
    Object.keys(state.arcRecords).length ||
    state.coachChats.length ||
    state.active ||
    Object.keys(state.water).length
  );
}

/** This device's state after loading a backup: its data, this browser's Clerk snapshot kept. */
export function stateFromBackup(data: BackupData, current: AppState): AppState {
  const restored = normalizeState({ ...data, version: 6 });
  return { ...restored, ...(current.account ? { account: current.account } : {}) };
}

/** "25 Dec 2026, 14:02" in the browser's locale; "" when there is no time. */
export function backupTimeText(updatedAt: number): string {
  if (!updatedAt || !Number.isFinite(updatedAt)) return "";
  return new Date(updatedAt).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const b = value as Record<string, unknown>;
  const data = b.data as Record<string, unknown> | null | undefined;
  return (
    b.app === "form" &&
    b.version === 1 &&
    typeof b.email === "string" &&
    typeof b.updatedAt === "number" &&
    !!data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Array.isArray(data.food) &&
    Array.isArray(data.workouts) &&
    Array.isArray(data.plans) &&
    Array.isArray(data.activities) &&
    !!data.water &&
    typeof data.water === "object" &&
    !Array.isArray(data.water)
  );
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  if (!/application\/json/i.test(res.headers.get("content-type") ?? "")) return null;
  try {
    const body: unknown = await res.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function messageOf(body: Record<string, unknown> | null, fallback: string): string {
  return typeof body?.message === "string" && body.message.trim() ? body.message.trim() : fallback;
}

export type FetchBackupResult =
  | { status: "ok"; backup: BackupFile }
  | { status: "none" }
  | { status: "unauthorized" }
  | { status: "unavailable" }
  | { status: "error"; message: string };

/** Reads the signed-in user's backup. `unavailable` means this site has no backup API. */
export async function fetchBackup(token: string, fetchImpl: typeof fetch = fetch): Promise<FetchBackupResult> {
  let res: Response;
  try {
    res = await fetchImpl(BACKUP_API, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    return { status: "error", message: "Couldn't reach your backup. Check your connection and try again." };
  }
  const body = await readJson(res);
  // A static host answers /api/backup with HTML (or nothing) — no backup here.
  if (!body) return { status: "unavailable" };
  if (res.status === 401) return { status: "unauthorized" };
  if (res.status === 404 && body.error === "not_found") return { status: "none" };
  if (res.status === 200 && isBackupFile(body.backup)) return { status: "ok", backup: body.backup };
  return { status: "error", message: messageOf(body, `Backup failed (HTTP ${res.status}).`) };
}

export type PushBackupResult =
  | { status: "ok"; backup: BackupFile }
  | { status: "unauthorized" }
  | { status: "unavailable" }
  | { status: "error"; message: string };

/** Saves this state over the signed-in user's backup. */
export async function pushBackup(token: string, state: AppState, fetchImpl: typeof fetch = fetch): Promise<PushBackupResult> {
  let res: Response;
  try {
    res = await fetchImpl(BACKUP_API, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ data: backupData(state) }),
    });
  } catch {
    return { status: "error", message: "Couldn't reach your backup. Check your connection and try again." };
  }
  const body = await readJson(res);
  if (!body) return { status: "unavailable" };
  if (res.status === 401) return { status: "unauthorized" };
  if (res.status === 200 && isBackupFile(body.backup)) return { status: "ok", backup: body.backup };
  return { status: "error", message: messageOf(body, `Backup failed (HTTP ${res.status}).`) };
}

/** Removes the signed-in user's backup file. `true` when it is gone (or never existed). */
export async function deleteBackupFile(token: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchImpl(BACKUP_API, {
      method: "DELETE",
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
    });
    const body = await readJson(res);
    if (!body) return res.status === 404;
    return res.ok || body.error === "not_found";
  } catch {
    return false;
  }
}
