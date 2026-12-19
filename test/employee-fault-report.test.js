// MediCore CMMS - employee QR fault report: scan lookup and service request creation
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-fault-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

let base; let cookie = '';
async function api(method, url, body) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

test('employee fault report from a scanned asset', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Test Hospital', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);

  const asset = (await api('GET', '/api/e/assets?limit=1')).data.rows[0];
  assert.ok(asset && asset.asset_tag, 'sample data includes an asset with a tag');

  await t.test('scanned tag resolves to the asset id', async () => {
    const r = await api('GET', '/api/lookup/asset?' + new URLSearchParams({ code: asset.asset_tag }));
    assert.equal(r.status, 200);
    assert.equal(r.data.id, asset.id);
  });

  await t.test('fault report creates a New service request linked to the asset', async () => {
    const r = await api('POST', '/api/e/service_requests', {
      asset_id: asset.id, asset_text: asset.asset_tag, problem: 'Screen flickers during use',
      urgency: 'High', requester_name: 'Staff Nurse', requester_email: 'nurse@example.org',
      department_id: asset.department_id || null, room: asset.room || '',
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.match(r.data.row.request_number, /^SR/);
    assert.equal(r.data.row.status, 'New');
    assert.equal(r.data.row.asset_id, asset.id);
  });

  await t.test('a report without a problem description is rejected', async () => {
    const r = await api('POST', '/api/e/service_requests', {
      asset_id: asset.id, problem: '', requester_name: 'Staff Nurse', requester_email: 'nurse@example.org',
    });
    assert.equal(r.status, 400, JSON.stringify(r.data));
  });
});
