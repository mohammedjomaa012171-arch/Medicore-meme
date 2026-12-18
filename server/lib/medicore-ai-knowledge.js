'use strict';

const crud = require('./crud');
const dataScope = require('./data-scope');
const domainRegistry = require('./medicore-ai-domains');

const STAFF = new Set(['admin', 'supervisor', 'technician']);
const REVIEWERS = new Set(['admin', 'supervisor']);
const SOURCE_TYPES = new Set([
  'oem_manual', 'service_bulletin', 'recall_notice', 'standard',
  'hospital_procedure', 'calibration_record', 'professional_reference', 'training_material',
]);
const LICENCE_STATES = new Set([
  'unknown', 'public_domain', 'open_license', 'permission_granted', 'internal_authorized', 'restricted',
]);
const LANGUAGES = new Set(['ar', 'en', 'bilingual', 'other']);
const APPROVABLE_LICENCES = new Set([
  'public_domain', 'open_license', 'permission_granted', 'internal_authorized',
]);

function fail(status, message) {
  throw new crud.HttpError(status, message);
}

function requireStaff(ctx) {
  if (!ctx || !ctx.user || !STAFF.has(ctx.user.role)) fail(403, 'Biomedical staff role required.');
}

function requireReviewer(ctx) {
  requireStaff(ctx);
  if (!REVIEWERS.has(ctx.user.role)) fail(403, 'Only a facility administrator or supervisor may review knowledge sources.');
}

function cleanText(value, max, field, required = false) {
  const result = String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (required && !result) fail(400, field + ' is required.');
  if (result.length > max) fail(400, field + ' exceeds ' + max + ' characters.');
  return result || null;
}

function validateSourceInput(ctx, input = {}) {
  requireStaff(ctx);
  const domainId = cleanText(input.domain_id, 12, 'Domain ID', true);
  if (!domainRegistry.getDomain(domainId)) fail(400, 'Unknown MediCore knowledge domain.');
  const title = cleanText(input.title, 240, 'Title', true);
  if (title.length < 5) fail(400, 'Title must contain at least 5 characters.');
  const sourceType = cleanText(input.source_type, 40, 'Source type', true);
  if (!SOURCE_TYPES.has(sourceType)) fail(400, 'Unsupported knowledge source type.');
  const publisher = cleanText(input.publisher, 180, 'Publisher');
  const sourceUrl = cleanText(input.source_url, 1000, 'Source URL');
  const documentRef = cleanText(input.document_ref, 500, 'Internal document reference');
  if (sourceUrl) {
    let parsed;
    try { parsed = new URL(sourceUrl); } catch { fail(400, 'Source URL is invalid.'); }
    if (parsed.protocol !== 'https:') fail(400, 'Knowledge source URLs must use HTTPS.');
    if (parsed.username || parsed.password) fail(400, 'Source URLs must not contain embedded credentials.');
  }
  if (!publisher && !documentRef) fail(400, 'Provide a publisher or an internal document reference.');
  if (!sourceUrl && !documentRef) fail(400, 'Provide an HTTPS source URL or an internal document reference.');
  const licenceStatus = cleanText(input.licence_status || 'unknown', 40, 'Licence status');
  if (!LICENCE_STATES.has(licenceStatus)) fail(400, 'Unsupported licence status.');
  const language = cleanText(input.language || 'en', 20, 'Language');
  if (!LANGUAGES.has(language)) fail(400, 'Unsupported language value.');

  const facilityId = input.facility_id === undefined ? Number(ctx.user.facility_id) : Number(input.facility_id);
  if (!Number.isSafeInteger(facilityId) || facilityId <= 0) fail(400, 'Select a valid facility for this knowledge source.');
  if (!dataScope.canAccessFacility(ctx, facilityId)) fail(404, 'Facility not found or not accessible.');

  let departmentId = null;
  if (input.department_id !== undefined && input.department_id !== null && input.department_id !== '') {
    departmentId = Number(input.department_id);
    if (!Number.isSafeInteger(departmentId) || departmentId <= 0) fail(400, 'Select a valid department.');
    const department = ctx.db.prepare('SELECT id, facility_id FROM departments WHERE id = ?').get(departmentId);
    if (!department || Number(department.facility_id) !== facilityId || !dataScope.canAccessDepartment(ctx, departmentId)) {
      fail(404, 'Department not found or not accessible.');
    }
  }

  return {
    facility_id: facilityId, department_id: departmentId, domain_id: domainId, title,
    source_type: sourceType, publisher, source_url: sourceUrl, document_ref: documentRef,
    manufacturer: cleanText(input.manufacturer, 180, 'Manufacturer'),
    device_family: cleanText(input.device_family, 180, 'Device family'),
    model: cleanText(input.model, 180, 'Device model'),
    revision: cleanText(input.revision, 120, 'Revision'),
    jurisdiction: cleanText(input.jurisdiction, 120, 'Jurisdiction'),
    published_at: cleanText(input.published_at, 40, 'Publication date'),
    effective_at: cleanText(input.effective_at, 40, 'Effective date'),
    language, licence_status: licenceStatus,
    permitted_use: cleanText(input.permitted_use, 500, 'Permitted use'),
  };
}

function sourceVisible(ctx, row) {
  if (!row || !dataScope.canAccessFacility(ctx, row.facility_id)) return false;
  return row.department_id == null || dataScope.canAccessDepartment(ctx, row.department_id);
}

function safeRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id), facility_id: Number(row.facility_id),
    department_id: row.department_id == null ? null : Number(row.department_id),
    domain_id: row.domain_id, title: row.title, source_type: row.source_type,
    publisher: row.publisher, source_url: row.source_url, document_ref: row.document_ref,
    manufacturer: row.manufacturer, device_family: row.device_family, model: row.model,
    revision: row.revision, jurisdiction: row.jurisdiction, published_at: row.published_at,
    effective_at: row.effective_at, language: row.language, licence_status: row.licence_status,
    permitted_use: row.permitted_use, status: row.status, submitted_by: Number(row.submitted_by),
    submitted_at: row.submitted_at, reviewer_id: row.reviewer_id == null ? null : Number(row.reviewer_id),
    reviewed_at: row.reviewed_at, review_note: row.review_note, created_at: row.created_at,
    updated_at: row.updated_at, content_ingested: false, retrieval_ready: false,
  };
}

function list(ctx, query = {}) {
  requireStaff(ctx);
  const facilityId = Number(ctx.user.facility_id || 0);
  const globalAdmin = ctx.user.role === 'admin' && Number(ctx.user.facility_scope_all) === 1;
  if (!globalAdmin && facilityId <= 0) fail(403, 'Your account must have an assigned facility to access knowledge sources.');
  const filters = [];
  const params = [];
  if (!globalAdmin) {
    filters.push('facility_id = ?');
    params.push(facilityId);
  }
  if (query.domain_id) {
    if (!domainRegistry.getDomain(query.domain_id)) fail(400, 'Unknown MediCore knowledge domain.');
    filters.push('domain_id = ?');
    params.push(String(query.domain_id));
  }
  if (query.status) {
    const states = new Set(['quarantined', 'under_review', 'approved', 'superseded', 'rejected']);
    if (!states.has(query.status)) fail(400, 'Unknown knowledge source status.');
    filters.push('status = ?');
    params.push(String(query.status));
  }
  const limit = Math.max(1, Math.min(100, Number.parseInt(query.limit, 10) || 50));
  const where = filters.length ? 'WHERE ' + filters.join(' AND ') : '';
  const rows = ctx.db.prepare(
    'SELECT * FROM medicore_ai_knowledge_sources ' + where + ' ORDER BY created_at DESC, id DESC LIMIT ?'
  ).all(...params, limit).filter(row => sourceVisible(ctx, row)).map(safeRow);
  return {
    rows, count: rows.length, approved_count: rows.filter(row => row.status === 'approved').length,
    catalogue_only: true,
    note: 'This is a metadata catalogue. No source document has been uploaded, parsed, indexed or made available for RAG retrieval by this endpoint.',
  };
}

function getScoped(ctx, id) {
  const numericId = Number(id);
  if (!Number.isSafeInteger(numericId) || numericId <= 0) fail(400, 'Invalid knowledge source ID.');
  const row = ctx.db.prepare('SELECT * FROM medicore_ai_knowledge_sources WHERE id = ?').get(numericId);
  if (!sourceVisible(ctx, row)) fail(404, 'Knowledge source not found.');
  return row;
}

function submit(ctx, input = {}) {
  const record = validateSourceInput(ctx, input);
  const now = new Date().toISOString();
  const result = ctx.db.prepare(
    'INSERT INTO medicore_ai_knowledge_sources (' +
    'facility_id, department_id, domain_id, title, source_type, publisher, source_url, document_ref, ' +
    'manufacturer, device_family, model, revision, jurisdiction, published_at, effective_at, ' +
    'language, licence_status, permitted_use, status, submitted_by, submitted_at, created_at, updated_at' +
    ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, ?,?,?,?)'
  ).run(
    record.facility_id, record.department_id, record.domain_id, record.title, record.source_type,
    record.publisher, record.source_url, record.document_ref, record.manufacturer, record.device_family,
    record.model, record.revision, record.jurisdiction, record.published_at, record.effective_at,
    record.language, record.licence_status, record.permitted_use, 'quarantined',
    Number(ctx.user.id), now, now, now,
  );
  const id = Number(result.lastInsertRowid);
  crud.audit(ctx, 'ai-knowledge-submit', 'medicore_ai_knowledge_sources', id,
    'Knowledge source submitted to quarantine for ' + record.domain_id,
    { domain_id: record.domain_id, status: 'quarantined', licence_status: record.licence_status });
  return safeRow(getScoped(ctx, id));
}

function review(ctx, id, input = {}) {
  requireReviewer(ctx);
  const row = getScoped(ctx, id);
  if (Number(row.submitted_by) === Number(ctx.user.id)) {
    fail(403, 'A different authorized reviewer must review the submitted source.');
  }
  const action = cleanText(input.action, 20, 'Review action', true);
  const note = cleanText(input.note, 1000, 'Review note');
  const now = new Date().toISOString();
  let nextStatus;
  if (action === 'start_review' && row.status === 'quarantined') {
    nextStatus = 'under_review';
  } else if (action === 'approve' && row.status === 'under_review') {
    if (!APPROVABLE_LICENCES.has(row.licence_status)) {
      fail(409, 'The source cannot be approved until its licence and permitted-use status are verified.');
    }
    if (!(row.publisher && (row.source_url || row.document_ref))) {
      fail(409, 'The source cannot be approved without publisher and source-reference metadata.');
    }
    nextStatus = 'approved';
  } else if (action === 'reject' && ['quarantined', 'under_review'].includes(row.status)) {
    if (!note) fail(400, 'A rejection reason is required.');
    nextStatus = 'rejected';
  } else if (action === 'supersede' && row.status === 'approved') {
    if (!note) fail(400, 'A supersession reason is required.');
    nextStatus = 'superseded';
  } else {
    fail(409, 'This review action is not allowed from the current source status.');
  }

  if (nextStatus === 'under_review') {
    ctx.db.prepare('UPDATE medicore_ai_knowledge_sources SET status = ?, review_note = ?, updated_at = ? WHERE id = ?')
      .run(nextStatus, note, now, Number(id));
  } else {
    ctx.db.prepare('UPDATE medicore_ai_knowledge_sources SET status = ?, reviewer_id = ?, reviewed_at = ?, review_note = ?, updated_at = ? WHERE id = ?')
      .run(nextStatus, Number(ctx.user.id), now, note, now, Number(id));
  }
  crud.audit(ctx, 'ai-knowledge-review', 'medicore_ai_knowledge_sources', Number(id),
    'Knowledge source status changed to ' + nextStatus,
    { domain_id: row.domain_id, previous_status: row.status, status: nextStatus });
  return safeRow(getScoped(ctx, id));
}

module.exports = {
  list, submit, review, validateSourceInput, sourceVisible, safeRow,
  SOURCE_TYPES: [...SOURCE_TYPES], LICENCE_STATES: [...LICENCE_STATES],
};
