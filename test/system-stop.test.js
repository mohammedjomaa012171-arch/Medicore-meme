// MediCore CMMS - system-wide stop: administrators keep working, everyone else is refused.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-sysstop-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

function addUser(username, role, password) {
  const hash = require('../server/lib/auth').hashPassword(password);
  db.prepare("INSERT INTO users (username, full_name, role, active, password_hash, must_change_password, facility_scope_all) VALUES (?, ?, ?, 1, ?, 0, 1)").run(username, username, role, hash);
}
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

test('system stop: reason required, non-admins refused, admin can resume', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  await api('POST', '/api/setup', { org_name: 'Sys Stop', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);
  addUser('tech1', 'technician', 'Tech123456');

  assert.equal((await api('GET', '/api/system/state')).data.stop, null);
  assert.equal((await api('POST', '/api/system/stop', { reason: 'x' })).status, 400);

  const stop = await api('POST', '/api/system/stop', { reason: 'Network maintenance, back at 14:00' });
  assert.equal(stop.status, 200, JSON.stringify(stop.data));
  assert.equal((await api('GET', '/api/system/state')).data.stop.reason, 'Network maintenance, back at 14:00');
  assert.equal((await api('GET', '/api/meta')).data.system_stop.reason, 'Network maintenance, back at 14:00');

  // Admin keeps working during the stop.
  assert.equal((await api('GET', '/api/e/assets?limit=1')).status, 200);

  // A technician is refused on API calls and at login.
  cookie = '';
  assert.equal((await api('POST', '/api/auth/login', { username: 'tech1', password: 'Tech123456' })).status, 503);
  await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' });
  // Fake a technician session to check API refusal while stopped.
  addUser('tech2', 'technician', 'Tech123456');
  const tech2 = db.prepare("SELECT id FROM users WHERE username = 'tech2'").get();
  const token = 'tech-stop-token';
  db.prepare("INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(token, tech2.id, new Date().toISOString(), new Date(Date.now() + 3600e3).toISOString());
  cookie = `libre_session=${token}`;
  assert.equal((await api('GET', '/api/e/assets?limit=1')).status, 503);
  assert.equal((await api('GET', '/api/system/state')).status, 200);

  // Admin resumes; technician can work again.
  await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' });
  const resumed = await api('POST', '/api/system/resume');
  assert.equal(resumed.status, 200);
  assert.equal((await api('GET', '/api/system/state')).data.stop, null);
  cookie = `libre_session=${token}`;
  assert.equal((await api('GET', '/api/e/assets?limit=1')).status, 200);
});
