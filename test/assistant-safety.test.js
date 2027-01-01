// MediCore CMMS - assistant safety: facility scope, external-AI consent, provider layer.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-aisafe-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const assistant = require('../server/lib/assistant-chat');
const ai = require('../server/lib/ai-client');

const KEYED = { OPENAI_API_KEY: 'sk-test' };

test('assistant safety', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const res = await fetch(base + '/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Libre': '1' },
    body: JSON.stringify({ org_name: 'Safety Test', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' }) });
  assert.equal(res.status, 200);
  const admin = db.prepare("SELECT * FROM users WHERE username = 'admin'").get();

  await t.test('snapshot activity of a facility manager excludes other hospitals', () => {
    const cols = db.prepare('PRAGMA table_info(facilities)').all().map(c => c.name);
    const mkFac = (n) => db.prepare(`INSERT INTO facilities (name${cols.includes('code') ? ', code' : ''}) VALUES (?${cols.includes('code') ? ', ?' : ''})`).run(...(cols.includes('code') ? [n, n] : [n])).lastInsertRowid;
    const fA = mkFac('Hospital A'); const fB = mkFac('Hospital B');
    const mkUser = (n, f) => db.prepare("INSERT INTO users (username, full_name, role, facility_id, active, password_hash) VALUES (?, ?, 'supervisor', ?, 1, 'x')").run(n, n, f).lastInsertRowid;
    const uA = mkUser('sup_a', fA); const uB = mkUser('sup_b', fB);
    const log = (uid, name, s) => db.prepare("INSERT INTO audit_log (ts, user_id, user_name, action, entity, summary) VALUES (datetime('now'), ?, ?, 'update', 'asset', ?)").run(uid, name, s);
    log(uA, 'sup_a', 'EVENT-OF-A'); log(uB, 'sup_b', 'SECRET-OF-B');
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(uA);
    const text = JSON.stringify(assistant.snapshot({ db, user, ip: 't' }).recent_activity);
    assert.match(text, /EVENT-OF-A/);
    assert.doesNotMatch(text, /SECRET-OF-B/);
  });

  await t.test('no external model call without per-message consent', async () => {
    let called = 0;
    const complete = async () => { called++; return '{"reply":"x"}'; };
    const ctx = { db, user: admin, ip: 't' };
    const r = await assistant.chat(ctx, { message: 'How many devices are out of service?' }, { env: KEYED, complete });
    assert.equal(called, 0);
    assert.equal(r.external_available, true);
    await assistant.chat(ctx, { message: 'How many devices are out of service?', external_ai_consent: true }, { env: KEYED, complete });
    assert.equal(called, 1);
  });

  await t.test('provider layer builds openai, anthropic and custom requests', () => {
    const msgs = [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'hi' }];
    assert.equal(ai.buildRequest(msgs, { OPENAI_API_KEY: 'k' }).url.hostname, 'api.openai.com');
    const a = ai.buildRequest(msgs, { MEDICORE_AI_PROVIDER: 'anthropic', MEDICORE_AI_API_KEY: 'k' });
    assert.equal(a.url.href, 'https://api.anthropic.com/v1/messages');
    assert.equal(a.headers['x-api-key'], 'k');
    assert.equal(a.body.system, 'SYS');
    assert.deepEqual(a.body.messages, [{ role: 'user', content: 'hi' }]);
    const c = ai.buildRequest(msgs, { MEDICORE_AI_PROVIDER: 'custom', MEDICORE_AI_BASE_URL: 'http://localhost:11434/v1', MEDICORE_AI_API_KEY: 'k' });
    assert.equal(c.url.href, 'http://localhost:11434/v1/chat/completions');
  });
});
