import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const sortable = { created: "created_at", title: "title" };

export function open(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, name TEXT UNIQUE, salt BLOB, hash BLOB);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS resets (token TEXT PRIMARY KEY, account INTEGER, expires INTEGER);
    CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, account INTEGER, title TEXT, body TEXT, created_at INTEGER);
  `);

  const digest = (password, salt) => scryptSync(password, salt, 32);
  const token = () => randomBytes(24).toString("base64url");

  return {
    addAccount(name, password) {
      const salt = randomBytes(16);
      return db.prepare("INSERT INTO accounts (name, salt, hash) VALUES (?, ?, ?)").run(name, salt, digest(password, salt)).lastInsertRowid;
    },
    accountByName: (name) => db.prepare("SELECT * FROM accounts WHERE name = ?").get(name),
    checkPassword(account, password) {
      return timingSafeEqual(digest(password, account.salt), account.hash);
    },
    setPassword(id, password) {
      const salt = randomBytes(16);
      db.prepare("UPDATE accounts SET salt = ?, hash = ? WHERE id = ?").run(salt, digest(password, salt), id);
      db.prepare("DELETE FROM sessions WHERE account = ?").run(id);
    },
    addSession(account) {
      const value = token();
      db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(value, account, Date.now() + 8 * 3600_000);
      return value;
    },
    accountBySession: (value) =>
      db.prepare("SELECT account FROM sessions WHERE token = ? AND expires > ?").get(value, Date.now())?.account,
    addReset(account) {
      const value = token();
      db.prepare("INSERT INTO resets VALUES (?, ?, ?)").run(value, account, Date.now() + 3600_000);
      return value;
    },
    takeReset(value) {
      return db.prepare("DELETE FROM resets WHERE token = ? AND expires > ? RETURNING account").get(value, Date.now())?.account;
    },
    addNote: (account, title, body) =>
      db.prepare("INSERT INTO notes (account, title, body, created_at) VALUES (?, ?, ?, ?)").run(account, title, body, Date.now()).lastInsertRowid,
    note: (id) => db.prepare("SELECT * FROM notes WHERE id = ?").get(id),
    listNotes(account, sort, descending) {
      const column = Object.hasOwn(sortable, sort) ? sortable[sort] : "id";
      return db.prepare(`SELECT id, title, created_at FROM notes WHERE account = ? ORDER BY ${column} ${descending ? "DESC" : "ASC"}`).all(account);
    },
    removeNote: (account, id) => db.prepare("DELETE FROM notes WHERE id = ? AND account = ?").run(id, account).changes > 0,
  };
}
