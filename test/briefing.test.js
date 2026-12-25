'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { compose } = require('../server/lib/briefing');

const now = Date.parse('2026-12-24T12:00:00Z');
const base = { asset: { asset_tag: 'RGH-1', description: 'Pump', status: 'Active', status_ar: 'نشط' }, openWos: [], lastDone: null, openStop: null, nextPm: null, now };

test('briefing says what happened to the device, in Arabic and English', () => {
  const d = { ...base, openStop: { reason: 'noise', stopped_at: '2026-12-22T12:00:00Z' },
    openWos: [{ wo_number: 'WO-1', problem: 'noise' }], lastDone: { type: 'PM', work_performed: 'battery replaced', completed_at: '2026-12-01T00:00:00Z' }, nextPm: '2026-12-01' };
  const ar = compose(d, 'ar'), en = compose(d, 'en');
  assert.match(ar, /متوقف منذ قبل 2 يوماً|متوقف منذ/); assert.match(ar, /WO-1/); assert.match(ar, /متأخرة/);
  assert.match(en, /stopped since 2 days ago/); assert.match(en, /battery replaced/); assert.match(en, /overdue/);
});
test('briefing for a quiet device', () => {
  assert.match(compose(base, 'en'), /no open work orders/);
  assert.match(compose(base, 'en'), /No completed maintenance/);
});

test('health score lists every deduction', () => {
  const { health } = require('../server/lib/briefing');
  assert.equal(health(base).score, 100);
  const h = health({ ...base, openStop: { reason: 'x', stopped_at: 'x' }, openWos: [{}, {}], nextPm: '2026-01-01' });
  assert.equal(h.score, 100 - 40 - 20 - 20); assert.equal(h.factors.length, 3);
});
