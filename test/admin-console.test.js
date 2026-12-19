// MediCore CMMS - System Console: admin-only snapshot that never exposes secrets.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-console-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const adminConsole = require('../server/lib/admin-console');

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

test('system console: admin sees the snapshot, others are refused, no secrets leak', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Console Test', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);

  const r = await api('GET', '/api/admin/console');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.system.database_integrity, 'ok');
  assert.ok(r.data.people.active_users_by_role.admin >= 1);
  assert.equal(typeof r.data.integrations.ai_assistant_configured, 'boolean');
  assert.equal(typeof r.data.integrations.whatsapp_configured, 'boolean');
  assert.ok(Array.isArray(r.data.recent_activity));
  const text = JSON.stringify(r.data);
  assert.ok(!/password_hash|Password123|token/i.test(text), 'snapshot must not contain secrets');

  // Key presence is reported without revealing the key.

  const snap = adminConsole.snapshot({
    db, env: { OPENAI_API_KEY: 'sk-secret-value' }, dataDir: dir, backupDir: path.join(dir, 'none'),
    startedAt: new Date().toISOString(), version: 'test',
  });
  assert.equal(snap.integrations.ai_assistant_configured, true);
  assert.ok(!JSON.stringify(snap).includes('sk-secret-value'));

  // A non-admin must be refused.
  addUser('viewer1', 'viewer', 'Viewer12345');
  cookie = '';
  await api('POST', '/api/auth/login', { username: 'viewer1', password: 'Viewer12345' });
  const denied = await api('GET', '/api/admin/console');
  assert.ok(denied.status === 403 || denied.status === 401, `expected refusal, got ${denied.status}`);
});
