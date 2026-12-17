/**
 * Chat history checks: titling, pin ordering, thread switching, deletion,
 * caps, and the v1 → v2 migration of an existing flat chat.
 * Run with: bun scripts/verify-chat.ts
 */
import type { AppState, ChatMessage, ChatThread } from "../src/types";
import {
  MAX_MESSAGES,
  MAX_THREADS,
  activeThreadOf,
  appendMessage,
  migrateLegacyChat,
  newThread,
  removeThread,
  renameThread,
  sortThreads,
  startThread,
  threadTitle,
  togglePin,
} from "../src/lib/chat";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function blank(): AppState {
  return {
    version: 2,
    profile: null,
    onboarded: true,
    food: [],
    water: {},
    workouts: [],
    active: null,
    threads: [],
    activeThread: null,
  };
}

function msg(text: string, role: "user" | "coach" = "user", at = Date.now()): ChatMessage {
  return { id: `m${Math.random()}`, role, text, at };
}

console.log("Chat history checks");

// --- titles
check("title uses the first sentence", threadTitle("How much protein do I need? And carbs?") === "How much protein do I need…");
check("short prompt becomes the title", threadTitle("Protein") === "Protein");
check("empty text falls back", threadTitle("   ") === "New chat");
check("long title is capped", threadTitle("x".repeat(120)).length <= 47);
check("title collapses whitespace", !threadTitle("a\n\n  b   c").includes("\n"));

// --- sorting and pinning
const now = Date.now();
const older: ChatThread = { ...newThread("Older"), updatedAt: now - 5000 };
const newer: ChatThread = { ...newThread("Newer"), updatedAt: now };
const pinnedOld: ChatThread = { ...newThread("Pinned old"), updatedAt: now - 9000, pinned: true };
const sorted = sortThreads([older, newer, pinnedOld]);
check("pinned thread sorts first", sorted[0].id === pinnedOld.id);
check("recent sort is newest first", sorted[1].id === newer.id && sorted[2].id === older.id);

let state = blank();
const t1 = newThread("First");
state = { ...state, threads: [t1], activeThread: t1.id };
state = togglePin(state, t1.id);
check("pin toggles on", state.threads[0].pinned === true);
state = togglePin(state, t1.id);
check("pin toggles off", state.threads[0].pinned === false);

// --- renaming a chat
{
  const base = blank();
  const t = newThread("Protein on a veg diet");
  let st: AppState = { ...base, threads: [t, newThread("Other")], activeThread: t.id } as AppState;
  st = renameThread(st, t.id, "  High   protein   meals ");
  check("rename cleans up spacing", st.threads[0].title === "High protein meals", st.threads[0].title);
  check("rename leaves other chats alone", st.threads[1].title === "Other");
  check("rename keeps messages and pin state", st.threads[0].messages.length === t.messages.length && st.threads[0].pinned === t.pinned);
  st = renameThread(st, t.id, "   ");
  check("a blank rename is ignored", st.threads[0].title === "High protein meals");
  st = renameThread(st, t.id, "x".repeat(200));
  check("an overlong rename is capped", st.threads[0].title.length === 60);
  check("renaming an unknown chat changes nothing", renameThread(st, "nope", "Hi").threads[0].title === st.threads[0].title);
}

// --- appending without an active thread creates one
state = blank();
const emptyState = state;
check("starting a thread makes it active", (() => {
  const next = startThread(state);
  return next.threads.length === 1 && next.activeThread === next.threads[0].id;
})());
state = startThread(state);
check("active thread resolves", activeThreadOf(state)?.id === state.activeThread);

const id = state.activeThread!;
const afterFirst = appendMessage(state, msg("What should I eat for lunch?"));
const thread = activeThreadOf(afterFirst)!;
check("message lands in the active thread", thread.messages.length === 1);
check("first user message names the chat", thread.title.startsWith("What should I eat"));
check("appending bumps updatedAt", thread.updatedAt >= thread.createdAt);

const afterCoach = appendMessage(afterFirst, msg("Try chicken and rice.", "coach"));
check("coach reply appends", activeThreadOf(afterCoach)!.messages.length === 2);
check("coach reply does not rename the chat", activeThreadOf(afterCoach)!.title === thread.title);

const afterSecond = appendMessage(afterCoach, msg("And dinner?"));
check("follow-up keeps the original title", activeThreadOf(afterSecond)!.title === thread.title);

// --- caps
let long = blank();
long = startThread(long);
for (let i = 0; i < MAX_MESSAGES + 12; i += 1) long = appendMessage(long, msg(`line ${i}`));
check("messages cap at MAX_MESSAGES", activeThreadOf(long)!.messages.length === MAX_MESSAGES);
check("cap keeps the newest messages", activeThreadOf(long)!.messages.at(-1)!.text === `line ${MAX_MESSAGES + 11}`);

let many = blank();
for (let i = 0; i < MAX_THREADS + 8; i += 1) many = startThread({ ...many, threads: many.threads.map((t) => ({ ...t, messages: [msg("x")] })) });
check("threads cap at MAX_THREADS", many.threads.length === MAX_THREADS);

// --- starting another thread keeps the first
const twoThreads = startThread(afterSecond);
check("new chat adds a thread", twoThreads.threads.length === 2);
check("new chat switches active", twoThreads.activeThread !== afterSecond.activeThread);
check("previous chat is preserved", twoThreads.threads.some((t) => t.id === id && t.messages.length === 3));
check("an existing empty chat is reused", startThread(twoThreads).threads.length === 2);

// --- switching and deleting
const switched = { ...twoThreads, activeThread: id };
check("switching shows the other conversation", activeThreadOf(switched)?.messages.length === 3);

const removed = removeThread(switched, id);
check("delete removes the thread", removed.threads.length === 1);
check("deleting the active thread picks another", removed.activeThread === removed.threads[0]?.id);
const removeLast = removeThread({ ...blank(), threads: [t1], activeThread: t1.id }, t1.id);
check("deleting the last thread clears the active id", removeLast.threads.length === 0 && removeLast.activeThread === null);
check("deleting an unknown id is harmless", removeThread(switched, "nope").threads.length === 2);

// --- legacy migration
const legacy: ChatMessage[] = [
  { id: "a", role: "user", text: "How do I lose fat?", at: now - 1000 },
  { id: "b", role: "coach", text: "A small deficit.", at: now - 900, source: "ai" },
];
const migrated = migrateLegacyChat(legacy);
check("legacy chat becomes one thread", migrated.threads.length === 1);
check("legacy messages are kept", migrated.threads[0].messages.length === 2);
check("legacy active id is set", migrated.activeThread === migrated.threads[0].id);
check("legacy title comes from the first question", migrated.threads[0].title.startsWith("How do I lose fat"));
check("empty legacy chat migrates to nothing", migrateLegacyChat([]).threads.length === 0);
check("empty legacy has no active thread", migrateLegacyChat([]).activeThread === null);

// Migration must not mutate the caller's array.
const copy = [...legacy];
migrateLegacyChat(copy);
check("migration leaves its input alone", copy.length === 2);

// --- state shape sanity
check("blank state has no fake chat", emptyState.threads.length === 0);

console.log(`\n${pass}/${pass + fail} chat checks passed`);
if (fail > 0) process.exit(1);
