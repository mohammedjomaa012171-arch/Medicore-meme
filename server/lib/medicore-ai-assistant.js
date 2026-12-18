// MediCore CMMS AI - optional, human-in-the-loop engineering assistant
// Sends only equipment-maintenance context; never sends patient records.
'use strict';

const https = require('node:https');
const crud = require('./crud');
const { HttpError } = crud;

const STAFF = ['admin', 'supervisor', 'technician'];
const buckets = new Map();
const MAX_QUESTION = 1500;
const MAX_RESPONSE = 1024 * 1024;

function configured() {
  return Boolean((process.env.MEDICORE_AI_API_KEY || process.env.OPENAI_API_KEY)
    && (process.env.MEDICORE_AI_MODEL || 'gpt-4.1-mini'));
}

function status(ctx) {
  requireStaff(ctx);
  return {
    enabled: configured(),
    provider: configured() ? 'OpenAI API' : null,
    model: configured() ? (process.env.MEDICORE_AI_MODEL || 'gpt-4.1-mini') : null,
    mode: 'advisory',
    privacy: 'Only equipment and maintenance evidence is sent. Patient records are not included.',
  };
}

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) {
    throw new HttpError(403, 'Biomedical staff role required');
  }
}

function validateQuestion(value) {
  const question = String(value || '').trim();
  if (question.length < 8) throw new HttpError(400, 'Enter a specific engineering question (at least 8 characters).');
  if (question.length > MAX_QUESTION) throw new HttpError(400, 'The engineering question is limited to 1500 characters.');
  return question;
}

function buildEquipmentContext(item) {
  if (!item) throw new HttpError(404, 'Asset review evidence not found.');
  return {
    equipment: {
      category: item.device_category || null,
      manufacturer: item.manufacturer || null,
      model: item.model || null,
      criticality: item.asset_criticality || null,
      registered_service_status: item.asset_status || null,
    },
    engineering_review: {
      priority_band: item.review_priority,
      priority_points: item.priority_points,
      rule_version: item.rule_version,
      evidence: (item.evidence || []).map(x => ({
        code: x.code, finding: x.label, detail: x.detail, points: x.points,
      })),
      suggested_actions: (item.recommendations || []).slice(0, 8),
    },
    maintenance: {
      overdue_preventive_maintenance_count: Number(item.overdue_pm_count || 0),
      earliest_overdue_pm: item.earliest_overdue_pm || null,
      open_recall_count: Number(item.open_recall_count || 0),
      open_work_order_status: item.open_work_order_status || null,
      open_work_order_priority: item.open_work_order_priority || null,
      work_order_history: {
        total_count: Number(item.work_order_history_count || 0),
        completed_count: Number(item.completed_work_order_count || 0),
        latest_completed_type: item.latest_completed_work_order_type || null,
        latest_completed_at: item.latest_completed_work_order_at || null,
      },
      maintenance_trend: item.maintenance_trend || {
        status: 'Insufficient History',
        method: 'Descriptive work-order trend indicators; not a predictive model or failure probability.',
        signals: [],
      },
      latest_inspection_status: item.latest_round_status || null,
      latest_inspection_date: item.latest_round_date || null,
      calibration_due_date: item.cal_due_date || null,
      cybersecurity_risk: item.cyber_risk || null,
      patch_status: item.patch_status || null,
    },
  };
}

function askProvider(question, equipmentContext) {
  const apiKey = process.env.MEDICORE_AI_API_KEY || process.env.OPENAI_API_KEY;
  const model = process.env.MEDICORE_AI_MODEL || 'gpt-4.1-mini';
  if (!apiKey) throw new HttpError(503, 'AI assistance is not configured. Ask the system administrator to configure MEDICORE_AI_API_KEY on the Windows server.');
  const payload = JSON.stringify({
    model,
    temperature: 0.2,
    messages: [
      {
        role: 'system',
        content: [
          'You are MediCore CMMS AI, an assistant for qualified biomedical engineering and healthcare technology management staff.',
          'Use only the equipment and maintenance evidence provided. Clearly separate recorded facts from hypotheses.',
          'Give practical inspection questions, likely engineering checks, and a prioritized next-step checklist.',
          'Do not diagnose patients, infer patient conditions, certify device safety, declare regulatory compliance, or authorize return to clinical service.',
          'Never claim a fault is confirmed unless the supplied evidence explicitly confirms it.',
          'If evidence is missing or conflicting, say so and request qualified human verification.',
          'Do not create, close, or modify work orders, inventory, asset status, or maintenance schedules.',
          'Answer in the same language as the user question. Be concise and cite the evidence codes or findings used.',
          'Do not ask for or process patient-identifiable information.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify({ engineering_question: question, equipment_and_maintenance_evidence: equipmentContext }),
      },
    ],
  });

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
    }, res => {
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_RESPONSE) {
          req.destroy(new HttpError(502, 'AI provider response exceeded the allowed size.'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        let data;
        try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { reject(new HttpError(502, 'AI provider returned an invalid response.')); return; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const message = data?.error?.message || 'AI provider request failed.';
          reject(new HttpError(502, message.slice(0, 400)));
          return;
        }
        const answer = data?.choices?.[0]?.message?.content;
        if (typeof answer !== 'string' || !answer.trim()) {
          reject(new HttpError(502, 'AI provider returned an empty answer.'));
          return;
        }
        resolve({ answer: answer.trim(), model: data.model || model });
      });
    });
    req.setTimeout(30000, () => req.destroy(new HttpError(504, 'AI provider timed out. Please retry later.')));
    req.on('error', error => reject(error instanceof HttpError ? error : new HttpError(502, 'Could not connect to the AI provider.')));
    req.end(payload);
  });
}

async function ask(ctx, body = {}, reviewModule, provider = askProvider) {
  requireStaff(ctx);
  if (body.external_ai_consent !== true) {
    throw new HttpError(400, 'Explicit consent is required before sharing equipment context with the external AI provider.');
  }
  const question = validateQuestion(body.question);
  const assetId = Number(body.asset_id);
  if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new HttpError(400, 'Select a valid equipment asset.');
  const now = Date.now();
  const key = String(ctx.user.id || ctx.user.username);
  const bucket = buckets.get(key) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now >= bucket.reset) { bucket.count = 0; bucket.reset = now + 15 * 60 * 1000; }
  bucket.count += 1;
  buckets.set(key, bucket);
  if (bucket.count > 10) throw new HttpError(429, 'AI assistance limit reached. Try again in 15 minutes.');
  if (!configured()) throw new HttpError(503, 'AI assistance is not configured on this server.');
  const review = reviewModule.list(ctx, {}).items.find(x => Number(x.asset_id) === assetId);
  if (!review) throw new HttpError(404, 'Equipment not found in the engineering review.');
  const context = buildEquipmentContext(review);
  const result = await provider(question, context);
  crud.audit(ctx, 'ai-assist', 'assets', assetId,
    'AI engineering guidance requested for asset ' + assetId,
    { model: result.model, evidence_codes: context.engineering_review.evidence.map(x => x.code) });
  return {
    ...result,
    asset_id: assetId,
    evidence_codes: context.engineering_review.evidence.map(x => x.code),
    advisory_only: true,
    disclaimer: 'AI-generated engineering support must be verified by qualified biomedical engineering staff. It is not a safety certification or authorization to return equipment to clinical use.',
  };
}

module.exports = { status, ask, validateQuestion, buildEquipmentContext };
