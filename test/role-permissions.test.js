// MediCore CMMS AI - role and permission regression tests
// Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { entities, ROLES } = require('../server/schema');
const { can } = require('../server/lib/auth');
const logic = require('../server/lib/logic');

const user = role => ({ id: 1, username: 'test-user', role });

test('declared roles are stable and include the requester portal role', () => {
  assert.deepEqual(ROLES, ['admin', 'supervisor', 'technician', 'requester', 'viewer']);
});

test('requester can read only the limited request-facing entities', () => {
  const requester = user('requester');
  assert.equal(can(requester, entities.departments, 'read'), true);
  assert.equal(can(requester, entities.service_requests, 'read'), true);
  for (const name of ['assets', 'work_orders', 'users', 'parts', 'procedures', 'recalls']) {
    assert.equal(can(requester, entities[name], 'read'), false, `requester must not read ${name}`);
  }
  for (const entity of Object.values(entities)) {
    assert.equal(can(requester, entity, 'write'), false, `requester must not write ${entity.name}`);
    assert.equal(can(requester, entity, 'delete'), false, `requester must not delete ${entity.name}`);
  }
});

test('viewer is read-only across operational entities', () => {
  const viewer = user('viewer');
  for (const name of ['assets', 'work_orders', 'pm_schedules', 'procedures', 'parts', 'medicore_rounds']) {
    if (!entities[name]) continue;
    assert.equal(can(viewer, entities[name], 'read'), true, `viewer should read ${name}`);
    assert.equal(can(viewer, entities[name], 'write'), false, `viewer must not write ${name}`);
    assert.equal(can(viewer, entities[name], 'delete'), false, `viewer must not delete ${name}`);
  }
});

test('viewer cannot complete a test run', () => {
  let databaseAccessed = false;
  const ctx = { user: user('viewer'), db: { prepare() { databaseAccessed = true; throw new Error('unexpected database access'); } } };
  assert.throws(() => logic.completeRun(ctx, 1, {}), error => error.status === 403);
  assert.equal(databaseAccessed, false);
});

test('technician can maintain operational records but cannot perform manager-only deletion', () => {
  const technician = user('technician');
  for (const name of ['assets', 'work_orders', 'pm_schedules', 'procedures', 'parts']) {
    assert.equal(can(technician, entities[name], 'read'), true);
    assert.equal(can(technician, entities[name], 'write'), true, `technician should write ${name}`);
    assert.equal(can(technician, entities[name], 'delete'), false, `technician must not delete ${name}`);
  }
  assert.equal(can(technician, entities.users, 'write'), false);
});

test('supervisor can manage maintenance records but cannot administer user accounts', () => {
  const supervisor = user('supervisor');
  for (const name of ['assets', 'work_orders', 'pm_schedules', 'procedures', 'parts']) {
    assert.equal(can(supervisor, entities[name], 'write'), true);
    assert.equal(can(supervisor, entities[name], 'delete'), true);
  }
  assert.equal(can(supervisor, entities.users, 'write'), false);
  assert.equal(can(supervisor, entities.users, 'delete'), false);
});

test('administrator has explicit access to user administration and core records', () => {
  const admin = user('admin');
  for (const name of ['users', 'assets', 'work_orders', 'pm_schedules', 'procedures', 'parts']) {
    assert.equal(can(admin, entities[name], 'read'), true);
    assert.equal(can(admin, entities[name], 'write'), true);
    assert.equal(can(admin, entities[name], 'delete'), true);
  }
});

test('unauthenticated users are denied every entity action', () => {
  for (const entity of Object.values(entities)) {
    for (const action of ['read', 'write', 'delete']) {
      assert.equal(can(null, entity, action), false);
    }
  }
});
