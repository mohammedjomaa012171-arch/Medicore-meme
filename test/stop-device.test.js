// MediCore CMMS - stop / restore a device with a hand-written reason.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-stop-'));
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

test('stop and restore a device: reason required, one open stop, role limits', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Stop Test', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);
  const asset = db.prepare('SELECT id FROM assets ORDER BY id LIMIT 1').get();
  const url = `/api/assets/${asset.id}`;

  // Reason is required and must be written.
  assert.equal((await api('POST', `${url}/stop`, { reason: '' })).status, 400);
  assert.equal((await api('POST', `${url}/stop`, { reason: 'ab' })).status, 400);

  const stop = await api('POST', `${url}/stop`, { reason: 'Power supply smells burnt, unit shuts off' });
  assert.equal(stop.status, 200, JSON.stringify(stop.data));
  assert.equal(stop.data.row.status, 'Out of Service');
  const open = db.prepare("SELECT * FROM asset_stops WHERE asset_id = ? AND status = 'Stopped'").get(asset.id);
  assert.equal(open.reason, 'Power supply smells burnt, unit shuts off');
  assert.ok(open.stopped_at && open.stopped_by);

  // Only one open stop at a time.
  assert.equal((await api('POST', `${url}/stop`, { reason: 'second attempt' })).status, 409);

  // The stop history is visible in the normal list.
  const list = await api('GET', '/api/e/asset_stops?limit=10');
  assert.equal(list.status, 200);
  assert.ok(list.data.rows.some(r => r.reason.startsWith('Power supply')));

  // Restore closes the stop; restoring again is refused.
  const rest = await api('POST', `${url}/restore`, { note: 'Replaced power supply, tested 30 min' });
  assert.equal(rest.status, 200, JSON.stringify(rest.data));
  assert.equal(rest.data.row.status, 'In Service');
  const closed = db.prepare('SELECT status, restore_note FROM asset_stops WHERE id = ?').get(open.id);
  assert.equal(closed.status, 'Restored');
  assert.equal(closed.restore_note, 'Replaced power supply, tested 30 min');
  assert.equal((await api('POST', `${url}/restore`, {})).status, 409);

  // Stop again, this time opening a corrective work order with the same reason.
  const stop2 = await api('POST', `${url}/stop`, { reason: 'Motor noise, bearing suspected', create_work_order: true });
  assert.equal(stop2.status, 200, JSON.stringify(stop2.data));
  assert.ok(stop2.data.work_order_id, 'a work order is returned');
  const wo = db.prepare('SELECT problem, asset_id, status FROM work_orders WHERE id = ?').get(stop2.data.work_order_id);
  assert.equal(wo.problem, 'Motor noise, bearing suspected');
  assert.equal(wo.asset_id, asset.id);
  assert.equal(wo.status, 'Open');
  const linked = db.prepare("SELECT work_order_id FROM asset_stops WHERE asset_id = ? AND status = 'Stopped'").get(asset.id);
  assert.equal(linked.work_order_id, stop2.data.work_order_id);
  assert.equal((await api('GET', `${url}/stop-status`)).data.open.work_order_id, stop2.data.work_order_id);
  assert.equal((await api('POST', `${url}/restore`, { note: 'bearing replaced' })).status, 200);

  // Downtime report reflects the two finished stops for this asset.
  const dt = await api('GET', '/api/downtime?days=30');
  assert.equal(dt.status, 200, JSON.stringify(dt.data));
  const row = dt.data.assets.find(a => a.asset_id === asset.id);
  assert.ok(row && row.stops >= 2, 'downtime lists the stopped asset');
  assert.equal(row.currently_stopped, false);
  assert.ok(row.mttr_hours != null);
  assert.ok(dt.data.totals.stops >= 2);

  // A viewer cannot stop equipment.
  db.prepare("INSERT INTO users (username, full_name, role, active, password_hash, must_change_password, facility_scope_all) VALUES ('viewer2', 'Viewer Two', 'viewer', 1, ?, 0, 1)").run(require('../server/lib/auth').hashPassword('Viewer12345'));
  cookie = '';
  await api('POST', '/api/auth/login', { username: 'viewer2', password: 'Viewer12345' });
  assert.ok([401, 403].includes((await api('POST', `${url}/stop`, { reason: 'viewer tries to stop' })).status));
});
