// MediCore CMMS - WhatsApp channel (Meta WhatsApp Cloud API)
// Read-only assistant for an explicitly allow-listed phone number.
// Replies never contain patient data and never change records.
'use strict';

const crypto = require('node:crypto');
const https = require('node:https');
const crud = require('./crud');
const { HttpError } = crud;
const logic = require('./logic');
const ai = require('./medicore-ai-assistant');
const dbm = require('../db');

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

// ---------- proactive daily summary ----------
// Requires a Meta-approved template with three body variables, in this order:
// open work orders, high/critical work orders, assets out of service.
function digestSettings(env = process.env) {
  return {
    template: env.WHATSAPP_DIGEST_TEMPLATE || '',
    lang: env.WHATSAPP_TEMPLATE_LANG || 'en',
    hour: Number.isInteger(Number(env.WHATSAPP_DIGEST_HOUR)) && env.WHATSAPP_DIGEST_HOUR !== '' ? Number(env.WHATSAPP_DIGEST_HOUR) : 8,
  };
}

function digestCounts(db) {
  return {
    open: db.prepare(`SELECT COUNT(*) n FROM work_orders WHERE ${OPEN_WO_SQL}`).get().n,
    urgent: db.prepare(`SELECT COUNT(*) n FROM work_orders WHERE ${OPEN_WO_SQL} AND priority IN ('Critical','High')`).get().n,
    outOfService: db.prepare("SELECT COUNT(*) n FROM assets WHERE status = 'Out of Service'").get().n,
  };
}

// Sends the summary to every allowed number. Returns counts; never throws per recipient.
async function sendDigest({ db, env = process.env, send = sendTemplate, source = 'manual' }) {
  const t = digestSettings(env);
  if (!t.template) return { sent: 0, failed: 0, reason: 'no-template' };
  const c = config(env);
  const counts = digestCounts(db);
  const params = [counts.open, counts.urgent, counts.outOfService];
  let sent = 0; let failed = 0;
  for (const to of c.allowed) {
    try {
      await send(to, t.template, t.lang, params, env);
      sent += 1;
    } catch (err) {
      failed += 1;
      console.error('[whatsapp] digest failed:', err.message);
    }
  }
  crud.audit({ db, user: null, ip: source }, 'whatsapp-digest', 'assets', null,
    `WhatsApp daily summary (${source}): ${sent} sent, ${failed} failed`, { counts });
  return { sent, failed, recipients: c.allowed.size, counts };
}

// True once per local day, at or after the configured hour.
function digestDue(db, env = process.env, now = new Date()) {
  const t = digestSettings(env);
  if (!t.template || now.getHours() < t.hour) return false;
  const day = now.toISOString().slice(0, 10);
  return dbm.getSetting(db, 'whatsapp_digest_day', '') !== day;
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
      '• الحالة أو مستجدات — ملخص أوامر العمل والأجهزة',
      '• أصل <رقم الأصل> — بيانات الجهاز وأوامر عمله المفتوحة',
      '• أو أرسل رقم الأصل أو الرقم التسلسلي مباشرة',
    ].join('\n')
    : [
      'MediCore CMMS on WhatsApp (read-only):',
      '• status or updates — summary of work orders and assets',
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
  if (/^(status|updates|update|الحالة|المستجدات|مستجدات|تحديث)$/.test(lower)) return statusReply(db, arabic);
  const m = body.match(/^(?:asset|أصل|جهاز)\s+(.+)$/i);
  if (m) return assetReply(db, m[1].trim(), arabic);
  // A bare token is looked up as an asset only when such an asset exists;
  // otherwise it is ordinary conversation.
  if (/^[\w\-./]{3,40}$/u.test(body) && logic.findAssetByText(db, body)) return assetReply(db, body, arabic);
  return null;
}

// ---------- conversation (free text) ----------
const CHAT_TURNS = 8;              // user+assistant pairs kept per number
const CHAT_TTL_MS = 30 * 60e3;     // conversation resets after 30 idle minutes
const CHAT_RATE_MAX = 30;          // model calls per number per hour
const CHAT_RATE_WINDOW_MS = 60 * 60e3;
const chatSessions = new Map();    // phone -> { turns: [{role, content}], last: ms }
const chatRate = new Map();        // phone -> { n, reset }

const SYSTEM_PROMPT = [
  'You are MediCore AI, the WhatsApp assistant of MediCore CMMS, a maintenance system for hospital biomedical engineering teams.',
  'Be friendly, clear and concise, like a helpful colleague. Reply in the language the user writes in (Arabic or English).',
  'You can answer general questions about biomedical engineering, equipment maintenance, preventive maintenance, calibration and how to use MediCore.',
  'You cannot see live hospital records in this chat and cannot change anything. If the user needs live data, tell them to use the commands: status, asset <tag>.',
  'Never ask for or process patient names, medical record numbers or other patient-identifiable information.',
  'For device safety questions, say that a qualified biomedical engineer must verify using the manufacturer manual. Never certify a device as safe or authorize return to clinical service.',
  'Keep replies short unless the user asks for detail. Use plain text, without markdown tables.',
].join(' ');

function aiKey(env) { return env.MEDICORE_AI_API_KEY || env.OPENAI_API_KEY || ''; }
function aiModel(env) { return env.MEDICORE_AI_MODEL || 'gpt-4.1-mini'; }

function callModel(messages, env) {
  const apiKey = aiKey(env);
  const payload = JSON.stringify({ model: aiModel(env), temperature: 0.3, messages });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { reject(new Error('invalid model response')); return; }
        const text = data?.choices?.[0]?.message?.content;
        if (res.statusCode < 200 || res.statusCode >= 300 || typeof text !== 'string' || !text.trim()) {
          reject(new Error('model request failed with HTTP ' + res.statusCode));
          return;
        }
        resolve(text.trim());
      });
    });
    req.setTimeout(30000, () => req.destroy(new Error('model request timed out')));
    req.on('error', reject);
    req.end(payload);
  });
}

function withinChatRate(phone, now) {
  const b = chatRate.get(phone) || { n: 0, reset: now + CHAT_RATE_WINDOW_MS };
  if (now >= b.reset) { b.n = 0; b.reset = now + CHAT_RATE_WINDOW_MS; }
  if (b.n >= CHAT_RATE_MAX) { chatRate.set(phone, b); return false; }
  b.n += 1;
  chatRate.set(phone, b);
  return true;
}

// Free-text conversation with memory of recent turns. Returns the reply text.
async function chatReply(phone, text, env = process.env, complete = callModel, now = Date.now()) {
  const body = String(text || '').trim().slice(0, 1500);
  const arabic = isArabic(body);
  if (!aiKey(env)) {
    return arabic
      ? 'المحادثة الحرة غير مفعّلة بعد على الخادم. استخدم الأوامر: الحالة، أصل <رقم الأصل>، مساعدة.'
      : 'Free conversation is not enabled on the server yet. Use the commands: status, asset <tag>, help.';
  }
  if (ai.questionHasPatientIdentifiers(body)) {
    return arabic
      ? 'لا تشارك أسماء المرضى أو أرقام ملفاتهم الطبية أو بيانات التواصل معهم. أعد صياغة السؤال دون هذه البيانات.'
      : 'Please do not share patient names, medical record numbers or contact details. Rephrase the question without them.';
  }
  if (!withinChatRate(phone, now)) {
    return arabic
      ? 'وصلت إلى الحد المؤقت للرسائل. حاول بعد ساعة.'
      : 'You have reached the temporary message limit. Please try again in an hour.';
  }
  let session = chatSessions.get(phone);
  if (!session || now - session.last > CHAT_TTL_MS) session = { turns: [], last: now };
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...session.turns, { role: 'user', content: body }];
  let reply;
  try {
    reply = await complete(messages, env);
  } catch (err) {
    console.error('[whatsapp] chat failed:', err.message);
    return arabic ? 'تعذر الرد الآن. حاول مرة أخرى بعد قليل.' : 'I could not answer right now. Please try again shortly.';
  }
  session.turns.push({ role: 'user', content: body }, { role: 'assistant', content: reply });
  session.turns = session.turns.slice(-CHAT_TURNS * 2);
  session.last = now;
  chatSessions.set(phone, session);
  return reply.slice(0, MAX_REPLY);
}

// ---------- outbound ----------
function postMessage(payloadObj, env) {
  const c = config(env);
  if (!c.accessToken || !c.phoneNumberId) return Promise.resolve({ sent: false, reason: 'not-configured' });
  const payload = JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', ...payloadObj });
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

function sendText(to, text, env = process.env) {
  return postMessage({ to, type: 'text', text: { preview_url: false, body: String(text).slice(0, MAX_REPLY) } }, env);
}

// Business-initiated messages (outside the 24-hour window) must use an approved template.
function sendTemplate(to, name, lang, params, env = process.env) {
  return postMessage({
    to,
    type: 'template',
    template: {
      name,
      language: { code: lang },
      components: [{ type: 'body', parameters: params.map(text => ({ type: 'text', text: String(text).slice(0, 1000) })) }],
    },
  }, env);
}

// Handles one signed webhook delivery. Only allow-listed senders get a reply.
async function handleDelivery({ db, rawBody, signature, env = process.env, send = sendText, chat = chatReply, ip = 'whatsapp' }) {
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
    const command = answer(db, msg.text);
    const reply = command !== null ? command : await chat(msg.from, msg.text, env);
    const ctx = { db, user: null, ip };
    crud.audit(ctx, 'whatsapp-message', 'assets', null, command !== null ? 'WhatsApp command' : 'WhatsApp conversation', { message_id: msg.id, mode: command !== null ? 'command' : 'chat' });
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
  parseInbound, answer, chatReply, sendText, sendTemplate, handleDelivery,
  digestSettings, digestCounts, sendDigest, digestDue,
};
