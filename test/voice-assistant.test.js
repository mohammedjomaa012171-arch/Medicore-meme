// MediCore CMMS - talk-to-the-engineer: device focus, spoken briefing lines, hospital scope, safe restore.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbm = require('../server/db');
const crud = require('../server/lib/crud');
const logic = require('../server/lib/logic');
const assistant = require('../server/lib/assistant-chat');
const assurance = require('../server/lib/assurance');
const founder = require('../server/lib/founder');
const briefing = require('../server/lib/briefing');

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-voice-'));
  const db = dbm.open(dir);
  const ins = (sql, ...v) => Number(db.prepare(sql).run(...v).lastInsertRowid);
  const fA = ins('INSERT INTO facilities (name) VALUES (?)', 'Hospital A');
  const fB = ins('INSERT INTO facilities (name) VALUES (?)', 'Hospital B');
  const dA = ins('INSERT INTO departments (name, facility_id) VALUES (?, ?)', 'ICU', fA);
  const dB = ins('INSERT INTO departments (name, facility_id) VALUES (?, ?)', 'ER', fB);
  const user = (name, role, f, all = 0) => ins('INSERT INTO users (username, full_name, role, email, facility_id, facility_scope_all, active) VALUES (?,?,?,?,?,?,1)', name, name, role, name + '@x.test', f, all);
  const supA = user('sup-a', 'supervisor', fA); const supB = user('sup-b', 'supervisor', fB); const owner = user('owner', 'admin', fA, 1);
  const a1 = ins('INSERT INTO assets (asset_tag, description, facility_id, department_id, status) VALUES (?,?,?,?,?)', 'A-001', 'Ventilator A', fA, dA, 'Active');
  const b1 = ins('INSERT INTO assets (asset_tag, description, facility_id, department_id, status) VALUES (?,?,?,?,?)', 'B-001', 'Defibrillator B', fB, dB, 'Active');
  const ctx = (id, name, role, f, all = 0) => ({ db, ip: 't', user: { id, username: name, full_name: name, role, facility_id: f, facility_scope_all: all } });
  return { dir, db, ins, fA, fB, a1, b1, cA: ctx(supA, 'sup-a', 'supervisor', fA), cB: ctx(supB, 'sup-b', 'supervisor', fB), cOwner: ctx(owner, 'owner', 'admin', fA, 1) };
}
const cleanup = f => { f.db.close(); fs.rmSync(f.dir, { recursive: true, force: true }); };
const ask = (ctx, message, asset_id) => assistant.chat(ctx, { message, asset_id }, { env: {} });

test('the engineer answers about the scanned device without naming it', async () => {
  const f = fixture();
  try {
    const status = await ask(f.cA, 'ما حالته؟', f.a1);
    assert.match(status.reply, /A-001/);
    const next = await ask(f.cA, 'What should I do now?', f.a1);
    assert.match(next.reply, /Nothing is required|work order/i);
    assert.doesNotMatch(next.reply, /safe to use/i);
    // A command about "it" proposes a change for THIS device, still needing confirmation.
    const stop = await ask(f.cA, 'stop it because the pump is leaking', f.a1);
    assert.equal(stop.actions.length, 1);
    assert.equal(stop.actions[0].type, 'stop_device');
    assert.equal(stop.actions[0].params.asset_id, f.a1);
    assert.equal(f.db.prepare('SELECT status FROM assets WHERE id = ?').get(f.a1).status, 'Active');
    // System-wide questions are not hijacked by the focused device.
    const all = await ask(f.cA, 'how many devices are stopped?', f.a1);
    assert.doesNotMatch(all.reply, /^Device /);
  } finally { cleanup(f); }
});

test('a stopped device gets a careful next step and a short spoken line', () => {
  const f = fixture();
  try {
    logic.stopAsset(f.cA, f.a1, 'Display failure', { createWorkOrder: true });
    const d = briefing.load(f.db, f.a1, Date.now());
    assert.match(briefing.brief(d, 'ar'), /متوقف/);
    assert.match(briefing.brief(d, 'en'), /stopped/);
    const step = briefing.nextStep(d, 'en');
    assert.match(step, /must not return to service before documented engineering verification/);
    assert.match(briefing.nextStep(d, 'ar'), /التحقق الهندسي/);
  } finally { cleanup(f); }
});

test('hospital B staff cannot reach hospital A through the engineer, briefing or board', async () => {
  const f = fixture();
  try {
    await assert.rejects(() => ask(f.cB, 'status', f.a1), { status: 404 });
    assert.throws(() => crud.get(f.cB, 'assets', f.a1), { status: 404 });
    assert.equal(JSON.stringify(assurance.board(f.cB)).includes('A-001'), false);
    assert.equal(JSON.stringify(assistant.snapshot(f.cB)).includes('A-001'), false);
    assert.throws(() => founder.overview(f.cB), /./, 'the multi-hospital panel is for the owner only');
    assert.ok(founder.overview(f.cOwner));
  } finally { cleanup(f); }
});

test('returning a device to service needs a written verification record', () => {
  const f = fixture();
  try {
    logic.stopAsset(f.cA, f.a1, 'Display failure', { createWorkOrder: false });
    assert.throws(() => logic.restoreAsset(f.cA, f.a1, ''), { status: 400 });
    assert.throws(() => logic.restoreAsset(f.cA, f.a1, 'ok'), { status: 400 });
    logic.restoreAsset(f.cA, f.a1, 'Display replaced, electrical safety and function tests passed');
    assert.equal(f.db.prepare('SELECT status FROM assets WHERE id = ?').get(f.a1).status, 'In Service');
  } finally { cleanup(f); }
});
