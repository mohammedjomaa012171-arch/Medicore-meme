// MediCore CMMS - conversational assistant for the web app.
// The assistant reads a snapshot of the system scoped to the signed-in user, answers
// questions, and may PROPOSE a small set of changes. A proposal changes nothing until the
// user confirms it in the interface; execution re-checks permissions, scope and values.
'use strict';

const crypto = require('node:crypto');
const crud = require('./crud');
const { HttpError } = crud;
const ai = require('./medicore-ai-assistant');
const { aiKey, callModel } = require('./ai-client');
const dataScope = require('./data-scope');
const logic = require('./logic');
const offline = require('./assistant-offline');
const persona = require('./assistant-persona');
const research = require('./assistant-research');

const WRITER = u => !!u && ['admin', 'supervisor', 'technician'].includes(u.role);
const MAX_MESSAGE = 1500;
const MAX_HISTORY = 16;
const MAX_ACTIONS = 3;
const SNAPSHOT_LIMITS = { workOrders: 40, outOfService: 30, overduePm: 30, activity: 15 };
const OPEN_WO = ['Open', 'Assigned', 'In Progress', 'Awaiting Parts', 'On Hold'];
const ASSET_STATUSES = ['Active', 'In Service', 'Out of Service', 'Awaiting Parts'];
const WO_TYPES = ['Corrective', 'Preventive', 'Inspection', 'Calibration', 'Safety Inspection', 'Acceptance Test'];
const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent', 'Emergency'];

const ARABIC = /[\u0600-\u06FF]/;
const rate = new Map();
function withinRate(key, now, max = 30, windowMs = 60 * 60e3) {
  const b = rate.get(key) || { n: 0, reset: now + windowMs };
  if (now >= b.reset) { b.n = 0; b.reset = now + windowMs; }
  if (b.n >= max) return false;
  b.n += 1; rate.set(key, b);
  return true;
}

const SYSTEM_PROMPT = [
  'You are MediCore AI, the assistant inside MediCore CMMS, a maintenance system for hospital biomedical engineering.',
  'You receive a JSON snapshot of the system as this user is allowed to see it, plus the user question.',
  'Answer only from the snapshot. If something is not in it, say so. Never invent asset tags, work order numbers or dates.',
  'Never ask for or process patient names, medical record numbers or other patient-identifiable information.',
  'You may propose changes, but you cannot make them. Propose at most 3 changes, and only of these types:',
  '  create_work_order: params {asset_id (number from the snapshot), type (one of: ' + WO_TYPES.join(', ') + '), priority (one of: ' + PRIORITIES.join(', ') + '), problem (short text)}',
  '  set_asset_status: params {asset_id (number from the snapshot), status (one of: ' + ASSET_STATUSES.join(', ') + ')}',
  '  stop_device: params {asset_id (number), reason (text written from the user request), create_work_order (true or false)}',
  '  start_work_order: params {wo_id (number from the snapshot)}',
  '  assign_work_order: params {wo_id (number from the snapshot), user_id (number from technicians in the snapshot)}',
  'Propose a change only when the user asks for it or clearly needs it. Never propose completing, closing or deleting records, or changing users, settings or signatures.',
  'You cannot return a device to service: that needs a documented engineering verification by a person. If asked, explain this.',
  'For device safety, say that a qualified biomedical engineer must verify using the OEM manual. Never certify a device as safe or authorize its return to clinical service.',
  'Reply in the language of the user (Arabic or English). Keep replies concise.',
  'Respond with a single JSON object: {"reply": "<text for the user>", "actions": [ {"type": "...", "params": {...}} ]}. Use an empty array when there are no proposals.',
].join('\n');

// ---------- snapshot (scoped to the user) ----------
function snapshot(ctx) {
  const u = ctx.user;
  const assets = crud.list(ctx, 'assets', { limit: 2000 }).rows;
  const tagOf = new Map(assets.map(a => [a.id, a]));
  const wos = crud.list(ctx, 'work_orders', { limit: 500 }).rows;
  const openWos = wos.filter(w => OPEN_WO.includes(w.status)).slice(0, SNAPSHOT_LIMITS.workOrders).map(w => ({
    id: w.id, wo_number: w.wo_number, type: w.type, status: w.status, priority: w.priority,
    asset_id: w.asset_id, asset_tag: tagOf.get(w.asset_id)?.asset_tag || null,
    due_date: w.due_date || null,
  }));
  const outOfService = assets.filter(a => a.status === 'Out of Service').slice(0, SNAPSHOT_LIMITS.outOfService).map(a => ({
    id: a.id, asset_tag: a.asset_tag, description: a.description || null, status: a.status, room: a.room || null,
  }));
  const today = new Date().toISOString().slice(0, 10);
  const pms = crud.list(ctx, 'pm_schedules', { limit: 500 }).rows;
  const overduePm = pms.filter(p => p.active && p.next_due && p.next_due < today)
    .slice(0, SNAPSHOT_LIMITS.overduePm).map(p => ({
      id: p.id, asset_id: p.asset_id, asset_tag: tagOf.get(p.asset_id)?.asset_tag || null, next_due: p.next_due,
    }));
  const technicians = MANAGER_LIKE(u) ? ctx.db.prepare(
    "SELECT id, full_name, role FROM users WHERE active = 1 AND role IN ('technician','supervisor') AND (? IS NULL OR facility_id = ?) ORDER BY full_name LIMIT 40").all(u.facility_id ?? null, u.facility_id ?? null) : undefined;
  // Activity is limited to the user's own hospital: rows are matched through the person who acted.
  // Only a global-scope administrator sees every hospital. System rows (no person) are never shown to others.
  const activity = MANAGER_LIKE(u) ? (dataScope.globalFacilityAdmin(u)
    ? ctx.db.prepare('SELECT ts, user_name, action, entity, summary FROM audit_log ORDER BY id DESC LIMIT ?').all(SNAPSHOT_LIMITS.activity)
    : ctx.db.prepare('SELECT a.ts, a.user_name, a.action, a.entity, a.summary FROM audit_log a JOIN users x ON x.id = a.user_id WHERE x.facility_id = ? ORDER BY a.id DESC LIMIT ?')
      .all(Number(u.facility_id), SNAPSHOT_LIMITS.activity)) : undefined;
  return {
    generated_at: new Date().toISOString(),
    user: { role: u.role, can_change_records: WRITER(u) },
    counts: { assets: assets.length, open_work_orders: openWos.length, out_of_service_assets: outOfService.length, overdue_pm: overduePm.length },
    open_work_orders: openWos,
    out_of_service_assets: outOfService,
    overdue_pm_schedules: overduePm,
    ...(technicians ? { technicians } : {}),
    ...(activity ? { recent_activity: activity } : {}),
  };
}
const MANAGER_LIKE = u => !!u && ['admin', 'supervisor'].includes(u.role);

// ---------- model output ----------
function parseModelJson(raw) {
  const text = String(raw || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === 'object') return { reply: String(obj.reply || '').trim(), actions: Array.isArray(obj.actions) ? obj.actions : [] };
  } catch { /* fall through: plain-text answer */ }
  return { reply: text, actions: [] };
}

const AR_SUMMARY = {
  create_work_order: (p, l) => `فتح أمر عمل (${p.type}، ${p.priority}) للجهاز ${l}: ${p.problem}`,
  set_asset_status: (p, l) => `تغيير حالة ${l} إلى ${p.status}`,
  stop_device: (p, l) => `إيقاف الجهاز ${l} بسبب: ${p.reason}${p.create_work_order ? ' (مع فتح أمر عمل)' : ''}`,
  start_work_order: (p, l) => `بدء العمل على أمر العمل ${l}`,
  assign_work_order: (p, l) => `إسناد أمر العمل ${l} إلى ${p.assignee}`,
};
function describeAction(type, p, label, lang) {
  if (lang === 'ar' && AR_SUMMARY[type]) return AR_SUMMARY[type](p, label);
  switch (type) {
    case 'create_work_order':
      return `Create a ${p.type} work order (${p.priority}) for ${label}${p.problem ? ': ' + p.problem : ''}`;
    case 'set_asset_status': return `Change status of ${label} to ${p.status}`;
    case 'stop_device': return `Stop ${label}: ${p.reason}${p.create_work_order ? ' (and open a work order)' : ''}`;
    case 'start_work_order': return `Start work on ${label}`;
    case 'assign_work_order': return `Assign ${label} to ${p.assignee}`;
    default: return type;
  }
}

function assetFor(ctx, p) {
  const assetId = Number(p.asset_id);
  if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new HttpError(400, 'Select a valid asset.');
  if (!dataScope.canAccessAsset(ctx, assetId)) throw new HttpError(403, 'That asset is outside your data scope.');
  const asset = crud.getRaw(ctx.db, 'assets', assetId);
  if (!asset) throw new HttpError(404, 'Asset not found.');
  return asset;
}

function workOrderFor(ctx, p) {
  const id = Number(p.wo_id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Select a valid work order.');
  const wo = crud.get(ctx, 'work_orders', id); // enforces data scope
  if (['Completed', 'Closed', 'Cancelled'].includes(wo.status)) throw new HttpError(409, 'That work order is already finished.');
  return wo;
}

// Validates a proposed or submitted action. Returns a normalised action or throws.
function validateAction(ctx, action, lang) {
  if (!WRITER(ctx.user)) throw new HttpError(403, 'Your role cannot change records.');
  if (!action || typeof action !== 'object') throw new HttpError(400, 'Invalid action.');
  const p = action.params && typeof action.params === 'object' ? action.params : {};
  const make = (type, params, label) => ({ type, params, summary: describeAction(type, params, label, lang) });
  switch (action.type) {
    case 'create_work_order': {
      const asset = assetFor(ctx, p);
      if (!WO_TYPES.includes(p.type)) throw new HttpError(400, 'Invalid work order type.');
      if (!PRIORITIES.includes(p.priority)) throw new HttpError(400, 'Invalid priority.');
      const problem = String(p.problem || '').trim().slice(0, 500);
      if (problem.length < 3) throw new HttpError(400, 'Describe the problem (at least 3 characters).');
      return make('create_work_order', { asset_id: asset.id, type: p.type, priority: p.priority, problem }, asset.asset_tag);
    }
    case 'set_asset_status': {
      const asset = assetFor(ctx, p);
      if (!ASSET_STATUSES.includes(p.status)) throw new HttpError(400, 'Invalid asset status.');
      return make('set_asset_status', { asset_id: asset.id, status: p.status }, asset.asset_tag);
    }
    case 'stop_device': {
      const asset = assetFor(ctx, p);
      const reason = String(p.reason || '').trim().slice(0, 500);
      if (reason.length < 3) throw new HttpError(400, 'Write the reason for stopping this device (at least 3 characters).');
      return make('stop_device', { asset_id: asset.id, reason, create_work_order: p.create_work_order === true }, asset.asset_tag);
    }
    case 'start_work_order': {
      const wo = workOrderFor(ctx, p);
      return make('start_work_order', { wo_id: wo.id }, wo.wo_number);
    }
    case 'assign_work_order': {
      if (!MANAGER_LIKE(ctx.user)) throw new HttpError(403, 'Only a supervisor or administrator can assign work.');
      const wo = workOrderFor(ctx, p);
      const userId = Number(p.user_id);
      const u = Number.isSafeInteger(userId) ? ctx.db.prepare(
        "SELECT id, full_name FROM users WHERE id = ? AND active = 1 AND role IN ('technician','supervisor') AND (? IS NULL OR facility_id = ?)").get(userId, ctx.user.facility_id ?? null, ctx.user.facility_id ?? null) : null;
      if (!u) throw new HttpError(400, 'Choose an active technician from your facility.');
      return make('assign_work_order', { wo_id: wo.id, user_id: u.id, assignee: u.full_name }, wo.wo_number);
    }
    default:
      throw new HttpError(400, 'That kind of change is not available from the assistant.');
  }
}

// ---------- chat ----------
function sanitizeHistory(history) {
  return (Array.isArray(history) ? history : []).slice(-MAX_HISTORY).filter(t =>
    t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string').map(t => ({
    role: t.role, content: t.content.slice(0, MAX_MESSAGE),
  }));
}

async function chat(ctx, body = {}, opts = {}) {
  const { complete = callModel, env = process.env, now = Date.now() } = opts;
  if (!ctx.user) throw new HttpError(401, 'Please sign in');
  const message = String(body.message || '').trim();
  if (message.length < 2) throw new HttpError(400, 'Enter a question.');
  if (message.length > MAX_MESSAGE) throw new HttpError(400, 'The question is limited to 1500 characters.');
  if (ai.questionHasPatientIdentifiers(message)) {
    throw new HttpError(400, 'Remove patient names, medical record numbers or contact details before asking.');
  }
  const external = !!aiKey(env) && body.external_ai_consent === true;
  if (!external) {
    // No external model (or no consent for this message): the built-in rules understand common requests and propose changes.
    // Nothing leaves this server, and every proposal still needs the user's confirmation.
    const snap0 = snapshot(ctx);
    const tone = persona.detect(message);
    let focus = null;
    if (body.asset_id) { crud.get(ctx, 'assets', Number(body.asset_id)); focus = crud.getRaw(ctx.db, 'assets', Number(body.asset_id)); } // scoped: throws if not visible
    const local = offline.interpret(ctx, message, snap0, { focus });
    const proposals = [];
    for (const a of local.actions.slice(0, MAX_ACTIONS)) {
      try { proposals.push({ id: crypto.randomUUID(), ...validateAction(ctx, a, tone.ar ? 'ar' : 'en') }); }
      catch (err) { local.reply = (tone.ar ? 'تعذر تجهيز التغيير: ' : 'Could not prepare that change: ') + err.message; }
    }
    let card = null;
    if (local.search) {
      try { const r = await research.research(ctx, local.search.model, tone.ar, { lookup: opts.lookup, recalls: opts.recalls }); local.reply = r.reply; card = r.card; }
      catch (err) { local.reply = (tone.ar ? 'تعذر البحث الآن: ' : 'Search is unavailable right now: ') + err.message; }
      crud.audit(ctx, 'assistant-search', null, null, `Device lookup: ${local.search.model}`.slice(0, 200));
    }
    crud.audit(ctx, 'assistant-chat', null, null, 'MediCore AI (built-in) conversation turn', { proposals: proposals.length });
    if (local.unhandled) crud.audit(ctx, 'assistant-unhandled', null, null, message.slice(0, 200));
    return { reply: persona.frame(local.reply, tone, { proposals: proposals.length }), actions: proposals, card, suggestions: persona.suggestions(snap0, tone), configured: !!aiKey(env), external_available: !!aiKey(env), mode: 'offline' };
  }
  if (!withinRate(String(ctx.user.id || ctx.user.username), now)) {
    throw new HttpError(429, 'Assistant limit reached. Try again later.');
  }
  const snap = snapshot(ctx);
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT + '\n' + persona.styleHint(persona.detect(message), ctx.user) },
    ...sanitizeHistory(body.history),
    { role: 'user', content: JSON.stringify({ question: message, system_snapshot: snap }) },
  ];
  let raw;
  try {
    raw = await complete(messages, env, { json: true });
  } catch (err) {
    console.error('[assistant] model call failed:', err.message);
    throw new HttpError(502, 'MediCore AI could not answer right now. Try again shortly.');
  }
  const parsed = parseModelJson(raw);
  const actions = [];
  for (const a of parsed.actions.slice(0, MAX_ACTIONS)) {
    try {
      const v = validateAction(ctx, a, ARABIC.test(message) ? 'ar' : 'en');
      actions.push({ id: crypto.randomUUID(), ...v });
    } catch { /* invalid proposals are dropped silently; the user never sees them */ }
  }
  crud.audit(ctx, 'assistant-chat', null, null, 'MediCore AI conversation turn', { proposals: actions.length });
  return { reply: parsed.reply || 'No answer.', actions, suggestions: persona.suggestions(snap, persona.detect(message)), configured: true, external_available: true, mode: 'external' };
}

// ---------- execution (after the user confirms) ----------
function execute(ctx, body = {}) {
  const action = validateAction(ctx, body.action, body.lang === 'ar' ? 'ar' : 'en');
  const p = action.params;
  // Re-validated above. Writes go through crud/logic so permissions, scope and hooks apply.
  let result;
  switch (action.type) {
    case 'create_work_order': {
      const row = crud.create(ctx, 'work_orders', {
        asset_id: p.asset_id, type: p.type, priority: p.priority, problem: p.problem, status: 'Open',
        requested_by: ctx.user.username,
      });
      result = { entity: 'work_orders', id: row.row?.id ?? row.id, message: 'Work order created.' };
      break;
    }
    case 'set_asset_status':
      crud.update(ctx, 'assets', p.asset_id, { status: p.status });
      result = { entity: 'assets', id: p.asset_id, message: 'Asset status updated.' };
      break;
    case 'stop_device': {
      const out = db_tx(ctx, () => logic.stopAsset(ctx, p.asset_id, p.reason, { createWorkOrder: p.create_work_order === true }));
      result = { entity: 'assets', id: p.asset_id, message: 'Device stopped.', work_order_id: out?.work_order_id ?? null };
      break;
    }
    case 'start_work_order':
      logic.woAction(ctx, p.wo_id, 'start', {});
      result = { entity: 'work_orders', id: p.wo_id, message: 'Work started.' };
      break;
    default: // assign_work_order
      crud.update(ctx, 'work_orders', p.wo_id, { assigned_to: p.user_id });
      result = { entity: 'work_orders', id: p.wo_id, message: 'Work order assigned.' };
  }
  crud.audit(ctx, 'assistant-action', result.entity, result.id,
    `${action.summary} (proposed by MediCore AI, confirmed by ${ctx.user.username})`, { type: action.type, params: p });
  return { ok: true, ...result, summary: action.summary };
}

function db_tx(ctx, fn) { return require('../db').tx(ctx.db, fn); }

module.exports = { chat, WO_TYPES, PRIORITIES, OPEN_WO, execute, snapshot, validateAction, parseModelJson, sanitizeHistory, SYSTEM_PROMPT };
