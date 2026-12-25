// MediCore CMMS - founder view across several hospitals and the AI development backlog.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-founder-'));
process.env.LIBRE_DATA_DIR = dir; process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const assistant = require('../server/lib/assistant-chat');

test('founder: all hospitals, owner-only, AI backlog with human approval', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  let cookie = '';
  const api = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
  await api('POST', '/api/setup', { org_name: 'Founder', username: 'admin', full_name: 'Owner', password: 'Password123', sample_data: true, email: 'o@example.org' });
  await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' });

  // a second hospital with devices, one stopped and several overdue for PM
  const f2 = Number(db.prepare("INSERT INTO facilities (name, code) VALUES ('North Hospital','NH')").run().lastInsertRowid);
  const ins = db.prepare("INSERT INTO assets (asset_tag, description, status, facility_id) VALUES (?,?,?,?)");
  const a1 = Number(ins.run('NH-1', 'Monitor', 'Out of Service', f2).lastInsertRowid);
  const a2 = Number(ins.run('NH-2', 'Pump', 'Active', f2).lastInsertRowid);
  db.prepare("INSERT INTO pm_schedules (asset_id, active, next_due) VALUES (?,?,?)").run(a2, 1, '2020-01-01');

  await t.test('overview lists every hospital with its own numbers and totals', async () => {
    const r = await api('GET', '/api/founder/overview');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.facilities.length, 2);
    const nh = r.data.facilities.find(f => f.name === 'North Hospital');
    assert.equal(nh.assets, 2);
    assert.equal(nh.assets_out_of_service, 1);
    assert.equal(nh.overdue_pm, 1);
    assert.equal(r.data.totals.facilities, 2);
    assert.equal(r.data.totals.assets, r.data.facilities.reduce((a, f) => a + f.assets, 0));
    assert.ok(r.data.facilities.every(f => f.health_score >= 0 && f.health_score <= 100));
    assert.equal(r.data.needs_attention.name, 'North Hospital');
  });

  await t.test('only the global-scope owner may open it', () => {
    const founder = require('../server/lib/founder');
    const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
    assert.throws(() => founder.overview({ db, user: { ...admin, facility_scope_all: 0 } }), /system owner/);
    assert.throws(() => founder.overview({ db, user: { ...admin, role: 'supervisor' } }), /system owner/);
  });

  await t.test('AI backlog: proposals come from evidence and wait for the owner', async () => {
    const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
    const ctx = { db, user: admin, ip: 'test' };
    for (const m of ['اريد تقرير التكاليف الشهرية', 'اعطني تقرير التكاليف', 'cost report please', 'monthly cost report']) await assistant.chat(ctx, { message: m }, { env: {} });
    const r = await api('GET', '/api/founder/improvements');
    const ids = r.data.items.map(i => i.id);
    assert.ok(ids.includes('ai:unhandled-requests'));
    assert.ok(ids.includes(`ops:stopped:${db.prepare("SELECT id FROM facilities WHERE name='North Hospital'").get().id}`));
    assert.ok(r.data.items.every(i => i.status === 'proposed'));
    assert.match(r.data.policy, /Nothing is changed automatically/);
    const ok = await api('POST', '/api/founder/improvements/ai%3Aunhandled-requests', { status: 'approved' });
    assert.equal(ok.status, 200);
    const plan = await api('GET', '/api/founder/plan.md');
    assert.match(plan.data.markdown, /Teach MediCore AI/);
    assert.equal((await api('POST', '/api/founder/improvements/nope', { status: 'approved' })).status, 404);
    assert.equal((await api('POST', '/api/founder/improvements/ai%3Aunhandled-requests', { status: 'hack' })).status, 400);
  });
});
