'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbm = require('../server/db');
const auth = require('../server/lib/auth');
const governance = require('../server/lib/medicore-ai-governance');

test('Founder claim is one-time and ordinary administrators cannot claim authority', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-governance-'));
  const db = dbm.open(dir);
  try {
    const password = 'FounderPassword123';
    const result = db.prepare(`INSERT INTO users
      (username, full_name, role, email, active, password_hash, facility_scope_all)
      VALUES (?, ?, 'admin', ?, 1, ?, 1)`)
      .run('owner', 'Founder Test', 'owner@example.test', auth.hashPassword(password));
    const userId = Number(result.lastInsertRowid);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const ctx = { db, user: { ...user, reauth_at: null }, token: 'test-token', ip: '127.0.0.1' };

    const previousToken = process.env.MEDICORE_FOUNDER_CLAIM_TOKEN;
    process.env.MEDICORE_FOUNDER_CLAIM_TOKEN = '0123456789abcdef0123456789abcdef';
    try {
      assert.throws(
        () => governance.claimFounder(db, ctx, { claim_token: 'wrong', password }),
        { status: 401 },
      );
      const claimed = governance.claimFounder(db, ctx, {
        claim_token: '0123456789abcdef0123456789abcdef',
        password,
      });
      assert.equal(claimed.founder_claimed, true);
      assert.equal(governance.isFounder(db, ctx.user), true);
      assert.throws(
        () => governance.claimFounder(db, ctx, {
          claim_token: '0123456789abcdef0123456789abcdef',
          password,
        }),
        { status: 409 },
      );
      assert.equal(governance.status(db, ctx.user).owner_claim_required, false);
    } finally {
      if (previousToken === undefined) delete process.env.MEDICORE_FOUNDER_CLAIM_TOKEN;
      else process.env.MEDICORE_FOUNDER_CLAIM_TOKEN = previousToken;
    }
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Founder control requires Founder identity and recent re-authentication', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-governance-'));
  const db = dbm.open(dir);
  try {
    const ordinary = { id: 9001, username: 'admin', role: 'admin', facility_scope_all: 1 };
    assert.throws(
      () => governance.control(db, { user: ordinary, ip: '127.0.0.1' }, { action: 'disable' }),
      { status: 403 },
    );

    const result = db.prepare(`INSERT INTO users
      (username, full_name, role, email, active, password_hash, facility_scope_all)
      VALUES (?, ?, 'admin', ?, 1, ?, 1)`)
      .run('founder', 'Founder', 'founder@example.test', auth.hashPassword('FounderPassword123'));
    const founderId = Number(result.lastInsertRowid);
    db.prepare(`UPDATE medicore_owner_identity
      SET user_id = ?, claimed_at = ?, claimed_by_name = 'founder', claim_method = 'Test', recovery_required = 0, updated_at = ?
      WHERE id = 1`).run(founderId, new Date().toISOString(), new Date().toISOString());
    const founder = { id: founderId, username: 'founder', role: 'admin', facility_scope_all: 1, reauth_at: null };
    assert.throws(
      () => governance.control(db, { user: founder, ip: '127.0.0.1' }, { action: 'pause' }),
      { status: 428 },
    );

    founder.reauth_at = new Date(Date.now() + 10 * 60e3).toISOString();
    const status = governance.control(db, { user: founder, ip: '127.0.0.1' }, { action: 'pause' });
    assert.equal(status.paused, true);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Founder-delegated autonomy is deny-by-default and does not permit write actions', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-governance-'));
  const db = dbm.open(dir);
  try {
    const founder = { id: 77, username: 'founder', role: 'admin', facility_scope_all: 1 };
    const inserted = db.prepare(`INSERT INTO users
      (username, full_name, role, email, active, password_hash, facility_scope_all)
      VALUES (?, ?, 'admin', ?, 1, ?, 1)`)
      .run('founder-auto', 'Founder Auto', 'founder-auto@example.test', auth.hashPassword('FounderPassword123'));
    const founderId = Number(inserted.lastInsertRowid);
    founder.id = founderId;
    db.prepare(`UPDATE medicore_owner_identity
      SET user_id = ?, claimed_at = ?, claimed_by_name = 'founder', claim_method = 'Test', updated_at = ?
      WHERE id = 1`).run(founderId, new Date().toISOString(), new Date().toISOString());
    db.prepare(`UPDATE medicore_ai_governance
      SET mode = 'founder_autonomous', enabled = 1, paused = 0, founder_away = 1,
      policy_json = ?, updated_at = ? WHERE id = 1`)
      .run(JSON.stringify({ allowed_autonomous_actions: ['monitor', 'draft', 'test', 'document', 'report'] }), new Date().toISOString());

    assert.equal(governance.aiActionPermitted(db, founder, 'monitor'), true);
    assert.equal(governance.aiActionPermitted(db, founder, 'draft'), true);
    assert.equal(governance.aiActionPermitted(db, founder, 'approve'), false);
    assert.equal(governance.aiActionPermitted(db, founder, 'close_work_order'), false);
    assert.equal(governance.aiActionPermitted(db, founder, 'change_equipment_status'), false);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
