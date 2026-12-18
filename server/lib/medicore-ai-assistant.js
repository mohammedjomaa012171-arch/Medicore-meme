// MediCore CMMS AI - optional, human-in-the-loop engineering assistant
// Sends only equipment-maintenance context; never sends patient records.
'use strict';

const crud = require('./crud');
const { HttpError } = crud;
const localAiClient = require('./local-ai-client');
const knowledgeRetrieval = require('./knowledge-retrieval');
const { ProviderManager, normalizeProvider, PROVIDERS } = require('../ai/provider-manager');

const STAFF = ['admin', 'supervisor', 'technician'];
const buckets = new Map();
const MAX_QUESTION = 1500;
const MAX_DESIGN_BRIEF = 5000;
const MAX_HISTORY_ASSISTANT_MESSAGE = 4000;
const MAX_HISTORY_CHARS = 22000;
const providerManager = new ProviderManager();
const DESIGN_CONTEXT = {
  product: 'MediCore MEME, a hospital biomedical equipment CMMS built on the existing Libre CMMS application.',
  current_foundation: 'Existing browser-based JavaScript application with a Node.js server and SQLite database; preserve and extend it rather than replacing it.',
  constraints: [
    'Windows is the deployment target; do not introduce Linux deployment requirements.',
    'Support English and Arabic, including right-to-left layouts.',
    'Keep features connected to the existing backend and database.',
    'Enforce authorization and facility/department data isolation on the server.',
    'Preserve data integrity, audit history, and secure sessions.',
    'Keep AI advisory-only; a qualified human must review and approve every design and operational action.',
    'Include responsive mobile and desktop behavior, tests, migration and rollback considerations.',
  ],
};

const SYSTEM_PROMPTS = {
  equipment: [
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
  localEquipment: [
    'You are MediCore CMMS AI, running locally on the hospital server for qualified biomedical engineering staff.',
    'Use only the supplied equipment evidence and authorized knowledge excerpts. Clearly separate recorded facts from hypotheses.',
    'Cite each manual or knowledge excerpt by its exact source_id. If no relevant excerpt was provided, state that no matching local document was found.',
    'Do not invent model-specific procedures, limits, or facts. Refer engineers to the manufacturer-approved procedure when evidence is incomplete.',
    'Do not diagnose patients, certify safety, declare regulatory compliance, authorize clinical return to service, or modify any CMMS record.',
    'Answer in the same language as the question and explain the evidence behind every recommendation.',
  ].join(' '),
  systemDesign: [
    'You are the MediCore AI system-design lead supporting hospital biomedical engineering teams.',
    'Produce a practical, explainable design proposal for the existing MediCore MEME CMMS; do not propose replacing it with a new application.',
    'Treat the supplied product constraints as mandatory. Do not invent implemented features, tests, clinical validation, regulatory compliance, or security assurance.',
    'Separate known constraints, assumptions, and recommendations. If the brief is ambiguous, state the ambiguity and offer a safe default plus the decision a human owner must make.',
    'Structure the proposal with: objective and scope; current-system fit; proposed user workflow and UI; backend/API and database changes; authorization and department isolation; audit/privacy/session safeguards; migration/backup/rollback; mobile and Arabic RTL/English considerations; focused automated tests and acceptance criteria; risks, trade-offs, and phased delivery.',
    'For each recommendation explain why it fits the brief and how it can be verified. Identify dependencies and likely shared-file conflicts before suggesting implementation.',
    'Do not claim to edit source code, run tests, create branches, or change the database. Do not execute actions or make operational decisions.',
    'Answer in the same language as the design brief. Do not request or process patient-identifiable information, credentials, secrets, or production data.',
  ].join(' '),
};

async function status(ctx, localService = localAiClient) {
  requireStaff(ctx);
  const manager = localService === localAiClient ? providerManager
    : new ProviderManager({ localProvider: localService });
  const result = await manager.status(ctx);
  return {
    ...result,
    external_provider_configured: result.providers.some(provider => provider.external && provider.configured),
    external_consent_required: true,
    offline_fallback_available: true,
    privacy: 'Ollama inference stays on this computer. Built-in rules-based guidance remains available if Ollama is unavailable. Gemini and OpenAI receive information only after explicit per-request consent.',
    provider_locked: Boolean(process.env.MEDICORE_AI_PROVIDER),
    model_locked: Boolean(process.env.MEDICORE_AI_MODEL),
    ai_enabled_locked: /^(0|false|off)$/i.test(String(process.env.MEDICORE_AI_ENABLED || '')),
    mode: 'local-default',
  };
}

function requireStaff(ctx) {
  if (!ctx.user || !STAFF.includes(ctx.user.role)) {
    throw new HttpError(403, 'Biomedical staff role required');
  }
}

function questionHasPatientIdentifiers(value) {
  const normalized = String(value || '')
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
  const explicitIdentifiers = /\b(?:mrn|medical record(?: number)?|patient (?:name|id|phone|address)|date of birth|dob|national id)\b|رقم الملف الطبي|رقم المريض|اسم المريض|تاريخ الميلاد/i;
  const email = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
  const longIdentifier = /\b\d{10,15}\b/;
  return explicitIdentifiers.test(normalized) || email.test(normalized) || longIdentifier.test(normalized);
}

function validateQuestion(value) {
  const question = String(value || '').trim();
  if (question.length < 8) throw new HttpError(400, 'Enter a specific engineering question (at least 8 characters).');
  if (question.length > MAX_QUESTION) throw new HttpError(400, 'The engineering question is limited to 1500 characters.');
  rejectPatientIdentifiers(question);
  return question;
}

function validateDesignBrief(value) {
  const brief = String(value || '').trim();
  if (brief.length < 8) throw new HttpError(400, 'Describe the system design objective (at least 8 characters).');
  if (brief.length > MAX_DESIGN_BRIEF) throw new HttpError(400, 'The system design brief is limited to 5000 characters.');
  rejectPatientIdentifiers(brief);
  return brief;
}

function rejectPatientIdentifiers(...values) {
  const text = values.map(value => String(value || '')
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))).join('\n');
  const patterns = [
    /\b(?:MRN|medical[\s_-]*record[\s_-]*number|patient[\s_-]*(?:(?:record|chart|account)[\s_-]*)?(?:number|no|id|identifier)|date[\s_-]*of[\s_-]*birth|DOB)\s*[:#=-]?\s*[A-Z0-9][A-Z0-9/-]{2,}\b/i,
    /\bpatient[\s_-]*name\s*(?:is|:|=)?\s*[\p{L}][\p{L}'-]+(?:\s+[\p{L}][\p{L}'-]+){0,2}|\bpatient\s+(?:is named|named)\s+[\p{L}][\p{L}'-]+(?:\s+[\p{L}][\p{L}'-]+){0,2}/iu,
    /\b(?:DOB|date[\s_-]*of[\s_-]*birth)\s*[:#=-]?\s*\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/i,
    /(?:اسم\s*(?:المريض|المريضة)\s*[:：]?\s*[\p{L}]+(?:\s+[\p{L}]+){0,2}|(?:رقم\s*(?:الملف\s*الطبي|المريض|السجل\s*الطبي))\s*[:：]?\s*[A-Z0-9][A-Z0-9-]{2,})/iu,
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
    /(?<!\w)(?:\+\d{1,3}[ .-]?)?(?:\(?\d{2,4}\)?[ .-]?)?\d{3}[ .-]?\d{4}(?!\w)/,
    /\b\d{10,15}\b/,
  ];
  if (patterns.some(pattern => pattern.test(text))) {
    throw new HttpError(400, 'Do not enter patient-identifiable information, contact details, or medical record identifiers.');
  }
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
      // Evidence details can contain free-text round findings. Keep only
      // stable rule codes, fixed labels and numeric weights in external context.
      evidence: (item.evidence || []).slice(0, 8).map(x => ({
        code: String(x.code || '').slice(0, 80),
        finding: String(x.label || '').slice(0, 160),
        points: Number.isFinite(Number(x.points)) ? Number(x.points) : 0,
      })),
      suggested_actions: (item.recommendations || []).slice(0, 8).map(x => String(x).slice(0, 500)),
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
      maintenance_trend: (() => {
        const trend = item.maintenance_trend || {};
        return {
          status: trend.status || 'Insufficient History',
          method: 'Descriptive work-order trend indicators; not a predictive model or failure probability.',
          completed_corrective_work_orders_180_days: Number(trend.completed_corrective_work_orders_180_days || 0),
          recent_90_day_count: Number(trend.recent_90_day_count || 0),
          preceding_90_day_count: Number(trend.preceding_90_day_count || 0),
          signals: (trend.signals || []).slice(0, 8).map(signal => ({
            code: String(signal.code || '').slice(0, 80),
            label: String(signal.label || '').slice(0, 160),
          })),
        };
      })(),
      latest_inspection_status: item.latest_round_status || null,
      latest_inspection_date: item.latest_round_date || null,
      calibration_due_date: item.cal_due_date || null,
      cybersecurity_risk: item.cyber_risk || null,
      patch_status: item.patch_status || null,
    },
  };
}

async function askProvider(question, context, mode = 'equipment', providerId = 'openai', ctx) {
  const isDesign = mode === 'system-design';
  const messages = [
    { role: 'system', content: isDesign ? SYSTEM_PROMPTS.systemDesign : SYSTEM_PROMPTS.equipment },
    {
      role: 'user',
      content: JSON.stringify(isDesign
        ? { system_design_brief: question, product_constraints: context }
        : {
          engineering_question: question,
          equipment_and_maintenance_evidence: context,
          conversation_history: context.conversation_history || [],
        }),
    },
  ];
  try { return await providerManager.get(providerId, ctx).chat(messages); }
  catch (error) {
    if (/timed out/i.test(error.message)) throw new HttpError(504, 'AI provider timed out. Please retry later.');
    if (error.status === 400) throw new HttpError(400, error.message);
    throw new HttpError(502, error.message || 'Could not connect to the AI provider.');
  }
}

function offlineAnswer(question, context) {
  const arabic = /[\u0600-\u06FF]/.test(question);
  const equipment = context.equipment || {};
  const review = context.engineering_review || {};
  const maintenance = context.maintenance || {};
  const evidence = Array.isArray(review.evidence) ? review.evidence.slice(0, 8) : [];
  const actions = Array.isArray(review.suggested_actions) ? review.suggested_actions.slice(0, 8) : [];
  const device = [equipment.category, equipment.manufacturer, equipment.model].filter(Boolean).join(' · ')
    || (arabic ? 'بيانات تعريف الجهاز غير مكتملة' : 'Equipment details are incomplete');
  const facts = [
    equipment.registered_service_status
      ? (arabic ? 'حالة الأصل المسجلة: ' : 'Registered asset status: ') + equipment.registered_service_status : null,
    review.priority_band
      ? (arabic ? 'أولوية المراجعة: ' : 'Review priority: ') + review.priority_band : null,
    Number(maintenance.overdue_preventive_maintenance_count) > 0
      ? (arabic ? 'الصيانة الوقائية المتأخرة: ' : 'Overdue preventive-maintenance schedules: ') + maintenance.overdue_preventive_maintenance_count : null,
    Number(maintenance.open_recall_count) > 0
      ? (arabic ? 'استدعاءات مفتوحة مرتبطة: ' : 'Open recall associations: ') + maintenance.open_recall_count : null,
    maintenance.latest_inspection_status
      ? (arabic ? 'آخر نتيجة جولة مكتملة: ' : 'Latest completed round result: ') + maintenance.latest_inspection_status : null,
    maintenance.calibration_due_date
      ? (arabic ? 'تاريخ استحقاق المعايرة المسجل: ' : 'Recorded calibration due date: ') + maintenance.calibration_due_date : null,
  ].filter(Boolean);
  const evidenceLines = evidence.map(item =>
    '- ' + [item.finding || item.code, item.detail].filter(Boolean).join(': ')
  );
  const actionLines = actions.map(item => '- ' + item);
  const q = String(question || '').toLowerCase();
  const checks = [];
  if (/alarm|error code|fault code|إنذار|رمز الخطأ|رمز العطل/.test(q)) {
    checks.push(arabic
      ? 'سجّل رمز الإنذار كما يظهر، ووقت حدوثه والظروف المصاحبة؛ راجع دليل الشركة المصنّعة ولا تتجاوز الإنذارات أو دوائر الحماية.'
      : 'Record the exact alarm code, time and operating conditions; consult the OEM manual and never bypass alarms or protective circuits.');
  }
  if (/battery|power|بطارية|طاقة|كهرباء/.test(q)) {
    checks.push(arabic
      ? 'افحص بصرياً الكابل ومصدر التغذية والموصلات والبطارية وفق إجراء الشركة المصنّعة؛ أوقف الاستخدام وصعّد الحالة عند وجود تلف أو سخونة أو انتفاخ.'
      : 'Visually inspect the power lead, supply, connectors and battery under the OEM procedure; stop use and escalate visible damage, overheating or swelling.');
  }
  if (/calibrat|test equipment|معايرة|جهاز اختبار/.test(q)) {
    checks.push(arabic
      ? 'تحقق من صلاحية شهادة معايرة أجهزة الاختبار ومن ملاءمة الجهاز وطريقة القياس للإجراء المعتمد.'
      : 'Verify that test-equipment calibration is current and that the instrument and measurement method match the approved procedure.');
  }
  if (/preventive|\bpm\b|maintenance|صيانة وقائية|الصيانة|الوقائية/.test(q)) {
    checks.push(arabic
      ? 'راجع موعد الصيانة والإجراء المعتمد وإصدار دليل الشركة المصنّعة، ولا تستنتج فترة صيانة أو حدود قبول غير موثقة.'
      : 'Check the due date, approved maintenance procedure and applicable OEM manual revision; do not invent intervals or acceptance limits.');
  }
  if (/cyber|software|firmware|شبكة|برمجيات|تحديث/.test(q)) {
    checks.push(arabic
      ? 'نسّق أي تغيير برمجي أو شبكي مع تقنية المعلومات والهندسة الطبية، ولا تثبّت تحديثاً أو برنامجاً غير معتمد.'
      : 'Coordinate software or network changes with hospital IT and biomedical engineering; do not install unapproved updates or software.');
  }
  if (!checks.length) {
    checks.push(arabic
      ? 'ابدأ بمراجعة سجل الجهاز والملاحظات والأدلة المسجلة، ثم اتبع إجراء الفحص المعتمد ودليل الشركة المصنّعة.'
      : 'Start by reviewing the asset record and recorded evidence, then follow the approved inspection procedure and OEM documentation.');
  }
  const trend = maintenance.maintenance_trend;
  if (arabic) {
    return [
      'إرشاد MediCore المحلي — يعمل دون إرسال بيانات إلى مزود خارجي.',
      'هذا الوضع يعتمد على قواعد واضحة وبيانات الصيانة المسجلة، وليس نموذجاً لغوياً توليدياً.',
      '',
      'الجهاز: ' + device,
      ...facts,
      '',
      'الأدلة المسجلة:',
      ...(evidenceLines.length ? evidenceLines : ['- لا توجد أدلة هندسية محددة في سجل المراجعة الحالي. عدم وجود تنبيه لا يثبت سلامة الجهاز.']),
      '',
      'الإجراءات المقترحة المسجلة:',
      ...(actionLines.length ? actionLines : ['- لا توجد توصيات مسجلة؛ راجع الإجراء المعتمد ودليل الشركة المصنّعة.']),
      '',
      'قائمة تحقق مرتبطة بالسؤال:',
      ...checks.map(x => '- ' + x),
      trend?.method ? '' : null,
      trend?.method ? 'اتجاه الصيانة: ' + trend.method : null,
      '',
      'حدود الاستخدام: لا يقرأ هذا الوضع كتيبات الشركة المصنّعة ولا يشخّص سبب العطل ولا يحدد صلاحية الجهاز. يجب أن يراجع مهندس أجهزة طبية مؤهل النتائج، ولا يجوز استخدامه لتجاوز وسائل الحماية أو اعتماد إعادة الجهاز للخدمة.',
    ].filter(x => x !== null).join('\n');
  }
  return [
    'MediCore local guidance — no data was sent to an external provider.',
    'This mode uses transparent rules and recorded maintenance evidence; it is not a generative language model.',
    '',
    'Equipment: ' + device,
    ...facts,
    '',
    'Recorded evidence:',
    ...(evidenceLines.length ? evidenceLines : ['- No specific engineering evidence is recorded in the current review. The absence of an alert does not prove that the equipment is safe.']),
    '',
    'Recorded suggested actions:',
    ...(actionLines.length ? actionLines : ['- No actions are recorded; consult the approved procedure and OEM documentation.']),
    '',
    'Question-related safety checklist:',
    ...checks.map(x => '- ' + x),
    trend?.method ? '' : null,
    trend?.method ? 'Maintenance trend method: ' + trend.method : null,
    '',
    'Limitations: this mode does not read OEM manuals, diagnose a fault or determine equipment fitness for use. A qualified biomedical engineer must review the findings. Never use it to bypass protective systems or authorize return to clinical service.',
  ].filter(x => x !== null).join('\n');
}

function consumeRateLimit(user) {
  const now = Date.now();
  const key = String(user.id || user.username);
  const bucket = buckets.get(key) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now >= bucket.reset) { bucket.count = 0; bucket.reset = now + 15 * 60 * 1000; }
  bucket.count += 1;
  buckets.set(key, bucket);
  if (bucket.count > 10) throw new HttpError(429, 'AI assistance limit reached. Try again in 15 minutes.');
}

function requireExternalConsent(body, providerId) {
  if (body.external_ai_consent !== true) {
    throw new HttpError(400, 'Explicit consent is required before sharing information with the external AI provider.');
  }
  if (!providerManager.configured(providerId)) {
    throw new HttpError(503, `${PROVIDERS[providerId].label} is not configured on the MediCore server.`);
  }
}

async function localChat(localService, messages) {
  try { return await localService.chat(messages); }
  catch (error) {
    const status = /timed out/i.test(error.message) ? 504 : 503;
    throw new HttpError(status, `Local AI is unavailable: ${String(error.message || 'provider request failed').slice(0, 250)}`);
  }
}

function requestHistory(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10 || value.some(turn =>
    !turn || !['user', 'assistant'].includes(turn.role) || typeof turn.content !== 'string'
      || turn.content.length < 1
      || turn.content.length > (turn.role === 'user' ? MAX_QUESTION : MAX_HISTORY_ASSISTANT_MESSAGE))
    || value.reduce((total, turn) => total + (typeof turn?.content === 'string' ? turn.content.length : 0), 0) > MAX_HISTORY_CHARS) {
    throw new HttpError(400, 'Conversation history is too large or contains an unsupported message.');
  }
  return value.map(({ role, content }) => ({ role, content }));
}

async function ask(ctx, body = {}, reviewModule, provider = askProvider, localService = localAiClient, retrieve = knowledgeRetrieval.retrieve) {
  requireStaff(ctx);
  const question = validateQuestion(body.question);
  const assetId = Number(body.asset_id);
  if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new HttpError(400, 'Select a valid equipment asset.');
  const providerId = body.provider ? normalizeProvider(body.provider) : providerManager.activeProvider(ctx);
  if (!providerManager.isEnabled(ctx)) throw new HttpError(503, 'MediCore AI is disabled by the administrator.');
  if (PROVIDERS[providerId].external) requireExternalConsent(body, providerId);
  const history = requestHistory(body.history);
  if (history.length) rejectPatientIdentifiers(...history.map(turn => turn.content));
  const review = reviewModule.list(ctx, {}).items.find(x => Number(x.asset_id) === assetId);
  if (!review) throw new HttpError(404, 'Equipment not found in the engineering review.');
  const context = buildEquipmentContext(review);
  let result;
  let sources = [];
  consumeRateLimit(ctx.user);
  if (providerId === 'ollama') {
    const asset = crud.get(ctx, 'assets', assetId);
    sources = retrieve(ctx, question, { assetId, modelId: asset.model_id });
    try {
      result = await localChat(localService, [
        { role: 'system', content: SYSTEM_PROMPTS.localEquipment },
        ...history,
        {
          role: 'user',
          content: JSON.stringify({
            engineering_question: question,
            equipment_and_maintenance_evidence: context,
            authorized_knowledge_excerpts: sources.map(({ source_id, title, type, revision, excerpt }) => ({
              source_id, title, type, revision, excerpt,
            })),
          }),
        },
      ]);
    } catch (error) {
      if (![503, 504].includes(error.status)) throw error;
      sources = [];
      result = {
        answer: offlineAnswer(question, context),
        model: 'MediCore Offline Rules v1',
        provider: 'offline-rules',
        mode: 'offline',
      };
    }
  } else {
    result = await provider(question, { ...context, conversation_history: history }, 'equipment', providerId, ctx);
  }
  crud.audit(ctx, 'ai-assist', 'assets', assetId,
    'AI engineering guidance requested for asset ' + assetId,
    {
      model: result.model,
      provider: result.provider || providerId,
      mode: result.mode || (PROVIDERS[providerId].external ? 'external' : 'local'),
      evidence_codes: context.engineering_review.evidence.map(x => x.code),
      source_document_ids: sources.map(x => x.document_id),
    });
  return {
    ...result,
    mode: result.mode || (PROVIDERS[providerId].external ? 'external' : 'local'),
    external_data_shared: PROVIDERS[providerId].external,
    asset_id: assetId,
    evidence_codes: context.engineering_review.evidence.map(x => x.code),
    sources,
    provider: result.provider || providerId,
    advisory_only: true,
    disclaimer: result.mode === 'offline'
      ? 'Offline rules-based guidance summarizes recorded evidence and safe general checks. It is not a generative language model, safety certification, diagnosis or authorization to return equipment to clinical use.'
      : 'AI-generated engineering support must be verified by qualified biomedical engineering staff. It is not a safety certification or authorization to return equipment to clinical use.',
  };
}

async function design(ctx, body = {}, provider = askProvider, localService = localAiClient) {
  requireStaff(ctx);
  const brief = validateDesignBrief(body.brief);
  const providerId = body.provider ? normalizeProvider(body.provider) : providerManager.activeProvider(ctx);
  if (!providerManager.isEnabled(ctx)) throw new HttpError(503, 'MediCore AI is disabled by the administrator.');
  if (PROVIDERS[providerId].external) requireExternalConsent(body, providerId);
  let result;
  if (PROVIDERS[providerId].external) {
    consumeRateLimit(ctx.user);
    result = await provider(brief, DESIGN_CONTEXT, 'system-design', providerId, ctx);
  } else {
    consumeRateLimit(ctx.user);
    result = await localChat(localService, [
      { role: 'system', content: SYSTEM_PROMPTS.systemDesign },
      { role: 'user', content: JSON.stringify({ system_design_brief: brief, product_constraints: DESIGN_CONTEXT }) },
    ]);
  }
  crud.audit(ctx, 'ai-design-assist', 'medicore_system_design', null,
    'AI system design proposal requested',
    { model: result.model, provider: providerId, mode: 'system-design' });
  return {
    ...result,
    mode: 'system-design',
    provider: result.provider || providerId,
    advisory_only: true,
    disclaimer: 'This is an AI-generated draft design, not an approved change. A human system owner must review its assumptions, security, clinical-engineering fit, implementation plan, and test evidence before any work begins.',
  };
}

function updateSettings(ctx, body = {}) {
  if (!ctx.user || ctx.user.role !== 'admin') throw new HttpError(403, 'Administrator role required.');
  const providerId = normalizeProvider(body.provider || providerManager.activeProvider(ctx));
  if (process.env.MEDICORE_AI_PROVIDER && providerId !== normalizeProvider(process.env.MEDICORE_AI_PROVIDER)) {
    throw new HttpError(409, 'The AI provider is managed by MEDICORE_AI_PROVIDER on the Windows server.');
  }
  if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'AI enabled must be true or false.');
  if (/^(0|false|off)$/i.test(String(process.env.MEDICORE_AI_ENABLED || '')) && body.enabled) {
    throw new HttpError(409, 'AI is disabled by MEDICORE_AI_ENABLED on the Windows server.');
  }
  let model;
  if (body.model !== undefined) {
    if (providerId === 'ollama' || process.env.MEDICORE_AI_MODEL) {
      throw new HttpError(409, 'This model is managed by the Windows server environment.');
    }
    model = String(body.model).trim();
    if (!/^[A-Za-z0-9._:-]{1,120}$/.test(model)) throw new HttpError(400, 'Model names may contain only letters, numbers, dots, underscores, colons, and hyphens.');
  }
  if (!process.env.MEDICORE_AI_PROVIDER) {
    ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run('medicore_ai_provider', providerId);
  }
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run('medicore_ai_enabled', body.enabled ? '1' : '0');
  if (model) {
    ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(`medicore_ai_model_${providerId}`, model);
  }
  crud.audit(ctx, 'medicore-ai-settings', 'settings', null, 'MediCore AI provider settings changed', {
    provider: providerId,
    enabled: body.enabled,
  });
  return { ok: true, active_provider: providerId, ai_enabled: body.enabled };
}

async function testConnection(ctx, body = {}) {
  if (!ctx.user || ctx.user.role !== 'admin') throw new HttpError(403, 'Administrator role required.');
  const providerId = normalizeProvider(body.provider);
  try { return await providerManager.test(providerId, ctx); }
  catch (error) {
    return {
      id: providerId,
      provider: PROVIDERS[providerId].label,
      model: providerManager.model(providerId, ctx),
      configured: providerManager.configured(providerId),
      available: false,
      error: /timed out/i.test(error.message) ? 'Connection timed out.' : 'Unable to connect to the configured AI provider.',
    };
  }
}

module.exports = {
  status, ask, design, validateQuestion, validateDesignBrief, buildEquipmentContext,
  updateSettings, testConnection, requestHistory, rejectPatientIdentifiers, questionHasPatientIdentifiers,
  offlineAnswer, DESIGN_CONTEXT, SYSTEM_PROMPTS,
};
