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
    work_order_history_count: 8,
    completed_work_order_count: 6,
    latest_completed_work_order_type: 'Corrective',
    latest_completed_work_order_at: '2026-12-10T10:00:00.000Z',
    maintenance_trend: {
      status: 'Pattern To Review',
      method: 'Descriptive work-order trend indicators; not a predictive model or failure probability.',
      recent_90_day_count: 3,
      preceding_90_day_count: 1,
      most_repeated_failure_code_365_days: 'Battery',
      most_repeated_failure_code_count_365_days: 2,
      signals: [{ code: 'REPEATED_RECORDED_FAILURE_CODE', label: 'Repeated recorded failure code', detail: 'Battery appears on 2 completed corrective work orders in the last 365 days.' }],
    },
  });
  const serialized = JSON.stringify(context);
  assert.match(serialized, /PM_OVERDUE/);
  assert.match(serialized, /"total_count":8/);
  assert.match(serialized, /"completed_count":6/);
  assert.match(serialized, /"latest_completed_type":"Corrective"/);
  assert.match(serialized, /REPEATED_RECORDED_FAILURE_CODE/);
  assert.match(serialized, /"recent_90_day_count":3/);
  assert.match(serialized, /not a predictive model/);
  assert.doesNotMatch(serialized, /SERIAL-SECRET|Battery alarm observed|Patient monitor/);
  assert.doesNotMatch(serialized, /work_order_number|work_order_id|requested_by|problem/);
  assert.doesNotMatch(serialized, /asset_tag|equipment_description|latest_inspection_findings/);
  assert.doesNotMatch(serialized, /patient_name|medical_record_number|clinical_notes/i);
});

test('AI context rejects a missing equipment record', () => {
  assert.throws(() => ai.buildEquipmentContext(null), { status: 404 });
});

test('AI assistant requires explicit per-request external data-sharing consent', async () => {
  let providerCalled = false;
  await assert.rejects(
    ai.ask(
      { user: { id: 9002, username: 'biomed', role: 'technician' } },
      { asset_id: 91, question: 'What should I inspect first?' },
      { list() { throw new Error('Review lookup must not run without consent'); } },
      async () => { providerCalled = true; return { answer: 'No', model: 'test' }; },
    ),
    { status: 400 },
  );
  assert.equal(providerCalled, false);
});

test('AI assistant stays disabled and makes no provider call without a server key', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.MEDICORE_AI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const ctx = { user: { id: 1, username: 'admin', role: 'admin' } };
    assert.equal(ai.status(ctx).enabled, false);
    await assert.rejects(
      ai.ask(ctx, { asset_id: 1, question: 'What should be inspected first?', external_ai_consent: true }, {
        list() { throw new Error('Review lookup must not run while AI is disabled'); },
      }),
      { status: 503 },
    );
  } finally {
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('AI assistant rejects non-biomedical roles', () => {
  assert.throws(() => ai.status({ user: { role: 'requester' } }), { status: 403 });
});

test('AI assistance writes a non-sensitive audit event without storing the prompt', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  process.env.MEDICORE_AI_API_KEY = 'test-key-not-used-by-mocked-provider';
  delete process.env.OPENAI_API_KEY;
  const auditRows = [];
  const ctx = {
    user: { id: 9001, username: 'biomed', role: 'technician' },
    db: { prepare(sql) { return { run(...params) { auditRows.push({ sql, params }); } }; } },
  };
  const item = {
    asset_id: 91,
    manufacturer: 'Example Medical',
    model: 'Monitor X',
    device_category: 'Patient Monitor',
    asset_criticality: 'High',
    asset_status: 'Active',
    review_priority: 'Review',
    priority_points: 35,
    rule_version: '1.0',
    evidence: [{ code: 'OVERDUE_PM', label: 'Preventive maintenance is overdue', points: 25 }],
    recommendations: ['Review the overdue PM schedule.'],
  };
  try {
    const result = await ai.ask(ctx, {
      asset_id: 91,
      question: 'What checks should be completed first?',
      external_ai_consent: true,
    }, { list: () => ({ items: [item] }) }, async () => ({
      answer: 'Verify the approved maintenance procedure.',
      model: 'test-model',
    }));
    assert.equal(result.advisory_only, true);
    assert.equal(auditRows.length, 1);
    assert.match(auditRows[0].sql, /INSERT INTO audit_log/);
    assert.equal(auditRows[0].params[3], 'ai-assist');
    assert.equal(auditRows[0].params[4], 'assets');
    assert.equal(auditRows[0].params[5], 91);
    assert.doesNotMatch(JSON.stringify(auditRows[0].params), /What checks should be completed first/);
    assert.match(auditRows[0].params[7], /OVERDUE_PM/);
  } finally {
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});
