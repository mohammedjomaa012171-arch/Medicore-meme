// MediCore CMMS - assistant: built-in (offline) commands and the extended confirmed actions.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-assistant-act-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const assistant = require('../server/lib/assistant-chat');

test('assistant built-in commands and extended actions', async (t) => {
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
  assert.equal((await api('POST', '/api/setup', { org_name: 'T', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'a@example.org' })).status, 200);
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);
  const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  const ctx = { db, user: admin, ip: 'test' };
  const asset = db.prepare("SELECT * FROM assets WHERE status = 'Active' ORDER BY id LIMIT 1").get();
  const ask = message => assistant.chat(ctx, { message }, { env: {} });

  await t.test('Arabic stop command proposes a stop, and nothing changes until confirmed', async () => {
    const r = await ask(`أوقف الجهاز ${asset.asset_tag} بسبب عطل في الشاشة`);
    assert.equal(r.mode, 'offline');
    assert.equal(r.actions.length, 1);
    assert.equal(r.actions[0].type, 'stop_device');
    assert.equal(db.prepare('SELECT status FROM assets WHERE id = ?').get(asset.id).status, 'Active');
    const done = await api('POST', '/api/assistant/execute', { action: r.actions[0] });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.equal(db.prepare('SELECT status FROM assets WHERE id = ?').get(asset.id).status, 'Out of Service');
  });

  await t.test('stop without a reason asks for the reason instead of proposing', async () => {
    const other = db.prepare("SELECT * FROM assets WHERE status = 'Active' AND id <> ? LIMIT 1").get(asset.id);
    const r = await ask(`stop device ${other.asset_tag}`);
    assert.equal(r.actions.length, 0);
    assert.match(r.reply, /reason/i);
  });

  await t.test('AI never returns a device to service; it points to the engineering path', async () => {
    const r = await ask(`Return device ${asset.asset_tag} to service`);
    assert.equal(r.actions.length, 0);
    assert.match(r.reply, /verification|calibration|engineer|التحقق|معايرة/i);
    assert.equal((await api('POST', '/api/assistant/execute', { action: { type: 'restore_device', params: { asset_id: asset.id } } })).status >= 400, true);
    assert.equal(db.prepare('SELECT status FROM assets WHERE id = ?').get(asset.id).status, 'Out of Service');
  });

  await t.test('start and assign work orders; viewers are refused', async () => {
    const wo = db.prepare("SELECT * FROM work_orders WHERE status IN ('Open','Assigned') ORDER BY id LIMIT 1").get();
    const start = await ask(`ابدأ أمر العمل ${wo.wo_number}`);
    assert.equal(start.actions[0].type, 'start_work_order');
    assert.equal((await api('POST', '/api/assistant/execute', { action: start.actions[0] })).status, 200);
    assert.equal(db.prepare('SELECT status FROM work_orders WHERE id = ?').get(wo.id).status, 'In Progress');
    const tech = db.prepare("SELECT * FROM users WHERE role = 'technician' AND active = 1 LIMIT 1").get();
    const assign = await ask(`assign work order ${wo.wo_number} to ${tech.full_name.split(' ')[0]}`);
    assert.equal(assign.actions[0].type, 'assign_work_order');
    assert.equal((await api('POST', '/api/assistant/execute', { action: assign.actions[0] })).status, 200);
    assert.equal(db.prepare('SELECT assigned_to FROM work_orders WHERE id = ?').get(wo.id).assigned_to, tech.id);
    const viewer = { db, user: { ...admin, role: 'viewer' }, ip: 'test' };
    const r = await assistant.chat(viewer, { message: `أوقف الجهاز ${asset.asset_tag} بسبب عطل` }, { env: {} });
    assert.equal(r.actions.length, 0);
    assert.throws(() => assistant.validateAction(viewer, { type: 'stop_device', params: { asset_id: asset.id, reason: 'xx yy' } }), /cannot change/);
  });

  await t.test('status questions are answered from the snapshot', async () => {
    const r = await ask('ما هو ملخص الحالة؟');
    assert.match(r.reply, /أمر عمل مفتوح/);
    assert.equal(r.actions.length, 0);
  });
});
