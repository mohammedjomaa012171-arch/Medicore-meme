'use strict';
// MediCore - device assurance board: the three questions a biomedical engineer asks every morning.
//   1. What is down right now (and for how long, and what is it waiting for)?
//   2. What is due soon (preventive maintenance)?
//   3. What is at risk (expiring warranty/contract, critical devices without protection)?
// Everything is scoped to the signed-in user through crud.list (facility, department, role).

const crud = require('./crud');

const CRITICAL = new Set(['High', 'Life Support']);
const day = 864e5;
const daysBetween = (a, b) => Math.max(0, Math.floor((b - a) / day));

function board(ctx, { now = new Date() } = {}) {
  const db = ctx.db;
  const today = now.toISOString().slice(0, 10);
  const plus = n => new Date(now.getTime() + n * day).toISOString().slice(0, 10);
  const assets = crud.list(ctx, 'assets', { limit: 5000 }).rows.filter(a => !a.is_loaner);
  const byId = new Map(assets.map(a => [a.id, a]));
  const stopped = assets.filter(a => a.status === 'Out of Service');
  const critical = assets.filter(a => CRITICAL.has(a.criticality));
  const criticalDown = stopped.filter(a => CRITICAL.has(a.criticality));
  const pct = (down, total) => (total ? Math.round(((total - down) / total) * 1000) / 10 : null);

  // What each stopped device is waiting for.
  const openWo = db.prepare("SELECT asset_id, status, vendor_id, assigned_to FROM work_orders WHERE status NOT IN ('Closed','Completed','Cancelled') AND asset_id IS NOT NULL ORDER BY id DESC").all();
  const woFor = new Map(); for (const w of openWo) if (!woFor.has(w.asset_id)) woFor.set(w.asset_id, w);
  const stopRow = db.prepare("SELECT reason, stopped_at FROM asset_stops WHERE asset_id = ? AND status = 'Stopped' ORDER BY id DESC LIMIT 1");
  const down = stopped.map(a => {
    const s = stopRow.get(a.id); const w = woFor.get(a.id);
    const waiting = !w ? 'no_work_order' : w.status === 'Awaiting Parts' ? 'parts' : w.vendor_id ? 'vendor' : w.assigned_to ? 'technician' : 'unassigned';
    return { id: a.id, asset_tag: a.asset_tag, description: a.description || null, criticality: a.criticality || null,
      days_down: s ? daysBetween(new Date(s.stopped_at).getTime(), now.getTime()) : null, reason: s ? s.reason : null, waiting_for: waiting };
  }).sort((x, y) => (CRITICAL.has(y.criticality) - CRITICAL.has(x.criticality)) || ((y.days_down || 0) - (x.days_down || 0)));

  // Preventive maintenance due soon / overdue (only for devices this user may see).
  const pms = db.prepare('SELECT asset_id, next_due FROM pm_schedules WHERE active = 1 AND next_due IS NOT NULL').all().filter(p => byId.has(p.asset_id));
  const overdue = pms.filter(p => p.next_due < today);
  const soon = pms.filter(p => p.next_due >= today && p.next_due <= plus(14));
  const scheduled = new Set(db.prepare('SELECT DISTINCT asset_id FROM pm_schedules WHERE active = 1').all().map(r => r.asset_id));

  // At risk.
  const expiring = assets.filter(a => a.warranty_expires && a.warranty_expires >= today && a.warranty_expires <= plus(90))
    .map(a => ({ id: a.id, asset_tag: a.asset_tag, description: a.description || null, warranty_expires: a.warranty_expires }));
  const unprotected = critical.filter(a => !scheduled.has(a.id)).map(a => ({ id: a.id, asset_tag: a.asset_tag, description: a.description || null, criticality: a.criticality }));
  const noCover = critical.filter(a => (!a.warranty_expires || a.warranty_expires < today) && !a.contract_id)
    .map(a => ({ id: a.id, asset_tag: a.asset_tag, description: a.description || null, criticality: a.criticality }));

  return {
    generated_at: now.toISOString(),
    availability: { total: assets.length, down: stopped.length, percent: pct(stopped.length, assets.length) },
    critical_availability: { total: critical.length, down: criticalDown.length, percent: pct(criticalDown.length, critical.length) },
    down,
    due: { overdue: overdue.length, next_14_days: soon.length },
    at_risk: { warranty_expiring_90d: expiring.slice(0, 20), critical_without_pm: unprotected.slice(0, 20), critical_without_cover: noCover.slice(0, 20),
      counts: { warranty_expiring_90d: expiring.length, critical_without_pm: unprotected.length, critical_without_cover: noCover.length } },
  };
}

module.exports = { board };
