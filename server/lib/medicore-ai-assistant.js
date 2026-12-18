// MediCore CMMS AI - optional, human-in-the-loop engineering assistant
// Sends only equipment-maintenance context; never sends patient records.
'use strict';

const https = require('node:https');
const crud = require('./crud');
const { HttpError } = crud;
const aiKnowledge = require('./medicore-ai-knowledge');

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
  const externalConfigured = configured();
  return {
    enabled: true,
    mode: externalConfigured ? 'offline-and-external-optional' : 'offline',
    provider: externalConfigured ? 'OpenAI API (optional)' : 'MediCore built-in offline rules',
    model: externalConfigured ? (process.env.MEDICORE_AI_MODEL || 'gpt-4.1-mini') : 'MediCore Offline Rules v1',
    external_provider_configured: externalConfigured,
    knowledge_version: aiKnowledge.VERSION,
    curated_device_types: aiKnowledge.KNOWLEDGE.length,
    reference_device_types: aiKnowledge.REFERENCE_TYPE_COUNT,
    learning_policy: 'External knowledge is staged for review; automatic publication is disabled.',
    external_consent_required: true,
    privacy: externalConfigured
      ? 'Offline guidance is always available. Equipment context and the question leave this server only when the user explicitly selects external AI for that request.'
      : 'Offline guidance runs on this server. No AI provider is contacted and no equipment context is sent externally.',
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
      reference_knowledge: aiKnowledge.findDeviceKnowledge({ device_category: item.device_category }),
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
          'When the user writes Arabic, answer in clear, professional Modern Standard Arabic, with short direct sentences; avoid dialect, awkward literal translation and unexplained English phrases.',
          'Explain an English technical term or acronym in Arabic the first time it appears, then retain the standard acronym in parentheses when useful.',
          'Use any reference_knowledge only as general engineering background. Mark it as general guidance, never as an OEM instruction, approved procedure, acceptance limit or validated PM interval.',
          'Do not claim to learn, remember or update trusted knowledge from this conversation. New external information must be source-checked and approved by an authorized human before publication.',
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
  const reference = equipment.reference_knowledge || null;
  const referenceArabic = reference ? [
    '',
    'معرفة هندسية مرجعية عامة — الإصدار ' + reference.version + ':',
    'الغرض من الجهاز: ' + reference.purpose_ar,
    'فحوص هندسية عامة مقترحة:',
    ...(reference.checks_ar || []).map(x => '- ' + x),
    reference.typical_tests_from_reference ? 'اختبارات مرجعية شائعة: ' + reference.typical_tests_from_reference : null,
    reference.typical_pm_interval_months ? 'فترة صيانة مرجعية عامة: ' + reference.typical_pm_interval_months + ' شهر؛ ليست متطلباً من الشركة المصنعة ويجب التحقق منها.' : null,
    'تنبيه: ' + reference.caution_ar,
  ].filter(Boolean) : [];
  const referenceEnglish = reference ? [
    '',
    'General engineering reference — version ' + reference.version + ':',
    'Device purpose: ' + reference.purpose_en,
    'General engineering checks:',
    ...(reference.checks_en || []).map(x => '- ' + x),
    reference.typical_tests_from_reference ? 'Common reference tests: ' + reference.typical_tests_from_reference : null,
    reference.typical_pm_interval_months ? 'Typical reference PM interval: ' + reference.typical_pm_interval_months + ' months; not an OEM requirement and must be verified.' : null,
    'Caution: ' + reference.caution_en,
  ].filter(Boolean) : [];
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
      ...referenceArabic,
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
    ...referenceEnglish,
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

async function ask(ctx, body = {}, reviewModule, provider = askProvider) {
  requireStaff(ctx);
  const question = validateQuestion(body.question);
  const assetId = Number(body.asset_id);
  if (!Number.isSafeInteger(assetId) || assetId <= 0) throw new HttpError(400, 'Select a valid equipment asset.');

  const review = reviewModule.list(ctx, {}).items.find(x => Number(x.asset_id) === assetId);
  if (!review) throw new HttpError(404, 'Equipment not found in the engineering review.');
  const context = buildEquipmentContext(review);

  const now = Date.now();
  for (const [bucketKey, bucketValue] of buckets) {
    if (now >= bucketValue.reset) buckets.delete(bucketKey);
  }
  const key = String(ctx.user.id || ctx.user.username);
  const bucket = buckets.get(key) || { count: 0, reset: now + 15 * 60 * 1000 };
  if (now >= bucket.reset) { bucket.count = 0; bucket.reset = now + 15 * 60 * 1000; }
  bucket.count += 1;
  buckets.set(key, bucket);
  if (bucket.count > 10) throw new HttpError(429, 'AI assistance limit reached. Try again in 15 minutes.');

  // External inference is used only when a provider key exists AND the user
  // explicitly opts in for this single request. Otherwise stay on this server.
  // A checkbox is not enough if the prompt itself visibly contains common
  // patient identifiers. Reject these before any external request is made.
  if (body.external_ai_consent === true && configured() && questionHasPatientIdentifiers(question)) {
    throw new HttpError(400, 'Remove patient names, medical record numbers, contact details or other patient identifiers before using external AI.');
  }
  const useExternalProvider = body.external_ai_consent === true && configured();
  const result = useExternalProvider
    ? await provider(question, context)
    : { answer: offlineAnswer(question, context), model: 'MediCore Offline Rules v1' };

  crud.audit(ctx, 'ai-assist', 'assets', assetId,
    'AI engineering guidance requested for asset ' + assetId,
    {
      model: result.model,
      mode: useExternalProvider ? 'external' : 'offline',
      evidence_codes: context.engineering_review.evidence.map(x => x.code),
    });
  return {
    ...result,
    mode: useExternalProvider ? 'external' : 'offline',
    external_data_shared: useExternalProvider,
    asset_id: assetId,
    evidence_codes: context.engineering_review.evidence.map(x => x.code),
    knowledge_version: aiKnowledge.VERSION,
    advisory_only: true,
    disclaimer: useExternalProvider
      ? 'AI-generated engineering support must be verified by qualified biomedical engineering staff. It is not a safety certification or authorization to return equipment to clinical use.'
      : 'Offline rules-based guidance summarizes recorded evidence and safe general checks. It is not a generative language model, safety certification, diagnosis or authorization to return equipment to clinical use.',
  };
}

module.exports = { status, ask, validateQuestion, questionHasPatientIdentifiers, buildEquipmentContext };
