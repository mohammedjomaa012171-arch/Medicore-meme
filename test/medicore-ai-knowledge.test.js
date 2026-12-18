'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dbm = require('../server/db');
const knowledge = require('../server/lib/medicore-ai-knowledge');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'medicore-ai-knowledge-'));
const db = dbm.open(dir);

function addFacility(name) {
  return Number(db.prepare('INSERT INTO facilities (name, code) VALUES (?, ?)').run(name, name.slice(0, 3).toUpperCase()).lastInsertRowid);
}
function addUser(username, role, facilityId, global = false) {
  return Number(db.prepare('INSERT INTO users (username, full_name, role, email, facility_id, facility_scope_all, active) VALUES (?, ?, ?, ?, ?, ?, 1)')
    .run(username, username, role, username + '@example.test', facilityId, global ? 1 : 0).lastInsertRowid);
}
function context(id, role, facilityId, global = false) {
  return { db, ip: 'test', user: { id, username: 'test-' + id, role, facility_id: facilityId, facility_scope_all: global ? 1 : 0 } };
}

test.after(() => {
  try { db.close(); } catch {}
  fs.rmSync(dir, { recursive: true, force: true });
});

test('knowledge-source submission is quarantined and metadata is not treated as ingested content', () => {
  const facility = addFacility('Test Hospital');
  const technicianId = addUser('tech1', 'technician', facility);
  const ctx = context(technicianId, 'technician', facility);
  const source = knowledge.submit(ctx, {
    domain_id: 'KD-03', title: 'Example ventilator service manual', source_type: 'oem_manual',
    publisher: 'Example Medical', source_url: 'https://manufacturer.example/manual.pdf',
    manufacturer: 'Example Medical', device_family: 'Ventilator', model: 'V-100',
    revision: 'Rev 2', licence_status: 'permission_granted',
    permitted_use: 'Internal maintenance reference',
  });
  assert.equal(source.status, 'quarantined');
  assert.equal(source.content_ingested, false);
  assert.equal(source.retrieval_ready, false);
  assert.equal(knowledge.list(ctx, {}).count, 1);
});

test('knowledge metadata rejects non-HTTPS URLs and unknown domains', () => {
  const facility = addFacility('Validation Hospital');
  const technicianId = addUser('tech2', 'technician', facility);
  const ctx = context(technicianId, 'technician', facility);
  const base = { domain_id: 'KD-03', title: 'Example OEM service manual', source_type: 'oem_manual', publisher: 'Example OEM', document_ref: 'ENG-DOC-22' };
  assert.throws(() => knowledge.validateSourceInput(ctx, Object.assign({}, base, { source_url: 'http://example.test/manual.pdf' })), { status: 400 });
  assert.throws(() => knowledge.validateSourceInput(ctx, Object.assign({}, base, { domain_id: 'KD-99' })), { status: 400 });
});

test('a submitter cannot approve their own source; a separate supervisor can approve after review', () => {
  const facility = addFacility('Review Hospital');
  const submitterId = addUser('tech3', 'technician', facility);
  const supervisorId = addUser('supervisor1', 'supervisor', facility);
  const submitter = context(submitterId, 'technician', facility);
  const supervisor = context(supervisorId, 'supervisor', facility);
  const source = knowledge.submit(submitter, {
    domain_id: 'KD-03', title: 'Authorized service procedure', source_type: 'hospital_procedure',
    publisher: 'Hospital Biomedical Engineering', document_ref: 'BIO-MED-SOP-001',
    licence_status: 'internal_authorized', permitted_use: 'Internal hospital engineering use',
  });
  assert.throws(() => knowledge.review(submitter, source.id, { action: 'start_review' }), { status: 403 });
  assert.equal(knowledge.review(supervisor, source.id, { action: 'start_review' }).status, 'under_review');
  assert.throws(() => knowledge.ingestChunks(supervisor, source.id, { chunks: [{
    content: 'This different reviewer must not replace or add the source submitter technical evidence.',
  }] }), { status: 403 }, 'the reviewer cannot modify the submitted source text');
  assert.throws(() => knowledge.review(supervisor, source.id, { action: 'approve' }), { status: 409 }, 'a source without extracted text cannot become approved');
  knowledge.ingestChunks(submitter, source.id, { chunks: [{
    heading: 'Source review text',
    content: 'This approved hospital procedure describes the preventive maintenance evidence and inspection process for biomedical equipment.',
    page_ref: 'Page 1', section_ref: 'Section 1',
  }] });
  assert.throws(() => knowledge.review(supervisor, source.id, { action: 'approve' }), { status: 400 }, 'approval must include a reviewer rationale');
  const approved = knowledge.review(supervisor, source.id, { action: 'approve', note: 'Source owner and internal use verified.' });
  assert.equal(approved.status, 'approved');
  assert.equal(approved.retrieval_ready, true, 'a reviewed source with staged text can be retrieved after approval');
});

test('knowledge text rejects obvious patient identifiers before storage', () => {
  const facility = addFacility('Privacy Hospital');
  const technicianId = addUser('privacy-tech', 'technician', facility);
  const ctx = context(technicianId, 'technician', facility);
  const source = knowledge.submit(ctx, {
    domain_id: 'KD-03', title: 'Privacy test technical manual', source_type: 'oem_manual',
    publisher: 'Example OEM', document_ref: 'PRIV-MANUAL-01',
    licence_status: 'permission_granted', permitted_use: 'Internal technical reference',
  });
  assert.throws(() => knowledge.ingestChunks(ctx, source.id, { chunks: [{
    content: 'Patient MRN: 12345678 is recorded next to the device alarm history.',
  }] }), { status: 400 });
  assert.throws(() => knowledge.ingestChunks(ctx, source.id, { chunks: [{
    content: 'اسم المريض: أحمد محمد ورقم الملف الطبي: 12345 موجود في السجل.',
  }] }), { status: 400 });
  assert.equal(knowledge.list(ctx, {}).rows[0].chunk_count, 0);
});

test('knowledge sources are isolated to the submitting facility', () => {
  const facilityA = addFacility('Facility A');
  const facilityB = addFacility('Facility B');
  const techA = addUser('techA', 'technician', facilityA);
  const techB = addUser('techB', 'technician', facilityB);
  const ctxA = context(techA, 'technician', facilityA);
  const ctxB = context(techB, 'technician', facilityB);
  knowledge.submit(ctxA, {
    domain_id: 'KD-04', title: 'Facility A preventive maintenance procedure',
    source_type: 'hospital_procedure', publisher: 'Facility A', document_ref: 'A-PM-01',
    licence_status: 'internal_authorized',
  });
  knowledge.submit(ctxB, {
    domain_id: 'KD-04', title: 'Facility B preventive maintenance procedure',
    source_type: 'hospital_procedure', publisher: 'Facility B', document_ref: 'B-PM-01',
    licence_status: 'internal_authorized',
  });
  assert.equal(knowledge.list(ctxA, {}).count, 1);
  assert.equal(knowledge.list(ctxB, {}).count, 1);
  assert.equal(knowledge.list(ctxA, {}).rows[0].title, 'Facility A preventive maintenance procedure');
});
