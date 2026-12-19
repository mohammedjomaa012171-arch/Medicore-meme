'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const wa = require('../server/lib/whatsapp');
const dbm = require('../server/db');

const SECRET = 'test-app-secret';
const VERIFY = 'verify-me-123';
const OWNER = '+249 12 171 6831';
const OTHER = '+1 555 000 1111';
const env = {
  WHATSAPP_VERIFY_TOKEN: VERIFY,
  WHATSAPP_APP_SECRET: SECRET,
  WHATSAPP_ACCESS_TOKEN: 'token',
  WHATSAPP_PHONE_NUMBER_ID: '1234567890',
  WHATSAPP_ALLOWED_NUMBERS: OWNER + ',' + OTHER,
};

function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE models (id INTEGER PRIMARY KEY, manufacturer TEXT, model TEXT);
    CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT);
    CREATE TABLE assets (id INTEGER PRIMARY KEY, asset_tag TEXT, control_number TEXT, serial_number TEXT,
      description TEXT, status TEXT, room TEXT, model_id INTEGER, department_id INTEGER);
    CREATE TABLE work_orders (id INTEGER PRIMARY KEY, wo_number TEXT, status TEXT, priority TEXT, asset_id INTEGER);
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE audit_log (id INTEGER PRIMARY KEY, ts TEXT, user_id INTEGER, user_name TEXT, action TEXT,
      entity TEXT, entity_id INTEGER, summary TEXT, changes TEXT, ip TEXT);
    INSERT INTO models VALUES (1, 'AirLife', 'AL-900');
    INSERT INTO departments VALUES (1, 'ICU');
    INSERT INTO assets VALUES (1, 'RGH-00012', 'C-1', 'SN100481', NULL, 'Active', 'Bed 6', 1, 1);
    INSERT INTO assets VALUES (2, 'RGH-00013', NULL, NULL, 'Monitor', 'Out of Service', 'Bed 7', NULL, 1);
    INSERT INTO work_orders VALUES (1, 'WO-000001', 'Open', 'High', 1);
    INSERT INTO work_orders VALUES (2, 'WO-000002', 'Closed', 'Normal', 1);
    INSERT INTO work_orders VALUES (3, 'WO-000003', 'In Progress', 'Critical', 2);
  `);
  return db;
}

function signed(obj) {
  const raw = Buffer.from(JSON.stringify(obj));
  const sig = 'sha256=' + crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
  return { raw, sig };
}

function deliveryFrom(from, text) {
  return {
    entry: [{ changes: [{ value: { messages: [{ id: 'wamid.1', from, type: 'text', text: { body: text } }] } }] }],
  };
}

test('phone numbers are normalised to digits so the owner number matches in any format', () => {
  assert.equal(wa.normalizePhone('+249 12 171 6831'), '249121716831');
  assert.equal(wa.normalizePhone('00249121716831'), '249121716831');
  assert.equal(wa.normalizePhone('12'), '');
  const allowed = wa.parseAllowed(OWNER + ', +1 555 000 1111');
  assert.ok(allowed.has('249121716831'));
  assert.ok(allowed.has('15550001111'));
});

test('webhook signature must match the raw body and the app secret', () => {
  const { raw, sig } = signed(deliveryFrom('249121716831', 'status'));
  assert.equal(wa.verifySignature(raw, sig, SECRET), true);
  assert.equal(wa.verifySignature(raw, sig, 'wrong-secret'), false);
  assert.equal(wa.verifySignature(Buffer.from('tampered'), sig, SECRET), false);
  assert.equal(wa.verifySignature(raw, undefined, SECRET), false);
  assert.equal(wa.verifySignature(raw, 'sha256=abc', SECRET), false);
});

test('GET handshake returns the challenge only with the right verify token', () => {
  const ok = wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY, 'hub.challenge': '4242' }, VERIFY);
  assert.equal(ok, '4242');
  assert.throws(() => wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '1' }, VERIFY), { status: 403 });
  assert.throws(() => wa.verifyChallenge({ 'hub.mode': 'unsubscribe', 'hub.verify_token': VERIFY, 'hub.challenge': '1' }, VERIFY), { status: 403 });
  assert.throws(() => wa.verifyChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY, 'hub.challenge': '1' }, ''), { status: 403 });
});

test('status command reports open and urgent work orders', () => {
  const reply = wa.answer(makeDb(), 'status');
  assert.match(reply, /Open work orders: 2/);
  assert.match(reply, /High or critical priority: 2/);
  assert.match(reply, /out of service: 1/);
});

test('asset lookup shows details and only open work orders', () => {
  const db = makeDb();
  const reply = wa.answer(db, 'asset RGH-00012');
  assert.match(reply, /RGH-00012/);
  assert.match(reply, /AirLife AL-900/);
  assert.match(reply, /ICU/);
  assert.match(reply, /WO-000001/);
  assert.doesNotMatch(reply, /WO-000002/);
  assert.equal(wa.answer(db, 'SN100481').includes('RGH-00012'), true);
  assert.match(wa.answer(db, 'asset NOPE-1'), /No asset found/);
});

test('Arabic questions get Arabic replies and unknown text gets the help menu', () => {
  const db = makeDb();
  assert.match(wa.answer(db, 'الحالة'), /أوامر العمل المفتوحة: 2/);
  assert.match(wa.answer(db, 'أصل RGH-00012'), /الجهاز: RGH-00012/);
  assert.equal(wa.answer(db, 'hello there, how are you?'), null, 'free text is conversation, not a command');
  assert.match(wa.answer(db, ''), /MediCore CMMS on WhatsApp/);
});

test('replies are read-only: no record is changed by any command', () => {
  const db = makeDb();
  const snapshot = () => JSON.stringify(db.prepare('SELECT id, status, priority FROM work_orders ORDER BY id').all().map(r => ({ ...r })));
  const before = snapshot();
  for (const text of ['status', 'asset RGH-00012', 'help']) wa.answer(db, text);
  assert.equal(snapshot(), before);
});

test('owner message gets a reply, stranger gets none, bad signature is rejected', async () => {
  const db = makeDb();
  const sent = [];
  const send = async (to, text) => { sent.push({ to, text }); return { sent: true }; };

  const ownerBody = signed(deliveryFrom('249121716831', 'status'));
  const r1 = await wa.handleDelivery({ db, rawBody: ownerBody.raw, signature: ownerBody.sig, env, send });
  assert.equal(r1[0].handled, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, '249121716831');
  assert.match(sent[0].text, /Open work orders/);

  const strangerBody = signed(deliveryFrom('15550009999', 'status'));
  const r2 = await wa.handleDelivery({ db, rawBody: strangerBody.raw, signature: strangerBody.sig, env, send });
  assert.equal(r2[0].handled, false);
  assert.equal(sent.length, 1, 'no reply to a number that is not allow-listed');

  await assert.rejects(
    wa.handleDelivery({ db, rawBody: ownerBody.raw, signature: 'sha256=00', env, send }),
    { status: 401 },
  );
  assert.equal(sent.length, 1);
});

test('send failures are reported without throwing away the other messages', async () => {
  const db = makeDb();
  const body = signed({ entry: [{ changes: [{ value: { messages: [
    { id: 'a', from: '249121716831', type: 'text', text: { body: 'status' } },
    { id: 'b', from: '249121716831', type: 'text', text: { body: 'help' } },
  ] } }] }] });
  let calls = 0;
  const send = async () => { calls += 1; if (calls === 1) throw new Error('down'); return { sent: true }; };
  const results = await wa.handleDelivery({ db, rawBody: body.raw, signature: body.sig, env, send });
  assert.equal(results.length, 2);
  assert.equal(results[0].handled, false);
  assert.equal(results[1].handled, true);
});

test('status endpoint info reports configured state without exposing secrets', () => {
  const s = wa.status(env);
  assert.equal(s.configured, true);
  assert.equal(s.allowed_numbers, 2);
  assert.equal(JSON.stringify(s).includes(SECRET), false);
  assert.equal(wa.status({}).configured, false);
});

test('with no allow-list configured, nobody gets a reply', async () => {
  const db = makeDb();
  const sent = [];
  const send = async (to) => { sent.push(to); return { sent: true }; };
  const noList = { ...env, WHATSAPP_ALLOWED_NUMBERS: '' };
  const body = signed(deliveryFrom('249121716831', 'status'));
  const r = await wa.handleDelivery({ db, rawBody: body.raw, signature: body.sig, env: noList, send });
  assert.equal(r[0].handled, false);
  assert.equal(sent.length, 0);
});

test('every listed number is answered, including ones beyond the first', async () => {
  const db = makeDb();
  const sent = [];
  const send = async (to) => { sent.push(to); return { sent: true }; };
  const body = signed(deliveryFrom('15550001111', 'help'));
  const r = await wa.handleDelivery({ db, rawBody: body.raw, signature: body.sig, env, send });
  assert.equal(r[0].handled, true);
  assert.deepEqual(sent, ['15550001111']);
});

const KEYED = { ...env, OPENAI_API_KEY: 'sk-test' };

test('free text goes to the chat model; commands still run locally', async () => {
  const db = makeDb();
  const sent = []; const modelCalls = [];
  const send = async (to, text) => { sent.push(text); return { sent: true }; };
  const complete = async (messages) => { modelCalls.push(messages); return 'Hello from MediCore AI'; };
  const chat = (from, text, e) => wa.chatReply(from, text, e, complete);
  const body = signed(deliveryFrom('249121716831', 'What is calibration?'));
  await wa.handleDelivery({ db, rawBody: body.raw, signature: body.sig, env: KEYED, send, chat });
  assert.equal(modelCalls.length, 1);
  assert.equal(sent[0], 'Hello from MediCore AI');
  const cmd = signed(deliveryFrom('249121716831', 'status'));
  await wa.handleDelivery({ db, rawBody: cmd.raw, signature: cmd.sig, env: KEYED, send, chat });
  assert.equal(modelCalls.length, 1, 'status is answered without the model');
  assert.match(sent[1], /Open work orders: 2/);
});

test('conversation remembers earlier turns for the same number only', async () => {
  const seen = [];
  const complete = async (messages) => { seen.push(messages); return 'ok ' + seen.length; };
  const now = Date.now();
  await wa.chatReply('249121716831', 'first question here', KEYED, complete, now);
  await wa.chatReply('249121716831', 'second question here', KEYED, complete, now + 1000);
  await wa.chatReply('15550001111', 'other person question', KEYED, complete, now + 2000);
  const second = seen[1].map(m => m.content);
  assert.ok(second.includes('first question here'), 'second call includes the earlier turn');
  const other = seen[2].map(m => m.content);
  assert.equal(other.includes('first question here'), false, 'other number has its own history');
});

test('conversation resets after 30 idle minutes', async () => {
  const seen = [];
  const complete = async (messages) => { seen.push(messages); return 'ok'; };
  const now = Date.now();
  await wa.chatReply('249121716831', 'first question here', KEYED, complete, now);
  await wa.chatReply('249121716831', 'later question here', KEYED, complete, now + 31 * 60e3);
  assert.equal(seen[1].map(m => m.content).includes('first question here'), false);
});

test('patient identifiers are refused before any model call', async () => {
  let called = false;
  const complete = async () => { called = true; return 'x'; };
  const reply = await wa.chatReply('249121716831', 'Patient MRN 12345678 has a fault, what now?', KEYED, complete);
  assert.match(reply, /patient/i);
  assert.equal(called, false);
});

test('without an AI key, free text gets a clear message and no model call', async () => {
  let called = false;
  const complete = async () => { called = true; return 'x'; };
  const reply = await wa.chatReply('249121716831', 'What is calibration?', env, complete);
  assert.match(reply, /not enabled/);
  assert.equal(called, false);
});

test('model failures produce a polite reply, not a crash', async () => {
  const complete = async () => { throw new Error('down'); };
  const reply = await wa.chatReply('249121716831', 'What is calibration?', KEYED, complete);
  assert.match(reply, /could not answer/);
});

test('chat is rate limited per number', async () => {
  let calls = 0;
  const complete = async () => { calls += 1; return 'ok'; };
  const now = Date.now();
  const phone = '15559998877'; // own number: quota state is per phone and module-wide
  for (let i = 0; i < 31; i++) await wa.chatReply(phone, 'question number ' + i, KEYED, complete, now);
  assert.equal(calls, 30);
  const last = await wa.chatReply(phone, 'one more question', KEYED, complete, now);
  assert.match(last, /limit/);
});

const DIGEST_ENV = { ...env, WHATSAPP_DIGEST_TEMPLATE: 'medicore_daily', WHATSAPP_TEMPLATE_LANG: 'ar', WHATSAPP_DIGEST_HOUR: '8' };

test('daily summary sends the approved template with the three counts to each allowed number', async () => {
  const db = makeDb();
  const calls = [];
  const send = async (to, name, lang, params) => { calls.push({ to, name, lang, params }); return { sent: true }; };
  const r = await wa.sendDigest({ db, env: DIGEST_ENV, send, source: 'test' });
  assert.equal(r.sent, 2);
  assert.equal(r.failed, 0);
  assert.deepEqual(calls.map(c => c.to).sort(), ['15550001111', '249121716831']);
  assert.equal(calls[0].name, 'medicore_daily');
  assert.equal(calls[0].lang, 'ar');
  assert.deepEqual(calls[0].params, [2, 2, 1]);
});

test('daily summary does nothing without a template name', async () => {
  const db = makeDb();
  let called = false;
  const r = await wa.sendDigest({ db, env, send: async () => { called = true; } });
  assert.equal(r.reason, 'no-template');
  assert.equal(called, false);
});

test('one failed recipient does not stop the others', async () => {
  const db = makeDb();
  const send = async (to) => { if (to === '15550001111') throw new Error('rate limited'); return { sent: true }; };
  const r = await wa.sendDigest({ db, env: DIGEST_ENV, send });
  assert.equal(r.sent, 1);
  assert.equal(r.failed, 1);
});

test('digest is due once per day, only at or after the set hour', () => {
  const db = makeDb();
  const at = (h) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d; };
  assert.equal(wa.digestDue(db, DIGEST_ENV, at(7)), false, 'before the hour');
  assert.equal(wa.digestDue(db, DIGEST_ENV, at(9)), true, 'after the hour, not yet sent today');
  assert.equal(wa.digestDue(db, { ...env }, at(9)), false, 'never due without a template');
  dbm.setSetting(db, 'whatsapp_digest_day', new Date().toISOString().slice(0, 10));
  assert.equal(wa.digestDue(db, DIGEST_ENV, at(9)), false, 'already sent today');
});

test('digest settings default to hour 8 and use the configured template and language', () => {
  assert.equal(wa.digestSettings(DIGEST_ENV).template, 'medicore_daily');
  assert.equal(wa.digestSettings(DIGEST_ENV).lang, 'ar');
  assert.equal(wa.digestSettings({}).hour, 8);
  assert.equal(wa.digestSettings({}).template, '');
});

test('asking for updates in Arabic or English returns the status summary', () => {
  const db = makeDb();
  assert.match(wa.answer(db, 'updates'), /Open work orders: 2/);
  assert.match(wa.answer(db, 'Updates'), /Open work orders: 2/);
  for (const text of ['مستجدات', 'تحديث']) {
    assert.match(wa.answer(db, text), /أوامر العمل المفتوحة: 2/, text);
  }
});

