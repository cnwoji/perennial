import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Open the database and create the tables the first time
export function openDatabase(file) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;

    -- One row per person
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY,
      username      TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      cycle_length  INTEGER NOT NULL DEFAULT 28,
      period_length INTEGER NOT NULL DEFAULT 5,
      last_start    TEXT
    );

    -- One row per login. Deleting a user also deletes their logins.
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );

    -- One row per person per day
    CREATE TABLE IF NOT EXISTS entries (
      user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day      TEXT NOT NULL,
      flow     INTEGER NOT NULL DEFAULT 0,
      mood     TEXT,
      energy   INTEGER NOT NULL DEFAULT 3,
      symptoms TEXT NOT NULL DEFAULT '[]',
      note     TEXT NOT NULL DEFAULT '',
      PRIMARY KEY (user_id, day)
    );
  `);
  return db;
}
