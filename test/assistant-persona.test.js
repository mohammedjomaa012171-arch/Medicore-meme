// MediCore CMMS - assistant personality (tone matching) and outside device search.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-assistant-persona-'));
process.env.LIBRE_DATA_DIR = dir; process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { db } = require('../server/server');
const assistant = require('../server/lib/assistant-chat');
const crud = require('../server/lib/crud');
const dbm = require('../server/db');

test('assistant personality and outside device search', async (t) => {
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const sctx = { db, user: null, ip: 'test', internal: true };
  const u = crud.create(sctx, 'users', { username: 'admin', full_name: 'Admin User', email: 'a@example.org', role: 'admin', active: 1 });
  db.prepare('UPDATE users SET facility_scope_all = 1 WHERE id = ?').run(u.id);
  require('../server/sample-data').load(db, db.prepare('SELECT * FROM users WHERE id = ?').get(u.id));
  const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();
  const ctx = { db, user: admin, ip: 'test' };
  const asset = db.prepare("SELECT * FROM assets WHERE status = 'Active' ORDER BY id LIMIT 1").get();
  const ask = message => assistant.chat(ctx, { message }, { env: {} });
  const persona = require('../server/lib/assistant-persona');
  const research = require('../server/lib/assistant-research');
  await t.test('detects dialect, formality, urgency and mood', () => {
    assert.equal(persona.detect('السلام عليكم').mood, 'greet');
    assert.equal(persona.detect('شنو الأجهزة المعطلة دحين').sudanese, true);
    assert.equal(persona.detect('من فضلك أريد تقريراً').formal, true);
    assert.equal(persona.detect('الجهاز ما شغال وعاجل').urgent, true);
    assert.equal(persona.detect('thanks a lot').mood, 'thanks');
  });
  await t.test('greetings get a friendly answer, not the help text', async () => {
    const r = await ask('السلام عليكم');
    assert.match(r.reply, /وعليكم السلام/);
    assert.equal(r.actions.length, 0);
    assert.ok(Array.isArray(r.suggestions) && r.suggestions.length >= 2);
  });
  await t.test('urgent Arabic request is acknowledged before the answer', async () => {
    const r = await ask(`عاجل أوقف الجهاز ${asset.asset_tag} بسبب عطل في الشاشة`);
    assert.match(r.reply, /^(أبشر|حاضر)/);
  });
  await t.test('search outside the system returns details, recalls and a card (lookup injected)', async () => {
    const lookup = async () => ({ candidates: [{ manufacturer: 'Acme Medical', model: 'VX-9', common_name: 'Ventilator', risk_class: 'Class II', criticality: 'Life Support', life_sustaining: true, pm_interval_months: 6, expected_life_years: 10, typical_tests: 'Flow and pressure accuracy' }], local: [], links: {} });
    const recalls = async () => ({ total: 2, rows: [{ reason: 'Flow sensor may fail' }, { reason: 'Battery may not hold charge' }] });
    const r = await research.research(ctx, 'VX-9', true, { lookup, recalls });
    assert.equal(r.found, true);
    assert.match(r.reply, /Acme Medical/);
    assert.match(r.reply, /Flow sensor may fail/);
    assert.match(r.reply, /كل 6 شهراً/);
    assert.equal(r.card.recalls_total, 2);
    const none = await research.research(ctx, 'ZZZ', false, { lookup: async () => ({ candidates: [], local: [], message: 'x' }), recalls });
    assert.equal(none.found, false);
  });
  await t.test('"look up" is understood and the model name is extracted', async () => {
    const r = await assistant.chat(ctx, { message: 'ابحث عن VX-9 وأعطاله' }, { env: {}, lookup: async () => ({ candidates: [], local: [], message: 'offline test' }), recalls: async () => ({ rows: [] }) });
    assert.match(r.reply, /VX-9/);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action = 'assistant-search'").get().n >= 1, true);
  });
});
