import type { AppState, ChatMessage, ChatThread } from "../types";
import { uid } from "./calc";

export const MAX_THREADS = 40;
export const MAX_MESSAGES = 60;

export function threadTitle(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  const sentence = clean.split(/[.?!]/)[0] ?? clean;
  const title = (sentence.length >= 12 ? sentence : clean).slice(0, 46).trim();
  return title.length < clean.length ? `${title.replace(/[,;:\s]+$/, "")}…` : title;
}

export function newThread(title = "New chat", now = Date.now()): ChatThread {
  return { id: uid("thread"), title, createdAt: now, updatedAt: now, pinned: false, messages: [] };
}

/** Pinned first, then most recently used. */
export function sortThreads(threads: ChatThread[]): ChatThread[] {
  return [...threads].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
}

export function activeThreadOf(state: AppState): ChatThread | null {
  if (!state.activeThread) return null;
  return state.threads.find((t) => t.id === state.activeThread) ?? null;
}

/** Apply a change to the active thread, creating one when needed. */
export function withThread(
  state: AppState,
  change: (thread: ChatThread) => ChatThread,
): AppState {
  const current = activeThreadOf(state);
  if (!current) {
    const created = change(newThread());
    return { ...state, threads: [created, ...state.threads].slice(0, MAX_THREADS), activeThread: created.id };
  }
  return {
    ...state,
    threads: state.threads.map((t) => (t.id === current.id ? change(t) : t)),
  };
}

export function appendMessage(state: AppState, message: ChatMessage): AppState {
  return withThread(state, (t) => {
    const messages = [...t.messages, message].slice(-MAX_MESSAGES);
    const firstUser = messages.find((m) => m.role === "user");
    const title = t.messages.some((m) => m.role === "user") || message.role !== "user"
      ? t.title
      : threadTitle(message.text);
    return {
      ...t,
      title: t.title === "New chat" && firstUser ? title : t.title,
      messages,
      updatedAt: message.at,
    };
  });
}

export function togglePin(state: AppState, id: string): AppState {
  return {
    ...state,
    threads: state.threads.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t)),
  };
}

export const MAX_TITLE = 60;

/** Rename a conversation. Blank names are ignored; long ones are trimmed. */
export function renameThread(state: AppState, id: string, title: string): AppState {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE).trim();
  if (!clean) return state;
  return {
    ...state,
    threads: state.threads.map((t) => (t.id === id ? { ...t, title: clean } : t)),
  };
}

export function removeThread(state: AppState, id: string): AppState {
  const threads = state.threads.filter((t) => t.id !== id);
  const nextActive = state.activeThread === id ? sortThreads(threads)[0]?.id ?? null : state.activeThread;
  return { ...state, threads, activeThread: nextActive };
}

export function startThread(state: AppState, title = "New chat"): AppState {
  const existingEmpty = state.threads.find((t) => t.messages.length === 0);
  if (existingEmpty) return { ...state, activeThread: existingEmpty.id };
  const thread = newThread(title);
  return { ...state, threads: [thread, ...state.threads].slice(0, MAX_THREADS), activeThread: thread.id };
}

/** v1 stored one flat chat; keep it as the first conversation. */
export function migrateLegacyChat(chat: ChatMessage[]): Pick<AppState, "threads" | "activeThread"> {
  if (!chat.length) return { threads: [], activeThread: null };
  const firstUser = chat.find((m) => m.role === "user");
  const thread: ChatThread = {
    id: uid("thread"),
    title: firstUser ? threadTitle(firstUser.text) : "Earlier chat",
    createdAt: chat[0].at,
    updatedAt: chat[chat.length - 1].at,
    pinned: false,
    messages: chat.slice(-MAX_MESSAGES),
  };
  return { threads: [thread], activeThread: thread.id };
}
