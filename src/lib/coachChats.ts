import type { CoachChat, CoachMessage } from "../types";

/**
 * AI Coach chat history helpers: sanitising what comes back from the browser
 * save or a backup, and the small pure edits the Coach screen makes (start a
 * chat, append a message, rename, pin, delete). Everything here is plain data
 * handling with no React or network, so the check suites can exercise it, and
 * the Worker's `cleanCoachChats` mirrors the same rules for backups.
 */

/** Most chats kept in the browser and in the backup. */
export const COACH_CHATS_MAX = 20;
/** Most recent messages kept per chat in the browser. */
export const COACH_CHAT_MAX = 60;
/** Most recent messages kept per chat in a backup (matches the Worker). */
export const COACH_BACKUP_CHAT_MAX = 40;
/** Longest reply we keep; questions are capped at 600 characters when sent. */
export const COACH_MESSAGE_MAX = 4000;
/** Longest chat title: an automatic title from the first question, or a rename. */
export const COACH_TITLE_MAX = 60;
/** Title a chat starts with before its first question names it. */
export const COACH_NEW_TITLE = "New chat";
/** Id given to the old single `coachChat` conversation when an older save is upgraded. */
export const LEGACY_CHAT_ID = "chat-legacy";

const TIME_MAX = 4102444800000;
const CHAT_ID_RE = /^[A-Za-z0-9_-]{1,48}$/;
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

/** Epoch ms clamped to a real calendar time; anything else becomes 0. */
function cleanTime(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(TIME_MAX, Math.round(value)) : 0;
}

/** One short line: control characters removed, whitespace collapsed, at most `max` characters. */
export function cleanChatLine(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(CONTROL_RE, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";
}

/** Automatic chat title from the first question: one line, cut at 60 characters with an ellipsis. */
export function chatTitleFrom(text: string, max: number = COACH_TITLE_MAX): string {
  const line = typeof text === "string" ? text.replace(CONTROL_RE, " ").replace(/\s+/g, " ").trim().slice(0, 600) : "";
  if (!line) return "";
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Keeps only well-formed coach messages: user/coach roles, clean non-empty
 * text (up to 4000 characters) and a real timestamp. Junk entries are dropped
 * and only the newest `max` messages are kept (60 in the browser, 40 in a backup).
 */
export function sanitizeCoachChat(raw: unknown, max: number = COACH_CHAT_MAX): CoachMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    if (v.role !== "user" && v.role !== "coach") continue;
    if (typeof v.text !== "string") continue;
    const text = v.text.replace(CONTROL_RE, " ").trim().slice(0, COACH_MESSAGE_MAX).trim();
    if (!text) continue;
    out.push({ role: v.role, text, at: cleanTime(v.at) });
  }
  return out.slice(-max);
}

/** Pinned chats first, then the most recently updated; ties break on age and id so the order is stable. */
export function sortCoachChats(chats: CoachChat[]): CoachChat[] {
  return [...chats].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) ||
      b.updatedAt - a.updatedAt ||
      b.createdAt - a.createdAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** The title a chat should show: its own clean title, or one taken from its first question. */
function chatTitle(title: unknown, messages: CoachMessage[]): string {
  const given = cleanChatLine(title, COACH_TITLE_MAX);
  if (given) return given;
  const first = messages.find((m) => m.role === "user");
  return (first && chatTitleFrom(first.text)) || COACH_NEW_TITLE;
}

/** Upgrades the old single `coachChat` conversation into one history entry. */
export function legacyCoachChat(raw: unknown): CoachChat[] {
  const messages = sanitizeCoachChat(raw);
  if (!messages.length) return [];
  const firstAt = messages.find((m) => m.at > 0)?.at ?? 0;
  const lastAt = [...messages].reverse().find((m) => m.at > 0)?.at ?? firstAt;
  return [
    {
      id: LEGACY_CHAT_ID,
      title: chatTitle("", messages),
      messages,
      pinned: false,
      createdAt: firstAt,
      updatedAt: Math.max(firstAt, lastAt),
    },
  ];
}

/**
 * Keeps only well-formed chats: a valid unique id, a clean title (taken from
 * the first question when blank), user/coach messages only, the newest
 * `messageMax` messages per chat and at most 20 chats. An older save that only
 * has the single `coachChat` conversation is upgraded into one chat. The result
 * is always sorted (pinned first, then most recent), so the same history always
 * compares equal to its backup.
 */
export function sanitizeCoachChats(raw: unknown, legacy?: unknown, messageMax: number = COACH_CHAT_MAX): CoachChat[] {
  let chats: CoachChat[] = [];
  if (Array.isArray(raw)) {
    const seen = new Set<string>();
    for (const item of raw) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const v = item as Record<string, unknown>;
      const id = typeof v.id === "string" ? v.id.trim() : "";
      if (!CHAT_ID_RE.test(id) || seen.has(id)) continue;
      const messages = sanitizeCoachChat(v.messages, messageMax);
      if (!messages.length) continue; // chats only exist once they have a message
      const createdAt = cleanTime(v.createdAt);
      const updatedAt = Math.max(cleanTime(v.updatedAt), createdAt, messages[messages.length - 1].at);
      seen.add(id);
      chats.push({ id, title: chatTitle(v.title, messages), messages, pinned: v.pinned === true, createdAt, updatedAt });
    }
  }
  if (!chats.length) chats = legacyCoachChat(legacy);
  return sortCoachChats(chats).slice(0, COACH_CHATS_MAX);
}

/** The chat with this id, or null when it is missing (for example after a delete on another device). */
export function findCoachChat(chats: CoachChat[], id: string | null | undefined): CoachChat | null {
  return (id && chats.find((c) => c.id === id)) || null;
}

/** The chat that opens by default: the first pinned chat, otherwise the most recently updated one. */
export function defaultCoachChat(chats: CoachChat[]): CoachChat | null {
  return sortCoachChats(chats)[0] ?? null;
}

/**
 * Starts a new chat with the question as its first user message. Returns the
 * same list when the id is unusable or already taken, the question is blank,
 * or the person already keeps 20 chats.
 */
export function startCoachChat(chats: CoachChat[], id: string, now: number, question: string): CoachChat[] {
  const text = cleanChatLine(question, 600);
  if (!CHAT_ID_RE.test(id) || !text || chats.some((c) => c.id === id) || chats.length >= COACH_CHATS_MAX) return chats;
  const at = cleanTime(now);
  const chat: CoachChat = {
    id,
    title: chatTitleFrom(text) || COACH_NEW_TITLE,
    messages: [{ role: "user", text, at }],
    pinned: false,
    createdAt: at,
    updatedAt: at,
  };
  return sortCoachChats([...chats, chat]);
}

/**
 * Appends one message to an existing chat: keeps the newest 60 messages, gives
 * a chat still called "New chat" its title from the first question, bumps the
 * chat to the top of the unpinned list and leaves the other chats untouched.
 * A reply for a chat that no longer exists (deleted while waiting) is dropped.
 */
export function appendChatMessage(chats: CoachChat[], chatId: string, message: CoachMessage): CoachChat[] {
  let changed = false;
  const next = chats.map((c) => {
    if (c.id !== chatId) return c;
    const text = typeof message.text === "string" ? message.text.replace(CONTROL_RE, " ").trim().slice(0, COACH_MESSAGE_MAX).trim() : "";
    if (!text) return c;
    changed = true;
    const at = cleanTime(message.at);
    const messages = [...c.messages, { role: message.role, text, at }].slice(-COACH_CHAT_MAX);
    const title = c.title === COACH_NEW_TITLE && message.role === "user" ? chatTitleFrom(text) || COACH_NEW_TITLE : c.title;
    return { ...c, title, messages, updatedAt: Math.max(c.updatedAt, at) };
  });
  return changed ? sortCoachChats(next) : chats;
}

/** Renames a chat (blank titles are ignored and the title is capped at 60 characters). Renaming keeps its place in the list. */
export function renameCoachChat(chats: CoachChat[], chatId: string, rawTitle: string): CoachChat[] {
  const title = cleanChatLine(rawTitle, COACH_TITLE_MAX);
  if (!title) return chats;
  let changed = false;
  const next = chats.map((c) => {
    if (c.id !== chatId || c.title === title) return c;
    changed = true;
    return { ...c, title };
  });
  return changed ? next : chats;
}

/** Pins or unpins a chat; pinned chats move to the top of the history. */
export function setCoachChatPinned(chats: CoachChat[], chatId: string, pinned: boolean): CoachChat[] {
  if (!chats.some((c) => c.id === chatId && c.pinned !== pinned)) return chats;
  return sortCoachChats(chats.map((c) => (c.id === chatId ? { ...c, pinned } : c)));
}

/** Removes a chat from the history. */
export function removeCoachChat(chats: CoachChat[], chatId: string): CoachChat[] {
  return chats.filter((c) => c.id !== chatId);
}
