// MediCore CMMS - the server survives stray errors, exits on a crash loop, compresses, and checks its database.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const zlib = require('node:zlib');
const { spawn } = require('node:child_process');

const SERVER = path.join(__dirname, '..', 'server', 'server.js');
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function startServer(preload) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmms-res-'));
  const port = await freePort();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ port, host: '127.0.0.1' }));
  const args = [];
  if (preload) { const f = path.join(dir, 'preload.js'); fs.writeFileSync(f, preload); args.push('--require', f); }
  const child = spawn(process.execPath, [...args, SERVER], { env: { ...process.env, LIBRE_DATA_DIR: path.join(dir, 'data'), LIBRE_CONFIG: path.join(dir, 'config.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 40; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* not up yet */ } await sleep(150); }
  const stop = async () => {
    // On Windows, SQLite can keep files locked until the child process has fully closed.
    // Wait for the process and its stdio handles before removing its temporary directory.
    if (child.exitCode === null && child.signalCode === null) {
      const closed = new Promise(resolve => child.once('close', resolve));
      child.kill();
      await closed;
    }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  };
  return { child, base, dir, log: () => log, stop };
}

test('a stray uncaught error is logged and the server keeps answering', async (t) => {
  const s = await startServer("setTimeout(() => { throw new Error('boom-test'); }, 1500);");
  t.after(async () => s.stop());
  await sleep(2500);
  const res = await fetch(s.base + '/api/health');
  assert.equal(res.status, 200, 'server must still be up');
  assert.match(s.log(), /boom-test/, 'the error is written to the log');
  assert.equal(s.child.exitCode, null, 'process is still running');
});

test('a crash loop exits so the supervisor can restart it cleanly', async (t) => {
  const s = await startServer("let n = 0; const t = setInterval(() => { if (++n > 8) clearInterval(t); else setImmediate(() => { throw new Error('loop'); }); }, 1200);");
  t.after(async () => s.stop());
  const code = await new Promise(r => { const to = setTimeout(() => r('timeout'), 15000); s.child.on('exit', c => { clearTimeout(to); r(c); }); });
  assert.equal(code, 1);
  assert.match(s.log(), /repeated errors/);
});

test('responses are compressed when asked, identical after decompression, and health checks the database', async (t) => {
  const s = await startServer();
  t.after(async () => s.stop());
  const raw = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'));
  const plain = await fetch(s.base + '/js/app.js', { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(plain.headers.get('content-encoding'), null);
  assert.equal(Buffer.from(await plain.arrayBuffer()).length, raw.length);
  const gz = await new Promise((resolve, reject) => {
    require('node:http').get(s.base + '/js/app.js', { headers: { 'Accept-Encoding': 'gzip' } }, res => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
  assert.equal(gz.headers['content-encoding'], 'gzip');
  assert.ok(gz.body.length < raw.length / 2, `compressed ${gz.body.length} vs ${raw.length}`);
  assert.ok(zlib.gunzipSync(gz.body).equals(raw), 'decompressed content is identical');
  const health = await (await fetch(s.base + '/api/health')).json();
  assert.equal(health.ok, true);
});
