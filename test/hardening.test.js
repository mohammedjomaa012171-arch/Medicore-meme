// MediCore CMMS - regression tests for hardening: malformed URLs, closed-WO immutability, link validation
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-harden-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

let base; let cookie = '';
async function api(method, url, body) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

test('hardening: malformed input, closed work orders and link validation', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const s = await api('POST', '/api/setup', { org_name: 'Test Hospital', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true, email: 'admin@example.org' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' })).status, 200);

  await t.test('malformed percent-encoding in a public URL is a 400, not a 500', async () => {
    const r = await fetch(base + '/api/public/asset/%E0%A4%A');
    assert.equal(r.status, 400);
    const r2 = await fetch(base + '/api/public/requests/%E0%A4%A?token=x');
    assert.equal(r2.status, 400);
  });

  await t.test('a valid public URL still works', async () => {
    const r = await fetch(base + '/api/public/info');
    assert.equal(r.status, 200);
  });

  await t.test('a document link that is not http(s) is rejected at save time', async () => {
    const r = await api('POST', '/api/e/documents', { title: 'Bad link', url: 'javascript:alert(1)' });
    assert.equal(r.status, 400, JSON.stringify(r.data));
    const ok = await api('POST', '/api/e/documents', { title: 'Good link', url: 'https://example.org/manual.pdf' });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
  });

  await t.test('a procedure step media link that is not http(s) is rejected at save time', async () => {
    const draft = await api('POST', '/api/e/procedures', { code: 'HARDEN-1', name: 'Hardening draft', status: 'Draft' });
    assert.equal(draft.status, 200, JSON.stringify(draft.data));
    const bad = await api('POST', '/api/e/procedure_steps', { procedure_id: draft.data.row.id, seq: 1, prompt: 'Check cable', media_url: 'data:text/html,<script>' });
    assert.equal(bad.status, 400, JSON.stringify(bad.data));
    const good = await api('POST', '/api/e/procedure_steps', { procedure_id: draft.data.row.id, seq: 1, prompt: 'Check cable', media_url: 'https://example.org/cable.jpg' });
    assert.equal(good.status, 200, JSON.stringify(good.data));
  });

  await t.test('closed work orders cannot receive new test results or be completed', async () => {
    const asset = (await api('GET', '/api/e/assets?limit=1')).data.rows[0];
    const wo = (await api('POST', '/api/e/work_orders', { asset_id: asset.id, type: 'Corrective', priority: 'Normal', description: 'Hardening test' })).data.row;
    const proc = (await api('GET', '/api/e/procedures?limit=50')).data.rows.find(p => p.status === 'Approved');
    if (!proc) { t.skip('no approved procedure in sample data'); return; }
    const run = await api('POST', '/api/runs', { work_order_id: wo.id, procedure_id: proc.id, test_equipment_ids: [] });
    if (run.status !== 200 && run.status !== 201) { t.skip('could not start a test run: ' + JSON.stringify(run.data)); return; }
    const runId = run.data.run?.id ?? run.data.id;
    const closed = await api('PUT', `/api/e/work_orders/${wo.id}`, { status: 'Closed' });
    assert.equal(closed.status, 200, JSON.stringify(closed.data));
    const rec = await api('PUT', `/api/runs/${runId}/results`, { results: [{ seq: 1, value: '1' }] });
    assert.equal(rec.status, 409, JSON.stringify(rec.data));
    const done = await api('POST', `/api/runs/${runId}/complete`, { password: 'Password123' });
    assert.equal(done.status, 409, JSON.stringify(done.data));
  });

  await t.test('child records posted without their parent are a validation error, not a server error', async () => {
    for (const entity of ['wo_labor', 'wo_parts', 'procedure_steps']) {
      const r = await api('POST', `/api/e/${entity}`, {});
      assert.equal(r.status, 400, `${entity}: ${JSON.stringify(r.data)}`);
    }
  });
});
