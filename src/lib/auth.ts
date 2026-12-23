import type { AuthAccount, AuthProvider } from "../types";

/**
 * Client-side Google and Apple sign-in for a static site.
 *
 * There is no backend: Google Identity Services returns an access token that is
 * exchanged for the basic profile with Google's userinfo endpoint, and Apple's
 * JS returns an ID token (a JWT) that is checked here — signature against
 * Apple's public keys, issuer, audience and expiry — before the account is
 * saved in this browser. The only settings are the public client ids, read
 * from Vite env vars (see README). Nothing here is a secret.
 */

export type AuthErrorCode = "unconfigured" | "unavailable" | "cancelled" | "failed" | "invalid";

export class AuthError extends Error {
  code: AuthErrorCode;
  constructor(message: string, code: AuthErrorCode) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export interface AuthConfig {
  /** OAuth client id from Google Cloud (type: Web application). */
  googleClientId: string;
  /** Service id from Apple Developer (Sign in with Apple for the web). */
  appleServiceId: string;
  /** Return URL registered with Apple. Must not contain a fragment or query. */
  appleRedirectUri: string;
}

export const GOOGLE_SCRIPT = "https://accounts.google.com/gsi/client";
export const APPLE_SCRIPT = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
export const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
export const APPLE_ISSUER = "https://appleid.apple.com";
export const APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys";

/**
 * The public ids as Vite saw them at build/dev time. Each variable is read as a
 * literal `import.meta.env.VITE_…` member so Vite can inline it; reading them
 * through an intermediate object would leave them undefined in the browser.
 */
function env(): Record<string, string | undefined> {
  return {
    VITE_GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID,
    VITE_APPLE_SERVICE_ID: import.meta.env.VITE_APPLE_SERVICE_ID,
    VITE_APPLE_REDIRECT_URI: import.meta.env.VITE_APPLE_REDIRECT_URI,
  };
}

function trimmed(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The page URL Apple should return to. Strips the hash so tab links never leak into it. */
export function defaultAppleRedirectUri(): string {
  if (typeof window === "undefined" || !window.location) return "";
  return `${window.location.origin}${window.location.pathname}`;
}

/** Reads the public client ids. Missing values simply leave that provider switched off. */
export function authConfig(source: Record<string, string | undefined> = env()): AuthConfig {
  return {
    googleClientId: trimmed(source.VITE_GOOGLE_CLIENT_ID),
    appleServiceId: trimmed(source.VITE_APPLE_SERVICE_ID),
    appleRedirectUri: trimmed(source.VITE_APPLE_REDIRECT_URI) || defaultAppleRedirectUri(),
  };
}

export function googleReady(config: AuthConfig): boolean {
  return config.googleClientId.length > 0;
}

export function appleReady(config: AuthConfig): boolean {
  return config.appleServiceId.length > 0 && config.appleRedirectUri.length > 0;
}

/* ------------------------------------------------------------------ */
/* Provider SDKs                                                       */
/* ------------------------------------------------------------------ */

type GoogleTokenResponse = { access_token?: string; error?: string; error_description?: string };
type GoogleTokenClient = { requestAccessToken: (overrides?: { prompt?: string }) => void };

interface GoogleOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GoogleTokenResponse) => void;
    error_callback?: (error: { type?: string; message?: string }) => void;
  }) => GoogleTokenClient;
}

interface AppleSignInResponse {
  authorization?: { id_token?: string; code?: string; state?: string };
  user?: { email?: string; name?: { firstName?: string; lastName?: string } };
}

interface AppleAuthApi {
  init: (config: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }) => void;
  signIn: () => Promise<AppleSignInResponse>;
}

type AuthWindow = Window & {
  google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  AppleID?: { auth?: AppleAuthApi };
};

function googleOAuth(): GoogleOAuth2 | undefined {
  return (globalThis as unknown as AuthWindow).google?.accounts?.oauth2;
}

function appleAuth(): AppleAuthApi | undefined {
  return (globalThis as unknown as AuthWindow).AppleID?.auth;
}

const scriptCache = new Map<string, Promise<void>>();

/** Loads a provider script once. Rejects with a friendly AuthError when it cannot be fetched. */
export function loadScript(src: string): Promise<void> {
  if (typeof document === "undefined") {
    return Promise.reject(new AuthError("Sign-in only works in the browser.", "unavailable"));
  }
  const cached = scriptCache.get(src);
  if (cached) return cached;
  const promise = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      scriptCache.delete(src);
      el.remove();
      reject(new AuthError("Sign-in could not load. Check your connection and try again.", "unavailable"));
    };
    document.head.appendChild(el);
  });
  scriptCache.set(src, promise);
  return promise;
}

/** Warm up the provider scripts as soon as the Account card is on screen. */
export function preloadAuth(config: AuthConfig = authConfig()): void {
  if (googleReady(config) && !googleOAuth()) void loadScript(GOOGLE_SCRIPT).catch(() => undefined);
  if (appleReady(config) && !appleAuth()) void loadScript(APPLE_SCRIPT).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Base64url + JWT helpers                                             */
/* ------------------------------------------------------------------ */

function base64UrlToBytes(part: string): Uint8Array<ArrayBuffer> {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJwtPart(part: string): unknown {
  return JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));
}

/* ------------------------------------------------------------------ */
/* Google                                                              */
/* ------------------------------------------------------------------ */

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Validates the userinfo payload and turns it into the small shape FORM stores. */
export function googleProfileFrom(raw: unknown): GoogleProfile {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const sub = cleanText(data.sub, 255);
  const email = cleanText(data.email, 254).toLowerCase();
  if (!sub || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AuthError("Google did not return a usable profile. Try again.", "failed");
  }
  if (data.email_verified === false) {
    throw new AuthError("Your Google email address is not verified.", "failed");
  }
  const fullName =
    cleanText(data.name, 120) ||
    [cleanText(data.given_name, 60), cleanText(data.family_name, 60)].filter(Boolean).join(" ") ||
    email.split("@")[0];
  const picture = cleanText(data.picture, 600);
  return /^https:\/\//.test(picture) ? { sub, email, name: fullName, picture } : { sub, email, name: fullName };
}

export async function fetchGoogleProfile(accessToken: string, fetcher: typeof fetch = fetch): Promise<GoogleProfile> {
  let res: Response;
  try {
    res = await fetcher(GOOGLE_USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  } catch {
    throw new AuthError("Could not reach Google. Check your connection and try again.", "unavailable");
  }
  if (!res.ok) throw new AuthError("Google did not return your profile. Try again.", "failed");
  return googleProfileFrom(await res.json());
}

/** Opens Google's account picker and returns the signed-in account. */
export async function signInWithGoogle(config: AuthConfig, fetcher: typeof fetch = fetch): Promise<AuthAccount> {
  if (!googleReady(config)) throw new AuthError("Google sign-in is not set up for this site yet.", "unconfigured");
  if (!googleOAuth()) await loadScript(GOOGLE_SCRIPT);
  const oauth2 = googleOAuth();
  if (!oauth2) throw new AuthError("Google sign-in could not load. Check your connection and try again.", "unavailable");

  const accessToken = await new Promise<string>((resolve, reject) => {
    try {
      const client = oauth2.initTokenClient({
        client_id: config.googleClientId,
        scope: "openid email profile",
        callback: (response) => {
          if (response.access_token) {
            resolve(response.access_token);
          } else {
            reject(
              new AuthError(
                response.error === "access_denied" ? "Google sign-in was cancelled." : "Google sign-in failed. Try again.",
                response.error === "access_denied" ? "cancelled" : "failed",
              ),
            );
          }
        },
        error_callback: (error) => {
          // Google closes the popup without telling the page why; the usual
          // non-user causes are a blocked popup or a site address that is not
          // listed under Authorized JavaScript origins for this client id.
          if (error.type === "popup_failed_to_open") {
            reject(new AuthError("Google sign-in could not open a popup. Allow popups for this site and try again.", "unavailable"));
            return;
          }
          if (error.type === "popup_closed") {
            reject(
              new AuthError(
                "Google sign-in was cancelled. If you did not close it, add this site's address to Authorized JavaScript origins for the Google client ID.",
                "cancelled",
              ),
            );
            return;
          }
          reject(new AuthError(error.message || "Google sign-in failed. Try again.", "failed"));
        },
      });
      client.requestAccessToken({ prompt: "" });
    } catch {
      reject(new AuthError("Google sign-in failed to start. Try again.", "failed"));
    }
  });

  const profile = await fetchGoogleProfile(accessToken, fetcher);
  return { provider: "google", ...profile, signedInAt: Date.now() };
}

/* ------------------------------------------------------------------ */
/* Apple                                                               */
/* ------------------------------------------------------------------ */

export interface AppleClaims {
  iss: string;
  aud: string;
  exp: number;
  iat?: number;
  sub: string;
  email?: string;
  email_verified?: boolean | "true" | "false";
}

interface JwtHeader {
  alg?: string;
  kid?: string;
}

/** Decodes an Apple ID token and checks its claims. Does not check the signature. */
export function appleClaimsFromToken(
  idToken: string,
  expectedAudience: string,
  now: number = Date.now(),
): { header: JwtHeader; claims: AppleClaims } {
  const parts = idToken.split(".");
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    throw new AuthError("Apple returned an unreadable sign-in token.", "invalid");
  }
  let header: JwtHeader;
  let claims: AppleClaims;
  try {
    header = (decodeJwtPart(parts[0]) ?? {}) as JwtHeader;
    claims = (decodeJwtPart(parts[1]) ?? {}) as AppleClaims;
  } catch {
    throw new AuthError("Apple returned an unreadable sign-in token.", "invalid");
  }
  if (claims.iss !== APPLE_ISSUER) throw new AuthError("This token did not come from Apple.", "invalid");
  if (claims.aud !== expectedAudience) throw new AuthError("This token was issued for a different app.", "invalid");
  if (typeof claims.exp !== "number" || !Number.isFinite(claims.exp) || claims.exp * 1000 <= now) {
    throw new AuthError("Apple sign-in expired. Try again.", "invalid");
  }
  if (typeof claims.sub !== "string" || claims.sub.length === 0) {
    throw new AuthError("Apple did not include an account id.", "invalid");
  }
  return { header, claims };
}

/**
 * Full Apple ID token check: RS256 signature against Apple's published keys
 * (matched by `kid`) plus issuer, audience and expiry.
 */
export async function verifyAppleIdToken(
  idToken: string,
  expectedAudience: string,
  fetcher: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<AppleClaims> {
  const { header, claims } = appleClaimsFromToken(idToken, expectedAudience, now);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || header.kid.length === 0) {
    throw new AuthError("Apple returned an unexpected sign-in token.", "invalid");
  }

  let keys: (JsonWebKey & { kid?: string })[];
  try {
    const res = await fetcher(APPLE_JWKS_URL);
    if (!res.ok) throw new Error("bad status");
    const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
    keys = Array.isArray(body.keys) ? body.keys : [];
  } catch {
    throw new AuthError("Could not check your Apple sign-in. Try again.", "unavailable");
  }
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new AuthError("Could not check your Apple sign-in. Try again.", "invalid");

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new AuthError("This browser cannot verify Apple sign-in securely.", "unavailable");

  let ok = false;
  try {
    const key = await subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const [h, p, signature] = idToken.split(".");
    ok = await subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      base64UrlToBytes(signature),
      new TextEncoder().encode(`${h}.${p}`),
    );
  } catch {
    ok = false;
  }
  if (!ok) throw new AuthError("Apple sign-in could not be verified. Try again.", "invalid");
  return claims;
}

/** Turns verified Apple claims plus the one-time name payload into the stored account. */
export function appleAccountFrom(
  claims: AppleClaims,
  user?: AppleSignInResponse["user"],
  now: number = Date.now(),
): AuthAccount {
  const fullName = [cleanText(user?.name?.firstName, 60), cleanText(user?.name?.lastName, 60)].filter(Boolean).join(" ");
  const email = cleanText(claims.email, 254).toLowerCase() || cleanText(user?.email, 254).toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AuthError("Apple did not share an email address for this account.", "failed");
  }
  if (claims.email_verified === false || claims.email_verified === "false") {
    throw new AuthError("Your Apple email address is not verified.", "failed");
  }
  return {
    provider: "apple",
    sub: claims.sub.slice(0, 255),
    email,
    name: fullName || email.split("@")[0],
    signedInAt: now,
  };
}

/** Opens Apple's popup, verifies the returned ID token and returns the account. */
export async function signInWithApple(
  config: AuthConfig,
  fetcher: typeof fetch = fetch,
  now: number = Date.now(),
): Promise<AuthAccount> {
  if (!appleReady(config)) throw new AuthError("Apple sign-in is not set up for this site yet.", "unconfigured");
  if (!appleAuth()) await loadScript(APPLE_SCRIPT);
  const apple = appleAuth();
  if (!apple) throw new AuthError("Apple sign-in could not load. Check your connection and try again.", "unavailable");

  let response: AppleSignInResponse;
  try {
    apple.init({
      clientId: config.appleServiceId,
      scope: "name email",
      redirectURI: config.appleRedirectUri,
      usePopup: true,
    });
    response = await apple.signIn();
  } catch (error) {
    const code = (error as { error?: string } | null | undefined)?.error;
    const cancelled = code === "popup_closed_by_user" || code === "user_cancelled_authorize" || code === "canceled";
    throw new AuthError(cancelled ? "Apple sign-in was cancelled." : "Apple sign-in failed. Try again.", cancelled ? "cancelled" : "failed");
  }

  const idToken = response?.authorization?.id_token;
  if (!idToken) throw new AuthError("Apple did not return a sign-in token. Try again.", "failed");
  const claims = await verifyAppleIdToken(idToken, config.appleServiceId, fetcher, now);
  return appleAccountFrom(claims, response.user, now);
}

/** Runs one of the two sign-in flows and always throws a friendly AuthError on failure. */
export async function signInWithProvider(provider: AuthProvider, config: AuthConfig = authConfig()): Promise<AuthAccount> {
  return provider === "google" ? signInWithGoogle(config) : signInWithApple(config);
}
