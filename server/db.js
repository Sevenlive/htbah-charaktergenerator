import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'htbah.db');

export function createDatabase(dbPath = DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT 'HTBAH-Session',
      gm_token TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      combat_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      session_code TEXT NOT NULL,
      data_json TEXT NOT NULL,
      owner_token TEXT,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (session_code) REFERENCES sessions(code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS rolls (
      id TEXT PRIMARY KEY,
      session_code TEXT NOT NULL,
      data_json TEXT NOT NULL,
      is_secret INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (session_code) REFERENCES sessions(code) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_characters_session ON characters(session_code);
    CREATE INDEX IF NOT EXISTS idx_rolls_session ON rolls(session_code, created_at DESC);
  `);

  function generateSessionCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += alphabet[bytes[i] % alphabet.length];
      }
      const existing = db.prepare('SELECT code FROM sessions WHERE code = ?').get(code);
      if (!existing) return code;
    }
    return crypto.randomBytes(4).toString('hex').toUpperCase();
  }

  function createSession({ name = 'Neue Runde', settings } = {}) {
    const code = generateSessionCode();
    const gmToken = crypto.randomBytes(18).toString('base64url');
    const now = Date.now();
    const defaultSettings = {
      defaultSkillPoints: Number(settings?.defaultSkillPoints) || 400,
      enableTraitsModule: settings?.enableTraitsModule !== false,
    };
    const defaultCombat = {
      round: 1,
      activeIndex: 0,
      participants: [],
    };

    db.prepare(
      `INSERT INTO sessions (code, name, gm_token, settings_json, combat_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      code,
      String(name).slice(0, 80) || 'Neue Runde',
      gmToken,
      JSON.stringify(defaultSettings),
      JSON.stringify(defaultCombat),
      now,
      now
    );

    return {
      code,
      name: String(name).slice(0, 80) || 'Neue Runde',
      gmToken,
      settings: defaultSettings,
      combat: defaultCombat,
      createdAt: now,
      updatedAt: now,
    };
  }

  function getSessionRow(code) {
    return db
      .prepare('SELECT * FROM sessions WHERE code = ?')
      .get(String(code || '').toUpperCase().trim());
  }

  function getSessionSnapshot(code, { isGm = false } = {}) {
    const row = getSessionRow(code);
    if (!row) return null;

    const charRows = db
      .prepare('SELECT id, data_json, updated_at FROM characters WHERE session_code = ? ORDER BY updated_at ASC')
      .all(row.code);

    const characters = charRows.map((c) => JSON.parse(c.data_json));

    const rollRows = isGm
      ? db
          .prepare('SELECT data_json, is_secret FROM rolls WHERE session_code = ? ORDER BY created_at DESC LIMIT 40')
          .all(row.code)
      : db
          .prepare('SELECT data_json, is_secret FROM rolls WHERE session_code = ? AND is_secret = 0 ORDER BY created_at DESC LIMIT 40')
          .all(row.code);

    const rolls = rollRows.map((r) => ({
      ...JSON.parse(r.data_json),
      isSecret: Boolean(r.is_secret),
    }));

    return {
      code: row.code,
      name: row.name,
      role: isGm ? 'gm' : 'player',
      settings: JSON.parse(row.settings_json),
      combat: JSON.parse(row.combat_json),
      characters,
      rolls,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  function isValidGmToken(code, token) {
    if (!token) return false;
    const row = getSessionRow(code);
    if (!row) return false;
    const a = Buffer.from(String(row.gm_token));
    const b = Buffer.from(String(token));
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function updateSessionMeta(code, { name, settings, combat }) {
    const row = getSessionRow(code);
    if (!row) return null;
    const nextName = name !== undefined ? String(name).slice(0, 80) || row.name : row.name;
    const nextSettings = settings !== undefined ? settings : JSON.parse(row.settings_json);
    const nextCombat = combat !== undefined ? combat : JSON.parse(row.combat_json);
    const now = Date.now();

    db.prepare(
      `UPDATE sessions
       SET name = ?, settings_json = ?, combat_json = ?, updated_at = ?
       WHERE code = ?`
    ).run(nextName, JSON.stringify(nextSettings), JSON.stringify(nextCombat), now, row.code);

    return {
      code: row.code,
      name: nextName,
      settings: nextSettings,
      combat: nextCombat,
      updatedAt: now,
    };
  }

  function upsertCharacter(code, character, ownerToken = null) {
    const row = getSessionRow(code);
    if (!row) return null;
    const now = Date.now();
    const id = String(character.id || 'ch_' + crypto.randomBytes(6).toString('hex'));
    const normalized = {
      ...character,
      id,
      updatedAt: now,
    };

    const existing = db
      .prepare('SELECT id, owner_token FROM characters WHERE id = ? AND session_code = ?')
      .get(id, row.code);

    if (existing) {
      db.prepare('UPDATE characters SET data_json = ?, updated_at = ? WHERE id = ? AND session_code = ?').run(
        JSON.stringify(normalized),
        now,
        id,
        row.code
      );
    } else {
      db.prepare(
        `INSERT INTO characters (id, session_code, data_json, owner_token, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(id, row.code, JSON.stringify(normalized), ownerToken, now);
    }

    db.prepare('UPDATE sessions SET updated_at = ? WHERE code = ?').run(now, row.code);
    return normalized;
  }

  function deleteCharacter(code, characterId) {
    const row = getSessionRow(code);
    if (!row) return false;
    const now = Date.now();
    const result = db
      .prepare('DELETE FROM characters WHERE id = ? AND session_code = ?')
      .run(String(characterId), row.code);

    // Auch aus dem Kampf-Tracker entfernen
    const combat = JSON.parse(row.combat_json);
    const nextParticipants = (combat.participants || []).filter(
      (p) => p.sourceCharId !== String(characterId)
    );
    if (nextParticipants.length !== (combat.participants || []).length) {
      combat.participants = nextParticipants;
      combat.activeIndex = Math.min(combat.activeIndex || 0, Math.max(0, nextParticipants.length - 1));
      db.prepare('UPDATE sessions SET combat_json = ?, updated_at = ? WHERE code = ?').run(
        JSON.stringify(combat),
        now,
        row.code
      );
    } else {
      db.prepare('UPDATE sessions SET updated_at = ? WHERE code = ?').run(now, row.code);
    }

    return result.changes > 0;
  }

  function addRoll(code, roll, isSecret = false) {
    const row = getSessionRow(code);
    if (!row) return null;
    const now = Date.now();
    const id = String(roll.id || 'rl_' + crypto.randomBytes(6).toString('hex'));
    const entry = {
      ...roll,
      id,
      isSecret: Boolean(isSecret),
      createdAt: now,
    };

    db.prepare(
      `INSERT INTO rolls (id, session_code, data_json, is_secret, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(id, row.code, JSON.stringify(entry), isSecret ? 1 : 0, now);

    // Maximal 100 letzte Würfe pro Session aufheben
    db.prepare(
      `DELETE FROM rolls WHERE session_code = ? AND id NOT IN (
         SELECT id FROM rolls WHERE session_code = ? ORDER BY created_at DESC LIMIT 100
       )`
    ).run(row.code, row.code);

    db.prepare('UPDATE sessions SET updated_at = ? WHERE code = ?').run(now, row.code);
    return entry;
  }

  return {
    db,
    createSession,
    getSessionRow,
    getSessionSnapshot,
    isValidGmToken,
    updateSessionMeta,
    upsertCharacter,
    deleteCharacter,
    addRoll,
    close: () => db.close(),
  };
}
