// MediCore CMMS - regression tests for audit findings (data integrity and input validation)
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-audit-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

let base; let cookie = '';
async function api(method, url, body) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

test('audit fixes: validation and data integrity', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Test Hospital', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);
  const asset = (await api('GET', '/api/e/assets?limit=1')).data.rows[0];

  await t.test('impossible calendar dates are rejected', async () => {
    const r = await api('POST', '/api/e/assets', { asset_tag: 'DATE-TEST-1', description: 'x', purchase_date: '2026-02-31' });
    assert.equal(r.status, 400, JSON.stringify(r.data));
  });

  await t.test('a negative list limit cannot remove the row cap', async () => {
    const r = await api('GET', '/api/e/assets?limit=-1');
    assert.equal(r.status, 200);
    assert.ok(r.data.rows.length <= 1000);
  });

  await t.test('a body of null is a validation error, not a server error', async () => {
    const r = await api('POST', '/api/e/assets', 'null');
    assert.notEqual(r.status, 500, JSON.stringify(r.data));
  });

  await t.test('public request status requires the access token', async () => {
    const r = await api('GET', '/api/public/requests/SR-000001');
    assert.equal(r.status, 400);
  });

  await t.test('PM intervals below one month are rejected', async () => {
    const r = await api('POST', '/api/e/pm_schedules', { asset_id: asset.id, interval_months: -3, next_due: '2027-01-15', active: 1 });
    assert.equal(r.status, 400, JSON.stringify(r.data));
  });

  await t.test('a work order cannot be marked Completed without the e-signature action', async () => {
    const wo = await api('POST', '/api/e/work_orders', { asset_id: asset.id, type: 'Corrective', priority: 'Normal', description: 'Test' });
    assert.equal(wo.status, 200, JSON.stringify(wo.data));
    const r = await api('PUT', `/api/e/work_orders/${wo.data.row.id}`, { status: 'Completed' });
    assert.equal(r.status, 409, JSON.stringify(r.data));
  });

  await t.test('a purchase order that was never ordered cannot be received', async () => {
    const vendor = (await api('GET', '/api/e/vendors?limit=1')).data.rows[0];
    const po = await api('POST', '/api/e/purchase_orders', { vendor_id: vendor.id, status: 'Draft' });
    assert.equal(po.status, 200, JSON.stringify(po.data));
    const r = await api('POST', `/api/po/${po.data.row.id}/receive`, {});
    assert.equal(r.status, 409, JSON.stringify(r.data));
  });
});
