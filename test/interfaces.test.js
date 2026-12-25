// MediCore CMMS - the separate platform-manager, founder and phone interfaces are served.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-ifaces-'));
process.env.LIBRE_DATA_DIR = dir; process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

test('separate interfaces are served and carry no tagline', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (const [url, script] of [['/admin', '/js/admin.js'], ['/founder', '/js/founder.js'], ['/m', '/js/mobile.js']]) {
    const res = await fetch(base + url);
    assert.equal(res.status, 200, url);
    const html = await res.text();
    assert.ok(html.includes(script), url);
    assert.ok(html.includes('/js/shell.js'), url);
    assert.equal(fs.existsSync(path.join(__dirname, '..', 'public', script)), true);
  }
  for (const f of ['index.html', 'js/app.js', 'js/shell.js', 'js/admin.js', 'js/founder.js', 'js/mobile.js', 'manifest.webmanifest']) {
    const txt = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
    assert.equal(/innovative solutions/i.test(txt), false, f);
  }
});
