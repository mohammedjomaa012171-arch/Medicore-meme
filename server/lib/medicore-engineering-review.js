// MediCore CMMS AI - explainable biomedical engineering review
// Read-only prioritization from existing CMMS evidence. Not a predictive model.
'use strict';

const crud = require('./crud');
const dataScope = require('./data-scope');
const { entities } = require('../schema');
const { HttpError } = crud;
const STAFF = ['admin', 'supervisor', 'technician'];
const ACTIVE_WO = "status NOT IN ('Completed','Closed','Cancelled')";

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) {
    throw new HttpError(403, 'Biomedical staff role required');
  }
}
function positiveId(value, label) {
  if (value == null || value === '') return null;
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Invalid ' + label + ' filter.');
  return id;
}

function analyzeMaintenanceTrend(row = {}) {
  const safeCount = value => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : 0;
  };
  const recent = safeCount(row.corrective_wo_last_90_days);
  const previous = safeCount(row.corrective_wo_previous_90_days);
  const total = safeCount(row.completed_corrective_wo_180_days);
  const repeatedCount = safeCount(row.top_failure_code_count_365_days);
  const repeatedCode = row.top_failure_code_365_days || null;
  const signals = [];

  if (repeatedCode && repeatedCount >= 2) {
    signals.push({
      code: 'REPEATED_RECORDED_FAILURE_CODE',
      label: 'Repeated recorded failure code',
      detail: repeatedCode + ' appears on ' + repeatedCount + ' completed corrective work orders in the last 365 days.',
    });
  }
  if (recent >= 2 && recent > previous) {
    signals.push({
      code: 'RECENT_CORRECTIVE_ACTIVITY_INCREASE',
      label: 'More corrective work orders in the recent 90-day period',
      detail: recent + ' completed corrective work orders in the last 90 days versus ' + previous + ' in the preceding 90 days.',
    });
  }

  return {
    method: 'Descriptive work-order trend indicators; not a predictive model or failure probability.',
    window_days: 365,
    completed_corrective_work_orders_180_days: total,
    recent_90_day_count: recent,
    preceding_90_day_count: previous,
    most_repeated_failure_code_365_days: repeatedCode,
    most_repeated_failure_code_count_365_days: repeatedCount,
    status: total < 2 ? 'Insufficient History'
      : signals.length ? 'Pattern To Review' : 'No Clear Increase Detected',
    signals,
  };
}

function summarizeFailurePatterns(rows = []) {
  const groups = new Map();
  for (const row of rows) {
    const category = row.device_category || 'Unclassified';
    const manufacturer = row.manufacturer || 'Unspecified';
    const model = row.model || 'Unspecified';
    const key = JSON.stringify([category, manufacturer, model]);
    if (!groups.has(key)) {
      groups.set(key, { category, manufacturer, model, failure_codes: [] });
    }
    groups.get(key).failure_codes.push({
      failure_code: row.failure_code,
      completed_corrective_work_orders: Number(row.work_order_count) || 0,
      affected_assets: Number(row.affected_asset_count) || 0,
    });
  }
  return [...groups.values()]
    .map(group => ({
      ...group,
      failure_codes: group.failure_codes.sort((a, b) =>
        b.completed_corrective_work_orders - a.completed_corrective_work_orders
        || String(a.failure_code).localeCompare(String(b.failure_code))
      ).slice(0, 3),
    }))
    .sort((a, b) =>
      (b.failure_codes[0]?.completed_corrective_work_orders || 0)
      - (a.failure_codes[0]?.completed_corrective_work_orders || 0)
    )
    .slice(0, 20);
}

function evaluate(row) {
  const evidence = [];
  const recommendations = [];
  let points = 0;
  const add = (code, label, weight, detail, action) => {
    points += weight;
    evidence.push({ code, label, detail, points: weight });
    if (action && !recommendations.includes(action)) recommendations.push(action);
  };

  if (row.asset_status === 'Out of Service') {
    add('ASSET_OUT_OF_SERVICE', 'Asset is currently Out of Service', 100,
      'The current asset register records this equipment as Out of Service.',
      'Keep the unit out of clinical use according to facility procedure until an authorized engineer completes and documents the required checks.');
  } else if (row.asset_status === 'Awaiting Parts') {
    add('ASSET_AWAITING_PARTS', 'Asset is awaiting parts', 60,
      'The current asset register records an Awaiting Parts status.',
      'Review the linked corrective work order, parts availability and expected repair plan.');
  }

  if (row.latest_round_status === 'Out of Service') {
    add('LATEST_ROUND_OUT_OF_SERVICE', 'Latest completed round recorded Out of Service', 100,
      [row.latest_round_date, row.latest_round_findings].filter(Boolean).join(' · '),
      'Review the latest inspection evidence and obtain an authorized engineering assessment before any return-to-service decision.');
  } else if (row.latest_round_status === 'Needs Attention') {
    add('LATEST_ROUND_NEEDS_ATTENTION', 'Latest completed round recorded Needs Attention', 35,
      [row.latest_round_date, row.latest_round_findings].filter(Boolean).join(' · '),
      'Review the inspection finding against the OEM documentation and determine whether corrective maintenance is required.');
  }

  if (row.latest_round_action_required) {
    add('ROUND_ACTION_REQUIRED', 'Biomedical round requires follow-up', 15,
      'The latest completed inspection marked an action or follow-up as required.',
      'Document the engineering follow-up decision in the relevant work order or other controlled maintenance record.');
  }

  if (row.open_recall_count > 0) {
    add('OPEN_RECALL', 'Open recall / field safety notice applies', 100,
      row.open_recall_count + ' open recall association(s) remain linked to this asset.',
      'Review the manufacturer or issuing-authority notice, affected serial/lot scope and recorded recall action before deciding the next step.');
  }

  if (row.overdue_pm_count > 0) {
    add('OVERDUE_PM', 'Preventive maintenance is overdue', 25,
      row.overdue_pm_count + ' active PM schedule(s) overdue; earliest due date: ' + (row.earliest_overdue_pm || 'not recorded') + '.',
      'Review the overdue PM schedule and plan the maintenance using the approved procedure and assigned biomedical team.');
  }

  if (row.asset_criticality === 'Life Support') {
    add('LIFE_SUPPORT_CRITICALITY', 'Asset criticality is Life Support', 30,
      'Life Support criticality is recorded in the asset register.',
      'Give this asset priority in engineering review and ensure escalation follows the facility equipment-management policy.');
  } else if (row.asset_criticality === 'High') {
    add('HIGH_CRITICALITY', 'Asset criticality is High', 20,
      'High criticality is recorded in the asset register.',
      'Include this asset in the next planned engineering review.');
  }

  if (row.asset_risk_score != null && Number(row.asset_risk_score) >= 15) {
    add('HIGH_REGISTERED_RISK_SCORE', 'High user-entered asset risk score', 15,
      'The asset register risk score is ' + row.asset_risk_score + ' / 20. This is an existing recorded value, not a model prediction.',
      'Confirm that the recorded risk score is current and supported by the facility risk assessment.');
  }

  if (row.is_test_equipment && row.cal_due_date && row.cal_due_date < row.today) {
    add('CALIBRATION_OVERDUE', 'Test equipment calibration is overdue', 25,
      'Calibration due date: ' + row.cal_due_date + '.',
      'Check the calibration certificate and arrange calibration before using this test equipment for acceptance or safety testing.');
  }

  if (row.cyber_risk === 'Critical' || row.cyber_risk === 'High' || row.patch_status === 'Unsupported') {
    add('CYBER_REVIEW', 'Cybersecurity review flag', row.cyber_risk === 'Critical' ? 30 : 15,
      ['Cyber risk: ' + (row.cyber_risk || 'not recorded'), 'Patch status: ' + (row.patch_status || 'not recorded')].join(' · '),
      'Refer the device to the hospital IT / biomedical cybersecurity process; do not apply unapproved software or firmware changes.');
  }

  const priority = points >= 100 ? 'Immediate Review'
    : points >= 60 ? 'High Review'
      : points >= 30 ? 'Review' : points > 0 ? 'Monitor' : 'Routine';

  if (!recommendations.length) {
    recommendations.push('No active review trigger was found in the available records. Continue the approved preventive-maintenance schedule and routine biomedical rounds.');
  }

  return {
    priority_points: points,
    review_priority: priority,
    evidence,
    recommendations,
    open_work_order_id: row.open_work_order_id,
    open_work_order_number: row.open_work_order_number,
    open_work_order_status: row.open_work_order_status,
    open_work_order_priority: row.open_work_order_priority,
    maintenance_trend: analyzeMaintenanceTrend(row),
    overdue_pm_count: row.overdue_pm_count,
    open_recall_count: row.open_recall_count,
  };
}

function list(ctx, query = {}) {
  requireStaff(ctx);
  const facilityId = positiveId(query.facility_id, 'facility');
  const departmentId = positiveId(query.department_id, 'department');
  const today = new Date().toISOString().slice(0, 10);
  const where = ["a.status NOT IN ('Retired','Disposed')"];
  const scopedWorkOrders = dataScope.scopeSql(ctx.user, entities.work_orders);
  const workOrderScopeClause = alias => scopedWorkOrders
    ? ` AND ${alias}.id IN (SELECT id FROM visible_work_orders)`
    : '';
  // The CTE is placed before the SELECT, so its parameters must come first.
  const params = [...(scopedWorkOrders ? scopedWorkOrders.params : []), today, today];
  const scopedAssets = dataScope.scopeSql(ctx.user, entities.assets);
  if (scopedAssets) { where.push(`a.id IN (SELECT id FROM assets WHERE ${scopedAssets.sql})`); params.push(...scopedAssets.params); }
  if (facilityId != null) {
    if (!dataScope.canAccessFacility(ctx, facilityId)) throw new HttpError(404, 'Facility not found.');
    where.push('a.facility_id = ?'); params.push(facilityId);
  }
  if (departmentId != null) {
    if (!dataScope.canAccessDepartment(ctx, departmentId)) throw new HttpError(404, 'Department not found.');
    where.push('a.department_id = ?'); params.push(departmentId);
  }

  const rows = ctx.db.prepare(`
    ${scopedWorkOrders ? `WITH visible_work_orders AS (SELECT id FROM work_orders WHERE ${scopedWorkOrders.sql})` : ''}
    SELECT
      a.id AS asset_id, a.asset_tag, a.description AS asset_description,
      a.serial_number, a.status AS asset_status,
      a.criticality AS asset_criticality, a.risk_score AS asset_risk_score,
      a.facility_id, f.name AS facility,
      a.department_id, d.name AS department,
      a.is_test_equipment, a.cal_due_date,
      a.cyber_risk, a.patch_status,
      m.manufacturer, m.model, m.category AS device_category,
      (
        SELECT i.status
        FROM biomedical_round_items i
        JOIN biomedical_rounds r ON r.id = i.round_id
        WHERE i.asset_id = a.id AND r.status = 'Completed'
        ORDER BY r.round_date DESC, r.id DESC LIMIT 1
      ) AS latest_round_status,
      (
        SELECT r.round_date
        FROM biomedical_round_items i
        JOIN biomedical_rounds r ON r.id = i.round_id
        WHERE i.asset_id = a.id AND r.status = 'Completed'
        ORDER BY r.round_date DESC, r.id DESC LIMIT 1
      ) AS latest_round_date,
      (
        SELECT i.findings
        FROM biomedical_round_items i
        JOIN biomedical_rounds r ON r.id = i.round_id
        WHERE i.asset_id = a.id AND r.status = 'Completed'
        ORDER BY r.round_date DESC, r.id DESC LIMIT 1
      ) AS latest_round_findings,
      (
        SELECT i.action_required
        FROM biomedical_round_items i
        JOIN biomedical_rounds r ON r.id = i.round_id
        WHERE i.asset_id = a.id AND r.status = 'Completed'
        ORDER BY r.round_date DESC, r.id DESC LIMIT 1
      ) AS latest_round_action_required,
      (
        SELECT COUNT(*)
        FROM pm_schedules p
        WHERE p.asset_id = a.id AND p.active = 1 AND p.next_due < ?
      ) AS overdue_pm_count,
      (
        SELECT MIN(p.next_due)
        FROM pm_schedules p
        WHERE p.asset_id = a.id AND p.active = 1 AND p.next_due < ?
      ) AS earliest_overdue_pm,
      (
        SELECT COUNT(*)
        FROM recall_assets ra
        JOIN recalls rc ON rc.id = ra.recall_id
        WHERE ra.asset_id = a.id
          AND ra.status = 'Affected'
          AND rc.status IN ('Open','In Progress')
      ) AS open_recall_count,
      (
        SELECT w.id FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND ${ACTIVE_WO}
        ORDER BY CASE w.priority
          WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
          WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5 END,
          w.id DESC LIMIT 1
      ) AS open_work_order_id,
      (
        SELECT w.wo_number FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND ${ACTIVE_WO}
        ORDER BY CASE w.priority
          WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
          WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5 END,
          w.id DESC LIMIT 1
      ) AS open_work_order_number,
      (
        SELECT w.status FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND ${ACTIVE_WO}
        ORDER BY CASE w.priority
          WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
          WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5 END,
          w.id DESC LIMIT 1
      ) AS open_work_order_status,
      (
        SELECT w.priority FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND ${ACTIVE_WO}
        ORDER BY CASE w.priority
          WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
          WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5 END,
          w.id DESC LIMIT 1
      ) AS open_work_order_priority,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')}
      ) AS work_order_history_count,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.status IN ('Completed','Closed')
      ) AS completed_work_order_count,
      (
        SELECT w.type FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.status IN ('Completed','Closed')
        ORDER BY COALESCE(w.completed_at, w.updated_at, w.created_at) DESC, w.id DESC
        LIMIT 1
      ) AS latest_completed_work_order_type,
      (
        SELECT w.completed_at FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.status IN ('Completed','Closed')
        ORDER BY COALESCE(w.completed_at, w.updated_at, w.created_at) DESC, w.id DESC
        LIMIT 1
      ) AS latest_completed_work_order_at,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.type = 'Corrective'
          AND w.status IN ('Completed','Closed')
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-90 days')
      ) AS corrective_wo_last_90_days,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.type = 'Corrective'
          AND w.status IN ('Completed','Closed')
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) < julianday('now', '-90 days')
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-180 days')
      ) AS corrective_wo_previous_90_days,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.type = 'Corrective'
          AND w.status IN ('Completed','Closed')
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-180 days')
      ) AS completed_corrective_wo_180_days,
      (
        SELECT w.failure_code FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.type = 'Corrective'
          AND w.status IN ('Completed','Closed')
          AND NULLIF(TRIM(w.failure_code), '') IS NOT NULL
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-365 days')
        GROUP BY w.failure_code
        ORDER BY COUNT(*) DESC, w.failure_code ASC
        LIMIT 1
      ) AS top_failure_code_365_days,
      (
        SELECT COUNT(*) FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')} AND w.type = 'Corrective'
          AND w.status IN ('Completed','Closed')
          AND NULLIF(TRIM(w.failure_code), '') = (
            SELECT w2.failure_code FROM work_orders w2
            WHERE w2.asset_id = a.id${workOrderScopeClause('w2')} AND w2.type = 'Corrective'
              AND w2.status IN ('Completed','Closed')
              AND NULLIF(TRIM(w2.failure_code), '') IS NOT NULL
              AND julianday(COALESCE(w2.completed_at, w2.updated_at, w2.created_at)) >= julianday('now', '-365 days')
            GROUP BY w2.failure_code
            ORDER BY COUNT(*) DESC, w2.failure_code ASC
            LIMIT 1
          )
          AND julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-365 days')
      ) AS top_failure_code_count_365_days
    FROM assets a
    LEFT JOIN facilities f ON f.id = a.facility_id
    LEFT JOIN departments d ON d.id = a.department_id
    LEFT JOIN models m ON m.id = a.model_id
    WHERE ${where.join(' AND ')}
    ORDER BY a.asset_tag, a.id
    LIMIT 1000
  `).all(...params);

  const patternWhere = [
    "w.type = 'Corrective'",
    "w.status IN ('Completed','Closed')",
    "NULLIF(TRIM(w.failure_code), '') IS NOT NULL",
    "julianday(COALESCE(w.completed_at, w.updated_at, w.created_at)) >= julianday('now', '-365 days')",
  ];
  const patternParams = [];
  // Aggregate failure-pattern data must obey the same server-side row scope
  // as the per-asset review list, even when the caller omits UI filters.
  const scopedPatternAssets = dataScope.scopeSql(ctx.user, entities.assets);
  if (scopedPatternAssets) {
    patternWhere.push(`a.id IN (SELECT id FROM assets WHERE ${scopedPatternAssets.sql})`);
    patternParams.push(...scopedPatternAssets.params);
  }
  if (scopedWorkOrders) {
    patternWhere.push(`w.id IN (SELECT id FROM work_orders WHERE ${scopedWorkOrders.sql})`);
    patternParams.push(...scopedWorkOrders.params);
  }
  if (facilityId != null) { patternWhere.push('a.facility_id = ?'); patternParams.push(facilityId); }
  if (departmentId != null) { patternWhere.push('a.department_id = ?'); patternParams.push(departmentId); }
  const failurePatternRows = ctx.db.prepare(`
    SELECT
      m.category AS device_category,
      m.manufacturer,
      m.model,
      TRIM(w.failure_code) AS failure_code,
      COUNT(*) AS work_order_count,
      COUNT(DISTINCT a.id) AS affected_asset_count
    FROM work_orders w
    JOIN assets a ON a.id = w.asset_id
    LEFT JOIN models m ON m.id = a.model_id
    WHERE ${patternWhere.join(' AND ')}
    GROUP BY m.category, m.manufacturer, m.model, TRIM(w.failure_code)
    ORDER BY COUNT(*) DESC, m.category, m.manufacturer, m.model, TRIM(w.failure_code)
    LIMIT 100
  `).all(...patternParams);
  const failurePatterns = summarizeFailurePatterns(failurePatternRows);

  const evaluated = rows.map(row => {
    const result = evaluate({ ...row, today });
    return { ...row, ...result, rule_version: '1.0' };
  });
  const priorityOrder = { 'Immediate Review': 0, 'High Review': 1, Review: 2, Monitor: 3, Routine: 4 };
  evaluated.sort((a, b) =>
    (priorityOrder[a.review_priority] - priorityOrder[b.review_priority])
    || (b.priority_points - a.priority_points)
    || String(a.asset_tag || '').localeCompare(String(b.asset_tag || ''))
  );
  return {
    rule_version: '1.0',
    method: 'Explainable deterministic rules; no predictive model or external AI provider.',
    filters: { facility_id: facilityId, department_id: departmentId },
    total: evaluated.length,
    summary: {
      immediate_review: evaluated.filter(x => x.review_priority === 'Immediate Review').length,
      high_review: evaluated.filter(x => x.review_priority === 'High Review').length,
      review: evaluated.filter(x => x.review_priority === 'Review').length,
      monitor: evaluated.filter(x => x.review_priority === 'Monitor').length,
      routine: evaluated.filter(x => x.review_priority === 'Routine').length,
    },
    failure_patterns: failurePatterns,
    items: evaluated,
  };
}

 
const DECISIONS = ['Action Planned', 'Deferred', 'Not Applicable', 'Escalated', 'More Information Required'];

function recordDecision(ctx, body = {}) {
  requireStaff(ctx);
  const assetId = positiveId(body.asset_id, 'asset');
  if (!assetId) throw new HttpError(400, 'An asset is required.');
  const decision = String(body.decision || '');
  if (!DECISIONS.includes(decision)) throw new HttpError(400, 'Choose a valid engineering decision.');
  const notes = String(body.notes || '').trim();
  if (notes.length < 5) throw new HttpError(400, 'Enter at least five characters describing the engineering rationale.');
  if (notes.length > 4000) throw new HttpError(400, 'Decision notes are limited to 4000 characters.');

  const asset = ctx.db.prepare('SELECT id, facility_id, department_id FROM assets WHERE id=?').get(assetId);
  if (!asset || !dataScope.canAccessAsset(ctx, assetId)) throw new HttpError(404, 'Asset not found.');
  const current = list(ctx, {
    facility_id: asset.facility_id || undefined,
    department_id: asset.department_id || undefined,
  }).items.find(x => Number(x.asset_id) === assetId);
  if (!current) throw new HttpError(409, 'This asset is not available for an active engineering review.');

  const workOrderId = positiveId(body.work_order_id, 'work order');
  if (workOrderId) {
    const wo = ctx.db.prepare('SELECT id, asset_id FROM work_orders WHERE id=?').get(workOrderId);
    if (!wo || !dataScope.visible(ctx, 'work_orders', workOrderId) || Number(wo.asset_id) !== assetId) {
      throw new HttpError(400, 'The linked work order must belong to the selected asset.');
    }
  }

  const latestRoundItem = ctx.db.prepare(`
    SELECT i.id
    FROM biomedical_round_items i
    JOIN biomedical_rounds r ON r.id = i.round_id
    WHERE i.asset_id = ? AND r.status = 'Completed'
    ORDER BY r.round_date DESC, r.id DESC LIMIT 1
  `).get(assetId);
  const evidenceSnapshot = {
    rule_version: current.rule_version,
    priority_points: current.priority_points,
    review_priority: current.review_priority,
    evidence: current.evidence,
    recommendations: current.recommendations,
  };
  const decidedAt = new Date().toISOString();
  const id = Number(ctx.db.prepare(`
    INSERT INTO medicore_review_decisions
      (asset_id, round_item_id, work_order_id, decision, notes, rule_version,
       priority_points, review_priority, evidence_json, decided_by, decided_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    assetId, latestRoundItem?.id || null, workOrderId, decision, notes,
    current.rule_version, current.priority_points, current.review_priority,
    JSON.stringify(evidenceSnapshot), ctx.user.username, decidedAt,
  ).lastInsertRowid);
  crud.audit(ctx, 'engineering-review-decision', 'medicore_review_decisions', id,
    `Engineering review decision for asset ${current.asset_tag}: ${decision}`,
    { asset_id: assetId, work_order_id: workOrderId, decision, priority_points: current.priority_points });
  return decisionById(ctx, id);
}

function decisionById(ctx, id) {
  const row = ctx.db.prepare(`
    SELECT d.*, a.asset_tag, a.description AS asset_description, w.wo_number
    FROM medicore_review_decisions d
    JOIN assets a ON a.id = d.asset_id
    LEFT JOIN work_orders w ON w.id = d.work_order_id
    WHERE d.id = ?
  `).get(id);
  if (!row || !dataScope.canAccessAsset(ctx, row.asset_id)) throw new HttpError(404, 'Engineering decision not found.');
  let evidenceSnapshot = {};
  try { evidenceSnapshot = JSON.parse(row.evidence_json || '{}'); } catch { evidenceSnapshot = {}; }
  return { ...row, evidence_snapshot: evidenceSnapshot };
}

function listDecisions(ctx, query = {}) {
  requireStaff(ctx);
  const assetId = positiveId(query.asset_id, 'asset');
  const limitValue = Number(query.limit || 100);
  if (!Number.isInteger(limitValue) || limitValue < 1 || limitValue > 500) {
    throw new HttpError(400, 'Decision history limit must be between 1 and 500.');
  }
  const where = [];
  const params = [];
  const scopedAssets = dataScope.scopeSql(ctx.user, entities.assets);
  if (scopedAssets) { where.push(`d.asset_id IN (SELECT id FROM assets WHERE ${scopedAssets.sql})`); params.push(...scopedAssets.params); }
  if (assetId != null) {
    if (!dataScope.canAccessAsset(ctx, assetId)) throw new HttpError(404, 'Asset not found.');
    where.push('d.asset_id = ?'); params.push(assetId);
  }
  const rows = ctx.db.prepare(`
    SELECT d.*, a.asset_tag, a.description AS asset_description, f.name AS facility,
      dep.name AS department, w.wo_number
    FROM medicore_review_decisions d
    JOIN assets a ON a.id = d.asset_id
    LEFT JOIN facilities f ON f.id = a.facility_id
    LEFT JOIN departments dep ON dep.id = a.department_id
    LEFT JOIN work_orders w ON w.id = d.work_order_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY d.decided_at DESC, d.id DESC
    LIMIT ?
  `).all(...params, limitValue);
  return rows.map(row => {
    let evidenceSnapshot = {};
    try { evidenceSnapshot = JSON.parse(row.evidence_json || '{}'); } catch { evidenceSnapshot = {}; }
    return { ...row, evidence_snapshot: evidenceSnapshot };
  });
}

module.exports = { list, evaluate, analyzeMaintenanceTrend, summarizeFailurePatterns, positiveId, recordDecision, listDecisions };
