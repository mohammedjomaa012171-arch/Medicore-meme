'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const domains = require('../server/lib/medicore-ai-domains');

// A lightweight regression set, not a medical knowledge accuracy benchmark.
// Each case checks whether routing includes the intended domain.
const cases = [
  ['KD-01', 'clinical engineering fundamentals', 'English'],
  ['KD-01', 'أساسيات الهندسة الطبية الحيوية', 'Arabic'],
  ['KD-02', 'ventilator device family', 'English'],
  ['KD-02', 'جهاز التنفس الصناعي', 'Arabic'],
  ['KD-03', 'OEM manual revision', 'English'],
  ['KD-03', 'دليل الشركة المصنعة', 'Arabic'],
  ['KD-04', 'preventive maintenance schedule', 'English'],
  ['KD-04', 'الصيانة الوقائية', 'Arabic'],
  ['KD-05', 'fault code troubleshooting', 'English'],
  ['KD-05', 'استكشاف الأعطال', 'Arabic'],
  ['KD-06', 'IEC 60601 electrical safety test', 'English'],
  ['KD-06', 'اختبار السلامة الكهربائية', 'Arabic'],
  ['KD-07', 'calibration traceability', 'English'],
  ['KD-07', 'شهادة معايرة', 'Arabic'],
  ['KD-08', 'spare part procurement', 'English'],
  ['KD-08', 'قطع غيار', 'Arabic'],
  ['KD-09', 'asset lifecycle obsolescence', 'English'],
  ['KD-09', 'دورة حياة الأصل', 'Arabic'],
  ['KD-10', 'field safety notice recall', 'English'],
  ['KD-10', 'استدعاء جهاز', 'Arabic'],
  ['KD-11', 'cybersecurity vulnerability', 'English'],
  ['KD-11', 'أمن سيبراني', 'Arabic'],
  ['KD-12', 'ISO 13485 standard compliance', 'English'],
  ['KD-12', 'المواصفات السودانية', 'Arabic'],
  ['KD-13', 'equipment transfer handover', 'English'],
  ['KD-13', 'نقل الجهاز', 'Arabic'],
  ['KD-14', 'MTBF reliability analysis', 'English'],
  ['KD-14', 'زمن التوقف', 'Arabic'],
  ['KD-15', 'engineering report technical summary', 'English'],
  ['KD-15', 'تقرير هندسي', 'Arabic'],
  ['KD-16', 'QR code interoperability', 'English'],
  ['KD-16', 'رمز QR', 'Arabic'],
  ['KD-17', 'biomedical training competency checklist', 'English'],
  ['KD-17', 'تدريب الهندسة الطبية', 'Arabic'],
  ['KD-18', 'data quality provenance', 'English'],
  ['KD-18', 'توثيق المصدر', 'Arabic'],
];

test('MediCore AI domain-routing evaluation covers all 18 domains in Arabic and English', () => {
  const covered = new Set();
  const misses = [];

  for (const [expectedDomain, question, language] of cases) {
    const result = domains.routeQuestion(question);
    const routedIds = result.domains.map(item => item.id);
    if (!routedIds.includes(expectedDomain)) {
      misses.push({ expectedDomain, question, language, routedIds });
    } else {
      covered.add(expectedDomain);
    }
  }

  assert.equal(cases.length, 36, 'evaluation must contain 18 Arabic and 18 English cases');
  assert.equal(covered.size, 18, 'every domain must receive at least one successful routing case');
  assert.deepEqual(misses, [], 'all evaluation cases must route to the intended domain');
});

test('domain-routing evaluation refuses to invent a specialist for unrelated questions', () => {
  const result = domains.routeQuestion('What is the weather forecast for the weekend?');
  assert.deepEqual(result.domains, []);
  assert.equal(result.confidence, 'none');
  assert.equal(result.needs_clarification, true);
});

test('each domain evaluation result remains a registry route, not a trained-agent claim', () => {
  for (const [expectedDomain, question] of cases) {
    const result = domains.routeQuestion(question);
    const match = result.domains.find(item => item.id === expectedDomain);
    if (match) assert.equal(match.implementation_status, 'registry_only');
  }
  assert.equal(domains.summary().operational_specialist_agents, 0);
  assert.equal(domains.summary().model_training_enabled, false);
});
