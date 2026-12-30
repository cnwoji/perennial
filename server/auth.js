import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);
const strength = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
export const loginDays = 30;

// Passwords are scrambled before saving, so the real one is never stored
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64, strength);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

// Used when a username does not exist, so both cases take the same time
const fakeHash = await hashPassword(randomBytes(16).toString("hex"));

export async function checkPassword(password, saved = fakeHash) {
  const [salt, key] = saved.split(":").map((part) => Buffer.from(part, "hex"));
  const attempt = await scryptAsync(password, salt, 64, strength);
  return timingSafeEqual(attempt, key);
}

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

// The browser keeps the token. The database only keeps a scrambled copy.
export function startSession(db, userId) {
  const token = randomBytes(32).toString("hex");
  const expires = Date.now() + loginDays * 86400000;
  db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(hashToken(token), userId, expires);
  return token;
}

export function findUser(db, token) {
  if (!token) return undefined;
  return db.prepare(`
    SELECT users.* FROM users
    JOIN sessions ON sessions.user_id = users.id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(hashToken(token), Date.now());
}

export function endSession(db, token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}

// Slow down anyone guessing passwords: a set number of tries, then a wait
export function createLimiter(maxTries, waitMs) {
  const tries = new Map();
  return {
    blocked(name) {
      const record = tries.get(name);
      if (record && record.until < Date.now()) tries.delete(name);
      return (tries.get(name)?.count ?? 0) >= maxTries;
    },
    add(name) {
      // Clear out old records so the list cannot grow forever
      if (tries.size > 5000) {
        for (const [key, record] of tries) if (record.until < Date.now()) tries.delete(key);
      }
      const record = tries.get(name) ?? { count: 0, until: Date.now() + waitMs };
      record.count += 1;
      tries.set(name, record);
    },
    clear: (name) => tries.delete(name),
  };
}
