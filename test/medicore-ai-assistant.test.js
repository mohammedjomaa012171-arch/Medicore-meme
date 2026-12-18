'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../server/lib/medicore-ai-assistant');

test('MediCore AI question validation rejects empty and oversized prompts', () => {
  assert.throws(() => ai.validateQuestion('short'), { status: 400 });
  assert.throws(() => ai.validateQuestion('x'.repeat(1501)), { status: 400 });
  assert.equal(ai.validateQuestion('What should I inspect first?'), 'What should I inspect first?');
});

test('AI context includes technical evidence and excludes serial numbers and patient data fields', () => {
  const context = ai.buildEquipmentContext({
    asset_tag: 'ICU-001',
    asset_description: 'Patient monitor',
    serial_number: 'SERIAL-SECRET',
    manufacturer: 'Example Medical',
    model: 'Monitor X',
    device_category: 'Patient Monitor',
    asset_criticality: 'High',
    asset_status: 'Active',
    review_priority: 'High Review',
    priority_points: 75,
    rule_version: '1.0',
    evidence: [{ code: 'PM_OVERDUE', label: 'Preventive maintenance overdue', detail: 'Due 2026-11-01', points: 30 }],
    recommendations: ['Review overdue preventive maintenance.'],
    overdue_pm_count: 1,
    earliest_overdue_pm: '2026-11-01',
    open_recall_count: 0,
    latest_round_status: 'Needs Attention',
    latest_round_findings: 'Battery alarm observed.',
    latest_round_date: '2026-12-17',
  });
  const serialized = JSON.stringify(context);
  assert.match(serialized, /PM_OVERDUE/);
  assert.doesNotMatch(serialized, /SERIAL-SECRET|Battery alarm observed|Patient monitor/);
  assert.doesNotMatch(serialized, /asset_tag|equipment_description|latest_inspection_findings/);
  assert.doesNotMatch(serialized, /patient_name|medical_record_number|clinical_notes/i);
});

test('AI context rejects a missing equipment record', () => {
  assert.throws(() => ai.buildEquipmentContext(null), { status: 404 });
});
