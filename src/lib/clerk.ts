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
