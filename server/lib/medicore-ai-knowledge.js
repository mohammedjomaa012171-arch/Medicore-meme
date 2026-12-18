// MediCore AI - versioned bilingual medical-equipment knowledge seed.
// This is curated reference guidance, not an OEM service manual or a validated
// maintenance procedure. Never use it to set clinical acceptance limits.
'use strict';

const { REFERENCE } = require('./device-reference');

const VERSION = '2026.12.1';

const KNOWLEDGE = [
  {
    type: 'Ventilator',
    aliases: ['ventilator', 'ventilation', 'جهاز تنفس صناعي', 'منفسة', 'منفس صناعي'],
    purpose_ar: 'يدعم أو يستبدل جزءاً من عملية التنفس، ويضبط توصيل الغاز وفق الإعدادات السريرية.',
    purpose_en: 'Supports or replaces part of the breathing process and delivers gas according to clinical settings.',
    checks_ar: [
      'افحص مصدر الكهرباء والبطارية والكابلات والموصلات.',
      'راجع سلامة دائرة التنفس والمرشحات والأنابيب والتوصيلات وفق دليل الشركة المصنعة.',
      'اختبر دقة الضغط والحجم والتدفق باستخدام محلل أجهزة التنفس المعتمد.',
      'تحقق من الإنذارات ودوائر الحماية ومصدر الأكسجين وفق الإجراء المعتمد.',
    ],
    checks_en: [
      'Inspect the power source, battery, cables and connectors.',
      'Review the breathing circuit, filters, tubing and connections against the OEM instructions.',
      'Test pressure, volume and flow using an approved ventilator analyzer.',
      'Verify alarms, protective functions and oxygen supply under the approved procedure.',
    ],
    caution_ar: 'لا تغيّر إعدادات علاج مريض ولا تعطل إنذاراً. لا يُعاد الجهاز للخدمة إلا بعد الاختبارات المعتمدة ومراجعة مهندس مؤهل والفريق السريري المختص.',
    caution_en: 'Do not change patient therapy settings or disable alarms. Return to service requires approved testing and review by qualified engineering and clinical staff.',
  },
  {
    type: 'Patient Monitor',
    aliases: ['patient monitor', 'multiparameter', 'bedside monitor', 'جهاز مراقبة المريض', 'مونيتور المريض', 'مراقبة العلامات الحيوية'],
    purpose_ar: 'يعرض ويراقب مؤشرات فسيولوجية مثل تخطيط القلب وتشبع الأكسجين وضغط الدم والحرارة بحسب التجهيز.',
    purpose_en: 'Displays and monitors physiological parameters such as ECG, oxygen saturation, blood pressure and temperature, depending on configuration.',
    checks_ar: [
      'افحص الشاشة ومصدر الكهرباء والبطارية والتأريض والموصلات.',
      'افحص كابلات ECG وحساس SpO2 وكفة الضغط ومجسات الحرارة.',
      'اختبر القنوات المتاحة باستخدام محاكي المريض ومراجع قياس مناسبة.',
      'تحقق من مستويات الإنذار وإشاراته الصوتية والمرئية دون تغيير إعدادات الاستخدام السريري.',
    ],
    checks_en: [
      'Inspect the display, power source, battery, grounding and connectors.',
      'Inspect ECG leads, SpO2 sensor, NIBP cuff and temperature probes.',
      'Test available channels with a patient simulator and suitable references.',
      'Verify alarm levels and audible/visual annunciation without changing clinical-use settings.',
    ],
    caution_ar: 'قراءة الشاشة وحدها لا تثبت دقة القياس. استخدم أجهزة اختبار مناسبة وإجراءات الشركة المصنعة.',
    caution_en: 'A displayed value alone does not establish measurement accuracy. Use suitable test equipment and OEM procedures.',
  },
  {
    type: 'Infusion Pump',
    aliases: ['infusion pump', 'volumetric pump', 'مضخة محاليل', 'مضخة تسريب', 'مضخة حقن وريدي'],
    purpose_ar: 'تتحكم في توصيل السوائل عبر مسار تسريب بمعدل مضبوط.',
    purpose_en: 'Controls delivery of fluids through an infusion line at a configured rate.',
    checks_ar: [
      'افحص جسم المضخة والباب وآلية تثبيت مجموعة التسريب.',
      'اختبر معدل التدفق باستخدام محلل مضخات مناسب.',
      'تحقق من إنذار الانسداد والهواء في الخط والباب والبطارية.',
      'راجع توافق مجموعة التسريب وإعدادات الاختبار مع دليل الطراز.',
    ],
    checks_en: [
      'Inspect the pump housing, door and infusion-set retention mechanism.',
      'Test flow rate with a suitable infusion-device analyzer.',
      'Verify occlusion, air-in-line, door and battery alarms.',
      'Confirm test-set compatibility and test configuration against the model manual.',
    ],
    caution_ar: 'لا تستخدم نتائج الاختبار لتحديد جرعة علاجية. لا تختبر على مريض؛ استخدم إعداد اختبار آمن ومحللاً مناسباً.',
    caution_en: 'Do not use test results to determine a therapy dose. Never test on a patient; use a safe test setup and suitable analyzer.',
  },
  {
    type: 'Syringe Pump',
    aliases: ['syringe pump', 'مضخة محقنة', 'مضخة سرنجة', 'مضخة حقن'],
    purpose_ar: 'تحرك مكبس محقنة بمعدل مضبوط لتوصيل السائل.',
    purpose_en: 'Moves a syringe plunger at a controlled rate to deliver fluid.',
    checks_ar: [
      'افحص مشبك المحقنة وحاملها وآلية دفع المكبس.',
      'تحقق من توافق أحجام المحاقن المعتمدة مع الطراز.',
      'اختبر معدل التدفق وإنذار الانسداد والإنذارات والبطارية بمحلل مناسب.',
    ],
    checks_en: [
      'Inspect the syringe clamp, holder and plunger-drive mechanism.',
      'Check compatibility with syringe sizes approved for the model.',
      'Test flow rate, occlusion alarm, alarms and battery with a suitable analyzer.',
    ],
    caution_ar: 'لا تفترض صحة معدل التدفق من الشاشة فقط؛ اتبع إجراءات الاختبار الخاصة بالطراز.',
    caution_en: 'Do not infer flow accuracy from the display alone; follow model-specific test procedures.',
  },
  {
    type: 'Defibrillator / Monitor',
    aliases: ['defibrillator', 'aed', 'cardioverter', 'مزيل الرجفان', 'جهاز صدمات القلب', 'مزيل رجفان'],
    purpose_ar: 'يوفر صدمة كهربائية علاجية، وقد يتضمن مراقبة ECG ووظائف إضافية بحسب الطراز.',
    purpose_en: 'Delivers therapeutic electrical shocks and may include ECG monitoring and other functions depending on the model.',
    checks_ar: [
      'افحص البطارية والشاحن والكابلات والأقطاب أو المجاديف.',
      'اختبر الطاقة وزمن الشحن والتزامن باستخدام محلل مزيل الرجفان.',
      'تحقق من إنذارات الجهاز ووضع الاختبار الذاتي وملحقات الطراز.',
    ],
    checks_en: [
      'Inspect the battery, charger, cables and pads or paddles.',
      'Test delivered energy, charge time and synchronization using a defibrillator analyzer.',
      'Verify alarms, self-test status and model-specific accessories.',
    ],
    caution_ar: 'نفّذ الاختبارات في وضع الاختبار وباستخدام محلل معتمد؛ لا تطلق صدمة على شخص أو على دائرة غير مخصصة للاختبار.',
    caution_en: 'Perform tests in test mode with an approved analyzer; never discharge onto a person or a non-test load.',
  },
  {
    type: 'Ultrasound Scanner',
    aliases: ['ultrasound', 'sonograph', 'ultrasonic', 'جهاز موجات فوق صوتية', 'سونار', 'ألتراساوند'],
    purpose_ar: 'ينشئ صوراً باستخدام الموجات فوق الصوتية، ويعتمد أداؤه على الجهاز والمجسات والبرمجيات.',
    purpose_en: 'Creates images using ultrasound; performance depends on the system, probes and software.',
    checks_ar: [
      'افحص المجسات والعدسات والكابلات وموصلات المجس بحثاً عن تلف ظاهر.',
      'راجع جودة الصورة باستخدام فانتوم اختبار مناسب.',
      'افحص سلامة العزل والتسرب الكهربائي وفق الإجراء المعتمد.',
      'تحقق من إعدادات النظام وسجل الصيانة والتحديثات المعتمدة.',
    ],
    checks_en: [
      'Inspect probes, lenses, cables and probe connectors for visible damage.',
      'Review image quality with a suitable test phantom.',
      'Check insulation and electrical safety under the approved procedure.',
      'Review system configuration, maintenance history and approved updates.',
    ],
    caution_ar: 'لا تستخدم جهازاً أو مجساً متضرراً. لا تستنتج جودة الصورة السريرية من فحص هندسي واحد.',
    caution_en: 'Do not use a damaged system or probe. A single engineering test does not establish clinical image quality.',
  },
  {
    type: 'X-ray / Radiographic',
    aliases: ['x-ray', 'radiographic', 'c-arm', 'mammograph', 'جهاز أشعة سينية', 'أشعة عادية', 'سي آرم'],
    purpose_ar: 'ينتج صوراً باستخدام الأشعة السينية، ويتطلب ضبطاً واختبارات جودة وسلامة إشعاعية متخصصة.',
    purpose_en: 'Produces images using X-rays and requires specialized performance, quality and radiation-safety checks.',
    checks_ar: [
      'افحص الكابلات والمفاتيح والحركة الميكانيكية والتوقفات الطارئة.',
      'راجع سجلات الصيانة واختبارات ضمان الجودة.',
      'تحال قياسات kVp وmA والزمن والمحاذاة والتسرب إلى مختص مؤهل وبأجهزة قياس مناسبة.',
    ],
    checks_en: [
      'Inspect cables, controls, mechanical movement and emergency stops.',
      'Review maintenance and quality-assurance records.',
      'Refer kVp, mA, timing, alignment and leakage measurements to qualified specialists with suitable instruments.',
    ],
    caution_ar: 'لا تجرِ تعريضاً إشعاعياً تجريبياً خارج بروتوكول معتمد، ولا تعتمد سلامة الجهاز دون تقييم مختص الحماية من الإشعاع.',
    caution_en: 'Do not perform an exposure outside an approved protocol or declare safety without a qualified radiation-protection assessment.',
  },
  {
    type: 'Sterilizer',
    aliases: ['autoclave', 'sterilizer', 'steam sterilizer', 'أوتوكلاف', 'جهاز تعقيم', 'معقم بخاري'],
    purpose_ar: 'يعقم الأدوات الطبية وفق دورة محددة ومعتمدة، مثل دورات البخار في الأوتوكلاف.',
    purpose_en: 'Sterilizes medical instruments using a defined, validated cycle, such as steam cycles in an autoclave.',
    checks_ar: [
      'افحص حشية الباب والقفل وصمامات الأمان والتوصيلات.',
      'راجع تسجيلات الزمن والحرارة والضغط لكل دورة.',
      'تحقق من اختبارات المؤشرات الكيميائية والبيولوجية وفق سياسة التعقيم المعتمدة.',
      'راجع الصيانة الوقائية وسجل الأعطال ونتائج التحقق من الدورة.',
    ],
    checks_en: [
      'Inspect the door gasket, locking mechanism, safety valves and connections.',
      'Review recorded time, temperature and pressure for each cycle.',
      'Verify chemical and biological indicators under the approved sterilization policy.',
      'Review preventive maintenance, fault history and cycle-validation records.',
    ],
    caution_ar: 'لا تعتبر انتهاء الدورة دليلاً كافياً على نجاح التعقيم؛ القرار يتبع سياسة مكافحة العدوى والتحقق المعتمدة.',
    caution_en: 'Cycle completion alone does not prove successful sterilization; follow validated infection-prevention and release procedures.',
  },
  {
    type: 'Oxygen Concentrator',
    aliases: ['oxygen concentrator', 'generator, oxygen', 'مكثف أكسجين', 'مولد أكسجين'],
    purpose_ar: 'يركز الأكسجين من هواء الغرفة ويوفر تدفقاً وفق مواصفات الطراز.',
    purpose_en: 'Concentrates oxygen from room air and supplies flow according to the model specification.',
    checks_ar: [
      'افحص مدخل الهواء والمرشحات والمروحة ومصدر الطاقة.',
      'اختبر تركيز الأكسجين والتدفق بمحلل مناسب.',
      'تحقق من الإنذارات والتسريب والضوضاء والحرارة غير الطبيعية.',
      'راجع ظروف التهوية المحيطة ومتطلبات الصيانة للطراز.',
    ],
    checks_en: [
      'Inspect the air intake, filters, fan and power source.',
      'Test oxygen concentration and flow with a suitable analyzer.',
      'Verify alarms, leaks, abnormal noise and overheating.',
      'Review room ventilation conditions and model-specific maintenance requirements.',
    ],
    caution_ar: 'لا تعتمد على مؤشر الجهاز وحده لإثبات تركيز الأكسجين؛ استخدم محللاً معايراً وإجراء الشركة المصنعة.',
    caution_en: 'Do not rely only on the device indicator to establish oxygen concentration; use a calibrated analyzer and OEM procedure.',
  },
  {
    type: 'Anesthesia Machine',
    aliases: ['anesthesia machine', 'anaesthesia machine', 'gas machine', 'جهاز تخدير', 'ماكينة تخدير'],
    purpose_ar: 'يوفر الغازات الطبية وعوامل التخدير ويدعم التهوية أثناء التخدير وفق تجهيزات الطراز.',
    purpose_en: 'Provides medical gases and anesthetic agents and may support ventilation during anesthesia, depending on configuration.',
    checks_ar: [
      'افحص مصادر الغازات والتوصيلات والمرشحات ونظام التخلص من الغازات.',
      'نفّذ اختبارات التسريب والتدفق والإنذارات وفق دليل الطراز.',
      'تحقق من المبخرات ووحدة التهوية ودوائر الحماية بإجراءات معتمدة.',
    ],
    checks_en: [
      'Inspect gas supplies, connections, filters and scavenging system.',
      'Perform leak, flow and alarm checks according to the model manual.',
      'Verify vaporizers, ventilator and protective functions using approved procedures.',
    ],
    caution_ar: 'هذه فحوص هندسية عامة وليست قائمة فحص قبل التخدير؛ يجب اتباع قائمة الشركة المصنعة وفريق التخدير.',
    caution_en: 'These are general engineering checks, not a pre-anesthesia checklist; follow the OEM checklist and anesthesia team procedures.',
  },
  {
    type: 'Electrocardiograph',
    aliases: ['electrocardiograph', 'ecg', 'ekg', 'جهاز تخطيط القلب', 'تخطيط القلب'],
    purpose_ar: 'يسجل النشاط الكهربائي للقلب عبر أقطاب ومداخل قياس.',
    purpose_en: 'Records the heart’s electrical activity through electrodes and measurement inputs.',
    checks_ar: [
      'افحص كابل المريض والأقطاب والتوصيلات ومصدر الطاقة.',
      'تحقق من المعايرة وسعة الإشارة والاستجابة الزمنية باستخدام محاكي ECG.',
      'راجع التشويش وجودة التسجيل والطابعة أو حفظ الملف.',
    ],
    checks_en: [
      'Inspect the patient cable, electrodes, connectors and power source.',
      'Verify calibration, signal amplitude and time response with an ECG simulator.',
      'Review noise, recording quality and printer or file storage.',
    ],
    caution_ar: 'لا تفسر التخطيط أو تصدر حكماً سريرياً؛ دور المساعد هنا هندسي فقط.',
    caution_en: 'Do not interpret the ECG or make clinical judgments; this assistant’s role is engineering only.',
  },
  {
    type: 'Laboratory Analyzer',
    aliases: ['laboratory analyzer', 'analyzer', 'chemistry analyzer', 'hematology analyzer', 'coagulation analyzer', 'blood gas', 'محلل مختبري', 'جهاز تحليل', 'محلل كيمياء', 'محلل دم'],
    purpose_ar: 'يقيس مكونات العينات باستخدام تقنية تحليلية محددة، وتعتمد موثوقية النتائج على الصيانة وضبط الجودة.',
    purpose_en: 'Measures sample components using a defined analytical method; result reliability depends on maintenance and quality control.',
    checks_ar: [
      'راجع سجلات ضبط الجودة والمعايرة والإنذارات.',
      'افحص المجسات والأنابيب ومسار العينات والمرشحات وفق دليل الطراز.',
      'تحقق من درجات الحرارة والاتصالات والمواد الاستهلاكية المعتمدة.',
      'راجع اتجاهات الأعطال ونتائج الصيانة مع مسؤول المختبر.',
    ],
    checks_en: [
      'Review quality-control, calibration and alarm records.',
      'Inspect probes, tubing, sample path and filters against the model manual.',
      'Verify temperatures, connections and approved consumables.',
      'Review fault trends and maintenance results with the laboratory lead.',
    ],
    caution_ar: 'لا تعتمد نتائج المرضى أو تغيّر إعدادات التحليل بناءً على إجابة الذكاء الاصطناعي؛ يجب أن يراجعها المختصون وفق نظام ضبط الجودة.',
    caution_en: 'Do not validate patient results or change analytical settings based on AI output; qualified staff must review under the quality-control system.',
  },
];

function normalize(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[ـ\s_/-]+/g, ' ')
    .trim();
}

function findDeviceKnowledge(equipment = {}) {
  const category = normalize(equipment.device_category || equipment.category || '');
  if (!category) return null;

  const match = KNOWLEDGE.find(entry =>
    entry.aliases.some(alias => {
      const term = normalize(alias);
      return category === term || category.includes(term) || term.includes(category);
    })
  );
  const reference = match
    ? REFERENCE.find(item => item.type === match.type)
    : REFERENCE.find(item => {
      const type = normalize(item.type);
      return category === type || category.includes(type)
        || (item.kw || []).some(keyword => {
          const term = normalize(keyword);
          return category === term || category.includes(term);
        });
    });
  if (!match && !reference) return null;

  const type = match ? match.type : reference.type;
  return {
    version: VERSION,
    type,
    detail_level: match ? 'curated' : 'reference-only',
    purpose_ar: match ? match.purpose_ar : 'مرجع عام لفئة ' + type + '. راجع دليل الطراز والغرض التشغيلي المحدد قبل اتخاذ أي إجراء.',
    purpose_en: match ? match.purpose_en : 'General reference for ' + type + '. Verify the exact model manual and intended function before taking action.',
    checks_ar: match ? match.checks_ar : ['فحوص مرجعية شائعة: ' + reference.tests, 'تحقق من خطوات الفحص وحدود القبول في دليل الشركة المصنعة والإجراء المعتمد.'],
    checks_en: match ? match.checks_en : ['Common reference checks: ' + reference.tests, 'Verify inspection steps and acceptance limits in the OEM manual and approved procedure.'],
    caution_ar: match ? match.caution_ar : 'هذه معلومات تصنيفية عامة وليست إجراء صيانة أو حدود قبول. يجب التحقق من دليل الشركة المصنعة والطراز.',
    caution_en: match ? match.caution_en : 'This is general classification guidance, not a maintenance procedure or acceptance limit. Verify the manufacturer and model documentation.',
    typical_tests_from_reference: reference ? reference.tests : null,
    typical_pm_interval_months: reference ? reference.pm : null,
    expected_life_years_reference: reference ? reference.life : null,
    criticality_reference: reference ? reference.crit : null,
    source_note: 'MediCore curated general engineering baseline. Verify every task against the exact model OEM manual, approved hospital procedure, current calibration requirements and local policy. Not an OEM instruction or validated acceptance limit.',
  };
}

module.exports = { VERSION, KNOWLEDGE, REFERENCE_TYPE_COUNT: REFERENCE.length, findDeviceKnowledge, normalize };
