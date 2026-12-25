'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const knowledge = require('../server/lib/medicore-ai-knowledge');
const ai = require('../server/lib/medicore-ai-assistant');

test('curated equipment knowledge matches common Arabic and English device categories', () => {
  const ventilator = knowledge.findDeviceKnowledge({ device_category: 'جهاز تنفس صناعي' });
  assert.equal(ventilator.type, 'Ventilator');
  assert.equal(ventilator.detail_level, 'curated');
  assert.ok(ventilator.checks_ar.length >= 3);
  assert.match(ventilator.caution_ar, /إنذار|الخدمة/);

  const monitor = knowledge.findDeviceKnowledge({ device_category: 'Patient Monitor' });
  assert.equal(monitor.type, 'Patient Monitor');
  assert.match(monitor.purpose_ar, /مؤشرات فسيولوجية/);
});

test('the built-in device reference covers less common equipment categories too', () => {
  const incubator = knowledge.findDeviceKnowledge({ device_category: 'Infant Incubator' });
  assert.equal(incubator.type, 'Infant Incubator');
  assert.equal(incubator.detail_level, 'reference-only');
  assert.ok(incubator.typical_tests_from_reference);
  assert.match(incubator.caution_ar, /دليل الشركة المصنعة/);
  assert.equal(knowledge.REFERENCE_TYPE_COUNT >= 40, true);
});

test('unknown device categories do not receive invented reference information', () => {
  assert.equal(knowledge.findDeviceKnowledge({ device_category: 'Unknown Experimental Device' }), null);
  assert.equal(knowledge.findDeviceKnowledge({ device_category: '' }), null);
});

test('AI equipment context includes versioned device knowledge without adding identifying fields', () => {
  const context = ai.buildEquipmentContext({
    device_category: 'Patient Monitor',
    manufacturer: 'Example',
    model: 'Monitor Z',
    serial_number: 'SERIAL-DO-NOT-SEND',
    asset_tag: 'TAG-DO-NOT-SEND',
    asset_status: 'Active',
    evidence: [],
    recommendations: [],
  });
  assert.equal(context.equipment.reference_knowledge.type, 'Patient Monitor');
  assert.equal(context.equipment.reference_knowledge.version, knowledge.VERSION);
  const serialized = JSON.stringify(context);
  assert.doesNotMatch(serialized, /SERIAL-DO-NOT-SEND|TAG-DO-NOT-SEND/);
});
