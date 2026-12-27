// MediCore CMMS - device assurance board.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const http = require('node:http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-assure-'));
process.env.LIBRE_DATA_DIR = dir; process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

test('assurance board answers: what is down, what is due, what is at risk', async (t) => {
  const server = http.createServer(handle); await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  let cookie = '';
  const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie }, body: b === undefined ? undefined : JSON.stringify(b) });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; const x = await r.text(); let d; try { d = JSON.parse(x); } catch { d = x; } return { status: r.status, data: d }; };
  await api('POST', '/api/setup', { org_name: 'A', username: 'admin', full_name: 'Admin', password: 'Password123', sample_data: true, email: 'a@example.org' });
  await api('POST', '/api/auth/login', { username: 'admin', password: 'Password123' });
  const a = db.prepare("SELECT id, asset_tag FROM assets ORDER BY id LIMIT 1").get();
  db.prepare("UPDATE assets SET criticality = 'Life Support', warranty_expires = NULL, contract_id = NULL WHERE id = ?").run(a.id);
  db.prepare("DELETE FROM pm_schedules WHERE asset_id = ?").run(a.id);
  assert.equal((await api('POST', `/api/assets/${a.id}/stop`, { reason: 'No power', create_work_order: false })).status, 200);
  db.prepare("UPDATE asset_stops SET stopped_at = ? WHERE asset_id = ?").run(new Date(Date.now() - 5 * 864e5).toISOString(), a.id);
  const r = await api('GET', '/api/assurance');
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const d = r.data;
  assert.ok(d.availability.percent < 100);
  assert.equal(d.critical_availability.down >= 1, true);
  assert.equal(d.down[0].asset_tag, a.asset_tag);          // critical devices first
  assert.equal(d.down[0].days_down, 5);
  assert.equal(d.down[0].waiting_for, 'no_work_order');
  assert.ok(d.at_risk.critical_without_pm.some(x => x.asset_tag === a.asset_tag));
  assert.ok(d.at_risk.critical_without_cover.some(x => x.asset_tag === a.asset_tag));
  assert.equal(typeof d.due.overdue, 'number');
});
