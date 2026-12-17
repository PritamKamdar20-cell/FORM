import type { AccountStore, AccountUser, Identity, StoredCode, StoredState } from "../shared/account";

/** Minimal D1 surface so this file type-checks without Cloudflare types installed. */
export interface D1Like {
  prepare(query: string): {
    bind(...values: unknown[]): { run(): Promise<unknown>; first<T = unknown>(): Promise<T | null>; all<T = unknown>(): Promise<{ results: T[] }> };
    run(): Promise<unknown>;
    first<T = unknown>(): Promise<T | null>;
  };
  exec(query: string): Promise<unknown>;
}

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  password_hash: string;
  verified: number;
  created_at: number;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     email TEXT,
     phone TEXT,
     password_hash TEXT NOT NULL,
     verified INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (email)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_phone_idx ON users (phone)`,
  `CREATE TABLE IF NOT EXISTS verifications (
     user_id TEXT PRIMARY KEY,
     code_hash TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     attempts INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS states (
     user_id TEXT PRIMARY KEY,
     json TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
];

let ready: Promise<void> | null = null;

async function migrate(db: D1Like): Promise<void> {
  for (const statement of SCHEMA) await db.prepare(statement).run();
  // Older deployments created users with a required, unique email column.
  await db.prepare("ALTER TABLE users ADD COLUMN phone TEXT").run().catch(() => undefined);
  await db.prepare("ALTER TABLE users ADD COLUMN verified INTEGER NOT NULL DEFAULT 0").run().catch(() => undefined);
}

const rowToUser = (row: UserRow): AccountUser => ({
  id: row.id,
  email: row.email,
  phone: row.phone,
  verified: Boolean(row.verified),
  createdAt: row.created_at,
});

export function d1Store(db: D1Like): AccountStore {
  ready ??= migrate(db).catch((error) => {
    ready = null;
    throw error;
  });

  const lookup = async (identity: Identity): Promise<UserRow | null> => {
    const column = identity.phone ? "phone" : "email";
    const value = identity.phone ?? identity.email;
    if (!value) return null;
    return db
      .prepare(`SELECT id, email, phone, password_hash, verified, created_at FROM users WHERE ${column} = ?`)
      .bind(value)
      .first<UserRow>();
  };

  return {
    async createUser(identity, passwordHash) {
      await ready;
      const column = identity.phone ? "phone" : "email";
      const value = identity.phone ?? identity.email;
      if (!value) return null;
      const existing = await db.prepare(`SELECT id FROM users WHERE ${column} = ?`).bind(value).first<{ id: string }>();
      if (existing) return null;
      const id = crypto.randomUUID();
      const createdAt = Date.now();
      await db
        .prepare("INSERT INTO users (id, email, phone, password_hash, verified, created_at) VALUES (?, ?, ?, ?, 0, ?)")
        .bind(id, identity.email, identity.phone, passwordHash, createdAt)
        .run();
      return { id, email: identity.email, phone: identity.phone, verified: false, createdAt };
    },

    async userByIdentity(identity) {
      await ready;
      const row = await lookup(identity);
      if (!row) return null;
      return { user: rowToUser(row), passwordHash: row.password_hash };
    },

    async userById(id) {
      await ready;
      const row = await db
        .prepare("SELECT id, email, phone, password_hash, verified, created_at FROM users WHERE id = ?")
        .bind(id)
        .first<UserRow>();
      return row ? rowToUser(row) : null;
    },

    async markVerified(userId) {
      await ready;
      await db.prepare("UPDATE users SET verified = 1 WHERE id = ?").bind(userId).run();
    },

    async putCode(userId, code) {
      await ready;
      await db
        .prepare(
          "INSERT INTO verifications (user_id, code_hash, expires_at, attempts) VALUES (?, ?, ?, 0) ON CONFLICT(user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0",
        )
        .bind(userId, code.codeHash, code.expiresAt)
        .run();
    },

    async getCode(userId) {
      await ready;
      const row = await db
        .prepare("SELECT code_hash, expires_at, attempts FROM verifications WHERE user_id = ?")
        .bind(userId)
        .first<{ code_hash: string; expires_at: number; attempts: number }>();
      if (!row) return null;
      const code: StoredCode = { codeHash: row.code_hash, expiresAt: row.expires_at, attempts: row.attempts };
      return code;
    },

    async bumpCodeAttempt(userId) {
      await ready;
      await db.prepare("UPDATE verifications SET attempts = attempts + 1 WHERE user_id = ?").bind(userId).run();
    },

    async clearCode(userId) {
      await ready;
      await db.prepare("DELETE FROM verifications WHERE user_id = ?").bind(userId).run();
    },

    async createSession(tokenHash, userId, expiresAt) {
      await ready;
      await db.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
      await db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
        .bind(tokenHash, userId, expiresAt)
        .run();
    },

    async sessionUser(tokenHash) {
      await ready;
      const row = await db
        .prepare(
          "SELECT u.id, u.email, u.phone, u.verified, u.created_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?",
        )
        .bind(tokenHash, Date.now())
        .first<{ id: string; email: string | null; phone: string | null; verified: number; created_at: number }>();
      if (!row) return null;
      return { id: row.id, email: row.email, phone: row.phone, verified: Boolean(row.verified), createdAt: row.created_at };
    },

    async deleteSession(tokenHash) {
      await ready;
      await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    },

    async getState(userId) {
      await ready;
      const row = await db
        .prepare("SELECT json, updated_at FROM states WHERE user_id = ?")
        .bind(userId)
        .first<{ json: string; updated_at: number }>();
      if (!row) return null;
      const stored: StoredState = { json: row.json, updatedAt: row.updated_at };
      return stored;
    },

    async putState(userId, json, updatedAt) {
      await ready;
      await db
        .prepare(
          "INSERT INTO states (user_id, json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at",
        )
        .bind(userId, json, updatedAt)
        .run();
    },

    async deleteUser(userId) {
      await ready;
      await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM verifications WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM states WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
    },
  };
}
