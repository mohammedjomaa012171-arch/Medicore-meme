'use strict';
// System owner / administrator console: one read-only snapshot of the whole system.
// Never returns secrets (keys, tokens, password hashes); it only reports whether they are set.

const fs = require('node:fs');
const path = require('node:path');
const whatsapp = require('./whatsapp');
const { aiKey } = require('./ai-client');

const OPEN_WO_SQL = "status NOT IN ('Closed','Completed','Cancelled')";

function countOf(db, sql, ...args) {
  try { return db.prepare(sql).get(...args).n; } catch { return null; }
}

function snapshot({ db, env = process.env, dataDir, backupDir, startedAt, version, now = new Date() }) {
  const usersByRole = {};
  for (const r of db.prepare('SELECT role, COUNT(*) n FROM users WHERE active = 1 GROUP BY role').all()) usersByRole[r.role] = r.n;
  const sessionsNow = countOf(db, "SELECT COUNT(*) n FROM sessions WHERE expires_at > ?", now.toISOString()) ?? 0;

  let dbSize = null;
  try { dbSize = fs.statSync(path.join(dataDir, 'libre.db')).size; } catch { /* db path differs */ }

  let backups = { count: 0, latest: null };
  try {
    const files = fs.readdirSync(backupDir).filter(f => f.endsWith('.db')).sort().reverse();
    backups = { count: files.length, latest: files[0] || null };
  } catch { /* no backups yet */ }

  const recentAudit = db.prepare(
    'SELECT ts, user_name, action, entity, summary FROM audit_log ORDER BY id DESC LIMIT 15'
  ).all();

  const digest = db.prepare("SELECT value FROM settings WHERE key = 'whatsapp_digest_day'").get();
  const wa = whatsapp.status(env);

  return {
    generated_at: now.toISOString(),
    system: {
      name: 'MediCore CMMS',
      version,
      node: process.version,
      started_at: startedAt,
      uptime_minutes: Math.round((now - new Date(startedAt)) / 60000),
      database_bytes: dbSize,
      database_integrity: db.prepare('PRAGMA quick_check').get()?.quick_check ?? 'unknown',
    },
    people: {
      active_users_by_role: usersByRole,
      active_sessions: sessionsNow,
    },
    work: {
      open_work_orders: countOf(db, `SELECT COUNT(*) n FROM work_orders WHERE ${OPEN_WO_SQL}`),
      assets_out_of_service: countOf(db, "SELECT COUNT(*) n FROM assets WHERE status = 'Out of Service'"),
      overdue_pm: countOf(db, "SELECT COUNT(*) n FROM pm_schedules WHERE next_due IS NOT NULL AND next_due < ? AND active = 1", now.toISOString().slice(0, 10)),
    },
    integrations: {
      ai_assistant_configured: Boolean(aiKey(env)),
      ai_model: env.MEDICORE_AI_MODEL || 'gpt-4.1-mini',
      whatsapp_configured: wa.configured,
      whatsapp_allowed_numbers: wa.allowed_numbers,
      whatsapp_last_digest_day: digest ? digest.value : null,
    },
    backups,
    recent_activity: recentAudit,
  };
}

module.exports = { snapshot };
