'use strict';

// Routing metadata only. Domains are not independently trained or autonomous agents.
const DOMAINS = [
  { id: 'KD-01', name_en: 'Biomedical Engineering Fundamentals', name_ar: 'أساسيات الهندسة الطبية الحيوية', description_en: 'Biomedical engineering principles, terminology and safe engineering practice.', keywords: ['biomedical engineering', 'clinical engineering', 'medical engineering', 'electrical safety', 'grounding', 'leakage current', 'هندسة طبية', 'هندسة طبية حيوية', 'الهندسة الطبية الحيوية', 'أساسيات الهندسة الطبية', 'هندسة سريرية', 'تأريض', 'تيار التسرب'] },
  { id: 'KD-02', name_en: 'Medical Equipment & Device Families', name_ar: 'الأجهزة الطبية وعائلاتها', description_en: 'Device families, operating principles, components and model applicability.', keywords: ['ventilator', 'patient monitor', 'spo2', 'infusion pump', 'syringe pump', 'defibrillator', 'ecg', 'electrocardiograph', 'ultrasound', 'x-ray', 'anesthesia machine', 'sterilizer', 'autoclave', 'laboratory analyzer', 'جهاز تنفس', 'جهاز التنفس', 'التنفس الصناعي', 'جهاز مراقبة المريض', 'مراقبة المريض', 'مضخة محاليل', 'مضخة حقن', 'جهاز صدمات', 'تخطيط القلب', 'سونار', 'اشعة', 'أشعة', 'جهاز تخدير', 'تعقيم', 'محلل مختبر'] },
  { id: 'KD-03', name_en: 'OEM Manuals & Technical Documentation', name_ar: 'أدلة الشركات المصنّعة والوثائق الفنية', description_en: 'Manufacturer manuals, service bulletins, revisions and source citations.', keywords: ['oem manual', 'service manual', 'operator manual', 'technical bulletin', 'service bulletin', 'manual revision', 'manufacturer instructions', 'دليل الشركة', 'دليل الصيانة', 'كتيب الصيانة', 'دليل التشغيل', 'نشرة فنية', 'نشرة الشركة', 'إصدار الدليل'] },
  { id: 'KD-04', name_en: 'Preventive Maintenance & Inspection', name_ar: 'الصيانة الوقائية والفحص', description_en: 'Preventive maintenance planning, inspection checklists and evidence completeness.', keywords: ['preventive maintenance', 'maintenance schedule', 'inspection checklist', 'biomedical round', 'routine inspection', 'pm schedule', 'صيانة وقائية', 'الصيانة الوقائية', 'جدول الصيانة', 'قائمة فحص', 'فحص دوري', 'جولة هندسية', 'جولات الهندسة الطبية'] },
  { id: 'KD-05', name_en: 'Corrective Maintenance & Troubleshooting', name_ar: 'الصيانة التصحيحية واستكشاف الأعطال', description_en: 'Fault context, troubleshooting evidence and safe diagnostic guidance.', keywords: ['troubleshooting', 'fault code', 'error code', 'alarm code', 'equipment breakdown', 'repair fault', 'device malfunction', 'استكشاف الأعطال', 'استكشاف العطل', 'رمز الخطأ', 'رمز العطل', 'إنذار الجهاز', 'عطل الجهاز', 'خلل الجهاز', 'العطل', 'اعطال', 'أعطال', 'الصيانة التصحيحية'] },
  { id: 'KD-06', name_en: 'Electrical Safety & Testing', name_ar: 'السلامة الكهربائية والاختبارات', description_en: 'Electrical safety testing concepts and approved test procedures.', keywords: ['electrical safety test', 'leakage current test', 'earth resistance', 'insulation resistance', 'iec 60601', 'electrical tester', 'اختبار السلامة الكهربائية', 'تيار التسرب', 'مقاومة العزل', 'اختبار التأريض', 'فحص كهربائي', 'جهاز اختبار السلامة'] },
  { id: 'KD-07', name_en: 'Calibration & Metrology', name_ar: 'المعايرة والمترولوجيا', description_en: 'Calibration traceability, uncertainty and out-of-tolerance handling.', keywords: ['calibration', 'calibrator', 'metrology', 'measurement uncertainty', 'traceability', 'out of tolerance', 'معايرة', 'جهاز معايرة', 'عدم اليقين', 'تتبعية القياس', 'خارج حدود المعايرة', 'شهادة معايرة'] },
  { id: 'KD-08', name_en: 'Parts, Procurement & Supply Chain', name_ar: 'قطع الغيار والمشتريات والإمداد', description_en: 'Spare-part evidence, inventory, sourcing and procurement proposals.', keywords: ['spare part', 'parts compatibility', 'procurement', 'stock level', 'reorder', 'supplier', 'vendor', 'قطع غيار', 'توافق القطع', 'مشتريات', 'مخزون', 'إعادة الطلب', 'مورد', 'مخازن'] },
  { id: 'KD-09', name_en: 'Asset Lifecycle & Technology Planning', name_ar: 'دورة حياة الأصول والتخطيط التقني', description_en: 'Asset lifecycle, obsolescence, utilization and replacement planning.', keywords: ['asset lifecycle', 'equipment replacement', 'obsolescence', 'technology planning', 'asset utilization', 'دورة حياة الأصل', 'إحلال الأجهزة', 'استبدال الجهاز', 'تقادم الأجهزة', 'تخطيط تقني', 'عمر الجهاز'] },
  { id: 'KD-10', name_en: 'Recalls, Safety Notices & Vigilance', name_ar: 'الاستدعاءات وإشعارات السلامة', description_en: 'Recall notices, affected models and serial-range review workflows.', keywords: ['recall notice', 'medical device recall', 'field safety notice', 'safety alert', 'field safety corrective action', 'استدعاء جهاز', 'استدعاءات', 'إشعار سلامة', 'تحذير سلامة', 'تنبيه الشركة المصنّعة'] },
  { id: 'KD-11', name_en: 'Biomedical Cybersecurity & Connectivity', name_ar: 'الأمن السيبراني واتصال الأجهزة الطبية', description_en: 'Device network inventory, secure connectivity and vulnerability advisories.', keywords: ['cybersecurity', 'cyber security', 'network security', 'firmware update', 'software patch', 'vulnerability', 'device network', 'امن سيبراني', 'أمن سيبراني', 'حماية الشبكة', 'تحديث البرنامج الثابت', 'ثغرة أمنية', 'اتصال الجهاز بالشبكة'] },
  { id: 'KD-12', name_en: 'Standards, Quality & Regulatory Evidence', name_ar: 'المعايير والجودة والأدلة التنظيمية', description_en: 'Applicable standards, quality controls and jurisdiction-specific evidence.', keywords: ['standard compliance', 'regulatory requirement', 'quality management', 'accreditation', 'iso 13485', 'iec standard', 'standards and metrology', 'المواصفات والمقاييس', 'المعايير', 'متطلبات تنظيمية', 'إدارة الجودة', 'اعتماد', 'امتثال', 'المواصفات السودانية'] },
  { id: 'KD-13', name_en: 'Hospital Operations & Department Workflows', name_ar: 'تشغيل المستشفى وسير عمل الأقسام', description_en: 'Department ownership, biomedical rounds, transfers and handovers.', keywords: ['department workflow', 'equipment transfer', 'handover', 'service request workflow', 'biomedical operations', 'سير عمل القسم', 'نقل الجهاز', 'تسليم الجهاز', 'استلام الجهاز', 'طلب صيانة', 'تشغيل الهندسة الطبية'] },
  { id: 'KD-14', name_en: 'Maintenance Analytics & Reliability', name_ar: 'تحليلات الصيانة والاعتمادية', description_en: 'Descriptive reliability indicators, downtime, MTTR and MTBF.', keywords: ['mtbf', 'mttr', 'downtime', 'failure trend', 'reliability analysis', 'maintenance analytics', 'repeat failure', 'تحليل الصيانة', 'زمن التوقف', 'تكرار الأعطال', 'اعتمادية الأجهزة', 'مؤشرات الصيانة'] },
  { id: 'KD-15', name_en: 'Engineering Reports & Knowledge Communication', name_ar: 'التقارير الهندسية والتواصل المعرفي', description_en: 'Evidence-based technical summaries, reports and handovers.', keywords: ['engineering report', 'maintenance report', 'technical summary', 'management dashboard', 'shift handover report', 'تقرير هندسي', 'تقرير صيانة', 'ملخص فني', 'تقرير الإدارة', 'تقرير الوردية', 'إحصائيات الهندسة الطبية'] },
  { id: 'KD-16', name_en: 'Integration & Interoperability', name_ar: 'التكامل والتشغيل البيني', description_en: 'QR/barcode workflows, APIs and approved interoperability mappings.', keywords: ['integration api', 'interoperability', 'qr code', 'barcode', 'hl7', 'fhir', 'dicom', 'device connectivity', 'تكامل الأنظمة', 'التشغيل البيني', 'رمز qr', 'باركود', 'ربط الأجهزة', 'واجهة برمجية'] },
  { id: 'KD-17', name_en: 'Biomedical Learning & Training', name_ar: 'التعلم والتدريب في الهندسة الطبية', description_en: 'Role-based learning and competency support grounded in approved material.', keywords: ['biomedical training', 'training material', 'competency checklist', 'learning module', 'technician training', 'تدريب الهندسة الطبية', 'تدريب المهندسين', 'تدريب الفنيين', 'التعلم', 'الكفاءة المهنية', 'مادة تعليمية'] },
  { id: 'KD-18', name_en: 'Data Quality & Knowledge Governance', name_ar: 'جودة البيانات وحوكمة المعرفة', description_en: 'Source provenance, document versions, duplicates and data quality.', keywords: ['data quality', 'source validation', 'document version', 'duplicate records', 'provenance', 'stale source', 'knowledge governance', 'جودة البيانات', 'التحقق من المصدر', 'إصدار الوثيقة', 'سجلات مكررة', 'توثيق المصدر', 'حوكمة المعرفة'] },
].map(domain => Object.freeze({
  ...domain,
  implementation_status: 'registry_only',
  operational_note: 'Routing metadata only; not an independently implemented or trained AI agent.',
  keywords: Object.freeze(domain.keywords),
}));

const BY_ID = new Map(DOMAINS.map(domain => [domain.id, domain]));

function normalizeText(value) {
  return String(value || '').toLowerCase().normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[ـ]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function containsTerm(text, term) {
  const value = normalizeText(term);
  if (!value) return false;
  if (/^[a-z0-9][a-z0-9 .+-]*$/i.test(value) && value.length <= 4) {
    return new RegExp('(^|[^a-z0-9])' + value + '($|[^a-z0-9])', 'i').test(text);
  }
  return text.includes(value);
}

function routeQuestion(question, limit = 4) {
  const text = normalizeText(question);
  if (!text) return { domains: [], confidence: 'none', needs_clarification: true };
  const max = Math.max(1, Math.min(6, Number(limit) || 4));
  const ranked = DOMAINS.map(domain => {
    const matched = domain.keywords.filter(term => containsTerm(text, term));
    return { domain, score: matched.length, matched_keywords: matched.slice(0, 5) };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.domain.id.localeCompare(b.domain.id))
    .slice(0, max);
  if (!ranked.length) return { domains: [], confidence: 'none', needs_clarification: true };
  const top = ranked[0].score;
  const second = ranked[1] ? ranked[1].score : 0;
  const confidence = top >= 3 && top > second ? 'high' : top >= 2 ? 'medium' : 'low';
  return {
    domains: ranked.map(item => ({
      id: item.domain.id, name_en: item.domain.name_en, name_ar: item.domain.name_ar,
      score: item.score, matched_keywords: item.matched_keywords,
      implementation_status: item.domain.implementation_status,
    })),
    confidence,
    needs_clarification: confidence === 'low',
  };
}

function getDomain(id) {
  return BY_ID.get(String(id || '').trim()) || null;
}

function summary() {
  return {
    total_domains: DOMAINS.length,
    registry_only_domains: DOMAINS.length,
    operational_specialist_agents: 0,
    routing_mode: 'bilingual-keyword-assisted',
    model_training_enabled: false,
    note: 'Domains are a governed registry. Real specialist capability requires approved knowledge, permissions, evaluations and biomedical review.',
    domains: DOMAINS.map(({ keywords, ...domain }) => ({ ...domain })),
  };
}

module.exports = { DOMAINS, getDomain, routeQuestion, summary, normalizeText };
