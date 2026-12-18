// MediCore CMMS AI - biomedical rounds reporting
// Read-only summaries over the existing round and asset records.
'use strict';

const { HttpError } = require('./crud');
const dataScope = require('./data-scope');
const STAFF = ['admin', 'supervisor', 'technician'];

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) {
    throw new HttpError(403, 'Biomedical staff role required');
  }
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const d = new Date(String(value) + 'T00:00:00.000Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function list(ctx, query = {}) {
  requireStaff(ctx);
  const today = new Date().toISOString().slice(0, 10);
  const fromDefault = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const from = query.from || fromDefault;
  const to = query.to || today;
  if (!validDate(from) || !validDate(to)) throw new HttpError(400, 'Report dates must use a valid YYYY-MM-DD date.');
  if (from > to) throw new HttpError(400, 'Report start date must be on or before its end date.');

  const where = ['r.round_date BETWEEN ? AND ?'];
  const params = [from, to];
  const scoped = dataScope.roundScope(ctx, 'r');
  if (scoped) { where.push(scoped.sql); params.push(...scoped.params); }
  let facilityId = null, departmentId = null;
  if (query.facility_id != null && query.facility_id !== '') {
    facilityId = Number(query.facility_id);
    if (!Number.isSafeInteger(facilityId) || facilityId <= 0) throw new HttpError(400, 'Invalid facility filter.');
    where.push('r.facility_id = ?'); params.push(facilityId);
  }
  if (query.department_id != null && query.department_id !== '') {
    departmentId = Number(query.department_id);
    if (!Number.isSafeInteger(departmentId) || departmentId <= 0) throw new HttpError(400, 'Invalid department filter.');
    where.push('r.department_id = ?'); params.push(departmentId);
  }
  const filter = where.join(' AND ');

  const summary = ctx.db.prepare(`
    SELECT
      COUNT(DISTINCT r.id) AS rounds,
      COUNT(DISTINCT CASE WHEN r.status = 'Completed' THEN r.id END) AS completed_rounds,
      COUNT(DISTINCT CASE WHEN r.status = 'In Progress' THEN r.id END) AS in_progress_rounds,
      COUNT(i.id) AS expected_checks,
      COALESCE(SUM(CASE WHEN i.status <> 'Pending' THEN 1 ELSE 0 END), 0) AS inspected_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Operational' THEN 1 ELSE 0 END), 0) AS operational_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Needs Attention' THEN 1 ELSE 0 END), 0) AS needs_attention_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Out of Service' THEN 1 ELSE 0 END), 0) AS out_of_service_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Not Available' THEN 1 ELSE 0 END), 0) AS not_available_checks,
      COALESCE(SUM(CASE WHEN i.action_required = 1 THEN 1 ELSE 0 END), 0) AS followups_required
    FROM biomedical_rounds r
    LEFT JOIN biomedical_round_items i ON i.round_id = r.id
    WHERE ${filter}
  `).get(...params);

  const byDepartment = ctx.db.prepare(`
    SELECT r.facility_id, f.name AS facility, r.department_id, d.name AS department,
      COUNT(DISTINCT r.id) AS rounds,
      COUNT(i.id) AS expected_checks,
      COALESCE(SUM(CASE WHEN i.status <> 'Pending' THEN 1 ELSE 0 END), 0) AS inspected_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Operational' THEN 1 ELSE 0 END), 0) AS operational_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Needs Attention' THEN 1 ELSE 0 END), 0) AS needs_attention_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Out of Service' THEN 1 ELSE 0 END), 0) AS out_of_service_checks,
      COALESCE(SUM(CASE WHEN i.action_required = 1 THEN 1 ELSE 0 END), 0) AS followups_required
    FROM biomedical_rounds r
    LEFT JOIN biomedical_round_items i ON i.round_id = r.id
    LEFT JOIN facilities f ON f.id = r.facility_id
    LEFT JOIN departments d ON d.id = r.department_id
    WHERE ${filter}
    GROUP BY r.facility_id, f.name, r.department_id, d.name
    ORDER BY f.name, d.name
  `).all(...params);

  const byDay = ctx.db.prepare(`
    SELECT r.round_date,
      COUNT(DISTINCT r.id) AS rounds,
      COUNT(i.id) AS expected_checks,
      COALESCE(SUM(CASE WHEN i.status <> 'Pending' THEN 1 ELSE 0 END), 0) AS inspected_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Needs Attention' THEN 1 ELSE 0 END), 0) AS needs_attention_checks,
      COALESCE(SUM(CASE WHEN i.status = 'Out of Service' THEN 1 ELSE 0 END), 0) AS out_of_service_checks
    FROM biomedical_rounds r
    LEFT JOIN biomedical_round_items i ON i.round_id = r.id
    WHERE ${filter}
    GROUP BY r.round_date
    ORDER BY r.round_date
  `).all(...params);

  return {
    filters: { from, to, facility_id: facilityId, department_id: departmentId },
    summary,
    by_department: byDepartment,
    by_day: byDay,
  };
}

module.exports = { list, validDate };
