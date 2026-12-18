// MediCore CMMS AI - Daily Biomedical Rounds
// Additive workflow; equipment condition observations never silently change asset status.
'use strict';

const { HttpError } = require('./crud');
const logic = require('./logic');
const dataScope = require('./data-scope');

const STAFF = ['admin', 'supervisor', 'technician'];
const STATUSES = ['Operational', 'Needs Attention', 'Out of Service', 'Not Available'];

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) throw new HttpError(403, 'Biomedical staff role required');
}
function audit(ctx, action, entity, id, summary, changes) {
  const { audit: writeAudit } = require('./crud');
  writeAudit(ctx, action, entity, id, summary, changes || null);
}
function assertRoundScope(ctx, round) {
  if (!round || !dataScope.canAccessFacility(ctx, round.facility_id) || !dataScope.canAccessDepartment(ctx, round.department_id)) {
    throw new HttpError(404, 'Round not found');
  }
}
function list(ctx) {
  requireStaff(ctx);
  const scoped = dataScope.roundScope(ctx, 'r');
  return ctx.db.prepare(`
    SELECT r.*, f.name AS facility, d.name AS department,
      (SELECT COUNT(*) FROM biomedical_round_items i WHERE i.round_id=r.id) AS total_items,
      (SELECT COUNT(*) FROM biomedical_round_items i WHERE i.round_id=r.id AND i.status <> 'Pending') AS reviewed_items
    FROM biomedical_rounds r
    LEFT JOIN facilities f ON f.id=r.facility_id
    LEFT JOIN departments d ON d.id=r.department_id
    ${scoped ? 'WHERE ' + scoped.sql : ''}
    ORDER BY r.round_date DESC, r.id DESC LIMIT 100
  `).all(...(scoped ? scoped.params : []));
}
function get(ctx, id) {
  requireStaff(ctx);
  const round = ctx.db.prepare(`SELECT r.*, f.name AS facility, d.name AS department
    FROM biomedical_rounds r LEFT JOIN facilities f ON f.id=r.facility_id
    LEFT JOIN departments d ON d.id=r.department_id WHERE r.id=?`).get(id);
  assertRoundScope(ctx, round);
  const items = ctx.db.prepare(`SELECT i.*, a.asset_tag, a.description, a.serial_number, a.status AS asset_status,
      m.manufacturer, m.model
    FROM biomedical_round_items i JOIN assets a ON a.id=i.asset_id
    LEFT JOIN models m ON m.id=a.model_id WHERE i.round_id=? ORDER BY a.asset_tag, a.id`).all(id)
    .filter(item => dataScope.canAccessAsset(ctx, item.asset_id));
  return { round, items };
}
function start(ctx, body) {
  requireStaff(ctx);
  const facilityId = Number(body.facility_id), departmentId = Number(body.department_id);
  if (!Number.isInteger(facilityId) || !Number.isInteger(departmentId)) throw new HttpError(400, 'Facility and department are required');
  const dept = ctx.db.prepare('SELECT id, facility_id FROM departments WHERE id=?').get(departmentId);
  if (!dept || Number(dept.facility_id) !== facilityId) throw new HttpError(400, 'Department does not belong to this facility');
  if (!dataScope.canAccessFacility(ctx, facilityId) || !dataScope.canAccessDepartment(ctx, departmentId)) throw new HttpError(404, 'Department is outside your assigned scope.');
  const existing = ctx.db.prepare("SELECT id FROM biomedical_rounds WHERE department_id=? AND round_date=? AND status='In Progress'").get(departmentId, body.round_date || new Date().toISOString().slice(0,10));
  if (existing) return { id: existing.id, resumed: true };
  const assets = ctx.db.prepare(`SELECT id FROM assets WHERE facility_id=? AND department_id=? AND status NOT IN ('Retired','Disposed') ORDER BY asset_tag, id`).all(facilityId, departmentId).filter(asset => dataScope.canAccessAsset(ctx, asset.id));
  if (!assets.length) throw new HttpError(400, 'No active equipment found in this department');
  const date = body.round_date || new Date().toISOString().slice(0,10);
  const id = Number(ctx.db.prepare(`INSERT INTO biomedical_rounds
    (facility_id, department_id, round_date, status, notes, created_by, created_at)
    VALUES (?, ?, ?, 'In Progress', ?, ?, ?)`).run(facilityId, departmentId, date, String(body.notes || '').slice(0,2000), ctx.user.username, new Date().toISOString()).lastInsertRowid);
  const ins = ctx.db.prepare(`INSERT INTO biomedical_round_items (round_id, asset_id, status) VALUES (?, ?, 'Pending')`);
  for (const asset of assets) ins.run(id, asset.id);
  audit(ctx, 'create', 'biomedical_rounds', id, `Daily biomedical round #${id} started`, { department_id: departmentId, asset_count: assets.length });
  return { id, resumed: false, asset_count: assets.length };
}
function updateItem(ctx, roundId, itemId, body) {
  requireStaff(ctx);
  const round = ctx.db.prepare('SELECT * FROM biomedical_rounds WHERE id=?').get(roundId);
  assertRoundScope(ctx, round);
  if (round.status !== 'In Progress') throw new HttpError(409, 'This round is already completed');
  const item = ctx.db.prepare('SELECT * FROM biomedical_round_items WHERE id=? AND round_id=?').get(itemId, roundId);
  if (!item || !dataScope.canAccessAsset(ctx, item.asset_id)) throw new HttpError(404, 'Round item not found');
  if (!STATUSES.includes(body.status)) throw new HttpError(400, 'Choose a valid inspection result');
  const findings = String(body.findings || '').trim().slice(0,4000);
  if (body.status !== 'Operational' && !findings) throw new HttpError(400, 'Describe the finding for non-operational results');
  ctx.db.prepare(`UPDATE biomedical_round_items SET status=?, findings=?, action_required=?, reviewed_by=?, reviewed_at=? WHERE id=?`)
    .run(body.status, findings, body.action_required ? 1 : 0, ctx.user.username, new Date().toISOString(), itemId);
  audit(ctx, 'update', 'biomedical_round_items', itemId, `Round #${roundId}: asset #${item.asset_id} marked ${body.status}`,
    { status: body.status, findings, action_required: !!body.action_required });
  if (['Needs Attention', 'Out of Service'].includes(body.status) || !!body.action_required) {
    const asset = ctx.db.prepare('SELECT asset_tag FROM assets WHERE id=?').get(item.asset_id);
    const message = `Daily biomedical round #${roundId}: ${asset?.asset_tag || 'Asset #' + item.asset_id} recorded as ${body.status}.`;
    logic.notify(ctx.db, logic.managersForFacility(ctx.db, round.facility_id), message, '#/medicore-alerts',
      `biomed-round-${roundId}-item-${itemId}-${body.status}`);
  }
  return get(ctx, roundId);
}
function complete(ctx, id, body) {
  requireStaff(ctx);
  const round = ctx.db.prepare('SELECT * FROM biomedical_rounds WHERE id=?').get(id);
  assertRoundScope(ctx, round);
  if (round.status !== 'In Progress') throw new HttpError(409, 'Round is already completed');
  const pending = ctx.db.prepare("SELECT COUNT(*) AS n FROM biomedical_round_items WHERE round_id=? AND status='Pending'").get(id).n;
  if (pending) throw new HttpError(400, `${pending} equipment item(s) still need inspection`);
  const completedAt = new Date().toISOString();
  ctx.db.prepare("UPDATE biomedical_rounds SET status='Completed', completed_at=?, completed_by=?, notes=? WHERE id=?")
    .run(completedAt, ctx.user.username, String(body.notes || round.notes || '').slice(0,2000), id);
  audit(ctx, 'complete', 'biomedical_rounds', id, `Daily biomedical round #${id} completed`, { completed_at: completedAt });
  return get(ctx, id);
}

module.exports = { list, get, start, updateItem, complete };
