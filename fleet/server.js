// MediCore CMMS - central panel for several hospital installations.
// Runs as its own small service with its own database and owner login. It never
// stores hospital passwords; it keeps one access token per hospital, which only
// allows reading, stopping and resuming that hospital's system (see server/server.js).
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const auth = require('../server/lib/auth');

const PUBLIC_DIR = path.join(__dirname, 'public');
const CALL_TIMEOUT_MS = 8000;

function openDb(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS panel_users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS panel_sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sites (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, base_url TEXT NOT NULL, token TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS site_log (id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER, action TEXT NOT NULL, reason TEXT, by_user TEXT, at TEXT NOT NULL, ok INTEGER NOT NULL, detail TEXT);`);
  return db;
}

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const readJson = req => new Promise((resolve, reject) => {
  let data = ''; req.on('data', c => { data += c; if (data.length > 200000) { reject(new HttpError(413, 'Too large')); req.destroy(); } });
  req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new HttpError(400, 'Invalid JSON')); } });
});

// Calls one hospital's installation with its fleet token.
async function callSite(site, method, apiPath, body) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), CALL_TIMEOUT_MS);
  try {
    const res = await fetch(site.base_url.replace(/\/$/, '') + apiPath, {
      method, signal: ctrl.signal,
      headers: { Authorization: 'Bearer ' + site.token, 'X-Libre': '1', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 200) }; }
    if (!res.ok) throw new HttpError(res.status, data.error || `Hospital responded ${res.status}`);
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw new HttpError(504, 'The hospital system did not answer in time.');
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, 'Cannot reach the hospital system.');
  } finally { clearTimeout(t); }
}

function validBaseUrl(u) {
  let url; try { url = new URL(String(u)); } catch { return false; }
  if (url.protocol === 'https:') return true;
  return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname); // local testing only
}

function createFleetServer({ dbPath } = {}) {
  const db = openDb(dbPath);
  const loginFails = new Map();
  const sessionUser = token => {
    if (!token) return null;
    const s = db.prepare('SELECT user_id, expires_at FROM panel_sessions WHERE token = ?').get(token);
    if (!s || s.expires_at < new Date().toISOString()) return null;
    return db.prepare('SELECT id, username FROM panel_users WHERE id = ?').get(s.user_id) || null;
  };
  const cookieToken = req => { const m = /(?:^|;\s*)fleet_session=([^;]+)/.exec(req.headers.cookie || ''); return m ? m[1] : ''; };
  const siteRow = id => db.prepare('SELECT * FROM sites WHERE id = ?').get(id) || (() => { throw new HttpError(404, 'Hospital not found'); })();
  const logAction = (siteId, action, reason, by, ok, detail) => db.prepare('INSERT INTO site_log (site_id, action, reason, by_user, at, ok, detail) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(siteId, action, reason || null, by, new Date().toISOString(), ok ? 1 : 0, detail || null);

  async function route(req, res, url) {
    const p = url.pathname; const m = req.method;
    if (m === 'GET' && p === '/api/setup') return { needsSetup: db.prepare('SELECT COUNT(*) n FROM panel_users').get().n === 0 };
    if (m === 'POST' && p === '/api/setup') {
      if (db.prepare('SELECT COUNT(*) n FROM panel_users').get().n) throw new HttpError(409, 'Panel already set up');
      const b = await readJson(req);
      const pw = auth.passwordProblem ? auth.passwordProblem(String(b.password || '')) : null;
      if (pw) throw new HttpError(400, pw);
      db.prepare('INSERT INTO panel_users (username, password_hash) VALUES (?, ?)').run(String(b.username || '').trim() || 'owner', auth.hashPassword(String(b.password)));
      return { ok: true };
    }
    if (m === 'POST' && p === '/api/login') {
      const b = await readJson(req);
      const key = String(b.username || '');
      const f = loginFails.get(key) || { n: 0, until: 0 };
      if (f.until > Date.now()) throw new HttpError(423, 'Too many attempts. Try again in 15 minutes.');
      const u = db.prepare('SELECT * FROM panel_users WHERE username = ?').get(key);
      if (!u || !auth.verifyPassword(String(b.password || ''), u.password_hash)) {
        f.n += 1; if (f.n >= 5) { f.until = Date.now() + 15 * 60e3; f.n = 0; } loginFails.set(key, f);
        throw new HttpError(401, 'Invalid username or password');
      }
      loginFails.delete(key);
      const token = crypto.randomBytes(32).toString('base64url');
      db.prepare('INSERT INTO panel_sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, u.id, new Date(Date.now() + 12 * 3600e3).toISOString());
      return { __cookie: `fleet_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`, ok: true, username: u.username };
    }
    const user = sessionUser(cookieToken(req));
    if (p.startsWith('/api/') && !user) throw new HttpError(401, 'Please sign in');
    if (m === 'POST' && p === '/api/logout') { db.prepare('DELETE FROM panel_sessions WHERE token = ?').run(cookieToken(req)); return { __cookie: 'fleet_session=; Max-Age=0; Path=/', ok: true }; }
    if (m === 'GET' && p === '/api/me') return { username: user.username };
    if (m === 'GET' && p === '/api/sites') {
      const rows = db.prepare('SELECT id, name, base_url FROM sites ORDER BY name').all();
      const out = await Promise.all(rows.map(async r => {
        const site = siteRow(r.id);
        try {
          const st = await callSite(site, 'GET', '/api/system/fleet-status');
          return { ...r, online: true, stop: st.stop };
        } catch (e) { return { ...r, online: false, stop: null, error: e.message }; }
      }));
      return { sites: out };
    }
    if (m === 'POST' && p === '/api/sites') {
      const b = await readJson(req);
      const name = String(b.name || '').trim(); const base = String(b.base_url || '').trim(); const token = String(b.token || '').trim();
      if (!name) throw new HttpError(400, 'Name the hospital.');
      if (!validBaseUrl(base)) throw new HttpError(400, 'Address must start with https:// (http is allowed only for localhost).');
      if (token.length < 20) throw new HttpError(400, 'Paste the access token shown in that hospital\'s System Console.');
      const info = db.prepare('INSERT INTO sites (name, base_url, token, created_at) VALUES (?, ?, ?, ?)').run(name, base, token, new Date().toISOString());
      logAction(Number(info.lastInsertRowid), 'add', null, user.username, true, name);
      return { ok: true, id: Number(info.lastInsertRowid) };
    }
    const sm = p.match(/^\/api\/sites\/(\d+)(?:\/(stop|resume))?$/);
    if (sm) {
      const id = Number(sm[1]); const action = sm[2];
      if (m === 'DELETE' && !action) {
        const s = siteRow(id); db.prepare('DELETE FROM sites WHERE id = ?').run(id);
        logAction(id, 'remove', null, user.username, true, s.name); return { ok: true };
      }
      if (m === 'POST' && action === 'stop') {
        const b = await readJson(req); const reason = String(b.reason || '').trim();
        if (reason.length < 3) throw new HttpError(400, 'Write the reason for stopping this hospital (at least 3 characters).');
        const site = siteRow(id);
        try {
          const r = await callSite(site, 'POST', '/api/system/stop', { reason });
          logAction(id, 'stop', reason, user.username, true); return r;
        } catch (e) { logAction(id, 'stop', reason, user.username, false, e.message); throw e; }
      }
      if (m === 'POST' && action === 'resume') {
        const site = siteRow(id);
        try {
          const r = await callSite(site, 'POST', '/api/system/resume', {});
          logAction(id, 'resume', null, user.username, true); return r;
        } catch (e) { logAction(id, 'resume', null, user.username, false, e.message); throw e; }
      }
    }
    if (m === 'GET' && p === '/api/log') {
      return { rows: db.prepare('SELECT l.*, s.name AS site_name FROM site_log l LEFT JOIN sites s ON s.id = l.site_id ORDER BY l.id DESC LIMIT 100').all() };
    }
    throw new HttpError(404, 'Not found');
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (!url.pathname.startsWith('/api/')) {
        const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        const full = path.normalize(path.join(PUBLIC_DIR, file));
        if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full)) return send(res, 404, 'Not found', 'text/plain');
        const type = full.endsWith('.js') ? 'text/javascript; charset=utf-8' : full.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8';
        return send(res, 200, fs.readFileSync(full), type);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-libre'] !== '1') throw new HttpError(403, 'Missing request header');
      const out = await route(req, res, url);
      if (out && out.__cookie) {
        const { __cookie, ...rest } = out;
        res.setHeader('Set-Cookie', __cookie);
        return send(res, 200, rest);
      }
      send(res, 200, out ?? { ok: true });
    } catch (e) {
      const status = e.status || 500;
      send(res, status, { error: status === 500 ? 'Internal error' : e.message });
    }
  });
  server.on('close', () => db.close());
  return server;
}

module.exports = { createFleetServer };

if (require.main === module) {
  const port = Number(process.env.FLEET_PORT || 9090);
  const host = process.env.FLEET_HOST || '127.0.0.1';
  const dbPath = process.env.FLEET_DB || path.join(__dirname, 'data', 'fleet.db');
  createFleetServer({ dbPath }).listen(port, host, () => console.log(`MediCore central panel on http://${host}:${port} (use HTTPS in front of it)`));
}
