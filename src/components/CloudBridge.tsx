import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useAuth, useSession, useUser } from "@clerk/react";
import type { AppState } from "../types";
import { buildAccountSnapshot } from "../lib/clerk";
import { useConfirm } from "../lib/confirm";
import { CloudContext, type CloudAPI, type CloudState } from "../lib/cloud";
import {
  backupData,
  backupTimeText,
  canonicalJson,
  deleteBackupFile,
  fetchBackup,
  hasLocalData,
  pushBackup,
  stateFromBackup,
  type BackupData,
} from "../lib/backup";

type Notify = (message: string, tone?: "good" | "warn") => void;

const SIGN_IN_AGAIN = "Your sign-in needs a refresh. Sign in again to sync your backup.";

/**
 * Lives inside ClerkProvider and does two jobs for the whole app:
 *
 * 1. Mirrors the signed-in Clerk account into FORM's saved state (the Profile
 *    card does the same on its own screen).
 * 2. Keeps this browser and the email-keyed backup in step. On sign-in it
 *    reads the backup; a fresh device (nothing saved here yet) loads it
 *    straight away, while a device that already has different data is asked
 *    first. Once in step, every change is pushed after a short pause.
 *
 * Without the backup API (static hosting only, local dev without `dev:pages`)
 * the status stays `off` and the app behaves exactly as before.
 */
export function CloudBridge({
  state,
  setState,
  notify,
  children,
}: {
  state: AppState;
  setState: Dispatch<SetStateAction<AppState>>;
  notify: Notify;
  children: ReactNode;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { session } = useSession();
  const { getToken } = useAuth();
  const askConfirm = useConfirm();
  const [cloud, setCloud] = useState<CloudState>({ kind: "off" });

  const live = useRef({ state, setState, notify, askConfirm, getToken });
  useEffect(() => {
    live.current = { state, setState, notify, askConfirm, getToken };
  });

  const run = useRef({ epoch: 0, timer: 0, pushed: "", pushing: false, retry: () => {}, email: "" });

  // --- account snapshot (same rules as the Profile card) -------------------
  const snapshot = isLoaded && isSignedIn && user ? buildAccountSnapshot(user, session ?? null, state.account) : null;
  useEffect(() => {
    if (!isLoaded) return;
    live.current.setState((s) => {
      if (JSON.stringify(s.account ?? null) === JSON.stringify(snapshot ?? null)) return s;
      const { account: _old, ...rest } = s;
      return snapshot ? { ...rest, account: snapshot } : rest;
    });
  }, [isLoaded, snapshot]);

  // --- helpers (stable: they only read refs and state setters) -------------
  const token = useCallback(async (): Promise<string | null> => {
    try {
      return await live.current.getToken();
    } catch {
      return null;
    }
  }, []);

  const showError = useCallback((message: string, retry: () => void) => {
    run.current.retry = retry;
    setCloud({ kind: "error", email: run.current.email, message });
  }, []);

  /** Replaces this device's data with a backup and marks it as in step. */
  const applyDownload = useCallback((data: BackupData, updatedAt: number) => {
    const next = stateFromBackup(data, live.current.state);
    run.current.pushed = canonicalJson(backupData(next));
    live.current.setState(next);
    setCloud({ kind: "synced", email: run.current.email, updatedAt, saving: false });
  }, []);

  /** Saves this device's data as the backup. */
  const push = useCallback(
    async (okMessage?: string): Promise<boolean> => {
      const r = run.current;
      if (r.pushing) return false;
      r.pushing = true;
      const epoch = r.epoch;
      setCloud((c) => (c.kind === "synced" ? { ...c, saving: true } : c));
      const t = await token();
      if (epoch !== r.epoch) {
        r.pushing = false;
        return false;
      }
      if (!t) {
        r.pushing = false;
        showError(SIGN_IN_AGAIN, () => void push(okMessage));
        return false;
      }
      const sending = backupData(live.current.state);
      const sent = canonicalJson(sending);
      const res = await pushBackup(t, live.current.state);
      if (epoch !== r.epoch) {
        r.pushing = false;
        return false;
      }
      r.pushing = false;
      if (res.status === "ok") {
        r.pushed = sent;
        setCloud({ kind: "synced", email: r.email, updatedAt: res.backup.updatedAt, saving: false });
        if (okMessage) live.current.notify(okMessage);
        return true;
      }
      if (res.status === "unavailable") {
        setCloud({ kind: "off" });
        return false;
      }
      showError(res.status === "unauthorized" ? SIGN_IN_AGAIN : res.message, () => void push(okMessage));
      return false;
    },
    [showError, token],
  );

  /** Reads the backup and decides: import, upload, confirm, or nothing. */
  const start = useCallback(async () => {
    const r = run.current;
    const epoch = r.epoch;
    const email = r.email;
    window.clearTimeout(r.timer);
    r.pushed = "";
    setCloud({ kind: "checking", email });
    const t = await token();
    if (epoch !== r.epoch) return;
    if (!t) {
      showError(SIGN_IN_AGAIN, () => void start());
      return;
    }
    const res = await fetchBackup(t);
    if (epoch !== r.epoch) return;
    if (res.status === "unavailable") {
      setCloud({ kind: "off" });
      return;
    }
    if (res.status === "unauthorized") {
      showError(SIGN_IN_AGAIN, () => void start());
      return;
    }
    if (res.status === "error") {
      showError(res.message, () => void start());
      return;
    }
    const local = live.current.state;
    if (res.status === "none") {
      if (hasLocalData(local)) {
        await push("Backup is on — your data is saved under your email.");
      } else {
        setCloud({ kind: "synced", email, updatedAt: 0, saving: false });
      }
      return;
    }
    const backup = res.backup;
    const remote = canonicalJson(backup.data);
    if (!hasLocalData(local)) {
      // A new device: nothing saved here yet, so everything comes back at once.
      r.pushed = remote;
      applyDownload(backup.data, backup.updatedAt);
      live.current.notify("Welcome back — your data was restored from your backup.");
      return;
    }
    if (canonicalJson(backupData(local)) === remote) {
      r.pushed = remote;
      setCloud({ kind: "synced", email, updatedAt: backup.updatedAt, saving: false });
      return;
    }
    const load = await live.current.askConfirm({
      title: "Load your saved data?",
      body: `Your backup for ${email} was last saved ${backupTimeText(backup.updatedAt)}.`,
      detail:
        "Loading it replaces the profile and logs on this device with the backup. Choose Cancel to keep this device's data — you can then back it up over the saved copy.",
      confirmLabel: "Load saved data",
      cancelLabel: "Keep this device's data",
      destructive: true,
    });
    if (epoch !== r.epoch) return;
    if (load) {
      r.pushed = remote;
      applyDownload(backup.data, backup.updatedAt);
      live.current.notify("Your saved data was loaded.");
    } else {
      setCloud({ kind: "paused", email, updatedAt: backup.updatedAt });
    }
  }, [applyDownload, push, showError, token]);

  // --- start / stop with the Clerk session ---------------------------------
  const userId = isLoaded && isSignedIn && user ? user.id : "";
  const email = user?.primaryEmailAddress?.emailAddress?.trim().toLowerCase() ?? "";
  useEffect(() => {
    if (!isLoaded) return;
    const r = run.current;
    r.epoch += 1;
    window.clearTimeout(r.timer);
    if (!userId) {
      r.pushed = "";
      r.pushing = false;
      setCloud({ kind: "off" });
      return;
    }
    r.email = email;
    void start();
    return () => {
      r.epoch += 1;
      window.clearTimeout(r.timer);
    };
  }, [isLoaded, userId, email, start]);

  // --- push changes while in step (after a short pause) ---------------------
  const dataCanon = useMemo(() => canonicalJson(backupData(state)), [state]);
  const syncing = cloud.kind === "synced";
  const saving = cloud.kind === "synced" && cloud.saving;
  const cloudKey =
    cloud.kind === "synced"
      ? `synced:${cloud.updatedAt}:${cloud.saving}`
      : cloud.kind === "paused"
        ? `paused:${cloud.updatedAt}`
        : cloud.kind === "error"
          ? `error:${cloud.message}`
          : cloud.kind;
  useEffect(() => {
    if (!syncing || saving) return;
    const r = run.current;
    if (dataCanon === r.pushed) return;
    window.clearTimeout(r.timer);
    r.timer = window.setTimeout(() => void push(), 1200);
    return () => window.clearTimeout(r.timer);
  }, [dataCanon, syncing, saving, cloudKey, push]);

  // --- actions for the Profile card -----------------------------------------
  const backUpNow = useCallback(async () => {
    if (cloud.kind === "paused") {
      const ok = await live.current.askConfirm({
        title: "Back up this device's data?",
        body: `This overwrites the backup saved for ${cloud.email} (${backupTimeText(cloud.updatedAt)}).`,
        detail: "The profile and logs from this device replace it. The saved backup cannot be recovered afterwards.",
        confirmLabel: "Overwrite backup",
        destructive: true,
      });
      if (!ok) return;
    } else if (cloud.kind !== "synced") {
      return;
    }
    await push("Backed up under your email.");
  }, [cloud, push]);

  const loadSaved = useCallback(async () => {
    if (cloud.kind === "off" || cloud.kind === "checking") return;
    const when = cloud.kind === "error" ? "" : backupTimeText(cloud.updatedAt);
    const ok = await live.current.askConfirm({
      title: "Load your saved data?",
      body: `This replaces the profile and logs on this device with your backup${when ? ` from ${when}` : ""}.`,
      detail: "Anything logged on this device since the last backup is replaced. This cannot be undone.",
      confirmLabel: "Load saved data",
      destructive: true,
    });
    if (!ok) return;
    const r = run.current;
    const epoch = r.epoch;
    const t = await token();
    if (epoch !== r.epoch) return;
    if (!t) {
      showError(SIGN_IN_AGAIN, () => void loadSaved());
      return;
    }
    const res = await fetchBackup(t);
    if (epoch !== r.epoch) return;
    if (res.status === "ok") {
      r.pushed = canonicalJson(res.backup.data);
      applyDownload(res.backup.data, res.backup.updatedAt);
      live.current.notify("Your saved data was loaded.");
      return;
    }
    if (res.status === "none") {
      r.pushed = "";
      setCloud({ kind: "synced", email: r.email, updatedAt: 0, saving: false });
      live.current.notify("There is no saved backup for your email yet.");
      return;
    }
    if (res.status === "unavailable") {
      setCloud({ kind: "off" });
      return;
    }
    showError(res.status === "unauthorized" ? SIGN_IN_AGAIN : res.message, () => void loadSaved());
  }, [applyDownload, cloud, showError, token]);

  const retry = useCallback(() => {
    run.current.retry();
  }, []);

  const deleteBackup = useCallback(async (): Promise<boolean> => {
    const r = run.current;
    r.epoch += 1;
    window.clearTimeout(r.timer);
    const t = await token();
    const ok = t ? await deleteBackupFile(t) : false;
    r.pushed = "";
    setCloud({ kind: "off" });
    return ok;
  }, [token]);

  const value = useMemo<CloudAPI>(
    () => ({ state: cloud, backUpNow, loadSaved, retry, deleteBackup }),
    [cloud, backUpNow, loadSaved, retry, deleteBackup],
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}
