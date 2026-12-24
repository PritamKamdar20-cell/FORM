import type { SignInMethod, SyncedAccount } from "../types";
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
