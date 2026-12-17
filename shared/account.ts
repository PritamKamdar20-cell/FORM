/**
 * Email-or-phone accounts, one-time verification codes and per-account app state.
 *
 * One implementation shared by the Cloudflare Worker (/api/auth/*, /api/state)
 * and the Vite dev middleware, so local and deployed behaviour cannot drift.
 * Passwords are PBKDF2-SHA256; session tokens and verification codes are stored
 * only as SHA-256 hashes.
 *
 * Codes are delivered by the host: the Worker sends email through Resend or an
 * SMS through Twilio when those secrets exist. Local development has no mail
 * service, so the dev middleware is allowed to return the code to the page.
 */

export type Channel = "email" | "phone";

export interface Identity {
  email: string | null;
  phone: string | null;
}

export interface AccountUser {
  id: string;
  email: string | null;
  phone: string | null;
  verified: boolean;
  createdAt: number;
}

export interface StoredState {
  json: string;
  updatedAt: number;
}

export interface StoredCode {
  codeHash: string;
  expiresAt: number;
  attempts: number;
}

export interface AccountStore {
  /** Returns null when the email or phone already has an account. */
  createUser(identity: Identity, passwordHash: string): Promise<AccountUser | null>;
  userByIdentity(identity: Identity): Promise<{ user: AccountUser; passwordHash: string } | null>;
  userById(id: string): Promise<AccountUser | null>;
  markVerified(userId: string): Promise<void>;
  putCode(userId: string, code: StoredCode): Promise<void>;
  getCode(userId: string): Promise<StoredCode | null>;
  bumpCodeAttempt(userId: string): Promise<void>;
  clearCode(userId: string): Promise<void>;
  createSession(tokenHash: string, userId: string, expiresAt: number): Promise<void>;
  sessionUser(tokenHash: string): Promise<AccountUser | null>;
  deleteSession(tokenHash: string): Promise<void>;
  getState(userId: string): Promise<StoredState | null>;
  putState(userId: string, json: string, updatedAt: number): Promise<void>;
  /** Removes the account and everything tied to it: sessions, codes and saved state. */
  deleteUser(userId: string): Promise<void>;
}

export const COOKIE = "form_session";
export const SESSION_DAYS = 30;
export const CODE_MINUTES = 10;
export const MAX_CODE_ATTEMPTS = 5;
const MAX_STATE_BYTES = 512 * 1024;

export interface ApiResult {
  status: number;
  body: unknown;
  /** Value for Set-Cookie, when the response should set or clear the session. */
  cookie?: string;
}

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const email = input.trim().toLowerCase();
  if (email.length < 5 || email.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return null;
  return email;
}

/** Keeps digits only, in E.164 form: 7–15 digits, optional leading +. */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  const digits = trimmed.replace(/[\s\-().]/g, "");
  if (!/^\+?\d{7,15}$/.test(digits)) return null;
  const plain = digits.replace(/^\+/, "");
  return `+${plain}`;
}

/** Phone numbers are stored with a +; display the last digits so short screens stay readable. */
export function prettyIdentity(user: Pick<AccountUser, "email" | "phone">): string {
  if (user.email) return user.email;
  if (user.phone) return user.phone;
  return "your account";
}

export function normalizeIdentity(input: unknown): { identity?: Identity; problem?: string; code?: string } {
  const raw = (input ?? {}) as { email?: unknown; phone?: unknown };
  const hasEmail = typeof raw.email === "string" && raw.email.trim().length > 0;
  const hasPhone = typeof raw.phone === "string" && raw.phone.trim().length > 0;
  if (hasEmail && hasPhone) {
    return { problem: "Use an email address or a phone number, not both.", code: "both_identities" };
  }
  if (hasEmail) {
    const email = normalizeEmail(raw.email);
    if (!email) return { problem: "Enter a valid email address.", code: "bad_email" };
    return { identity: { email, phone: null } };
  }
  if (hasPhone) {
    const phone = normalizePhone(raw.phone);
    if (!phone) return { problem: "Enter a phone number with 7–15 digits.", code: "bad_phone" };
    return { identity: { email: null, phone } };
  }
  return { problem: "Enter an email address or a phone number.", code: "no_identity" };
}

export function passwordProblem(input: unknown): string | null {
  if (typeof input !== "string") return "Enter a password.";
  if (input.length < 8) return "Use at least 8 characters.";
  if (input.length > 200) return "That password is too long.";
  return null;
}

/** Six digits, cryptographically random, easy to read out from a phone. */
export function newCode(): string {
  const buf = crypto.getRandomValues(new Uint32Array(1));
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

const ITERATIONS = 120_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as unknown as ArrayBuffer, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(stored: string, password: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 1000) return false;
  try {
    const salt = fromBase64(parts[2]);
    const expected = fromBase64(parts[3]);
    const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: salt as unknown as ArrayBuffer, iterations, hash: "SHA-256" },
        key,
        expected.length * 8,
      ),
    );
    if (bits.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < bits.length; i += 1) diff |= bits[i] ^ expected[i];
    return diff === 0;
  } catch {
    return false;
  }
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function tokenHash(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Token from an `Authorization: Bearer <token>` header, if present. */
export function parseBearer(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  return match ? match[1] : null;
}

export function readCookie(header: string | null | undefined, name = COOKIE): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean): string {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  return [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearCookie(secure: boolean): string {
  return [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

function publicUser(user: AccountUser) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    verified: user.verified,
    createdAt: user.createdAt,
  };
}

export interface RouteInput {
  method: string;
  path: string;
  body: unknown;
  cookie: string | null;
  /** `Authorization` header. Bearer tokens are how embedded browsers and webviews keep a session. */
  authorization?: string | null;
  secure: boolean;
  /** Host-supplied delivery. Return false when the provider refused the message. */
  sendCode?: (channel: Channel, target: string, code: string) => Promise<boolean>;
  /** Unit tests only (scripts/verify-account.ts). The preview and Worker never set this: codes go out by email or SMS only. */
  allowDevCode?: boolean;
}

interface VerificationReceipt {
  channel: Channel;
  target: string;
  expiresIn: number;
  /** Present only when a unit test turns on allowDevCode. Never sent by the preview or the Worker. */
  devCode?: string;
}

export async function issueCode(
  store: AccountStore,
  user: AccountUser,
  input: Pick<RouteInput, "sendCode" | "allowDevCode">,
): Promise<{ receipt: VerificationReceipt } | { error: ApiResult }> {
  const channel: Channel = user.phone ? "phone" : "email";
  const target = user.phone ?? user.email ?? "";
  if (!target) return { error: { status: 400, body: { error: "This account has no email or phone.", code: "no_identity" } } };

  if (!input.sendCode && !input.allowDevCode) {
    return {
      error: {
        status: 503,
        body: {
          error: "Verification delivery is not configured on this deployment. Add an email or SMS provider.",
          code: "no_delivery",
        },
      },
    };
  }

  const code = newCode();
  await store.putCode(user.id, {
    codeHash: await tokenHash(code),
    expiresAt: Date.now() + CODE_MINUTES * 60_000,
    attempts: 0,
  });

  if (input.sendCode) {
    let sent = false;
    try {
      sent = await input.sendCode(channel, target, code);
    } catch {
      sent = false;
    }
    if (!sent) {
      return {
        error: {
          status: 502,
          body: { error: "The verification message could not be sent. Try again in a moment.", code: "delivery_failed" },
        },
      };
    }
    return { receipt: { channel, target, expiresIn: CODE_MINUTES * 60 } };
  }

  // Unit-test path only (allowDevCode). Never used by the preview or the Worker.
  return { receipt: { channel, target, expiresIn: CODE_MINUTES * 60, devCode: code } };
}

export async function routeAccount(store: AccountStore, input: RouteInput): Promise<ApiResult> {
  const { method, path, body, cookie, secure } = input;
  const bearer = parseBearer(input.authorization);
  // The bearer token wins when the client sends one. Cookies stay supported for
  // normal browsers and for pages loaded before tokens existed.
  const sessionToken = bearer ?? readCookie(cookie);

  const currentUser = async (): Promise<AccountUser | null> => {
    if (!sessionToken) return null;
    try {
      return await store.sessionUser(await tokenHash(sessionToken));
    } catch {
      return null;
    }
  };

  // A session is handed out twice: as an HttpOnly cookie (works on a normal
  // browser) and as a token in the body (the page stores it and sends it back
  // as `Authorization: Bearer`, which keeps working where cookies are blocked
  // or dropped, such as embedded previews and in-app browsers).
  const startSession = async (user: AccountUser): Promise<ApiResult> => {
    const token = newToken();
    await store.createSession(await tokenHash(token), user.id, Date.now() + SESSION_DAYS * 864e5);
    return { status: 200, body: { user: publicUser(user), token }, cookie: sessionCookie(token, secure) };
  };

  if (path === "/api/auth/signup" && method === "POST") {
    const payload = (body ?? {}) as { email?: unknown; phone?: unknown; password?: unknown };
    const parsed = normalizeIdentity(payload);
    if (!parsed.identity) {
      return { status: 400, body: { error: parsed.problem, code: parsed.code } };
    }
    const problem = passwordProblem(payload.password);
    if (problem) return { status: 400, body: { error: problem, code: "bad_password" } };

    const created = await store.createUser(parsed.identity, await hashPassword(String(payload.password)));
    if (!created) {
      const label = parsed.identity.phone ? "phone number" : "email";
      return { status: 409, body: { error: `That ${label} already has an account. Sign in instead.`, code: "exists" } };
    }

    const issued = await issueCode(store, created, input);
    if ("error" in issued) return issued.error;
    return { status: 201, body: { verification: issued.receipt } };
  }

  if (path === "/api/auth/verify" && method === "POST") {
    const payload = (body ?? {}) as { code?: unknown; email?: unknown; phone?: unknown };
    const code = typeof payload.code === "string" ? payload.code.replace(/\s/g, "") : "";
    if (!/^\d{6}$/.test(code)) {
      return { status: 400, body: { error: "Enter the 6-digit code.", code: "bad_code" } };
    }

    let user = await currentUser();
    if (!user) {
      const parsed = normalizeIdentity(payload);
      if (!parsed.identity) {
        return { status: 400, body: { error: parsed.problem ?? "Enter the code from your message.", code: parsed.code } };
      }
      const found = await store.userByIdentity(parsed.identity);
      if (!found) {
        return { status: 401, body: { error: "That code is not valid any more. Request a new one.", code: "bad_code" } };
      }
      user = found.user;
    }

    const stored = await store.getCode(user.id);
    if (!stored) {
      return { status: 400, body: { error: "Request a fresh code — this one has expired.", code: "no_code" } };
    }
    if (stored.expiresAt < Date.now()) {
      await store.clearCode(user.id);
      return { status: 400, body: { error: "That code expired. Send a new one.", code: "expired" } };
    }
    if (stored.attempts >= MAX_CODE_ATTEMPTS) {
      await store.clearCode(user.id);
      return { status: 429, body: { error: "Too many wrong codes. Request a new one.", code: "too_many" } };
    }
    if ((await tokenHash(code)) !== stored.codeHash) {
      await store.bumpCodeAttempt(user.id);
      const left = Math.max(0, MAX_CODE_ATTEMPTS - stored.attempts - 1);
      return {
        status: 400,
        body: {
          error: left > 0 ? `That code is not right. ${left} attempt${left === 1 ? "" : "s"} left.` : "Request a new code.",
          code: "bad_code",
          attemptsLeft: left,
        },
      };
    }

    await store.clearCode(user.id);
    if (!user.verified) {
      await store.markVerified(user.id);
      user = { ...user, verified: true };
    }
    return startSession(user);
  }

  if (path === "/api/auth/resend" && method === "POST") {
    const parsed = normalizeIdentity(body);
    let user: AccountUser | null = null;
    if (parsed.identity) {
      const found = await store.userByIdentity(parsed.identity);
      user = found?.user ?? null;
    } else {
      user = await currentUser();
    }
    if (!user) {
      return { status: 400, body: { error: "Enter the email or phone number you signed up with.", code: "no_identity" } };
    }
    if (user.verified) {
      return { status: 200, body: { alreadyVerified: true } };
    }
    const issued = await issueCode(store, user, input);
    if ("error" in issued) return issued.error;
    return { status: 200, body: { verification: issued.receipt } };
  }

  if (path === "/api/auth/login" && method === "POST") {
    const payload = (body ?? {}) as { email?: unknown; phone?: unknown; password?: unknown };
    const parsed = normalizeIdentity(payload);
    if (!parsed.identity || typeof payload.password !== "string") {
      return { status: 400, body: { error: "Enter your account details and password.", code: "bad_request" } };
    }
    const found = await store.userByIdentity(parsed.identity);
    const ok = found ? await verifyPassword(found.passwordHash, payload.password) : false;
    if (!found || !ok) {
      const label = parsed.identity.phone ? "Phone number" : "Email";
      return { status: 401, body: { error: `${label} or password is not correct.`, code: "bad_credentials" } };
    }
    if (!found.user.verified) {
      const issued = await issueCode(store, found.user, input);
      return {
        status: 403,
        body: {
          error: "Verify this account before signing in. We sent a fresh code.",
          code: "unverified",
          verification: "receipt" in issued ? issued.receipt : undefined,
        },
      };
    }
    return startSession(found.user);
  }

  if (path === "/api/auth/logout" && method === "POST") {
    if (sessionToken) {
      try {
        await store.deleteSession(await tokenHash(sessionToken));
      } catch {
        /* already gone */
      }
    }
    return { status: 200, body: { ok: true }, cookie: clearCookie(secure) };
  }

  if (path === "/api/auth/delete" && method === "POST") {
    const user = await currentUser();
    if (!user) return { status: 401, body: { error: "Sign in first.", code: "unauth" } };
    const payload = (body ?? {}) as { password?: unknown; name?: unknown };
    const full = await store.userByIdentity({ email: user.email, phone: user.phone });
    if (!full) return { status: 404, body: { error: "Account not found.", code: "not_found" } };

    const passwordOk = await verifyPassword(full.passwordHash, String(payload.password ?? ""));
    if (!passwordOk) {
      return { status: 401, body: { error: "That password is not correct.", code: "bad_password" } };
    }

    const typed = String(payload.name ?? "").trim();
    if (!typed) {
      return { status: 400, body: { error: "Type your name to confirm.", code: "name_required" } };
    }
    // The name to type is the profile name saved in the account's own log.
    // Without a saved log there is nothing to compare against, so any name passes.
    let expected = "";
    try {
      const stored = await store.getState(user.id);
      const parsed = stored ? (JSON.parse(stored.json) as { profile?: { name?: unknown } }) : null;
      expected = typeof parsed?.profile?.name === "string" ? parsed.profile.name.trim() : "";
    } catch {
      expected = "";
    }
    if (expected && typed.toLowerCase() !== expected.toLowerCase()) {
      return {
        status: 400,
        body: { error: `That name does not match your profile name (${expected}).`, code: "bad_name" },
      };
    }

    await store.deleteUser(user.id);
    return { status: 200, body: { ok: true }, cookie: clearCookie(secure) };
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = await currentUser();
    if (!user) return { status: 200, body: { user: null } };
    // A signed-in browser that only has the cookie (older page, or a webview
    // that kept the cookie but never stored a token) is upgraded here: the
    // response carries a bearer token so syncing stops depending on cookies.
    if (!bearer) return startSession(user);
    return { status: 200, body: { user: publicUser(user) } };
  }

  if (path === "/api/state") {
    const user = await currentUser();
    if (!user) return { status: 401, body: { error: "Sign in to sync.", code: "unauth" } };

    if (method === "GET") {
      const stored = await store.getState(user.id);
      return {
        status: 200,
        body: { state: stored ? JSON.parse(stored.json) : null, updatedAt: stored?.updatedAt ?? 0 },
      };
    }

    if (method === "PUT") {
      const payload = (body ?? {}) as { state?: unknown };
      if (!payload.state || typeof payload.state !== "object") {
        return { status: 400, body: { error: "No state to save.", code: "bad_request" } };
      }
      const json = JSON.stringify(payload.state);
      if (json.length > MAX_STATE_BYTES) {
        return { status: 413, body: { error: "That log is too large to sync.", code: "too_large" } };
      }
      const updatedAt = Date.now();
      await store.putState(user.id, json, updatedAt);
      return { status: 200, body: { ok: true, updatedAt } };
    }
  }

  return { status: 404, body: { error: "Unknown account route.", code: "not_found" } };
}
