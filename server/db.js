import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'farm_assist.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS farmer_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT 'Farmer',
    phone TEXT DEFAULT '',
    village TEXT DEFAULT 'Mahadevapura',
    district TEXT DEFAULT 'Bengaluru Urban',
    state TEXT DEFAULT 'Karnataka',
    pincode TEXT DEFAULT '560048',
    land_area_acres REAL DEFAULT 2.5,
    soil_type TEXT DEFAULT 'Red Loam',
    preferred_crops TEXT DEFAULT '["Rice","Ragi","Tomato"]',
    language TEXT DEFAULT 'en',
    voice_enabled INTEGER DEFAULT 1,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  INSERT OR IGNORE INTO farmer_profile (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS prediction_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    module TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT DEFAULT '',
    input_json TEXT NOT NULL,
    result_json TEXT NOT NULL,
    is_saved INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS feedback_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    contact TEXT DEFAULT '',
    category TEXT DEFAULT 'General',
    message TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

export function getProfile() {
  const row = db.prepare('SELECT * FROM farmer_profile WHERE id = 1').get();
  return {
    ...row,
    preferred_crops: JSON.parse(row.preferred_crops || '[]'),
    voice_enabled: Boolean(row.voice_enabled),
  };
}

export function updateProfile(data) {
  const current = getProfile();
  const next = {
    name: data.name ?? current.name,
    phone: data.phone ?? current.phone,
    village: data.village ?? current.village,
    district: data.district ?? current.district,
    state: data.state ?? current.state,
    pincode: data.pincode ?? current.pincode,
    land_area_acres: Number(data.land_area_acres ?? current.land_area_acres),
    soil_type: data.soil_type ?? current.soil_type,
    preferred_crops: JSON.stringify(Array.isArray(data.preferred_crops) ? data.preferred_crops : current.preferred_crops),
    language: data.language ?? current.language,
    voice_enabled: data.voice_enabled !== undefined ? (data.voice_enabled ? 1 : 0) : (current.voice_enabled ? 1 : 0),
  };

  db.prepare(`
    UPDATE farmer_profile SET
      name = ?, phone = ?, village = ?, district = ?, state = ?, pincode = ?,
      land_area_acres = ?, soil_type = ?, preferred_crops = ?, language = ?,
      voice_enabled = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1
  `).run(
    next.name,
    next.phone,
    next.village,
    next.district,
    next.state,
    next.pincode,
    next.land_area_acres,
    next.soil_type,
    next.preferred_crops,
    next.language,
    next.voice_enabled
  );

  return getProfile();
}

export function addPredictionHistory({ module, title, location = '', input, result, isSaved = false }) {
  const info = db
    .prepare(
      'INSERT INTO prediction_history (module, title, location, input_json, result_json, is_saved) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .run(module, title, location, JSON.stringify(input), JSON.stringify(result), isSaved ? 1 : 0);
  return getPredictionById(info.lastInsertRowid);
}

export function getPredictionById(id) {
  const row = db.prepare('SELECT * FROM prediction_history WHERE id = ?').get(id);
  if (!row) return null;
  return {
    id: row.id,
    module: row.module,
    title: row.title,
    location: row.location,
    input: JSON.parse(row.input_json),
    result: JSON.parse(row.result_json),
    is_saved: Boolean(row.is_saved),
    created_at: row.created_at,
  };
}

export function listPredictions({ savedOnly = false, module = null, limit = 50 } = {}) {
  let sql = 'SELECT * FROM prediction_history WHERE 1=1';
  const params = [];
  if (savedOnly) {
    sql += ' AND is_saved = 1';
  }
  if (module) {
    sql += ' AND module = ?';
    params.push(module);
  }
  sql += ' ORDER BY id DESC LIMIT ?';
  params.push(limit);

  return db
    .prepare(sql)
    .all(...params)
    .map((row) => ({
      id: row.id,
      module: row.module,
      title: row.title,
      location: row.location,
      input: JSON.parse(row.input_json),
      result: JSON.parse(row.result_json),
      is_saved: Boolean(row.is_saved),
      created_at: row.created_at,
    }));
}

export function toggleSavedPrediction(id, saved) {
  db.prepare('UPDATE prediction_history SET is_saved = ? WHERE id = ?').run(saved ? 1 : 0, id);
  return getPredictionById(id);
}

export function deletePrediction(id) {
  db.prepare('DELETE FROM prediction_history WHERE id = ?').run(id);
}

export function saveFeedback({ name, contact, category, message }) {
  const info = db
    .prepare('INSERT INTO feedback_messages (name, contact, category, message) VALUES (?, ?, ?, ?)')
    .run(name, contact || '', category || 'General', message);
  return db.prepare('SELECT * FROM feedback_messages WHERE id = ?').get(info.lastInsertRowid);
}

export function listFeedback() {
  return db.prepare('SELECT * FROM feedback_messages ORDER BY id DESC LIMIT 20').all();
}
