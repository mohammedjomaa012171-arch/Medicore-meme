// MediCore Daily Biomedical Rounds: condition observations stay separate from
// the asset register and require an authorized staff role.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-rounds-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

let base;
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
}

test('Daily Biomedical Rounds preserves asset status and enforces workflow rules', async (t) => {
  const server = http.createServer(handle);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const admin = client();
  const viewer = client();
  assert.equal((await viewer('GET', '/api/medicore/rounds')).status, 401);
  assert.equal((await admin('POST', '/api/setup', {
    username: 'admin',
    full_name: 'Admin User',
    password: 'Password123',
    email: 'admin@example.org',
    sample_data: true,
  })).status, 200);
  assert.equal((await admin('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);

  const viewerRow = (await admin('POST', '/api/e/users', {
    username: 'viewer',
    full_name: 'Read Only User',
    role: 'viewer',
    email: 'viewer@example.org',
  })).data.row;
  assert.equal((await admin('POST', `/api/users/${viewerRow.id}/password`, { password: 'Password123' })).status, 200);
  db.prepare('UPDATE users SET must_change_password = 0 WHERE id = ?').run(viewerRow.id);
  assert.equal((await viewer('POST', '/api/auth/login', { username: 'viewer', password: 'Password123' })).status, 200);
  assert.equal((await viewer('GET', '/api/medicore/rounds')).status, 403);

  const facility = (await admin('GET', '/api/e/facilities')).data.rows[0];
  const department = (await admin('GET', `/api/e/departments?f_facility_id=${facility.id}`)).data.rows[0];
  const asset = (await admin('GET', `/api/e/assets?f_department_id=${department.id}`)).data.rows
    .find(row => !['Retired', 'Disposed'].includes(row.status));
  assert.ok(asset, 'sample department contains active equipment');

  const created = await admin('POST', '/api/medicore/rounds', {
    facility_id: facility.id,
    department_id: department.id,
  });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  assert.equal(created.data.resumed, false);
  const resumed = await admin('POST', '/api/medicore/rounds', {
    facility_id: facility.id,
    department_id: department.id,
  });
  assert.equal(resumed.data.id, created.data.id);
  assert.equal(resumed.data.resumed, true);

  let round = await admin('GET', `/api/medicore/rounds/${created.data.id}`);
  assert.ok(round.data.items.length > 0);
  assert.equal((await admin('POST', `/api/medicore/rounds/${created.data.id}/complete`, {})).status, 400);
  const item = round.data.items[0];
  assert.equal((await admin('PUT', `/api/medicore/rounds/${created.data.id}/items/${item.id}`, {
    status: 'Needs Attention',
  })).status, 400, 'non-operational results need findings');

  const observation = await admin('PUT', `/api/medicore/rounds/${created.data.id}/items/${item.id}`, {
    status: 'Needs Attention',
    findings: 'Loose power connector',
    action_required: true,
  });
  assert.equal(observation.status, 200, JSON.stringify(observation.data));
  assert.equal(observation.data.items[0].status, 'Needs Attention');
  assert.equal((await admin('GET', `/api/e/assets/${item.asset_id}`)).data.row.status, asset.status,
    'inspection observations must not change service status');

  round = await admin('GET', `/api/medicore/rounds/${created.data.id}`);
  for (const pending of round.data.items.filter(row => row.status === 'Pending')) {
    const result = await admin('PUT', `/api/medicore/rounds/${created.data.id}/items/${pending.id}`, {
      status: 'Operational',
    });
    assert.equal(result.status, 200, JSON.stringify(result.data));
  }
  const completed = await admin('POST', `/api/medicore/rounds/${created.data.id}/complete`, { notes: 'Completed' });
  assert.equal(completed.status, 200, JSON.stringify(completed.data));
  assert.equal(completed.data.round.status, 'Completed');
  assert.equal((await admin('PUT', `/api/medicore/rounds/${created.data.id}/items/${item.id}`, {
    status: 'Operational',
  })).status, 409, 'completed rounds are immutable');

  const audit = await admin('GET', '/api/audit?entity=biomedical_rounds');
  assert.ok(audit.data.rows.some(row => row.action === 'create'));
  assert.ok(audit.data.rows.some(row => row.action === 'complete'));
});
