'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../server/lib/medicore-ai-assistant');
const knowledge = require('../server/lib/medicore-ai-knowledge');
const { analyzeMaintenanceTrend, summarizeFailurePatterns } = require('../server/lib/medicore-engineering-review');

test('MediCore AI question validation rejects empty and oversized prompts', () => {
  assert.throws(() => ai.validateQuestion('short'), { status: 400 });
  assert.throws(() => ai.validateQuestion('x'.repeat(1501)), { status: 400 });
  assert.equal(ai.validateQuestion('What should I inspect first?'), 'What should I inspect first?');
  assert.equal(ai.questionHasPatientIdentifiers('What should I inspect on the patient monitor?'), false);
  assert.equal(ai.questionHasPatientIdentifiers('Please review patient MRN 12345678.'), true);
  assert.equal(ai.questionHasPatientIdentifiers('Contact nurse@example.test about the device.'), true);
  assert.equal(ai.questionHasPatientIdentifiers('Review device 123456789012.'), true);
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
    evidence: [{ code: 'PM_OVERDUE', label: 'Preventive maintenance overdue', detail: 'Patient Jane Doe, MRN 12345678, reported a battery alarm.', points: 30 }],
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
  assert.match(serialized, /\"category\":\"Patient Monitor\"/);
  assert.doesNotMatch(serialized, /SERIAL-SECRET|Battery alarm observed|Patient Jane Doe|12345678|battery alarm/i);
  assert.doesNotMatch(serialized, /work_order_number|work_order_id|requested_by|problem/);
  assert.doesNotMatch(serialized, /asset_tag|equipment_description|latest_inspection_findings/);
  assert.doesNotMatch(serialized, /patient_name|medical_record_number|clinical_notes/i);
});

test('AI context rejects a missing equipment record', () => {
  assert.throws(() => ai.buildEquipmentContext(null), { status: 404 });
});

test('AI assistant stays local unless external data sharing is explicitly approved', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  process.env.MEDICORE_AI_API_KEY = 'test-key-not-used';
  delete process.env.OPENAI_API_KEY;
  let providerCalled = false;
  const ctx = {
    user: { id: 9002, username: 'biomed', role: 'technician' },
    db: { prepare() { return { run() {} }; } },
  };
  const item = {
    asset_id: 91, manufacturer: 'Example Medical', model: 'Monitor X',
    device_category: 'Patient Monitor', asset_criticality: 'High',
    asset_status: 'Active', review_priority: 'High Review',
    evidence: [{ code: 'OVERDUE_PM', label: 'Preventive maintenance overdue', detail: 'One schedule is overdue.' }],
    recommendations: ['Review the approved preventive-maintenance procedure.'],
    overdue_pm_count: 1,
  };
  try {
    const result = await ai.ask(ctx, {
      asset_id: 91, question: 'What should I inspect first?', external_ai_consent: false,
    }, { list: () => ({ items: [item] }) }, async () => {
      providerCalled = true;
      return { answer: 'External response', model: 'test' };
    });
    assert.equal(providerCalled, false);
    assert.equal(result.mode, 'offline');
    assert.equal(result.external_data_shared, false);
    assert.match(result.answer, /Offline rules|local guidance/i);
    assert.match(result.answer, /OVERDUE_PM|Preventive maintenance overdue/);
  } finally {
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('AI assistant provides offline guidance without an API key', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  delete process.env.MEDICORE_AI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  const ctx = {
    user: { id: 9003, username: 'admin', role: 'admin' },
    db: { prepare() { return { run() {} }; } },
  };
  const item = {
    asset_id: 92, manufacturer: 'Example Medical', model: 'Monitor Y',
    device_category: 'Patient Monitor', asset_status: 'Active',
    review_priority: 'Routine', evidence: [], recommendations: [],
  };
  try {
    const status = ai.status(ctx);
    assert.equal(status.enabled, true);
    assert.equal(status.mode, 'offline');
    assert.equal(status.external_provider_configured, false);
    const result = await ai.ask(ctx, {
      asset_id: 92, question: 'How should this device be checked?', external_ai_consent: false,
    }, { list: () => ({ items: [item] }) }, async () => {
      throw new Error('External provider must not be called in offline mode.');
    });
    assert.equal(result.mode, 'offline');
    assert.equal(result.external_data_shared, false);
    assert.match(result.answer, /does not prove|لا يثبت/);
  } finally {
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('AI assistant uses the external provider only after explicit per-request consent', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  process.env.MEDICORE_AI_API_KEY = 'test-key-not-used';
  delete process.env.OPENAI_API_KEY;
  const ctx = {
    user: { id: 9004, username: 'biomed', role: 'technician' },
    db: { prepare() { return { run() {} }; } },
  };
  const item = { asset_id: 93, evidence: [], recommendations: [] };
  try {
    let providerCalled = false;
    await assert.rejects(ai.ask(ctx, {
      asset_id: 93, question: 'Review patient MRN 12345678 for this device.',
      external_ai_consent: true,
    }, { list: () => ({ items: [item] }) }, async () => {
      providerCalled = true;
      return { answer: 'Must not be sent', model: 'test-model' };
    }), { status: 400 });
    assert.equal(providerCalled, false, 'obvious patient identifiers must be rejected before external inference');
    const result = await ai.ask(ctx, {
      asset_id: 93, question: 'What should I inspect first?', external_ai_consent: true,
    }, { list: () => ({ items: [item] }) }, async () => {
      providerCalled = true;
      return { answer: 'Verified provider response', model: 'test-model' };
    });
    assert.equal(providerCalled, true);
    assert.equal(result.mode, 'external');
    assert.equal(result.external_data_shared, true);
  } finally {
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('external AI receives approved excerpts without internal source URLs or identifiers', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const originalRetrieve = knowledge.retrieve;
  process.env.MEDICORE_AI_API_KEY = 'test-key-not-used';
  delete process.env.OPENAI_API_KEY;
  knowledge.retrieve = () => ({
    results: [{
      domain_id: 'KD-03',
      source_title: 'Approved ventilator service manual',
      publisher: 'Example OEM',
      source_revision: 'Rev 3',
      source_url: 'https://internal.example.test/private/manual.pdf',
      document_ref: 'INTERNAL-DOC-SECRET-991',
      page_ref: 'Page 12',
      section_ref: 'Section 4.2',
      content_sha256: 'private-integrity-hash',
      excerpt: 'Inspect the device according to the approved service procedure.',
    }],
    citations: [{ title: 'Approved ventilator service manual', url: 'https://internal.example.test/private/manual.pdf' }],
    search_mode: 'approved-chunk lexical retrieval',
  });
  const ctx = {
    user: { id: 9011002, username: 'external-minimization-test', role: 'technician', facility_id: 1, facility_scope_all: 0 },
    db: { prepare() { return { run() {} }; } },
  };
  const item = { asset_id: 97, manufacturer: 'Example Medical', model: 'Ventilator X',
    device_category: 'Ventilator', evidence: [], recommendations: [] };
  try {
    let sentContext;
    const result = await ai.ask(ctx, {
      asset_id: 97, question: 'What should I inspect on the ventilator?', external_ai_consent: true,
    }, { list: () => ({ items: [item] }) }, async (_question, context) => {
      sentContext = context;
      return { answer: 'Follow the approved excerpt.', model: 'test-model' };
    });
    assert.equal(result.mode, 'external');
    assert.equal(sentContext.knowledge_evidence[0].excerpt, 'Inspect the device according to the approved service procedure.');
    assert.equal('source_url' in sentContext.knowledge_evidence[0], false);
    assert.equal('document_ref' in sentContext.knowledge_evidence[0], false);
    assert.equal('content_sha256' in sentContext.knowledge_evidence[0], false);
    assert.equal('publisher' in sentContext.knowledge_evidence[0], false);
  } finally {
    knowledge.retrieve = originalRetrieve;
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('AI assistant blocks external sharing when retrieved knowledge contains patient identifiers', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const originalRetrieve = knowledge.retrieve;
  process.env.MEDICORE_AI_API_KEY = 'test-key-not-used';
  delete process.env.OPENAI_API_KEY;
  let providerCalled = false;
  knowledge.retrieve = () => ({
    results: [{
      source_title: 'Imported engineering note',
      excerpt: 'Patient MRN: 12345678 was included in this extracted text.',
    }],
    citations: [],
  });
  const ctx = {
    user: { id: 9010, username: 'biomed', role: 'technician', facility_id: 1, facility_scope_all: 0 },
    db: { prepare() { return { run() {} }; } },
  };
  const item = { asset_id: 95, manufacturer: 'Example Medical', model: 'Monitor Z',
    device_category: 'Patient Monitor', evidence: [], recommendations: [] };
  try {
    await assert.rejects(ai.ask(ctx, {
      asset_id: 95, question: 'What should I inspect first?', external_ai_consent: true,
    }, { list: () => ({ items: [item] }) }, async () => {
      providerCalled = true;
      return { answer: 'Must not be sent', model: 'test-model' };
    }), { status: 400 });
    assert.equal(providerCalled, false, 'retrieved knowledge with patient identifiers must not be sent externally');
  } finally {
    knowledge.retrieve = originalRetrieve;
    if (previousMedicoreKey === undefined) delete process.env.MEDICORE_AI_API_KEY;
    else process.env.MEDICORE_AI_API_KEY = previousMedicoreKey;
    if (previousOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousOpenAiKey;
  }
});

test('AI request rate limit runs before review and knowledge retrieval', async () => {
  const previousMedicoreKey = process.env.MEDICORE_AI_API_KEY;
  const previousOpenAiKey = process.env.OPENAI_API_KEY;
  const originalRetrieve = knowledge.retrieve;
  delete process.env.MEDICORE_AI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  let retrievalCalls = 0;
  knowledge.retrieve = () => {
    retrievalCalls += 1;
    return { results: [], citations: [], search_mode: 'approved-chunk lexical retrieval' };
  };
  const ctx = {
    user: { id: 9911001, username: 'rate-test', role: 'technician', facility_id: 1, facility_scope_all: 0 },
    db: { prepare() { return { run() {} }; } },
  };
  const item = { asset_id: 96, manufacturer: 'Example Medical', model: 'Monitor Rate',
    device_category: 'Patient Monitor', evidence: [], recommendations: [] };
  try {
    for (let i = 0; i < 10; i += 1) {
      const result = await ai.ask(ctx, {
        asset_id: 96, question: 'What should I inspect first?', external_ai_consent: false,
      }, { list: () => ({ items: [item] }) });
      assert.equal(result.mode, 'offline');
    }
    await assert.rejects(ai.ask(ctx, {
      asset_id: 96, question: 'What should I inspect first?', external_ai_consent: false,
    }, { list: () => ({ items: [item] }) }), { status: 429 });
    assert.equal(retrievalCalls, 10, 'the rejected eleventh request must stop before knowledge retrieval');
  } finally {
    knowledge.retrieve = originalRetrieve;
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

test('maintenance trend reports insufficient history without enough completed corrective work', () => {
  const result = analyzeMaintenanceTrend({
    completed_corrective_wo_180_days: 1,
    corrective_wo_last_90_days: 1,
    corrective_wo_previous_90_days: 0,
  });
  assert.equal(result.status, 'Insufficient History');
  assert.deepEqual(result.signals, []);
  assert.match(result.method, /not a predictive model/);
});

test('maintenance trend identifies a repeated recorded failure code', () => {
  const result = analyzeMaintenanceTrend({
    completed_corrective_wo_180_days: 3,
    corrective_wo_last_90_days: 1,
    corrective_wo_previous_90_days: 1,
    top_failure_code_365_days: 'Battery',
    top_failure_code_count_365_days: 2,
  });
  assert.equal(result.status, 'Pattern To Review');
  assert.equal(result.signals[0].code, 'REPEATED_RECORDED_FAILURE_CODE');
  assert.match(result.signals[0].detail, /Battery.*2 completed corrective work orders/);
});

test('maintenance trend compares consecutive 90-day periods descriptively', () => {
  const result = analyzeMaintenanceTrend({
    completed_corrective_wo_180_days: 5,
    corrective_wo_last_90_days: 4,
    corrective_wo_previous_90_days: 1,
  });
  assert.equal(result.status, 'Pattern To Review');
  assert.equal(result.signals[0].code, 'RECENT_CORRECTIVE_ACTIVITY_INCREASE');
  assert.match(result.signals[0].detail, /4.*versus 1/);
  assert.match(result.method, /not a predictive model/);
  assert.doesNotMatch(JSON.stringify(result.signals), /failure probability|predicted failure date/i);
});

test('maintenance trend does not flag stable or lower recent counts', () => {
  const result = analyzeMaintenanceTrend({
    completed_corrective_wo_180_days: 4,
    corrective_wo_last_90_days: 2,
    corrective_wo_previous_90_days: 2,
    top_failure_code_count_365_days: 1,
  });
  assert.equal(result.status, 'No Clear Increase Detected');
  assert.deepEqual(result.signals, []);
});

test('maintenance trend safely handles missing or malformed counts', () => {
  const result = analyzeMaintenanceTrend({ corrective_wo_last_90_days: -3, top_failure_code_count_365_days: 'invalid' });
  assert.equal(result.status, 'Insufficient History');
  assert.equal(result.recent_90_day_count, 0);
  assert.equal(result.most_repeated_failure_code_count_365_days, 0);
});

test('failure patterns group by recorded device model and retain top coded failures', () => {
  const result = summarizeFailurePatterns([
    { device_category: 'Patient Monitor', manufacturer: 'Example Medical', model: 'Monitor X', failure_code: 'Battery', work_order_count: 4, affected_asset_count: 3 },
    { device_category: 'Patient Monitor', manufacturer: 'Example Medical', model: 'Monitor X', failure_code: 'Display', work_order_count: 2, affected_asset_count: 2 },
    { device_category: 'Infusion Pump', manufacturer: 'Example Medical', model: 'Pump Y', failure_code: 'Occlusion sensor', work_order_count: 5, affected_asset_count: 4 },
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].model, 'Pump Y');
  assert.equal(result[0].failure_codes[0].failure_code, 'Occlusion sensor');
  assert.equal(result[1].model, 'Monitor X');
  assert.deepEqual(result[1].failure_codes.map(x => x.failure_code), ['Battery', 'Display']);
});

test('failure pattern aggregation safely handles an empty history', () => {
  assert.deepEqual(summarizeFailurePatterns([]), []);
});
