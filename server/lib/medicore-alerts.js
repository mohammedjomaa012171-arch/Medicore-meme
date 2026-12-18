// MediCore CMMS AI - Biomedical Alerts and Engineering Recommendations
// Alerts are derived from inspection evidence; recommendations are advisory only.
'use strict';

const { HttpError } = require('./crud');
const dataScope = require('./data-scope');

const STAFF = ['admin', 'supervisor', 'technician'];

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) {
    throw new HttpError(403, 'Biomedical staff role required');
  }
}

// Transparent, deterministic v1 guidance. This is not an LLM diagnosis and
// never changes asset status, creates work orders, or authorizes clinical use.
function recommendationFor(alert) {
  if (alert.observation_status === 'Out of Service') {
    return {
      code: 'OUT_OF_SERVICE_ASSESSMENT',
      title: 'Urgent technical assessment',
      guidance: 'Follow the facility equipment-isolation and escalation procedure. An authorized biomedical engineer should assess the reported finding before any return-to-service decision.',
      next_step: alert.open_work_order_id
        ? 'Update the linked work order with the inspection evidence and confirm the required technical checks.'
        : 'Review the finding and create a corrective work order if appropriate.',
    };
  }
  if (alert.observation_status === 'Needs Attention') {
    return {
      code: 'CONDITION_REVIEW',
      title: 'Review the equipment finding',
      guidance: 'Review the recorded observation against the manufacturer service information and the facility maintenance procedure. Determine whether corrective maintenance or monitoring is required.',
      next_step: alert.open_work_order_id
        ? 'Add the round findings to the existing open work order.'
        : 'Decide whether a corrective work order should be opened.',
    };
  }
  return {
    code: 'FOLLOW_UP_REVIEW',
    title: 'Follow-up requested',
    guidance: 'Review the technician finding and the requested follow-up, then document the engineering decision in the existing maintenance record or audit trail.',
    next_step: alert.open_work_order_id
      ? 'Update the linked work order with the follow-up decision.'
      : 'Review whether a work order or another documented action is needed.',
  };
}

function list(ctx) {
  requireStaff(ctx);
  const scoped = dataScope.roundScope(ctx, 'r');
  const scopedAssets = dataScope.scopeSql(ctx.user, 'assets');
  const scopedWorkOrders = dataScope.scopeSql(ctx.user, 'work_orders');
  const workOrderScopeClause = alias => scopedWorkOrders
    ? ` AND ${alias}.id IN (SELECT id FROM visible_work_orders)`
    : '';
  const rows = ctx.db.prepare(`
    ${scopedWorkOrders ? `WITH visible_work_orders AS (SELECT id FROM work_orders WHERE ${scopedWorkOrders.sql})` : ''}
    SELECT
      i.id AS round_item_id,
      i.round_id,
      i.asset_id,
      i.status AS observation_status,
      i.findings,
      i.action_required,
      i.reviewed_by,
      i.reviewed_at,
      r.round_date,
      r.status AS round_status,
      r.facility_id,
      r.department_id,
      f.name AS facility,
      d.name AS department,
      a.asset_tag,
      a.description AS asset_description,
      a.serial_number,
      a.status AS asset_status,
      m.manufacturer,
      m.model,
      (
        SELECT w.id FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')}
          AND w.status NOT IN ('Completed', 'Closed', 'Cancelled')
        ORDER BY
          CASE w.priority
            WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
            WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5
          END,
          w.id DESC
        LIMIT 1
      ) AS open_work_order_id,
      (
        SELECT w.wo_number FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')}
          AND w.status NOT IN ('Completed', 'Closed', 'Cancelled')
        ORDER BY
          CASE w.priority
            WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
            WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5
          END,
          w.id DESC
        LIMIT 1
      ) AS open_work_order_number,
      (
        SELECT w.status FROM work_orders w
        WHERE w.asset_id = a.id${workOrderScopeClause('w')}
          AND w.status NOT IN ('Completed', 'Closed', 'Cancelled')
        ORDER BY
          CASE w.priority
            WHEN 'Emergency' THEN 1 WHEN 'Urgent' THEN 2
            WHEN 'High' THEN 3 WHEN 'Normal' THEN 4 ELSE 5
          END,
          w.id DESC
        LIMIT 1
      ) AS open_work_order_status
    FROM biomedical_round_items i
    JOIN biomedical_rounds r ON r.id = i.round_id
    JOIN assets a ON a.id = i.asset_id
    LEFT JOIN facilities f ON f.id = r.facility_id
    LEFT JOIN departments d ON d.id = r.department_id
    LEFT JOIN models m ON m.id = a.model_id
    WHERE i.status <> 'Pending'
      AND (i.status IN ('Needs Attention', 'Out of Service') OR i.action_required = 1)
      ${scoped ? 'AND ' + scoped.sql : ''}
      ${scopedAssets ? 'AND i.asset_id IN (SELECT id FROM assets WHERE ' + scopedAssets.sql + ')' : ''}
      AND NOT EXISTS (
        SELECT 1
        FROM biomedical_round_items newer
        JOIN biomedical_rounds newer_round ON newer_round.id = newer.round_id
        WHERE newer.asset_id = i.asset_id
          AND newer.status <> 'Pending'
          AND (
            newer_round.round_date > r.round_date
            OR (newer_round.round_date = r.round_date AND newer_round.id > r.id)
          )
          AND (
            newer_round.status = 'Completed'
            OR newer.status IN ('Needs Attention', 'Out of Service')
            OR newer.action_required = 1
          )
      )
    ORDER BY
      CASE i.status WHEN 'Out of Service' THEN 1 WHEN 'Needs Attention' THEN 2 ELSE 3 END,
      r.round_date DESC, r.id DESC, a.asset_tag
    LIMIT 250
  `).all(...(scopedWorkOrders ? scopedWorkOrders.params : []), ...(scoped ? scoped.params : []), ...(scopedAssets ? scopedAssets.params : []));

  return rows.map(row => {
    const alert = { ...row };
    alert.alert_type = row.observation_status === 'Out of Service'
      ? 'Out of Service'
      : row.observation_status === 'Needs Attention' ? 'Needs Attention' : 'Follow-up';
    alert.recommendation = recommendationFor(alert);
    return alert;
  });
}

module.exports = { list, recommendationFor };
