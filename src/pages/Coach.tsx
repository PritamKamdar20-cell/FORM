import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp,
  Check,
  History,
  LockKeyhole,
  LogIn,
  MessageSquarePlus,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { useAuth, useUser } from "@clerk/react";
import type { AppState, CoachChat, CoachMessage, Profile } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import { clerkPublishableKey, isClerkPublishableKey } from "../lib/clerk";
import { useConfirm } from "../lib/confirm";
import { uid } from "../lib/calc";
import {
  COACH_TITLE_MAX,
  appendChatMessage,
  defaultCoachChat,
  findCoachChat,
  removeCoachChat,
  renameCoachChat,
  setCoachChatPinned,
  startCoachChat,
} from "../lib/coachChats";
import {
  COACH_QUESTION_MAX,
  COACH_SUGGESTIONS,
  COACH_UNAVAILABLE_TEXT,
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
  /** The chat on screen; null means a fresh chat that the next question starts. */
  activeChatId: string | null;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onAsk: (question: string) => boolean;
  onRetry: () => void;
  onRenameChat: (id: string, title: string) => void;
  onPinChat: (id: string, pinned: boolean) => void;
  onDeleteChat: (id: string) => void;
  onSignIn: () => void;
}

/** Shown under a chat name in the history list. */
function chatMeta(chat: CoachChat): string {
  const n = chat.messages.length;
  return `${n} message${n === 1 ? "" : "s"}`;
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
 * Presentational coach screen: chat history, the conversation, composer and
 * the snapshot panel. Exported on its own so checks can render signed-in and
 * signed-out states without Clerk or the network.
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
  activeChatId,
  onSelectChat,
  onNewChat,
  onAsk,
  onRetry,
  onRenameChat,
  onPinChat,
  onDeleteChat,
  onSignIn,
}: CoachViewProps) {
  const [draft, setDraft] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const chats = state.coachChats;
  const activeChat = findCoachChat(chats, activeChatId);
  const chat = activeChat?.messages ?? [];
  const facts = coachSnapshot(ctx);
  const canAsk = signedIn && authReady && !busy && !unavailable;
  const canType = signedIn && authReady && !unavailable;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length, activeChatId, busy, error]);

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

  const pickChat = (id: string) => {
    onSelectChat(id);
    setHistoryOpen(false);
    setRenamingId(null);
  };

  const startNewChat = () => {
    onNewChat();
    setHistoryOpen(false);
    setRenamingId(null);
  };

  // Below 900px the open history list replaces the conversation. It only
  // counts as open while there is a list to show, so the panel can never be
  // left empty when the last chat is deleted (the delete handler also closes
  // it, and deletes the chat on screen return to the conversation).
  const historyShown = historyOpen && chats.length > 0;

  const deleteChat = (id: string) => {
    onDeleteChat(id);
    if (id === activeChatId || chats.length <= 1) setHistoryOpen(false);
    setRenamingId((current) => (current === id ? null : current));
  };

  const startRename = (chatToRename: CoachChat) => {
    setRenamingId(chatToRename.id);
    setRenameDraft(chatToRename.title);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameDraft("");
  };

  const commitRename = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const title = renameDraft.trim();
    if (renamingId && title) onRenameChat(renamingId, title);
    cancelRename();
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
        {chats.length > 0 && (
          <div className="coach-head__actions">
            {activeChat && (
              <button type="button" className="btn btn--ghost coach-head-btn" onClick={startNewChat}>
                <MessageSquarePlus size={15} aria-hidden="true" /> New chat
              </button>
            )}
            <button
              type="button"
              className="btn btn--ghost coach-head-btn coach-head-btn--hist"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-expanded={historyShown}
              aria-controls="coach-history"
            >
              <History size={15} aria-hidden="true" /> Chats <span className="coach-head-count">{chats.length}</span>
            </button>
            {activeChat && (
              <button type="button" className="btn btn--ghost coach-head-btn" onClick={() => deleteChat(activeChat.id)}>
                <Trash2 size={15} aria-hidden="true" /> Delete chat
              </button>
            )}
          </div>
        )}
      </header>

      <div className="coach-grid">
        <section className={`panel chat-panel${historyShown ? " is-history-open" : ""}`} aria-label="Coach chat">
          <div className="chat-head">
            <span className="chat-head__icon" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <div className="chat-head__title">
              <strong>{activeChat ? activeChat.title : "FORM Coach"}</strong>
              <small>
                {activeChat?.pinned ? (
                  <>
                    <Pin size={10} aria-hidden="true" /> Pinned ·{" "}
                  </>
                ) : null}
                Powered by Google Gemini
              </small>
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

          <div className="chat-body">
            {chats.length > 0 && (
              <nav id="coach-history" className="chat-history" aria-label="Chat history">
                <div className="chat-history__head">
                  <span>History</span>
                  <small>{chats.length}</small>
                </div>
                <ul className="chat-hist-list">
                  {chats.map((c) => {
                    const active = c.id === activeChatId;
                    const renaming = renamingId === c.id;
                    return (
                      <li key={c.id} className={`chat-hist${active ? " is-active" : ""}${c.pinned ? " is-pinned" : ""}`}>
                        {renaming ? (
                          <form className="chat-rename" onSubmit={commitRename}>
                            <label className="sr-only" htmlFor={`rename-${c.id}`}>
                              Chat name
                            </label>
                            <input
                              id={`rename-${c.id}`}
                              className="chat-rename__input"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value.slice(0, COACH_TITLE_MAX))}
                              onKeyDown={(e) => {
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  cancelRename();
                                }
                              }}
                              maxLength={COACH_TITLE_MAX}
                              autoFocus
                            />
                            <div className="chat-rename__actions">
                              <button type="submit" className="icon-btn" aria-label="Save name" title="Save name" disabled={renameDraft.trim() === ""}>
                                <Check size={14} />
                              </button>
                              <button type="button" className="icon-btn" aria-label="Cancel rename" title="Cancel" onClick={cancelRename}>
                                <X size={14} />
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="chat-hist__open"
                              onClick={() => pickChat(c.id)}
                              aria-current={active ? "true" : undefined}
                              title={c.title}
                            >
                              <span className="chat-hist__title">
                                {c.pinned && <Pin size={11} aria-hidden="true" />}
                                {c.title}
                              </span>
                              <small>{chatMeta(c)}</small>
                            </button>
                            <div className="chat-hist__actions">
                              <button
                                type="button"
                                className={`icon-btn chat-hist__pin${c.pinned ? " is-on" : ""}`}
                                onClick={() => onPinChat(c.id, !c.pinned)}
                                aria-label={c.pinned ? `Unpin chat ${c.title}` : `Pin chat ${c.title}`}
                                aria-pressed={c.pinned}
                                title={c.pinned ? "Unpin chat" : "Pin chat"}
                              >
                                {c.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => startRename(c)}
                                aria-label={`Rename chat ${c.title}`}
                                title="Rename chat"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn icon-btn--danger"
                                onClick={() => deleteChat(c.id)}
                                aria-label={`Delete chat ${c.title}`}
                                title="Delete chat"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </nav>
            )}

            <div className="chat-main">
              <div className="chat-scroll" ref={scrollRef} role="log" aria-live="polite" aria-label="Coach conversation" tabIndex={0}>
                {chat.length === 0 && !busy && !error && (
                  <div className="chat-welcome">
                    <span className="chat-welcome__icon" aria-hidden="true">
                      <Sparkles size={22} />
                    </span>
                    <h2>Your coach already knows your numbers.</h2>
                    <p>
                      {chats.length > 0 ? "This is a new chat. " : ""}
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
                      Signing in keeps your chats in your backup and lets the Worker verify who is asking. The coach only
                      sees the snapshot shown beside this chat.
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
            </div>
          </div>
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
              sent to Gemini. Only these facts and the chat you are in are.
            </p>
          </section>

          <section className="panel coach-privacy">
            <div className="coach-privacy__row">
              <LockKeyhole size={15} aria-hidden="true" />
              <p>
                Each question goes to the FORM Worker, which checks your sign-in and asks Google Gemini. Nothing is sent
                until you press Ask. Each chat keeps its own history; rename, pin or delete them from the list.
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

/** Signed in through Clerk: sends questions, saves messages to the chat on screen and manages the chat history. */
function CoachClerk({ state, profile, update, notify, go }: PageAPI) {
  const { isLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<{ message: string; question: string } | null>(null);
  // undefined opens the default chat (first pinned, else most recent); null is a fresh chat.
  const [pickedId, setPickedId] = useState<string | null | undefined>(undefined);
  const busyRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const signedIn = isLoaded && isSignedIn === true;
  const ctx = buildCoachContext(state, profile);
  const activeChat = pickedId === null ? null : findCoachChat(state.coachChats, pickedId) ?? defaultCoachChat(state.coachChats);
  const activeChatId = activeChat?.id ?? null;

  const send = (raw: string, alreadyAsked: boolean): boolean => {
    const question = raw.replace(/\s+/g, " ").trim().slice(0, COACH_QUESTION_MAX);
    if (!question || busyRef.current || unavailable || !signedIn) return false;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    // The chat this question belongs to is fixed now, so switching chats while
    // the answer is on its way never posts the reply into another chat.
    const targetId = activeChatId;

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
      let chatId = targetId;
      const existing = findCoachChat(before.coachChats, targetId);
      const history = historyForQuestion(existing?.messages ?? [], question, alreadyAsked);

      if (!alreadyAsked) {
        if (existing) {
          const userMessage: CoachMessage = { role: "user", text: question, at: Date.now() };
          stateRef.current = { ...before, coachChats: appendChatMessage(before.coachChats, existing.id, userMessage) };
          update((s) => ({ ...s, coachChats: appendChatMessage(s.coachChats, existing.id, userMessage) }));
        } else {
          const id = uid("chat");
          const nextChats = startCoachChat(before.coachChats, id, Date.now(), question);
          chatId = id;
          stateRef.current = { ...before, coachChats: nextChats };
          update((s) => ({ ...s, coachChats: nextChats }));
          setPickedId(id);
        }
      }

      const context = buildCoachContext(stateRef.current, profile);
      const reply = await askCoach(token, { question, context, history });
      busyRef.current = false;
      setBusy(false);

      if (reply.kind === "ok") {
        if (!chatId) return;
        const coachMessage: CoachMessage = { role: "coach", text: reply.text, at: Date.now() };
        stateRef.current = {
          ...stateRef.current,
          coachChats: appendChatMessage(stateRef.current.coachChats, chatId, coachMessage),
        };
        update((s) => ({ ...s, coachChats: appendChatMessage(s.coachChats, chatId, coachMessage) }));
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

  const selectChat = (id: string) => {
    setPickedId(id);
    setError(null);
  };

  const newChat = () => {
    setPickedId(null);
    setError(null);
  };

  const handleRename = (id: string, title: string) => {
    stateRef.current = { ...stateRef.current, coachChats: renameCoachChat(stateRef.current.coachChats, id, title) };
    update((s) => ({ ...s, coachChats: renameCoachChat(s.coachChats, id, title) }));
    notify("Chat renamed.");
  };

  const handlePin = (id: string, pinned: boolean) => {
    const chat = findCoachChat(stateRef.current.coachChats, id);
    if (!chat) return;
    const apply = () => {
      stateRef.current = { ...stateRef.current, coachChats: setCoachChatPinned(stateRef.current.coachChats, id, pinned) };
      update((s) => ({ ...s, coachChats: setCoachChatPinned(s.coachChats, id, pinned) }));
      notify(pinned ? "Chat pinned to the top." : "Chat unpinned.");
    };
    if (!pinned) {
      // Unpinning takes the chat out of the pinned group, so it asks first.
      void (async () => {
        const ok = await confirm({
          title: "Unpin this chat?",
          body: `“${chat.title}” will leave the pinned group and go back into the history in date order.`,
          detail: "Your chat and its messages stay exactly as they are. You can pin it again any time.",
          confirmLabel: "Unpin chat",
          cancelLabel: "Keep pinned",
        });
        if (!ok) return;
        if (!findCoachChat(stateRef.current.coachChats, id)) return;
        apply();
      })();
      return;
    }
    apply();
  };

  const handleDelete = (id: string) => {
    const chat = findCoachChat(stateRef.current.coachChats, id);
    if (!chat) return;
    void (async () => {
      const n = chat.messages.length;
      const ok = await confirm({
        title: "Delete this chat?",
        body: `“${chat.title}” and its ${n} message${n === 1 ? "" : "s"} will be removed from this device and from your backup.`,
        detail: "Your profile and logs stay exactly as they are. This cannot be undone.",
        confirmLabel: "Delete chat",
        cancelLabel: "Keep chat",
        destructive: true,
      });
      if (!ok) return;
      stateRef.current = { ...stateRef.current, coachChats: removeCoachChat(stateRef.current.coachChats, id) };
      update((s) => ({ ...s, coachChats: removeCoachChat(s.coachChats, id) }));
      setPickedId((current) => (current === id ? undefined : current));
      setError(null);
      notify("Chat deleted.");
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
      activeChatId={activeChatId}
      onSelectChat={selectChat}
      onNewChat={newChat}
      onAsk={(q) => send(q, false)}
      onRetry={() => {
        if (error) send(error.question, true);
      }}
      onRenameChat={handleRename}
      onPinChat={handlePin}
      onDeleteChat={handleDelete}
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
      activeChatId={null}
      onSelectChat={() => {}}
      onNewChat={() => {}}
      onAsk={() => false}
      onRetry={() => {}}
      onRenameChat={() => {}}
      onPinChat={() => {}}
      onDeleteChat={() => {}}
      onSignIn={() => props.go("profile")}
    />
  );
}
