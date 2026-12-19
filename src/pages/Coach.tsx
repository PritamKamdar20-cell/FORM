import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Info, MessageSquarePlus, Pencil, Pin, PinOff, RotateCcw, Search, ShieldCheck, Sparkles, Trash2, User, WifiOff } from "lucide-react";
import type { ChatMessage, ChatThread } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import { coachAnswer } from "../lib/coach";
import { aiFailureReason, aiStatus, askCoach } from "../lib/ai";
import { bmi, bmiBand, calorieTarget, greeting, dayKey, macros, sumFood, tdee, uid, waterTarget } from "../lib/calc";
import { COACH_CHIPS } from "../data/foods";
import { Modal } from "../components/ui";
import { useConfirm } from "../lib/confirm";
import { activeThreadOf, appendMessage, removeThread, renameThread, sortThreads, togglePin } from "../lib/chat";
import { STEP_GOAL, stepsForDay } from "../lib/steps";

function CoachText({ text }: { text: string }) {
  return (
    <div className="chat-text">
      {text.split("\n").map((line, i) => {
        if (!line.trim()) return <span key={i} className="chat-gap" />;
        const bullet = line.trim().replace(/^[•\-*]\s*/, "");
        if (/^[•\-*]\s+/.test(line.trim())) {
          return (
            <p className="chat-bullet" key={i}>
              {bullet}
            </p>
          );
        }
        return <p key={i}>{line.replace(/\*\*/g, "")}</p>;
      })}
    </div>
  );
}

function modeFor(text: string): "meal" | "workout" | "chat" {
  const q = text.toLowerCase();
  if (q.includes("meal") || q.includes("diet plan") || q.includes("what should i eat")) return "meal";
  if (q.includes("workout") || q.includes("train") || q.includes("session")) return "workout";
  return "chat";
}

function relative(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  if (diff < 604_800_000) return `${Math.round(diff / 86_400_000)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function Coach({ state, profile, update, notify, go }: PageAPI) {
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeCode, setNoticeCode] = useState<string | undefined>(undefined);
  const [serverReason, setServerReason] = useState<string | null>(null);
  const [provider, setProvider] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ChatThread | null>(null);
  const [renameTarget, setRenameTarget] = useState<ChatThread | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const confirm = useConfirm();
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const firstName = profile.name.trim().split(/\s+/)[0] || "friend";
  const target = calorieTarget(profile);
  const macro = macros(profile);
  const maintenance = tdee(profile);
  const bmiValue = bmi(profile.weightKg, profile.heightCm);
  const band = bmiBand(bmiValue);
  const waterGoal = waterTarget(profile);
  const today = dayKey();
  const water = state.water[today] ?? 0;
  const totals = sumFood(state.food.filter((f) => f.date === today));
  const stepsToday = stepsForDay(state.steps, today, profile.stepLengthCm).count;

  const thread = activeThreadOf(state);
  const messages = thread?.messages ?? [];
  const saved = useMemo(() => state.threads.filter((t) => t.messages.length > 0), [state.threads]);
  const threads = useMemo(() => {
    const sorted = sortThreads(saved);
    const q = query.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (t) => t.title.toLowerCase().includes(q) || t.messages.some((m) => m.text.toLowerCase().includes(q)),
    );
  }, [saved, query]);
  const pinned = threads.filter((t) => t.pinned);
  const recent = threads.filter((t) => !t.pinned);
  const totalMessages = saved.reduce((s, t) => s + t.messages.length, 0);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The preview answers from a local model that can take a few seconds to
    // boot (or download once). While the server says "starting", keep asking
    // instead of leaving the header stuck on a wrong "offline".
    const check = () => {
      aiStatus().then((health) => {
        if (!alive) return;
        setAiReady(health.ai);
        setServerReason(health.reason);
        setProvider(health.provider ?? null);
        if (!health.ai && health.reason === "starting") timer = setTimeout(check, 2500);
      });
    };
    check();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, thinking]);

  const openThread = (id: string) => {
    abortRef.current?.abort();
    setThinking(false);
    setNotice(null);
    update((s) => ({ ...s, activeThread: id }));
    setHistoryOpen(false);
  };

  const createThread = () => {
    abortRef.current?.abort();
    setThinking(false);
    setNotice(null);
    setQuery("");
    // No empty thread is stored: the first message creates it, titled from that message.
    update((s) => ({ ...s, activeThread: null }));
    setHistoryOpen(false);
    inputRef.current?.focus();
  };

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;
    setNotice(null);

    const history = messages
      .filter((m) => m.source !== "local")
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMessage: ChatMessage = { id: uid("msg"), role: "user", text, at: Date.now() };
    update((s) => appendMessage(s, userMessage));
    setInput("");
    setThinking(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const mode = modeFor(text);
    const reply = await askCoach(state, profile, text, history, mode, controller.signal);
    setThinking(false);

    if (reply.ok && reply.text) {
      setAiReady(true);
      setServerReason(null);
      const coachMessage: ChatMessage = { id: uid("msg"), role: "coach", text: reply.text, at: Date.now(), source: "ai" };
      update((s) => appendMessage(s, coachMessage));
      return;
    }

    if (reply.code === "aborted") return;

    setAiReady(false);
    setNoticeCode(reply.code);
    setServerReason(reply.code ?? "upstream");
    const fallback = coachAnswer(text, state, profile);
    const coachMessage: ChatMessage = {
      id: uid("msg"),
      role: "coach",
      text: `${fallback}\n\n(Local guide — the AI coach is offline right now.)`,
      at: Date.now(),
      source: "local",
    };
    update((s) => appendMessage(s, coachMessage));
    setNotice(reply.error ?? "The AI coach is unreachable. Answering from the local guide instead.");
  };

  const reason = aiFailureReason(noticeCode, notice ?? undefined);

  const retry = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser) send(lastUser.text);
  };

  const pin = async (id: string) => {
    const target0 = state.threads.find((t) => t.id === id);
    if (target0?.pinned) {
      const ok = await confirm({
        title: "Unpin this chat?",
        body: `"${target0.title || "This chat"}" goes back into your recent chats in date order. Nothing is deleted.`,
        confirmLabel: "Unpin chat",
      });
      if (!ok) return;
    }
    update((s) => togglePin(s, id));
    notify(target0?.pinned ? "Unpinned. It is back in your recent chats." : "Pinned to the top of your history.");
  };

  const openRename = (t: ChatThread) => {
    setRenameTarget(t);
    setRenameDraft(t.title);
    setRenameError(null);
  };

  const saveRename = () => {
    if (!renameTarget) return;
    const clean = renameDraft.replace(/\s+/g, " ").trim();
    if (!clean) {
      setRenameError("Give the chat a name first.");
      return;
    }
    update((s) => renameThread(s, renameTarget.id, clean));
    notify("Chat renamed.");
    setRenameTarget(null);
    setRenameError(null);
  };

  const deleteThread = () => {
    if (!deleteTarget) return;
    update((s) => removeThread(s, deleteTarget.id));
    setDeleteTarget(null);
    notify("Conversation deleted.");
  };

  const threadItem = (t: ChatThread) => (
    <li key={t.id} className={`thread-item ${t.id === state.activeThread ? "is-active" : ""}`}>
      <button type="button" className="thread-item__open" onClick={() => openThread(t.id)} aria-current={t.id === state.activeThread}>
        <span className="thread-item__title">
          {t.pinned && <Pin size={11} className="thread-item__pin" aria-label="Pinned" />}
          {t.title || "New chat"}
        </span>
        <span className="thread-item__meta">
          {relative(t.updatedAt)} · {t.messages.length} msg{t.messages.length === 1 ? "" : "s"}
        </span>
      </button>
      <div className="thread-item__tools">
        <button
          type="button"
          className="icon-btn"
          onClick={() => openRename(t)}
          aria-label={`Rename ${t.title}`}
          title="Rename chat"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          className={`icon-btn ${t.pinned ? "is-pinned" : ""}`}
          onClick={() => pin(t.id)}
          aria-label={t.pinned ? `Unpin ${t.title}` : `Pin ${t.title}`}
          title={t.pinned ? "Unpin" : "Pin to top"}
        >
          {t.pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setDeleteTarget(t)}
          aria-label={`Delete ${t.title}`}
          title="Delete conversation"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </li>
  );

  return (
    <div className="page coach-page">
      <header className="page-head">
        <div>
          <p className="kicker">Guidance · your numbers</p>
          <h1>
            Ask the coach.
            <span className="page-head__sub">A real AI, briefed on your targets and today's log.</span>
          </h1>
        </div>
        <div className="head-badges coach-head-actions">
          <button className="btn btn--ghost-only btn--ghost" onClick={() => setHistoryOpen((v) => !v)} aria-expanded={historyOpen}>
            <Search size={15} /> History
            <em className="coach-count">{saved.length}</em>
          </button>
          <button className="btn btn--ghost" onClick={createThread}>
            <MessageSquarePlus size={15} /> New chat
          </button>
        </div>
      </header>

      <div className="coach-grid">
        <section className="chat-panel">
          <div className="chat-panel__head">
            <div className="coach-ident">
              <span className="coach-ident__mark"><Sparkles size={18} /></span>
              <div>
                <strong>{thread && thread.messages.length > 0 ? thread.title : "FORM coach"}</strong>
                <span>
                  <i className={`live-dot ${aiReady === false && serverReason !== "starting" ? "live-dot--off" : ""}`} />
                  {aiReady === null
                    ? "Connecting…"
                    : aiReady
                      ? `AI online · ${greeting().toLowerCase()}, ${firstName}`
                      : serverReason === "starting"
                        ? "Starting the local AI…"
                        : serverReason === "invalid_key"
                          ? "AI key rejected · local guide"
                          : serverReason === "quota"
                            ? "AI quota reached · local guide"
                            : "Local guide · AI offline"}
                </span>
              </div>
            </div>
            <div className="chat-panel__tags">
              {thread?.pinned && <span className="chat-panel__tag is-pinned"><Pin size={11} /> Pinned</span>}
              <span className={`chat-panel__tag ${aiReady === false && serverReason !== "starting" ? "is-offline" : ""}`}>
                {aiReady === false && serverReason !== "starting" ? "Offline" : provider === "preview" ? "Preview model" : "AI"}
              </span>
            </div>
          </div>

          <div className="chat-scroll">
            <div className="chat-msg chat-msg--coach">
              <span className="chat-avatar"><Sparkles size={15} /></span>
              <div className="chat-bubble">
                <span className="chat-name">Coach</span>
                <CoachText
                  text={`Hey ${firstName}. I can see your targets and today's log — ${target} kcal, ${macro.protein} g protein, ${(waterGoal / 1000).toFixed(1)} L water.\n\nAsk me anything: a meal plan that fits your macros, today's session, why the scale is stuck, or how to handle a restaurant dinner. I answer with your own numbers, not generic advice.`}
                />
              </div>
            </div>

            {messages.map((msg) => (
              <div key={msg.id} className={`chat-msg chat-msg--${msg.role}`}>
                <span className="chat-avatar">{msg.role === "coach" ? <Sparkles size={15} /> : <User size={15} />}</span>
                <div className="chat-bubble">
                  <span className="chat-name">
                    {msg.role === "coach" ? "Coach" : "You"}
                    {msg.source === "local" && <em className="chat-source">local guide</em>}
                  </span>
                  <CoachText text={msg.text} />
                </div>
              </div>
            ))}

            {thinking && (
              <div className="chat-msg chat-msg--coach">
                <span className="chat-avatar"><Sparkles size={15} /></span>
                <div className="chat-bubble chat-bubble--typing" role="status" aria-label="Coach is typing">
                  <span className="chat-name">Coach</span>
                  <span className="typing"><i /><i /><i /></span>
                </div>
              </div>
            )}

            {notice && (
              <div className={`chat-notice is-${noticeCode ?? "soft"}`} role="status">
                <WifiOff size={14} />
                <span>
                  <strong>{reason.title}.</strong> {reason.body}
                </span>
                {reason.fixable && (
                  <button type="button" onClick={retry}>
                    Retry
                  </button>
                )}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="chat-compose">
            <div className="chat-chips">
              {COACH_CHIPS.map((chip) => (
                <button key={chip} onClick={() => send(chip)} className="chip chip--ghost" disabled={thinking}>
                  {chip}
                </button>
              ))}
            </div>
            <form
              className="chat-form"
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={600}
                placeholder="Ask about calories, protein, water, training or a meal plan…"
                aria-label="Message the coach"
              />
              <button type="submit" className="chat-send" disabled={!input.trim() || thinking} aria-label="Send message">
                <ArrowUp size={18} />
              </button>
            </form>
            <p className="chat-disclaimer">
              <ShieldCheck size={13} /> Answers are generated by an AI model on the app's server. Each question sends
              your profile, targets and log summary to the AI so it can answer for you — no account or sign-in needed.
              Chats are saved on this device. Not medical advice.
            </p>
          </div>
        </section>

        <aside className="coach-side">
          <section className={`panel chat-history ${historyOpen ? "is-open" : ""}`} id="chat-history">
            <div className="section-head">
              <div>
                <p className="kicker">Saved on this device</p>
                <h2>Chat history</h2>
              </div>
              <span className="chat-history__count">{saved.length}</span>
            </div>

            <button type="button" className="btn btn--primary btn--block chat-history__new" onClick={createThread}>
              <MessageSquarePlus size={16} /> New chat
            </button>

            {saved.length > 0 && (
              <label className="search-box chat-history__search">
                <Search size={15} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your chats…"
                  aria-label="Search chat history"
                />
              </label>
            )}

            {saved.length === 0 ? (
              <p className="chat-history__empty">
                No conversations yet. Ask the coach something and it will appear here, saved on this device — an account is optional.
              </p>
            ) : threads.length === 0 ? (
              <p className="chat-history__empty">No chat matches “{query}”.</p>
            ) : (
              <div className="chat-history__lists">
                {pinned.length > 0 && (
                  <>
                    <p className="chat-history__label"><Pin size={11} /> Pinned</p>
                    <ul className="thread-list">{pinned.map(threadItem)}</ul>
                  </>
                )}
                {recent.length > 0 && (
                  <>
                    <p className="chat-history__label">{pinned.length ? "Recent" : "All chats"}</p>
                    <ul className="thread-list">{recent.map(threadItem)}</ul>
                  </>
                )}
              </div>
            )}

            <p className="chat-history__note">
              {totalMessages} message{totalMessages === 1 ? "" : "s"} kept. Pin a chat to keep it at the top; delete
              ones you no longer need.
            </p>
          </section>

          <section className="panel snapshot">
            <div className="section-head">
              <div>
                <p className="kicker">What the coach knows</p>
                <h2>Your snapshot</h2>
              </div>
              <button className="text-btn" onClick={() => go("profile")}>Edit</button>
            </div>
            <ul className="snapshot-list">
              <li>
                <span>BMI</span>
                <strong>{bmiValue.toFixed(1)}</strong>
                <em className={`tag tag--${band.tone}`}>{band.label}</em>
              </li>
              <li>
                <span>Maintenance</span>
                <strong>{maintenance.toLocaleString()} kcal</strong>
              </li>
              <li>
                <span>Daily target</span>
                <strong>{target.toLocaleString()} kcal</strong>
              </li>
              <li>
                <span>Protein</span>
                <strong>{macro.protein} g</strong>
              </li>
              <li>
                <span>Water</span>
                <strong>{(waterGoal / 1000).toFixed(1)} L</strong>
              </li>
              <li>
                <span>Today</span>
                <strong>{Math.round(totals.kcal)} kcal · {water} ml</strong>
              </li>
              <li>
                <span>Steps today</span>
                <strong>{stepsToday.toLocaleString()} of {STEP_GOAL.toLocaleString()}</strong>
              </li>
              <li>
                <span>Training plan</span>
                <strong>{state.plans[0] ? state.plans[0].name : "App suggestion"}</strong>
              </li>
            </ul>
            <button className="btn btn--primary btn--block" onClick={() => send("Build me a meal plan for today")} disabled={thinking}>
              <Sparkles size={16} /> Build my meal plan
            </button>
          </section>

          <section className="panel how-it-works">
            <div className="section-head">
              <div>
                <p className="kicker">No black box</p>
                <h2>How I answer</h2>
              </div>
              <Info size={17} />
            </div>
            <ul>
              <li>The AI writes each reply from your full profile — age from date of birth, height, weight, activity, goal, diet, units, targets, steps, saved training plan, recent sessions, today's log and the food library.</li>
              <li>
                {provider === "preview"
                  ? "This workspace preview runs a small local model because previews never receive Project Secrets. The published site runs the coach on Google Gemini (GEMINI_API_KEY saved in Project Secrets)."
                  : provider === "gemini"
                    ? "Running on Google Gemini. The Gemini API key stays on the server; it is never in this page or your browser storage."
                    : provider === "groq"
                      ? "Running on Groq as the backup provider. The key stays on the server; it is never in this page or your browser storage."
                      : "The AI key stays on the server; it is never in this page or your browser storage."}
              </li>
              <li>That profile snapshot is sent with each question, with or without an account. Your email, phone number and password are never sent.</li>
              <li>If the AI is unreachable, the local rule guide answers instead and says so.</li>
            </ul>
            <p className="how-it-works__note">
              An AI can be wrong. It is not a dietitian or a doctor, and it cannot diagnose or treat. For clinical
              nutrition, work with a registered dietitian.
            </p>
          </section>

          <section className="panel coach-shortcut">
            <h3>Need a different angle?</h3>
            <p>Open the training plan or log today's water while you think it over.</p>
            <div>
              <button className="text-btn" onClick={() => go("training")}>Training →</button>
              <button className="text-btn" onClick={() => go("water")}>Water →</button>
            </div>
          </section>
        </aside>
      </div>

      <Modal
        open={renameTarget !== null}
        onClose={() => {
          setRenameTarget(null);
          setRenameError(null);
        }}
        title="Rename chat"
        description="Give this conversation a name you will recognise in your history."
      >
        <form
          className="rename-form"
          onSubmit={(e) => {
            e.preventDefault();
            saveRename();
          }}
        >
          <label className="field">
            <span>Chat name</span>
            <input
              value={renameDraft}
              onChange={(e) => {
                setRenameDraft(e.target.value);
                setRenameError(null);
              }}
              maxLength={60}
              autoFocus
              placeholder="e.g. Veg protein ideas"
              aria-describedby={renameError ? "rename-error" : undefined}
            />
          </label>
          {renameError && (
            <p className="rename-form__error" id="rename-error" role="alert">
              {renameError}
            </p>
          )}
          <div className="confirm-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setRenameTarget(null);
                setRenameError(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={!renameDraft.trim()}>
              <Pencil size={14} /> Save name
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete this conversation?"
        description="The chat and its messages will be removed from your history. This cannot be undone."
      >
        {deleteTarget && (
          <div className="finish-summary">
            <div><span>Chat</span><strong>{deleteTarget.title}</strong></div>
            <div><span>Messages</span><strong>{deleteTarget.messages.length}</strong></div>
            <div><span>Started</span><strong>{relative(deleteTarget.createdAt)}</strong></div>
            <div><span>Pinned</span><strong>{deleteTarget.pinned ? "Yes" : "No"}</strong></div>
          </div>
        )}
        <div className="confirm-actions">
          <button className="btn btn--ghost" onClick={() => setDeleteTarget(null)}>
            <RotateCcw size={15} /> Keep it
          </button>
          <button className="btn btn--danger" onClick={deleteThread}>
            <Trash2 size={16} /> Delete chat
          </button>
        </div>
      </Modal>
    </div>
  );
}
