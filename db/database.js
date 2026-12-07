/**
 * database.js
 * Opens the SQLite database (better-sqlite3), enforces foreign keys,
 * and creates the tables from schema.sql when they do not exist yet.
 *
 * Usage:
 *   import { initDb, getDb } from './database.js';
 *   initDb();                      // once, at server start-up
 *   const db = getDb();
 *   db.prepare('SELECT * FROM services WHERE id = ?').get(1);
 *
 * Tests can use an isolated in-memory database:
 *   DB_PATH=:memory: node --test
 */

import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const __dirname = import.meta.dirname;

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'workshop.db');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

let db = null;

/** Returns the single shared connection, creating it on first use. */
function getDb() {
  if (db) return db;

  if (DB_PATH !== ':memory:') {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  }

  db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');  // safer, faster file-based writes
  db.pragma('foreign_keys = ON');   // SQLite ignores foreign keys unless enabled per connection
  return db;
}

/**
 * Creates the tables if they are missing.
 * schema.sql starts with DROP TABLE statements, so it is only run when the
 * database is empty (or when reset is true) so existing data is never wiped
 * by a normal server restart.
 */
function initDb({ reset = false } = {}) {
  const database = getDb();

  const tablesExist = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get();

  if (reset || !tablesExist) {
    database.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  }
  return database;
}

/** Closes the connection (used by tests and on shutdown). */
function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

export { getDb, initDb, closeDb, DB_PATH };