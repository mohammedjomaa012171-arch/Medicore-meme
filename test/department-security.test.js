// Libre CMMS - Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'libre-department-security-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');

const { handle, db } = require('../server/server');
const auth = require('../server/lib/auth');

test('department data isolation is enforced by the server', async (t) => {
  const server = http.createServer(handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function api(method, url, body, cookie = '') {
    const headers = { 'Content-Type': 'application/json', 'X-Libre': '1' };
    if (cookie) headers.Cookie = cookie;
    const response = await fetch(base + url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get('set-cookie');
    const text = await response.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return {
      status: response.status,
      data,
      cookie: setCookie ? setCookie.split(';')[0] : cookie,
    };
  }

  const setup = await api('POST', '/api/setup', {
    org_name: 'Department Security Test Hospital',
    username: 'admin',
    full_name: 'Security Administrator',
    email: 'admin@example.org',
    password: 'AdminPass123',
    sample_data: true,
  });
  assert.equal(setup.status, 200, JSON.stringify(setup.data));
  const adminLogin = await api('POST', '/api/auth/login', { username: 'admin', password: 'AdminPass123' });
  assert.equal(adminLogin.status, 200, JSON.stringify(adminLogin.data));
  const adminCookie = adminLogin.cookie;

  const facilityResponse = await api('GET', '/api/e/facilities', undefined, adminCookie);
  assert.equal(facilityResponse.status, 200);
  let facilityId = facilityResponse.data.rows[0]?.id;
  if (!facilityId) {
    const created = await api('POST', '/api/e/facilities', { name: 'Security Test Facility' }, adminCookie);
    assert.equal(created.status, 200, JSON.stringify(created.data));
    facilityId = created.data.row.id;
  }

  const departmentA = await api('POST', '/api/e/departments', {
    name: 'Security Department A', facility_id: facilityId,
  }, adminCookie);
  const departmentB = await api('POST', '/api/e/departments', {
    name: 'Security Department B', facility_id: facilityId,
  }, adminCookie);
  assert.equal(departmentA.status, 200, JSON.stringify(departmentA.data));
  assert.equal(departmentB.status, 200, JSON.stringify(departmentB.data));
  const deptA = departmentA.data.row.id;
  const deptB = departmentB.data.row.id;

  const assetA = await api('POST', '/api/e/assets', {
    asset_tag: 'SEC-DEPT-A-001',
    description: 'Department A infusion pump',
    facility_id: facilityId,
    department_id: deptA,
    status: 'Active',
    serial_number: 'A-SERIAL-001',
  }, adminCookie);
  const assetB = await api('POST', '/api/e/assets', {
    asset_tag: 'SEC-DEPT-B-001',
    description: 'Department B ventilator',
    facility_id: facilityId,
    department_id: deptB,
    status: 'Active',
    serial_number: 'B-SERIAL-SECRET-002',
  }, adminCookie);
  assert.equal(assetA.status, 200, JSON.stringify(assetA.data));
  assert.equal(assetB.status, 200, JSON.stringify(assetB.data));
  const assetAId = assetA.data.row.id;
  const assetBId = assetB.data.row.id;

  const workA = await api('POST', '/api/e/work_orders', {
    type: 'Corrective', asset_id: assetAId, department_id: deptA, problem: 'Test fault A',
  }, adminCookie);
  const workB = await api('POST', '/api/e/work_orders', {
    type: 'Corrective', asset_id: assetBId, department_id: deptB, problem: 'Test fault B',
  }, adminCookie);
  assert.equal(workA.status, 200, JSON.stringify(workA.data));
  assert.equal(workB.status, 200, JSON.stringify(workB.data));
  const workBId = workB.data.row.id;

  function insertTechnician(username, deptId) {
    const timestamp = new Date().toISOString();
    db.prepare(`INSERT INTO users
      (username, full_name, role, email, facility_id, department_id, active,
       password_hash, must_change_password, created_at, updated_at, created_by, updated_by)
      VALUES (?, ?, 'technician', ?, ?, ?, 1, ?, 0, ?, ?, 'admin', 'admin')`)
      .run(username, username, username + '@example.org', facilityId, deptId,
        auth.hashPassword('TechPass123'), timestamp, timestamp);
  }
  insertTechnician('tech-dept-a', deptA);
  insertTechnician('tech-dept-b', deptB);

  const loginA = await api('POST', '/api/auth/login', { username: 'tech-dept-a', password: 'TechPass123' });
  assert.equal(loginA.status, 200, JSON.stringify(loginA.data));
  const cookieA = loginA.cookie;
  const loginB = await api('POST', '/api/auth/login', { username: 'tech-dept-b', password: 'TechPass123' });
  assert.equal(loginB.status, 200, JSON.stringify(loginB.data));
  const cookieB = loginB.cookie;

  // Authenticated user context must carry the assigned department.
  const meA = await api('GET', '/api/auth/me', undefined, cookieA);
  assert.equal(meA.data.user.department_id, deptA);

  // Collection and record reads are isolated.
  const assetsA = await api('GET', '/api/e/assets', undefined, cookieA);
  assert.equal(assetsA.status, 200);
  assert.ok(assetsA.data.rows.some(row => row.id === assetAId));
  assert.ok(!assetsA.data.rows.some(row => row.id === assetBId));
  assert.equal((await api('GET', `/api/e/assets/${assetBId}`, undefined, cookieA)).status, 404);
  assert.equal((await api('GET', `/api/e/work_orders/${workBId}`, undefined, cookieA)).status, 404);

  // Mutations cannot read or move records across the department boundary.
  assert.equal((await api('PUT', `/api/e/assets/${assetBId}`, { description: 'Unauthorized edit' }, cookieA)).status, 404);
  assert.equal((await api('DELETE', `/api/e/assets/${assetBId}`, undefined, cookieA)).status, 403); // role does not permit deletion; the foreign row is still not disclosed
  assert.equal((await api('PUT', `/api/e/assets/${assetAId}`, { department_id: deptB }, cookieA)).status, 404);

  // The server assigns the caller's department on create; it does not trust a client-supplied department.
  const ownAsset = await api('POST', '/api/e/assets', {
    asset_tag: 'SEC-DEPT-A-AUTO',
    description: 'Created by Department A technician',
    status: 'Active',
  }, cookieA);
  assert.equal(ownAsset.status, 200, JSON.stringify(ownAsset.data));
  assert.equal(ownAsset.data.row.department_id, deptA);
  const forgedAsset = await api('POST', '/api/e/assets', {
    asset_tag: 'SEC-DEPT-A-FORGED',
    description: 'Attempted Department B insertion',
    department_id: deptB,
    status: 'Active',
  }, cookieA);
  assert.equal(forgedAsset.status, 404);

  // Foreign assets cannot be referenced by new work orders or asset lookup.
  const forgedWorkOrder = await api('POST', '/api/e/work_orders', {
    type: 'Corrective', asset_id: assetBId, problem: 'Cross-department reference attempt',
  }, cookieA);
  assert.equal(forgedWorkOrder.status, 404);
  const lookup = await api('GET', '/api/lookup/asset?code=SEC-DEPT-B-001', undefined, cookieA);
  assert.equal(lookup.status, 404);

  // Dashboard counts are constrained, and hospital-wide reports are manager-only.
  const dashboard = await api('GET', '/api/dashboard', undefined, cookieA);
  assert.equal(dashboard.status, 200, JSON.stringify(dashboard.data));
  const expectedAssetsA = db.prepare("SELECT COUNT(*) n FROM assets WHERE department_id = ? AND status NOT IN ('Retired','Disposed')").get(deptA).n;
  assert.equal(dashboard.data.kpi.active_assets, expectedAssetsA);
  assert.equal((await api('GET', '/api/reports/asset_inventory', undefined, cookieA)).status, 403);

  // Department B sees its own records, never Department A's.
  const assetsB = await api('GET', '/api/e/assets', undefined, cookieB);
  assert.equal(assetsB.status, 200);
  assert.ok(assetsB.data.rows.some(row => row.id === assetBId));
  assert.ok(!assetsB.data.rows.some(row => row.id === assetAId));

  // Inventory scanning may flag a physically discovered foreign asset, but
  // must not disclose its serial number or let another department's technician
  // rewrite its owning/current location during completion.
  const inventory = await api('POST', '/api/inventories', { department_id: deptA }, cookieA);
  assert.equal(inventory.status, 200, JSON.stringify(inventory.data));
  const inventoryId = inventory.data.id;
  const crossScan = await api('POST', `/api/inventories/${inventoryId}/scan`, {
    code: 'SEC-DEPT-B-001', room: 'Ward A storage',
  }, cookieA);
  assert.equal(crossScan.status, 200, JSON.stringify(crossScan.data));
  assert.equal(crossScan.data.scan.result, 'Found - Other Department');
  assert.equal(crossScan.data.asset.department_mismatch, true);
  assert.equal(crossScan.data.asset.description, 'Asset assigned to another department');
  assert.equal(crossScan.data.asset.serial_number, undefined);

  const inventorySession = await api('GET', `/api/inventories/${inventoryId}/session`, undefined, cookieA);
  assert.equal(inventorySession.status, 200);
  const foreignScan = inventorySession.data.scans.find(row => row.asset_id === assetBId);
  assert.ok(foreignScan);
  assert.equal(foreignScan.serial_number, null);
  assert.equal(foreignScan.description, 'Asset assigned to another department');

  const beforeForeignLocation = db.prepare('SELECT current_department_id FROM assets WHERE id = ?').get(assetBId).current_department_id;
  const completedInventory = await api('POST', `/api/inventories/${inventoryId}/complete`, {}, cookieA);
  assert.equal(completedInventory.status, 200, JSON.stringify(completedInventory.data));
  const afterForeignLocation = db.prepare('SELECT current_department_id FROM assets WHERE id = ?').get(assetBId).current_department_id;
  assert.equal(afterForeignLocation, beforeForeignLocation);
});
