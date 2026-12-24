import { useState } from "react";
import { Check, LogIn, LogOut, ShieldCheck } from "lucide-react";
import { SignInButton, useClerk, useUser } from "@clerk/react";
import { clerkPublishableKey, isClerkPublishableKey, profileUrl } from "../lib/clerk";
import { useConfirm } from "../lib/confirm";

type Notify = (message: string, tone?: "good" | "warn") => void;

const PROVIDER_LABEL: Record<string, string> = { google: "Google", apple: "Apple" };

function initialsOf(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

/** "Signed in with Google" when the Clerk user came in through a social provider. */
function signedInLabel(providers: string[]): string {
  const known = providers.map((p) => PROVIDER_LABEL[p]).find(Boolean);
  return known ? `Signed in with ${known}` : "Signed in with Clerk";
}

const HINT =
  "Optional. Signing in only tells FORM who you are on this screen — your profile and logs stay in this browser.";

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
        Sign-in switches on once a Clerk publishable key is set for this site. It then opens Clerk&rsquo;s secure sign-in
        window with Google or Apple — whichever is enabled for the app.
      </p>
    </>
  );
}

/**
 * Signed-in state comes from Clerk's session, never from FORM's saved data,
 * so FORM does not keep a second copy of who is signed in.
 */
function ClerkBody({ notify }: { notify: Notify }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const askConfirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!isLoaded) {
    return (
      <p className="account-card__hint" role="status">
        Checking your sign-in…
      </p>
    );
  }

  if (!isSignedIn || !user) {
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
          Opens Clerk&rsquo;s secure sign-in window. Continue with Google or Apple — whichever is enabled for this app.
        </p>
        {note && (
          <p className="account-card__note" role="status">
            {note}
          </p>
        )}
      </>
    );
  }

  const email = user.primaryEmailAddress?.emailAddress ?? "";
  const name = user.fullName?.trim() || user.username?.trim() || email || "Signed in";
  const label = signedInLabel(user.externalAccounts.map((account) => account.provider));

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
    setBusy(true);
    try {
      // Sends the browser back to Profile once Clerk has ended the session.
      await signOut({ redirectUrl: profileUrl() });
    } catch {
      setBusy(false);
      const message = "Could not sign out. Check your connection and try again.";
      setNote(message);
      notify(message, "warn");
    }
  };

  return (
    <>
      <div className="account-card__signed">
        <div className="account-card__who">
          {user.imageUrl ? (
            <img
              className="account-card__avatar"
              src={user.imageUrl}
              alt=""
              width={44}
              height={44}
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="account-card__avatar account-card__avatar--initials" aria-hidden="true">
              {initialsOf(name, email)}
            </span>
          )}
          <div className="account-card__copy">
            <strong>{name}</strong>
            {email && <span>{email}</span>}
            <small>
              <Check size={12} aria-hidden="true" /> {label}
            </small>
          </div>
        </div>
        <button type="button" className="btn btn--ghost btn--block" onClick={() => void onSignOut()} disabled={busy}>
          <LogOut size={15} aria-hidden="true" /> {busy ? "Signing out…" : "Sign out"}
        </button>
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
 * Optional Clerk sign-in. The session belongs to Clerk and the account card
 * shows who is signed in; profile and logs still live only in this browser.
 */
export function AccountCard({
  notify,
  publishableKey,
}: {
  notify: Notify;
  /** Only for checks: `null` forces the unconfigured card; otherwise the env key is used. */
  publishableKey?: string | null;
}) {
  const key = publishableKey === undefined ? clerkPublishableKey() : (publishableKey ?? "").trim();
  return (
    <section className="panel account-card" aria-labelledby="account-title">
      <CardHead />
      {isClerkPublishableKey(key) ? <ClerkBody notify={notify} /> : <IdleBody />}
    </section>
  );
}
