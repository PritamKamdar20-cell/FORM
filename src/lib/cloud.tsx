import { createContext, useContext } from "react";

/**
 * Backup status shown on Profile and the onboarding screen. The state is
 * produced by `CloudBridge`, which only exists when Clerk is configured and
 * signed in; without it consumers see `{ kind: "off" }` and render nothing.
 */
export type CloudState =
  | { kind: "off" }
  /** Signed in; reading the backup to decide what to do. */
  | { kind: "checking"; email: string }
  /** This device and the backup match; changes are pushed automatically. */
  | { kind: "synced"; email: string; updatedAt: number; saving: boolean }
  /** A backup exists, this device holds different data and the user kept it. */
  | { kind: "paused"; email: string; updatedAt: number }
  | { kind: "error"; email: string; message: string };

export type CloudAPI = {
  state: CloudState;
  /** Replace the saved backup with this device's data (asks first when it would overwrite). */
  backUpNow: () => Promise<void>;
  /** Replace this device's data with the saved backup (asks first). */
  loadSaved: () => Promise<void>;
  /** Try the failed step again. */
  retry: () => void;
  /** Deletes the saved backup (used when the Clerk account is deleted). Never throws. */
  deleteBackup: () => Promise<boolean>;
};

export const CLOUD_OFF: CloudAPI = {
  state: { kind: "off" },
  backUpNow: async () => {},
  loadSaved: async () => {},
  retry: () => {},
  deleteBackup: async () => false,
};

export const CloudContext = createContext<CloudAPI>(CLOUD_OFF);

/** Backup status and actions; `{ kind: "off" }` when there is no backup Worker or no sign-in. */
export function useCloud(): CloudAPI {
  return useContext(CloudContext);
}
