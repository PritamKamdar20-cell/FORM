/**
 * Account checks: identity validation, password hashing, one-time code
 * verification, and the shared HTTP router against an in-memory store.
 * Run with: bun scripts/verify-account.ts
 */
import {
  COOKIE,
  MAX_CODE_ATTEMPTS,
  clearCookie,
  hashPassword,
  newCode,
  normalizeEmail,
  normalizeIdentity,
  normalizePhone,
  parseBearer,
  passwordProblem,
  readCookie,
  routeAccount,
  sessionCookie,
  tokenHash,
  verifyPassword,
  type AccountStore,
  type AccountUser,
  type ApiResult,
  type Identity,
  type RouteInput,
  type StoredCode,
} from "../shared/account.ts";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
  } else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

type UserRecord = { user: AccountUser; passwordHash: string };

function memoryStore(): AccountStore & {
  users: Map<string, UserRecord>;
  sessions: Map<string, { userId: string; expiresAt: number }>;
  states: Map<string, { json: string; updatedAt: number }>;
  codes: Map<string, StoredCode>;
} {
  const users = new Map<string, UserRecord>();
  const sessions = new Map<string, { userId: string; expiresAt: number }>();
  const states = new Map<string, { json: string; updatedAt: number }>();
  const codes = new Map<string, StoredCode>();
  const key = (identity: Identity) => identity.phone ?? identity.email ?? "";
  let n = 0;

  return {
    users,
    sessions,
    states,
    codes,
    async createUser(identity, passwordHash) {
      const k = key(identity);
      if (!k || users.has(k)) return null;
      const user: AccountUser = {
        id: `u${++n}`,
        email: identity.email,
        phone: identity.phone,
        verified: false,
        createdAt: Date.now(),
      };
      users.set(k, { user, passwordHash });
      return user;
    },
    async userByIdentity(identity) {
      return users.get(key(identity)) ?? null;
    },
    async userById(id) {
      for (const { user } of users.values()) if (user.id === id) return user;
      return null;
    },
    async markVerified(userId) {
      for (const record of users.values()) if (record.user.id === userId) record.user.verified = true;
      codes.delete(userId);
    },
    async putCode(userId, code) {
      codes.set(userId, code);
    },
    async getCode(userId) {
      return codes.get(userId) ?? null;
    },
    async bumpCodeAttempt(userId) {
      const found = codes.get(userId);
      if (found) found.attempts += 1;
    },
    async clearCode(userId) {
      codes.delete(userId);
    },
    async createSession(tokenHashValue, userId, expiresAt) {
      sessions.set(tokenHashValue, { userId, expiresAt });
    },
    async sessionUser(tokenHashValue) {
      const session = sessions.get(tokenHashValue);
      if (!session || session.expiresAt < Date.now()) return null;
      for (const { user } of users.values()) if (user.id === session.userId) return user;
      return null;
    },
    async deleteSession(tokenHashValue) {
      sessions.delete(tokenHashValue);
    },
    async getState(userId) {
      return states.get(userId) ?? null;
    },
    async putState(userId, json, updatedAt) {
      states.set(userId, { json, updatedAt });
    },
    async deleteUser(userId) {
      for (const [k, record] of users) if (record.user.id === userId) users.delete(k);
      for (const [h, session] of sessions) if (session.userId === userId) sessions.delete(h);
      states.delete(userId);
      codes.delete(userId);
    },
  };
}

type Input = Omit<RouteInput, "method" | "path" | "body" | "cookie" | "secure"> & Partial<RouteInput>;

/** Test harness: captures whichever code the router would have sent. */
const outbox: { channel: "email" | "phone"; target: string; code: string }[] = [];

function api(store: AccountStore, input: Input): Promise<ApiResult> {
  return routeAccount(store, {
    method: "GET",
    path: "/",
    body: null,
    cookie: null,
    secure: true,
    sendCode: async (channel, target, code) => {
      outbox.push({ channel, target, code });
      return true;
    },
    ...input,
  } as RouteInput);
}

function lastCode(target: string): string {
  const hit = [...outbox].reverse().find((m) => m.target === target);
  return hit?.code ?? "";
}

function cookieToken(setCookie: string | undefined): string | null {
  if (!setCookie) return null;
  const match = new RegExp(`${COOKIE}=([^;]+)`).exec(setCookie);
  return match ? decodeURIComponent(match[1]) : null;
}

console.log("Account checks");

// --- validation
check("valid email accepted", normalizeEmail("  Person@Example.COM ") === "person@example.com");
check("email without dot rejected", normalizeEmail("person@example") === null);
check("email with spaces rejected", normalizeEmail("per son@example.com") === null);
check("non-string email rejected", normalizeEmail(42) === null);
check("phone keeps digits with +", normalizePhone("+91 98765 43210") === "+919876543210");
check("phone without country code works", normalizePhone("9876543210") === "+9876543210");
check("short phone rejected", normalizePhone("12345") === null);
check("letters in phone rejected", normalizePhone("+91abc654321") === null);
check("identity accepts email only", normalizeIdentity({ email: "a@b.co" }).identity?.email === "a@b.co");
check("identity accepts phone only", normalizeIdentity({ phone: "+919876543210" }).identity?.phone === "+919876543210");
check("identity rejects both", normalizeIdentity({ email: "a@b.co", phone: "+919876543210" }).code === "both_identities");
check("identity rejects empty", normalizeIdentity({}).code === "no_identity");
check("short password rejected", passwordProblem("short") === "Use at least 8 characters.");
check("8 char password accepted", passwordProblem("12345678") === null);
check("verbose password rejected", passwordProblem("x".repeat(201)) !== null);
check("codes are six digits", /^\d{6}$/.test(newCode()) && newCode() !== newCode());

// --- hashing
const hash = await hashPassword("correct-horse");
check("hash is pbkdf2 formatted", /^pbkdf2\$120000\$[^$]+\$[^$]+$/.test(hash));
check("hash is not the password", !hash.includes("correct-horse"));
check("correct password verifies", await verifyPassword(hash, "correct-horse"));
check("wrong password fails", !(await verifyPassword(hash, "correct-horsE")));
check("same password hashes differently", (await hashPassword("correct-horse")) !== hash);
check("garbage hash fails closed", !(await verifyPassword("not-a-hash", "correct-horse")));
check("truncated hash fails closed", !(await verifyPassword("pbkdf2$120000$AAAA$AAAA", "correct-horse")));

// --- cookie helpers
check("cookie round-trips", readCookie(`a=1; ${COOKIE}=abc123; b=2`) === "abc123");
check("missing cookie is null", readCookie("a=1") === null);
check("session cookie is httpOnly", sessionCookie("tok", true).includes("HttpOnly") && sessionCookie("tok", true).includes("Secure"));
check("insecure cookie omits Secure", !sessionCookie("tok", false).includes("Secure"));
check("clear cookie expires", clearCookie(false).includes("Max-Age=0"));

// --- bearer tokens: the session also travels as a header, so webviews that drop
// cookies can stay signed in.
check("bearer token is read from the authorization header", parseBearer("Bearer abc.def-123") === "abc.def-123");
check("bearer scheme is case-insensitive", parseBearer("bearer tok") === "tok" && parseBearer("  BEARER   tok  ") === "tok");
check("other schemes and empty headers give no token", parseBearer("Basic abc") === null && parseBearer("Bearer ") === null && parseBearer("") === null && parseBearer(null) === null);

// --- sign-up + verification
const store = memoryStore();
const signup = await api(store, {
  method: "POST",
  path: "/api/auth/signup",
  body: { email: "runner@example.com", password: "hidden-valley" },
});
check("signup returns 201", signup.status === 201);
check("signup does not start a session", !signup.cookie);
check("signup never returns a hash", !JSON.stringify(signup.body).includes("pbkdf2"));
check("signup asks for verification", Boolean((signup.body as any).verification?.target));
check("signup stores the user unverified", store.users.get("runner@example.com")?.user.verified === false);
check("signup emails a 6-digit code", /^\d{6}$/.test(lastCode("runner@example.com")));
check("code is stored only as a hash", !JSON.stringify([...store.codes.values()]).includes(lastCode("runner@example.com")));

const code = lastCode("runner@example.com");

const duplicate = await api(store, {
  method: "POST",
  path: "/api/auth/signup",
  body: { email: "runner@example.com", password: "another-one" },
});
check("duplicate signup returns 409", duplicate.status === 409);

const weak = await api(store, { method: "POST", path: "/api/auth/signup", body: { email: "a@b.co", password: "short" } });
check("weak password returns 400", weak.status === 400);

const badPhone = await api(store, {
  method: "POST",
  path: "/api/auth/signup",
  body: { phone: "12", password: "hidden-valley" },
});
check("bad phone returns 400", badPhone.status === 400);

const unverifiedLogin = await api(store, {
  method: "POST",
  path: "/api/auth/login",
  body: { email: "runner@example.com", password: "hidden-valley" },
});
check("unverified login returns 403", unverifiedLogin.status === 403);
check("unverified login asks for a code", (unverifiedLogin.body as any).code === "unverified");
check("unverified login sends a fresh code", lastCode("runner@example.com").length === 6);
check("unverified login sets no cookie", !unverifiedLogin.cookie);

const wrongCode = await api(store, {
  method: "POST",
  path: "/api/auth/verify",
  body: { email: "runner@example.com", code: "000000" },
});
check("wrong code is rejected", wrongCode.status === 400);
const freshCode = lastCode("runner@example.com");

const verified = await api(store, {
  method: "POST",
  path: "/api/auth/verify",
  body: { email: "runner@example.com", code: freshCode },
});
check("correct code verifies", verified.status === 200);
check("verification signs the user in", Boolean(cookieToken(verified.cookie)));
check("verification also hands back a bearer token", typeof (verified.body as any).token === "string" && (verified.body as any).token === cookieToken(verified.cookie));
check("the bearer token is not the stored session hash", Boolean((verified.body as any).token) && (verified.body as any).token.length > 20);
check("verification marks the account verified", store.users.get("runner@example.com")?.user.verified === true);
check("verified account has its code cleared", store.codes.size === 0);
check("code cannot be reused", (await api(store, { method: "POST", path: "/api/auth/verify", body: { email: "runner@example.com", code: freshCode } })).status === 400);

const signupToken = cookieToken(verified.cookie)!;
check("session stored as a hash, not the token", store.sessions.has(await tokenHash(signupToken)) && !store.sessions.has(signupToken));

// --- sign-in
const wrongPassword = await api(store, {
  method: "POST",
  path: "/api/auth/login",
  body: { email: "runner@example.com", password: "nope-nope" },
});
check("wrong password returns 401", wrongPassword.status === 401);
check("wrong password sets no cookie", !wrongPassword.cookie);

const unknownEmail = await api(store, {
  method: "POST",
  path: "/api/auth/login",
  body: { email: "ghost@example.com", password: "hidden-valley" },
});
check("unknown email returns 401", unknownEmail.status === 401);
check("unknown email and wrong password give the same message", JSON.stringify(unknownEmail.body) === JSON.stringify(wrongPassword.body));

const login = await api(store, {
  method: "POST",
  path: "/api/auth/login",
  body: { email: "RUNNER@example.com", password: "hidden-valley" },
});
check("login accepts a differently-cased email", login.status === 200);
const loginToken = cookieToken(login.cookie)!;
check("login also hands back a bearer token", (login.body as any).token === loginToken);

const me = await api(store, { method: "GET", path: "/api/auth/me", cookie: `${COOKIE}=${loginToken}` });
check("me returns the user", me.status === 200 && (me.body as any).user?.email === "runner@example.com");
check("me reports the account verified", (me.body as any).user?.verified === true);

const anonymousMe = await api(store, { method: "GET", path: "/api/auth/me" });
check("anonymous me returns null user", anonymousMe.status === 200 && (anonymousMe.body as any).user === null);

// A cookie-only browser (older page, or a webview that kept only the cookie) is
// upgraded: /me hands back a fresh bearer token tied to a real stored session.
const sessionsBefore = store.sessions.size;
const upgraded = await api(store, { method: "GET", path: "/api/auth/me", cookie: `${COOKIE}=${loginToken}` });
const upgradedToken = (upgraded.body as any).token as string | undefined;
check("cookie-only me still returns the user", upgraded.status === 200 && (upgraded.body as any).user?.email === "runner@example.com");
check("cookie-only me hands back a bearer token", typeof upgradedToken === "string" && upgradedToken.length > 20 && upgradedToken !== loginToken);
check("the upgraded session is stored hashed", Boolean(upgradedToken) && store.sessions.has(await tokenHash(upgradedToken!)) && !store.sessions.has(upgradedToken!));
check("upgrading adds one session", store.sessions.size === sessionsBefore + 1);

const meBearer = await api(store, { method: "GET", path: "/api/auth/me", authorization: `Bearer ${upgradedToken}` });
check("bearer me returns the user without a cookie", meBearer.status === 200 && (meBearer.body as any).user?.email === "runner@example.com");
check("bearer me does not mint another token", (meBearer.body as any).token === undefined);

const bearerMeNoCookie = await api(store, { method: "GET", path: "/api/auth/me", authorization: `Bearer ${loginToken}` });
check("any earlier bearer token still identifies the user", bearerMeNoCookie.status === 200 && (bearerMeNoCookie.body as any).user?.email === "runner@example.com");

const badBearer = await api(store, { method: "GET", path: "/api/auth/me", authorization: "Bearer not-a-real-token" });
check("a forged bearer token is not signed in", badBearer.status === 200 && (badBearer.body as any).user === null);

// --- phone accounts
const phoneSignup = await api(store, {
  method: "POST",
  path: "/api/auth/signup",
  body: { phone: "+91 90000 11111", password: "phone-pass-1" },
});
check("phone sign-up works", phoneSignup.status === 201);
check("phone code goes to the normalised number", lastCode("+919000011111").length === 6);
const phoneVerify = await api(store, {
  method: "POST",
  path: "/api/auth/verify",
  body: { phone: "+91 90000 11111", code: lastCode("+919000011111") },
});
check("phone verification signs in", phoneVerify.status === 200);
check("phone verification hands back a bearer token", Boolean((phoneVerify.body as any).token) && (phoneVerify.body as any).token === cookieToken(phoneVerify.cookie));
const phoneLogin = await api(store, {
  method: "POST",
  path: "/api/auth/login",
  body: { phone: "+919000011111", password: "phone-pass-1" },
});
check("phone login works without a country prefix", phoneLogin.status === 200);
check("phone login hands back a bearer token", (phoneLogin.body as any).token === cookieToken(phoneLogin.cookie));
check("phone account has no email", (phoneLogin.body as any).user?.phone === "+919000011111" && (phoneLogin.body as any).user?.email === null);
check("duplicate phone is refused", (await api(store, { method: "POST", path: "/api/auth/signup", body: { phone: "+919000011111", password: "another-pass" } })).status === 409);

// --- attempt limits and resend
const limitSignup = await api(store, { method: "POST", path: "/api/auth/signup", body: { email: "limit@example.com", password: "limit-pass-1" } });
check("limit account created", limitSignup.status === 201);
for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
  await api(store, { method: "POST", path: "/api/auth/verify", body: { email: "limit@example.com", code: "000001" } });
}
const lockedOut = await api(store, {
  method: "POST",
  path: "/api/auth/verify",
  body: { email: "limit@example.com", code: lastCode("limit@example.com") },
});
check("code is dead after too many attempts", lockedOut.status === 400 || lockedOut.status === 429);
const resent = await api(store, { method: "POST", path: "/api/auth/resend", body: { email: "limit@example.com" } });
check("resend issues a fresh code", resent.status === 200 && (resent.body as any).verification?.target === "limit@example.com");
const afterResend = await api(store, {
  method: "POST",
  path: "/api/auth/verify",
  body: { email: "limit@example.com", code: lastCode("limit@example.com") },
});
check("fresh code works after lockout", afterResend.status === 200);

// --- state sync
const noState = await api(store, { method: "GET", path: "/api/state" });
check("anonymous state read is rejected", noState.status === 401);

const emptyState = await api(store, { method: "GET", path: "/api/state", cookie: `${COOKIE}=${loginToken}` });
check("new account has no state", emptyState.status === 200 && (emptyState.body as any).state === null);

const saved = await api(store, {
  method: "PUT",
  path: "/api/state",
  body: { state: { version: 3, food: [{ id: "f1", kcal: 320 }], profile: { name: "Ada" } } },
  cookie: `${COOKIE}=${loginToken}`,
});
check("state saves", saved.status === 200);

const loaded = await api(store, { method: "GET", path: "/api/state", cookie: `${COOKIE}=${loginToken}` });
check("state round-trips", (loaded.body as any).state?.food?.[0]?.kcal === 320);
check("state keeps settings", (loaded.body as any).state?.profile?.name === "Ada");

const oversized = await api(store, {
  method: "PUT",
  path: "/api/state",
  body: { state: { blob: "x".repeat(600_000) } },
  cookie: `${COOKIE}=${loginToken}`,
});
check("oversized state is refused", oversized.status === 413);

const badState = await api(store, { method: "PUT", path: "/api/state", body: {}, cookie: `${COOKIE}=${loginToken}` });
check("missing state is refused", badState.status === 400);

// --- bearer-only sync: no cookie at all, as in an embedded webview
const bearerOnly = await api(store, { method: "GET", path: "/api/state", authorization: `Bearer ${loginToken}` });
check("state reads with a bearer token and no cookie", bearerOnly.status === 200 && (bearerOnly.body as any).state?.food?.[0]?.kcal === 320);
const bearerPut = await api(store, {
  method: "PUT",
  path: "/api/state",
  body: { state: { version: 6, water: { "2026-12-17": 500 } } },
  authorization: `Bearer ${loginToken}`,
});
check("state writes with a bearer token and no cookie", bearerPut.status === 200 && (bearerPut.body as any).ok === true);
const bearerRoundTrip = await api(store, { method: "GET", path: "/api/state", authorization: `Bearer ${loginToken}` });
check("bearer-written state reads back", (bearerRoundTrip.body as any).state?.water?.["2026-12-17"] === 500);
const forgedBearerState = await api(store, { method: "GET", path: "/api/state", authorization: "Bearer nope" });
check("forged bearer token is rejected by state", forgedBearerState.status === 401 && (forgedBearerState.body as any).code === "unauth");
const emptyBearerState = await api(store, { method: "GET", path: "/api/state", authorization: "Bearer " });
check("empty bearer token is rejected by state", emptyBearerState.status === 401);
// The bearer token wins over a cookie from another account.
const bearerOverCookie = await api(store, {
  method: "GET",
  path: "/api/state",
  cookie: `${COOKIE}=${cookieToken(phoneVerify.cookie)}`,
  authorization: `Bearer ${loginToken}`,
});
check("bearer token takes precedence over a cookie", (bearerOverCookie.body as any).state?.water?.["2026-12-17"] === 500);

// Sessions are per-account.
const secondToken = cookieToken(phoneVerify.cookie)!;
const secondState = await api(store, { method: "GET", path: "/api/state", cookie: `${COOKIE}=${secondToken}` });
check("accounts cannot read each other's state", (secondState.body as any).state === null);

const logout = await api(store, { method: "POST", path: "/api/auth/logout", body: {}, cookie: `${COOKIE}=${loginToken}` });
check("logout clears the cookie", logout.status === 200 && String(logout.cookie).includes("Max-Age=0"));
const afterLogout = await api(store, { method: "GET", path: "/api/auth/me", cookie: `${COOKIE}=${loginToken}` });
check("session token is dead after logout", (afterLogout.body as any).user === null);

const forged = await api(store, { method: "GET", path: "/api/state", cookie: `${COOKIE}=not-a-real-token` });
check("forged token is rejected", forged.status === 401);

// Logout with a bearer token ends that session and clears the cookie.
const bearerLogout = await api(store, { method: "POST", path: "/api/auth/logout", body: {}, authorization: `Bearer ${upgradedToken}` });
check("bearer logout succeeds and clears the cookie", bearerLogout.status === 200 && String(bearerLogout.cookie).includes("Max-Age=0"));
const afterBearerLogout = await api(store, { method: "GET", path: "/api/state", authorization: `Bearer ${upgradedToken}` });
check("bearer session is dead after logout", afterBearerLogout.status === 401 && (afterBearerLogout.body as any).code === "unauth");
const secondLogin = await api(store, { method: "POST", path: "/api/auth/login", body: { email: "runner@example.com", password: "hidden-valley" } });
const secondLoginToken = (secondLogin.body as any).token as string;
const otherSessionAlive = await api(store, { method: "GET", path: "/api/state", authorization: `Bearer ${secondLoginToken}` });
check("logging out one bearer session leaves the other alive", otherSessionAlive.status === 200 && secondLoginToken !== upgradedToken);

const expired = memoryStore();
await expired.createUser({ email: "late@example.com", phone: null }, await hashPassword("hidden-valley"));
await expired.createSession(await tokenHash("old-token"), "u1", Date.now() - 1000);
const stale = await api(expired, { method: "GET", path: "/api/state", cookie: `${COOKIE}=old-token` });
check("expired session is rejected", stale.status === 401);
const staleBearer = await api(expired, { method: "GET", path: "/api/state", authorization: "Bearer old-token" });
check("expired bearer session is rejected", staleBearer.status === 401);

// --- delivery is required in production
const noProvider = await routeAccount(memoryStore(), {
  method: "POST",
  path: "/api/auth/signup",
  body: { email: "noprovider@example.com", password: "hidden-valley" },
  cookie: null,
  secure: true,
});
check("signup without a mail provider fails loudly", noProvider.status === 503 && (noProvider.body as any).code === "no_delivery");

const devStore = memoryStore();
const devSignup = await routeAccount(devStore, {
  method: "POST",
  path: "/api/auth/signup",
  body: { email: "local@example.com", password: "hidden-valley" },
  cookie: null,
  secure: true,
  allowDevCode: true,
});
const devCode = (devSignup.body as any).verification?.devCode;
check("local preview can show the code", devSignup.status === 201 && /^\d{6}$/.test(devCode ?? ""));
check("local verify accepts the shown code", (await routeAccount(devStore, {
  method: "POST",
  path: "/api/auth/verify",
  body: { email: "local@example.com", code: devCode },
  cookie: null,
  secure: true,
})).status === 200);

// --- deleting an account: password + typed name
{
  const del = memoryStore();
  const email = "delete-me@example.com";
  const created = await api(del, { method: "POST", path: "/api/auth/signup", body: { email, password: "hidden-valley" } });
  check("delete setup: account created", created.status === 201);
  const verifiedDel = await api(del, { method: "POST", path: "/api/auth/verify", body: { email, code: lastCode(email) } });
  check("delete setup: account verified", verifiedDel.status === 200);
  const signedIn = await api(del, { method: "POST", path: "/api/auth/login", body: { email, password: "hidden-valley" } });
  const token = cookieToken(signedIn.cookie);
  const session = { cookie: `${COOKIE}=${token}` };
  check("delete setup: signed in", Boolean(token));
  await api(del, { method: "PUT", path: "/api/state", body: { state: { profile: { name: "Ada Lovelace" } } }, ...session });

  const anon = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "hidden-valley", name: "Ada Lovelace" } });
  check("delete without signing in is rejected", anon.status === 401 && (anon.body as any).code === "unauth");

  const wrongPw = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "not-the-password", name: "Ada Lovelace" }, ...session });
  check("delete with the wrong password is rejected", wrongPw.status === 401 && (wrongPw.body as any).code === "bad_password");

  const noName = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "hidden-valley", name: "   " }, ...session });
  check("delete without typing a name is rejected", noName.status === 400 && (noName.body as any).code === "name_required");

  const wrongName = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "hidden-valley", name: "Grace Hopper" }, ...session });
  check("delete with a different name is rejected", wrongName.status === 400 && (wrongName.body as any).code === "bad_name", JSON.stringify(wrongName.body));

  const stillThere = await api(del, { method: "GET", path: "/api/state", ...session });
  check("failed attempts leave the account and log untouched", stillThere.status === 200 && (stillThere.body as any).state?.profile?.name === "Ada Lovelace");

  const good = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "hidden-valley", name: " ada lovelace " }, ...session });
  check("delete with the right password and name succeeds (name ignores case and spaces)", good.status === 200 && (good.body as any).ok === true, JSON.stringify(good.body));
  check("delete clears the session cookie", typeof good.cookie === "string" && /form_session=;/.test(good.cookie) && /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(good.cookie), good.cookie);

  const after = await api(del, { method: "GET", path: "/api/state", ...session });
  check("after delete the old session no longer works", after.status === 401);
  const reLogin = await api(del, { method: "POST", path: "/api/auth/login", body: { email, password: "hidden-valley" } });
  check("after delete the password no longer signs in", reLogin.status === 401);
  check("after delete the user, sessions, code and state are gone", del.users.size === 0 && del.sessions.size === 0 && del.states.size === 0 && del.codes.size === 0, `${del.users.size}/${del.sessions.size}/${del.states.size}/${del.codes.size}`);

  const again = await api(del, { method: "POST", path: "/api/auth/signup", body: { email, password: "another-password" } });
  check("the same email can sign up again after deletion", again.status === 201);
}
{
  // A webview user deletes their account with only a bearer token.
  const del = memoryStore();
  const email = "delete-bearer@example.com";
  await api(del, { method: "POST", path: "/api/auth/signup", body: { email, password: "hidden-valley" } });
  const v = await api(del, { method: "POST", path: "/api/auth/verify", body: { email, code: lastCode(email) } });
  const bearer = (v.body as any).token as string;
  await api(del, { method: "PUT", path: "/api/state", body: { state: { profile: { name: "Bearer User" } } }, authorization: `Bearer ${bearer}` });
  const gone = await api(del, { method: "POST", path: "/api/auth/delete", body: { password: "hidden-valley", name: "Bearer User" }, authorization: `Bearer ${bearer}` });
  check("delete works with a bearer token and no cookie", gone.status === 200 && (gone.body as any).ok === true, JSON.stringify(gone.body));
  const dead = await api(del, { method: "GET", path: "/api/state", authorization: `Bearer ${bearer}` });
  check("deleted account's bearer session stops working", dead.status === 401);
  check("delete removes every session", del.sessions.size === 0 && del.users.size === 0);
}

console.log(`\n${pass}/${pass + fail} account checks passed`);
if (fail > 0) process.exit(1);
