import { Check, CloudUpload, RefreshCw } from "lucide-react";
import { backupTimeText } from "../lib/backup";
import { useCloud } from "../lib/cloud";

/**
 * Backup status card on Profile. Renders nothing unless Clerk is configured
 * and someone is signed in, so the signed-out and no-backend experience is
 * unchanged.
 */
export function CloudCard() {
  const { state, backUpNow, loadSaved, retry } = useCloud();
  if (state.kind === "off") return null;

  return (
    <section className="panel cloud-card" aria-labelledby="cloud-title">
      <div className="section-head">
        <div>
          <p className="kicker">Backup</p>
          <h2 id="cloud-title">Saved with your email</h2>
        </div>
        <CloudUpload size={18} aria-hidden="true" />
      </div>

      {state.kind === "checking" && (
        <p className="account-card__hint" role="status">
          Checking your backup…
        </p>
      )}

      {state.kind === "synced" && (
        <>
          <p className="cloud-card__line" role="status">
            <Check size={14} aria-hidden="true" />
            {state.saving ? "Saving…" : state.updatedAt ? "Backed up" : "Backup is on"}
          </p>
          <p className="cloud-card__note">
            {state.updatedAt ? `Last saved ${backupTimeText(state.updatedAt)} under ` : "Saved under "}
            <strong>{state.email}</strong>. Signing in on another device brings your profile and logs back; changes here
            are saved automatically.
          </p>
        </>
      )}

      {state.kind === "paused" && (
        <>
          <p className="cloud-card__line cloud-card__line--warn">This device has different data from your backup.</p>
          <p className="cloud-card__note">
            The backup for <strong>{state.email}</strong> was saved {backupTimeText(state.updatedAt)}. Load it to replace
            what is on this device, or back up this device over it.
          </p>
          <div className="cloud-card__actions">
            <button type="button" className="btn btn--primary btn--block" onClick={() => void backUpNow()}>
              Back up this device
            </button>
            <button type="button" className="btn btn--ghost btn--block" onClick={() => void loadSaved()}>
              Load saved data
            </button>
          </div>
        </>
      )}

      {state.kind === "error" && (
        <>
          <p className="cloud-card__line cloud-card__line--warn" role="alert">
            {state.message}
          </p>
          <div className="cloud-card__actions">
            <button type="button" className="btn btn--ghost btn--block" onClick={retry}>
              <RefreshCw size={15} aria-hidden="true" /> Try again
            </button>
          </div>
        </>
      )}
    </section>
  );
}
