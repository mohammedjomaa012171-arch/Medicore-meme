'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const domains = require('../server/lib/medicore-ai-domains');

test('MediCore AI exposes all 18 biomedical knowledge domains as governed registry entries', () => {
  const summary = domains.summary();
  assert.equal(summary.total_domains, 18);
  assert.equal(summary.registry_only_domains, 18);
  assert.equal(summary.operational_specialist_agents, 0);
  assert.equal(summary.model_training_enabled, false);
  assert.equal(new Set(summary.domains.map(item => item.id)).size, 18);
  assert.ok(summary.domains.every(item => item.implementation_status === 'registry_only'));
});

test('English ventilator maintenance question routes to device and maintenance domains', () => {
  const result = domains.routeQuestion('How do I perform preventive maintenance on a ventilator?');
  const ids = result.domains.map(item => item.id);
  assert.ok(ids.includes('KD-02'));
  assert.ok(ids.includes('KD-04'));
  assert.ok(result.confidence !== 'none');
});

test('Arabic biomedical equipment question uses Arabic domain keywords', () => {
  const result = domains.routeQuestion('أحتاج إلى فحص جهاز التنفس الصناعي ومعرفة سبب العطل');
  const ids = result.domains.map(item => item.id);
  assert.ok(ids.includes('KD-02'));
  assert.ok(ids.includes('KD-05'));
});

test('unmatched questions are not forced into a specialist domain', () => {
  const result = domains.routeQuestion('Tell me a joke about the weather');
  assert.deepEqual(result.domains, []);
  assert.equal(result.confidence, 'none');
  assert.equal(result.needs_clarification, true);
});

test('routing is bounded and does not expose a fabricated trained-agent status', () => {
  const result = domains.routeQuestion('ventilator maintenance recall calibration network safety training report', 99);
  assert.ok(result.domains.length <= 6);
  assert.ok(result.domains.every(item => item.implementation_status === 'registry_only'));
});
