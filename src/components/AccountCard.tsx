import { useEffect, useState } from "react";
import { Check, LogIn, LogOut, ShieldCheck, Trash2, UserCog } from "lucide-react";
import { SignInButton, useClerk, useSession, useUser } from "@clerk/react";
import type { Profile, SignInMethod, SyncedAccount } from "../types";
import {
  SOCIAL_PROVIDERS,
  accountProfileMeta,
  accountProfilePatch,
  buildAccountSnapshot,
  clerkPublishableKey,
  isClerkPublishableKey,
  profileUrl,
  type AccountProfile,
} from "../lib/clerk";
import { ACTIVITY, GOALS } from "../lib/calc";
import { useConfirm } from "../lib/confirm";
import { useCloud } from "../lib/cloud";

type Notify = (message: string, tone?: "good" | "warn") => void;

const METHOD_LABEL: Record<SignInMethod, string> = {
  google: "Google",
  apple: "Apple",
  microsoft: "Microsoft",
  email: "Email address",
  phone: "Phone number",
  username: "Username",
  other: "Clerk",
};

function initialsOf(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

/** "Signed in with Google" for social sign-ins, otherwise Clerk's own sign-in. */
function signedInLabel(account: SyncedAccount): string {
  const social = SOCIAL_PROVIDERS.find((s) => account.methods.includes(s.method));
  return social ? `Signed in with ${social.label}` : "Signed in via Clerk";
}

function dateText(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

const HINT =
  "Optional. Signing in backs up your profile and logs under your email, so they come back when you sign in on a new device.";

const METHODS_COPY = "Google, Apple, Microsoft, email, phone number or username";

function CardHead() {
  return (
    <div className="section-head">
      <div>
        <p className="kicker">Account</p>
        <h2 id="account-title">Sign in</h2>
      </div>
      <ShieldCheck size={18} aria-hidden="true" />
    </div>
  );
}

/** Signed out and no publishable key: the button is shown but switched off. */
function IdleBody() {
  return (
    <>
      <p className="account-card__hint">{HINT}</p>
      <div className="account-card__buttons">
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled
          title="Sign-in is not configured for this site yet"
        >
          <LogIn size={16} aria-hidden="true" /> Sign in
        </button>
      </div>
      <p className="account-card__setup">
        Sign-in switches on once a Clerk publishable key is set for this site. It then opens Clerk&rsquo;s secure window
        to sign in or sign up with {METHODS_COPY} — whichever are enabled for the app.
      </p>
    </>
  );
}

/**
 * Signed-in state comes from Clerk's session. The card mirrors the user and
 * session into FORM's saved state through `onSync` so the site remembers who
 * is signed in; Clerk stays the source of truth.
 */
const GENDER_LABEL: Record<Profile["sex"], string> = { female: "Female", male: "Male" };

function ClerkBody({
  notify,
  account,
  onSync,
  profile,
}: {
  notify: Notify;
  account?: SyncedAccount;
  onSync?: (account: SyncedAccount | null) => void;
  profile?: Profile | null;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { session } = useSession();
  const { signOut, openUserProfile } = useClerk();
  const askConfirm = useConfirm();
  const cloud = useCloud();
  const [busy, setBusy] = useState<"signout" | "delete" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [profileSync, setProfileSync] = useState<"idle" | "saving" | "synced" | "error">("idle");
  const [profileAttempt, setProfileAttempt] = useState(0);

  const snapshot = isLoaded && isSignedIn && user ? buildAccountSnapshot(user, session ?? null, account) : null;
  const profileMeta = profile ? accountProfileMeta(profile) : null;
  const profileKey = profileMeta ? JSON.stringify(profileMeta) : "";
  // Nothing to mirror outside a signed-in session with a profile; when the account
  // already matches the profile it is in step whatever the last save did.
  const mirrorMeta = isLoaded && isSignedIn && user && profileKey ? (JSON.parse(profileKey) as AccountProfile) : null;
  const pendingPatch = mirrorMeta && user ? accountProfilePatch(user, mirrorMeta) : null;
  const profileState = !mirrorMeta ? "idle" : pendingPatch ? profileSync : "synced";

  useEffect(() => {
    // Wait until Clerk has loaded, otherwise a slow start would look like a sign-out.
    // `onSync` ignores snapshots that match the saved account, so this settles in one pass.
    if (!isLoaded) return;
    onSync?.(snapshot);
  }, [isLoaded, snapshot, onSync]);

  // Mirror the FORM profile onto the signed-in account: first / last name on the
  // Clerk user, the rest under unsafeMetadata.formProfile. A short pause turns a
  // burst of profile edits into one update; a failure is shown with a retry.
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user || !profileKey) return;
    const patch = accountProfilePatch(user, JSON.parse(profileKey) as AccountProfile);
    if (!patch) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setProfileSync("saving");
      void user
        .update(patch)
        .then(() => {
          if (!cancelled) setProfileSync("synced");
        })
        .catch(() => {
          if (!cancelled) setProfileSync("error");
        });
    }, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLoaded, isSignedIn, user, profileKey, profileAttempt]);

  if (!isLoaded) {
    return (
      <p className="account-card__hint" role="status">
        Checking your sign-in…
      </p>
    );
  }

  if (!snapshot) {
    return (
      <>
        <p className="account-card__hint">{HINT}</p>
        <div className="account-card__buttons">
          <SignInButton mode="modal" fallbackRedirectUrl={profileUrl()} signUpFallbackRedirectUrl={profileUrl()}>
            <button type="button" className="btn btn--primary btn--block">
              <LogIn size={16} aria-hidden="true" /> Sign in
            </button>
          </SignInButton>
        </div>
        <p className="account-card__setup">
          Opens Clerk&rsquo;s secure window to sign in or sign up with {METHODS_COPY} — whichever are enabled for this
          app.
        </p>
        {note && (
          <p className="account-card__note" role="status">
            {note}
          </p>
        )}
      </>
    );
  }

  const handle = snapshot.username ? `@${snapshot.username}` : "";
  const title = snapshot.name || handle || snapshot.email || snapshot.phone || "Signed in";
  const secondary = snapshot.email || snapshot.phone || handle;
  const rows: [string, string][] = [];
  if (handle && secondary !== handle) rows.push(["Username", handle]);
  if (snapshot.email && secondary !== snapshot.email) rows.push(["Email", snapshot.email]);
  if (snapshot.phone && secondary !== snapshot.phone) rows.push(["Phone", snapshot.phone]);
  rows.push(["Methods", snapshot.methods.map((m) => METHOD_LABEL[m]).join(" · ")]);
  if (snapshot.session && snapshot.session.expireAt > 0) {
    const status = snapshot.session.status.charAt(0).toUpperCase() + snapshot.session.status.slice(1);
    rows.push(["Session", `${status} until ${dateText(snapshot.session.expireAt)}`]);
  }

  const onSignOut = async () => {
    if (busy) return;
    const ok = await askConfirm({
      title: "Sign out?",
      body: "FORM will forget this sign-in on this browser.",
      detail: "Your profile and logs stay exactly as they are.",
      confirmLabel: "Sign out",
      destructive: true,
    });
    if (!ok) return;
    setNote(null);
    setBusy("signout");
    try {
      // Sends the browser back to Profile once Clerk has ended the session.
      await signOut({ redirectUrl: profileUrl() });
    } catch {
      setBusy(null);
      const message = "Could not sign out. Check your connection and try again.";
      setNote(message);
      notify(message, "warn");
    }
  };

  /** Deletes the Clerk account and its email backup. Profile and logs on this device are left alone. */
  const onDelete = async () => {
    if (busy || !user) return;
    const ok = await askConfirm({
      title: "Delete your account?",
      body: "This permanently deletes your Clerk account — username, email, phone number and password — and the backup saved under your email.",
      detail: "It cannot be undone. Your profile and logs on this device stay exactly as they are.",
      confirmLabel: "Delete account",
      destructive: true,
    });
    if (!ok) return;
    setNote(null);
    setBusy("delete");
    try {
      // The backup needs the session, so it goes first; a failed delete never blocks the account delete.
      await cloud.deleteBackup().catch(() => false);
      await user.delete();
      onSync?.(null);
      notify("Your account was deleted.");
    } catch {
      setBusy(null);
      const message = "Could not delete the account. Try again, or use Manage account to delete it.";
      setNote(message);
      notify(message, "warn");
    }
  };

  return (
    <>
      <div className="account-card__signed">
        <div className="account-card__who">
          {snapshot.picture ? (
            <img
              className="account-card__avatar"
              src={snapshot.picture}
              alt=""
              width={44}
              height={44}
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="account-card__avatar account-card__avatar--initials" aria-hidden="true">
              {initialsOf(snapshot.name, snapshot.email || snapshot.username || snapshot.phone || "")}
            </span>
          )}
          <div className="account-card__copy">
            <strong>{title}</strong>
            {secondary && secondary !== title && <span>{secondary}</span>}
            <small>
              <Check size={12} aria-hidden="true" /> {signedInLabel(snapshot)}
            </small>
          </div>
        </div>
        <dl className="account-card__meta">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="account-card__setup">
          Synced from Clerk and saved with your data in this browser. Clearing browser data signs you out here.
        </p>
        {profileMeta && (
          <div className="account-profile">
            <div className="account-profile__head">
              <p className="kicker">On your account</p>
              <h3>Profile synced to your sign-in</h3>
            </div>
            <dl className="account-profile__rows">
              <div>
                <dt>First name</dt>
                <dd>{profileMeta.firstName}</dd>
              </div>
              <div>
                <dt>Middle name</dt>
                <dd>{profileMeta.middleName || "—"}</dd>
              </div>
              <div>
                <dt>Last name</dt>
                <dd>{profileMeta.lastName || "—"}</dd>
              </div>
              <div>
                <dt>Date of birth</dt>
                <dd>{profileMeta.birthDate}</dd>
              </div>
              <div>
                <dt>Gender</dt>
                <dd>{GENDER_LABEL[profileMeta.gender]}</dd>
              </div>
              <div>
                <dt>Measurements</dt>
                <dd>
                  {profileMeta.heightCm} cm · {profileMeta.weightKg} kg
                </dd>
              </div>
              <div>
                <dt>Units</dt>
                <dd>{profileMeta.units === "metric" ? "Metric (kg, cm)" : "Imperial (lb, ft/in)"}</dd>
              </div>
              <div>
                <dt>Activity</dt>
                <dd>{ACTIVITY[profileMeta.activity].label}</dd>
              </div>
              <div>
                <dt>Goal</dt>
                <dd>{GOALS[profileMeta.goal].label}</dd>
              </div>
            </dl>
            <p className={`account-profile__status ${profileState === "error" ? "is-error" : ""}`} role="status">
              {profileState === "saving" && "Saving your profile to your account…"}
              {profileState === "synced" && (
                <>
                  <Check size={12} aria-hidden="true" /> In step with your profile — it follows your sign-in.
                </>
              )}
              {profileState === "error" && (
                <>
                  Could not save your profile to your account. Check your connection.
                  <button
                    type="button"
                    className="account-profile__retry"
                    onClick={() => setProfileAttempt((n) => n + 1)}
                  >
                    Try again
                  </button>
                </>
              )}
              {profileState === "idle" && "Your profile is saved on your account with your sign-in."}
            </p>
            <p className="account-card__setup">
              First and last name update the name on your Clerk account. Date of birth, gender, measurements,
              activity and goal are kept in your account&rsquo;s profile metadata. Your session and food history
              is backed up under your email.
            </p>
          </div>
        )}
        <div className="account-card__actions">
          <button
            type="button"
            className="btn btn--ghost btn--block"
            onClick={() => openUserProfile()}
            disabled={busy !== null}
          >
            <UserCog size={15} aria-hidden="true" /> Manage account
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--block account-card__danger"
            onClick={() => void onDelete()}
            disabled={busy !== null}
          >
            <Trash2 size={15} aria-hidden="true" /> {busy === "delete" ? "Deleting…" : "Delete account"}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--block"
            onClick={() => void onSignOut()}
            disabled={busy !== null}
          >
            <LogOut size={15} aria-hidden="true" /> {busy === "signout" ? "Signing out…" : "Sign out"}
          </button>
        </div>
        <p className="account-card__setup">
          Manage account opens Clerk&rsquo;s window to change your email, username (user ID), phone number or password. If
          you change your email, backups continue under the new address.
        </p>
      </div>
      {note && (
        <p className="account-card__note" role="status">
          {note}
        </p>
      )}
    </>
  );
}

/**
 * Optional Clerk sign-in: Google, Apple, Microsoft, email, phone number and
 * username, whichever are enabled on the Clerk application. The card mirrors
 * the signed-in user and session into FORM's saved state; profile and logs
 * still live only in this browser.
 */
export function AccountCard({
  notify,
  account,
  onSync,
  profile,
  publishableKey,
}: {
  notify: Notify;
  /** The account snapshot currently saved in FORM's state. */
  account?: SyncedAccount;
  /** Writes (or clears) the snapshot in FORM's state. */
  onSync?: (account: SyncedAccount | null) => void;
  /** The FORM profile to mirror onto the signed-in Clerk account. */
  profile?: Profile | null;
  /** Only for checks: `null` forces the unconfigured card; otherwise the env key is used. */
  publishableKey?: string | null;
}) {
  const key = publishableKey === undefined ? clerkPublishableKey() : (publishableKey ?? "").trim();
  return (
    <section className="panel account-card" aria-labelledby="account-title">
      <CardHead />
      {isClerkPublishableKey(key) ? (
        <ClerkBody notify={notify} account={account} onSync={onSync} profile={profile} />
      ) : (
        <IdleBody />
      )}
    </section>
  );
}
