import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { isPreviewHost } from "../lib/ai";
import { useAccount, type IdentityInput, type VerificationReceipt } from "../lib/account";
import { useConfirm } from "../lib/confirm";
import { SuccessBurst } from "./SuccessBurst";
import { Modal } from "./ui";

function when(ts: number): string {
  if (!ts) return "waiting for first save";
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)} h ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function maskTarget(receipt: VerificationReceipt): string {
  if (receipt.channel === "phone") {
    const digits = receipt.target.replace(/\D/g, "");
    return `+${digits.slice(0, 2)} ••••• ${digits.slice(-3)}`;
  }
  const [name, domain] = receipt.target.split("@");
  return `${name.slice(0, 2)}•••@${domain}`;
}

export function AccountPanel({ profileName }: { profileName: string }) {
  const account = useAccount();
  const confirm = useConfirm();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [channel, setChannel] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [code, setCode] = useState("");
  const [receipt, setReceipt] = useState<VerificationReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  /** Seconds before another code may be requested, so a real inbox/SMS is not flooded. */
  const [cooldown, setCooldown] = useState(0);
  /** Which channels this deployment can really deliver codes on (from /api/health). */
  const [delivery, setDelivery] = useState<{ email: boolean; phone: boolean } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePw, setDeletePw] = useState("");
  const [deleteName, setDeleteName] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  // Codes only leave by email or SMS. If this deployment has no provider for
  // the chosen channel, say so up front instead of failing after the form.
  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { delivery?: { email: boolean; phone: boolean } } | null) => {
        if (alive && data?.delivery) setDelivery(data.delivery);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const identity: IdentityInput = channel === "email" ? { email } : { phone };
  const identityLabel = channel === "email" ? email.trim() : phone.trim();
  const needsConfirm = mode === "up";
  const mismatch = needsConfirm && confirmPw.length > 0 && password !== confirmPw;
  const formReady =
    identityLabel.length > 0 && password.length >= 8 && (!needsConfirm || (confirmPw.length >= 8 && password === confirmPw));
  /** Creating an account needs a way to send the code; signing in does not. */
  const channelBlocked = mode === "up" && delivery !== null && !delivery[channel];
  // Why the button is off, in plain words. The workspace preview never receives
  // server secrets, so there is no point asking people to retry there: sending
  // is switched on by publishing with the mail/SMS keys saved in Project Secrets.
  const preview = isPreviewHost();
  const channelWord = channel === "email" ? "email" : "SMS";
  const blockedTitle = preview
    ? `${channelWord === "email" ? "Email" : "SMS"} codes are switched on when you publish.`
    : `${channelWord === "email" ? "Email" : "SMS"} sign-up is not switched on for this site yet.`;
  const blockedNote = preview
    ? `This workspace preview cannot send email or SMS. Sign-up opens on your published site once the mail (Resend) and SMS (SMS Gateway for Android) keys are saved in Project Secrets.`
    : `Codes are sent by email and SMS only. Add the mail (Resend) and SMS (SMS Gateway for Android) keys to this project, then reload.`;

  const reset = () => {
    setReceipt(null);
    setCode("");
    setPassword("");
    setConfirmPw("");
    setFormError(null);
    setCooldown(0);
  };

  const closeDelete = () => {
    if (deleting) return;
    setDeleteOpen(false);
    setDeletePw("");
    setDeleteName("");
    setDeleteError(null);
  };

  const deleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleting) return;
    if (!deletePw || !deleteName.trim()) {
      setDeleteError("Enter your password and your name to delete the account.");
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await account.deleteAccount(deletePw, deleteName.trim());
      setDeleting(false);
      closeDelete();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete the account. Try again.");
      setDeleting(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (mode === "up" && password !== confirmPw) {
      setFormError("Those passwords do not match. Type the same password in both boxes.");
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (mode === "up") {
        const next = await account.signUp(identity, password);
        setReceipt(next);
        setCode("");
        setCooldown(30);
      } else {
        const needs = await account.signIn(identity, password);
        if (needs) {
          setReceipt(needs);
          setCode("");
          setCooldown(30);
        } else {
          reset();
        }
      }
      setPassword("");
      setConfirmPw("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || code.replace(/\s/g, "").length !== 6) return;
    setBusy(true);
    setFormError(null);
    try {
      await account.verify(code, identity);
      setReceipt(null);
      setCode("");
      setCooldown(0);
      setDone(true);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "That code did not work.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      setReceipt(await account.resend(identity));
      setCode("");
      setCooldown(30);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not send a new code.");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    const ok = await confirm({
      title: "Sign out of this account?",
      body: "Your saved log stays in the account and on this device. You can sign back in any time.",
      confirmLabel: "Sign out",
    });
    if (ok) await account.signOut();
  };

  const who = account.user?.email ?? account.user?.phone ?? "";

  return (
    <section className="panel account-card" id="account">
      <div className="section-head">
        <div>
          <p className="kicker">Account</p>
          <h2>{account.user ? "Signed in" : receipt ? "Verify it's you" : "Save your history"}</h2>
        </div>
        {account.user ? <ShieldCheck size={18} /> : <Users size={18} />}
      </div>

      {account.user ? (
        <>
          <div className="account-who">
            <span className="account-who__avatar" aria-hidden="true">
              {who[0]?.toUpperCase() ?? "?"}
            </span>
            <div>
              <strong>{who}</strong>
              {account.user.verified && (
                <span className="account-verified">
                  <BadgeCheck size={12} /> Verified {account.user.phone ? "phone" : "email"}
                </span>
              )}
              <span className={`account-sync is-${account.sync}`}>
                {account.sync === "syncing" ? (
                  <><Loader2 size={12} className="spin" /> Saving to your account…</>
                ) : account.sync === "error" ? (
                  <><CloudOff size={12} /> Not synced — {account.error ?? "check your connection"}</>
                ) : (
                  <>Synced {when(account.syncAt)} · food, water, training, chat and settings</>
                )}
              </span>
            </div>
          </div>
          <div className="account-actions">
            <button type="button" className="btn btn--ghost" onClick={() => void account.syncNow()} disabled={account.sync === "syncing"}>
              <RefreshCw size={15} /> Sync now
            </button>
            <button type="button" className="btn btn--danger-ghost" onClick={() => void leave()}>
              <LogOut size={15} /> Sign out
            </button>
            <button type="button" className="btn btn--danger-ghost" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={15} /> Delete account
            </button>
          </div>
          <p className="account-note">
            Signing in on another device loads this log. The password is stored only as a slow hash on the server;
            changing your profile or targets here saves to the account automatically.
          </p>
        </>
      ) : receipt ? (
        <>
          <p className="account-lead">
            We sent a 6-digit code to <strong>{maskTarget(receipt)}</strong>. Enter it to save your log to this
            account. It expires in {Math.round(receipt.expiresIn / 60)} minutes.
          </p>
          <form className="account-form" onSubmit={verify}>
            <label className="field">
              <span>Verification code</span>
              <input
                className="account-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                maxLength={6}
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, "").slice(0, 6)); setFormError(null); }}
                placeholder="123456"
                aria-label="6-digit verification code"
              />
            </label>
            {(formError || account.error) && <p className="account-error" role="alert">{formError ?? account.error}</p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={busy || code.length !== 6}>
              {busy ? <Loader2 size={16} className="spin" /> : <BadgeCheck size={16} />}
              {busy ? "Checking…" : "Verify & save my log"}
            </button>
          </form>
          <div className="account-actions">
            <button type="button" className="btn btn--ghost" onClick={() => void resend()} disabled={busy || cooldown > 0}>
              <RefreshCw size={15} /> {cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => { reset(); }} disabled={busy}>
              <ArrowLeft size={15} /> Change details
            </button>
          </div>
          <p className="account-note">
            The code is tied to this sign-up and can be used once. Your log is only written to the account after the
            code is accepted.
          </p>
        </>
      ) : (
        <>
          <p className="account-lead">
            Sign in so your meals, water, sessions, chat and profile settings are kept with your email or phone number
            instead of only in this browser.
          </p>
          <div className="account-tabs">
            <button type="button" className={mode === "in" ? "is-active" : ""} onClick={() => { setMode("in"); setConfirmPw(""); setFormError(null); }}>
              <LogIn size={14} /> Sign in
            </button>
            <button type="button" className={mode === "up" ? "is-active" : ""} onClick={() => { setMode("up"); setConfirmPw(""); setFormError(null); }}>
              <UserPlus size={14} /> Create account
            </button>
          </div>
          <div className="account-channel" role="group" aria-label="Sign up with">
            <button
              type="button"
              className={channel === "email" ? "is-active" : ""}
              aria-pressed={channel === "email"}
              onClick={() => { setChannel("email"); setFormError(null); }}
            >
              <Mail size={13} /> Email
            </button>
            <button
              type="button"
              className={channel === "phone" ? "is-active" : ""}
              aria-pressed={channel === "phone"}
              onClick={() => { setChannel("phone"); setFormError(null); }}
            >
              <Phone size={13} /> Phone
            </button>
          </div>
          <form className="account-form" onSubmit={submit}>
            {mode === "up" && delivery !== null && (
              <p className={`account-delivery${delivery[channel] ? " is-ready" : " is-blocked"}`} role="status">
                {delivery[channel] ? (
                  <>
                    We will send your 6-digit code by {channel === "email" ? "email" : "SMS"}. Enter it on the next step to
                    verify your {channel === "email" ? "address" : "number"}.
                  </>
                ) : (
                  <>
                    <strong>{blockedTitle}</strong> {blockedNote}
                  </>
                )}
              </p>
            )}
            {channel === "email" ? (
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setFormError(null); }}
                  placeholder="you@example.com"
                />
              </label>
            ) : (
              <label className="field">
                <span>Phone number</span>
                <input
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setFormError(null); }}
                  placeholder="+91 98765 43210"
                />
              </label>
            )}
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                name="password"
                autoComplete={mode === "up" ? "new-password" : "current-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setFormError(null); }}
                placeholder={mode === "up" ? "At least 8 characters" : "Your password"}
              />
            </label>
            {mode === "up" && (
              <label className="field">
                <span>Confirm password</span>
                <input
                  type="password"
                  name="confirm-password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPw}
                  onChange={(e) => { setConfirmPw(e.target.value); setFormError(null); }}
                  placeholder="Type your password again"
                  aria-invalid={mismatch}
                  aria-describedby={mismatch ? "account-pw-mismatch" : undefined}
                />
                {mismatch && (
                  <small className="account-hint is-error" id="account-pw-mismatch">
                    Those passwords do not match yet.
                  </small>
                )}
              </label>
            )}
            {(formError || account.error) && <p className="account-error" role="alert">{formError ?? account.error}</p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={busy || !formReady || channelBlocked}>
              {busy ? <Loader2 size={16} className="spin" /> : mode === "up" ? <UserPlus size={16} /> : <LogIn size={16} />}
              {busy ? "Working…" : mode === "up" ? "Create account" : "Sign in"}
            </button>
          </form>
          <p className="account-note">
            {mode === "up"
              ? `New accounts are verified with a 6-digit code sent to your ${channel === "email" ? "email address" : "phone"}. The code expires after 10 minutes.`
              : "Sign in with the email or phone number you signed up with. Unverified accounts are asked for a code first."}
          </p>
        </>
      )}

      <Modal
        open={deleteOpen}
        onClose={closeDelete}
        title="Delete this account?"
        description="This permanently deletes your account and the log saved with it. This cannot be undone."
      >
        <form className="account-delete" onSubmit={deleteAccount} noValidate>
          <p className="account-delete__note">
            Your meals, water, training, chat and settings saved to this account will be erased. The log on this device
            is kept. To confirm, enter your password and type your name.
          </p>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              name="delete-password"
              autoComplete="current-password"
              value={deletePw}
              onChange={(e) => { setDeletePw(e.target.value); setDeleteError(null); }}
              placeholder="Your password"
              autoFocus
            />
          </label>
          <label className="field">
            <span>Type your name to confirm</span>
            <input
              type="text"
              name="delete-name"
              autoComplete="off"
              value={deleteName}
              onChange={(e) => { setDeleteName(e.target.value); setDeleteError(null); }}
              placeholder={profileName ? `Your profile name (${profileName})` : "Your profile name"}
              aria-describedby="account-delete-name-hint"
            />
            <small className="account-hint" id="account-delete-name-hint">
              {profileName ? `Use the name on your profile: ${profileName}` : "Use the name on your profile."}
            </small>
          </label>
          {deleteError && <p className="account-error" role="alert">{deleteError}</p>}
          <div className="account-delete__actions">
            <button type="button" className="btn btn--ghost" onClick={closeDelete} disabled={deleting}>
              Keep my account
            </button>
            <button type="submit" className="btn btn--danger" disabled={deleting || !deletePw || !deleteName.trim()}>
              {deleting ? <Loader2 size={16} className="spin" /> : <Trash2 size={16} />}
              {deleting ? "Deleting…" : "Delete account"}
            </button>
          </div>
        </form>
      </Modal>

      <SuccessBurst
        show={done}
        title="Verified"
        note="Your log is now saved to this account."
        onDone={() => setDone(false)}
      />
    </section>
  );
}
