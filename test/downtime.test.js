// MediCore CMMS - equipment downtime summary: pure calculation with fixed times.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { summarize } = require('../server/lib/downtime');

const H = 3600e3;
const now = Date.parse('2026-12-20T12:00:00Z');
const iso = t => new Date(t).toISOString();

test('downtime: finished repairs give MTTR, open stops count to now, period is clipped', () => {
  const rows = [
    { asset_id: 1, asset_tag: 'PUMP-1', description: 'Infusion pump', reason: 'no flow', stopped_at: iso(now - 10 * H), restored_at: iso(now - 6 * H) }, // 4h repair
    { asset_id: 1, asset_tag: 'PUMP-1', description: 'Infusion pump', reason: 'alarm', stopped_at: iso(now - 3 * H), restored_at: iso(now - 1 * H) },   // 2h repair
    { asset_id: 2, asset_tag: 'ECG-9', description: 'ECG', reason: 'burnt board', stopped_at: iso(now - 5 * H), restored_at: null },                    // still stopped, 5h
    // began 40 days ago, finished 29 days ago: 1 day falls inside the 30-day window, the full 11 days is the repair length
    { asset_id: 3, asset_tag: 'OLD-1', description: 'Old unit', reason: 'long', stopped_at: iso(now - 40 * 24 * H), restored_at: iso(now - 29 * 24 * H) },
  ];
  const s = summarize(rows, now, 30);
  const pump = s.assets.find(a => a.asset_id === 1);
  assert.equal(pump.stops, 2);
  assert.equal(pump.downtime_hours, 6);
  assert.equal(pump.mttr_hours, 3);
  assert.equal(pump.currently_stopped, false);
  assert.equal(pump.last_reason, 'alarm');

  const ecg = s.assets.find(a => a.asset_id === 2);
  assert.equal(ecg.currently_stopped, true);
  assert.equal(ecg.downtime_hours, 5);
  assert.equal(ecg.mttr_hours, null);

  const old = s.assets.find(a => a.asset_id === 3);
  assert.equal(old.downtime_hours, 24, 'only the part inside the window counts');
  assert.equal(old.mttr_hours, 264, 'the repair itself is its full length');

  assert.equal(s.totals.stops, 4);
  assert.equal(s.totals.downtime_hours, 35);
  assert.equal(s.totals.mttr_hours, 90, 'average over every finished repair: (4 + 2 + 264) / 3');
  assert.equal(s.totals.currently_stopped, 1);
});

test('downtime: a stop that starts before the window and ends after it counts only the inside part', () => {
  const rows = [{ asset_id: 7, asset_tag: 'X', description: 'x', reason: 'r', stopped_at: iso(now - 40 * 24 * H), restored_at: iso(now - 20 * 24 * H) }];
  const s = summarize(rows, now, 30);
  assert.equal(s.assets[0].downtime_hours, 240);   // 10 days inside the window
  assert.equal(s.assets[0].mttr_hours, 480);       // 20 days full repair length
});

test('downtime: a stop that ended before the window is ignored', () => {
  const rows = [{ asset_id: 8, asset_tag: 'Y', description: 'y', reason: 'r', stopped_at: iso(now - 60 * 24 * H), restored_at: iso(now - 50 * 24 * H) }];
  const s = summarize(rows, now, 30);
  assert.deepEqual(s.assets, []);
  assert.equal(s.totals.stops, 0);
});

test('downtime: empty input gives empty totals', () => {
  const s = summarize([], now, 90);
  assert.deepEqual(s.totals, { stops: 0, downtime_hours: 0, mttr_hours: null, currently_stopped: 0 });
  assert.deepEqual(s.assets, []);
});
