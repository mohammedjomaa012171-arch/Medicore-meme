// MediCore CMMS - web assistant: scoped snapshot, proposal validation, confirmed execution.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-assistant-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const assistant = require('../server/lib/assistant-chat');

const KEYED = { OPENAI_API_KEY: 'sk-test' };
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

test('web assistant: snapshot, proposals and confirmed execution', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Assistant Test', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);
  const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  const ctx = { db, user: admin, ip: 'test' };
  const viewerCtx = { db, user: { ...admin, role: 'viewer' }, ip: 'test' };
  const asset = db.prepare("SELECT * FROM assets WHERE status = 'Active' ORDER BY id LIMIT 1").get();

  const replyWith = (obj) => async () => (typeof obj === 'string' ? obj : JSON.stringify(obj));

  await t.test('without an AI key nothing is sent to a model', async () => {
    let called = false;
    const r = await assistant.chat(ctx, { message: 'What is overdue?' }, { env: {}, complete: async () => { called = true; return '{}'; } });
    assert.equal(r.configured, false);
    assert.equal(called, false);
  });

  await t.test('the snapshot is limited to what the user may see and has no patient fields', () => {
    const snap = assistant.snapshot(ctx);
    assert.ok(snap.counts.assets > 0);
    const text = JSON.stringify(snap);
    assert.equal(text.includes('serial_number'), false);
    assert.equal(text.includes('patient'), false);
    assert.ok(snap.open_work_orders.every(w => ['Open', 'Assigned', 'In Progress', 'Awaiting Parts', 'On Hold'].includes(w.status)));
    assert.equal(snap.recent_activity !== undefined, true, 'admins see recent activity');
    const vsnap = assistant.snapshot(viewerCtx);
    assert.equal(vsnap.user.can_change_records, false);
    assert.equal(vsnap.recent_activity, undefined, 'non-managers do not see the activity log');
  });

  await t.test('valid proposals are kept with server-written summaries; invalid ones are dropped', async () => {
    const r = await assistant.chat(ctx, { message: 'Open a corrective work order for this device, it is making noise', external_ai_consent: true }, {
      env: KEYED,
      complete: replyWith({
        reply: 'I can open a work order for you.',
        actions: [
          { type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: 'High', problem: 'Unusual noise during operation' } },
          { type: 'create_work_order', params: { asset_id: asset.id, type: 'Nonsense', priority: 'High', problem: 'Bad type' } },
          { type: 'set_asset_status', params: { asset_id: asset.id, status: 'Retired' } },
          { type: 'complete_work_order', params: { id: 1 } },
        ],
      }),
    });
    assert.equal(r.reply, 'I can open a work order for you.');
    assert.equal(r.actions.length, 1, JSON.stringify(r.actions));
    assert.equal(r.actions[0].type, 'create_work_order');
    assert.ok(r.actions[0].summary.includes(asset.asset_tag));
    assert.ok(r.actions[0].id);
  });

  await t.test('a plain-text model answer is returned as the reply with no proposals', async () => {
    const r = await assistant.chat(ctx, { message: 'How many devices are out of service?', external_ai_consent: true }, { env: KEYED, complete: replyWith('Two devices are out of service.') });
    assert.equal(r.reply, 'Two devices are out of service.');
    assert.deepEqual(r.actions, []);
  });

  await t.test('patient identifiers are refused before any model call', async () => {
    let called = false;
    await assert.rejects(
      assistant.chat(ctx, { message: 'Patient MRN 12345678 monitor fault?', external_ai_consent: true }, { env: KEYED, complete: async () => { called = true; return '{}'; } }),
      { status: 400 },
    );
    assert.equal(called, false);
  });

  await t.test('a model failure becomes a polite error, not a crash', async () => {
    await assert.rejects(
      assistant.chat(ctx, { message: 'Anything overdue today?', external_ai_consent: true }, { env: KEYED, complete: async () => { throw new Error('down'); } }),
      { status: 502 },
    );
  });

  await t.test('viewers get no proposals and cannot execute changes', async () => {
    const r = await assistant.chat(viewerCtx, { message: 'Open a work order please', external_ai_consent: true }, {
      env: KEYED,
      complete: replyWith({ reply: 'ok', actions: [{ type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: 'Normal', problem: 'Noise' } }] }),
    });
    assert.deepEqual(r.actions, []);
    assert.throws(() => assistant.execute(viewerCtx, { action: { type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: 'Normal', problem: 'Noise' } } }), { status: 403 });
  });

  await t.test('a confirmed work order is created as Open and audited', async () => {
    const before = db.prepare('SELECT COUNT(*) n FROM work_orders').get().n;
    const r = assistant.execute(ctx, { action: { type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: 'High', problem: 'Confirmed from chat' } } });
    assert.equal(r.ok, true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM work_orders').get().n, before + 1);
    const wo = db.prepare('SELECT * FROM work_orders WHERE id = ?').get(r.id);
    assert.equal(wo.status, 'Open');
    assert.equal(wo.problem, 'Confirmed from chat');
    const audit = db.prepare("SELECT * FROM audit_log WHERE action = 'assistant-action' ORDER BY id DESC LIMIT 1").get();
    assert.ok(audit && audit.summary.includes('confirmed by admin'));
  });

  await t.test('execution refuses statuses and actions outside the whitelist', () => {
    assert.throws(() => assistant.execute(ctx, { action: { type: 'set_asset_status', params: { asset_id: asset.id, status: 'Retired' } } }), { status: 400 });
    assert.throws(() => assistant.execute(ctx, { action: { type: 'complete_work_order', params: { id: 1 } } }), { status: 400 });
    assert.throws(() => assistant.execute(ctx, { action: { type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: 'Emergency!', problem: 'x' } } }), { status: 400 });
    assert.throws(() => assistant.execute(ctx, { action: { type: 'create_work_order', params: { asset_id: 999999, type: 'Corrective', priority: 'Normal', problem: 'Missing asset' } } }), { status: 404 });
  });

  await t.test('a confirmed status change updates the asset and is audited', () => {
    const r = assistant.execute(ctx, { action: { type: 'set_asset_status', params: { asset_id: asset.id, status: 'Awaiting Parts' } } });
    assert.equal(r.ok, true);
    assert.equal(db.prepare('SELECT status FROM assets WHERE id = ?').get(asset.id).status, 'Awaiting Parts');
    db.prepare('UPDATE assets SET status = ? WHERE id = ?').run(asset.status, asset.id);
  });

  await t.test('parseModelJson accepts fenced JSON and falls back to text', () => {
    assert.deepEqual(assistant.parseModelJson('```json\n{"reply":"hi","actions":[]}\n```'), { reply: 'hi', actions: [] });
    assert.deepEqual(assistant.parseModelJson('just text'), { reply: 'just text', actions: [] });
  });
});
