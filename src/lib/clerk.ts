import type { ActivityKey, Goal, Profile, Sex, SignInMethod, SyncedAccount, Units } from "../types";
import { sanitizeAccount } from "./store";

/**
 * Clerk is the optional sign-in provider. Only the public publishable key
 * (`pk_test_…` or `pk_live_…`) belongs in the browser; the secret key
 * (`sk_…`) is never used by this app and must never be put in a `VITE_` var.
 */

/** True for something that looks like a Clerk browser publishable key. */
export function isClerkPublishableKey(value: string | undefined): value is string {
  return /^pk_(test|live)_[A-Za-z0-9+/=_-]{16,}$/.test((value ?? "").trim());
}

/**
 * The publishable key as Vite saw it. Read as a literal
 * `import.meta.env.VITE_CLERK_PUBLISHABLE_KEY` member so Vite can inline it.
 * Nothing, a typo or a secret key all count as "not configured", so the app
 * still runs (with sign-in switched off) when the key is missing.
 */
export function clerkPublishableKey(): string {
  const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  const trimmed = typeof key === "string" ? key.trim() : "";
  return isClerkPublishableKey(trimmed) ? trimmed : "";
}

/** This app's Profile tab on the current host, used as Clerk's return URL. */
export function profileUrl(): string {
  if (typeof window === "undefined") return "/#profile";
  return `${window.location.pathname}${window.location.search}#profile`;
}

/** Social providers the account card knows by name; Clerk fills in the rest. */
export const SOCIAL_PROVIDERS: { method: SignInMethod; provider: string; label: string }[] = [
  { method: "google", provider: "google", label: "Google" },
  { method: "apple", provider: "apple", label: "Apple" },
  { method: "microsoft", provider: "microsoft", label: "Microsoft" },
];

/** The parts of Clerk's User and Session objects the app reads. */
export type ClerkUserLike = {
  id: string;
  fullName: string | null;
  username: string | null;
  imageUrl: string;
  primaryEmailAddress: { emailAddress: string } | null;
  primaryPhoneNumber: { phoneNumber: string } | null;
  externalAccounts: { provider: string }[];
};
export type ClerkSessionLike = { id: string; status: string; lastActiveAt: Date | null; expireAt: Date | null } | null;

/**
 * Turns the Clerk user and session into the snapshot FORM saves: who is
 * signed in, the methods linked to the account (social providers first, then
 * username, phone and email) and the current session. Nothing here reads the
 * clock, so the same Clerk state always gives the same snapshot and the sync
 * effect only fires when Clerk's data actually changes.
 */
export function buildAccountSnapshot(
  user: ClerkUserLike,
  session: ClerkSessionLike,
  previous?: SyncedAccount,
): SyncedAccount | null {
  const methods: SignInMethod[] = [];
  const add = (method: SignInMethod | null) => {
    if (method && !methods.includes(method)) methods.push(method);
  };
  for (const external of user.externalAccounts) {
    const provider = external.provider.replace(/^oauth_/, "");
    add(SOCIAL_PROVIDERS.find((s) => s.provider === provider)?.method ?? null);
  }
  const username = user.username?.trim() ?? "";
  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const phone = user.primaryPhoneNumber?.phoneNumber ?? "";
  add(username ? "username" : null);
  add(phone ? "phone" : null);
  add(email ? "email" : null);

  const sessionId = session?.id ?? "";
  const lastActive = session?.lastActiveAt ? new Date(session.lastActiveAt).getTime() : 0;
  const expireAt = session?.expireAt ? new Date(session.expireAt).getTime() : 0;
  const sameSession = sessionId !== "" && previous?.userId === user.id && previous.session?.id === sessionId;

  return sanitizeAccount({
    userId: user.id,
    name: user.fullName?.trim() ?? "",
    username,
    email,
    phone,
    picture: user.imageUrl,
    methods,
    session: session && sessionId ? { id: session.id, status: session.status, lastActiveAt: lastActive, expireAt } : undefined,
    signedInAt: sameSession ? previous.signedInAt : lastActive,
  });
}

/**
 * The FORM profile fields mirrored to the signed-in Clerk account under
 * `unsafeMetadata.formProfile`: the account's first and last name plus the
 * core profile — date of birth, gender, measurements (height, weight, units),
 * activity and goal. The email-keyed backup still carries the whole profile
 * and history; this puts the same core fields on the account record itself, so
 * they follow the Clerk sign-in. `updatedAt` is never part of it, so the same
 * profile always compares equal and the sync only fires when something changed.
 */
export type AccountProfile = {
  firstName: string;
  middleName: string;
  lastName: string;
  birthDate: string;
  gender: Sex;
  heightCm: number;
  weightKg: number;
  units: Units;
  activity: ActivityKey;
  goal: Goal;
};

/** "Asha Mary Rao" → Asha / Mary / Rao; "Asha Rao" → Asha / — / Rao; "Asha" → Asha / — / —. */
export function splitAccountName(full: string): { firstName: string; middleName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", middleName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], middleName: "", lastName: "" };
  return { firstName: parts[0], middleName: parts.slice(1, -1).join(" "), lastName: parts[parts.length - 1] };
}

/** The profile fields that travel with the account, ready to store on the Clerk user. */
export function accountProfileMeta(profile: Profile): AccountProfile {
  const { firstName, middleName, lastName } = splitAccountName(profile.name);
  return {
    firstName,
    middleName,
    lastName,
    birthDate: profile.birthDate,
    gender: profile.sex,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    units: profile.units,
    activity: profile.activity,
    goal: profile.goal,
  };
}

/** JSON with sorted keys, so the same metadata always compares equal. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** The parts of Clerk's User object the profile sync reads and writes. */
export type ClerkProfileUserLike = {
  firstName?: string | null;
  lastName?: string | null;
  unsafeMetadata?: Record<string, unknown> | null;
};

/**
 * What `user.update` needs to bring the Clerk account in step with FORM's
 * profile: the first and last name, and `unsafeMetadata.formProfile` with the
 * other unsafe-metadata keys kept. Returns null when the account is already in step.
 */
export function accountProfilePatch(
  user: ClerkProfileUserLike,
  meta: AccountProfile,
): { firstName: string; lastName: string; unsafeMetadata: Record<string, unknown> } | null {
  const current = (user.unsafeMetadata ?? {}) as Record<string, unknown>;
  const sameName = (user.firstName ?? "") === meta.firstName && (user.lastName ?? "") === meta.lastName;
  if (sameName && stableJson(current.formProfile) === stableJson(meta)) return null;
  return {
    firstName: meta.firstName,
    lastName: meta.lastName,
    unsafeMetadata: { ...current, formProfile: meta },
  };
}
