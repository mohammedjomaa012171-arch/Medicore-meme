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

const WRITER = u => !!u && ['admin', 'supervisor', 'technician'].includes(u.role);
const MAX_MESSAGE = 1500;
const MAX_HISTORY = 16;
const MAX_ACTIONS = 3;
const SNAPSHOT_LIMITS = { workOrders: 40, outOfService: 30, overduePm: 30, activity: 15 };
const OPEN_WO = ['Open', 'Assigned', 'In Progress', 'Awaiting Parts', 'On Hold'];
const ASSET_STATUSES = ['Active', 'In Service', 'Out of Service', 'Awaiting Parts'];
const WO_TYPES = ['Corrective', 'Preventive', 'Inspection', 'Calibration', 'Safety Inspection', 'Acceptance Test'];
const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent', 'Emergency'];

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
  'Propose a change only when the user asks for it or clearly needs it. Never propose completing, closing or deleting records, or changing users, settings or signatures.',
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
  const activity = MANAGER_LIKE(u) ? ctx.db.prepare(
    'SELECT ts, user_name, action, entity, summary FROM audit_log ORDER BY id DESC LIMIT ?').all(SNAPSHOT_LIMITS.activity) : undefined;
  return {
    generated_at: new Date().toISOString(),
    user: { role: u.role, can_change_records: WRITER(u) },
    counts: { assets: assets.length, open_work_orders: openWos.length, out_of_service_assets: outOfService.length, overdue_pm: overduePm.length },
    open_work_orders: openWos,
    out_of_service_assets: outOfService,
    overdue_pm_schedules: overduePm,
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

function describeAction(type, p, assetTag) {
  if (type === 'create_work_order') {
    return `Create a ${p.type} work order (${p.priority}) for ${assetTag || 'asset ' + p.asset_id}${p.problem ? ': ' + p.problem : ''}`;
  }
  return `Change status of ${assetTag || 'asset ' + p.asset_id} to ${p.status}`;
}

// Validates a proposed or submitted action. Returns a normalised action or throws.
function validateAction(ctx, action) {
  if (!WRITER(ctx.user)) throw new HttpError(403, 'Your role cannot change records.');
  if (!action || typeof action !== 'object') throw new HttpError(400, 'Invalid action.');
  const p = action.params && typeof action.params === 'object' ? action.params : {};
  const assetId = Number(p.asset_id);
  if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new HttpError(400, 'Select a valid asset.');
  if (!dataScope.canAccessAsset(ctx, assetId)) throw new HttpError(403, 'That asset is outside your data scope.');
  const asset = crud.getRaw(ctx.db, 'assets', assetId);
  if (!asset) throw new HttpError(404, 'Asset not found.');
  if (action.type === 'create_work_order') {
    if (!WO_TYPES.includes(p.type)) throw new HttpError(400, 'Invalid work order type.');
    if (!PRIORITIES.includes(p.priority)) throw new HttpError(400, 'Invalid priority.');
    const problem = String(p.problem || '').trim().slice(0, 500);
    if (problem.length < 3) throw new HttpError(400, 'Describe the problem (at least 3 characters).');
    const params = { asset_id: assetId, type: p.type, priority: p.priority, problem };
    return { type: 'create_work_order', params, summary: describeAction('create_work_order', params, asset.asset_tag) };
  }
  if (action.type === 'set_asset_status') {
    if (!ASSET_STATUSES.includes(p.status)) throw new HttpError(400, 'Invalid asset status.');
    const params = { asset_id: assetId, status: p.status };
    return { type: 'set_asset_status', params, summary: describeAction('set_asset_status', params, asset.asset_tag) };
  }
  throw new HttpError(400, 'That kind of change is not available from the assistant.');
}

// ---------- chat ----------
function sanitizeHistory(history) {
  return (Array.isArray(history) ? history : []).slice(-MAX_HISTORY).filter(t =>
    t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string').map(t => ({
    role: t.role, content: t.content.slice(0, MAX_MESSAGE),
  }));
}

async function chat(ctx, body = {}, { complete = callModel, env = process.env, now = Date.now() } = {}) {
  if (!ctx.user) throw new HttpError(401, 'Please sign in');
  const message = String(body.message || '').trim();
  if (message.length < 2) throw new HttpError(400, 'Enter a question.');
  if (message.length > MAX_MESSAGE) throw new HttpError(400, 'The question is limited to 1500 characters.');
  if (ai.questionHasPatientIdentifiers(message)) {
    throw new HttpError(400, 'Remove patient names, medical record numbers or contact details before asking.');
  }
  if (!aiKey(env)) {
    return { reply: 'MediCore AI is not configured on this server. Ask the administrator to set MEDICORE_AI_API_KEY or OPENAI_API_KEY.', actions: [], configured: false };
  }
  if (!withinRate(String(ctx.user.id || ctx.user.username), now)) {
    throw new HttpError(429, 'Assistant limit reached. Try again later.');
  }
  const snap = snapshot(ctx);
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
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
      const v = validateAction(ctx, a);
      actions.push({ id: crypto.randomUUID(), ...v });
    } catch { /* invalid proposals are dropped silently; the user never sees them */ }
  }
  crud.audit(ctx, 'assistant-chat', null, null, 'MediCore AI conversation turn', { proposals: actions.length });
  return { reply: parsed.reply || 'No answer.', actions, configured: true };
}

// ---------- execution (after the user confirms) ----------
function execute(ctx, body = {}) {
  const action = validateAction(ctx, body.action);
  const p = action.params;
  // Re-validated above. Writes go through crud so permissions, scope and hooks apply.
  let result;
  if (action.type === 'create_work_order') {
    const row = crud.create(ctx, 'work_orders', {
      asset_id: p.asset_id, type: p.type, priority: p.priority, problem: p.problem, status: 'Open',
      requested_by: ctx.user.username,
    });
    result = { entity: 'work_orders', id: row.row?.id ?? row.id, message: 'Work order created.' };
  } else {
    crud.update(ctx, 'assets', p.asset_id, { status: p.status });
    result = { entity: 'assets', id: p.asset_id, message: 'Asset status updated.' };
  }
  crud.audit(ctx, 'assistant-action', result.entity, result.id,
    `${action.summary} (proposed by MediCore AI, confirmed by ${ctx.user.username})`, { type: action.type, params: p });
  return { ok: true, ...result, summary: action.summary };
}

module.exports = { chat, execute, snapshot, validateAction, parseModelJson, sanitizeHistory, SYSTEM_PROMPT };
