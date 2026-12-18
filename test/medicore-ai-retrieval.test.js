'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbm = require('../server/db');
const knowledge = require('../server/lib/medicore-ai-knowledge');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-ai-retrieval-'));
const db = dbm.open(dir);

function addFacility(name, code) {
  return Number(db.prepare('INSERT INTO facilities (name, code) VALUES (?, ?)')
    .run(name, code).lastInsertRowid);
}
function addUser(username, role, facilityId) {
  return Number(db.prepare(
    'INSERT INTO users (username, full_name, role, email, facility_id, facility_scope_all, active) VALUES (?, ?, ?, ?, ?, 0, 1)'
  ).run(username, username, role, username + '@example.test', facilityId).lastInsertRowid);
}
function context(id, role, facilityId) {
  return { db, ip: 'test', user: {
    id, username: 'test-' + id, role, facility_id: facilityId, facility_scope_all: 0,
  } };
}
function addApprovedSource(submitter, reviewer, title, sourceRef) {
  const source = knowledge.submit(submitter, {
    domain_id: 'KD-04',
    title,
    source_type: 'hospital_procedure',
    publisher: 'Hospital Biomedical Engineering',
    document_ref: sourceRef,
    licence_status: 'internal_authorized',
    permitted_use: 'Internal biomedical engineering reference',
    language: 'bilingual',
  });
  const staged = knowledge.ingestChunks(submitter, source.id, {
    chunks: [{
      heading: 'Ventilator preventive maintenance',
      content: 'Preventive maintenance for a ventilator includes reviewing the approved service procedure, documenting inspection findings, checking accessories, and recording the maintenance date. Follow the exact manufacturer procedure and its current revision.',
      page_ref: 'Page 12',
      section_ref: 'Section 4.2',
    }],
  });
  assert.equal(staged.content_ingested, true);
  assert.equal(staged.retrieval_ready, false);
  assert.throws(() => knowledge.ingestChunks(submitter, source.id, { chunks: [{
    content: 'Replacing extracted knowledge text after submission must require a new source revision.',
  }] }), { status: 409 }, 'source text is immutable once the first extraction is staged');
  assert.equal(knowledge.retrieve(submitter, 'How do I perform preventive maintenance on a ventilator?').results.length, 0,
    'quarantined chunks must never be searchable as approved evidence');
  knowledge.review(reviewer, source.id, { action: 'start_review', note: 'Source checked.' });
  const approved = knowledge.review(reviewer, source.id, { action: 'approve', note: 'Publisher, source and permitted internal use verified.' });
  assert.equal(approved.retrieval_ready, true);
  return approved;
}

test.after(() => {
  try { db.close(); } catch {}
  fs.rmSync(dir, { recursive: true, force: true });
});

test('retrieval uses only approved chunks and returns page/section citations', () => {
  const facility = addFacility('Retrieval Hospital', 'RET-01');
  const technicianId = addUser('ret-tech', 'technician', facility);
  const reviewerId = addUser('ret-supervisor', 'supervisor', facility);
  const technician = context(technicianId, 'technician', facility);
  const reviewer = context(reviewerId, 'supervisor', facility);

  const source = addApprovedSource(technician, reviewer, 'Ventilator PM procedure', 'RET-PM-VENT-01');
  const result = knowledge.retrieve(technician, 'How do I perform preventive maintenance on a ventilator?');

  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].source_id, source.id);
  assert.equal(result.results[0].page_ref, 'Page 12');
  assert.equal(result.results[0].section_ref, 'Section 4.2');
  assert.match(result.results[0].excerpt, /manufacturer procedure/i);
  assert.equal(result.citations[0].document_ref, 'RET-PM-VENT-01');
  assert.equal(result.citations[0].page, 'Page 12');
  assert.equal(result.citations[0].section, 'Section 4.2');
});

test('retrieval never returns another facility knowledge, including for identical terms', () => {
  const facilityA = addFacility('Scope Hospital A', 'SCP-A');
  const facilityB = addFacility('Scope Hospital B', 'SCP-B');
  const techAId = addUser('scope-tech-a', 'technician', facilityA);
  const reviewerAId = addUser('scope-review-a', 'supervisor', facilityA);
  const techBId = addUser('scope-tech-b', 'technician', facilityB);
  const reviewerBId = addUser('scope-review-b', 'supervisor', facilityB);

  const techA = context(techAId, 'technician', facilityA);
  const supervisorA = context(reviewerAId, 'supervisor', facilityA);
  const techB = context(techBId, 'technician', facilityB);
  const supervisorB = context(reviewerBId, 'supervisor', facilityB);

  addApprovedSource(techA, supervisorA, 'Facility A ventilator PM procedure', 'SCP-A-PM');
  addApprovedSource(techB, supervisorB, 'Facility B ventilator PM procedure', 'SCP-B-PM');

  const resultA = knowledge.retrieve(techA, 'How do I perform preventive maintenance on a ventilator?');
  const resultB = knowledge.retrieve(techB, 'How do I perform preventive maintenance on a ventilator?');
  assert.equal(resultA.results.length, 1);
  assert.equal(resultB.results.length, 1);
  assert.match(resultA.results[0].source_title, /Facility A/);
  assert.match(resultB.results[0].source_title, /Facility B/);
  assert.doesNotMatch(JSON.stringify(resultA), /Facility B|SCP-B-PM/);
  assert.doesNotMatch(JSON.stringify(resultB), /Facility A|SCP-A-PM/);
});


test('department-scoped knowledge is hidden from technicians assigned to other departments', () => {
  const facility = addFacility('Department Scope Hospital', 'DPT-SCOPE');
  const deptA = Number(db.prepare('INSERT INTO departments (name, facility_id, cost_center) VALUES (?, ?, ?)')
    .run('ICU', facility, 'DPT-ICU').lastInsertRowid);
  const deptB = Number(db.prepare('INSERT INTO departments (name, facility_id, cost_center) VALUES (?, ?, ?)')
    .run('Emergency', facility, 'DPT-ER').lastInsertRowid);
  const techAId = addUser('department-tech-a', 'technician', facility);
  const techBId = addUser('department-tech-b', 'technician', facility);
  const supervisorId = addUser('department-supervisor', 'supervisor', facility);
  db.prepare('INSERT INTO user_departments (user_id, department_id, active) VALUES (?, ?, 1)')
    .run(techAId, deptA);
  db.prepare('INSERT INTO user_departments (user_id, department_id, active) VALUES (?, ?, 1)')
    .run(techBId, deptB);

  const techA = context(techAId, 'technician', facility);
  const techB = context(techBId, 'technician', facility);
  const supervisor = context(supervisorId, 'supervisor', facility);
  const source = knowledge.submit(techA, {
    facility_id: facility,
    department_id: deptA,
    domain_id: 'KD-04',
    title: 'ICU ventilator preventive maintenance procedure',
    source_type: 'hospital_procedure',
    publisher: 'Hospital Biomedical Engineering',
    document_ref: 'ICU-VENT-PM-01',
    licence_status: 'internal_authorized',
    permitted_use: 'Internal ICU engineering reference',
  });
  knowledge.ingestChunks(techA, source.id, {
    chunks: [{
      heading: 'ICU ventilator preventive maintenance',
      content: 'Preventive maintenance for ICU ventilators requires the approved inspection sequence, recorded findings and documented review of the current service procedure.',
      page_ref: 'Page 5',
      section_ref: 'Section 2',
    }],
  });
  knowledge.review(supervisor, source.id, { action: 'start_review', note: 'ICU procedure reviewed.' });
  knowledge.review(supervisor, source.id, { action: 'approve', note: 'ICU source and usage verified.' });

  const question = 'How do I perform preventive maintenance on a ventilator?';
  assert.equal(knowledge.retrieve(techA, question).results.length, 1);
  assert.equal(knowledge.retrieve(techB, question).results.length, 0);
  assert.equal(knowledge.list(techA, {}).count, 1);
  assert.equal(knowledge.list(techB, {}).count, 0);
});
