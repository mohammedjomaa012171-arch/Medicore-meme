// MediCore CMMS - central multi-hospital panel: add a hospital, stop/resume it, remove it.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-fleet-'));
process.env.LIBRE_DATA_DIR = path.join(dir, 'hospital');
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');
const { createFleetServer } = require('../fleet/server');
const { after } = require('node:test');
after(() => { hospitalGlobal.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
let hospitalGlobal = http.createServer(handle);

async function call(base, method, url, body, cookie = '') {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json', 'X-Libre': '1', Cookie: cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const sc = res.headers.get('set-cookie');
  const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, cookie: sc ? sc.split(';')[0] : '' };
}
const listen = srv => new Promise(r => srv.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${srv.address().port}`)));

let hBaseGlobal;
test('central panel: add a hospital, stop and resume it, revoke its token', async (t) => {
  const hospital = hospitalGlobal;
  const hBase = await listen(hospital);
  hBaseGlobal = hBase;
  const fleet = createFleetServer({ dbPath: path.join(dir, 'fleet.db') });
  const fBase = await listen(fleet);
  t.after(() => { fleet.close(); });

  // Hospital side: set up, sign in as admin, create the panel token.
  await call(hBase, 'POST', '/api/setup', { org_name: 'Hospital A', username: 'admin', full_name: 'Admin A', password: 'Password123', sample_data: true, email: 'a@example.org' });
  const hl = await call(hBase, 'POST', '/api/auth/login', { username: 'admin', password: 'Password123' });
  assert.equal(hl.status, 200);
  const tok = await call(hBase, 'POST', '/api/system/fleet-token', {}, hl.cookie);
  assert.equal(tok.status, 200, JSON.stringify(tok.data));
  const token = tok.data.token;

  // Panel side: set up the owner, sign in, add the hospital.
  assert.equal((await call(fBase, 'POST', '/api/setup', { username: 'owner', password: 'Panel-Pass-2026' })).status, 200);
  assert.equal((await call(fBase, 'GET', '/api/sites')).status, 401, 'panel needs a sign-in');
  const fl = await call(fBase, 'POST', '/api/login', { username: 'owner', password: 'Panel-Pass-2026' });
  assert.equal(fl.status, 200);
  const cookie = fl.cookie;
  assert.equal((await call(fBase, 'POST', '/api/sites', { name: 'x', base_url: 'http://example.com', token }, cookie)).status, 400, 'plain http to a remote host is refused');
  const add = await call(fBase, 'POST', '/api/sites', { name: 'Hospital A', base_url: hBase, token }, cookie);
  assert.equal(add.status, 200, JSON.stringify(add.data));
  const id = add.data.id;

  let sites = (await call(fBase, 'GET', '/api/sites', undefined, cookie)).data.sites;
  assert.equal(sites[0].online, true);
  assert.equal(sites[0].stop, null);
  assert.ok(!JSON.stringify(sites).includes(token), 'the token is never sent back to the browser');

  // Stop needs a written reason.
  assert.equal((await call(fBase, 'POST', `/api/sites/${id}/stop`, { reason: 'x' }, cookie)).status, 400);
  const stop = await call(fBase, 'POST', `/api/sites/${id}/stop`, { reason: 'Power cut in the building' }, cookie);
  assert.equal(stop.status, 200, JSON.stringify(stop.data));
  sites = (await call(fBase, 'GET', '/api/sites', undefined, cookie)).data.sites;
  assert.equal(sites[0].stop.reason, 'Power cut in the building');
  // The hospital's own system is now stopped for its users.
  assert.equal((await call(hBase, 'GET', '/api/system/state')).data.stop.reason, 'Power cut in the building');

  // Resume.
  assert.equal((await call(fBase, 'POST', `/api/sites/${id}/resume`, {}, cookie)).status, 200);
  sites = (await call(fBase, 'GET', '/api/sites', undefined, cookie)).data.sites;
  assert.equal(sites[0].stop, null);

  // Hospital revokes the token: the panel can no longer reach it.
  await call(hBase, 'DELETE', '/api/system/fleet-token', undefined, hl.cookie);
  sites = (await call(fBase, 'GET', '/api/sites', undefined, cookie)).data.sites;
  assert.equal(sites[0].online, false);
  assert.equal((await call(fBase, 'POST', `/api/sites/${id}/stop`, { reason: 'after revoke' }, cookie)).status, 401);

  // The action log records what happened.
  const log = (await call(fBase, 'GET', '/api/log', undefined, cookie)).data.rows;
  assert.ok(log.some(r => r.action === 'stop' && r.ok === 1 && r.reason === 'Power cut in the building'));
  assert.ok(log.some(r => r.action === 'resume' && r.ok === 1));
});

test('the fleet token cannot reach anything beyond stop and resume', async () => {
  const hl = await call(hBaseGlobal, 'POST', '/api/auth/login', { username: 'admin', password: 'Password123' });
  const token = (await call(hBaseGlobal, 'POST', '/api/system/fleet-token', {}, hl.cookie)).data.token;
  const bearer = { Authorization: 'Bearer ' + token };
  const get = (url) => fetch(hBaseGlobal + url, { headers: bearer }).then(r => r.status);
  assert.equal(await get('/api/system/state'), 200);
  assert.equal(await get('/api/admin/console'), 401, 'token is not a session');
  assert.equal(await get('/api/e/assets?limit=1'), 401);
  assert.equal(await get('/api/settings'), 401);
});
