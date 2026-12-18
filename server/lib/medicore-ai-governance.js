// MediCore CMMS AI - founder authority and governed AI state.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const crypto = require('node:crypto');
const auth = require('./auth');

class GovernanceError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const nowIso = () => new Date().toISOString();

// No autonomous task executor or supervised development worker is implemented yet.
// Keep this false until execution, approvals, audit, cancellation and rollback are tested.
const AUTONOMOUS_EXECUTION_AVAILABLE = false;
const SAFE_AUTONOMOUS_ACTIONS = Object.freeze(['monitor', 'draft', 'test', 'document', 'report']);

function owner(db) {
  return db.prepare('SELECT * FROM medicore_owner_identity WHERE id = 1').get();
}

function isFounder(db, user) {
  if (!user || !Number.isSafeInteger(Number(user.id))) return false;
  const row = owner(db);
  return !!row && Number(row.user_id) === Number(user.id);
}

function governance(db) {
  return db.prepare('SELECT * FROM medicore_ai_governance WHERE id = 1').get();
}

function requireFounder(db, user) {
  if (!isFounder(db, user)) throw new GovernanceError(403, 'Founder authority is required.');
}

function requireRecentReauth(user) {
  if (!user || !user.reauth_at || user.reauth_at < nowIso()) {
    throw new GovernanceError(428, 'Sensitive Founder action requires password re-authentication.');
  }
}

function status(db, user) {
  const ownerRow = owner(db);
  const state = governance(db);
  let policy = {};
  try { policy = JSON.parse(state.policy_json || '{}'); } catch { policy = {}; }
  return {
    owner_claim_required: ownerRow.user_id == null,
    founder: isFounder(db, user),
    owner_user_id: isFounder(db, user) ? Number(ownerRow.user_id) : null,
    authority_hierarchy: [
      'Founder / Owner (ultimate human authority)',
      'Server-enforced authorization and Founder-approved policy',
      'Human system administrators',
      'Supervisors',
      'Technicians and Engineers',
      'Requesters and Viewers',
    ],
    ai_authority: 'MediCore AI is a constrained service actor. It has no authority above any human role and cannot grant itself permissions.',
    autonomous_execution_available: AUTONOMOUS_EXECUTION_AVAILABLE,
    mode: state.mode,
    ai_enabled: Number(state.enabled) === 1,
    paused: Number(state.paused) === 1,
    founder_away: Number(state.founder_away) === 1,
    founder_away_at: state.founder_away_at,
    permission_profile: policy,
  };
}

function safeTokenMatch(expected, supplied) {
  if (typeof expected !== 'string' || typeof supplied !== 'string' || !expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function claimFounder(db, ctx, body) {
  const ownerRow = owner(db);
  if (ownerRow.user_id != null) throw new GovernanceError(409, 'A Founder has already been claimed for this installation.');
  if (!ctx.user || ctx.user.role !== 'admin' || Number(ctx.user.facility_scope_all) !== 1) {
    throw new GovernanceError(403, 'Only a global administrator may start the one-time Founder claim.');
  }
  const claimToken = process.env.MEDICORE_FOUNDER_CLAIM_TOKEN || '';
  if (claimToken.length < 32) {
    throw new GovernanceError(503, 'Founder claim is not configured. Set MEDICORE_FOUNDER_CLAIM_TOKEN to a strong Windows environment value first.');
  }
  if (!safeTokenMatch(claimToken, String(body.claim_token || ''))) {
    throw new GovernanceError(401, 'Invalid Founder claim credential.');
  }
  const rawUser = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.user.id);
  if (!rawUser || !auth.verifyPassword(String(body.password || ''), rawUser.password_hash)) {
    throw new GovernanceError(401, 'Password re-authentication failed.');
  }
  const at = nowIso();
  db.prepare(`UPDATE medicore_owner_identity
    SET user_id = ?, claimed_at = ?, claimed_by_name = ?, claim_method = 'Secure one-time environment claim', recovery_required = 0, updated_at = ?
    WHERE id = 1`).run(ctx.user.id, at, ctx.user.username, at);
  db.prepare('UPDATE sessions SET reauth_at = ? WHERE token = ?').run(new Date(Date.now() + 15 * 60e3).toISOString(), ctx.token);
  ctx.db = db;
  db.prepare(`INSERT INTO medicore_ai_action_history
    (ts, actor_id, actor_name, actor_type, action, target_type, target_id, result, evidence_json, ip)
    VALUES (?, ?, ?, 'founder', 'founder_claimed', 'user', ?, 'completed', '{}', ?)`)
    .run(at, ctx.user.id, ctx.user.username, String(ctx.user.id), ctx.ip || null);
  return { ok: true, founder_claimed: true };
}

function reauthenticate(db, ctx, body) {
  const rawUser = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.user.id);
  if (!rawUser || !auth.verifyPassword(String(body.password || ''), rawUser.password_hash)) {
    throw new GovernanceError(401, 'Password re-authentication failed.');
  }
  const at = nowIso();
  db.prepare('UPDATE sessions SET reauth_at = ? WHERE token = ?').run(new Date(Date.now() + 15 * 60e3).toISOString(), ctx.token);
  db.prepare(`INSERT INTO medicore_ai_action_history
    (ts, actor_id, actor_name, actor_type, action, target_type, target_id, result, evidence_json, ip)
    VALUES (?, ?, ?, 'system', 'sensitive_reauthentication', 'session', ?, 'completed', '{}', ?)`)
    .run(at, ctx.user.id, ctx.user.username,
      crypto.createHash('sha256').update(String(ctx.token || '')).digest('hex').slice(0, 16),
      ctx.ip || null);
  return { ok: true, reauthenticated_until: new Date(Date.now() + 15 * 60e3).toISOString() };
}

function boundedProfile(value) {
  if (value == null) return { allowed_autonomous_actions: [] };
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new GovernanceError(400, 'AI permission profile must be a JSON object.');
  }
  const keys = Object.keys(value);
  if (keys.some(key => key !== 'allowed_autonomous_actions')) {
    throw new GovernanceError(400, 'Only the approved autonomous-action allowlist can be configured.');
  }
  const actions = value.allowed_autonomous_actions == null ? [] : value.allowed_autonomous_actions;
  if (!Array.isArray(actions) || actions.length > SAFE_AUTONOMOUS_ACTIONS.length
    || actions.some(action => typeof action !== 'string' || !SAFE_AUTONOMOUS_ACTIONS.includes(action))) {
    throw new GovernanceError(400, 'The permission profile contains an unsupported or unsafe action.');
  }
  return { allowed_autonomous_actions: [...new Set(actions)] };
}

function recordAiAction(db, ctx, action, result, evidence) {
  const at = nowIso();
  db.prepare(`INSERT INTO medicore_ai_action_history
    (ts, actor_id, actor_name, actor_type, action, target_type, target_id, result, evidence_json, ip)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(at, ctx.user ? ctx.user.id : null, ctx.user ? ctx.user.username : 'system',
      isFounder(db, ctx.user) ? 'founder' : 'system', action, 'ai_governance', '1', result,
      JSON.stringify(evidence || {}).slice(0, 10000), ctx.ip || null);
}

function control(db, ctx, body) {
  requireFounder(db, ctx.user);
  requireRecentReauth(ctx.user);
  const action = String(body.action || '');
  const state = governance(db);
  const at = nowIso();
  let mode = state.mode;
  let enabled = Number(state.enabled);
  let paused = Number(state.paused);
  let away = Number(state.founder_away);
  let awayAt = state.founder_away_at;
  let profile = {};
  try { profile = JSON.parse(state.policy_json || '{}'); } catch { profile = {}; }

  if (action === 'enable') enabled = 1;
  else if (action === 'disable') enabled = 0;
  else if (action === 'pause') paused = 1;
  else if (action === 'resume') paused = 0;
  else if (action === 'set_mode') {
    mode = String(body.mode || '');
    if (!['assistant', 'supervised', 'founder_autonomous'].includes(mode)) throw new GovernanceError(400, 'Invalid AI operating mode.');
    if (mode === 'founder_autonomous') {
      if (away !== 1) throw new GovernanceError(409, 'Founder Away must be active before selecting delegated mode.');
      throw new GovernanceError(409, 'Autonomous mode is unavailable until a verified task executor, approval gates, audit trail, cancellation and rollback are implemented.');
    }
  } else if (action === 'set_permission_profile') {
    profile = boundedProfile(body.permission_profile);
  } else if (action === 'founder_away') {
    profile = body.permission_profile == null ? profile : boundedProfile(body.permission_profile);
    away = 1;
    awayAt = at;
  } else if (action === 'take_back_control') {
    away = 0;
    awayAt = null;
    paused = 1;
    mode = 'assistant';
  } else {
    throw new GovernanceError(400, 'Invalid governance action.');
  }

  db.prepare(`UPDATE medicore_ai_governance
    SET mode = ?, enabled = ?, paused = ?, founder_away = ?, founder_away_at = ?, policy_json = ?, updated_at = ?, updated_by_id = ?, updated_by_name = ?
    WHERE id = 1`).run(mode, enabled, paused, away, awayAt, JSON.stringify(profile), at, ctx.user.id, ctx.user.username);
  recordAiAction(db, ctx, action, 'completed', { mode, enabled: enabled === 1, paused: paused === 1, founder_away: away === 1 });
  return status(db, ctx.user);
}

function aiActionPermitted(db, user, action) {
  const state = governance(db);
  if (Number(state.enabled) !== 1 || Number(state.paused) === 1) return false;
  let profile = {};
  try { profile = JSON.parse(state.policy_json || '{}'); } catch { return false; }
  if (state.mode === 'assistant') return ['answer', 'draft', 'read', 'test'].includes(action);
  if (state.mode === 'supervised') return ['answer', 'draft', 'read', 'prepare', 'recommend', 'report', 'test'].includes(action);
  if (state.mode === 'founder_autonomous') {
    if (!AUTONOMOUS_EXECUTION_AVAILABLE) return false;
    if (Number(state.founder_away) !== 1 || !isFounder(db, user)) return false;
    const allowed = Array.isArray(profile.allowed_autonomous_actions) ? profile.allowed_autonomous_actions : [];
    return SAFE_AUTONOMOUS_ACTIONS.includes(action) && allowed.includes(action);
  }
  return false;
}

module.exports = {
  GovernanceError,
  owner,
  isFounder,
  governance,
  status,
  claimFounder,
  reauthenticate,
  control,
  aiActionPermitted,
  AUTONOMOUS_EXECUTION_AVAILABLE,
  SAFE_AUTONOMOUS_ACTIONS,
};
