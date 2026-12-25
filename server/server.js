#!/usr/bin/env node
// Libre CMMS - Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream');

const { entities, ROLES } = require('./schema');
const dbm = require('./db');
const auth = require('./lib/auth');
const crud = require('./lib/crud');
const dataScope = require('./lib/data-scope');
const logic = require('./lib/logic');
const reports = require('./lib/reports');
const inventory = require('./lib/inventory');
const biomedicalRounds = require('./lib/biomedical-rounds');
const medicoreAlerts = require('./lib/medicore-alerts');
const medicoreReports = require('./lib/medicore-reports');
const medicoreEngineeringReview = require('./lib/medicore-engineering-review');
const medicoreAiAssistant = require('./lib/medicore-ai-assistant');
const medicoreAiKnowledge = require('./lib/medicore-ai-knowledge');
const deviceLookup = require('./lib/device-lookup');
const pmPlanner = require('./lib/pm-planner');
const emailReports = require('./lib/email-reports');
const mailer = require('./lib/mailer');
const passwordReset = require('./lib/password-reset');
const whatsapp = require('./lib/whatsapp');
const assistantChat = require('./lib/assistant-chat');
const adminConsole = require('./lib/admin-console');
const founder = require('./lib/founder');
const downtime = require('./lib/downtime');
const { HttpError } = crud;

const VERSION = require('../package.json').version;
const STARTED_AT = new Date().toISOString();
const ROOT = path.resolve(__dirname, '..');

// ---------------- configuration ----------------
function loadConfig() {
  const defaults = {
    host: '0.0.0.0', port: 8080, dataDir: 'data', https: { enabled: false, certFile: '', keyFile: '', redirectHttpPort: 0 },
    sessionHours: 12, maxUploadMB: 50, backup: { enabled: true, hour: 2, keep: 14, dir: '' }, trustProxy: false,
  };
  const file = process.env.LIBRE_CONFIG || path.join(ROOT, 'config', 'libre.config.json');
  let cfg = {};
  if (fs.existsSync(file)) cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const c = { ...defaults, ...cfg, https: { ...defaults.https, ...cfg.https }, backup: { ...defaults.backup, ...cfg.backup } };
  if (process.env.LIBRE_PORT) c.port = Number(process.env.LIBRE_PORT);
  if (process.env.LIBRE_HOST) c.host = process.env.LIBRE_HOST;
  if (process.env.LIBRE_DATA_DIR) c.dataDir = process.env.LIBRE_DATA_DIR;
  c.dataDir = path.resolve(ROOT, c.dataDir);
  c.uploadDir = path.join(c.dataDir, 'uploads');
  c.backup.dir = path.resolve(c.dataDir, c.backup.dir || 'backups');
  return c;
}

const config = loadConfig();
const db = dbm.open(config.dataDir);
require('./lib/device-lookup').configure(config.lookup || {});
fs.mkdirSync(config.uploadDir, { recursive: true });

// ---------------- helpers ----------------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8', '.mp4': 'video/mp4', '.webp': 'image/webp' };

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (config.https.enabled) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

const COMPRESSIBLE = /^(text\/|application\/json|image\/svg\+xml|application\/manifest\+json)/;
const acceptsGzip = req => /\bgzip\b/.test(String(req && req.headers && req.headers['accept-encoding'] || ''));
function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  let data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra };
  // Compress larger text/JSON responses: lists and the app script shrink to a fraction of their size.
  if (data.length >= 1024 && COMPRESSIBLE.test(type) && acceptsGzip(res.req) && !headers['Content-Encoding']) {
    data = zlib.gzipSync(data, { level: 4 });
    headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
  }
  headers['Content-Length'] = Buffer.byteLength(data);
  res.writeHead(status, headers);
  res.end(data);
}

// Stream a file; a read error after the headers are sent must close the response, not crash the server.
function streamFile(res, file) {
  pipeline(fs.createReadStream(file), res, err => {
    if (err && !res.writableEnded) { console.error('[stream]', err.message); res.destroy(); }
  });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Upload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function jsonBody(req) {
  const buf = await readBody(req, 5 * 1024 * 1024);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

function clientIp(req) {
  if (config.trustProxy && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim();
  return req.socket.remoteAddress;
}

function cookie(name, value, maxAgeSec) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${config.https.enabled || config.trustProxy ? '; Secure' : ''}; Max-Age=${maxAgeSec}`;
}

const isManager = u => ['admin', 'supervisor'].includes(u.role);
// Malformed percent-encoding in a URL is a client error, not a server fault.
function decodeParam(value) {
  try { return decodeURIComponent(value); } catch { throw new HttpError(400, 'Malformed URL encoding'); }
}
function need(cond, msg = 'Not permitted') { if (!cond) throw new HttpError(403, msg); }

// Simple in-memory rate limiter for login and the public portal.
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = buckets.get(key) || { n: 0, reset: now + windowMs };
  if (now > b.reset) { b.n = 0; b.reset = now + windowMs; }
  b.n++; buckets.set(key, b);
  if (b.n > max) throw new HttpError(429, 'Too many requests. Please wait and try again.');
}

// ---------------- metadata for the web client ----------------
// System-wide stop: an administrator writes a reason; everyone except administrators is refused until it is resumed.
function systemStop() {
  const reason = dbm.getSetting(db, 'system_stop_reason', '');
  return reason ? { reason, since: dbm.getSetting(db, 'system_stop_at', ''), by: dbm.getSetting(db, 'system_stop_by', '') } : null;
}
const STOP_EXEMPT = new Set(['/api/auth/logout', '/api/meta', '/api/system/state']);
// Fleet token: lets the central multi-hospital panel read, stop and resume THIS installation only.
const FLEET_PATHS = new Set(['/api/system/fleet-status', '/api/system/stop', '/api/system/resume']);
const FLEET_USER = { id: 0, username: 'fleet-panel', full_name: 'Central fleet panel', role: 'admin', active: 1 };
function fleetTokenValid(token) {
  const hash = dbm.getSetting(db, 'fleet_token_hash', '');
  if (!hash || !token) return false;
  const got = crypto.createHash('sha256').update(String(token)).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(hash));
}
function meta(user) {
  const ents = {};
  for (const [name, e] of Object.entries(entities)) {
    if (!auth.can(user, e, 'read')) continue;
    ents[name] = {
      name, label: e.label, plural: e.plural, group: e.group, note: e.note, fields: e.fields, children: e.children,
      canWrite: auth.can(user, e, 'write') && !e.readonlyApi, canDelete: auth.can(user, e, 'delete'),
      views: Object.entries(crud.VIEWS[name] || {}).map(([k, v]) => ({ key: k, label: v.label })),
    };
  }
  const lookups = {};
  for (const r of db.prepare('SELECT list, value FROM lookups ORDER BY list, sort, value').all()) (lookups[r.list] = lookups[r.list] || []).push(r.value);
  return {
    version: VERSION, org_name: dbm.getSetting(db, 'org_name', 'Libre CMMS'), roles: ROLES, entities: ents, lookups, system_stop: systemStop(),
    labels: {
      code: dbm.getSetting(db, 'label_code', 'qr'), qr_content: dbm.getSetting(db, 'label_qr_content', 'url'),
      size: dbm.getSetting(db, 'label_size', 'standard'), public_url: dbm.getSetting(db, 'public_url', ''), printer_station: dbm.getSetting(db, 'label_printer_station', 'MediCore Hospital Print Station'), material_spec: dbm.getSetting(db, 'label_material_spec', 'Industrial PET/polyester + permanent acrylic adhesive + resin thermal-transfer ribbon'),
    },
    reports: Object.entries(reports.REPORTS).map(([k, r]) => ({ key: k, title: r.title, filters: r.filters })),
  };
}

// ---------------- CSV import ----------------
function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = ''; if (row.some(v => v !== '')) rows.push(row); row = [];
    } else field += c;
  }
  row.push(field); if (row.some(v => v !== '')) rows.push(row);
  return rows;
}

function importCsv(ctx, ename, text) {
  const e = entities[ename];
  need(e && isManager(ctx.user) && !e.readonlyApi, 'Supervisor role required for imports');
  const rows = parseCsv(text);
  if (rows.length < 2) throw new HttpError(400, 'CSV needs a header row and at least one data row.');
  const header = rows[0].map(h => h.trim());
  const norm = s => String(s).trim().toLowerCase();
  const map = header.map(h => e.columns.find(f => f.name === h || norm(f.label) === norm(h) || (f.aliases || []).some(a => norm(a) === norm(h))));
  const result = { created: 0, updated: 0, errors: [], duplicates: 0 };
  const uniqueField = e.columns.find(f => f.unique);
  for (let i = 1; i < rows.length; i++) {
    const obj = {};
    rows[i].forEach((v, j) => {
      const f = map[j]; if (!f || v === '') return;
      if (f.type === 'ref') {
        // Accept an id or the referenced record's display text.
        if (/^\d+$/.test(v)) { obj[f.name] = v; return; }
        const te = entities[f.ref]; const disp = [].concat(te.display)[0];
        let hit = db.prepare(`SELECT id FROM "${f.ref}" WHERE "${disp}" = ? COLLATE NOCASE`).get(v.trim());
        if (!hit && f.ref === 'models' && v.includes('|')) {
          const [mf, md] = v.split('|').map(s => s.trim());
          hit = db.prepare('SELECT id FROM models WHERE manufacturer = ? COLLATE NOCASE AND model = ? COLLATE NOCASE').get(mf, md);
          if (!hit) hit = { id: crud.create(ctx, 'models', { manufacturer: mf, model: md }).id };
        }
        if (!hit) throw Object.assign(new Error(), { rowError: `${f.label} "${v}" not found` });
        obj[f.name] = hit.id;
      } else obj[f.name] = v;
    });
    try {
      const existing = uniqueField && obj[uniqueField.name] ? db.prepare(`SELECT id FROM "${ename}" WHERE "${uniqueField.name}" = ?`).get(obj[uniqueField.name]) : null;
      if (existing) {
        crud.update(ctx, ename, existing.id, obj); result.updated++;
      } else {
        if (ename === 'assets' && obj.serial_number && obj.model_id) {
          const dup = db.prepare('SELECT asset_tag FROM assets WHERE serial_number = ? AND model_id = ?').get(obj.serial_number, obj.model_id);
          if (dup) { result.duplicates++; result.errors.push(`Row ${i + 1}: possible duplicate of ${dup.asset_tag} (same model & serial) - skipped`); continue; }
        }
        crud.create(ctx, ename, obj); result.created++;
      }
    } catch (err) {
      result.errors.push(`Row ${i + 1}: ${err.rowError || err.message}`);
    }
  }
  crud.audit(ctx, 'import', ename, null, `CSV import: ${result.created} created, ${result.updated} updated, ${result.errors.length} errors`);
  return result;
}

// ---------------- router ----------------
const routes = [];
function route(method, pattern, handler, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, opts });
}

// Public (no login)
route('GET', '/api/health', () => {
  try { db.prepare('SELECT 1').get(); } catch { throw new HttpError(503, 'Database unavailable'); }
  return { ok: true, version: VERSION };
}, { public: true });
route('GET', '/api/setup/status', () => ({
  needsSetup: db.prepare('SELECT COUNT(*) n FROM users').get().n === 0,
  org_name: dbm.getSetting(db, 'org_name', 'Libre CMMS'), version: VERSION,
  password_reset: passwordReset.available(db),
}), { public: true });
route('POST', '/api/setup', async (ctx) => {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n) throw new HttpError(409, 'Setup already completed');
  const b = await jsonBody(ctx.req);
  const problem = auth.passwordProblem(b.password);
  if (problem) throw new HttpError(400, problem);
  if (!b.username || !b.full_name) throw new HttpError(400, 'Username and full name are required');
  if (!mailer.validEmail(b.email)) throw new HttpError(400, 'A valid email address is required for the administrator.');
  const hash = auth.hashPassword(b.password);
  dbm.tx(db, () => {
    if (b.org_name) dbm.setSetting(db, 'org_name', String(b.org_name).slice(0, 120));
    const sctx = { db, user: null, ip: ctx.ip, internal: true };
    // The first setup account is the explicitly bootstrapped system administrator.
    const u = crud.create(sctx, 'users', { username: b.username, full_name: b.full_name, email: b.email || null, role: 'admin', active: 1 });
    db.prepare('UPDATE users SET password_hash = ?, facility_scope_all = 1 WHERE id = ?').run(hash, u.id);
    // Reload the full row so setup-time background seeding sees the explicit global scope.
    const bootstrapAdmin = db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
    if (b.sample_data) require('./sample-data').load(db, bootstrapAdmin);
  });
  return { ok: true };
}, { public: true });

route('POST', '/api/auth/login', async (ctx) => {
  rateLimit('login:' + ctx.ip, 20, 15 * 60e3);
  const b = await jsonBody(ctx.req);
  const u = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(String(b.username || '').trim());
  const fail = () => { throw new HttpError(401, 'Invalid username or password'); };
  if (!u || !u.active) fail();
  if (u.locked_until && u.locked_until > new Date().toISOString()) throw new HttpError(423, 'Account temporarily locked after failed attempts. Try again in 15 minutes.');
  if (!auth.verifyPassword(String(b.password || ''), u.password_hash)) {
    const n = (u.failed_logins || 0) + 1;
    db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(n >= 5 ? 0 : n, n >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null, u.id);
    crud.audit({ db, user: { id: u.id, username: u.username }, ip: ctx.ip }, 'login-failed', 'users', u.id, 'Failed login');
    fail();
  }
  if (u.role !== 'admin' && systemStop()) throw new HttpError(503, `System stopped / النظام متوقف: ${systemStop().reason}`);
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL, last_login = ? WHERE id = ?').run(new Date().toISOString(), u.id);
  const token = auth.createSession(db, u.id, config.sessionHours, ctx.ip, ctx.req.headers['user-agent']);
  crud.audit({ db, user: { id: u.id, username: u.username }, ip: ctx.ip }, 'login', 'users', u.id, 'Signed in');
  ctx.setCookie = cookie('libre_session', token, config.sessionHours * 3600);
  return { ok: true, must_change_password: !!u.must_change_password };
}, { public: true });

// Forgot password (no login). Same answer whether or not the account exists.
route('POST', '/api/auth/forgot', async (ctx) => {
  rateLimit('forgot:' + ctx.ip, 5, 15 * 60e3);
  return passwordReset.request(ctx, await jsonBody(ctx.req));
}, { public: true });
route('POST', '/api/auth/reset/check', async (ctx) => {
  rateLimit('reset:' + ctx.ip, 30, 15 * 60e3);
  return passwordReset.check(ctx, await jsonBody(ctx.req));
}, { public: true });
route('POST', '/api/auth/reset', async (ctx) => {
  rateLimit('reset:' + ctx.ip, 30, 15 * 60e3);
  return passwordReset.reset(ctx, await jsonBody(ctx.req));
}, { public: true });

route('GET', '/api/public/info', () => ({
  org_name: dbm.getSetting(db, 'org_name', 'Libre CMMS'), portal_enabled: dbm.getSetting(db, 'portal_enabled', '1') === '1',
  portal_message: dbm.getSetting(db, 'portal_message', ''),
  departments: db.prepare("SELECT d.id, d.name, f.name facility FROM departments d LEFT JOIN facilities f ON f.id = d.facility_id ORDER BY f.name, d.name").all(),
}), { public: true });
route('GET', '/api/public/asset/:tag', (ctx, p) => {
  rateLimit('portal:' + ctx.ip, 120, 60e3);
  const a = logic.findAssetByText(db, decodeParam(p.tag));
  if (!a) throw new HttpError(404, 'Equipment not found');
  const m = a.model_id ? crud.getRaw(db, 'models', a.model_id) : null;
  return { asset_tag: a.asset_tag, description: a.description || (m ? `${m.manufacturer} ${m.model}` : ''), department_id: a.department_id, room: a.room };
}, { public: true });
route('POST', '/api/public/requests', async (ctx) => {
  rateLimit('portal:' + ctx.ip, 10, 10 * 60e3);
  return logic.publicSubmit(ctx, await jsonBody(ctx.req));
}, { public: true });
route('GET', '/api/public/requests/:num', (ctx, p) => {
  rateLimit('portal:' + ctx.ip, 120, 60e3);
  return logic.publicStatus(db, decodeParam(p.num), ctx.query.token);
}, { public: true });
route('POST', '/api/public/requests/:num/feedback', async (ctx, p) => {
  rateLimit('portal:' + ctx.ip, 10, 10 * 60e3);
  return logic.publicFeedback(ctx, decodeParam(p.num), ctx.query.token, await jsonBody(ctx.req));
}, { public: true });

// Authenticated
route('POST', '/api/auth/logout', (ctx) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(ctx.token);
  ctx.setCookie = cookie('libre_session', '', 0);
  return { ok: true };
}, { allowPasswordChange: true });
route('GET', '/api/auth/me', ctx => ({ user: ctx.user }), { allowPasswordChange: true });
route('POST', '/api/auth/password', async (ctx) => {
  const b = await jsonBody(ctx.req);
  const u = crud.getRaw(db, 'users', ctx.user.id);
  if (!auth.verifyPassword(String(b.current || ''), u.password_hash)) throw new HttpError(400, 'Current password is incorrect');
  const problem = auth.passwordProblem(b.password);
  if (problem) throw new HttpError(400, problem);
  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(auth.hashPassword(b.password), u.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(u.id, ctx.token);
  crud.audit(ctx, 'password-change', 'users', u.id, 'Password changed');
  return { ok: true };
}, { allowPasswordChange: true });
route('POST', '/api/users/:id/password', async (ctx, p) => {
  need(ctx.user.role === 'admin');
  const b = await jsonBody(ctx.req);
  const problem = auth.passwordProblem(b.password);
  if (problem) throw new HttpError(400, problem);
  const id = Number(p.id);
  crud.get(ctx, 'users', id); // facility authorization before changing another account's credentials
  if (!crud.getRaw(db, 'users', id)) throw new HttpError(404, 'User not found');
  db.prepare('UPDATE users SET password_hash = ?, must_change_password = ?, failed_logins = 0, locked_until = NULL WHERE id = ?').run(auth.hashPassword(b.password), id === ctx.user.id ? 0 : 1, id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(id, ctx.token);
  crud.audit(ctx, 'password-reset', 'users', id, 'Password set by administrator');
  return { ok: true };
});

route('GET', '/api/meta', ctx => meta(ctx.user));
route('GET', '/api/dashboard', ctx => reports.dashboard(db, ctx.user));
route('GET', '/api/search', (ctx) => {
  const q = String(ctx.query.q || '').trim();
  if (!q) return { results: [] };
  const out = [];
  for (const en of ['assets', 'work_orders', 'models', 'documents', 'parts', 'service_requests', 'recalls', 'vendors']) {
    if (!auth.can(ctx.user, entities[en], 'read')) continue;
    const r = crud.list(ctx, en, { q, limit: 8 });
    for (const row of r.rows) out.push({ entity: en, label: entities[en].label, id: row.id, text: row._label });
  }
  return { results: out };
});
route('GET', '/api/lookup/asset', (ctx) => {
  const a = logic.findAssetByText(db, ctx.query.code);
  if (!a) throw new HttpError(404, 'No asset matches that code');
  crud.get(ctx, 'assets', a.id);
  return { id: a.id };
});

// QR asset-label requests and the shared hospital print station.
function labelRequestVisible(ctx, row) {
  if (!row || !dataScope.canAccessFacility(ctx, row.facility_id)) return false;
  if (ctx.user.role === 'technician'
      && Number(row.requested_by_id) !== Number(ctx.user.id)) return false;

  let assetIds;
  try { assetIds = JSON.parse(row.asset_ids_json || '[]'); } catch { return false; }
  if (!assetIds.length) return false;

  // A request can outlive an asset transfer. Re-check each current asset
  // before exposing tags, previewing labels or changing the request state.
  for (const assetId of assetIds) {
    const asset = db.prepare('SELECT facility_id FROM assets WHERE id = ?').get(Number(assetId));
    if (!asset || Number(asset.facility_id) !== Number(row.facility_id)
        || !dataScope.canAccessAsset(ctx, assetId)) return false;
  }
  return true;
}

route('GET', '/api/label-requests', (ctx) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role));
  const global = dataScope.globalFacilityAdmin(ctx.user);
  const where = global ? '' : 'WHERE facility_id = ?';
  const params = global ? [] : [Number(ctx.user.facility_id) || 0];
  const rows = db.prepare(
    `SELECT * FROM label_print_requests ${where}
      ORDER BY CASE status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 WHEN 'Printing' THEN 2 ELSE 3 END,
      id DESC LIMIT 300`
  ).all(...params).filter(row => labelRequestVisible(ctx, row));
  return { rows: rows.map(row => {
    const asset_ids = JSON.parse(row.asset_ids_json);
    const tags = asset_ids.length
      ? db.prepare(`SELECT asset_tag FROM assets WHERE id IN (${asset_ids.map(() => '?').join(',')}) ORDER BY asset_tag`).all(...asset_ids).map(a => a.asset_tag)
      : [];
    return { ...row, asset_ids, asset_tags: tags };
  }) };
});
route('GET', '/api/label-requests/:id/preview', (ctx, p) => {
  need(['admin', 'supervisor'].includes(ctx.user.role), 'Only an administrator or supervisor can open the hospital print preview');
  const id = Number(p.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, 'Invalid print request ID');
  const row = db.prepare('SELECT * FROM label_print_requests WHERE id = ?').get(id);
  if (!row || !labelRequestVisible(ctx, row)) throw new HttpError(404, 'Print request not found');
  if (!['Printing', 'Printed'].includes(row.status)) {
    throw new HttpError(409, 'The request must be approved and started at the hospital print station before previewing labels.');
  }
  return { id, asset_ids: JSON.parse(row.asset_ids_json), quantity: row.quantity, station_name: row.station_name };
});
route('POST', '/api/label-requests', async (ctx) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role), 'Only clinical engineering staff can request equipment labels');
  const b = await jsonBody(ctx.req);
  const ids = [...new Set((Array.isArray(b.asset_ids) ? b.asset_ids : []).map(Number).filter(Number.isSafeInteger))];
  if (!ids.length || ids.length > 1000) throw new HttpError(400, 'Select between 1 and 1000 equipment records.');
  const quantity = Number(b.quantity || 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new HttpError(400, 'Copies per asset must be between 1 and 100.');
  const priority = ['Normal', 'High', 'Urgent'].includes(b.priority) ? b.priority : 'Normal';
  const assets = ids.map(id => crud.get(ctx, 'assets', id));
  const facilities = [...new Set(assets.map(asset => Number(asset.facility_id)).filter(n => n > 0))];
  if (facilities.length !== 1 || assets.some(asset => !asset.facility_id || Number(asset.facility_id) !== facilities[0])) {
    throw new HttpError(400, 'A single print request can contain assets from one facility only.');
  }
  const facilityId = facilities[0];
  if (!dataScope.canAccessFacility(ctx, facilityId)) throw new HttpError(403, 'The selected equipment is outside your facility.');
  const departments = new Set();
  for (const asset of assets) {
    for (const departmentId of [asset.department_id, asset.current_department_id]) {
      if (departmentId != null && dataScope.canAccessDepartment(ctx, departmentId)) departments.add(Number(departmentId));
    }
  }
  const departmentIds = [...departments];
  const departmentNames = departmentIds.length
    ? db.prepare(`SELECT name FROM departments WHERE id IN (${departmentIds.map(() => '?').join(',')}) ORDER BY name`).all(...departmentIds).map(row => row.name)
    : [];
  const now = new Date().toISOString();
  const name = String(ctx.user.full_name || ctx.user.username).slice(0, 160);
  const stationName = String(dbm.getSetting(db, 'label_printer_station', 'MediCore Hospital Print Station')).slice(0, 120);
  const materialSpec = String(dbm.getSetting(db, 'label_material_spec', 'Industrial PET/polyester + permanent acrylic adhesive + resin thermal-transfer ribbon')).slice(0, 500);
  const result = db.prepare(`INSERT INTO label_print_requests
    (facility_id, department_ids_json, asset_ids_json, asset_count, quantity, priority, requested_by_id, requested_by_name, requested_by_username, department_summary, station_name, label_material, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      facilityId, JSON.stringify(departmentIds), JSON.stringify(ids), ids.length, quantity, priority,
      ctx.user.id, name, ctx.user.username, departmentNames.join(', '), stationName, materialSpec, now, now);
  const id = Number(result.lastInsertRowid);
  crud.audit(ctx, 'label-print-request', 'assets', ids[0], `QR label print request #${id}: ${ids.length} asset(s), ${quantity} copy/copies each`, {
    request_id: id, asset_ids: ids, facility_id: facilityId, department_ids: departmentIds, quantity, priority, requester: name,
  });
  return { id, status: 'Pending', requested_by_name: name, asset_count: ids.length, facility_id: facilityId };
});
route('POST', '/api/label-requests/:id/action', async (ctx, p) => {
  need(['admin', 'supervisor'].includes(ctx.user.role), 'Only an administrator or supervisor can manage the hospital print queue');
  const id = Number(p.id);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, 'Invalid print request ID');
  const row = db.prepare('SELECT * FROM label_print_requests WHERE id = ?').get(id);
  if (!row || !labelRequestVisible(ctx, row)) throw new HttpError(404, 'Print request not found');
  const b = await jsonBody(ctx.req);
  const action = String(b.action || '');
  const now = new Date().toISOString();
  if (action === 'approve' && row.status === 'Pending') {
    const changed = db.prepare("UPDATE label_print_requests SET status='Approved', approved_by_id=?, approved_by_name=?, updated_at=? WHERE id=? AND status='Pending'")
      .run(ctx.user.id, ctx.user.full_name || ctx.user.username, now, id);
    if (!changed.changes) throw new HttpError(409, 'The print request was already changed by another user. Refresh the queue and try again.');
  } else if (action === 'reject' && row.status === 'Pending') {
    const changed = db.prepare("UPDATE label_print_requests SET status='Rejected', approved_by_id=?, approved_by_name=?, updated_at=? WHERE id=? AND status='Pending'")
      .run(ctx.user.id, ctx.user.full_name || ctx.user.username, now, id);
    if (!changed.changes) throw new HttpError(409, 'The print request was already changed by another user. Refresh the queue and try again.');
  } else if (action === 'start' && row.status === 'Approved') {
    const changed = db.prepare("UPDATE label_print_requests SET status='Printing', station_name=?, updated_at=? WHERE id=? AND status='Approved'")
      .run(String(b.station_name || 'MediCore Hospital Print Station').slice(0, 120), now, id);
    if (!changed.changes) throw new HttpError(409, 'The print request was already changed by another user. Refresh the queue and try again.');
  } else if (action === 'printed' && ['Printing', 'Printed'].includes(row.status)) {
    const changed = db.prepare("UPDATE label_print_requests SET status='Printed', printed_by_id=?, printed_by_name=?, printed_at=?, reprint_count=reprint_count+?, updated_at=? WHERE id=? AND status=?")
      .run(ctx.user.id, ctx.user.full_name || ctx.user.username, now, row.status === 'Printed' ? 1 : 0, now, id, row.status);
    if (!changed.changes) throw new HttpError(409, 'The print request was already changed by another user. Refresh the queue and try again.');
  } else {
    throw new HttpError(409, 'This action is not valid for the current print-request status.');
  }
  crud.audit(ctx, 'label-print-' + action, 'assets', JSON.parse(row.asset_ids_json)[0], `Label request #${id}: ${action}`, {
    request_id: id, requester: row.requested_by_name, facility_id: row.facility_id, asset_ids: JSON.parse(row.asset_ids_json),
  });
  return { ok: true, id, action };
});

// Generic entity CRUD
route('GET', '/api/e/:entity', (ctx, p) => {
  const r = crud.list(ctx, p.entity, ctx.query);
  if (ctx.query.format === 'csv') {
    const e = entities[p.entity];
    const columns = [{ key: 'id', label: 'ID' }, ...e.columns.map(f => ({ key: f.name, label: f.label, type: f.type }))];
    const rows = r.rows.map(row => { const o = { ...row }; for (const f of e.columns) if (f.type === 'ref' && row._labels?.[f.name]) o[f.name] = row._labels[f.name]; return o; });
    return { __raw: reports.toCsv(columns, rows), type: 'text/csv; charset=utf-8', filename: `${p.entity}-${crud.today()}.csv` };
  }
  return r;
});
route('GET', '/api/e/:entity/:id', (ctx, p) => {
  const row = crud.get(ctx, p.entity, Number(p.id));
  const extra = {};
  if (p.entity === 'assets') extra.coverage = logic.coverage(db, row.id);
  if (p.entity === 'work_orders' && row.asset_id) extra.coverage = logic.coverage(db, row.asset_id);
  return { row, ...extra };
});
route('POST', '/api/e/:entity', async (ctx, p) => {
  const b = await jsonBody(ctx.req);
  return { row: dbm.tx(db, () => crud.create(ctx, p.entity, b)) };
});
route('PUT', '/api/e/:entity/:id', async (ctx, p) => {
  const b = await jsonBody(ctx.req);
  return { row: dbm.tx(db, () => crud.update(ctx, p.entity, Number(p.id), b)) };
});
route('DELETE', '/api/e/:entity/:id', (ctx, p) => { dbm.tx(db, () => crud.remove(ctx, p.entity, Number(p.id))); return { ok: true }; });
route('POST', '/api/import/:entity', async (ctx, p) => {
  const buf = await readBody(ctx.req, 20 * 1024 * 1024);
  return dbm.tx(db, () => importCsv(ctx, p.entity, buf.toString('utf8')));
});

// Workflows
// Email: Unable To Locate reports to department managers, PM progress reports
// WhatsApp Cloud API webhook (Meta cannot send the x-libre header; authenticity is
// proven by the HMAC signature over the raw body instead).
route('GET', '/api/whatsapp/webhook', (ctx) => {
  rateLimit('wa:' + ctx.ip, 60, 60e3);
  return { __text: whatsapp.verifyChallenge(ctx.query, whatsapp.config().verifyToken) };
}, { public: true, webhook: true });
route('POST', '/api/whatsapp/webhook', async (ctx) => {
  rateLimit('wa:' + ctx.ip, 600, 60e3);
  const raw = await readBody(ctx.req, 1024 * 1024);
  const results = await whatsapp.handleDelivery({ db, rawBody: raw, signature: ctx.req.headers['x-hub-signature-256'], ip: ctx.ip });
  return { ok: true, processed: results.length };
}, { public: true, webhook: true });
route('POST', '/api/assistant/chat', async (ctx) => assistantChat.chat(ctx, await jsonBody(ctx.req)));
route('POST', '/api/assistant/execute', async (ctx) => assistantChat.execute(ctx, await jsonBody(ctx.req)));
route('GET', '/api/admin/console', (ctx) => {
  need(ctx.user.role === 'admin', 'Administrator role required');
  return adminConsole.snapshot({ db, dataDir: config.dataDir, backupDir: config.backup.dir, startedAt: STARTED_AT, version: VERSION });
});
route('GET', '/api/founder/overview', (ctx) => founder.overview(ctx));
route('GET', '/api/founder/improvements', (ctx) => founder.improvements(ctx));
route('POST', '/api/founder/improvements/:id', async (ctx, p) => founder.decide(ctx, decodeParam(p.id), (await jsonBody(ctx.req)).status));
route('GET', '/api/founder/plan.md', (ctx) => ({ markdown: founder.planMarkdown(ctx) }));
route('GET', '/api/whatsapp/status', (ctx) => { need(ctx.user.role === 'admin', 'Administrator role required'); return whatsapp.status(); });
route('POST', '/api/whatsapp/digest', async (ctx) => {
  need(ctx.user.role === 'admin', 'Administrator role required');
  return whatsapp.sendDigest({ db, source: 'user:' + ctx.user.username });
});

const pdfResult = (r) => ({ __raw: r.buf, type: 'application/pdf', filename: r.name });
route('GET', '/api/utl/open', (ctx) => emailReports.utlList(ctx, ctx.query));
route('GET', '/api/utl/report.pdf', (ctx) => pdfResult(emailReports.utlPdfDownload(ctx, ctx.query)));
route('POST', '/api/utl/email/preview', async (ctx) => emailReports.utlPreview(ctx, await jsonBody(ctx.req)));
route('POST', '/api/utl/email', async (ctx) => emailReports.utlSend(ctx, await jsonBody(ctx.req)));
route('GET', '/api/pm/progress', (ctx) => { const r = emailReports.pmPdfDownload(ctx, ctx.query); return r.data; });
route('GET', '/api/pm/progress.pdf', (ctx) => pdfResult(emailReports.pmPdfDownload(ctx, ctx.query)));
route('POST', '/api/pm/progress/email', async (ctx) => emailReports.pmSend(ctx, await jsonBody(ctx.req)));
route('POST', '/api/email/test', async (ctx) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const b = await jsonBody(ctx.req);
  const to = b.to || crud.getRaw(db, 'users', ctx.user.id)?.email;
  try {
    await mailer.send(db, { to, subject: `Libre CMMS test email from ${dbm.getSetting(db, 'org_name', 'Libre CMMS')}`, text: 'Email from Libre CMMS is working.',
      html: '<p>Email from <strong>Libre CMMS</strong> is working.</p>' }, { kind: 'Test', sent_by: ctx.user.username });
  } catch (e) { throw new HttpError(502, e.message); }
  return { ok: true, to };
});
// PM Planner (load balancing)
const notRequester = ctx => need(ctx.user.role !== 'requester');
route('GET', '/api/pm/forecast', (ctx) => { notRequester(ctx); return pmPlanner.forecast(ctx, ctx.query); });
route('GET', '/api/pm/plan', (ctx) => { notRequester(ctx); return pmPlanner.list(ctx, ctx.query); });
route('GET', '/api/pm/unscheduled', (ctx) => { notRequester(ctx); return pmPlanner.unscheduled(ctx, ctx.query); });
route('POST', '/api/pm/reschedule', async (ctx) => pmPlanner.reschedule(ctx, await jsonBody(ctx.req)));
route('POST', '/api/pm/schedule-assets', async (ctx) => pmPlanner.scheduleAssets(ctx, await jsonBody(ctx.req)));
// Device Lookup (FDA GUDID / classification / recalls + Libre reference table)
const blockRequester = ctx => need(!['requester'].includes(ctx.user.role));
route('GET', '/api/device-lookup', async (ctx) => { blockRequester(ctx); return deviceLookup.lookup(ctx, ctx.query); });
route('GET', '/api/device-lookup/recalls', async (ctx) => { blockRequester(ctx); return deviceLookup.recalls(ctx, ctx.query); });
route('POST', '/api/device-lookup/apply', async (ctx) => deviceLookup.apply(ctx, await jsonBody(ctx.req)));
route('POST', '/api/device-lookup/recall', async (ctx) => deviceLookup.importRecall(ctx, await jsonBody(ctx.req)));
// Inventory Mode
// MediCore CMMS - Daily Biomedical Rounds (distinct from physical inventory).
route('GET', '/api/medicore/alerts', (ctx) => medicoreAlerts.list(ctx));
route('GET', '/api/medicore/reports/rounds', (ctx) => medicoreReports.list(ctx, ctx.query));
route('GET', '/api/medicore/ai/status', (ctx) => medicoreAiAssistant.status(ctx));
route('GET', '/api/medicore/ai/domains', (ctx) => medicoreAiAssistant.domains(ctx));
route('GET', '/api/medicore/ai/knowledge-sources', (ctx) => medicoreAiKnowledge.list(ctx, ctx.query));
route('POST', '/api/medicore/ai/knowledge-sources', async (ctx) =>
  medicoreAiKnowledge.submit(ctx, await jsonBody(ctx.req)));
route('POST', '/api/medicore/ai/knowledge-sources/:id/chunks', async (ctx, p) =>
  medicoreAiKnowledge.ingestChunks(ctx, Number(p.id), await jsonBody(ctx.req)));
route('POST', '/api/medicore/ai/knowledge-search', async (ctx) => {
  const body = await jsonBody(ctx.req);
  return medicoreAiKnowledge.retrieve(ctx, body.question);
});
route('POST', '/api/medicore/ai/knowledge-sources/:id/review', async (ctx, p) =>
  medicoreAiKnowledge.review(ctx, Number(p.id), await jsonBody(ctx.req)));
route('POST', '/api/medicore/ai/ask', async (ctx) =>
  medicoreAiAssistant.ask(ctx, await jsonBody(ctx.req), medicoreEngineeringReview));
route('GET', '/api/medicore/engineering-review/decisions', (ctx) => medicoreEngineeringReview.listDecisions(ctx, ctx.query));
route('POST', '/api/medicore/engineering-review/decisions', async (ctx) =>
  medicoreEngineeringReview.recordDecision(ctx, await jsonBody(ctx.req)));
route('GET', '/api/medicore/engineering-review', (ctx) => medicoreEngineeringReview.list(ctx, ctx.query));
route('GET', '/api/medicore/rounds', (ctx) => biomedicalRounds.list(ctx));
route('POST', '/api/medicore/rounds', async (ctx) => biomedicalRounds.start(ctx, await jsonBody(ctx.req)));
route('GET', '/api/medicore/rounds/:id', (ctx, p) => biomedicalRounds.get(ctx, Number(p.id)));
route('PUT', '/api/medicore/rounds/:id/items/:item', async (ctx, p) =>
  biomedicalRounds.updateItem(ctx, Number(p.id), Number(p.item), await jsonBody(ctx.req)));
route('POST', '/api/medicore/rounds/:id/complete', async (ctx, p) =>
  biomedicalRounds.complete(ctx, Number(p.id), await jsonBody(ctx.req)));

route('POST', '/api/inventories', async (ctx) => inventory.start(ctx, await jsonBody(ctx.req)));
route('GET', '/api/inventories/:id/session', (ctx, p) => inventory.session(ctx, Number(p.id)));
route('POST', '/api/inventories/:id/scan', async (ctx, p) => inventory.scan(ctx, Number(p.id), await jsonBody(ctx.req)));
route('POST', '/api/inventories/:id/scans/:scan/link', async (ctx, p) => inventory.linkScan(ctx, Number(p.id), Number(p.scan), await jsonBody(ctx.req)));
route('DELETE', '/api/inventories/:id/scans/:scan', (ctx, p) => inventory.removeScan(ctx, Number(p.id), Number(p.scan)));
route('POST', '/api/inventories/:id/complete', async (ctx, p) => ({ row: inventory.complete(ctx, Number(p.id), await jsonBody(ctx.req)) }));
route('POST', '/api/inventories/:id/cancel', (ctx, p) => ({ row: inventory.cancel(ctx, Number(p.id)) }));
route('GET', '/api/assets/:id/flags', (ctx, p) => {
  const a = crud.get(ctx, 'assets', Number(p.id));
  return { flags: inventory.assetFlags(db, crud.getRaw(db, 'assets', a.id), null) };
});
route('POST', '/api/assets/:id/utl', async (ctx, p) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role));
  crud.get(ctx, 'assets', Number(p.id));
  const b = await jsonBody(ctx.req);
  if (!String(b.notes || '').trim()) throw new HttpError(400, 'Describe where you searched (required).');
  dbm.tx(db, () => logic.markUtl(ctx, Number(p.id), { source: 'Manual', notes: b.notes }));
  return { row: crud.getRaw(db, 'assets', Number(p.id)) };
});
route('GET', '/api/assets/:id/stop-status', (ctx, p) => {
  crud.get(ctx, 'assets', Number(p.id));
  const open = db.prepare("SELECT id, reason, stopped_at, stopped_by, work_order_id FROM asset_stops WHERE asset_id = ? AND status = 'Stopped' ORDER BY id DESC LIMIT 1").get(Number(p.id));
  return { open: open || null };
});
route('GET', '/api/assets/:id/briefing', (ctx, p) => {
  crud.get(ctx, 'assets', Number(p.id));
  const lang = ctx.query.lang === 'en' ? 'en' : 'ar';
  const d = require('./lib/briefing').load(db, Number(p.id));
  const B = require('./lib/briefing');
  return { text: B.compose(d, lang), lang, health: B.health(d) };
});
route('POST', '/api/assets/:id/stop', async (ctx, p) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role));
  crud.get(ctx, 'assets', Number(p.id));
  const b = await jsonBody(ctx.req);
  const out = dbm.tx(db, () => logic.stopAsset(ctx, Number(p.id), b.reason, { createWorkOrder: b.create_work_order === true }));
  return { row: crud.getRaw(db, 'assets', Number(p.id)), work_order_id: out?.work_order_id ?? null };
});
route('POST', '/api/assets/:id/restore', async (ctx, p) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role));
  crud.get(ctx, 'assets', Number(p.id));
  const b = await jsonBody(ctx.req);
  dbm.tx(db, () => logic.restoreAsset(ctx, Number(p.id), b.note));
  return { row: crud.getRaw(db, 'assets', Number(p.id)) };
});
route('POST', '/api/assets/:id/located', async (ctx, p) => {
  need(['admin', 'supervisor', 'technician'].includes(ctx.user.role));
  crud.get(ctx, 'assets', Number(p.id));
  const b = await jsonBody(ctx.req);
  dbm.tx(db, () => logic.resolveUtl(ctx, Number(p.id), `Located manually${b.notes ? ': ' + b.notes : ''}`));
  return { row: crud.getRaw(db, 'assets', Number(p.id)) };
});
route('POST', '/api/wo/bulk', async (ctx) => logic.bulkWorkOrders(ctx, await jsonBody(ctx.req)));
route('GET', '/api/workload', (ctx) => { need(ctx.user.role !== 'requester'); return logic.workload(ctx); });
route('GET', '/api/distinct/:entity/:field', (ctx, p) => {
  const e = entities[p.entity];
  if (!e || !auth.can(ctx.user, e, 'read')) throw new HttpError(404, 'Not found');
  const f = e.columns.find(c => c.name === p.field && ['text', 'select'].includes(c.type));
  if (!f) throw new HttpError(404, 'Not found');
  const scoped = dataScope.scopeSql(ctx.user, e);
  const where = [`"${f.name}" IS NOT NULL`, `"${f.name}" <> ''`];
  const params = [];
  if (scoped) { where.push(scoped.sql); params.push(...scoped.params); }
  return { values: db.prepare(`SELECT DISTINCT "${f.name}" v FROM "${e.name}" WHERE ${where.join(' AND ')} ORDER BY 1 LIMIT 500`).all(...params).map(r => r.v) };
});
route('POST', '/api/wo/:id/:action', async (ctx, p) => ({ row: logic.woAction(ctx, Number(p.id), p.action, await jsonBody(ctx.req)) }));
route('POST', '/api/pm/generate', (ctx) => { need(isManager(ctx.user)); return { created: logic.generatePMs(ctx) }; });
route('POST', '/api/pm/bulk', async (ctx) => ({ created: logic.bulkSchedule(ctx, await jsonBody(ctx.req)) }));
route('POST', '/api/pm/:id/defer', async (ctx, p) => ({ row: logic.approveDeferral(ctx, Number(p.id), await jsonBody(ctx.req)) }));
route('POST', '/api/procedures/:id/:action', (ctx, p) => ({ row: logic.procAction(ctx, Number(p.id), p.action) }));
route('POST', '/api/runs', async (ctx) => logic.startRun(ctx, await jsonBody(ctx.req)));
route('GET', '/api/runs/:id', (ctx, p) => logic.getRun(ctx, Number(p.id)));
route('PUT', '/api/runs/:id/results', async (ctx, p) => logic.recordResults(ctx, Number(p.id), (await jsonBody(ctx.req)).results));
route('POST', '/api/runs/:id/complete', async (ctx, p) => logic.completeRun(ctx, Number(p.id), await jsonBody(ctx.req)));
route('DELETE', '/api/runs/:id', (ctx, p) => { logic.discardRun(ctx, Number(p.id)); return { ok: true }; });
route('POST', '/api/recalls/:id/match', (ctx, p) => { need(['admin', 'supervisor', 'technician'].includes(ctx.user.role)); return logic.matchRecall(ctx, Number(p.id)); });
route('POST', '/api/recalls/:id/workorders', (ctx, p) => { need(['admin', 'supervisor', 'technician'].includes(ctx.user.role)); return { created: logic.recallWorkOrders(ctx, Number(p.id)) }; });
route('POST', '/api/requests/:id/convert', async (ctx, p) => {
  crud.get(ctx, 'service_requests', Number(p.id));
  return { row: logic.convertRequest(ctx, Number(p.id), await jsonBody(ctx.req)) };
});
route('POST', '/api/parts/:id/stock', async (ctx, p) => ({ row: logic.adjustStock(ctx, Number(p.id), await jsonBody(ctx.req)) }));
route('POST', '/api/po/:id/approve', async (ctx, p) => { crud.get(ctx, 'purchase_orders', Number(p.id)); return { row: logic.approvePo(ctx, Number(p.id), await jsonBody(ctx.req)) }; });
route('GET', '/api/po/:id/approval', (ctx, p) => { crud.get(ctx, 'purchase_orders', Number(p.id)); const po = crud.getRaw(db, 'purchase_orders', Number(p.id)); if (!po) throw new HttpError(404, 'PO not found'); return logic.poApproval(db, po); });
route('POST', '/api/po/:id/receive', (ctx, p) => { crud.get(ctx, 'purchase_orders', Number(p.id)); return { row: logic.receivePo(ctx, Number(p.id)) }; });

// Reports
route('GET', '/api/reports/:name', (ctx, p) => {
  need(ctx.user.role !== 'requester');
  const r = reports.runReport(db, p.name, ctx.query, ctx.user);
  if (!r) throw new HttpError(404, 'Unknown report');
  if (ctx.query.format === 'csv') return { __raw: reports.toCsv(r.columns, r.rows), type: 'text/csv; charset=utf-8', filename: `${p.name}-${crud.today()}.csv` };
  return r;
});

// Audit trail
route('GET', '/api/audit', (ctx) => {
  const q = ctx.query;
  const recordScoped = q.entity && q.entity_id;
  if (recordScoped) crud.get(ctx, q.entity, Number(q.entity_id)); // permission check on the record
  else need(dataScope.globalFacilityAdmin(ctx.user), 'Only a global administrator can view the unfiltered audit trail.');
  const w = []; const p = [];
  if (q.entity) { w.push('entity = ?'); p.push(q.entity); }
  if (q.entity_id) { w.push('entity_id = ?'); p.push(Number(q.entity_id)); }
  if (q.user) { w.push('user_name = ?'); p.push(q.user); }
  if (q.action) { w.push('action = ?'); p.push(q.action); }
  if (q.from) { w.push('ts >= ?'); p.push(q.from); }
  if (q.to) { w.push('ts <= ?'); p.push(q.to + 'T23:59:59'); }
  const limit = Math.max(1, Math.min(Number(q.limit) || 200, q.format === 'csv' ? 1e6 : 1000));
  const rows = db.prepare(`SELECT * FROM audit_log ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`).all(...p, limit);
  if (q.format === 'csv') {
    const cols = ['id', 'ts', 'user_name', 'action', 'entity', 'entity_id', 'summary', 'changes', 'ip'].map(k => ({ key: k, label: k }));
    return { __raw: reports.toCsv(cols, rows), type: 'text/csv; charset=utf-8', filename: `audit-${crud.today()}.csv` };
  }
  return { rows };
});

// Attachments
function attachmentPerm(ctx, ename, id, action) {
  const e = entities[ename];
  if (!e) throw new HttpError(404, 'Unknown entity');
  crud.get(ctx, ename, id); // read permission + existence
  if (action === 'write') need(['admin', 'supervisor', 'technician'].includes(ctx.user.role) || (ename === 'service_requests'));
}
route('GET', '/api/files', (ctx) => {
  attachmentPerm(ctx, ctx.query.entity, Number(ctx.query.id), 'read');
  return { rows: db.prepare('SELECT id, filename, mime, size, uploaded_by, created_at FROM attachments WHERE entity = ? AND entity_id = ? ORDER BY id').all(ctx.query.entity, Number(ctx.query.id)) };
});
route('POST', '/api/files', async (ctx) => {
  const ename = ctx.query.entity; const id = Number(ctx.query.id);
  attachmentPerm(ctx, ename, id, 'write');
  const name = path.basename(String(ctx.query.name || 'file')).replace(/[^\w.\- ()]/g, '_').slice(0, 150) || 'file';
  const buf = await readBody(ctx.req, config.maxUploadMB * 1024 * 1024);
  if (!buf.length) throw new HttpError(400, 'Empty file');
  const stored = `${crypto.randomUUID()}${path.extname(name).toLowerCase().replace(/[^.\w]/g, '')}`;
  fs.writeFileSync(path.join(config.uploadDir, stored), buf);
  const mime = MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';
  const r = db.prepare('INSERT INTO attachments (entity, entity_id, filename, stored_name, mime, size, uploaded_by, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(ename, id, name, stored, mime, buf.length, ctx.user.username, new Date().toISOString());
  crud.audit(ctx, 'attach', ename, id, `Attached ${name} (${buf.length} bytes)`, { sha256: crypto.createHash('sha256').update(buf).digest('hex') });
  return { id: Number(r.lastInsertRowid) };
});
route('GET', '/api/files/:id', (ctx, p) => {
  const a = db.prepare('SELECT * FROM attachments WHERE id = ?').get(Number(p.id));
  if (!a) throw new HttpError(404, 'File not found');
  attachmentPerm(ctx, a.entity, a.entity_id, 'read');
  const inline = /^(image\/|application\/pdf|video\/|text\/plain)/.test(a.mime);
  return { __file: path.join(config.uploadDir, a.stored_name), type: a.mime, filename: a.filename, inline };
});
route('DELETE', '/api/files/:id', (ctx, p) => {
  const a = db.prepare('SELECT * FROM attachments WHERE id = ?').get(Number(p.id));
  if (!a) throw new HttpError(404, 'File not found');
  attachmentPerm(ctx, a.entity, a.entity_id, 'read');
  need(isManager(ctx.user) || a.uploaded_by === ctx.user.username);
  db.prepare('DELETE FROM attachments WHERE id = ?').run(a.id);
  fs.rmSync(path.join(config.uploadDir, a.stored_name), { force: true });
  crud.audit(ctx, 'detach', a.entity, a.entity_id, `Removed attachment ${a.filename}`);
  return { ok: true };
});

// Notifications
route('GET', '/api/notifications', ctx => ({
  rows: db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(ctx.user.id),
  unread: db.prepare('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL').get(ctx.user.id).n,
}));
route('POST', '/api/notifications/read', (ctx) => {
  db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(new Date().toISOString(), ctx.user.id);
  return { ok: true };
});

// Administration
const SETTING_KEYS = ['org_name', 'portal_enabled', 'portal_message', 'sla_emergency_hours', 'sla_urgent_hours', 'sla_high_hours', 'public_url', 'label_code', 'label_qr_content', 'label_size', 'label_printer_station', 'label_material_spec', 'device_lookup_online',
  'smtp_host', 'smtp_port', 'smtp_security', 'smtp_user', 'smtp_from', 'smtp_from_name', 'smtp_reply_to', 'smtp_allow_self_signed',
  'email_utl_subject', 'email_utl_body', 'email_pm_subject', 'email_pm_body', 'pm_progress_auto', 'pm_progress_day', 'password_reset_enabled', 'po_approval_limit'];
route('GET', '/api/downtime', (ctx) => {
  need(ctx.user.role !== 'requester', 'Not available for requesters');
  const days = Math.min(730, Math.max(1, Number(ctx.query.days) || 90));
  return downtime.report(ctx, days, dataScope);
});
route('GET', '/api/system/state', () => ({ stop: systemStop() }), { public: true });
// Status for the central panel. Requires the fleet token (or an administrator session), unlike the public state.
route('GET', '/api/system/fleet-status', (ctx) => {
  need(ctx.user.role === 'admin', 'Administrator role required');
  return { stop: systemStop(), version: VERSION };
});
route('GET', '/api/system/fleet-token', (ctx) => {
  need(ctx.user.role === 'admin' && ctx.user.id !== 0, 'Administrator role required');
  return { configured: !!dbm.getSetting(db, 'fleet_token_hash', '') };
});
route('POST', '/api/system/fleet-token', (ctx) => {
  need(ctx.user.role === 'admin' && ctx.user.id !== 0, 'Administrator role required');
  const token = crypto.randomBytes(32).toString('base64url');
  dbm.setSetting(db, 'fleet_token_hash', crypto.createHash('sha256').update(token).digest('hex'));
  crud.audit(ctx, 'fleet-token', null, null, 'Central panel access token created (shown once)');
  return { token };
});
route('DELETE', '/api/system/fleet-token', (ctx) => {
  need(ctx.user.role === 'admin' && ctx.user.id !== 0, 'Administrator role required');
  dbm.setSetting(db, 'fleet_token_hash', '');
  crud.audit(ctx, 'fleet-token', null, null, 'Central panel access token revoked');
  return { ok: true };
});
route('POST', '/api/system/stop', async (ctx) => {
  need(ctx.user.role === 'admin', 'Administrator role required');
  const b = await jsonBody(ctx.req);
  const reason = String(b.reason || '').trim();
  if (reason.length < 3) throw new HttpError(400, 'Write the reason for stopping the system (at least 3 characters).');
  dbm.setSetting(db, 'system_stop_reason', reason.slice(0, 1000));
  dbm.setSetting(db, 'system_stop_at', new Date().toISOString());
  dbm.setSetting(db, 'system_stop_by', ctx.user.full_name || ctx.user.username);
  crud.audit(ctx, 'system-stop', null, null, `System stopped: ${reason}`);
  return { stop: systemStop() };
});
route('POST', '/api/system/resume', (ctx) => {
  need(ctx.user.role === 'admin', 'Administrator role required');
  const before = systemStop();
  dbm.setSetting(db, 'system_stop_reason', '');
  crud.audit(ctx, 'system-resume', null, null, `System resumed${before ? ' (was stopped: ' + before.reason + ')' : ''}`);
  return { stop: null };
});
route('GET', '/api/settings', (ctx) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const s = {}; for (const k of SETTING_KEYS) s[k] = dbm.getSetting(db, k, '') || emailReports.DEFAULT_TEMPLATES[k] || '';
  s.smtp_pass_set = !!dbm.getSetting(db, 'smtp_pass', ''); // the password itself is never sent to the browser
  if (!s.password_reset_enabled) s.password_reset_enabled = '1';
  s.password_reset_status = passwordReset.unavailableReason(db) || 'available';
  return { settings: s, defaults: emailReports.DEFAULT_TEMPLATES, lookups: db.prepare('SELECT * FROM lookups ORDER BY list, sort, value').all(),
    server: { version: VERSION, node: process.version, dataDir: config.dataDir, port: config.port, https: config.https.enabled, backupDir: config.backup.dir } };
});
route('PUT', '/api/settings', async (ctx) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const b = await jsonBody(ctx.req);
  for (const k of ['sla_emergency_hours', 'sla_urgent_hours', 'sla_high_hours']) {
    if (k in b && !(Number(b[k]) > 0)) throw new HttpError(400, 'Response times must be a positive number of hours.');
  }
  for (const k of SETTING_KEYS) if (k in b) dbm.setSetting(db, k, String(b[k] ?? '').slice(0, 5000));
  if (typeof b.smtp_pass === 'string' && b.smtp_pass !== '') dbm.setSetting(db, 'smtp_pass', b.smtp_pass);
  if (b.smtp_pass_clear) dbm.setSetting(db, 'smtp_pass', '');
  const logged = { ...b }; if ('smtp_pass' in logged) logged.smtp_pass = '(changed)';
  crud.audit(ctx, 'settings', null, null, 'Settings updated', logged);
  return { ok: true };
});
route('PUT', '/api/lookups/:list', async (ctx, p) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const b = await jsonBody(ctx.req);
  const values = [].concat(b.values || []).map(v => String(v).trim()).filter(Boolean);
  dbm.tx(db, () => {
    db.prepare('DELETE FROM lookups WHERE list = ?').run(p.list);
    const ins = db.prepare('INSERT INTO lookups (list, value, sort) VALUES (?,?,?)');
    values.forEach((v, i) => ins.run(p.list, v, i));
  });
  crud.audit(ctx, 'settings', null, null, `Lookup list ${p.list} updated`, { values });
  return { ok: true };
});
route('GET', '/api/backups', (ctx) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  fs.mkdirSync(config.backup.dir, { recursive: true });
  return { dir: config.backup.dir, rows: fs.readdirSync(config.backup.dir).filter(f => f.endsWith('.db')).sort().reverse()
    .map(f => ({ name: f, size: fs.statSync(path.join(config.backup.dir, f)).size })) };
});
route('POST', '/api/backups', (ctx) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const f = dbm.backup(db, config.backup.dir, config.backup.keep);
  crud.audit(ctx, 'backup', null, null, `Manual backup ${path.basename(f)}`);
  return { file: path.basename(f) };
});
route('GET', '/api/backups/:name', (ctx, p) => {
  need(dataScope.globalFacilityAdmin(ctx.user), 'Global administrator access required.');
  const name = path.basename(decodeParam(p.name));
  if (!/^libre-[\w-]+\.db$/.test(name)) throw new HttpError(400, 'Bad name');
  crud.audit(ctx, 'backup-download', null, null, `Downloaded backup ${name}`);
  return { __file: path.join(config.backup.dir, name), type: 'application/octet-stream', filename: name };
});

// ---------------- request handling ----------------
const PUBLIC_DIR = path.join(ROOT, 'public');

function serveStatic(req, res, pathname) {
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  if (pathname === '/portal' || pathname === '/request') pathname = '/portal.html';
  // Separate interfaces: platform manager, founder / system owner, and the phone app.
  if (pathname === '/admin' || pathname === '/admin/') pathname = '/admin.html';
  if (pathname === '/founder' || pathname === '/founder/') pathname = '/founder.html';
  if (pathname === '/m' || pathname === '/m/' || pathname === '/mobile') pathname = '/mobile.html';
  const file = path.normalize(path.join(PUBLIC_DIR, decodeParam(pathname)));
  if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return send(res, 404, 'Not found', 'text/plain');
  }
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const st = fs.statSync(file);
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
  // Always revalidate so upgrades take effect immediately; unchanged files return 304.
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ETag: etag };
  if (COMPRESSIBLE.test(type) && st.size >= 1024 && acceptsGzip(req)) {
    let gz = GZIP_CACHE.get(file);
    if (!gz || gz.etag !== etag) { gz = { etag, buf: zlib.gzipSync(fs.readFileSync(file), { level: 9 }) }; GZIP_CACHE.set(file, gz); }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': gz.buf.length });
    return res.end(gz.buf);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  streamFile(res, file);
}
const GZIP_CACHE = new Map();

async function handle(req, res) {
  securityHeaders(res);
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', 'text/plain');
    return serveStatic(req, res, pathname);
  }
  const ctx = { db, req, res, ip: clientIp(req), query: Object.fromEntries(url.searchParams) };
  try {
    let found = null; let params = {};
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = pathname.match(r.re);
      if (m) { found = r; r.keys.forEach((k, i) => { params[k] = decodeParam(m[i + 1]); }); break; }
    }
    if (!found) throw new HttpError(404, 'Not found');
    // CSRF defence: state-changing API calls must carry a custom header,
    // which browsers will not send cross-site without a CORS preflight.
    if (req.method !== 'GET' && !found.opts.webhook && req.headers['x-libre'] !== '1') throw new HttpError(403, 'Missing request header');
    if (!found.opts.public) {
      const bearer = String(req.headers.authorization || '');
      if (bearer.startsWith('Bearer ') && FLEET_PATHS.has(pathname) && fleetTokenValid(bearer.slice(7).trim())) {
        ctx.user = FLEET_USER;
      } else {
        ctx.token = auth.parseCookies(req.headers.cookie).libre_session;
        ctx.user = auth.sessionUser(db, ctx.token);
        if (!ctx.user) throw new HttpError(401, 'Please sign in');
      }
      if (ctx.user.must_change_password && !found.opts.allowPasswordChange) throw new HttpError(428, 'You must change your password before continuing');
      const stop = systemStop();
      if (stop && ctx.user.role !== 'admin' && !STOP_EXEMPT.has(pathname)) throw new HttpError(503, `System stopped / النظام متوقف: ${stop.reason}`);
    }
    const result = await found.handler(ctx, params);
    const extra = ctx.setCookie ? { 'Set-Cookie': ctx.setCookie } : {};
    if (result && result.__raw !== undefined) {
      return send(res, 200, result.__raw, result.type, { ...extra, 'Content-Disposition': `attachment; filename="${result.filename}"` });
    }
    if (result && result.__text !== undefined) {
      return send(res, 200, result.__text, 'text/plain; charset=utf-8');
    }
    if (result && result.__file) {
      if (!fs.existsSync(result.__file)) throw new HttpError(404, 'File missing on server');
      res.writeHead(200, { 'Content-Type': result.type, 'Cache-Control': 'private, no-store',
        'Content-Disposition': `${result.inline ? 'inline' : 'attachment'}; filename="${result.filename.replace(/"/g, '')}"` });
      return streamFile(res, result.__file);
    }
    send(res, 200, result ?? { ok: true }, undefined, extra);
  } catch (err) {
    const status = err.status || (/UNIQUE constraint/.test(err.message) ? 409 : 500);
    if (status === 500) console.error(new Date().toISOString(), req.method, pathname, err);
    send(res, status, { error: status === 500 ? 'Internal server error. See server log.' : err.message });
  }
}

// ---------------- background jobs ----------------
function jobs() {
  const ctx = { db, user: null, ip: 'scheduler' };
  try {
    const created = logic.generatePMs(ctx);
    if (created.length) console.log(`[pm] generated ${created.length} PM work orders`);
    logic.runAlerts(ctx);
    emailReports.autoMonthly(db).then(r => { if (r) console.log(`[email] monthly PM progress: ${r.sent} sent, ${r.failed} failed`); }).catch(e => console.error('[email]', e.message));
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
    if (whatsapp.digestDue(db)) {
      // Mark the day first so a failing send cannot repeat every hour.
      dbm.setSetting(db, 'whatsapp_digest_day', new Date().toISOString().slice(0, 10));
      whatsapp.sendDigest({ db, source: 'scheduled' }).then(r => console.log(`[whatsapp] daily summary: ${r.sent} sent, ${r.failed} failed`)).catch(e => console.error('[whatsapp]', e.message));
    }
    passwordReset.cleanup(db);
    if (config.backup.enabled && new Date().getHours() >= config.backup.hour) {
      const last = dbm.getSetting(db, 'last_auto_backup', '');
      const day = new Date().toISOString().slice(0, 10);
      if (last !== day) {
        const f = dbm.backup(db, config.backup.dir, config.backup.keep);
        dbm.setSetting(db, 'last_auto_backup', day);
        console.log(`[backup] ${f}`);
      }
    }
  } catch (e) { console.error('[jobs]', e); }
}

// ---------------- start ----------------
function start() {
  let server;
  if (config.https.enabled) {
    server = https.createServer({
      cert: fs.readFileSync(path.resolve(ROOT, config.https.certFile)),
      key: fs.readFileSync(path.resolve(ROOT, config.https.keyFile)),
    }, handle);
    if (config.https.redirectHttpPort) {
      http.createServer((req, res) => {
        const host = (req.headers.host || '').replace(/:\d+$/, '');
        res.writeHead(301, { Location: `https://${host}${config.port === 443 ? '' : ':' + config.port}${req.url}` });
        res.end();
      }).listen(config.https.redirectHttpPort, config.host);
    }
  } else {
    server = http.createServer(handle);
  }
  server.requestTimeout = 5 * 60e3;
  server.listen(config.port, config.host, () => {
    const proto = config.https.enabled ? 'https' : 'http';
    console.log(`MediCore CMMS ${VERSION} (based on Libre CMMS) - Copyright (C) 2026 CreativeMed LLC - AGPL-3.0`);
    console.log(`Listening on ${proto}://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
    console.log(`Data directory: ${config.dataDir}`);
    if (db.prepare('SELECT COUNT(*) n FROM users').get().n === 0) console.log('First run: open the address above in a browser to create the administrator account.');
  });
  setTimeout(jobs, 5000);
  setInterval(jobs, 60 * 60e3);
  // A stray error in a timer or stream is logged and the service keeps running. A crash loop (5 in a minute)
  // still exits so the Windows task / systemd restarts it cleanly.
  const recent = [];
  const survive = (kind) => (err) => {
    console.error(new Date().toISOString(), `[${kind}]`, err && err.stack || err);
    const now = Date.now(); recent.push(now); while (recent.length && now - recent[0] > 60e3) recent.shift();
    if (recent.length >= 5) { console.error('[fatal] repeated errors, exiting for a clean restart'); process.exit(1); }
  };
  process.on('uncaughtException', survive('uncaughtException'));
  process.on('unhandledRejection', survive('unhandledRejection'));
  server.keepAliveTimeout = 65e3;
  const shutdown = () => {
    console.log('Shutting down...');
    const finish = () => { try { db.close(); } catch {} process.exit(0); };
    server.close(finish);                 // let requests in progress finish
    setTimeout(finish, 8000).unref();     // but never hang
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) start();
module.exports = { handle, db, config, jobs };
