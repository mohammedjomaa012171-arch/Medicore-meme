// MediCore Founder Command Center — privacy-preserving installation-wide overview.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const governance = require('./medicore-ai-governance');

class FounderCommandError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function requireFounder(db, user) {
  if (!governance.isFounder(db, user) || Number(user.facility_scope_all) !== 1) {
    throw new FounderCommandError(403, 'Verified Founder with global installation access is required.');
  }
}

function overview(db, user) {
  requireFounder(db, user);
  const today = new Date().toISOString().slice(0, 10);
  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM facilities) AS facilities,
      (SELECT COUNT(*) FROM departments) AS departments,
      (SELECT COUNT(*) FROM assets) AS assets,
      (SELECT COUNT(*) FROM assets WHERE status IN ('Active','In Service')) AS operational_assets,
      (SELECT COUNT(*) FROM assets WHERE status IN ('Out of Service','Awaiting Parts')) AS unavailable_assets,
      (SELECT COUNT(*) FROM work_orders WHERE status NOT IN ('Completed','Closed','Cancelled')) AS open_work_orders,
      (SELECT COUNT(*) FROM work_orders WHERE status NOT IN ('Completed','Closed','Cancelled') AND due_date IS NOT NULL AND due_date < ?) AS overdue_work_orders,
      (SELECT COUNT(*) FROM pm_schedules WHERE active = 1 AND next_due < ?) AS overdue_pm,
      (SELECT COUNT(*) FROM biomedical_rounds WHERE round_date >= date(?, '-30 day')) AS rounds_30d,
      (SELECT COUNT(*) FROM assets WHERE model_id IS NULL) AS assets_missing_model,
      (SELECT COUNT(*) FROM assets WHERE department_id IS NULL) AS assets_missing_department,
      (SELECT COUNT(*) FROM assets WHERE criticality IS NULL OR criticality = '') AS assets_missing_criticality,
      (SELECT COUNT(*) FROM assets WHERE serial_number IS NULL OR serial_number = '') AS assets_missing_serial
  `).get(today, today, today);

  const facilities = db.prepare(`
    SELECT f.id, f.name, f.code,
      (SELECT COUNT(*) FROM departments d WHERE d.facility_id = f.id) AS departments,
      (SELECT COUNT(*) FROM assets a WHERE a.facility_id = f.id) AS assets,
      (SELECT COUNT(*) FROM assets a WHERE a.facility_id = f.id AND a.status IN ('Active','In Service')) AS operational_assets,
      (SELECT COUNT(*) FROM assets a WHERE a.facility_id = f.id AND a.status IN ('Out of Service','Awaiting Parts')) AS unavailable_assets,
      (SELECT COUNT(*) FROM work_orders w LEFT JOIN assets a ON a.id = w.asset_id
        WHERE (a.facility_id = f.id OR (w.asset_id IS NULL AND w.department_id IN (SELECT id FROM departments WHERE facility_id = f.id)))
        AND w.status NOT IN ('Completed','Closed','Cancelled')) AS open_work_orders,
      (SELECT COUNT(*) FROM assets a WHERE a.facility_id = f.id AND (a.model_id IS NULL OR a.department_id IS NULL OR a.criticality IS NULL OR a.criticality = '')) AS incomplete_asset_records,
      (SELECT MAX(a.updated_at) FROM assets a WHERE a.facility_id = f.id) AS last_asset_update
    FROM facilities f ORDER BY f.name COLLATE NOCASE
  `).all();

  const completeness = totals.assets
    ? Math.round(100 * (1 - (totals.assets_missing_model + totals.assets_missing_department + totals.assets_missing_criticality)
      / (totals.assets * 3)))
    : null;
  const readiness = {
    completeness_percent: completeness,
    assets_missing_model: totals.assets_missing_model,
    assets_missing_department: totals.assets_missing_department,
    assets_missing_criticality: totals.assets_missing_criticality,
    assets_missing_serial: totals.assets_missing_serial,
    note: 'Completeness measures required engineering-register fields only. It is not a clinical safety or regulatory-compliance score.',
  };
  return {
    generated_at: new Date().toISOString(),
    scope: 'This installation only; aggregated operational and equipment-register metadata.',
    privacy: 'No patient records, staff names, usernames, contact details, serial numbers, free-text notes or individual work-order details are included.',
    totals,
    readiness,
    facilities,
    governance: governance.status(db, user),
    sharing: {
      enabled: false,
      reason: 'External ministry, organization or third-party data sharing is not enabled. Define data ownership, agreements, purpose, minimum fields, approval and retention before sharing.',
    },
  };
}

module.exports = { overview, requireFounder, FounderCommandError };
