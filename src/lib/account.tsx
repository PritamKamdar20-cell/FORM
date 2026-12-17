import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AppState } from "../types";
import { dayKey } from "./calc";
import { birthDateFromAge } from "./age";
import { useConfirm } from "./confirm";

export interface AccountUser {
  id: string;
  email: string | null;
  phone: string | null;
  verified: boolean;
  createdAt: number;
}

export type IdentityInput = { email?: string; phone?: string };

export interface VerificationReceipt {
  channel: "email" | "phone";
  target: string;
  expiresIn: number;
}

/**
 * Only the public receipt leaves the account layer. Even if a server ever added
 * a development code to the response, it is dropped here: codes reach people by
 * email or SMS, never on screen.
 */
function receiptOf(v: VerificationReceipt): VerificationReceipt {
  return { channel: v.channel, target: v.target, expiresIn: v.expiresIn };
}

export type SyncState = "signed-out" | "syncing" | "saved" | "error";

export interface AccountApi {
  user: AccountUser | null;
  ready: boolean;
  sync: SyncState;
  syncAt: number;
  error: string | null;
  signUp: (identity: IdentityInput, password: string) => Promise<VerificationReceipt>;
  /** Returns a receipt when the account still needs verifying. */
  signIn: (identity: IdentityInput, password: string) => Promise<VerificationReceipt | null>;
  verify: (code: string, identity: IdentityInput) => Promise<void>;
  resend: (identity: IdentityInput) => Promise<VerificationReceipt>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account on the server. Needs the password and the typed profile name. */
  deleteAccount: (password: string, name: string) => Promise<void>;
  syncNow: () => Promise<void>;
}

const AccountContext = createContext<AccountApi | null>(null);

export function useAccount(): AccountApi {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside AccountProvider");
  return ctx;
}

const LAST_SYNC = "form.syncAt.v1";
/** Session token handed back when signing in. Sent as `Authorization: Bearer`. */
const SESSION = "form.session.v1";

function readToken(): string | null {
  try {
    return localStorage.getItem(SESSION);
  } catch {
    return null;
  }
}

function writeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(SESSION, token);
    else localStorage.removeItem(SESSION);
  } catch {
    /* storage unavailable: the HttpOnly cookie still carries the session */
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  // The cookie is sent by the browser; the bearer token is sent by hand so the
  // session survives webviews and embedded previews that drop cookies.
  const headers: Record<string, string> = {};
  if (init?.body) headers["Content-Type"] = "application/json";
  const token = readToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { ...headers, ...(init?.headers as Record<string, string> | undefined) },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

/** Remote copies can predate newer fields; fill them in on the way in. */
function normalizeRemote(remote: AppState): AppState {
  return {
    ...remote,
    version: 6,
    plans: Array.isArray(remote.plans) ? remote.plans : [],
    threads: Array.isArray(remote.threads) ? remote.threads : [],
    profile: remote.profile
      ? {
          ...remote.profile,
          diet: remote.profile.diet ?? "nonveg",
          birthDate: remote.profile.birthDate ?? birthDateFromAge((remote.profile as { age?: number }).age ?? 30),
        }
      : null,
  };
}

function hasLogs(state: AppState): boolean {
  return state.food.length > 0 || state.workouts.length > 0 || state.threads.some((t) => t.messages.length > 0) || Object.values(state.water).some((ml) => ml > 0);
}

function fingerprint(state: AppState): string {
  return JSON.stringify({ p: state.profile, f: state.food.length, w: state.workouts.length, c: state.threads.map((t) => t.messages.length) });
}

export function AccountProvider({
  state,
  setState,
  notify,
  children,
}: {
  state: AppState;
  setState: (updater: (s: AppState) => AppState) => void;
  notify: (message: string, tone?: "good" | "warn") => void;
  children: ReactNode;
}) {
  const confirm = useConfirm();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("signed-out");
  const [syncAt, setSyncAt] = useState<number>(() => Number(localStorage.getItem(LAST_SYNC) ?? 0));
  const [error, setError] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const userRef = useRef(user);
  userRef.current = user;
  const hydrated = useRef(false);
  const lastPushed = useRef<string>("");
  const pushTimer = useRef<number | null>(null);

  /** The server no longer knows this session: stop pretending we are signed in. */
  const sessionLost = useCallback(() => {
    writeToken(null);
    userRef.current = null;
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    hydrated.current = true;
    lastPushed.current = "";
    setUser(null);
    setSync("signed-out");
    setError(null);
    notify("Your session ended. Sign in again to keep syncing.", "warn");
  }, [notify]);

  const push = useCallback(
    async (silent = true, force = false): Promise<boolean> => {
      if (!userRef.current) return false;
      const snapshot = stateRef.current;
      const body = JSON.stringify({ state: snapshot });
      if (!force && body === lastPushed.current) return true;
      setSync("syncing");
      try {
        const res = await call<{ ok?: boolean; updatedAt?: number; error?: string }>("/api/state", { method: "PUT", body });
        if (res.status === 401) {
          sessionLost();
          return false;
        }
        if (!res.ok) {
          setSync("error");
          setError(res.data.error ?? "Could not save to your account.");
          if (!silent) notify(res.data.error ?? "Could not save to your account.", "warn");
          return false;
        }
        lastPushed.current = body;
        const at = res.data.updatedAt ?? Date.now();
        setSyncAt(at);
        localStorage.setItem(LAST_SYNC, String(at));
        setSync("saved");
        setError(null);
        if (!silent) notify("Saved to your account.");
        return true;
      } catch {
        setSync("error");
        setError("No connection. Your log is still saved on this device.");
        if (!silent) notify("No connection. Your log is still saved on this device.", "warn");
        return false;
      }
    },
    [notify, sessionLost],
  );

  /** Load the account copy, or upload this device's log when the account is empty. */
  const adopt = useCallback(
    async (accountUser: AccountUser) => {
      setSync("syncing");
      try {
        const res = await call<{ state: AppState | null; updatedAt: number; error?: string }>("/api/state");
        if (res.status === 401) {
          sessionLost();
          return;
        }
        if (!res.ok) {
          setSync("error");
          setError(res.data.error ?? "Could not load your account.");
          return;
        }
        const remote = res.data.state;
        const local = stateRef.current;

        if (!remote) {
          setSync("saved");
          await push(true);
          return;
        }

        const remoteFingerprint = fingerprint(remote);
        const localFingerprint = fingerprint(local);
        const differ = remoteFingerprint !== localFingerprint;
        const remoteIsNewer = (res.data.updatedAt ?? 0) > Number(localStorage.getItem(LAST_SYNC) ?? 0);

        if (differ && hasLogs(local) && !remoteIsNewer) {
          const load = await confirm({
            title: "This account already has a saved log.",
            body: `Keep what is on this device and upload it to ${accountUser.email}, or load the account's copy and replace this device's data?`,
            detail: "Loading the account copy replaces the profile and logs in this browser. Uploading keeps this device's data and overwrites the account copy.",
            confirmLabel: "Load account copy",
            cancelLabel: "Upload this device",
          });
          if (load) {
            setState(() => normalizeRemote(remote));
            lastPushed.current = JSON.stringify({ state: remote });
            setSync("saved");
            notify("Loaded the log saved to your account.");
            return;
          }
          await push(true);
          notify("Uploaded this device's log to your account.");
          return;
        }

        if (differ && !hasLogs(local)) {
          setState(() => normalizeRemote(remote));
          lastPushed.current = JSON.stringify({ state: remote });
          setSync("saved");
          notify("Loaded the log saved to your account.");
          return;
        }

        if (differ && remoteIsNewer) {
          setState(() => normalizeRemote(remote));
          lastPushed.current = JSON.stringify({ state: remote });
          setSync("saved");
          notify("Pulled the newest log from your account.");
          return;
        }

        setSync("saved");
      } catch {
        setSync("error");
        setError("No connection. Working from this device.");
      }
    },
    [confirm, notify, push, sessionLost, setState],
  );

  useEffect(() => {
    let alive = true;
    call<{ user: AccountUser | null; token?: string }>("/api/auth/me")
      .then(async (res) => {
        if (!alive) return;
        if (res.status === 503) {
          setReady(true);
          setSync("signed-out");
          return;
        }
        if (res.data.user) {
          // First visit after this update: a cookie-only session is upgraded to
          // a token here, so syncing no longer depends on the cookie.
          if (res.data.token) writeToken(res.data.token);
          setUser(res.data.user);
          userRef.current = res.data.user;
          await adopt(res.data.user);
        } else {
          writeToken(null);
        }
        setReady(true);
      })
      .catch(() => {
        if (alive) {
          setReady(true);
          setError("Accounts are unreachable right now. Your log stays on this device.");
        }
      });
    return () => {
      alive = false;
    };
    // Runs once: adopt is stable for the session's purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced autosave whenever the log changes and someone is signed in.
  useEffect(() => {
    if (!user) return;
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => void push(true), 1200);
    return () => {
      if (pushTimer.current) window.clearTimeout(pushTimer.current);
    };
  }, [state, user, push]);

  const signUp = async (identity: IdentityInput, password: string): Promise<VerificationReceipt> => {
    setError(null);
    const res = await call<{ verification?: VerificationReceipt; error?: string }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ ...identity, password }),
    });
    if (!res.ok || !res.data.verification) {
      const message = res.data.error ?? "Could not create that account.";
      setError(message);
      throw new Error(message);
    }
    return receiptOf(res.data.verification);
  };

  const signIn = async (identity: IdentityInput, password: string): Promise<VerificationReceipt | null> => {
    setError(null);
    const res = await call<{
      user?: AccountUser;
      token?: string;
      error?: string;
      code?: string;
      verification?: VerificationReceipt;
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ ...identity, password }),
    });
    if (res.status === 403 && res.data.code === "unverified") {
      return receiptOf(
        res.data.verification ?? {
          channel: identity.phone ? "phone" : "email",
          target: identity.phone ?? identity.email ?? "",
          expiresIn: 600,
        },
      );
    }
    if (!res.ok || !res.data.user) {
      const message = res.data.error ?? "Could not sign in.";
      setError(message);
      throw new Error(message);
    }
    writeToken(res.data.token ?? null);
    lastPushed.current = "";
    setUser(res.data.user);
    userRef.current = res.data.user;
    hydrated.current = false;
    await adopt(res.data.user);
    return null;
  };

  const verify = async (code: string, identity: IdentityInput) => {
    setError(null);
    const res = await call<{ user?: AccountUser; token?: string; error?: string }>("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify({ ...identity, code }),
    });
    if (!res.ok || !res.data.user) {
      const message = res.data.error ?? "That code did not work.";
      setError(message);
      throw new Error(message);
    }
    writeToken(res.data.token ?? null);
    lastPushed.current = "";
    setUser(res.data.user);
    userRef.current = res.data.user;
    hydrated.current = false;
    setSync("syncing");
    await adopt(res.data.user);
    if (userRef.current) notify(`Verified. Your log is now saved to ${res.data.user.email ?? res.data.user.phone}.`);
  };

  const resend = async (identity: IdentityInput): Promise<VerificationReceipt> => {
    const res = await call<{ verification?: VerificationReceipt; alreadyVerified?: boolean; error?: string }>(
      "/api/auth/resend",
      { method: "POST", body: JSON.stringify(identity) },
    );
    if (!res.ok || !res.data.verification) {
      const message = res.data.error ?? "Could not send a new code.";
      setError(message);
      throw new Error(message);
    }
    return receiptOf(res.data.verification);
  };

  const signOut = async () => {
    await call("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    writeToken(null);
    lastPushed.current = "";
    setUser(null);
    setSync("signed-out");
    localStorage.removeItem(LAST_SYNC);
    notify("Signed out. Your log stays on this device.");
  };

  const deleteAccount = async (password: string, name: string) => {
    setError(null);
    const res = await call<{ ok?: boolean; error?: string; code?: string }>("/api/auth/delete", {
      method: "POST",
      body: JSON.stringify({ password, name }),
    });
    if (!res.ok || !res.data.ok) {
      const message = res.data.error ?? "Could not delete the account. Try again.";
      setError(message);
      throw new Error(message);
    }
    // Stop autosave from pushing the log back to an account that no longer exists.
    writeToken(null);
    userRef.current = null;
    lastPushed.current = "";
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    hydrated.current = true;
    setUser(null);
    setSync("signed-out");
    localStorage.removeItem(LAST_SYNC);
    notify("Account deleted. Your log stays on this device.");
  };

  const syncNow = async () => {
    if (!user) return;
    const ok = await push(false, true);
    if (ok) notify(`Account synced · ${dayKey()}`);
  };

  return (
    <AccountContext.Provider
      value={{ user, ready, sync, syncAt, error, signUp, signIn, signOut, deleteAccount, verify, resend, syncNow }}
    >
      {children}
    </AccountContext.Provider>
  );
}
