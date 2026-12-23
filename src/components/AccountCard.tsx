import { useEffect, useMemo, useState } from "react";
import { Check, LogOut, ShieldCheck } from "lucide-react";
import type { AuthAccount, AuthProvider } from "../types";
import {
  AuthError,
  type AuthConfig,
  appleReady,
  authConfig,
  googleReady,
  preloadAuth,
  signInWithProvider,
} from "../lib/auth";
import { useConfirm } from "../lib/confirm";

const PROVIDER_LABEL: Record<AuthProvider, string> = { google: "Google", apple: "Apple" };

/** The official-looking G and Apple marks, drawn inline so no image requests are needed. */
function ProviderMark({ provider }: { provider: AuthProvider }) {
  if (provider === "google") {
    return (
      <svg viewBox="0 0 48 48" width={18} height={18} aria-hidden="true">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width={17} height={17} fill="currentColor" aria-hidden="true">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

function initialsOf(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
  return letters || "?";
}

/**
 * Optional Google / Apple sign-in. The account is kept in this browser only:
 * it identifies who is using FORM and never uploads the profile or logs.
 */
export function AccountCard({
  account,
  onChange,
  notify,
  config: configOverride,
}: {
  account?: AuthAccount;
  onChange: (account: AuthAccount | null) => void;
  notify: (message: string, tone?: "good" | "warn") => void;
  /** Only for checks; the app reads the public VITE_ ids from the environment. */
  config?: AuthConfig;
}) {
  const askConfirm = useConfirm();
  const config = useMemo(() => configOverride ?? authConfig(), [configOverride]);
  const ready: Record<AuthProvider, boolean> = { google: googleReady(config), apple: appleReady(config) };
  const [busy, setBusy] = useState<AuthProvider | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    preloadAuth(config);
  }, [config]);

  const signIn = async (provider: AuthProvider) => {
    if (busy) return;
    setNote(null);
    setBusy(provider);
    try {
      const next = await signInWithProvider(provider, config);
      onChange(next);
      notify(`Signed in with ${PROVIDER_LABEL[provider]} as ${next.email}.`);
    } catch (error) {
      const message =
        error instanceof AuthError ? error.message : `${PROVIDER_LABEL[provider]} sign-in failed. Try again.`;
      const cancelled = error instanceof AuthError && error.code === "cancelled";
      setNote(message);
      if (!cancelled) notify(message, "warn");
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    if (!account) return;
    const ok = await askConfirm({
      title: `Sign out of ${PROVIDER_LABEL[account.provider]}?`,
      body: "FORM will forget this account on this browser.",
      detail: "Your profile and logs stay exactly as they are.",
      confirmLabel: "Sign out",
      destructive: true,
    });
    if (!ok) return;
    onChange(null);
    setNote(null);
    notify("Signed out.");
  };

  return (
    <section className="panel account-card" aria-labelledby="account-title">
      <div className="section-head">
        <div>
          <p className="kicker">Account</p>
          <h2 id="account-title">Sign in</h2>
        </div>
        <ShieldCheck size={18} aria-hidden="true" />
      </div>

      {account ? (
        <div className="account-card__signed">
          <div className="account-card__who">
            {account.picture ? (
              <img
                className="account-card__avatar"
                src={account.picture}
                alt=""
                width={44}
                height={44}
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="account-card__avatar account-card__avatar--initials" aria-hidden="true">
                {initialsOf(account.name, account.email)}
              </span>
            )}
            <div className="account-card__copy">
              <strong>{account.name || account.email}</strong>
              <span>{account.email}</span>
              <small>
                <Check size={12} aria-hidden="true" /> Signed in with {PROVIDER_LABEL[account.provider]}
              </small>
            </div>
          </div>
          <button type="button" className="btn btn--ghost btn--block" onClick={() => void signOut()}>
            <LogOut size={15} aria-hidden="true" /> Sign out
          </button>
        </div>
      ) : (
        <>
          <p className="account-card__hint">
            Optional. Signing in only tells FORM who you are on this screen — your profile and logs stay in this
            browser.
          </p>
          <div className="account-card__buttons">
            <button
              type="button"
              className="btn btn--oauth btn--oauth-google"
              onClick={() => void signIn("google")}
              disabled={busy !== null || !ready.google}
              title={ready.google ? undefined : "Google sign-in is not configured for this site yet"}
            >
              {busy === "google" ? (
                <span className="account-card__spinner" aria-hidden="true" />
              ) : (
                <ProviderMark provider="google" />
              )}
              <span>{busy === "google" ? "Opening Google…" : "Sign in with Google"}</span>
            </button>
            <button
              type="button"
              className="btn btn--oauth btn--oauth-apple"
              onClick={() => void signIn("apple")}
              disabled={busy !== null || !ready.apple}
              title={ready.apple ? undefined : "Apple sign-in is not configured for this site yet"}
            >
              {busy === "apple" ? (
                <span className="account-card__spinner account-card__spinner--light" aria-hidden="true" />
              ) : (
                <ProviderMark provider="apple" />
              )}
              <span>{busy === "apple" ? "Opening Apple…" : "Sign in with Apple"}</span>
            </button>
          </div>
          {(!ready.google || !ready.apple) && (
            <p className="account-card__setup">
              {!ready.google && !ready.apple
                ? "Sign-in switches on once the Google client ID and Apple service ID are configured for this site."
                : !ready.google
                  ? "Google sign-in switches on once its client ID is configured for this site."
                  : "Apple sign-in switches on once its service ID is configured for this site."}
            </p>
          )}
        </>
      )}

      {note && (
        <p className="account-card__note" role="status">
          {note}
        </p>
      )}
    </section>
  );
}
