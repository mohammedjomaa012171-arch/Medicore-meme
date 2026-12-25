'use strict';
// MediCore - founder / system-owner view across every hospital in this installation, plus the
// AI-assisted development backlog. The AI never changes code or settings by itself: it observes
// (assistant requests it could not understand, per-hospital health signals), proposes backlog
// items, and the founder approves or rejects each one. Approved items are exported as a plan
// for a developer (or a Claude Code session) to implement, test and review in a pull request.

const dbm = require('../db');
const { HttpError } = require('./crud');

const OPEN = "('Closed','Completed','Cancelled')";
const DECISIONS_KEY = 'ai_backlog_decisions';

function owner(ctx) {
  if (!ctx.user || ctx.user.role !== 'admin' || Number(ctx.user.facility_scope_all) !== 1) {
    throw new HttpError(403, 'Only the system owner (global-scope administrator) can open the founder view.');
  }
}
const n = (db, sql, ...a) => { try { return db.prepare(sql).get(...a).n || 0; } catch { return 0; } };
const iso = d => d.toISOString();

function facilityRow(db, f, now) {
  const since30 = iso(new Date(now - 30 * 864e5)); const today = iso(now).slice(0, 10);
  const A = 'SELECT COUNT(*) n FROM assets WHERE facility_id = ?';
  const wo = `FROM work_orders w JOIN assets a ON a.id = w.asset_id WHERE a.facility_id = ?`;
  const users = {};
  for (const r of db.prepare('SELECT role, COUNT(*) n FROM users WHERE active = 1 AND facility_id = ? GROUP BY role').all(f.id)) users[r.role] = r.n;
  const assets = n(db, A, f.id);
  const stopped = n(db, "SELECT COUNT(*) n FROM assets WHERE facility_id = ? AND status = 'Out of Service'", f.id);
  const openWo = n(db, `SELECT COUNT(*) n ${wo} AND w.status NOT IN ${OPEN}`, f.id);
  const overduePm = n(db, `SELECT COUNT(*) n FROM pm_schedules p JOIN assets a ON a.id = p.asset_id WHERE a.facility_id = ? AND p.active = 1 AND p.next_due < ?`, f.id, today);
  const done30 = n(db, `SELECT COUNT(*) n ${wo} AND w.status IN ('Completed','Closed') AND w.completed_at >= ?`, f.id, since30);
  const stops30 = n(db, 'SELECT COUNT(*) n FROM asset_stops s JOIN assets a ON a.id = s.asset_id WHERE a.facility_id = ? AND s.stopped_at >= ?', f.id, since30);
  const lastActivity = (() => { try { return db.prepare(`SELECT MAX(w.requested_at) t ${wo}`).get(f.id).t; } catch { return null; } })();
  // Simple, explainable score: starts at 100, loses points for stopped devices, overdue PM and open backlog.
  const pct = (x, of) => (of ? x / of : 0);
  const score = Math.max(0, Math.round(100 - 40 * pct(stopped, assets) - 30 * Math.min(1, pct(overduePm, Math.max(assets, 1)) * 2) - 20 * Math.min(1, pct(openWo, Math.max(assets, 1)))));
  return {
    id: f.id, name: f.name, code: f.code || null, users, users_total: Object.values(users).reduce((a, b) => a + b, 0),
    departments: n(db, 'SELECT COUNT(*) n FROM departments WHERE facility_id = ?', f.id),
    assets, assets_out_of_service: stopped, open_work_orders: openWo, overdue_pm: overduePm,
    work_orders_done_30d: done30, device_stops_30d: stops30, last_activity: lastActivity, health_score: score,
  };
}

function overview(ctx, { now = new Date() } = {}) {
  owner(ctx);
  const db = ctx.db;
  const facilities = db.prepare('SELECT id, name, code FROM facilities ORDER BY name').all().map(f => facilityRow(db, f, now));
  const sum = k => facilities.reduce((a, f) => a + (f[k] || 0), 0);
  const worst = [...facilities].sort((a, b) => a.health_score - b.health_score)[0] || null;
  return {
    generated_at: iso(now),
    totals: {
      facilities: facilities.length, users: sum('users_total'), assets: sum('assets'), assets_out_of_service: sum('assets_out_of_service'),
      open_work_orders: sum('open_work_orders'), overdue_pm: sum('overdue_pm'), work_orders_done_30d: sum('work_orders_done_30d'),
      users_without_facility: n(db, 'SELECT COUNT(*) n FROM users WHERE active = 1 AND facility_id IS NULL'),
      average_health: facilities.length ? Math.round(facilities.reduce((a, f) => a + f.health_score, 0) / facilities.length) : null,
    },
    needs_attention: worst && worst.health_score < 85 ? { id: worst.id, name: worst.name, health_score: worst.health_score } : null,
    facilities,
  };
}

// ---------- AI development backlog ----------
function decisions(db) { try { return JSON.parse(dbm.getSetting(db, DECISIONS_KEY, '{}')) || {}; } catch { return {}; } }

const STOP = new Set(['the', 'a', 'to', 'of', 'for', 'and', 'in', 'is', 'من', 'في', 'على', 'الى', 'الي', 'عن', 'ما', 'هل', 'ان', 'او', 'و']);
function topWords(rows) {
  const c = new Map();
  for (const r of rows) {
    const seen = new Set(String(r.summary || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w)));
    for (const w of seen) c.set(w, (c.get(w) || 0) + 1);
  }
  return [...c.entries()].filter(([, k]) => k >= 2).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

function suggestions(ctx, ov) {
  const db = ctx.db; const out = [];
  const unhandled = db.prepare("SELECT summary FROM audit_log WHERE action = 'assistant-unhandled' ORDER BY id DESC LIMIT 300").all();
  if (unhandled.length) {
    const words = topWords(unhandled);
    out.push({ id: 'ai:unhandled-requests', area: 'ai', priority: unhandled.length >= 10 ? 'high' : 'medium',
      title: 'Teach MediCore AI the requests it could not understand',
      evidence: `${unhandled.length} recent requests were not understood` + (words.length ? `; common words: ${words.map(([w, k]) => `${w} (${k})`).join(', ')}` : ''),
      proposal: 'Add the missing intents to server/lib/assistant-offline.js with tests, keeping every change behind user confirmation.' });
  }
  for (const f of ov.facilities) {
    if (f.overdue_pm > 0 && f.assets && f.overdue_pm / f.assets >= 0.2) out.push({ id: `ops:overdue-pm:${f.id}`, area: 'operations', priority: 'high', title: `Reduce overdue maintenance at ${f.name}`, evidence: `${f.overdue_pm} of ${f.assets} devices have overdue PM`, proposal: 'Add an automatic weekly reminder to the department head and a PM backlog view for supervisors.' });
    if (f.assets_out_of_service > 0 && f.assets && f.assets_out_of_service / f.assets >= 0.1) out.push({ id: `ops:stopped:${f.id}`, area: 'operations', priority: 'high', title: `Investigate stopped devices at ${f.name}`, evidence: `${f.assets_out_of_service} of ${f.assets} devices are stopped`, proposal: 'Add spare-part and vendor follow-up reminders to stopped-device work orders.' });
    if (f.users_total === 0) out.push({ id: `adoption:no-users:${f.id}`, area: 'adoption', priority: 'medium', title: `${f.name} has no active users`, evidence: 'No active accounts are assigned to this hospital', proposal: 'Add a guided onboarding checklist for a new hospital (admin, departments, first assets).' });
  }
  if (ov.totals.users_without_facility > 1) out.push({ id: 'security:users-no-facility', area: 'security', priority: 'medium', title: 'Users without a hospital', evidence: `${ov.totals.users_without_facility} active users have no hospital (global reach)`, proposal: 'Require a hospital for every non-owner account and review global-scope administrators.' });
  const d = decisions(db);
  return out.map(s => ({ ...s, status: (d[s.id] && d[s.id].status) || 'proposed', decided_at: (d[s.id] && d[s.id].at) || null }));
}

function improvements(ctx, opts) {
  owner(ctx);
  const ov = overview(ctx, opts);
  const items = suggestions(ctx, ov);
  return { generated_at: ov.generated_at, policy: 'The AI proposes. Nothing is changed automatically: approved items become a development plan that a developer implements, tests and reviews.', items };
}

function decide(ctx, id, status) {
  owner(ctx);
  if (!['approved', 'rejected', 'done', 'proposed'].includes(status)) throw new HttpError(400, 'Invalid decision.');
  const known = improvements(ctx).items.some(i => i.id === id);
  if (!known) throw new HttpError(404, 'Unknown improvement.');
  const d = decisions(ctx.db); d[id] = { status, at: new Date().toISOString(), by: ctx.user.username };
  dbm.setSetting(ctx.db, DECISIONS_KEY, JSON.stringify(d));
  require('./crud').audit(ctx, 'ai-backlog', null, null, `Improvement ${id}: ${status}`);
  return { ok: true, id, status };
}

function planMarkdown(ctx) {
  const items = improvements(ctx).items.filter(i => i.status === 'approved');
  const lines = ['# MediCore development plan (approved by the system owner)', '', `Generated ${new Date().toISOString()}`, ''];
  if (!items.length) lines.push('No approved items yet.');
  for (const i of items) lines.push(`## ${i.title}`, `- Area: ${i.area} · Priority: ${i.priority}`, `- Evidence: ${i.evidence}`, `- Proposal: ${i.proposal}`, '- Rules: additive change, tests required, pull request reviewed before merge.', '');
  return lines.join('\n');
}

module.exports = { overview, improvements, decide, planMarkdown };
