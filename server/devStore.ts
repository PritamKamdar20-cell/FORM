/**
 * Dev-only account store: a JSON file under .data/.
 * Keeps the preview honest about real server-side auth without needing D1 locally.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import type { AccountStore, AccountUser, Identity, StoredCode, StoredState } from "../shared/account.ts";

interface UserRecord extends AccountUser {
  passwordHash: string;
}

interface SessionRecord {
  userId: string;
  expiresAt: number;
}

interface Database {
  users: UserRecord[];
  sessions: Record<string, SessionRecord>;
  states: Record<string, StoredState>;
  codes: Record<string, StoredCode>;
}

const FILE = resolve(process.cwd(), ".data/accounts.json");

function blank(): Database {
  return { users: [], sessions: {}, states: {}, codes: {} };
}

function read(): Database {
  try {
    if (!existsSync(FILE)) return blank();
    const parsed = JSON.parse(readFileSync(FILE, "utf8")) as Partial<Database>;
    return {
      users: (Array.isArray(parsed.users) ? parsed.users : []).map((u) => ({
        ...u,
        phone: u.phone ?? null,
        verified: u.verified ?? Boolean(u.email),
      })),
      sessions: parsed.sessions ?? {},
      states: parsed.states ?? {},
      codes: parsed.codes ?? {},
    };
  } catch {
    return blank();
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialise writes, then swap the file atomically. */
function mutate<T>(fn: (db: Database) => T): Promise<T> {
  const run = queue.then(() => {
    const db = read();
    const result = fn(db);
    mkdirSync(dirname(FILE), { recursive: true });
    const tmp = `${FILE}.tmp`;
    writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 });
    renameSync(tmp, FILE);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

const publicUser = (u: UserRecord): AccountUser => ({
  id: u.id,
  email: u.email,
  phone: u.phone,
  verified: u.verified,
  createdAt: u.createdAt,
});

export function fileStore(): AccountStore {
  return {
    createUser(identity: Identity, passwordHash) {
      return mutate((db) => {
        const exists = db.users.some((u) =>
          identity.phone ? u.phone === identity.phone : u.email === identity.email,
        );
        if (exists) return null;
        const user: UserRecord = {
          id: randomUUID(),
          email: identity.email,
          phone: identity.phone,
          verified: false,
          passwordHash,
          createdAt: Date.now(),
        };
        db.users.push(user);
        return publicUser(user);
      });
    },

    userByIdentity(identity) {
      return mutate((db) => {
        const found = db.users.find((u) =>
          identity.phone ? u.phone === identity.phone : u.email === identity.email,
        );
        if (!found) return null;
        return { user: publicUser(found), passwordHash: found.passwordHash };
      });
    },

    userById(id) {
      return mutate((db) => {
        const found = db.users.find((u) => u.id === id);
        return found ? publicUser(found) : null;
      });
    },

    markVerified(userId) {
      return mutate((db) => {
        const found = db.users.find((u) => u.id === userId);
        if (found) found.verified = true;
        delete db.codes[userId];
      });
    },

    putCode(userId, code) {
      return mutate((db) => {
        db.codes[userId] = code;
      });
    },

    getCode(userId) {
      return mutate((db) => db.codes[userId] ?? null);
    },

    bumpCodeAttempt(userId) {
      return mutate((db) => {
        const found = db.codes[userId];
        if (found) found.attempts += 1;
      });
    },

    clearCode(userId) {
      return mutate((db) => {
        delete db.codes[userId];
      });
    },

    createSession(tokenHash, userId, expiresAt) {
      return mutate((db) => {
        const now = Date.now();
        for (const [hash, session] of Object.entries(db.sessions)) {
          if (session.expiresAt < now) delete db.sessions[hash];
        }
        db.sessions[tokenHash] = { userId, expiresAt };
      });
    },

    sessionUser(tokenHash) {
      return mutate((db) => {
        const session = db.sessions[tokenHash];
        if (!session || session.expiresAt < Date.now()) return null;
        const user = db.users.find((u) => u.id === session.userId);
        return user ? publicUser(user) : null;
      });
    },

    deleteSession(tokenHash) {
      return mutate((db) => {
        delete db.sessions[tokenHash];
      });
    },

    getState(userId) {
      return mutate((db) => db.states[userId] ?? null);
    },

    putState(userId, json, updatedAt) {
      return mutate((db) => {
        db.states[userId] = { json, updatedAt };
      });
    },

    deleteUser(userId) {
      return mutate((db) => {
        db.users = db.users.filter((u) => u.id !== userId);
        db.sessions = Object.fromEntries(Object.entries(db.sessions).filter(([, s]) => s.userId !== userId));
        delete db.states[userId];
        delete db.codes[userId];
      });
    },
  };
}
