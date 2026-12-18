'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crud = require('./crud');

const MAX_DOCUMENTS = 500;
const MAX_DOCUMENT_CHARS = 100000;
const MAX_ATTACHMENT_BYTES = 100000;
const CHUNK_CHARS = 900;
const CHUNK_OVERLAP = 150;
const MAX_SOURCES = 5;

function normalizeText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي');
}

function terms(value) {
  return normalizeText(value).match(/[\p{L}\p{N}]+/gu) || [];
}

function makeChunks(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_DOCUMENT_CHARS);
  const chunks = [];
  for (let start = 0; start < clean.length; start += CHUNK_CHARS - CHUNK_OVERLAP) {
    const content = clean.slice(start, start + CHUNK_CHARS).trim();
    if (content.length >= 40) chunks.push(content);
  }
  return chunks;
}

function documentTexts(ctx, documents) {
  const sources = [];
  let totalChars = 0;
  for (const doc of documents) {
    const text = [doc.title, doc.doc_type, doc.revision, doc.tags, doc.body].filter(Boolean).join('\n');
    for (const content of makeChunks(text)) {
      if (totalChars + content.length > 8 * MAX_DOCUMENT_CHARS) return sources;
      sources.push({ document: doc, content });
      totalChars += content.length;
    }
  }

  const ids = documents.map(doc => Number(doc.id)).filter(Number.isSafeInteger);
  if (!ctx.uploadDir || !ids.length) return sources;
  const attachments = ctx.db.prepare(`
    SELECT id, entity_id, filename, stored_name, mime, size
    FROM attachments
    WHERE entity = 'documents' AND entity_id IN (${ids.map(() => '?').join(',')})
      AND size <= ? AND mime IN ('text/plain', 'text/markdown')
    ORDER BY id
  `).all(...ids, MAX_ATTACHMENT_BYTES);
  const byId = new Map(documents.map(doc => [Number(doc.id), doc]));
  for (const file of attachments) {
    if (!/^[\w-]+\.(?:txt|md)$/i.test(file.stored_name || '') || totalChars >= 8 * MAX_DOCUMENT_CHARS) continue;
    const fullPath = path.join(ctx.uploadDir, file.stored_name);
    let text;
    try { text = fs.readFileSync(fullPath, 'utf8'); }
    catch { continue; }
    if (text.includes('\0')) continue;
    const doc = byId.get(Number(file.entity_id));
    if (!doc) continue;
    for (const content of makeChunks(text)) {
      if (totalChars + content.length > 8 * MAX_DOCUMENT_CHARS) return sources;
      sources.push({ document: doc, content, filename: file.filename });
      totalChars += content.length;
    }
  }
  return sources;
}

function scoreChunk(queryTerms, chunkTerms, documentFrequency, totalChunks) {
  const frequencies = new Map();
  for (const term of chunkTerms) frequencies.set(term, (frequencies.get(term) || 0) + 1);
  let score = 0;
  for (const term of new Set(queryTerms)) {
    const frequency = frequencies.get(term) || 0;
    if (!frequency) continue;
    const inverseFrequency = Math.log(1 + (totalChunks - (documentFrequency.get(term) || 0) + 0.5)
      / ((documentFrequency.get(term) || 0) + 0.5));
    score += inverseFrequency * (frequency * 2.2) / (frequency + 1.2);
  }
  return score;
}

function retrieve(ctx, query, options = {}) {
  const queryTerms = terms(query);
  if (!queryTerms.length) return [];
  const visible = crud.list(ctx, 'documents', { limit: MAX_DOCUMENTS }).rows;
  const documents = visible.filter(doc => (
    (doc.asset_id == null || Number(doc.asset_id) === Number(options.assetId))
    && (doc.model_id == null || options.modelId == null || Number(doc.model_id) === Number(options.modelId))
  ));
  const chunks = documentTexts(ctx, documents).map(source => ({
    ...source,
    terms: terms(source.content),
  }));
  const documentFrequency = new Map();
  for (const chunk of chunks) {
    for (const term of new Set(chunk.terms)) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
  }
  return chunks.map(chunk => {
    const baseScore = scoreChunk(queryTerms, chunk.terms, documentFrequency, chunks.length);
    const modelBoost = options.modelId && Number(chunk.document.model_id) === Number(options.modelId) ? 0.35 : 0;
    const assetBoost = options.assetId && Number(chunk.document.asset_id) === Number(options.assetId) ? 0.5 : 0;
    return { ...chunk, score: baseScore + modelBoost + assetBoost };
  })
    .filter(chunk => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SOURCES)
    .map(chunk => ({
      source_id: `document:${chunk.document.id}`,
      document_id: Number(chunk.document.id),
      title: chunk.document.title || 'Untitled document',
      type: chunk.document.doc_type || 'Document',
      revision: chunk.document.revision || null,
      filename: chunk.filename || null,
      excerpt: chunk.content.slice(0, 900),
    }));
}

module.exports = { retrieve, terms, makeChunks, normalizeText };
