// MediCore CMMS - WhatsApp channel (Meta WhatsApp Cloud API)
// Read-only assistant for an explicitly allow-listed phone number.
// Replies never contain patient data and never change records.
'use strict';

const crypto = require('node:crypto');
const https = require('node:https');
const crud = require('./crud');
const { HttpError } = crud;
const logic = require('./logic');

const API_VERSION = 'v21.0';
const MAX_REPLY = 3500;
const OPEN_WO_SQL = "status NOT IN ('Completed','Closed','Cancelled')";

// ---------- configuration ----------
function config(env = process.env) {
  return {
    verifyToken: env.WHATSAPP_VERIFY_TOKEN || '',
    appSecret: env.WHATSAPP_APP_SECRET || '',
    accessToken: env.WHATSAPP_ACCESS_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
    apiVersion: env.WHATSAPP_API_VERSION || API_VERSION,
    // Empty by default: nobody can talk to the bot until numbers are listed.
    allowed: parseAllowed(env.WHATSAPP_ALLOWED_NUMBERS || ''),
  };
}

function parseAllowed(list) {
  return new Set(String(list).split(',').map(normalizePhone).filter(Boolean));
}

// Keep digits only, so "+249 12 171 6831", "00249121716831" and "249121716831" match.
function normalizePhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  return digits.length >= 8 && digits.length <= 15 ? digits : '';
}

function status(env = process.env) {
  const c = config(env);
  return {
    configured: Boolean(c.verifyToken && c.appSecret && c.accessToken && c.phoneNumberId),
    allowed_numbers: c.allowed.size,
    provider: 'WhatsApp Cloud API (Meta)',
  };
}

// ---------- webhook security ----------
// Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=<hex>
function verifySignature(rawBody, header, appSecret) {
  if (!appSecret || typeof header !== 'string' || !header.startsWith('sha256=')) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const given = header.slice('sha256='.length);
  if (given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given, 'utf8'), Buffer.from(expected, 'utf8'));
}

// GET handshake: Meta sends hub.mode, hub.verify_token and hub.challenge.
function verifyChallenge(query, verifyToken) {
  const token = String(query['hub.verify_token'] || '');
  const ok = query['hub.mode'] === 'subscribe' && verifyToken && token.length === verifyToken.length
    && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(verifyToken));
  if (!ok) throw new HttpError(403, 'Webhook verification failed');
  return String(query['hub.challenge'] || '');
}

// ---------- inbound parsing ----------
function parseInbound(payload) {
  const out = [];
  for (const entry of payload?.entry || []) {
    for (const change of entry?.changes || []) {
      for (const msg of change?.value?.messages || []) {
        out.push({
          from: normalizePhone(msg.from),
          id: msg.id || '',
          type: msg.type || '',
          text: msg.type === 'text' ? String(msg.text?.body || '') : '',
        });
      }
    }
  }
  return out;
}

// ---------- commands (read-only) ----------
const isArabic = s => /[\u0600-\u06FF]/.test(s);

function helpText(arabic) {
  return arabic
    ? [
      'مساعد MediCore CMMS على واتساب (قراءة فقط):',
      '• الحالة — عدد أوامر العمل المفتوحة',
      '• أصل <رقم الأصل> — بيانات الجهاز وأوامر عمله المفتوحة',
      '• أو أرسل رقم الأصل أو الرقم التسلسلي مباشرة',
    ].join('\n')
    : [
      'MediCore CMMS on WhatsApp (read-only):',
      '• status — open work order count',
      '• asset <tag> — device details and its open work orders',
      '• or send an asset tag / serial number directly',
    ].join('\n');
}

function statusReply(db, arabic) {
  const open = db.prepare(`SELECT COUNT(*) n FROM work_orders WHERE ${OPEN_WO_SQL}`).get().n;
  const urgent = db.prepare(`SELECT COUNT(*) n FROM work_orders WHERE ${OPEN_WO_SQL} AND priority IN ('Critical','High')`).get().n;
  const outOfService = db.prepare("SELECT COUNT(*) n FROM assets WHERE status = 'Out of Service'").get().n;
  return arabic
    ? `أوامر العمل المفتوحة: ${open}\nعالية الأولوية أو حرجة: ${urgent}\nأجهزة خارج الخدمة: ${outOfService}`
    : `Open work orders: ${open}\nHigh or critical priority: ${urgent}\nAssets out of service: ${outOfService}`;
}

function assetReply(db, term, arabic) {
  const a = logic.findAssetByText(db, term);
  if (!a) {
    return arabic ? `لم أجد جهازاً بالرقم "${term}".` : `No asset found for "${term}".`;
  }
  const model = a.model_id ? db.prepare('SELECT manufacturer, model FROM models WHERE id = ?').get(a.model_id) : null;
  const dept = a.department_id ? db.prepare('SELECT name FROM departments WHERE id = ?').get(a.department_id) : null;
  const openWos = db.prepare(`SELECT wo_number, status, priority FROM work_orders WHERE asset_id = ? AND ${OPEN_WO_SQL} ORDER BY id DESC LIMIT 5`).all(a.id);
  const name = a.description || (model ? `${model.manufacturer} ${model.model}` : '—');
  const lines = arabic
    ? [`الجهاز: ${a.asset_tag} — ${name}`, `الحالة: ${a.status || '—'}`, `القسم: ${dept?.name || '—'}`, `الغرفة: ${a.room || '—'}`]
    : [`Asset: ${a.asset_tag} — ${name}`, `Status: ${a.status || '—'}`, `Department: ${dept?.name || '—'}`, `Room: ${a.room || '—'}`];
  if (openWos.length) {
    lines.push(arabic ? 'أوامر العمل المفتوحة:' : 'Open work orders:');
    for (const w of openWos) lines.push(`• ${w.wo_number} — ${w.status} (${w.priority})`);
  } else {
    lines.push(arabic ? 'لا توجد أوامر عمل مفتوحة.' : 'No open work orders.');
  }
  return lines.join('\n');
}

// Returns the reply text for one inbound text message.
function answer(db, text) {
  const body = String(text || '').trim().slice(0, 300);
  const arabic = isArabic(body);
  if (!body) return helpText(arabic);
  const lower = body.toLowerCase();
  if (/^(help|menu|\?|مساعدة|القائمة)$/.test(lower)) return helpText(arabic);
  if (/^(status|الحالة)$/.test(lower)) return statusReply(db, arabic);
  const m = body.match(/^(?:asset|أصل|جهاز)\s+(.+)$/i);
  if (m) return assetReply(db, m[1].trim(), arabic);
  if (/^[\w\-./]{3,40}$/u.test(body)) return assetReply(db, body, arabic);
  return helpText(arabic);
}

// ---------- outbound ----------
function sendText(to, text, env = process.env) {
  const c = config(env);
  if (!c.accessToken || !c.phoneNumberId) return Promise.resolve({ sent: false, reason: 'not-configured' });
  const payload = JSON.stringify({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body: String(text).slice(0, MAX_REPLY) },
  });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'graph.facebook.com',
      path: `/${c.apiVersion}/${encodeURIComponent(c.phoneNumberId)}/messages`,
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + c.accessToken,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    }, res => {
      res.resume();
      res.on('end', () => (res.statusCode >= 200 && res.statusCode < 300)
        ? resolve({ sent: true })
        : reject(new Error('WhatsApp send failed with HTTP ' + res.statusCode)));
    });
    req.setTimeout(15000, () => req.destroy(new Error('WhatsApp send timed out')));
    req.on('error', reject);
    req.end(payload);
  });
}

// Handles one signed webhook delivery. Only allow-listed senders get a reply.
async function handleDelivery({ db, rawBody, signature, env = process.env, send = sendText, ip = 'whatsapp' }) {
  const c = config(env);
  if (!verifySignature(rawBody, signature, c.appSecret)) throw new HttpError(401, 'Invalid signature');
  let payload;
  try { payload = JSON.parse(rawBody.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
  const results = [];
  for (const msg of parseInbound(payload)) {
    if (!msg.from || !c.allowed.has(msg.from)) {
      results.push({ from: msg.from ? 'redacted' : 'unknown', handled: false });
      continue;
    }
    if (msg.type !== 'text') {
      await send(msg.from, helpText(false), env).catch(() => {});
      results.push({ from: msg.from, handled: true, kind: 'non-text' });
      continue;
    }
    const reply = answer(db, msg.text);
    const ctx = { db, user: null, ip };
    crud.audit(ctx, 'whatsapp-query', 'assets', null, 'WhatsApp read-only query', { message_id: msg.id });
    try {
      await send(msg.from, reply, env);
      results.push({ from: msg.from, handled: true });
    } catch (err) {
      console.error('[whatsapp] reply failed:', err.message);
      results.push({ from: msg.from, handled: false, error: 'send-failed' });
    }
  }
  return results;
}

module.exports = {
  config, status, normalizePhone, parseAllowed, verifySignature, verifyChallenge,
  parseInbound, answer, sendText, handleDelivery,
};
