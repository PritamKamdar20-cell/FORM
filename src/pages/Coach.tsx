import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, LockKeyhole, LogIn, RotateCcw, ShieldCheck, Sparkles, Trash2, WifiOff } from "lucide-react";
import { useAuth, useUser } from "@clerk/react";
import type { AppState, CoachMessage, Profile } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import { clerkPublishableKey, isClerkPublishableKey } from "../lib/clerk";
import { useConfirm } from "../lib/confirm";
import {
  COACH_QUESTION_MAX,
  COACH_SUGGESTIONS,
  COACH_UNAVAILABLE_TEXT,
  appendCoachMessage,
  askCoach,
  buildCoachContext,
  coachSnapshot,
  historyForQuestion,
  type CoachContext,
} from "../lib/coach";

interface CoachViewProps {
  state: AppState;
  profile: Profile;
  ctx: CoachContext;
  signedIn: boolean;
  authReady: boolean;
  clerkOn: boolean;
  busy: boolean;
  unavailable: boolean;
  error: { message: string; question: string } | null;
  onAsk: (question: string) => boolean;
  onRetry: () => void;
  onClear: () => void;
  onSignIn: () => void;
}

/** Plain-text coach reply: blank lines become gaps, "• " lines become bullets. */
function CoachText({ text }: { text: string }) {
  return (
    <div className="chat-text">
      {text.split("\n").map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <span key={i} className="chat-gap" aria-hidden="true" />;
        if (trimmed.startsWith("• ")) {
          return (
            <p key={i} className="chat-bullet">
              {trimmed}
            </p>
          );
        }
        return <p key={i}>{trimmed}</p>;
      })}
    </div>
  );
}

function Bubble({ role, text }: { role: CoachMessage["role"]; text: string }) {
  return (
    <div className={`chat-bubble chat-bubble--${role}`}>
      {role === "coach" && (
        <span className="chat-bubble__who">
          <Sparkles size={12} aria-hidden="true" /> FORM Coach
        </span>
      )}
      <CoachText text={text} />
    </div>
  );
}

/**
 * Presentational coach screen: chat panel, composer and the snapshot panel.
 * Exported on its own so checks can render signed-in and signed-out states
 * without Clerk or the network.
 */
export function CoachView({
  state,
  profile,
  ctx,
  signedIn,
  authReady,
  clerkOn,
  busy,
  unavailable,
  error,
  onAsk,
  onRetry,
  onClear,
  onSignIn,
}: CoachViewProps) {
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const chat = state.coachChat;
  const facts = coachSnapshot(ctx);
  const canAsk = signedIn && authReady && !busy && !unavailable;
  const canType = signedIn && authReady && !unavailable;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length, busy, error]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const question = draft.trim();
    if (!question || !canAsk) return;
    if (onAsk(question)) setDraft("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className="page coach-page">
      <header className="page-head">
        <div>
          <p className="kicker">AI Coach · Google Gemini</p>
          <h1>
            Ask your coach.
            <span className="page-head__sub">Answers use your FORM numbers, not guesses.</span>
          </h1>
        </div>
        {chat.length > 0 && (
          <button type="button" className="btn btn--ghost coach-clear" onClick={onClear}>
            <Trash2 size={15} aria-hidden="true" /> Clear chat
          </button>
        )}
      </header>

      <div className="coach-grid">
        <section className="panel chat-panel" aria-label="Coach chat">
          <div className="chat-head">
            <span className="chat-head__icon" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <div className="chat-head__title">
              <strong>FORM Coach</strong>
              <small>Powered by Google Gemini</small>
            </div>
            <span className={`chat-status ${signedIn ? "is-on" : ""}`}>
              {signedIn ? (
                <>
                  <i aria-hidden="true" /> Signed in
                </>
              ) : (
                <>
                  <LockKeyhole size={12} aria-hidden="true" /> Sign in needed
                </>
              )}
            </span>
          </div>

          <div className="chat-scroll" ref={scrollRef} role="log" aria-live="polite" aria-label="Coach conversation" tabIndex={0}>
            {chat.length === 0 && !busy && !error && (
              <div className="chat-welcome">
                <span className="chat-welcome__icon" aria-hidden="true">
                  <Sparkles size={22} />
                </span>
                <h2>Your coach already knows your numbers.</h2>
                <p>
                  Ask about meals, protein, training, hydration or how your week is going. Every answer is built from
                  the snapshot beside this chat.
                </p>
                <div className="chat-chips" aria-label="Suggested questions">
                  {COACH_SUGGESTIONS.map((q) => (
                    <button key={q} type="button" className="chip chat-chip" onClick={() => onAsk(q)} disabled={!canAsk}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {chat.map((m, i) => (
              <Bubble key={`${m.at}-${i}`} role={m.role} text={m.text} />
            ))}

            {busy && (
              <div className="chat-bubble chat-bubble--coach chat-bubble--thinking" role="status">
                <span className="chat-bubble__who">
                  <Sparkles size={12} aria-hidden="true" /> FORM Coach
                </span>
                <span className="chat-typing" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="chat-thinking__label">Checking your numbers…</span>
              </div>
            )}

            {error && !busy && !unavailable && (
              <div className="chat-error" role="alert">
                <span className="chat-error__icon" aria-hidden="true">
                  <WifiOff size={15} />
                </span>
                <div>
                  <strong>That didn&apos;t go through</strong>
                  <p>{error.message}</p>
                  <button type="button" className="btn btn--ghost chat-retry" onClick={onRetry} disabled={!canAsk}>
                    <RotateCcw size={14} aria-hidden="true" /> Try again
                  </button>
                </div>
              </div>
            )}
          </div>

          {!clerkOn ? (
            <div className="chat-gate">
              <LockKeyhole size={18} aria-hidden="true" />
              <div>
                <strong>Sign-in isn&apos;t set up in this copy</strong>
                <p>Add a Clerk publishable key to turn on FORM Coach. The coach only answers signed-in people.</p>
              </div>
              <button type="button" className="btn btn--ink" disabled>
                Sign in to talk to FORM Coach
              </button>
            </div>
          ) : !authReady ? (
            <div className="chat-gate">
              <p>Checking your sign-in…</p>
            </div>
          ) : !signedIn ? (
            <div className="chat-gate">
              <LogIn size={18} aria-hidden="true" />
              <div>
                <strong>Sign in to talk to FORM Coach</strong>
                <p>
                  Signing in keeps the conversation in your backup and lets the Worker verify who is asking. The coach
                  only sees the snapshot shown beside this chat.
                </p>
              </div>
              <button type="button" className="btn btn--ink" onClick={onSignIn}>
                Sign in to talk to FORM Coach
              </button>
            </div>
          ) : unavailable ? (
            <div className="chat-gate chat-gate--warn" role="status">
              <WifiOff size={18} aria-hidden="true" />
              <div>
                <strong>Coach not available here</strong>
                <p>{COACH_UNAVAILABLE_TEXT}</p>
              </div>
            </div>
          ) : (
            <form className="chat-composer" onSubmit={submit}>
              <label className="sr-only" htmlFor="coach-question">
                Ask your coach
              </label>
              <textarea
                id="coach-question"
                className="chat-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, COACH_QUESTION_MAX))}
                onKeyDown={onKeyDown}
                maxLength={COACH_QUESTION_MAX}
                rows={2}
                placeholder="Ask about meals, training, water or your week…"
                disabled={!canType}
                aria-describedby="coach-count"
              />
              <div className="chat-composer__foot">
                <span id="coach-count" className="chat-count">
                  {draft.length}/{COACH_QUESTION_MAX} · Enter sends, Shift+Enter adds a line
                </span>
                <button type="submit" className="btn btn--ink chat-send" disabled={!canAsk || draft.trim() === ""}>
                  <ArrowUp size={16} aria-hidden="true" /> {busy ? "Thinking…" : "Ask"}
                </button>
              </div>
            </form>
          )}
        </section>

        <aside className="coach-side">
          <section className="panel coach-snapshot" aria-labelledby="coach-snapshot-title">
            <div className="section-head">
              <div>
                <p className="kicker">Your snapshot</p>
                <h2 id="coach-snapshot-title">What your coach knows</h2>
              </div>
              <ShieldCheck size={18} aria-hidden="true" />
            </div>
            <dl className="coach-facts">
              {facts.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="coach-snapshot__note">
              Hello {profile.name.trim().split(/\s+/)[0] || "there"} — your name, email and account details are never
              sent to Gemini. Only these facts and the chat on this page are.
            </p>
          </section>

          <section className="panel coach-privacy">
            <div className="coach-privacy__row">
              <LockKeyhole size={15} aria-hidden="true" />
              <p>
                Each question goes to the FORM Worker, which checks your sign-in and asks Google Gemini. Nothing is
                sent until you press Ask.
              </p>
            </div>
            <p className="coach-disclaimer">
              FORM Coach gives general fitness and nutrition guidance, not medical advice. Talk to a doctor or a
              registered dietitian about medical conditions, pregnancy, injuries or eating concerns.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

/** Signed in through Clerk: sends questions, saves messages and handles retries. */
function CoachClerk({ state, profile, update, notify, go }: PageAPI) {
  const { isLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<{ message: string; question: string } | null>(null);
  const busyRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const signedIn = isLoaded && isSignedIn === true;
  const ctx = buildCoachContext(state, profile);

  const send = (raw: string, alreadyAsked: boolean): boolean => {
    const question = raw.replace(/\s+/g, " ").trim().slice(0, COACH_QUESTION_MAX);
    if (!question || busyRef.current || unavailable || !signedIn) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);

    void (async () => {
      let token: string | null = null;
      try {
        token = await getToken();
      } catch {
        token = null;
      }
      if (!token) {
        busyRef.current = false;
        setBusy(false);
        setError({ message: "Your sign-in needs a refresh. Sign in again from Profile, then ask again.", question });
        return;
      }

      const before = stateRef.current;
      const history = historyForQuestion(before.coachChat, question, alreadyAsked);
      if (!alreadyAsked) {
        const userMessage: CoachMessage = { role: "user", text: question, at: Date.now() };
        stateRef.current = { ...before, coachChat: appendCoachMessage(before.coachChat, userMessage) };
        update((s) => ({ ...s, coachChat: appendCoachMessage(s.coachChat, userMessage) }));
      }

      const context = buildCoachContext(stateRef.current, profile);
      const reply = await askCoach(token, { question, context, history });
      busyRef.current = false;
      setBusy(false);

      if (reply.kind === "ok") {
        const coachMessage: CoachMessage = { role: "coach", text: reply.text, at: Date.now() };
        stateRef.current = { ...stateRef.current, coachChat: appendCoachMessage(stateRef.current.coachChat, coachMessage) };
        update((s) => ({ ...s, coachChat: appendCoachMessage(s.coachChat, coachMessage) }));
        return;
      }
      if (reply.kind === "unavailable") {
        setUnavailable(true);
        setError(null);
        return;
      }
      setError({ message: reply.message, question });
    })();
    return true;
  };

  const clear = () => {
    void (async () => {
      const ok = await confirm({
        title: "Clear coach chat?",
        body: "This removes the saved conversation from this device and from your backup. Your profile and logs stay exactly as they are.",
        confirmLabel: "Clear chat",
        cancelLabel: "Keep chat",
        destructive: true,
      });
      if (!ok) return;
      stateRef.current = { ...stateRef.current, coachChat: [] };
      update((s) => ({ ...s, coachChat: [] }));
      setError(null);
      notify("Coach chat cleared.");
    })();
  };

  return (
    <CoachView
      state={state}
      profile={profile}
      ctx={ctx}
      signedIn={signedIn}
      authReady={isLoaded}
      clerkOn
      busy={busy}
      unavailable={unavailable}
      error={error}
      onAsk={(q) => send(q, false)}
      onRetry={() => {
        if (error) send(error.question, true);
      }}
      onClear={clear}
      onSignIn={() => go("profile")}
    />
  );
}

/**
 * AI Coach tab. Clerk is optional in FORM, so when no publishable key is
 * configured the page still shows the snapshot and explains that the coach
 * needs sign-in, without calling any Clerk hook outside its provider.
 */
export function Coach(props: PageAPI & { publishableKey?: string | null }) {
  const key = props.publishableKey === undefined ? clerkPublishableKey() : (props.publishableKey ?? "").trim();
  if (isClerkPublishableKey(key)) return <CoachClerk {...props} />;
  return (
    <CoachView
      state={props.state}
      profile={props.profile}
      ctx={buildCoachContext(props.state, props.profile)}
      signedIn={false}
      authReady
      clerkOn={false}
      busy={false}
      unavailable={false}
      error={null}
      onAsk={() => false}
      onRetry={() => {}}
      onClear={() => {}}
      onSignIn={() => props.go("profile")}
    />
  );
}
