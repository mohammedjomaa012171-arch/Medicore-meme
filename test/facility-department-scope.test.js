// MediCore CMMS AI - facility and department authorization tests.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbm = require('../server/db');
const crud = require('../server/lib/crud');
const dataScope = require('../server/lib/data-scope');
const reports = require('../server/lib/reports');
const pmPlanner = require('../server/lib/pm-planner');
const logic = require('../server/lib/logic');
const engineeringReview = require('../server/lib/medicore-engineering-review');
const medicoreAlerts = require('../server/lib/medicore-alerts');
const knowledgeRetrieval = require('../server/lib/knowledge-retrieval');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-scope-'));
  const db = dbm.open(dir);
  const insert = (sql, ...values) => Number(db.prepare(sql).run(...values).lastInsertRowid);

  const facilityA = insert('INSERT INTO facilities (name) VALUES (?)', 'Hospital A');
  const facilityB = insert('INSERT INTO facilities (name) VALUES (?)', 'Hospital B');
  const departmentA1 = insert('INSERT INTO departments (name, facility_id) VALUES (?, ?)', 'Imaging', facilityA);
  const departmentA2 = insert('INSERT INTO departments (name, facility_id) VALUES (?, ?)', 'ICU', facilityA);
  const departmentB1 = insert('INSERT INTO departments (name, facility_id) VALUES (?, ?)', 'Emergency', facilityB);

  const addUser = (username, role, facility_id, facility_scope_all = 0) => insert(
    'INSERT INTO users (username, full_name, role, email, facility_id, facility_scope_all, active) VALUES (?, ?, ?, ?, ?, ?, 1)',
    username, username, role, username + '@example.test', facility_id, facility_scope_all,
  );
  const technicianId = addUser('tech-a', 'technician', facilityA);
  const supervisorId = addUser('supervisor-a', 'supervisor', facilityA);
  const localAdminId = addUser('admin-a', 'admin', facilityA, 0);
  const globalAdminId = addUser('admin-global', 'admin', facilityA, 1);

  insert('INSERT INTO user_departments (user_id, department_id, active) VALUES (?, ?, 1)', technicianId, departmentA1);

  const assetA1 = insert(
    'INSERT INTO assets (asset_tag, description, facility_id, department_id, status) VALUES (?, ?, ?, ?, ?)',
    'A-001', 'Patient monitor A', facilityA, departmentA1, 'Active',
  );
  const assetA2 = insert(
    'INSERT INTO assets (asset_tag, description, facility_id, department_id, status) VALUES (?, ?, ?, ?, ?)',
    'A-002', 'Ventilator A', facilityA, departmentA2, 'Active',
  );
  const assetB1 = insert(
    'INSERT INTO assets (asset_tag, description, facility_id, department_id, status) VALUES (?, ?, ?, ?, ?)',
    'B-001', 'Defibrillator B', facilityB, departmentB1, 'Active',
  );
  const workOrderA1 = insert(
    'INSERT INTO work_orders (type, status, asset_id, department_id) VALUES (?, ?, ?, ?)',
    'Corrective', 'Open', assetA1, departmentA1,
  );
  const workOrderA2 = insert(
    'INSERT INTO work_orders (type, status, asset_id, department_id) VALUES (?, ?, ?, ?)',
    'Corrective', 'Open', assetA2, departmentA2,
  );
  const workOrderB1 = insert(
    'INSERT INTO work_orders (type, status, asset_id, department_id) VALUES (?, ?, ?, ?)',
    'Corrective', 'Open', assetB1, departmentB1,
  );

  const context = (id, username, role, facility_id, facility_scope_all = 0) => ({
    db, ip: 'test', user: { id, username, role, facility_id, facility_scope_all },
  });

  return {
    dir, db, insert, facilityA, facilityB, departmentA1, departmentA2, departmentB1,
    technicianId, supervisorId, localAdminId, globalAdminId, assetA1, assetA2, assetB1,
    workOrderA1, workOrderA2, workOrderB1, context,
  };
}

test('public service requests reject unknown departments and cross-facility equipment routing', t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const context = { db: f.db, user: null, ip: 'test' };
  const base = {
    requester_name: 'Nurse', requester_email: 'nurse@example.test',
    problem: 'Equipment requires inspection', asset_text: 'A-001',
  };
  assert.throws(
    () => logic.publicSubmit(context, { ...base, department_id: f.departmentB1 }),
    error => error.status === 400,
    'public request must not route an asset to a different facility',
  );
  assert.throws(
    () => logic.publicSubmit(context, { ...base, department_id: 999999999 }),
    error => error.status === 400,
    'public request must reject a department ID that does not exist',
  );
});

test('biomedical alerts do not expose work orders from an unassigned department', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });

  const roundId = f.insert(`
    INSERT INTO biomedical_rounds
      (facility_id, department_id, round_date, status, created_by, created_at)
    VALUES (?, ?, ?, 'Completed', ?, ?)
  `, f.facilityA, f.departmentA1, new Date().toISOString().slice(0, 10), 'supervisor-a', new Date().toISOString());
  f.insert(`
    INSERT INTO biomedical_round_items (round_id, asset_id, status, findings, action_required)
    VALUES (?, ?, 'Needs Attention', ?, 1)
  `, roundId, f.assetA1, 'Inspection needs engineering review');

  const otherDepartmentWorkOrder = f.insert(`
    INSERT INTO work_orders
      (type, status, priority, asset_id, department_id, problem)
    VALUES ('Corrective', 'Open', 'Emergency', ?, ?, ?)
  `, f.assetA1, f.departmentA2, 'Confidential issue in another department');

  const technician = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);
  const technicianAlerts = medicoreAlerts.list(technician);
  assert.equal(technicianAlerts.length, 1);
  assert.equal(technicianAlerts[0].open_work_order_id, f.workOrderA1,
    'technician alert should link only to an authorized work order');
  assert.notEqual(technicianAlerts[0].open_work_order_id, otherDepartmentWorkOrder);

  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  const supervisorAlerts = medicoreAlerts.list(supervisor);
  assert.equal(supervisorAlerts[0].open_work_order_id, otherDepartmentWorkOrder,
    'facility supervisor may review work orders across departments in the same hospital');

  const globalAdmin = f.context(f.globalAdminId, 'admin-global', 'admin', f.facilityA, 1);
  const globalAlerts = medicoreAlerts.list(globalAdmin);
  assert.equal(globalAlerts[0].open_work_order_id, otherDepartmentWorkOrder,
    'global administrator retains visibility');
});

test('engineering-review failure-pattern aggregates respect facility and technician department scope', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });

  const completedAt = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const addCompletedFailure = (assetId, departmentId, failureCode) => f.insert(
    `INSERT INTO work_orders
      (type, status, asset_id, department_id, failure_code, completed_at, updated_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    'Corrective', 'Completed', assetId, departmentId, failureCode, completedAt, completedAt, completedAt,
  );

  addCompletedFailure(f.assetA1, f.departmentA1, 'FACILITY-A-ONLY');
  addCompletedFailure(f.assetA1, f.departmentA2, 'OTHER-DEPARTMENT-ONLY');
  addCompletedFailure(f.assetA1, f.departmentA2, 'OTHER-DEPARTMENT-ONLY');
  addCompletedFailure(f.assetB1, f.departmentB1, 'FACILITY-B-ONLY');

  const technician = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);
  const technicianReview = engineeringReview.list(technician, {});
  const technicianCodes = technicianReview.failure_patterns.flatMap(group =>
    group.failure_codes.map(item => item.failure_code));
  assert.ok(technicianCodes.includes('FACILITY-A-ONLY'));
  assert.equal(technicianCodes.includes('FACILITY-B-ONLY'), false,
    'technician must not receive cross-facility failure-pattern aggregates');
  assert.equal(technicianCodes.includes('OTHER-DEPARTMENT-ONLY'), false,
    'technician must not receive failure-pattern aggregates from an unassigned department');
  const technicianAssetReview = technicianReview.items.find(item => item.asset_id === f.assetA1);
  assert.equal(technicianAssetReview.maintenance_trend.most_repeated_failure_code_365_days, 'FACILITY-A-ONLY',
    'per-asset maintenance history must exclude work orders from unassigned departments');

  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  const supervisorReview = engineeringReview.list(supervisor, {});
  const supervisorCodes = supervisorReview.failure_patterns.flatMap(group =>
    group.failure_codes.map(item => item.failure_code));
  assert.equal(supervisorCodes.includes('FACILITY-B-ONLY'), false,
    'facility supervisor must not receive another hospital\'s failure-pattern aggregates');
  assert.ok(supervisorCodes.includes('OTHER-DEPARTMENT-ONLY'),
    'facility supervisor can review departments within the same facility');

  const globalAdmin = f.context(f.globalAdminId, 'admin-global', 'admin', f.facilityA, 1);
  const globalReview = engineeringReview.list(globalAdmin, {});
  const globalCodes = globalReview.failure_patterns.flatMap(group =>
    group.failure_codes.map(item => item.failure_code));
  assert.ok(globalCodes.includes('FACILITY-B-ONLY'),
    'explicit global administrator retains cross-facility oversight');
});

test('technicians are limited to explicit multi-department memberships', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const tech = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);

  assert.deepEqual(crud.list(tech, 'departments').rows.map(r => r.id), [f.departmentA1]);
  assert.deepEqual(crud.list(tech, 'assets').rows.map(r => r.id), [f.assetA1]);
  assert.deepEqual(crud.list(tech, 'work_orders').rows.map(r => r.id), [f.workOrderA1]);
  assert.throws(() => crud.get(tech, 'assets', f.assetA2), { status: 404 });
  assert.throws(() => crud.get(tech, 'work_orders', f.workOrderB1), { status: 404 });

  // Supervisors see their home facility, while technicians see only assigned departments.
  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  assert.deepEqual(
    new Set(crud.list(supervisor, 'assets').rows.map(r => r.id)),
    new Set([f.assetA1, f.assetA2]),
  );
  assert.throws(() => crud.get(supervisor, 'assets', f.assetB1), { status: 404 });
});

test('local RAG retrieves only authorized equipment documents', t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  const ownManual = crud.create(supervisor, 'documents', {
    title: 'Patient monitor service manual',
    doc_type: 'Service Manual',
    asset_id: f.assetA1,
    body: 'Battery replacement and alarm verification procedure for the assigned patient monitor.',
  });
  crud.create(supervisor, 'documents', {
    title: 'Other department ventilator manual',
    doc_type: 'Service Manual',
    asset_id: f.assetA2,
    body: 'Battery replacement and alarm verification procedure for a different department.',
  });
  crud.create(f.context(f.globalAdminId, 'admin-global', 'admin', f.facilityA, 1), 'documents', {
    title: 'Other hospital defibrillator manual',
    doc_type: 'Service Manual',
    asset_id: f.assetB1,
    body: 'Battery replacement and alarm verification procedure for another hospital.',
  });

  const technician = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);
  const sources = knowledgeRetrieval.retrieve(technician, 'battery replacement alarm verification', {
    assetId: f.assetA1,
  });
  assert.deepEqual(sources.map(source => source.document_id), [ownManual.id]);
  assert.match(sources[0].excerpt, /Battery replacement/);
  assert.equal(sources.some(source => /ventilator|defibrillator/i.test(source.title)), false);
});

test('department membership can grant a technician access to more than one department', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  crud.create(supervisor, 'user_departments', {
    user_id: f.technicianId, department_id: f.departmentA2, active: 1,
  });
  const tech = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);
  assert.deepEqual(
    new Set(crud.list(tech, 'assets').rows.map(r => r.id)),
    new Set([f.assetA1, f.assetA2]),
  );
});

test('cross-scope writes are rejected and an attempted reassignment is rolled back', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const tech = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);

  assert.throws(
    () => crud.update(tech, 'assets', f.assetA1, { department_id: f.departmentA2 }),
    { status: 403 },
  );
  assert.equal(f.db.prepare('SELECT department_id FROM assets WHERE id=?').get(f.assetA1).department_id, f.departmentA1);

  const before = f.db.prepare('SELECT COUNT(*) n FROM assets').get().n;
  assert.throws(
    () => crud.create(tech, 'assets', {
      description: 'Unauthorized cross-facility asset',
      facility_id: f.facilityB,
      department_id: f.departmentB1,
    }),
    { status: 403 },
  );
  assert.equal(f.db.prepare('SELECT COUNT(*) n FROM assets').get().n, before);
});

test('facility-wide access is limited to the home facility unless explicitly granted to an admin', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const localAdmin = f.context(f.localAdminId, 'admin-a', 'admin', f.facilityA, 0);
  const globalAdmin = f.context(f.globalAdminId, 'admin-global', 'admin', f.facilityA, 1);
  assert.deepEqual(
    new Set(crud.list(localAdmin, 'assets').rows.map(r => r.id)),
    new Set([f.assetA1, f.assetA2]),
  );
  assert.deepEqual(
    new Set(crud.list(globalAdmin, 'assets').rows.map(r => r.id)),
    new Set([f.assetA1, f.assetA2, f.assetB1]),
  );
});

test('scheduled SLA and overdue notifications do not cross facility boundaries', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisorB = f.insert(
    'INSERT INTO users (username, full_name, role, email, facility_id, active) VALUES (?, ?, ?, ?, ?, 1)',
    'supervisor-b', 'Supervisor B', 'supervisor', 'supervisor-b@example.test', f.facilityB,
  );
  f.db.prepare(`UPDATE work_orders
    SET priority='Emergency', requested_at='2000-01-01T00:00:00.000Z', due_date='2000-01-01'
    WHERE id=?`).run(f.workOrderB1);
  logic.runAlerts({ db: f.db, internal: true });

  const externalManagerNotes = f.db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND dedupe_key IN (?, ?)')
    .get(f.localAdminId, `esc-${f.workOrderB1}`, `overdue-${f.workOrderB1}`).n;
  assert.equal(externalManagerNotes, 0, 'another facility local admin must not receive this alert');

  const localManagerNotes = f.db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND dedupe_key IN (?, ?)')
    .get(supervisorB, `esc-${f.workOrderB1}`, `overdue-${f.workOrderB1}`).n;
  assert.equal(localManagerNotes, 2, 'the owning facility supervisor receives SLA and overdue alerts');

  const globalManagerNotes = f.db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND dedupe_key IN (?, ?)')
    .get(f.globalAdminId, `esc-${f.workOrderB1}`, `overdue-${f.workOrderB1}`).n;
  assert.equal(globalManagerNotes, 2, 'the explicit global administrator retains oversight');
});

test('legacy single-facility migration preserves historical technician department assignments', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-legacy-scope-'));
  const legacy = new (require('node:sqlite').DatabaseSync)(path.join(dir, 'libre.db'));
  legacy.exec(`
    CREATE TABLE facilities (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT, facility_id INTEGER);
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, full_name TEXT, role TEXT, email TEXT, facility_id INTEGER, active INTEGER);
    CREATE TABLE assets (id INTEGER PRIMARY KEY, asset_tag TEXT, facility_id INTEGER, department_id INTEGER, status TEXT);
    CREATE TABLE work_orders (id INTEGER PRIMARY KEY, type TEXT, status TEXT, asset_id INTEGER, assigned_to INTEGER, department_id INTEGER, requested_at TEXT, due_date TEXT);
    CREATE TABLE pm_schedules (id INTEGER PRIMARY KEY, asset_id INTEGER, assigned_to INTEGER, active INTEGER, next_due TEXT);
    INSERT INTO facilities VALUES (1, 'Legacy Hospital');
    INSERT INTO departments VALUES (10, 'Imaging', 1), (20, 'ICU', 1), (30, 'Emergency', 1);
    INSERT INTO users VALUES (1, 'legacy-admin', 'Legacy Admin', 'admin', 'admin@example.test', NULL, 1);
    INSERT INTO users VALUES (2, 'legacy-tech', 'Legacy Technician', 'technician', 'tech@example.test', NULL, 1);
    INSERT INTO users VALUES (3, 'unassigned-tech', 'Unassigned Technician', 'technician', 'other@example.test', NULL, 1);
    INSERT INTO assets VALUES (100, 'LEG-100', 1, 10, 'Active'), (200, 'LEG-200', 1, 20, 'Active'), (300, 'LEG-300', 1, 30, 'Active');
    INSERT INTO work_orders VALUES (1, 'Corrective', 'Completed', 100, 2, 10, '2026-01-01', '2026-01-02');
    INSERT INTO pm_schedules VALUES (1, 200, 2, 1, '2027-01-01');
  `);
  legacy.close();

  const migrated = dbm.open(dir);
  t.after(() => { migrated.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  assert.equal(migrated.prepare('SELECT facility_scope_all FROM users WHERE id=1').get().facility_scope_all, 1);
  assert.equal(migrated.prepare('SELECT facility_id FROM users WHERE id=1').get().facility_id, 1);
  assert.equal(migrated.prepare('SELECT facility_id FROM users WHERE id=2').get().facility_id, 1);
  const migratedMemberships = migrated.prepare('SELECT department_id FROM user_departments WHERE user_id=2 ORDER BY department_id').all().map(row => row.department_id);
  assert.deepEqual(migratedMemberships, [10, 20], 'historical work order and PM schedule memberships are retained only');
  assert.equal(migrated.prepare('SELECT COUNT(*) n FROM user_departments WHERE user_id=3').get().n, 0);
});

test('facility notifications are routed only to local managers and explicit global administrators', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisorB = f.insert(
    'INSERT INTO users (username, full_name, role, email, facility_id, active) VALUES (?, ?, ?, ?, ?, 1)',
    'supervisor-b', 'Supervisor B', 'supervisor', 'supervisor-b@example.test', f.facilityB,
  );
  const recipients = logic.managersForFacility(f.db, f.facilityB).sort((a, b) => a - b);
  assert.deepEqual(recipients, [f.globalAdminId, supervisorB].sort((a, b) => a - b));
  assert.equal(recipients.includes(f.localAdminId), false);
  assert.equal(recipients.includes(f.supervisorId), false);
});

test('scope helpers fail closed for users without a home facility', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const unassigned = f.context(f.technicianId, 'tech-a', 'technician', null);
  assert.deepEqual(crud.list(unassigned, 'assets').rows, []);
  assert.equal(dataScope.canAccessDepartment(unassigned, f.departmentA1), false);
});


test('dashboard, reports, PM planner and workload contain only authorized records', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);
  crud.create(supervisor, 'pm_schedules', {
    asset_id: f.assetA1, interval_months: 6, next_due: '2027-01-15', active: 1,
  });
  crud.create(supervisor, 'pm_schedules', {
    asset_id: f.assetA2, interval_months: 6, next_due: '2027-01-15', active: 1,
  });
  const tech = f.context(f.technicianId, 'tech-a', 'technician', f.facilityA);

  const dashboard = reports.dashboard(f.db, tech.user);
  assert.equal(dashboard.kpi.active_assets, 1);
  assert.equal(dashboard.kpi.open_wos, 1);
  assert.equal(dashboard.kpi.down_assets, 0);

  const assetReport = reports.runReport(f.db, 'asset_inventory', {}, tech.user);
  assert.deepEqual(assetReport.rows.map(row => row.asset_tag), ['A-001']);

  const pmRows = pmPlanner.list(tech, {});
  assert.equal(pmRows.total, 1);
  assert.equal(pmRows.rows[0].asset_id, f.assetA1);

  const workload = logic.workload(tech);
  assert.equal(workload.techs.some(row => row.id === f.technicianId), true);
  assert.equal(workload.teams.some(row => row.name === 'Other Facility Team'), false);
});

test('rejects inconsistent facility relationships and unauthorized technician assignment', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const supervisor = f.context(f.supervisorId, 'supervisor-a', 'supervisor', f.facilityA);

  assert.throws(() => crud.create(supervisor, 'assets', {
    asset_tag: 'BAD-001', description: 'Mismatched facility', facility_id: f.facilityB,
    department_id: f.departmentA1, status: 'Active',
  }), { status: 400 });

  assert.throws(() => crud.create(supervisor, 'work_orders', {
    type: 'Corrective', asset_id: f.assetA2, department_id: f.departmentA2,
    assigned_to: f.technicianId, status: 'Open',
  }), { status: 400 });

  assert.throws(() => crud.create(supervisor, 'user_departments', {
    user_id: f.technicianId, department_id: f.departmentB1, active: 1,
  }), { status: 400 });

  const teamId = f.insert('INSERT INTO teams (name, facility_id, active) VALUES (?, ?, 1)', 'Other Facility Team', f.facilityB);
  assert.throws(() => crud.create(supervisor, 'team_members', {
    team_id: teamId, user_id: f.technicianId,
  }), { status: 400 });
});

test('new local users must be assigned a home facility', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const localAdmin = f.context(f.localAdminId, 'admin-a', 'admin', f.facilityA, 0);
  assert.throws(() => crud.create(localAdmin, 'users', {
    username: 'no-home-facility', full_name: 'No Facility', role: 'technician',
    email: 'no-facility@example.test',
  }), { status: 400 });
  const created = crud.create(localAdmin, 'users', {
    username: 'facility-tech', full_name: 'Facility Tech', role: 'technician',
    email: 'facility-tech@example.test', facility_id: f.facilityA,
  });
  assert.equal(created.facility_id, f.facilityA);
});

test('local administrators cannot grant themselves global facility access', async t => {
  const f = fixture();
  t.after(() => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); });
  const localAdmin = f.context(f.localAdminId, 'admin-a', 'admin', f.facilityA, 0);
  assert.throws(() => crud.update(localAdmin, 'users', f.localAdminId, {
    facility_scope_all: 1,
  }), { status: 403 });
});
