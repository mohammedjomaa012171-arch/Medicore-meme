// Libre CMMS - Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { entities, DEFAULT_LOOKUPS } = require('./schema');

const SQL_TYPE = { int: 'INTEGER', bool: 'INTEGER', ref: 'INTEGER', number: 'REAL', money: 'REAL' };
const sqlType = f => SQL_TYPE[f.type] || 'TEXT';

// Tables that are not exposed through the generic entity API.
const SYSTEM_TABLES = `
CREATE TABLE IF NOT EXISTS label_print_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  facility_id INTEGER REFERENCES facilities(id),
  department_ids_json TEXT NOT NULL DEFAULT '[]',
  asset_ids_json TEXT NOT NULL,
  asset_count INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Normal','High','Urgent')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Printing','Printed','Rejected')),
  requested_by_id INTEGER NOT NULL,
  requested_by_name TEXT NOT NULL,
  requested_by_username TEXT NOT NULL,
  department_summary TEXT NOT NULL DEFAULT '',
  station_name TEXT NOT NULL DEFAULT 'MediCore Hospital Print Station',
  label_material TEXT NOT NULL DEFAULT 'Industrial PET/polyester, permanent acrylic adhesive, resin thermal-transfer ribbon',
  approved_by_id INTEGER,
  approved_by_name TEXT,
  printed_by_id INTEGER,
  printed_by_name TEXT,
  printed_at TEXT,
  reprint_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_label_print_status ON label_print_requests(status, created_at);
CREATE INDEX IF NOT EXISTS ix_label_print_requester ON label_print_requests(requested_by_id, created_at);
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, used_at TEXT, ip TEXT);
CREATE INDEX IF NOT EXISTS ix_password_resets_user ON password_resets(user_id, created_at);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, ip TEXT, user_agent TEXT);
CREATE TABLE IF NOT EXISTS medicore_ai_governance (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  mode TEXT NOT NULL DEFAULT 'assistant' CHECK (mode IN ('assistant','supervised','founder_autonomous')),
  enabled INTEGER NOT NULL DEFAULT 1,
  paused INTEGER NOT NULL DEFAULT 0,
  founder_away INTEGER NOT NULL DEFAULT 0,
  founder_away_at TEXT,
  policy_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  updated_by_id INTEGER,
  updated_by_name TEXT
);
CREATE TABLE IF NOT EXISTS medicore_owner_identity (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  user_id INTEGER UNIQUE REFERENCES users(id),
  claimed_at TEXT,
  claimed_by_name TEXT,
  claim_method TEXT,
  recovery_required INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS medicore_ai_task_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('operations','development','monitoring','handover')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','analyzing','designing','ready','implementing','testing','fixing','verified','blocked','cancelled')),
  priority INTEGER NOT NULL DEFAULT 100,
  facility_id INTEGER,
  department_id INTEGER,
  payload_json TEXT NOT NULL DEFAULT '{}',
  result_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by_id INTEGER,
  created_by_name TEXT
);
CREATE INDEX IF NOT EXISTS ix_medicore_ai_task_status ON medicore_ai_task_queue(status, priority, created_at);
CREATE TABLE IF NOT EXISTS medicore_ai_action_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  actor_id INTEGER,
  actor_name TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('founder','ai','administrator','supervisor','technician','requester','viewer','system')),
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  result TEXT NOT NULL CHECK (result IN ('allowed','blocked','completed','failed','pending_approval')),
  evidence_json TEXT NOT NULL DEFAULT '{}',
  ip TEXT
);
CREATE INDEX IF NOT EXISTS ix_medicore_ai_action_ts ON medicore_ai_action_history(ts DESC);
CREATE TABLE IF NOT EXISTS medicore_ai_handover_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  activated_at TEXT NOT NULL,
  returned_at TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','returned','closed')),
  report_json TEXT NOT NULL,
  created_by_id INTEGER,
  created_by_name TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, user_id INTEGER, user_name TEXT,
  action TEXT NOT NULL, entity TEXT, entity_id INTEGER, summary TEXT, changes TEXT, ip TEXT);
CREATE INDEX IF NOT EXISTS ix_audit_entity ON audit_log(entity, entity_id);
CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id INTEGER NOT NULL,
  filename TEXT NOT NULL, stored_name TEXT NOT NULL, mime TEXT, size INTEGER,
  uploaded_by TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_attach_entity ON attachments(entity, entity_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS lookups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, list TEXT NOT NULL, value TEXT NOT NULL, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, message TEXT NOT NULL,
  link TEXT, created_at TEXT NOT NULL, read_at TEXT, dedupe_key TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS ux_notif_dedupe ON notifications(user_id, dedupe_key);
CREATE TABLE IF NOT EXISTS biomedical_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT, facility_id INTEGER NOT NULL REFERENCES facilities(id),
  department_id INTEGER NOT NULL REFERENCES departments(id), round_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'In Progress', notes TEXT, created_by TEXT NOT NULL,
  created_at TEXT NOT NULL, completed_by TEXT, completed_at TEXT);
CREATE INDEX IF NOT EXISTS ix_biomed_round_department ON biomedical_rounds(department_id, round_date, status);
CREATE TABLE IF NOT EXISTS biomedical_round_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, round_id INTEGER NOT NULL REFERENCES biomedical_rounds(id) ON DELETE CASCADE,
  asset_id INTEGER NOT NULL REFERENCES assets(id), status TEXT NOT NULL DEFAULT 'Pending',
  findings TEXT, action_required INTEGER NOT NULL DEFAULT 0, reviewed_by TEXT, reviewed_at TEXT,
  UNIQUE(round_id, asset_id));
CREATE INDEX IF NOT EXISTS ix_biomed_round_items_round ON biomedical_round_items(round_id, status);
CREATE TABLE IF NOT EXISTS medicore_review_decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL REFERENCES assets(id),
  round_item_id INTEGER REFERENCES biomedical_round_items(id),
  work_order_id INTEGER REFERENCES work_orders(id),
  decision TEXT NOT NULL CHECK (decision IN ('Action Planned', 'Deferred', 'Not Applicable', 'Escalated', 'More Information Required')),
  notes TEXT NOT NULL,
  rule_version TEXT NOT NULL,
  priority_points INTEGER NOT NULL DEFAULT 0,
  review_priority TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  decided_by TEXT NOT NULL,
  decided_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_medicore_review_asset ON medicore_review_decisions(asset_id, decided_at DESC);
CREATE INDEX IF NOT EXISTS ix_medicore_review_decision ON medicore_review_decisions(decision, decided_at DESC);
CREATE TABLE IF NOT EXISTS test_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT, run_id INTEGER NOT NULL, step_id INTEGER, seq INTEGER,
  step_type TEXT, prompt TEXT, unit TEXT, nominal REAL, lower_limit REAL, upper_limit REAL,
  required INTEGER, only_if_step INTEGER,
  as_found TEXT, value TEXT, error_pct REAL, result TEXT, note TEXT, recorded_at TEXT, recorded_by TEXT);
CREATE INDEX IF NOT EXISTS ix_results_run ON test_results(run_id);
`;

// Extra columns on entity tables that are never edited through forms.
const EXTRA_COLUMNS = {
  users: [['password_hash', 'TEXT'], ['must_change_password', 'INTEGER DEFAULT 0'], ['last_login', 'TEXT'], ['failed_logins', 'INTEGER DEFAULT 0'], ['locked_until', 'TEXT']],
  test_runs: [['procedure_snapshot', 'TEXT']],
  service_requests: [['public_token', 'TEXT']],
  inventory_scans: [['flags_json', 'TEXT']],
};

const INDEXES = [
  'CREATE INDEX IF NOT EXISTS ix_assets_model ON assets(model_id)',
  'CREATE INDEX IF NOT EXISTS ix_assets_dept ON assets(department_id)',
  'CREATE INDEX IF NOT EXISTS ix_wo_asset ON work_orders(asset_id)',
  'CREATE INDEX IF NOT EXISTS ix_wo_status ON work_orders(status)',
  'CREATE INDEX IF NOT EXISTS ix_wo_pm ON work_orders(pm_schedule_id)',
  'CREATE INDEX IF NOT EXISTS ix_pm_asset ON pm_schedules(asset_id)',
  'CREATE INDEX IF NOT EXISTS ix_steps_proc ON procedure_steps(procedure_id)',
  'CREATE INDEX IF NOT EXISTS ix_labor_wo ON wo_labor(work_order_id)',
  'CREATE INDEX IF NOT EXISTS ix_parts_wo ON wo_parts(work_order_id)',
  'CREATE INDEX IF NOT EXISTS ix_wo_team ON work_orders(team_id)',
  'CREATE INDEX IF NOT EXISTS ix_wo_assigned ON work_orders(assigned_to)',
  'CREATE UNIQUE INDEX IF NOT EXISTS ux_team_member ON team_members(team_id, user_id)',
  'CREATE UNIQUE INDEX IF NOT EXISTS ux_user_department ON user_departments(user_id, department_id)',
  'CREATE INDEX IF NOT EXISTS ix_user_departments_department ON user_departments(department_id, active)',
  'CREATE INDEX IF NOT EXISTS ix_assets_curdept ON assets(current_department_id)',
  'CREATE INDEX IF NOT EXISTS ix_assets_tag_nocase ON assets(asset_tag COLLATE NOCASE)',
  'CREATE INDEX IF NOT EXISTS ix_utl_asset ON utl_events(asset_id, status)',
  'CREATE INDEX IF NOT EXISTS ix_scans_inv ON inventory_scans(inventory_id)',
];

function open(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'libre.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

// Creates any missing tables / columns. Safe to run on every start, so
// upgrading Libre is: replace the program files, restart.
function migrate(db) {
  db.exec(SYSTEM_TABLES);
  const sessionColumns = new Set(db.prepare('PRAGMA table_info("sessions")').all().map(r => r.name));
  if (!sessionColumns.has('reauth_at')) db.exec('ALTER TABLE sessions ADD COLUMN reauth_at TEXT');
  const usersTableBefore = new Set(db.prepare('PRAGMA table_info("users")').all().map(r => r.name));
  const needsGlobalAdminBackfill = !usersTableBefore.has('facility_scope_all');
  const AUDIT_COLS = ['created_at', 'updated_at', 'created_by', 'updated_by'];
  for (const e of Object.values(entities)) {
    const cols = e.columns.filter(f => !AUDIT_COLS.includes(f.name)).map(f => `"${f.name}" ${sqlType(f)}`);
    db.exec(`CREATE TABLE IF NOT EXISTS "${e.name}" (id INTEGER PRIMARY KEY AUTOINCREMENT,
      ${cols.join(', ')}, created_at TEXT, updated_at TEXT, created_by TEXT, updated_by TEXT)`);
    const existing = new Set(db.prepare(`PRAGMA table_info("${e.name}")`).all().map(r => r.name));
    const wanted = [...e.columns.map(f => [f.name, sqlType(f)]), ...(EXTRA_COLUMNS[e.name] || []),
      ['created_at', 'TEXT'], ['updated_at', 'TEXT'], ['created_by', 'TEXT'], ['updated_by', 'TEXT']];
    for (const [name, type] of wanted) {
      if (!existing.has(name)) db.exec(`ALTER TABLE "${e.name}" ADD COLUMN "${name}" ${type}`);
    }
    for (const f of e.columns.filter(f => f.unique)) {
      db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS "ux_${e.name}_${f.name}" ON "${e.name}"("${f.name}") WHERE "${f.name}" IS NOT NULL AND "${f.name}" <> ''`);
    }
  }
  for (const sql of INDEXES) db.exec(sql);

  // QR print requests are facility-owned. Add these columns safely when
  // upgrading an earlier MediCore build that already had the print queue.
  const labelPrintColumns = new Set(db.prepare('PRAGMA table_info("label_print_requests")').all().map(r => r.name));
  if (!labelPrintColumns.has('facility_id')) db.exec('ALTER TABLE label_print_requests ADD COLUMN facility_id INTEGER');
  if (!labelPrintColumns.has('department_ids_json')) db.exec("ALTER TABLE label_print_requests ADD COLUMN department_ids_json TEXT NOT NULL DEFAULT '[]'");
  db.exec('CREATE INDEX IF NOT EXISTS ix_label_print_facility ON label_print_requests(facility_id, status, created_at)');

  // Backfill older print requests only when every referenced asset belongs to
  // one known facility. Ambiguous legacy jobs remain inaccessible until reviewed.
  const legacyLabelRequests = db.prepare('SELECT id, asset_ids_json FROM label_print_requests WHERE facility_id IS NULL').all();
  const backfillLabelRequest = db.prepare('UPDATE label_print_requests SET facility_id = ?, department_ids_json = ? WHERE id = ?');
  for (const request of legacyLabelRequests) {
    try {
      const ids = JSON.parse(request.asset_ids_json || '[]').map(Number).filter(Number.isSafeInteger);
      if (!ids.length) continue;
      const assets = db.prepare(`SELECT id, facility_id, department_id, current_department_id FROM assets WHERE id IN (${ids.map(() => '?').join(',')})`).all(...ids);
      if (assets.length !== ids.length) continue;
      const facilities = [...new Set(assets.map(a => Number(a.facility_id)).filter(n => n > 0))];
      if (facilities.length !== 1) continue;
      const departments = [...new Set(assets.flatMap(a => [a.department_id, a.current_department_id]).map(Number).filter(n => n > 0))];
      backfillLabelRequest.run(facilities[0], JSON.stringify(departments), request.id);
    } catch { /* Keep malformed or ambiguous legacy requests unassigned. */ }
  }

  // Backfill new purchase-order ownership for existing installations. Prefer
  // the linked work order's facility, then the creator's home facility.
  db.exec(`UPDATE purchase_orders
    SET facility_id = COALESCE(
      (SELECT a.facility_id FROM work_orders w LEFT JOIN assets a ON a.id = w.asset_id WHERE w.id = purchase_orders.work_order_id),
      (SELECT d.facility_id FROM work_orders w LEFT JOIN departments d ON d.id = w.department_id WHERE w.id = purchase_orders.work_order_id),
      (SELECT u.facility_id FROM users u WHERE u.username = purchase_orders.created_by)
    )
    WHERE facility_id IS NULL`);

  // On upgrade from a schema that predates facility scopes, retain the oldest
  // administrator as the global system administrator. New installs use the
  // explicit first-run setup path instead.
  if (needsGlobalAdminBackfill) {
    const firstAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get();
    if (firstAdmin) db.prepare('UPDATE users SET facility_scope_all = 1 WHERE id = ?').run(firstAdmin.id);

    // Preserve access on a legacy single-facility installation without
    // silently granting technicians every department. Their historical
    // assigned work and PM schedules become explicit department memberships.
    const onlyFacility = db.prepare('SELECT id FROM facilities ORDER BY id').all();
    if (onlyFacility.length === 1) {
      const facilityId = Number(onlyFacility[0].id);
      db.prepare('UPDATE users SET facility_id = ? WHERE facility_id IS NULL').run(facilityId);
      db.prepare(`INSERT OR IGNORE INTO user_departments (user_id, department_id, active)
        SELECT DISTINCT u.id, COALESCE(w.department_id, a.department_id), 1
        FROM users u JOIN work_orders w ON w.assigned_to = u.id
        LEFT JOIN assets a ON a.id = w.asset_id
        JOIN departments d ON d.id = COALESCE(w.department_id, a.department_id)
        WHERE u.role = 'technician' AND u.facility_id = d.facility_id
        UNION
        SELECT DISTINCT u.id, a.department_id, 1
        FROM users u JOIN pm_schedules s ON s.assigned_to = u.id
        JOIN assets a ON a.id = s.asset_id
        JOIN departments d ON d.id = a.department_id
        WHERE u.role = 'technician' AND u.facility_id = d.facility_id`).run();
    }
  }

  const count = db.prepare('SELECT COUNT(*) AS n FROM lookups').get().n;
  if (!count) {
    const ins = db.prepare('INSERT INTO lookups (list, value, sort) VALUES (?, ?, ?)');
    for (const [list, values] of Object.entries(DEFAULT_LOOKUPS)) values.forEach((v, i) => ins.run(list, v, i));
  }
  const ver = db.prepare("SELECT value FROM settings WHERE key = 'schema_version'").get();
  if (!ver) db.prepare("INSERT INTO settings (key, value) VALUES ('schema_version', '1')").run();
  db.prepare(`INSERT OR IGNORE INTO medicore_owner_identity
    (id, user_id, claimed_at, claimed_by_name, claim_method, recovery_required, updated_at)
    VALUES (1, NULL, NULL, NULL, NULL, 0, ?)`).run(new Date().toISOString());
  db.prepare(`INSERT OR IGNORE INTO medicore_ai_governance
    (id, mode, enabled, paused, founder_away, founder_away_at, policy_json, updated_at, updated_by_id, updated_by_name)
    VALUES (1, 'assistant', 1, 0, 0, NULL, '{}', ?, NULL, NULL)`).run(new Date().toISOString());
}

// Transactions nest via savepoints, so business functions can call each other freely.
const depth = new WeakMap();
function tx(db, fn) {
  const d = depth.get(db) || 0;
  const sp = `sp${d}`;
  db.exec(d === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
  depth.set(db, d + 1);
  try {
    const r = fn();
    depth.set(db, d);
    db.exec(d === 0 ? 'COMMIT' : `RELEASE ${sp}`);
    return r;
  } catch (e) {
    depth.set(db, d);
    db.exec(d === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
    throw e;
  }
}

// Sequential document numbers, e.g. WO-2026-000123.
function nextNumber(db, spec) {
  const year = new Date().getFullYear();
  const key = spec.yearly ? `${spec.prefix}-${year}` : spec.prefix;
  db.prepare('INSERT INTO counters (name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING').run(key);
  db.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').run(key);
  const n = db.prepare('SELECT value FROM counters WHERE name = ?').get(key).value;
  return `${key}-${String(n).padStart(spec.pad || 5, '0')}`;
}

function getSetting(db, key, def = null) {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? r.value : def;
}
function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

function backup(db, dir, keep = 14) {
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = path.join(dir, `libre-${stamp}.db`);
  db.prepare('VACUUM INTO ?').run(file);
  const files = fs.readdirSync(dir).filter(f => /^libre-.*\.db$/.test(f)).sort();
  while (files.length > keep) fs.rmSync(path.join(dir, files.shift()));
  return file;
}

module.exports = { open, tx, nextNumber, getSetting, setSetting, backup };
