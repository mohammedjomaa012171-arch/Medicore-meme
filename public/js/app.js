// Libre CMMS - Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
// Single-page web client. No build step, no external dependencies.
'use strict';

// ======================================================================
// Utilities
// ======================================================================
// Let replaceChildren accept the same child forms as h(): nested arrays, null and false (skipped).
const nativeReplaceChildren = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...kids) {
  return nativeReplaceChildren.apply(this, kids.flat(Infinity).filter(k => k != null && k !== false));
};
const nativeAppend = Element.prototype.append;
Element.prototype.append = function (...kids) {
  return nativeAppend.apply(this, kids.flat(Infinity).filter(k => k != null && k !== false));
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Line icons (Lucide, ISC license) drawn inline so they follow the theme color and look the same on every device.
const ICONS = {
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  tasks: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  orders: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
  assets: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  chart: '<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  hospital: '<path d="M12 6v4M14 14h-4M14 18h-4M14 8h-4"/><path d="M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"/><path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  power: '<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><path d="M12 2v10"/>',
  calendar: '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
};
function icon(name, size = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || ICONS.grid;
  return s;
}

// Day/night theme: follows the device until the user chooses, then remembers the choice.
const THEME_KEY = 'medicore.theme';
function currentTheme() {
  let t = null; try { t = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
  return t === 'dark' || t === 'light' ? t : (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function applyTheme() {
  document.documentElement.dataset.theme = currentTheme();
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = currentTheme() === 'dark' ? '#0b1220' : '#03142a';
}
applyTheme();
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, ['placeholder', 'title', 'aria-label', 'alt'].includes(k) ? translateUiText(String(v)) : (v === true ? '' : v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(translateUiText(String(kid))));
  return el;
}
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
// Keeps the main actions visible (primary or .keep, at most 3) and folds the rest into one "More actions" menu.
function actionBar(list) {
  const items = list.flat().filter(Boolean);
  const keep = a => a.classList && (a.classList.contains('primary') || a.classList.contains('keep'));
  const shown = items.filter(keep).slice(0, 3);
  const rest = items.filter(a => !shown.includes(a));
  if (rest.length < 2) return [...shown, ...rest];
  const menu = h('details', { class: 'more-menu' }, h('summary', { class: 'btn' }, 'More actions'), h('div', { class: 'more-list' }, ...rest));
  menu.addEventListener('click', e => { if (e.target.closest('.more-list a, .more-list button')) setTimeout(() => { menu.open = false; }); });
  document.addEventListener('click', e => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
  return [...shown, menu];
}
const today = () => new Date().toISOString().slice(0, 10);
const money = v => v == null || v === '' ? '' : Number(v).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const num = v => v == null || v === '' ? '' : Number(v).toLocaleString(undefined, { maximumFractionDigits: 3 });
const dt = v => v ? new Date(v).toLocaleString(currentUiLanguage() === 'ar' ? 'ar-u-nu-latn' : undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString();

const S = { meta: null, user: null };

const UI_LANGUAGE_KEY = 'medicore.ui.language';
const UI_TEXT = {
  ar: {
    'Dashboard':'لوحة التحكم','Scan / Find Asset':'مسح / البحث عن جهاز','Inventory Mode':'وضع الجرد',
    'Device Lookup':'البحث عن الأجهزة','Maintenance':'الصيانة','Equipment':'الأجهزة الطبية','Help Desk':'مكتب طلبات الخدمة',
    'Inventory':'المخزون','Vendors & Contracts':'الموردون والعقود','Compliance':'الامتثال','Knowledge':'المعرفة',
    'People':'الفريق','Organization':'المؤسسة','Analysis':'التحليلات','Reports & KPIs':'التقارير ومؤشرات الأداء',
    'Audit Trail':'سجل التدقيق','Administration':'الإدارة','Settings & Backups':'الإعدادات والنسخ الاحتياطي',
    'Help':'المساعدة',
    'Chat with MediCore AI':'الدردشة مع MediCore AI','System owner':'مالك النظام','Talk to the engineer':'تحدث مع المهندس','Device round':'جولة على الأجهزة','Start a device round':'ابدأ جولة على الأجهزة','Walk between devices. Each one is recognised and announced.':'امشِ بين الأجهزة؛ يتعرف المساعد على كل جهاز ويخبرك بحالته.','Platform manager':'مدير المنصة','Devices working':'أجهزة تعمل','Critical devices working':'الأجهزة الحرجة العاملة','Overdue maintenance':'صيانة متأخرة','Due in 14 days':'مستحق خلال 14 يوماً','What is down now':'ما المتوقف الآن','What is at risk':'ما المعرّض للخطر','Everything is running.':'كل شيء يعمل.','Nothing at risk right now.':'لا شيء معرّض للخطر الآن.','Warranty ending within 90 days':'ضمان ينتهي خلال 90 يوماً','Critical devices with no maintenance schedule':'أجهزة حرجة بلا جدول صيانة','Critical devices with no warranty or service contract':'أجهزة حرجة بلا ضمان أو عقد صيانة','Waiting for parts':'بانتظار قطعة غيار','With vendor / agent':'عند الوكيل','With technician':'عند الفني','Work order not assigned':'أمر العمل غير مُسنَد','No work order yet':'لا يوجد أمر عمل بعد','days':'يوم','Smarter Medical Equipment Management':'إدارة ذكية للأجهزة الطبية','Night mode':'الوضع الليلي','Device briefing':'ملخص الجهاز','Listen':'استماع','Stop':'إيقاف','Read it aloud automatically':'اقرأ الملخص صوتياً تلقائياً','This browser cannot read aloud.':'هذا المتصفح لا يدعم القراءة الصوتية.','Fewer':'أقل','More actions':'المزيد من الإجراءات','More filters':'المزيد من الفلاتر','More numbers':'المزيد من الأرقام','PM completion (due so far this month)':'إنجاز الصيانة الوقائية (المستحق هذا الشهر)','Mean time to repair (90d)':'متوسط زمن الإصلاح (90 يوماً)','Open recalls':'استدعاءات مفتوحة','assets':'أجهزة','Failed tests (30d)':'اختبارات فاشلة (30 يوماً)','Test equipment cal due (30d)':'معايرة أجهزة الاختبار (30 يوماً)','Contracts expiring (90d)':'عقود تنتهي (90 يوماً)','Certifications expiring (60d)':'شهادات تنتهي (60 يوماً)','Unable To Locate assets':'أجهزة غير موجودة','Inventories in progress':'جرود قيد التنفيذ','New request':'طلب جديد','Register equipment':'تسجيل جهاز','Scan':'مسح','Home':'الرئيسية','Edit':'تعديل','Any':'أي','by':'بواسطة','Serial #':'الرقم التسلسلي','Cal Certificate #':'رقم شهادة المعايرة','This is test equipment':'هذا جهاز اختبار','Unable To Locate History':'سجل الأصول غير المعثور عليها','Documents & Knowledge':'المستندات والمعرفة','Financial & Lifecycle':'المالية ودورة الحياة','Complete & Sign':'إكمال وتوقيع','No active warranty or service contract - in-house / billable service.':'لا يوجد ضمان أو عقد صيانة ساري - خدمة داخلية أو قابلة للفوترة.','Guided procedures with automatic pass/fail against approved limits.':'إجراءات موجّهة مع نتيجة نجاح/فشل تلقائية وفق الحدود المعتمدة.','Add Similar':'إضافة مماثل','Add Work Order':'إضافة أمر عمل','Asset Tag':'رقم الأصل','Calibration due':'موعد المعايرة','Criticality':'درجة الأهمية','Components / Accessories':'المكونات / الملحقات','Financial':'المالية','History':'السجل','Inventory Scans':'مسحات الجرد','Lifecycle':'دورة الحياة','Network':'الشبكة','Owning Account':'الحساب المالك','Owning Department':'القسم المالك','Owning Facility':'المنشأة المالكة','Print Label':'طباعة الملصق','Transfer History':'سجل النقل','Test Equipment':'جهاز اختبار','Serial':'الرقم التسلسلي','Created':'أُنشئ','Updated':'حُدّث','Expected life (years)':'العمر المتوقع (سنوات)','Serial Number':'الرقم التسلسلي','All work orders':'كل أوامر العمل','Assigned To':'مُسنَد إلى','Awaiting sign-off':'بانتظار التوقيع','Current (not completed)':'الحالية (غير المكتملة)','Device Type':'نوع الجهاز','Due Date':'تاريخ الاستحقاق','Due from':'مستحق من','Due to':'مستحق حتى','New Work Order':'أمر عمل جديد','No technician assigned':'لم يُسنَد فني','Open PMs':'الصيانة الوقائية المفتوحة','Prev':'السابق','Next':'التالي','Reset filters':'إعادة ضبط الفلاتر','Unassigned':'غير مُسنَد','matching work order(s)':'أمر عمل مطابق','Cancel WO':'إلغاء أمر العمل','Complete':'إكمال','Follow-up WO':'أمر متابعة','Labor':'العمالة','Parts Used':'القطع المستخدمة','Reported problem':'المشكلة المُبلَّغ عنها','Request':'طلب','Sign':'توقيع','Start Test / Checklist':'بدء الاختبار / قائمة الفحص','Start Work':'بدء العمل','Testing':'قيد الاختبار','AI assistant':'المساعد الذكي','AI model':'نموذج المساعد الذكي','Action':'الإجراء','Active users by role':'المستخدمون النشطون حسب الدور','Assets out of service':'أجهزة خارج الخدمة','Database size':'حجم قاعدة البيانات','Integrations':'التكاملات','Last daily summary (day)':'آخر ملخص يومي (التاريخ)','Latest':'الأحدث','Node':'إصدار Node','Not configured':'غير مُعد','Not configured (no API key)':'غير مُعد (لا يوجد مفتاح API)','Running since':'يعمل منذ','System':'النظام','Uptime (min)':'مدة التشغيل (دقيقة)','Version':'الإصدار','WhatsApp':'واتساب','WhatsApp allowed numbers':'أرقام واتساب المسموح بها','When':'الوقت','Work now':'العمل الآن','Summary':'الملخص','Backups':'النسخ الاحتياطية','Overview of the whole system for the administrator. Secrets are never shown; only whether they are set.':'نظرة شاملة على النظام للمدير. لا تُعرض أي أسرار، وإنما فقط هل هي مُعدة أم لا.','Signed in':'تم الدخول','Also open a corrective work order with this reason':'افتح أيضاً أمر عمل تصحيحي بهذا السبب','Device stopped and work order opened':'تم إيقاف الجهاز وفتح أمر عمل','Open the linked work order':'فتح أمر العمل المرتبط','Equipment Downtime':'زمن توقف الأجهزة','Last 30 days':'آخر 30 يوماً','Last 90 days':'آخر 90 يوماً','Last 12 months':'آخر 12 شهراً','Stops':'عدد مرات التوقف','Downtime (hours)':'ساعات التوقف','Avg. repair time (hours)':'متوسط زمن الإصلاح (ساعات)','Total downtime (hours)':'إجمالي ساعات التوقف','Stopped now':'متوقفة الآن','Now':'الآن','Stopped':'متوقف','Running':'يعمل','Last reason':'آخر سبب','No equipment stops in this period.':'لا توجد توقفات للأجهزة في هذه الفترة.','Central multi-hospital panel':'لوحة المستشفيات المركزية','Lets the central panel see this hospital\'s status and stop or resume it. It can do nothing else. Create a new token to replace an old one.':'تتيح للوحة المركزية رؤية حالة هذا المستشفى وإيقافه أو استئنافه فقط، ولا تستطيع أي شيء آخر. أنشئ رمزاً جديداً لاستبدال القديم.','Access token is set up.':'رمز الوصول مُعد.','No access token yet.':'لا يوجد رمز وصول بعد.','Create access token':'إنشاء رمز الوصول','Revoke token':'إلغاء الرمز','System stopped':'النظام متوقف','The system is stopped by the administrator. Try again later or contact the administrator.':'أوقف المدير النظام مؤقتاً. حاول لاحقاً أو تواصل مع المدير.','Try again':'حاول مرة أخرى','Stop the system':'إيقاف النظام','Resume the system':'استئناف تشغيل النظام','Reason for stopping the system (write it by hand)':'سبب إيقاف النظام (اكتبه يدوياً)','The system is running. Stopping it blocks everyone except administrators until you resume.':'النظام يعمل. الإيقاف يمنع الجميع عدا المدير حتى تستأنف التشغيل.','System resumed':'تم استئناف تشغيل النظام','This equipment is STOPPED (Out of Service). The reason is in Stop History below.':'هذا الجهاز متوقف (خارج الخدمة). سبب التوقف موجود في سجل التوقف أدناه.','This equipment is STOPPED (Out of Service).':'هذا الجهاز متوقف (خارج الخدمة).','Stop device':'إيقاف الجهاز','Restore to service':'إعادة الجهاز للخدمة','Device stopped':'تم إيقاف الجهاز','Device restored to service':'تمت إعادة الجهاز للخدمة','Reason for stopping (write it by hand)':'سبب الإيقاف (اكتبه يدوياً)','Verification before return to service (required): tests, calibration, who checked':'التحقق قبل الإعادة للخدمة (مطلوب): الاختبارات والمعايرة ومن فحص','Stop History':'سجل التوقف','Equipment Stop':'توقف جهاز','Equipment Stops':'توقفات الأجهزة','System Console':'لوحة النظام','Create backup now':'إنشاء نسخة احتياطية الآن','Send WhatsApp summary now':'إرسال ملخص واتساب الآن','Recent activity':'آخر النشاطات','Overdue PM schedules':'جداول صيانة وقائية متأخرة','Active sessions':'الجلسات النشطة','Database check':'فحص قاعدة البيانات','Stored backups':'النسخ الاحتياطية المحفوظة','Ask questions about your equipment and maintenance, in Arabic or English.':'اسأل عن الأجهزة والصيانة بالعربية أو الإنجليزية.','Ask about open work orders, out-of-service equipment, overdue maintenance…':'اسأل عن أوامر العمل المفتوحة والأجهزة خارج الخدمة والصيانة المتأخرة…','Send':'إرسال','MediCore AI can propose changes. Nothing changes until you confirm each proposed change.':'يمكن لـ MediCore AI اقتراح تغييرات. لا يتغير شيء حتى تؤكد كل تغيير مقترح.','Thinking…':'يفكر…','Confirm':'تأكيد','Dismiss':'تجاهل','Proposed change':'تغيير مقترح','Done: ':'تم: ','Change saved.':'تم حفظ التغيير.','Hello. Ask me about open work orders, out-of-service equipment or overdue maintenance.':'مرحباً. اسألني عن أوامر العمل المفتوحة أو الأجهزة خارج الخدمة أو الصيانة المتأخرة.',
    'Rounds':'الجولات','Inspected':'تم فحصها','Completion':'الإنجاز','Follow-ups':'المتابعات','Inspected / Expected':'تم فحصها / المتوقع',
    'Test Records':'سجلات الاختبار','Inventories':'الجرود','Unable To Locate':'غير موجود','Engineering Overview':'النظرة الهندسية العامة','Engineering Reports':'التقارير الهندسية','Generate report':'إنشاء التقرير','From':'من','To':'إلى','Completed rounds':'الجولات المكتملة','In-progress rounds':'جولات قيد التنفيذ','Follow-ups required':'متابعات مطلوبة','Needs attention':'يحتاج متابعة','Operational checks':'فحوصات تشغيلية','Inspection completion':'نسبة اكتمال الفحص','Performance by department':'الأداء حسب القسم','Daily activity':'النشاط اليومي','No round data in this date range.':'لا توجد بيانات جولات في هذه الفترة.','No daily records available.':'لا توجد سجلات يومية.','Biomedical inspection coverage and department trends.':'تغطية الفحص الطبي الحيوي واتجاهات الأقسام.','Reports summarize recorded round observations only. They do not independently confirm equipment safety, regulatory compliance, or return-to-service status.':'تلخص التقارير ملاحظات الجولات المسجلة فقط، ولا تؤكد بشكل مستقل سلامة الأجهزة أو الامتثال التنظيمي أو حالة العودة للخدمة.','Service Request Portal':'بوابة طلب الخدمة','About MediCore CMMS':'حول MediCore CMMS',
    'Search assets, work orders, models, documents…':'ابحث عن الأجهزة وأوامر العمل والطرازات والمستندات…',
    'Notifications':'الإشعارات','Switch language to Arabic':'التبديل إلى العربية','Switch language to English':'التبديل إلى الإنجليزية',
    'Username':'اسم المستخدم','Password':'كلمة المرور','Sign in':'تسجيل الدخول','Forgot password?':'نسيت كلمة المرور؟',
    'Request equipment service without an account →':'طلب صيانة جهاز دون حساب ←','Back to sign in':'العودة إلى تسجيل الدخول',
    'Forgot password':'استعادة كلمة المرور','Reset password':'إعادة تعيين كلمة المرور',
    'Please contact your MediCore administrator (or Clinical Engineering) to reset your password.':'يرجى التواصل مع مسؤول النظام أو قسم الهندسة الطبية لإعادة تعيين كلمة المرور.',
    'Resetting a password by email is not available on this server. An administrator can turn it on by setting up email and the Public URL under Settings.':'إعادة التعيين عبر البريد غير مفعّلة على هذا الخادم. يمكن للمسؤول تفعيلها من إعدادات البريد والرابط العام.',
    'Email me a reset link':'أرسل رابط إعادة التعيين','User name or email':'اسم المستخدم أو البريد الإلكتروني',
    'Enter your user name or the email address on your account. We will email you a link to choose a new password.':'أدخل اسم المستخدم أو البريد المرتبط بالحساب لإرسال رابط اختيار كلمة مرور جديدة.',
    'Request a new link':'طلب رابط جديد','New password':'كلمة المرور الجديدة','Confirm new password':'تأكيد كلمة المرور الجديدة',
    'Set new password':'حفظ كلمة المرور الجديدة','Passwords do not match':'كلمتا المرور غير متطابقتين',
    'At least 10 characters with letters and numbers.':'يجب أن تتكون من 10 أحرف على الأقل وتحتوي على حروف وأرقام.',
    'First-time setup':'الإعداد لأول مرة','Create the administrator account for this MediCore server.':'أنشئ حساب المسؤول لهذا النظام.',
    'Organization name':'اسم المؤسسة','Your full name':'الاسم الكامل','Administrator username':'اسم مستخدم المسؤول',
    'Email':'البريد الإلكتروني','Required. Used for Unable To Locate and PM progress emails.':'مطلوب لإشعارات الأجهزة غير الموجودة وتقارير الصيانة الوقائية.',
    'Confirm password':'تأكيد كلمة المرور','Load demonstration data (fictional hospital, equipment and procedures)':'تحميل بيانات تجريبية (مستشفى وأجهزة وإجراءات افتراضية)',
    'Create administrator':'إنشاء حساب المسؤول','Current password':'كلمة المرور الحالية','Change password':'تغيير كلمة المرور',
    'You must set a new password before continuing.':'يجب تعيين كلمة مرور جديدة قبل المتابعة.','Sign out':'تسجيل الخروج',
    'Password changed':'تم تغيير كلمة المرور','Cancel':'إلغاء','Save':'حفظ','OK':'موافق','Done':'تم',
    'Search':'بحث','Export CSV':'تصدير CSV','Import CSV':'استيراد CSV','No records.':'لا توجد سجلات.',
    'Loading…':'جارٍ التحميل…','Page not found.':'الصفحة غير موجودة.','No notifications':'لا توجد إشعارات',
    'Nothing assigned to you. ':'لا توجد مهام مسندة إليك. ','Active assets':'الأجهزة النشطة',
    'Open work orders':'أوامر العمل المفتوحة','Overdue work orders':'أوامر العمل المتأخرة',
    'Overdue PM schedules':'خطط الصيانة الوقائية المتأخرة','Equipment out of service':'أجهزة خارج الخدمة',
    'Unassigned work':'مهام غير مسندة','New service requests':'طلبات خدمة جديدة',
    'Awaiting supervisor sign-off':'بانتظار اعتماد المشرف','Parts at reorder point':'قطع وصلت حد إعادة الطلب',
    'My open work':'مهامي المفتوحة','Scheduled PM completion by month':'إنجاز الصيانة الوقائية المجدول شهرياً',
    'Open work by priority':'الأعمال المفتوحة حسب الأولوية','Open work by type':'الأعمال المفتوحة حسب النوع',
    'Active':'نشط','In Service':'في الخدمة','Out of Service':'خارج الخدمة','Awaiting Parts':'بانتظار قطع الغيار',
    'Loaned Out':'معار','Retired':'مُحال للتقاعد','Disposed':'مستبعد','Low':'منخفض','Medium':'متوسط',
    'High':'مرتفع','Life Support':'دعم الحياة','Normal':'عادي','Urgent':'عاجل','Emergency':'طارئ',
    'Open':'مفتوح','Assigned':'مسند','In Progress':'قيد التنفيذ','On Hold':'معلق','Completed':'مكتمل',
    'Closed':'مغلق','Cancelled':'ملغى','Pass':'ناجح','Fail':'فاشل','Approved':'معتمد','Rejected':'مرفوض',
    'Corrective':'تصحيحية','Preventive':'وقائية','Inspection':'فحص','Calibration':'معايرة',
    'Safety Inspection':'فحص سلامة','Acceptance Test':'اختبار قبول','Upgrade / Modification':'تحديث / تعديل',
    'Recall / FCA':'استدعاء / إجراء تصحيحي','Incident Investigation':'تحقيق حادثة','Decommission':'إخراج من الخدمة',
    'Cybersecurity':'الأمن السيبراني','Asset':'جهاز','Assets':'الأجهزة','Equipment Model':'طراز جهاز',
    'Equipment Models':'طرازات الأجهزة','Facility':'منشأة','Facilities':'المنشآت','Department':'قسم',
    'Departments':'الأقسام','Customer':'عميل','Customers':'العملاء','Work Order':'أمر عمل',
    'Work Orders':'أوامر العمل','PM Schedule':'خطة صيانة وقائية','PM Schedules':'خطط الصيانة الوقائية',
    'Procedure':'إجراء','Procedures':'الإجراءات','Test Run':'جلسة اختبار','Test Runs':'جلسات الاختبار',
    'Part':'قطعة غيار','Parts':'قطع الغيار','Vendor':'مورد','Vendors':'الموردون','Contract':'عقد',
    'Contracts':'العقود','User':'مستخدم','Users':'المستخدمون','Team':'فريق','Teams':'الفرق',
    'Service Request':'طلب خدمة','Service Requests':'طلبات الخدمة','Recall':'استدعاء','Recalls':'الاستدعاءات',
    'Report':'تقرير','Reports':'التقارير','Documents':'المستندات','Document':'مستند',
    'Scan Asset':'مسح جهاز','Print labels':'طباعة الملصقات','Generate due PMs':'إنشاء الصيانة المستحقة',
    'QR label print requests':'طلبات طباعة ملصقات QR','Hospital print station':'محطة الطباعة داخل المستشفى','Request hospital printing':'طلب الطباعة من محطة المستشفى','Copies per asset':'عدد النسخ لكل جهاز','Submit print request':'إرسال طلب الطباعة','Print station queue':'قائمة انتظار الطباعة','Requested by':'مقدم الطلب','Assets':'الأجهزة','Quantity':'الكمية','Requested':'تاريخ الطلب','Print preview':'معاينة الطباعة','Confirm printed':'تأكيد الطباعة','Approve':'اعتماد','Reject':'رفض','Start printing':'بدء الطباعة','Printed':'تمت الطباعة','Pending':'بانتظار الاعتماد','Printing':'جارٍ الطباعة','Label material':'مادة الملصق','Printer station name':'اسم محطة الطباعة','PET/polyester label stock':'ملصق PET/Polyester صناعي','Permanent acrylic adhesive':'لاصق أكريليك دائم','Resin thermal-transfer ribbon':'شريط طباعة Resin حراري','Validate with hospital disinfectants':'اختبر مقاومة الملصق لمطهرات المستشفى قبل الشراء.','Print from the Windows workstation connected to the hospital label printer.':'اطبع من محطة Windows داخل المستشفى والمتصلة بطابعة الملصقات.','The requester name is taken from the signed-in account.':'يُسجل اسم مقدم الطلب تلقائياً من حسابه.','No print requests yet.':'لا توجد طلبات طباعة حتى الآن.','Copies':'نسخ','Urgent':'عاجل','Normal':'عادي','High':'مرتفع',
    'Choose a facility…':'اختر المنشأة…','Choose a department…':'اختر القسم…','Choose a department':'اختر القسم',
    'New ':'جديد ','Edit ':'تعديل ','Add ':'إضافة ','Select':'اختيار',
    'WO #':'رقم أمر العمل','Type':'النوع','Asset':'الجهاز','Priority':'الأولوية','Status':'الحالة','Due':'تاريخ الاستحقاق',
    'My teams\' queue':'قائمة فريقي','All records':'كل السجلات','No matches':'لا توجد نتائج',
    'Request equipment service':'طلب صيانة جهاز','Save & add asset':'حفظ وإضافة جهاز',
    'Save to equipment models':'حفظ في طرازات الأجهزة'
,
    "About MediCore CMMS": "حول MediCore CMMS",
    "PM Planner": "مخطط الصيانة الوقائية",
    "Analysis": "التحليلات",
    "Administration": "الإدارة",
    "Help": "المساعدة",
    "My profile": "ملفي الشخصي",
    "Profile": "الملف الشخصي",
    "My account": "حسابي",
    "No matches": "لا توجد نتائج",
    "Loading…": "جارٍ التحميل…",
    "No notifications": "لا توجد إشعارات",
    "No records": "لا توجد سجلات",
    "Choose…": "اختر…",
    "Save changes": "حفظ التغييرات",
    "Mark all read": "تحديد الكل كمقروء",
    "Mark as read": "تحديد كمقروء",
    "Work orders": "أوامر العمل",
    "PM schedules": "خطط الصيانة الوقائية",
    "Preventive maintenance": "الصيانة الوقائية",
    "Corrective maintenance": "الصيانة التصحيحية",
    "Equipment management": "إدارة الأجهزة الطبية",
    "Settings": "الإعدادات",
    "Backups": "النسخ الاحتياطي",
    "Facility name": "اسم المنشأة",
    "Department name": "اسم القسم",
    "Location": "الموقع",
    "Serial number": "الرقم التسلسلي",
    "Manufacturer": "الشركة المصنعة",
    "Model": "الطراز",
    "Category": "الفئة",
    "Asset ID": "معرّف الجهاز",
    "Next due": "موعد الاستحقاق القادم",
    "Last service": "آخر صيانة",
    "Assigned to": "مسند إلى",
    "Created at": "تاريخ الإنشاء",
    "Updated at": "تاريخ التحديث",
    "Description": "الوصف",
    "Notes": "ملاحظات",
    "Attachments": "المرفقات",
    "Measurements": "القياسات",
    "Checklist": "قائمة التحقق",
    "Sign off": "اعتماد",
    "Technician": "الفني",
    "Supervisor": "المشرف",
    "Admin": "مسؤول النظام",
    "Requester": "مقدم الطلب",
    "Total": "الإجمالي",
    "Cost": "التكلفة",
    "Quantity": "الكمية",
    "Unit": "الوحدة",
    "Supplier": "المورّد",
    "Purchase order": "أمر شراء",
    "Warranty": "الضمان",
    "Maintenance history": "سجل الصيانة",
    "Asset history": "سجل الجهاز",
    "Create work order": "إنشاء أمر عمل",
    "New work order": "أمر عمل جديد",
    "Add asset": "إضافة جهاز",
    "New asset": "جهاز جديد",
    "Edit asset": "تعديل الجهاز",
    "Save work order": "حفظ أمر العمل",
    "Start work": "بدء العمل",
    "Complete work": "إكمال العمل",
    "Close work order": "إغلاق أمر العمل",
    "Return to service": "إعادة إلى الخدمة",
    "Out of service": "خارج الخدمة",
    "Due date": "تاريخ الاستحقاق",
    "Start date": "تاريخ البدء",
    "End date": "تاريخ الانتهاء",
    "Last updated": "آخر تحديث",
    "All": "الكل",
    "All statuses": "كل الحالات",
    "All priorities": "كل الأولويات",
    "Apply filters": "تطبيق التصفية",
    "Clear filters": "مسح التصفية",
    "Reset": "إعادة ضبط",
    "Print": "طباعة",
    "Download": "تنزيل",
    "Upload": "رفع ملف",
    "Browse": "استعراض",
    "Select file": "اختيار ملف",
    "No file selected": "لم يتم اختيار ملف",
    "Are you sure?": "هل أنت متأكد؟",
    "Confirm": "تأكيد",
    "Delete": "حذف",
    "Archive": "أرشفة",
    "Yes": "نعم",
    "No": "لا",
    "Close": "إغلاق",
    "Back": "رجوع",
    "Next": "التالي",
    "Previous": "السابق",
    "View details": "عرض التفاصيل",
    "Open details": "فتح التفاصيل",
    "More": "المزيد",
    "Actions": "الإجراءات",
    "Quick actions": "إجراءات سريعة",
    "Overview": "نظرة عامة",
    "Summary": "ملخص",
    "Details": "التفاصيل",
    "Today": "اليوم",
    "This week": "هذا الأسبوع",
    "This month": "هذا الشهر",
    "Overdue": "متأخر",
    "Due today": "مستحق اليوم",
    "Due soon": "مستحق قريباً",
    "Never": "أبداً",
    "Unknown": "غير معروف",
    "Inactive": "غير نشط",
    "Enabled": "مفعّل",
    "Disabled": "معطّل",
    "Critical": "حرج",
    "Pending": "قيد الانتظار",
    "Waiting": "بانتظار",
    "Draft": "مسودة",
    "Phone": "الهاتف",
    "First name": "الاسم الأول",
    "Last name": "اسم العائلة",
    "Full name": "الاسم الكامل",
    "Parts Inventory": "مخزون قطع الغيار",
    "My teams' queue": "قائمة فريقي",
    "Actions": "الإجراءات",
    "New ": "جديد ",
    "Edit ": "تعديل ",
    "Add ": "إضافة "
  }
};
UI_TEXT.ar["My Work"] = "مهامي";

Object.assign(UI_TEXT.ar, {
  'Loading MediCore engineering dashboard…': 'جارٍ تحميل لوحة الهندسة الطبية…',
  'MediCore Biomedical Engineering Dashboard': 'لوحة الهندسة الطبية - MediCore',
  'Equipment status, maintenance delivery, rounds and explainable review indicators · ': 'حالة الأجهزة وتنفيذ الصيانة والجولات ومؤشرات المراجعة القابلة للتفسير · ',
  'Create Work Order': 'إنشاء أمر عمل',
  'Active medical assets': 'الأجهزة الطبية النشطة',
  'Open maintenance work orders': 'أوامر الصيانة المفتوحة',
  'Overdue work orders': 'أوامر العمل المتأخرة',
  'Overdue PM schedules': 'خطط الصيانة الوقائية المتأخرة',
  'Equipment out of service / awaiting parts': 'أجهزة خارج الخدمة أو بانتظار قطع الغيار',
  'PM completion · due this month': 'إنجاز الصيانة الوقائية · المستحق هذا الشهر',
  'Assets needing high-priority review': 'أجهزة تتطلب مراجعة بأولوية عالية',
  'Active biomedical alerts': 'تنبيهات الهندسة الطبية النشطة',
  'Biomedical rounds recorded': 'جولات الهندسة الطبية المسجلة',
  'Unassigned maintenance work': 'أعمال صيانة غير مسندة',
  'Assets requiring engineering review': 'أجهزة تتطلب مراجعة هندسية',
  'Open full review': 'فتح المراجعة الكاملة',
  'Rule-based review queue using recorded asset condition, PM, recall and inspection evidence. Human review remains mandatory.': 'قائمة مراجعة تعتمد على حالة الجهاز المسجلة والصيانة الوقائية والاستدعاءات وأدلة الفحص. تظل المراجعة البشرية إلزامية.',
  'Asset': 'الجهاز',
  'Description': 'الوصف',
  'Review priority': 'أولوية المراجعة',
  'Evidence': 'الأدلة',
  'Maintenance delivery': 'تنفيذ الصيانة',
  'PM Planner': 'مخطط الصيانة الوقائية',
  'Awaiting supervisor sign-off': 'بانتظار اعتماد المشرف',
  'Mean time to repair · 90 days': 'متوسط زمن الإصلاح · ٩٠ يوماً',
  'Failure patterns by device model': 'أنماط الأعطال حسب طراز الجهاز',
  'Historical · 365 days': 'سجل تاريخي · ٣٦٥ يوماً',
  'Counts of completed corrective work orders with structured failure codes. These are not normalized failure rates or predictions.': 'أعداد أوامر الصيانة التصحيحية المكتملة ذات رموز الأعطال المنظمة. لا تمثل معدلات أعطال معيارية أو تنبؤات.',
  'Device category': 'فئة الجهاز',
  'Manufacturer / model': 'الشركة المصنّعة / الطراز',
  'Most recorded failure codes': 'أكثر رموز الأعطال تسجيلاً',
  'No coded corrective failure history in the last 365 days.': 'لا يوجد سجل لأعطال تصحيحية مرمّزة خلال آخر ٣٦٥ يوماً.',
  'Recent Biomedical Rounds': 'أحدث جولات الهندسة الطبية',
  'Round history': 'سجل الجولات',
  'Recent inspection outcomes: ': 'نتائج الفحوصات الأخيرة: ',
  ' needs attention · ': ' تحتاج إلى متابعة · ',
  ' out of service · ': ' خارج الخدمة · ',
  ' pending checks.': ' فحوصات معلّقة.',
  'No biomedical rounds recorded yet.': 'لم تُسجل جولات هندسة طبية بعد.',
  'Maintenance control': 'متابعة الصيانة',
  'MediCore CMMS remains the source of truth for assets, work orders, preventive maintenance, parts and service history.': 'يظل MediCore CMMS المصدر الأساسي لسجلات الأجهزة وأوامر العمل والصيانة الوقائية وقطع الغيار وتاريخ الخدمة.',
  'Open maintenance queue': 'فتح قائمة أعمال الصيانة',
  'Biomedical inspection': 'الفحص الهندسي الطبي',
  'Rounds capture observed condition. Inspection findings do not automatically change asset status or close maintenance work.': 'تسجل الجولات الحالة التي تمت ملاحظتها. ولا تغيّر نتائج الفحص حالة الجهاز تلقائياً أو تغلق أعمال الصيانة.',
  'Open Daily Biomedical Rounds': 'فتح الجولات اليومية للهندسة الطبية',
  'The dashboard could not load all CMMS data.': 'تعذر تحميل جميع بيانات نظام إدارة الصيانة.',
  'No assets currently meet the immediate or high review rules.': 'لا توجد أجهزة تستوفي حالياً قواعد المراجعة الفورية أو العالية.',
  'Immediate Review': 'مراجعة فورية',
  'High Review': 'مراجعة ذات أولوية عالية'
});


Object.assign(UI_TEXT.ar, {
  'Engineering Review': 'المراجعة الهندسية',
  'MediCore Engineering Review': 'المراجعة الهندسية - MediCore',
  'Evidence-based equipment prioritization from existing CMMS records.': 'ترتيب أولويات مراجعة الأجهزة استناداً إلى السجلات الحالية في النظام.',
  'All facilities': 'كل المنشآت',
  'All departments': 'كل الأقسام',
  'Updating engineering review…': 'جارٍ تحديث المراجعة الهندسية…',
  'Immediate Review': 'مراجعة فورية',
  'High Review': 'مراجعة ذات أولوية عالية',
  'Review': 'مراجعة',
  'Monitor': 'متابعة',
  'Routine': 'اعتيادي',
  'points': 'نقاط',
  'Current asset register condition': 'الحالة الحالية في سجل الجهاز',
  'Criticality: ': 'درجة الأهمية: ',
  'Latest completed round: ': 'آخر جولة مكتملة: ',
  'Maintenance context': 'بيانات الصيانة',
  'Maintenance trend indicators': 'مؤشرات اتجاهات الصيانة',
  'Failure patterns by device model': 'أنماط الأعطال حسب طراز الجهاز',
  'Last 365 days': 'آخر ٣٦٥ يوماً',
  'Completed corrective work orders grouped by recorded category, manufacturer and model. These are historical counts, not failure rates or predictions.': 'أوامر الصيانة التصحيحية المكتملة مجمّعة حسب الفئة والشركة المصنّعة والطراز المسجل. هذه أعداد تاريخية وليست معدلات أعطال أو تنبؤات.',
  'No coded completed corrective work orders were found in the selected period.': 'لم تُسجل أوامر صيانة تصحيحية مكتملة برموز أعطال خلال الفترة المحددة.',

  'Descriptive history only — not a failure prediction.': 'مؤشرات وصفية للسجل فقط — وليست تنبؤاً بالأعطال.',
  'Recent 90 days: ': 'آخر ٩٠ يوماً: ',
  'Previous 90 days: ': 'الـ٩٠ يوماً السابقة: ',
  'Most repeated failure code: ': 'أكثر رمز عطل تكراراً: ',
  'No repeated pattern detected in the available history.': 'لم يظهر نمط تكرار واضح في السجل المتاح.',
  'Insufficient History': 'سجل غير كافٍ',
  'Pattern To Review': 'نمط يحتاج إلى مراجعة',
  'No Clear Increase Detected': 'لم تُرصد زيادة واضحة',
  'Overdue PM schedules: ': 'خطط الصيانة المتأخرة: ',
  'Open recall associations: ': 'ارتباطات الاستدعاء المفتوحة: ',
  'Registered risk score: ': 'درجة المخاطر المسجلة: ',
  'No active evidence triggers.': 'لا توجد مؤشرات نشطة تستدعي المراجعة.',
  'Recorded in CMMS': 'مسجل في نظام إدارة الصيانة',
  'Evidence used': 'الأدلة المستخدمة',
  'Suggested engineering actions': 'الإجراءات الهندسية المقترحة',
  'Prepare work order': 'تجهيز أمر عمل',
  'No matching assets were found.': 'لم يتم العثور على أجهزة مطابقة.',
  'Rule-based engineering decision support · version ': 'دعم القرار الهندسي المعتمد على القواعد · الإصدار ',
  'This is an explainable deterministic rules engine, not a trained predictive AI model.': 'هذه آلية قواعد واضحة وقابلة للتفسير، وليست نموذج ذكاء اصطناعي تنبؤياً مدرّباً.',
  'Points rank review attention only; they are not a probability, clinical risk certification or device-safety decision. Qualified human reviewers are responsible for every action.': 'تُستخدم النقاط لترتيب أولويات المراجعة فقط، ولا تمثل احتمالاً إحصائياً أو اعتماداً للمخاطر السريرية أو حكماً بسلامة الجهاز. يظل القرار لكل إجراء مسؤولية المختص البشري.',
  'Asset is currently Out of Service': 'الجهاز مسجل حالياً خارج الخدمة',
  'Asset is awaiting parts': 'الجهاز بانتظار قطع الغيار',
  'Latest completed round recorded Out of Service': 'آخر جولة مكتملة سجلت أن الجهاز خارج الخدمة',
  'Latest completed round recorded Needs Attention': 'آخر جولة مكتملة سجلت أن الجهاز يحتاج إلى متابعة',
  'Biomedical round requires follow-up': 'جولة الهندسة الطبية تتطلب متابعة',
  'Open recall / field safety notice applies': 'يوجد استدعاء مفتوح أو إشعار سلامة ميداني ينطبق على الجهاز',
  'Preventive maintenance is overdue': 'الصيانة الوقائية متأخرة',
  'Asset criticality is Life Support': 'تصنيف الجهاز هو دعم الحياة',
  'Asset criticality is High': 'تصنيف أهمية الجهاز مرتفع',
  'High user-entered asset risk score': 'درجة مخاطر مرتفعة مدخلة في سجل الجهاز',
  'Test equipment calibration is overdue': 'معايرة جهاز الاختبار متأخرة',
  'Cybersecurity review flag': 'مؤشر يستدعي مراجعة الأمن السيبراني',
  'Engineering Decision Log': 'سجل القرارات الهندسية',
  'Human-reviewed decisions captured against the evidence available at the time of review.': 'القرارات التي وثقها المهندسون بناءً على الأدلة المتاحة وقت المراجعة.',
  'Record engineering decision': 'تسجيل القرار الهندسي',
  'Record the engineering rationale and next review or follow-up.': 'سجّل المبررات الهندسية وموعد المراجعة أو المتابعة التالية.',
  'Decision': 'القرار',
  'Engineering rationale (required)': 'المبررات الهندسية (مطلوبة)',
  'This records the human decision only. It does not change the asset, work order or inventory.': 'هذا يسجل القرار البشري فقط ولا يغيّر الجهاز أو أمر العمل أو المخزون.',
  'Action Planned': 'تم التخطيط للإجراء',
  'Deferred': 'مؤجل',
  'Not Applicable': 'لا ينطبق',
  'Escalated': 'تم التصعيد',
  'More Information Required': 'تتطلب معلومات إضافية',
  'Save decision': 'حفظ القرار',
  'Engineering decision saved': 'تم حفظ القرار الهندسي',
  'Enter at least five characters of engineering rationale.': 'أدخل خمسة أحرف على الأقل لتوضيح المبررات الهندسية.',
  'Decision history': 'سجل القرارات',
  'Date': 'التاريخ',
  'Reviewer': 'المراجع',
  'Work order': 'أمر العمل',
  'Rationale': 'المبررات',
  'Evidence snapshot': 'ملخص الأدلة',
  'No engineering decisions have been recorded.': 'لم يتم تسجيل قرارات هندسية بعد.',
  'Decision history records the human reviewer’s rationale and a snapshot of the rule evidence. It is not an automatic authorization to repair, release or return equipment to clinical use.': 'يسجل سجل القرارات مبررات المراجع البشري وملخص الأدلة المستخدمة. ولا يمثل تصريحاً تلقائياً بالإصلاح أو الإطلاق أو إعادة الجهاز للاستخدام السريري.',
  'MediCore AI Assistant': 'مساعد MediCore للذكاء الاصطناعي',
  'Loading MediCore AI assistant…': 'جارٍ تحميل مساعد MediCore للذكاء الاصطناعي…',
  'Select equipment': 'اختر الجهاز',
  'Engineering question': 'السؤال الهندسي',
  'Ask MediCore AI': 'اسأل MediCore AI',
  'Consulting AI…': 'جارٍ استشارة الذكاء الاصطناعي…',
  'AI provider is configured. Each request sends only the selected equipment and maintenance evidence plus your question.': 'تم إعداد مزود الذكاء الاصطناعي. يرسل كل طلب بيانات الجهاز والصيانة المختارة وسؤالك فقط.',
  'AI assistance is not configured. An administrator must set MEDICORE_AI_API_KEY on the Windows server. No external AI request will be made until configured.': 'لم يتم إعداد مساعد الذكاء الاصطناعي. يجب على المسؤول ضبط MEDICORE_AI_API_KEY على خادم Windows. لن يتم إرسال أي طلب خارجي قبل الإعداد.',
  'Do not enter patient names, medical record numbers, clinical notes or other patient-identifiable information. AI advice is not a safety certification or authorization to return equipment to clinical use.': 'لا تدخل أسماء المرضى أو أرقام ملفاتهم أو الملاحظات السريرية أو أي بيانات تكشف هويتهم. توصيات الذكاء الاصطناعي ليست شهادة سلامة ولا تصريحاً بإعادة الجهاز للاستخدام السريري.',
  'Evidence codes: ': 'رموز الأدلة: ',
  'Confirm external AI data sharing before sending.': 'يجب الموافقة على مشاركة البيانات مع مزود الذكاء الاصطناعي الخارجي قبل الإرسال.',
  'I approve sending this equipment and maintenance context and my question to the configured external AI provider. I confirm that my question contains no patient-identifiable information.': 'أوافق على إرسال بيانات الجهاز والصيانة وسؤالي إلى مزود الذكاء الاصطناعي الخارجي المُعدّ. وأؤكد أن سؤالي لا يحتوي على معلومات تكشف هوية أي مريض.'
});

UI_TEXT.ar["My open tasks"] = "مهامي المفتوحة";
UI_TEXT.ar["Overdue"] = "متأخر";
UI_TEXT.ar["In progress"] = "قيد التنفيذ";
UI_TEXT.ar["All tasks"] = "كل المهام";
UI_TEXT.ar["Team queue"] = "قائمة الفريق";
UI_TEXT.ar["Overdue · "] = "متأخر · ";
UI_TEXT.ar["Due today · "] = "مستحق اليوم · ";
UI_TEXT.ar["Due · "] = "الاستحقاق · ";
UI_TEXT.ar["Open work order →"] = "فتح أمر العمل ←";
UI_TEXT.ar["No tasks in this view"] = "لا توجد مهام في هذا العرض";
UI_TEXT.ar["Assigned work and tasks in your team queue will appear here."] = "ستظهر هنا المهام المسندة إليك والمهام الموجودة في قائمة فريقك.";
UI_TEXT.ar["Your assigned work orders and team queue"] = "أوامر العمل المسندة إليك وقائمة فريقك";
UI_TEXT.ar["Scan QR / Barcode"] = "مسح QR / باركود";
UI_TEXT.ar["Refresh"] = "تحديث";
UI_TEXT.ar["Filter work orders"] = "تصفية أوامر العمل";


UI_TEXT.ar["About MediCore"] = "حول MediCore";
UI_TEXT.ar["My Work"] = "مهامي";
UI_TEXT.ar["Your assigned work orders and team queue"] = "أوامر العمل المسندة إليك وقائمة فريقك";
UI_TEXT.ar["My open tasks"] = "مهامي المفتوحة";
UI_TEXT.ar["All tasks"] = "كل المهام";
UI_TEXT.ar["Team queue"] = "قائمة الفريق";
UI_TEXT.ar["Filter work orders"] = "تصفية أوامر العمل";
UI_TEXT.ar["No tasks in this view"] = "لا توجد مهام في هذا العرض";
UI_TEXT.ar["Assigned work and tasks in your team queue will appear here."] = "ستظهر هنا الأعمال المسندة إليك والمهام الموجودة في قائمة فريقك.";
UI_TEXT.ar["Scan QR / Barcode"] = "مسح QR / الباركود";
UI_TEXT.ar["Refresh"] = "تحديث";
UI_TEXT.ar["Open work order →"] = "فتح أمر العمل ←";
UI_TEXT.ar["Due today · "] = "مستحق اليوم · ";
UI_TEXT.ar["Overdue · "] = "متأخر · ";
UI_TEXT.ar["Due · "] = "الاستحقاق · ";
UI_TEXT.ar["My Work"] = "مهامي";
UI_TEXT.ar["In progress"] = "قيد التنفيذ";
UI_TEXT.ar["All"] = "الكل";
UI_TEXT.ar["Overdue"] = "متأخر";

function currentUiLanguage() {
  return localStorage.getItem(UI_LANGUAGE_KEY) === 'ar' ? 'ar' : 'en';
}
let uiArLower = null;
function translateUiText(value) {
  if (typeof value !== 'string' || currentUiLanguage() !== 'ar') return value;
  if (UI_TEXT.ar[value] != null) return UI_TEXT.ar[value];
  // Labels often carry a "+ " prefix, a trailing ":" or "…", or uppercase styling
  // (for example "+ Add Similar", "Due to:", "REPORTED PROBLEM"). Translate the core text and keep the decoration.
  const match = value.match(/^(\s*\+\s*)?(.*?)(\s*[:…]\s*)?$/s);
  const prefix = match?.[1] || '';
  const core = (match?.[2] || '').trim();
  const suffix = match?.[3] || '';
  if (!core) return value;
  if (UI_TEXT.ar[core] != null) return prefix + UI_TEXT.ar[core] + suffix;
  if (!uiArLower) uiArLower = new Map(Object.entries(UI_TEXT.ar).map(([k, v]) => [k.toLowerCase(), v]));
  const lower = uiArLower.get(core.toLowerCase());
  return lower != null ? prefix + lower + suffix : value;
}
function applyUiLanguage() {
  const language = currentUiLanguage();
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}
function toggleUiLanguage() {
  localStorage.setItem(UI_LANGUAGE_KEY, currentUiLanguage() === 'ar' ? 'en' : 'ar');
  location.reload();
}
function languageButton(extraClass = '') {
  const ar = currentUiLanguage() === 'ar';
  return h('button', { class: 'lang-pill ' + extraClass, type: 'button', title: ar ? 'Switch language to English' : 'Switch language to Arabic', onclick: toggleUiLanguage },
    h('span', { class: ar ? 'on' : '' }, 'AR'), h('span', { class: ar ? '' : 'on' }, 'EN'));
}
function themeButton() {
  const b = h('button', { class: 'icon-btn theme-btn', type: 'button', 'aria-label': 'Night mode', title: 'Night mode' }, "");
  b.append(icon(currentTheme() === 'dark' ? 'sun' : 'moon', 22));
  b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch { /* ignore */ }
    applyTheme(); b.replaceChildren(icon(next === 'dark' ? 'sun' : 'moon', 22));
  });
  return b;
}




class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(method, url, body, opts = {}) {
  const init = { method, headers: { 'X-Libre': '1' }, credentials: 'same-origin' };
  if (body !== undefined) {
    if (opts.raw) { init.body = body; init.headers['Content-Type'] = opts.type || 'application/octet-stream'; }
    else { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  }
  const res = await fetch(url, init);
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text }; }
  if (res.status === 401 && !opts.noRedirect) { S.user = null; showLogin(); throw new ApiError(401, data.error || 'Please sign in'); }
  if (res.status === 428) { showChangePassword(true); throw new ApiError(428, data.error); }
  if (res.status === 503 && /System stopped/.test(data.error || '') && S.user && S.user.role !== 'admin') {
    showSystemStopped({ reason: String(data.error).split(': ').slice(1).join(': ') || data.error });
    throw new ApiError(503, data.error);
  }
  if (!res.ok) throw new ApiError(res.status, data.error || `Error ${res.status}`);
  return data;
}

function toast(msg, err = false) {
  const t = h('div', { class: 'toast' + (err ? ' err' : '') }, msg);
  $('#toast-root').append(t);
  setTimeout(() => t.remove(), err ? 6000 : 3000);
}
const fail = e => { if (e.status !== 401 && e.status !== 428) toast(e.message, true); };

function modal(title, body, buttons = [], opts = {}) {
  return new Promise(resolve => {
    const close = v => { bg.remove(); resolve(v); };
    const footer = h('footer', {}, ...buttons.map(b => h('button', {
      class: 'btn ' + (b.cls || ''), onclick: async () => {
        if (!b.action) return close(b.value);
        try { const r = await b.action(); if (r !== false) close(r === undefined ? b.value : r); } catch (e) { fail(e); }
      },
    }, b.label)));
    const m = h('div', { class: 'modal' + (opts.wide ? ' wide' : '') + (opts.cls ? ' ' + opts.cls : '') }, h('header', {}, title), h('div', { class: 'body' }, body), footer);
    const bg = h('div', { class: 'modal-bg', onclick: e => { if (e.target === bg && !opts.sticky) close(null); } }, m);
    $('#modal-root').append(bg);
    const first = $('input, select, textarea', m); if (first) first.focus();
    if (opts.onOpen) opts.onOpen(close);
    m.addEventListener('keydown', e => { if (e.key === 'Escape') close(null); });
  });
}
const confirmBox = (title, text, label = 'Confirm', cls = 'primary') =>
  modal(title, h('p', {}, text), [{ label: 'Cancel', value: false }, { label, cls, value: true }]);

async function promptBox(title, fields) {
  const inputs = {};
  const body = h('div', { class: 'form stack' }, ...fields.map(f => {
    const inp = f.type === 'textarea' ? h('textarea', { required: f.required }) :
      f.type === 'select' ? h('select', {}, ...f.options.map(o => h('option', { value: o.value ?? o }, o.label ?? o))) :
      h('input', { type: f.type || 'text', value: f.value ?? '', autocomplete: f.type === 'password' ? 'current-password' : 'off' });
    if (f.value != null && f.type === 'select') inp.value = f.value;
    inputs[f.name] = inp;
    return h('div', {}, h('label', {}, f.label), inp, f.hint ? h('div', { class: 'hint' }, f.hint) : null);
  }));
  return modal(title, body, [{ label: 'Cancel', value: null }, {
    label: 'OK', cls: 'primary', action: () => {
      const out = {};
      for (const f of fields) {
        out[f.name] = f.type === 'checkbox' ? inputs[f.name].checked : inputs[f.name].value;
        if (f.required && !out[f.name]) { toast(`${f.label} is required`, true); return false; }
      }
      return out;
    },
  }]);
}

const SIGN_TEXT = 'Entering your password applies your electronic signature to this record. It is legally binding and equivalent to your handwritten signature, and is recorded with the date, time and meaning in the audit trail.';
async function signature(title, extraFields = []) {
  return promptBox(title, [...extraFields, { name: 'password', label: `Password for ${S.user.full_name}`, type: 'password', required: true, hint: SIGN_TEXT }]);
}

const STATUS_CLASS = {
  ok: ['Active', 'Resolved', 'Found', 'Added To Inventory', 'Completed', 'Closed', 'Pass', 'Approved', 'Action Complete', 'Received', 'Current', 'Closed - Complete', 'Converted to WO', 'Done', 'Recorded'],
  bad: ['Out of Service', 'Red', 'Unable To Locate', 'Not In Inventory', 'Fail', 'Emergency', 'Urgent', 'Class I', 'Critical', 'Rejected', 'Unsupported', 'Life Support', 'Death', 'Serious', 'Patient Care Impacted', 'Affected'],
  warn: ['Awaiting Parts', 'Yellow', 'Found - Other Department', 'In Progress', 'High', 'Draft', 'On Hold', 'Patch Available', 'Patch Pending', 'Class II', 'Investigating', 'Partially Received', 'Incomplete', 'New'],
  info: ['Open', 'Assigned', 'Triaged', 'Ordered', 'Loaned Out'],
};
function pill(v) {
  if (v == null || v === '') return '';
  const cls = Object.entries(STATUS_CLASS).find(([, list]) => list.includes(v))?.[0] || '';
  return h('span', { class: 'pill ' + cls }, v);
}

// Display a field value (returns Node or string)
function show(f, row) {
  const v = row[f.name];
  if (v == null || v === '') return '';
  switch (f.type) {
    case 'ref': return h('a', { href: `#/${f.ref}/${v}` }, row._labels?.[f.name] || `#${v}`);
    case 'bool': return v ? 'Yes' : 'No';
    case 'money': return money(v);
    case 'number': return num(v);
    case 'datetime': return dt(v);
    case 'date': {
      const overdue = /due|expires|end_date|cal_due|replacement/.test(f.name) && v < today();
      return overdue ? h('span', { class: 'pill bad' }, v) : v;
    }
    case 'select': return ['status', 'priority', 'result', 'urgency', 'classification', 'criticality', 'cyber_risk', 'patch_status', 'severity', 'flag_level'].includes(f.name) ? pill(v) : v;
    case 'textarea': return h('div', { class: 'pre' }, v);
    case 'email': return h('a', { href: `mailto:${v}` }, v);
    default: return /^https?:\/\//.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener' }, v) : String(v);
  }
}

const ent = name => S.meta.entities[name];
const go = hash => { location.hash = hash; };

// ======================================================================
// Auth screens
// ======================================================================
async function boot() {
  applyUiLanguage();
  try {
    const st = await api('GET', '/api/setup/status');
    if (st.needsSetup) return showSetup(st);
    if (location.hash.startsWith('#/reset-password')) return showResetPassword(st);
    const me = await api('GET', '/api/auth/me', undefined, { noRedirect: true }).catch(e => { if (e.status === 401) return null; throw e; });
    if (!me) return showLogin(st.org_name, st);
    S.user = me.user;
    if (S.user.must_change_password) return showChangePassword(true);
    await startApp();
  } catch (e) {
    if (e.status !== 428) $('#app').innerHTML = `<div class="boot">Cannot reach the MediCore server: ${esc(e.message)}</div>`;
  }
}

function authShell(title, ...kids) {
  $('#app').replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card stack' },
    h('div', { class: 'logo' }, h('img', { src: '/logo.svg', alt: 'MediCore' })),
    h('div', { class: 'auth-tools' }, languageButton()),
    h('h1', { class: 'auth-title' }, title),
    ...kids,
    h('div', { class: 'muted small legal-note' }, 'MediCore is a branded edition based on Libre CMMS. Original Libre CMMS copyright © 2026 CreativeMed LLC. Licensed under AGPL-3.0-or-later.'))));
}

function showLogin(org, st = {}, notice = null) {
  const u = h('input', { type: 'text', autocomplete: 'username', autofocus: true });
  const p = h('input', { type: 'password', autocomplete: 'current-password' });
  const err = h('div', { class: 'banner bad', style: 'display:none' });
  const submit = async e => {
    e.preventDefault();
    try {
      const r = await api('POST', '/api/auth/login', { username: u.value, password: p.value }, { noRedirect: true });
      const me = await api('GET', '/api/auth/me');
      S.user = me.user;
      if (r.must_change_password) return showChangePassword(true);
      await startApp();
    } catch (ex) { err.textContent = ex.message; err.style.display = ''; }
  };
  authShell(org || 'Sign in', h('form', { class: 'form stack', onsubmit: submit }, notice ? h('div', { class: 'banner ok' }, notice) : null, err,
    h('div', {}, h('label', {}, 'Username'), u), h('div', {}, h('label', {}, 'Password'), p),
    h('button', { class: 'btn primary', type: 'submit' }, 'Sign in'),
    h('div', { class: 'small' }, h('a', { href: '#', onclick: ev => { ev.preventDefault(); showForgotPassword(org, st, u.value); } }, 'Forgot password?')),
    h('div', { class: 'small' }, h('a', { href: '/portal' }, 'Request equipment service without an account →'))));
}

function showForgotPassword(org, st = {}, typed = '') {
  const back = h('div', { class: 'small' }, h('a', { href: '#', onclick: ev => { ev.preventDefault(); showLogin(org, st); } }, '\u2190 Back to sign in'));
  if (!st.password_reset) {
    authShell('Forgot password', h('div', { class: 'stack' },
      h('p', {}, 'Please contact your MediCore administrator (or Clinical Engineering) to reset your password.'),
      h('p', { class: 'muted small' }, 'Resetting a password by email is not available on this server. An administrator can turn it on by setting up email and the Public URL under Settings.'), back));
    return;
  }
  const id = h('input', { type: 'text', autocomplete: 'username', value: typed, autofocus: true });
  const msg = h('div', { class: 'banner', style: 'display:none' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Email me a reset link');
  const submit = async e => {
    e.preventDefault();
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/auth/forgot', { identifier: id.value.trim() }, { noRedirect: true });
      msg.className = 'banner ok'; msg.textContent = r.message;
    } catch (ex) { msg.className = 'banner bad'; msg.textContent = ex.message; btn.disabled = false; }
    msg.style.display = '';
  };
  authShell('Forgot password', h('form', { class: 'form stack', onsubmit: submit },
    h('p', { class: 'muted' }, 'Enter your user name or the email address on your account. We will email you a link to choose a new password.'),
    msg, h('div', {}, h('label', {}, 'User name or email'), id), btn, back));
}

async function showResetPassword(st) {
  const token = new URLSearchParams(location.hash.split('?')[1] || '').get('token') || '';
  history.replaceState(null, '', location.pathname); // keep the token out of history and screenshots
  const toLogin = notice => { location.hash = ''; showLogin(st.org_name, st, notice); };
  let info;
  try { info = await api('POST', '/api/auth/reset/check', { token }, { noRedirect: true }); } catch (ex) {
    authShell('Reset password', h('div', { class: 'stack' }, h('div', { class: 'banner bad' }, ex.message),
      h('div', { class: 'small' }, h('a', { href: '#', onclick: ev => { ev.preventDefault(); showForgotPassword(st.org_name, st); } }, 'Request a new link'), ' \u00b7 ',
        h('a', { href: '#', onclick: ev => { ev.preventDefault(); toLogin(); } }, 'Back to sign in'))));
    return;
  }
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', autofocus: true });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const err = h('div', { class: 'banner bad', style: 'display:none' });
  const submit = async e => {
    e.preventDefault();
    if (p1.value !== p2.value) { err.textContent = 'Passwords do not match'; err.style.display = ''; return; }
    try {
      await api('POST', '/api/auth/reset', { token, password: p1.value }, { noRedirect: true });
      toLogin('Your password has been changed and you were signed out on other devices. Sign in with your new password.');
    } catch (ex) { err.textContent = ex.message; err.style.display = ''; }
  };
  authShell('Reset password', h('form', { class: 'form stack', onsubmit: submit },
    h('p', {}, 'Choose a new password for ', h('strong', {}, info.full_name), ` (user name ${info.username}).`), err,
    h('input', { type: 'text', autocomplete: 'username', value: info.username, style: 'display:none', readonly: true }),
    h('div', {}, h('label', {}, 'New password'), p1, h('div', { class: 'hint' }, 'At least 10 characters with letters and numbers.')),
    h('div', {}, h('label', {}, 'Confirm new password'), p2),
    h('button', { class: 'btn primary', type: 'submit' }, 'Set new password')));
}

function showSetup() {
  const f = { org: h('input', { type: 'text', placeholder: 'e.g. Riverside General Hospital' }), name: h('input', { type: 'text' }),
    user: h('input', { type: 'text', value: 'admin' }), email: h('input', { type: 'email' }), pw: h('input', { type: 'password', autocomplete: 'new-password' }),
    pw2: h('input', { type: 'password', autocomplete: 'new-password' }), sample: h('input', { type: 'checkbox' }) };
  const err = h('div', { class: 'banner bad', style: 'display:none' });
  const submit = async e => {
    e.preventDefault();
    if (f.pw.value !== f.pw2.value) { err.textContent = 'Passwords do not match'; err.style.display = ''; return; }
    try {
      await api('POST', '/api/setup', { org_name: f.org.value, full_name: f.name.value, username: f.user.value, email: f.email.value, password: f.pw.value, sample_data: f.sample.checked });
      await api('POST', '/api/auth/login', { username: f.user.value, password: f.pw.value });
      location.hash = '#/dashboard';
      boot();
    } catch (ex) { err.textContent = ex.message; err.style.display = ''; }
  };
  authShell('First-time setup', h('p', { class: 'muted' }, 'Create the administrator account for this MediCore server.'),
    h('form', { class: 'form stack', onsubmit: submit }, err,
      h('div', {}, h('label', {}, 'Organization name'), f.org),
      h('div', {}, h('label', { class: 'req' }, 'Your full name'), f.name),
      h('div', {}, h('label', { class: 'req' }, 'Administrator username'), f.user),
      h('div', {}, h('label', { class: 'req' }, 'Email'), f.email, h('div', { class: 'hint' }, 'Required. Used for Unable To Locate and PM progress emails.')),
      h('div', {}, h('label', { class: 'req' }, 'Password'), f.pw, h('div', { class: 'hint' }, 'At least 10 characters with letters and numbers.')),
      h('div', {}, h('label', { class: 'req' }, 'Confirm password'), f.pw2),
      h('label', { class: 'check', style: 'padding-top:0' }, f.sample, 'Load demonstration data (fictional hospital, equipment and procedures)'),
      h('button', { class: 'btn primary', type: 'submit' }, 'Create administrator')));
}

function showChangePassword(forced) {
  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const p1 = h('input', { type: 'password', autocomplete: 'new-password' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password' });
  const body = h('div', { class: 'form stack' },
    forced ? h('div', { class: 'banner warn' }, 'You must set a new password before continuing.') : null,
    h('div', {}, h('label', {}, 'Current password'), cur), h('div', {}, h('label', {}, 'New password'), p1, h('div', { class: 'hint' }, 'At least 10 characters with letters and numbers.')),
    h('div', {}, h('label', {}, 'Confirm new password'), p2));
  const buttons = [{ label: 'Change password', cls: 'primary', action: async () => {
    if (p1.value !== p2.value) { toast('Passwords do not match', true); return false; }
    await api('POST', '/api/auth/password', { current: cur.value, password: p1.value });
    toast('Password changed');
    if (forced) { S.user.must_change_password = 0; startApp(); }
  } }];
  if (!forced) buttons.unshift({ label: 'Cancel', value: null });
  else buttons.unshift({ label: 'Sign out', action: logout });
  if ($('.modal-bg')) return;
  modal('Change password', body, buttons, { sticky: forced });
}

async function logout() {
  await api('POST', '/api/auth/logout', {}).catch(() => {});
  clearAppTimers();
  S.user = null; location.hash = '';
  boot();
}

// ======================================================================
// App shell
// ======================================================================
// Only http(s) links are rendered from data entered by users or loaded from outside.
const safeHttpUrl = u => /^https?:\/\//i.test(String(u || ''));
let appTimers = [];
function clearAppTimers() { appTimers.forEach(clearInterval); appTimers = []; }

// System-wide stop (set by the administrator in the System Console).
function renderSystemStopBanner() {
  document.querySelectorAll('.system-stop-banner').forEach(n => n.remove());
  const stop = S.meta && S.meta.system_stop;
  if (!stop) return;
  document.body.prepend(h('div', { class: 'banner bad system-stop-banner', role: 'alert' },
    h('strong', {}, translateUiText('System stopped')), ` — ${stop.reason}`));
}
let stopWatch = null;
function showSystemStopped(stop) {
  clearAppTimers();
  clearInterval(stopWatch);
  // While stopped, check every 15 seconds and come back by itself when the administrator resumes.
  stopWatch = setInterval(async () => {
    try { const st = await fetch('/api/system/state').then(r => r.json()); if (!st.stop) { clearInterval(stopWatch); location.reload(); } } catch { /* server restarting */ }
  }, 15000);
  authShell(translateUiText('System stopped'),
    h('p', {}, stop.reason),
    h('p', { class: 'muted small' }, translateUiText('The system is stopped by the administrator. Try again later or contact the administrator.')),
    h('button', { class: 'btn', onclick: () => location.reload() }, translateUiText('Try again')));
}

async function startApp() {
  S.meta = await api('GET', '/api/meta');
  if (S.meta.system_stop && S.user.role !== 'admin') return showSystemStopped(S.meta.system_stop);
  renderSystemStopBanner();
  // Notice a stop (or resume) within 30 seconds instead of at the next failed action.
  appTimers.push(setInterval(async () => {
    try {
      const st = await fetch('/api/system/state').then(r => r.json());
      const had = !!(S.meta && S.meta.system_stop);
      if (!!st.stop === had && (!st.stop || st.stop.reason === S.meta.system_stop.reason)) return;
      S.meta.system_stop = st.stop;
      if (st.stop && S.user.role !== 'admin') return showSystemStopped(st.stop);
      renderSystemStopBanner();
    } catch { /* offline: leave the page as it is */ }
  }, 30000));
  document.title = `MediCore - ${S.meta.org_name}`; 
  const groups = {};
  for (const e of Object.values(S.meta.entities)) if (e.group) (groups[e.group] = groups[e.group] || []).push(e);
  const order = ['Maintenance', 'Equipment', 'Help Desk', 'Inventory', 'Vendors & Contracts', 'Compliance', 'Knowledge', 'People', 'Organization'];
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);
  // Sidebar: a few collapsible sections instead of one long list. Routes are unchanged.
  const role = S.user.role;
  const staff = ['admin', 'supervisor', 'technician'].includes(role);
  const notReq = role !== 'requester';
  const navLink = (href, text, target, ic) => h('a', target ? { href, target } : { href }, ic ? icon(ic) : null, h('span', {}, text));
  const section = (title, kids, open = false, cls = 'nav-sec') => {
    const items = kids.filter(Boolean);
    if (!items.length) return null;
    const d = h('details', { class: cls }, h('summary', {}, title), ...items);
    d.open = open;
    return d;
  };
  const inEssentials = new Set(['work_orders', 'assets', 'service_requests']);
  const entityGroups = order.filter(g => groups[g]).map(g => section(g,
    groups[g].flatMap(e => [notReq && inEssentials.has(e.name) ? null : navLink(`#/list/${e.name}`, e.plural),
      e.name === 'pm_schedules' && notReq ? navLink('#/pm-planner', 'PM Planner') : null]),
    false));
  const plural = (n, fb) => S.meta.entities[n]?.plural || fb;
  const essentials = notReq ? [
    navLink('#/dashboard', 'Dashboard', null, 'home'),
    navLink('#/my-work', 'My Work', null, 'tasks'),
    S.meta.entities.work_orders ? navLink('#/list/work_orders', plural('work_orders', 'Work Orders'), null, 'orders') : null,
    S.meta.entities.assets ? navLink('#/list/assets', plural('assets', 'Assets'), null, 'assets') : null,
    navLink('#/scan', 'Scan / Find Asset', null, 'scan'),
    staff ? navLink('#/medicore-chat', 'Chat with MediCore AI', null, 'chat') : null,
    role === 'admin' ? navLink('/admin', 'Platform manager', null, 'shield') : null,
  ] : [];
  const moreSections = [
    ...entityGroups,
    section('Daily work', [
      S.meta.entities.service_requests && notReq ? navLink('#/list/service_requests', plural('service_requests', 'Service Requests')) : null,
      notReq ? navLink('#/reports', 'Reports & KPIs') : null,
      notReq ? navLink('#/inventory', 'Inventory Mode') : null,
      staff ? navLink('#/label-requests', 'QR label print requests') : null,
    ], false),
    section('Engineering tools', [
      staff ? navLink('#/medicore-rounds', 'Daily Biomedical Rounds') : null,
      staff ? navLink('#/medicore-alerts', 'Biomedical Alerts') : null,
      staff ? navLink('#/medicore-engineering-review', 'Engineering Review') : null,
      notReq ? navLink('#/downtime', 'Equipment Downtime') : null,
      notReq ? navLink('#/lookup', 'Device Lookup') : null,
    ], false),
    isMgr ? section('Reports & audit', [navLink('#/audit', 'Audit Trail')], false) : null,
    role === 'admin' ? section('Administration', [navLink('#/settings', 'Settings & Backups')], false) : null,
    section('Help', [navLink('/portal', 'Service Request Portal', '_blank'), navLink('#/about', 'About MediCore')], false),
  ].filter(Boolean);
  const side = h('nav', { class: 'side', id: 'main-nav', 'aria-label': 'Main navigation' },
    h('div', { class: 'brand' }, h('img', { src: '/logo.svg', alt: 'MediCore' })),
    notReq ? h('div', { class: 'nav-main' }, ...essentials.filter(Boolean)) : null,
    notReq ? h('details', { class: 'nav-more' }, h('summary', {}, icon('grid'), h('span', {}, 'More')), ...moreSections) : moreSections.map(x => { x.open = true; return x; }));
  const searchBox = h('input', { type: 'search', placeholder: 'Search assets, work orders, models, documents…' });
  const results = h('div', { class: 'dropdown', style: 'display:none; left:0; right:auto; width:100%' });
  searchBox.addEventListener('input', debounce(async () => {
    const q = searchBox.value.trim();
    if (q.length < 2) { results.style.display = 'none'; return; }
    const r = await api('GET', '/api/search?' + qs({ q })).catch(() => ({ results: [] }));
    results.replaceChildren(...(r.results.length ? r.results.map(x => h('a', { class: 'item', href: `#/${x.entity}/${x.id}` }, h('span', { class: 'muted small' }, x.label + ': '), x.text))
      : [h('div', { class: 'item muted' }, 'No matches')]));
    results.style.display = '';
  }));
  searchBox.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = $('a', results); if (a) { location.hash = a.getAttribute('href'); results.style.display = 'none'; } } });
  document.addEventListener('click', e => { if (!results.contains(e.target) && e.target !== searchBox) results.style.display = 'none'; });
  results.addEventListener('click', () => { results.style.display = 'none'; searchBox.value = ''; });

  const bell = h('button', { class: 'icon-btn', title: 'Notifications', onclick: e => { e.stopPropagation(); toggleNotifications(bell); } }, icon('bell', 22));
  const hospitalId = h('div', { class: 'hospital-id' }, h('span', { class: 'hospital-mark', 'aria-hidden': 'true' }, icon('hospital', 22)),
    h('div', {}, h('strong', {}, S.meta.org_name || 'MediCore'), h('div', { class: 'muted small' }, S.user.role)));
  const clock = h('span', { class: 'clock' });
  const tickClock = () => { clock.textContent = new Date().toLocaleString(currentUiLanguage() === 'ar' ? 'ar' : undefined,
    { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  tickClock(); clearAppTimers(); appTimers.push(setInterval(tickClock, 30000));
  const avatar = h('span', { class: 'avatar', 'aria-hidden': 'true' }, (S.user.full_name || S.user.username || '?').trim().charAt(0).toUpperCase());
  const userBtn = h('button', { class: 'btn user-btn', onclick: async e => {
    e.stopPropagation();
    const r = await modal(S.user.full_name, h('div', { class: 'muted' }, `Signed in as ${S.user.username} (${S.user.role})`),
      [{ label: 'Change password', value: 'pw' }, { label: 'Sign out', cls: 'danger', value: 'out' }]);
    if (r === 'pw') showChangePassword(false);
    if (r === 'out') logout();
  } }, avatar, h('span', { class: 'user-name' }, S.user.full_name));
  let closeMobileNav = () => {};
  const menuBtn = h('button', {
    class: 'icon-btn menu-btn', type: 'button', title: 'Menu',
    'aria-label': 'Open navigation', 'aria-controls': 'main-nav', 'aria-expanded': 'false',
    onclick: () => {
      const open = !side.classList.contains('open');
      side.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      document.body.classList.toggle('nav-open', open);
    },
  }, icon('menu', 22));
  const scrim = h('button', {
    class: 'side-scrim', type: 'button', 'aria-label': 'Close navigation',
    onclick: () => closeMobileNav(),
  });
  closeMobileNav = () => {
    side.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-label', 'Open navigation');
    document.body.classList.remove('nav-open');
  };
  const top = h('header', { class: 'top' }, menuBtn, hospitalId, h('div', { class: 'search' }, searchBox, results), h('div', { class: 'spacer' }), clock, languageButton(), themeButton(), bell, userBtn);
  const content = h('main', { class: 'content', id: 'content' });
  const mobileItems = S.user.role === 'requester'
    ? [
      { href: '#/list/service_requests', label: 'Requests', icon: icon('orders') },
      { href: '#/about', label: 'About', icon: icon('grid') },
    ]
    : [
      { href: '#/dashboard', label: 'Home', icon: icon('home') },
      { href: '#/list/work_orders', label: 'Work Orders', icon: icon('orders') },
      { href: '#/scan', label: 'Scan', icon: icon('scan') },
      { href: '#/my-work', label: 'My Work', icon: icon('tasks') },
      { more: true, label: 'More', icon: icon('menu') },
    ];
  const mobileNav = h('nav', {
    class: 'mobile-nav' + (S.user.role === 'requester' ? ' requester' : ''),
    'aria-label': 'Quick navigation',
  }, ...mobileItems.map(item => h(item.more ? 'button' : 'a', item.more ? { type: 'button', onclick: () => menuBtn.click() } : { href: item.href },
    h('span', { class: 'mobile-nav-icon', 'aria-hidden': 'true' }, item.icon),
    h('span', {}, item.label))));
  $('#app').replaceChildren(h('div', { class: 'shell' }, side, scrim, h('div', { class: 'main' }, top, content, mobileNav)));
  side.addEventListener('click', e => { if (e.target.closest('a')) closeMobileNav(); });
  window.onkeydown = e => { if (e.key === 'Escape') closeMobileNav(); };
  window.onhashchange = () => { closeMobileNav(); route(); };
  pollNotifications(bell);
  appTimers.push(setInterval(() => pollNotifications(bell), 60000));
  if (!location.hash || location.hash === '#/') { location.hash = S.user.role === 'requester' ? '#/list/service_requests' : '#/dashboard'; return; }
  route();
}

async function pollNotifications(bell) {
  if (!S.user) return;
  const r = await api('GET', '/api/notifications').catch(() => null);
  if (!r) return;
  $('.badge-dot', bell)?.remove();
  if (r.unread) bell.append(h('span', { class: 'badge-dot' }, r.unread));
  bell._rows = r.rows;
}
// Removes the dropdown and its outside-click listener together, so no listener outlives it.
function closeNotifications(dd) {
  if (dd._onOutside) document.removeEventListener('click', dd._onOutside);
  dd.remove();
}
function toggleNotifications(bell) {
  const existing = $('.dropdown.notif');
  if (existing) { closeNotifications(existing); return; }
  const rows = bell._rows || [];
  const dd = h('div', { class: 'dropdown notif' }, rows.length ? rows.map(n => h('a', { class: 'item' + (n.read_at ? '' : ' unread'), href: n.link || '#/dashboard' },
    h('div', {}, n.message), h('div', { class: 'muted small' }, dt(n.created_at)))) : h('div', { class: 'item muted' }, 'No notifications'));
  bell.parentElement.style.position = 'relative';
  bell.after(dd);
  const onOutside = e => { if (!dd.contains(e.target)) closeNotifications(dd); };
  dd._onOutside = onOutside;
  setTimeout(() => document.addEventListener('click', onOutside));
  api('POST', '/api/notifications/read', {}).then(() => pollNotifications(bell)).catch(() => {});
}

// ======================================================================
// Router
// ======================================================================
async function route() {
  if (location.hash.startsWith('#/reset-password')) return showResetPassword(await api('GET', '/api/setup/status'));
  const content = $('#content');
  if (!content) return;
  const [path, query] = location.hash.slice(1).split('?');
  const parts = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query || ''));
  $$('.side a, .mobile-nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + path || (parts[0] !== 'list' && a.getAttribute('href') === `#/list/${parts[0]}`)));
  $$('.side a.active').forEach(a => { for (let d = a.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; });
  content.replaceChildren(h('div', { class: 'muted' }, 'Loading…'));
  window.scrollTo(0, 0);
  try {
    if (!parts.length || parts[0] === 'dashboard') return await viewDashboard(content);
    if (parts[0] === 'my-work') return await viewMyWork(content, params);
    if (parts[0] === 'list') return await viewList(content, parts[1], params);
    if (parts[0] === 'reports') return await viewReports(content, parts[1], params);
    if (parts[0] === 'audit') return await viewAudit(content, params);
    if (parts[0] === 'settings') return await viewSettings(content);
    if (parts[0] === 'scan') return viewScan(content);
    if (parts[0] === 'report' && parts[1]) return viewReportFault(content, parts[1]);
    if (parts[0] === 'lookup') return viewDeviceLookup(content, params);
    if (parts[0] === 'pm-planner') return await viewPmPlanner(content, params);
    if (parts[0] === 'inventory') return parts[1] ? await viewInventory(content, Number(parts[1])) : await viewInventoryStart(content);
    if (parts[0] === 'medicore-rounds') return parts[1] ? await viewBiomedicalRound(content, Number(parts[1])) : await viewBiomedicalRounds(content);
    if (parts[0] === 'medicore-overview') return await viewMemeOverview(content);
    if (parts[0] === 'medicore-alerts') return await viewBiomedicalAlerts(content);
    if (parts[0] === 'medicore-reports') return await viewMemeReports(content);
    if (parts[0] === 'medicore-engineering-review') return await viewEngineeringReview(content);
    if (parts[0] === 'medicore-decisions') return await viewEngineeringDecisionLog(content);
    if (parts[0] === 'medicore-ai') return await viewMediCoreAiAssistant(content, params);
    if (parts[0] === 'medicore-chat') return viewMediCoreChat(content);
    if (parts[0] === 'downtime') return await viewDowntime(content, params);
    if (parts[0] === 'admin-console') return await viewAdminConsole(content);
    if (parts[0] === 'run') return await viewRun(content, Number(parts[1]));
    if (parts[0] === 'labels') return await viewLabels(content, params);
    if (parts[0] === 'label-requests') return await viewLabelRequests(content);
    if (parts[0] === 'about') return viewAbout(content);
    if (parts[0] && ent(parts[0])) {
      if (parts.length === 1) return await viewList(content, parts[0], params);
      if (parts[1] === 'new') return viewForm(content, parts[0], null, params);
      if (parts[2] === 'edit') return await viewForm(content, parts[0], Number(parts[1]));
      return await viewDetail(content, parts[0], Number(parts[1]));
    }
    content.replaceChildren(h('div', { class: 'card' }, 'Page not found.'));
  } catch (e) {
    if (e.status !== 401 && e.status !== 428) content.replaceChildren(h('div', { class: 'banner bad' }, e.message));
  }
}

// Equipment downtime: how often devices are stopped, for how long, and the average time to repair.
async function viewDowntime(el, params) {
  const days = [30, 90, 365].includes(Number(params.days)) ? Number(params.days) : 90;
  const d = await api('GET', `/api/downtime?days=${days}`);
  const tile = (label, value) => h('div', { class: 'card' }, h('div', { class: 'muted small' }, translateUiText(label)), h('div', { style: 'font-size:1.6rem;font-weight:600' }, value == null ? '—' : String(value)));
  const picker = h('select', { onchange: e => go(`#/downtime?days=${e.target.value}`) },
    [[30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']].map(([v, t]) => h('option', { value: v, selected: v === days }, translateUiText(t))));
  const table = d.assets.length
    ? h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Asset', 'Stops', 'Downtime (hours)', 'Avg. repair time (hours)', 'Now', 'Last reason'].map(t => h('th', {}, translateUiText(t))))),
        h('tbody', {}, d.assets.map(a => h('tr', {},
          h('td', {}, h('a', { href: `#/assets/${a.asset_id}` }, a.asset_tag || `#${a.asset_id}`), a.description ? h('div', { class: 'small muted' }, a.description) : null),
          h('td', {}, a.stops), h('td', {}, a.downtime_hours), h('td', {}, a.mttr_hours ?? '—'),
          h('td', {}, a.currently_stopped ? translateUiText('Stopped') : translateUiText('Running')),
          h('td', { class: 'small' }, a.last_reason || '')))))
    : h('div', { class: 'card muted' }, translateUiText('No equipment stops in this period.'));
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, translateUiText('Equipment Downtime')), picker),
    h('div', { class: 'admin-console-grid' }, tile('Stops', d.totals.stops), tile('Total downtime (hours)', d.totals.downtime_hours),
      tile('Avg. repair time (hours)', d.totals.mttr_hours), tile('Stopped now', d.totals.currently_stopped)),
    table);
}

// System Console: administrator overview of the whole system (read-only snapshot + a few safe actions).
function fmtBytes(n) {
  if (n == null) return '—';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}
function consoleCard(title, rows) {
  return h('div', { class: 'card' }, h('h3', {}, title),
    h('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v == null ? '—' : translateUiText(String(v)))])));
}
function fleetCard(configured, el) {
  const out = h('textarea', { rows: 2, readonly: true, class: 'hidden', style: 'width:100%;font-family:monospace' });
  const create = () => api('POST', '/api/system/fleet-token').then(r => {
    out.value = r.token; out.classList.remove('hidden');
    toast('Token created. Copy it now; it is shown only once.');
  }).catch(fail);
  return h('div', { class: 'card' }, h('h3', {}, translateUiText('Central multi-hospital panel')),
    h('p', { class: 'muted small' }, translateUiText('Lets the central panel see this hospital\'s status and stop or resume it. It can do nothing else. Create a new token to replace an old one.')),
    h('p', { class: 'small' }, configured ? translateUiText('Access token is set up.') : translateUiText('No access token yet.')),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn', onclick: async () => { if (configured && !await confirmBox('Central panel token', 'Create a new token? The old token will stop working.')) return; create(); } }, translateUiText('Create access token')),
      configured ? h('button', { class: 'btn danger', onclick: () => api('DELETE', '/api/system/fleet-token').then(() => { toast('Token revoked'); viewAdminConsole(el); }).catch(fail) }, translateUiText('Revoke token')) : null),
    out);
}
function stopCard(stop) {
  const ask = () => promptBox('Stop the system', [{ name: 'reason', label: 'Reason for stopping the system (write it by hand)', type: 'textarea', required: true }]);
  return h('div', { class: 'card' }, h('h3', {}, translateUiText('Stop the system')),
    stop
      ? h('div', { class: 'banner bad' }, h('strong', {}, translateUiText('System stopped')), ` — ${stop.reason}`,
          h('div', { class: 'small muted' }, `${stop.since || ''} ${stop.by ? '· ' + stop.by : ''}`))
      : h('p', { class: 'muted small' }, translateUiText('The system is running. Stopping it blocks everyone except administrators until you resume.')),
    h('div', { class: 'toolbar' },
      stop
        ? h('button', { class: 'btn primary', onclick: () => api('POST', '/api/system/resume').then(() => { toast('System resumed'); location.reload(); }).catch(fail) }, translateUiText('Resume the system'))
        : h('button', { class: 'btn danger', onclick: async () => { const r = await ask(); if (!r) return; api('POST', '/api/system/stop', r).then(() => { toast('System stopped'); location.reload(); }).catch(fail); } }, translateUiText('Stop the system'))));
}
async function viewAdminConsole(el) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading system console…'));
  const [d, st, ft] = await Promise.all([api('GET', '/api/admin/console'), api('GET', '/api/system/state'), api('GET', '/api/system/fleet-token')]);
  d.system_stop = st.stop;
  d.fleet_configured = ft.configured;
  const roles = Object.entries(d.people.active_users_by_role).map(([r, n]) => `${r}: ${n}`).join(', ') || '—';
  const sys = d.system;
  const reload = () => viewAdminConsole(el).catch(fail);
  const actions = h('div', { class: 'toolbar' },
    h('button', { class: 'btn', onclick: () => api('POST', '/api/backups').then(r => { toast('Backup created: ' + r.file); reload(); }).catch(fail) }, 'Create backup now'),
    null);
  const audit = h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
    h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'User'), h('th', {}, 'Action'), h('th', {}, 'Summary'))),
    h('tbody', {}, d.recent_activity.map(a => h('tr', {}, h('td', {}, a.ts), h('td', {}, a.user_name || '—'), h('td', {}, a.action), h('td', {}, a.summary || ''))))));
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, 'System Console'), h('p', { class: 'muted' }, 'Overview of the whole system for the administrator. Secrets are never shown; only whether they are set.')),
    actions,
    h('div', { class: 'admin-console-grid' },
      consoleCard('System', [['Version', sys.version], ['Node', sys.node], ['Running since', sys.started_at], ['Uptime (min)', sys.uptime_minutes], ['Database size', fmtBytes(sys.database_bytes)], ['Database check', sys.database_integrity]]),
      consoleCard('People', [['Active users by role', roles], ['Active sessions', d.people.active_sessions]]),
      consoleCard('Work now', [['Open work orders', d.work.open_work_orders], ['Assets out of service', d.work.assets_out_of_service], ['Overdue PM schedules', d.work.overdue_pm]]),
      consoleCard('Integrations', [['AI assistant', d.integrations.ai_assistant_configured ? 'Configured' : 'Not configured (no API key)'], ['AI model', d.integrations.ai_model]]),
      consoleCard('Backups', [['Stored backups', d.backups.count], ['Latest', d.backups.latest]])),
    stopCard(d.system_stop),
    fleetCard(d.fleet_configured, el),
    h('h2', {}, 'Recent activity'),
    audit);
}

// MediCore CMMS - Daily Biomedical Rounds
async function viewBiomedicalRounds(el) {
  const [rounds, facilities, departments] = await Promise.all([
    api('GET', '/api/medicore/rounds'), api('GET', '/api/e/facilities?limit=500'), api('GET', '/api/e/departments?limit=1000'),
  ]);
  const fs = facilities.rows || [], ds = departments.rows || [];
  const facility = h('select', {}, h('option', { value: '' }, 'Select facility'), ...fs.map(x => h('option', { value: x.id }, x.name)));
  const department = h('select', {}, h('option', { value: '' }, 'Select department'));
  facility.addEventListener('change', () => department.replaceChildren(h('option', { value: '' }, 'Select department'),
    ...ds.filter(x => String(x.facility_id) === facility.value).map(x => h('option', { value: x.id }, x.name))));
  const start = h('button', { class: 'btn primary', onclick: async () => {
    if (!facility.value || !department.value) return toast('Select a facility and department first', true);
    try { const r = await api('POST', '/api/medicore/rounds', { facility_id: Number(facility.value), department_id: Number(department.value) }); go('#/medicore-rounds/' + r.id); }
    catch (e) { fail(e); }
  } }, 'Start daily round');
  const history = rounds.length ? h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Date','Facility','Department','Progress','Status',''].map(x => h('th', {}, x)))),
    h('tbody', {}, rounds.map(r => h('tr', {}, h('td', {}, r.round_date), h('td', {}, r.facility || '—'),
      h('td', {}, r.department || '—'), h('td', {}, r.reviewed_items + '/' + r.total_items), h('td', {}, pill(r.status)),
      h('td', {}, h('a', { class: 'btn small', href: '#/medicore-rounds/' + r.id }, 'Open'))))))) :
    h('div', { class: 'card muted' }, 'No biomedical rounds recorded yet.');
  el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Daily Biomedical Rounds'),
    h('div', { class: 'muted' }, 'Inspect equipment condition by department. Separate from physical inventory.'))),
    h('div', { class: 'card' }, h('h2', {}, 'Start a round'), h('div', { class: 'toolbar' },
      h('div', { style: 'min-width:220px;flex:1' }, h('label', {}, 'Facility'), facility),
      h('div', { style: 'min-width:220px;flex:1' }, h('label', {}, 'Department'), department), start)),
    h('h2', {}, 'Round history'), history);
}
async function viewBiomedicalRound(el, id) {
  let data = await api('GET', '/api/medicore/rounds/' + id);
  const render = () => {
    const r = data.round, pending = data.items.filter(x => x.status === 'Pending').length;
    const cards = data.items.map(item => {
      const status = h('select', {}, ...['Pending','Operational','Needs Attention','Out of Service','Not Available'].map(v => h('option', { value: v }, v)));
      status.value = item.status;
      const findings = h('textarea', { rows: 2, placeholder: 'Inspection findings / observed condition' }); findings.value = item.findings || '';
      const action = h('input', { type: 'checkbox', checked: !!item.action_required });
      const save = h('button', { class: 'btn small primary', disabled: r.status !== 'In Progress', onclick: async () => {
        try { data = await api('PUT', '/api/medicore/rounds/' + id + '/items/' + item.id,
          { status: status.value, findings: findings.value, action_required: action.checked }); toast('Inspection result saved'); render(); }
        catch (e) { fail(e); }
      } }, 'Save result');
      return h('div', { class: 'card' }, h('div', { class: 'page-head' },
        h('div', {}, h('strong', {}, item.asset_tag || ('Asset #' + item.asset_id)),
          h('div', {}, [item.manufacturer, item.model || item.description].filter(Boolean).join(' ')),
          h('div', { class: 'muted small' }, 'Asset register status: ' + (item.asset_status || '—'))),
        h('span', { class: 'pill' }, item.status)),
        h('div', { class: 'grid g2' }, h('div', {}, h('label', {}, 'Inspection result'), status),
          h('div', {}, h('label', {}, 'Findings'), findings)),
        h('label', { class: 'check' }, action, ' Action / follow-up required'),
        h('div', { class: 'toolbar' },
          save,
          h('a', { class: 'btn small', href: '#/medicore-ai?asset_id=' + item.asset_id + '&source=daily-round' }, 'Ask MediCore AI'),
          item.reviewed_by ? h('span', { class: 'muted small' }, 'Reviewed by ' + item.reviewed_by) : null));
    });
    el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Biomedical Round #' + r.id),
      h('div', { class: 'muted' }, [r.facility, r.department, r.round_date].filter(Boolean).join(' · '))),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/medicore-rounds' }, 'Round history'),
        r.status === 'In Progress' ? h('button', { class: 'btn primary', onclick: async () => {
          if (pending) return toast(pending + ' equipment item(s) still pending', true);
          try { data = await api('POST', '/api/medicore/rounds/' + id + '/complete', { notes: r.notes || '' }); toast('Round completed'); render(); }
          catch (e) { fail(e); }
        } }, 'Complete round') : h('span', { class: 'pill ok' }, 'Completed'))),
      h('div', { class: 'kpis' },
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, data.items.length), h('div', { class: 'l' }, 'Equipment in round')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, data.items.length - pending), h('div', { class: 'l' }, 'Inspected')),
        h('div', { class: 'kpi ' + (pending ? 'warn' : 'ok') }, h('div', { class: 'v' }, pending), h('div', { class: 'l' }, 'Pending inspections'))),
      ...cards);
  };
  render();
}

// ======================================================================
// Dashboard
// ======================================================================
// Device assurance board: what is down, what is due, what is at risk.
function assuranceBoard(a) {
  const T = translateUiText;
  const pctTxt = v => (v == null ? '–' : `${v}%`);
  const waitLbl = { parts: 'Waiting for parts', vendor: 'With vendor / agent', technician: 'With technician', unassigned: 'Work order not assigned', no_work_order: 'No work order yet' };
  const stat = (v, l, cls, href) => h(href ? 'a' : 'div', { class: 'as-stat ' + (cls || ''), href }, h('b', {}, v), h('span', {}, l));
  const dev = (x, extra) => h('a', { class: 'as-row', href: `#/assets/${x.id}` }, h('b', {}, x.asset_tag), h('span', { class: 'as-desc' }, x.description || ''), extra);
  const downRows = a.down.slice(0, 6).map(x => dev(x, h('span', { class: 'as-chip ' + (x.criticality === 'Life Support' || x.criticality === 'High' ? 'bad' : '') },
    `${x.days_down == null ? '' : x.days_down + ' ' + T('days') + ' · '}${T(waitLbl[x.waiting_for])}`)));
  const risk = (title, list, n) => n ? h('details', { class: 'as-risk' }, h('summary', {}, `${T(title)} (${n})`), ...list.slice(0, 8).map(x => dev(x, x.warranty_expires ? h('span', { class: 'as-chip' }, x.warranty_expires) : null))) : null;
  const C = a.at_risk.counts;
  return h('section', { class: 'assure' },
    h('div', { class: 'as-head' }, h('div', { class: 'as-gauge', style: `--p:${a.availability.percent ?? 100}` }, h('b', {}, pctTxt(a.availability.percent)), h('span', {}, T('Devices working'))),
      h('div', { class: 'as-stats' },
        stat(pctTxt(a.critical_availability.percent), T('Critical devices working'), a.critical_availability.down ? 'bad' : 'ok'),
        stat(a.down.length, T('Stopped now'), a.down.length ? 'warn' : 'ok', '#/list/assets?view=down'),
        stat(a.due.overdue, T('Overdue maintenance'), a.due.overdue ? 'bad' : 'ok', '#/list/pm_schedules?view=overdue'),
        stat(a.due.next_14_days, T('Due in 14 days'), '', '#/pm-planner'))),
    h('div', { class: 'as-body' },
      h('div', { class: 'card' }, h('h2', {}, T('What is down now')), downRows.length ? h('div', {}, ...downRows) : h('p', { class: 'muted' }, T('Everything is running.'))),
      h('div', { class: 'card' }, h('h2', {}, T('What is at risk')),
        (C.warranty_expiring_90d + C.critical_without_pm + C.critical_without_cover) ? h('div', {},
          risk('Warranty ending within 90 days', a.at_risk.warranty_expiring_90d, C.warranty_expiring_90d),
          risk('Critical devices with no maintenance schedule', a.at_risk.critical_without_pm, C.critical_without_pm),
          risk('Critical devices with no warranty or service contract', a.at_risk.critical_without_cover, C.critical_without_cover)) : h('p', { class: 'muted' }, T('Nothing at risk right now.')))));
}
async function decorateDashboard(el) {
  if (S.user.role === 'requester') return;
  try {
    const a = await api('GET', '/api/assurance');
    const hero = el.querySelector('.hero'); const km = el.querySelector('.kpis-main');
    if (hero) hero.replaceWith(assuranceBoard(a)); if (km) km.remove();
  } catch { /* keep the standard dashboard */ }
}

async function viewDashboard(el) {
  const d = await api('GET', '/api/dashboard');
  const k = d.kpi;
  const kpiGlyph = { ok: 'ok', warn: 'alert', bad: 'alert' };
  const tile = (v, l, href, cls = '', ic) => h('a', { class: `kpi ${cls}`, href },
    h('span', { class: 'kpi-ic', 'aria-hidden': 'true' }, icon(ic || kpiGlyph[cls] || 'assets', 22)),
    h('span', { class: 'kpi-body' }, h('span', { class: 'v' }, v ?? '–'), h('span', { class: 'l' }, l)));
  const pct = k.pm_completion_pct;
  const max = 100;
  const bars = h('div', { class: 'bars' }, d.pm_series.map(s => h('div', { class: 'bar', title: `${s.done}/${s.total} completed, ${s.ontime} on time` },
    h('div', { class: 'val' }, s.pct == null ? '–' : `${Math.round(s.pct)}%`), h('div', { class: 'fill', style: `height:${s.pct == null ? 0 : (s.pct / max) * 100}%` }))));
  const months = h('div', { class: 'bars-x' }, d.pm_series.map(s => h('span', {}, new Date(s.month + '-15').toLocaleString(undefined, { month: 'short' }))));
  const mine = d.my_work.length ? h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['WO #', 'Type', 'Asset', 'Priority', 'Status', 'Due'].map(x => h('th', {}, x)))),
    h('tbody', {}, d.my_work.map(w => h('tr', { class: 'click', onclick: () => go(`#/work_orders/${w.id}`) },
      h('td', {}, w.wo_number), h('td', {}, w.type), h('td', {}, w.asset || ''), h('td', {}, pill(w.priority)),
      h('td', {}, pill(w.status), w.assigned_to ? '' : h('div', { class: 'small muted' }, `Team queue: ${w.team || ''}`)),
      h('td', {}, w.due_date && w.due_date < today() ? h('span', { class: 'pill bad' }, w.due_date) : w.due_date || '')))))) : h('p', { class: 'muted' }, 'Nothing assigned to you. ');
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Dashboard'), h('div', { class: 'muted' }, `${S.meta.org_name} · ${new Date().toLocaleDateString(undefined, { dateStyle: 'full' })}`)),
      h('div', { class: 'actions' }, ...actionBar([h('a', { class: 'btn primary', href: '#/work_orders/new' }, '+ Work Order'), h('a', { class: 'btn primary', href: '#/scan' }, 'Scan Asset'),
        h('a', { class: 'btn', href: '#/service_requests/new' }, 'New request'), h('a', { class: 'btn', href: '#/assets/new' }, 'Register equipment'), h('a', { class: 'btn', href: '#/inventory' }, 'Inventory Mode')]))),
    h('div', { class: 'hero' }, h('div', {}, h('div', { class: 'hero-title' }, 'MediCore'), h('div', { class: 'hero-sub' }, translateUiText('Smarter Medical Equipment Management')), h('div', { class: 'hero-org' }, S.meta.org_name || ''))),
    h('div', { class: 'kpis kpis-main' },
      tile(k.open_wos, translateUiText('Open work orders'), '#/list/work_orders?view=open', '', 'orders'),
      tile(k.overdue_wos, translateUiText('Overdue work orders'), '#/list/work_orders?view=overdue', k.overdue_wos ? 'bad' : 'ok', 'alert'),
      tile(k.down_assets, translateUiText('Equipment out of service'), '#/list/assets?view=down', k.down_assets ? 'warn' : '', 'power'),
      tile(k.overdue_pms, translateUiText('Overdue PM schedules'), '#/list/pm_schedules?view=overdue', k.overdue_pms ? 'bad' : 'ok', 'calendar')),
    h('details', { class: 'more-kpis' }, h('summary', {}, 'More numbers'), h('div', { class: 'kpis' },
      tile(k.active_assets.toLocaleString(), translateUiText('Active assets'), '#/list/assets?view=active'),
      tile(pct == null ? '–' : `${pct}%`, translateUiText('PM completion (due so far this month)'), '#/reports/pm_compliance', pct == null ? '' : pct >= 95 ? 'ok' : pct >= 85 ? 'warn' : 'bad'),
      tile(k.mttr_hours == null ? '–' : `${k.mttr_hours} h`, `${translateUiText('Mean time to repair (90d)')} (n=${k.mttr_count})`, '#/reports/reliability'),
      tile(k.unassigned_wos, translateUiText('Unassigned work'), '#/list/work_orders?view=unassigned', k.unassigned_wos ? 'warn' : ''),
      tile(k.new_requests, translateUiText('New service requests'), '#/list/service_requests?view=new', k.new_requests ? 'warn' : ''),
      tile(k.awaiting_signoff, translateUiText('Awaiting supervisor sign-off'), '#/list/work_orders?view=awaiting_signoff'),
      tile(k.open_recalls, `${translateUiText('Open recalls')} (${k.recall_assets_open} ${translateUiText('assets')})`, '#/list/recalls?view=open', k.recall_assets_open ? 'bad' : ''),
      tile(k.failed_tests_30d, translateUiText('Failed tests (30d)'), '#/reports/test_results?result=Fail', k.failed_tests_30d ? 'warn' : ''),
      tile(k.low_stock, translateUiText('Parts at reorder point'), '#/list/parts?view=low', k.low_stock ? 'warn' : ''),
      tile(k.cal_due, translateUiText('Test equipment cal due (30d)'), '#/list/assets?view=cal_due', k.cal_due ? 'warn' : ''),
      tile(k.contracts_expiring, translateUiText('Contracts expiring (90d)'), '#/list/contracts?view=expiring', k.contracts_expiring ? 'warn' : ''),
      tile(k.certs_expiring, translateUiText('Certifications expiring (60d)'), '#/list/certifications?view=expiring', k.certs_expiring ? 'warn' : ''),
      tile(k.utl_assets, translateUiText('Unable To Locate assets'), '#/list/utl_events', k.utl_assets ? 'bad' : 'ok'),
      k.inventories_open ? tile(k.inventories_open, translateUiText('Inventories in progress'), '#/inventory', 'warn') : null)),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('h2', {}, 'My open work'), mine),
      h('div', { class: 'card' }, h('h2', {}, 'Scheduled PM completion by month'), bars, months,
        h('p', { class: 'muted small' }, 'Percent of PM work orders due in each month that are completed (current month: due so far). Hover a bar for on-time counts.'),
        h('h3', {}, 'Open work by priority'),
        h('div', {}, d.by_priority.length ? d.by_priority.map(p => h('span', { style: 'margin-right:.75rem' }, pill(p.priority), ' ', p.n)) : h('span', { class: 'muted' }, 'None')),
        h('h3', {}, 'Open work by type'),
        h('div', {}, d.by_type.length ? d.by_type.map(p => h('span', { style: 'margin-right:.75rem' }, h('span', { class: 'pill' }, p.type), ' ', p.n)) : h('span', { class: 'muted' }, 'None')))));
  await decorateDashboard(el);
}

async function viewMyWork(el, params = {}) {
  const data = await api('GET', '/api/dashboard');
  const rows = Array.isArray(data.my_work) ? data.my_work : [];
  const now = today();
  const state = { filter: params.filter || 'all' };
  const summary = h('div', { class: 'tech-summary' },
    h('div', { class: 'tech-stat' }, h('strong', {}, rows.length), h('span', {}, 'My open tasks')),
    h('div', { class: 'tech-stat danger' }, h('strong', {}, rows.filter(w => w.due_date && w.due_date < now).length), h('span', {}, 'Overdue')),
    h('div', { class: 'tech-stat' }, h('strong', {}, rows.filter(w => w.status === 'In Progress').length), h('span', {}, 'In progress')));
  const list = h('div', { class: 'tech-work-list' });
  const filters = [['all', 'All tasks'], ['overdue', 'Overdue'], ['progress', 'In progress'], ['queued', 'Team queue']];
  const filterBar = h('div', { class: 'tech-filter-bar', role: 'group', 'aria-label': 'Filter work orders' },
    filters.map(([key, label]) => h('button', { type: 'button', class: 'btn small' + (state.filter === key ? ' primary' : ''),
      'aria-pressed': state.filter === key ? 'true' : 'false',
      onclick: () => { state.filter = key; render(); } }, label)));
  const render = () => {
    const visible = rows.filter(w => {
      if (state.filter === 'overdue') return !!w.due_date && w.due_date < now;
      if (state.filter === 'progress') return w.status === 'In Progress';
      if (state.filter === 'queued') return !w.assigned_to && !!w.team;
      return true;
    });
    list.replaceChildren(...(visible.length ? visible.map(w => {
      const overdue = !!w.due_date && w.due_date < now;
      const dueToday = w.due_date === now;
      return h('a', { class: 'tech-work-card', href: '#/work_orders/' + w.id },
        h('div', { class: 'tech-work-top' },
          h('strong', {}, w.wo_number || ('WO #' + w.id)),
          h('span', { class: 'pill ' + (overdue ? 'bad' : w.priority === 'Emergency' || w.priority === 'Urgent' ? 'warn' : '') }, w.priority || 'Normal')),
        h('div', { class: 'tech-work-asset' }, w.asset || 'Asset details unavailable'),
        h('div', { class: 'tech-work-meta' },
          h('span', {}, w.type || 'Work order'),
          h('span', { class: 'pill' }, w.status || 'Open'),
          w.due_date ? h('span', { class: overdue ? 'tech-due overdue' : dueToday ? 'tech-due today' : 'tech-due' }, (overdue ? 'Overdue · ' : dueToday ? 'Due today · ' : 'Due · ') + w.due_date) : null),
        !w.assigned_to && w.team ? h('div', { class: 'small muted' }, 'Team queue: ' + w.team) : null,
        h('div', { class: 'tech-card-action' }, 'Open work order →'));
    }) : [h('div', { class: 'card tech-empty' }, h('strong', {}, 'No tasks in this view'), h('p', { class: 'muted' }, 'Assigned work and tasks in your team queue will appear here.'))]));
    [...filterBar.querySelectorAll('button')].forEach((b, i) => {
      const active = filters[i][0] === state.filter;
      b.classList.toggle('primary', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  };
  el.replaceChildren(
    h('div', { class: 'page-head tech-page-head' },
      h('div', {}, h('h1', {}, 'My Work'), h('div', { class: 'muted' }, 'Your assigned work orders and team queue')),
      h('div', { class: 'actions' },
        h('a', { class: 'btn primary', href: '#/scan' }, 'Scan QR / Barcode'),
        h('button', { class: 'btn', type: 'button', onclick: () => route() }, 'Refresh'))),
    summary, filterBar, list);
  render();
}

// ======================================================================
// Generic list
// ======================================================================
function listColumns(e) { return e.fields.filter(f => f.name && f.list); }

async function viewList(el, name, params) {
  const e = ent(name);
  if (!e) throw new Error('Unknown list');
  if (name === 'work_orders') return viewWorkOrders(el, params);
  if (name === 'utl_events' && !params.all) return viewUtl(el, params);
  const state = { q: params.q || '', view: params.view || '', sort: '', dir: 'asc', offset: 0, limit: 50 };
  const tableHost = h('div');
  const searchInp = h('input', { type: 'search', placeholder: `Search ${e.plural.toLowerCase()}…`, value: state.q });
  const viewSel = e.views.length ? h('select', {}, h('option', { value: '' }, 'All records'), e.views.map(v => h('option', { value: v.key }, v.label))) : null;
  if (viewSel) viewSel.value = state.view;
  const load = async () => {
    const r = await api('GET', `/api/e/${name}?` + qs({ q: state.q, view: state.view, sort: state.sort, dir: state.dir, offset: state.offset, limit: state.limit }));
    tableHost.replaceChildren(renderTable(e, r.rows, {
      onSort: f => { state.dir = state.sort === f && state.dir === 'asc' ? 'desc' : 'asc'; state.sort = f; load(); }, sort: state.sort, dir: state.dir,
    }), h('div', { class: 'pager' }, h('span', { class: 'muted' }, `${r.total ? state.offset + 1 : 0}–${Math.min(state.offset + state.limit, r.total)} of ${r.total}`),
      h('button', { class: 'btn small', disabled: state.offset === 0, onclick: () => { state.offset = Math.max(0, state.offset - state.limit); load(); } }, '‹ Prev'),
      h('button', { class: 'btn small', disabled: state.offset + state.limit >= r.total, onclick: () => { state.offset += state.limit; load(); } }, 'Next ›')));
  };
  searchInp.addEventListener('input', debounce(() => { state.q = searchInp.value; state.offset = 0; load(); }));
  viewSel?.addEventListener('change', () => { state.view = viewSel.value; state.offset = 0; load(); });
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);
  const extra = [];
  if (name === 'pm_schedules') extra.push(h('a', { class: 'btn primary', href: '#/pm-planner' }, '\u{1F4C5} PM Planner'));
  if (name === 'work_orders' && isMgr) extra.push(h('button', { class: 'btn', onclick: async () => {
    const r = await api('POST', '/api/pm/generate', {}).catch(fail); if (r) { toast(`${r.created.length} PM work order(s) generated`); load(); }
  } }, 'Generate due PMs'));
  if (name === 'assets') extra.push(h('a', { class: 'btn', href: `#/labels?view=${state.view}` }, 'Print labels'));
  if (name === 'assets' || name === 'models') extra.push(h('a', { class: 'btn', href: '#/lookup' }, '\u{1F50D} Device Lookup'));
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, e.plural), e.note ? h('div', { class: 'muted small' }, e.note) : null),
      h('div', { class: 'actions' }, ...actionBar([...extra,
        h('button', { class: 'btn', onclick: () => { location.href = `/api/e/${name}?` + qs({ q: state.q, view: state.view, format: 'csv', export: 1 }); } }, 'Export CSV'),
        isMgr && e.canWrite ? h('button', { class: 'btn', onclick: () => importDialog(name, load) }, 'Import CSV') : null,
        e.canWrite ? h('a', { class: 'btn primary', href: `#/${name}/new` }, `+ ${translateUiText('New ')}${translateUiText(e.label)}`) : null]))),
    h('div', { class: 'toolbar' }, searchInp, viewSel), tableHost);
  await load();
}

function renderTable(e, rows, opts = {}) {
  const cols = opts.columns || listColumns(e);
  if (!rows.length) return h('div', { class: 'card muted' }, 'No records.');
  const sel = opts.selected; // optional Set of selected ids -> checkbox column
  const boxes = [];
  const headBox = sel ? h('input', { type: 'checkbox', title: 'Select all on this page', checked: rows.every(r => sel.has(r.id)),
    onchange: ev => { rows.forEach(r => (ev.target.checked ? sel.add(r.id) : sel.delete(r.id))); boxes.forEach(b => { b.checked = ev.target.checked; }); opts.onSelect?.(); } }) : null;
  return h('div', { class: 'table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, sel ? h('th', { class: 'sel' }, headBox) : null, cols.map(f => h('th', { class: opts.onSort ? 'sortable' : '', onclick: opts.onSort ? () => opts.onSort(f.name) : null },
      f.label, opts.sort === f.name ? (opts.dir === 'asc' ? ' ▲' : ' ▼') : '')), opts.rowActions ? h('th') : null)),
    h('tbody', {}, rows.map(r => {
      let box = null;
      if (sel) {
        box = h('input', { type: 'checkbox', checked: sel.has(r.id), onchange: ev => {
          if (ev.target.checked) sel.add(r.id); else sel.delete(r.id);
          headBox.checked = rows.every(x => sel.has(x.id));
          tr.classList.toggle('selected', ev.target.checked);
          opts.onSelect?.();
        } });
        boxes.push(box);
      }
      const tr = h('tr', { class: 'click' + (sel?.has(r.id) ? ' selected' : ''), onclick: ev => { if (ev.target.closest('a,button,input,td.sel')) return; (opts.onRow || (() => go(`#/${e.name}/${r.id}`)))(r); } },
        sel ? h('td', { class: 'sel' }, box) : null,
        cols.map(f => { const v = show(f, r); return h('td', { class: ['money', 'number', 'int'].includes(f.type) ? 'num' : '' }, f.type === 'textarea' ? String(r[f.name] ?? '').slice(0, 120) : v); }),
        opts.rowActions ? h('td', { class: 'nowrap' }, opts.rowActions(r)) : null);
      return tr;
    }))));
}

// ======================================================================
// Work order list: filters, multi-select and bulk assignment
// ======================================================================
const WO_FILTER_DEFAULT = { status: 'view:open', type: '', priority: '', assigned: '', unassigned: false, team: '', facility: '', department: '', category: '', model: '', due_from: '', due_to: '', q: '', labels: {} };

async function viewWorkOrders(el, params) {
  const e = ent('work_orders');
  const F = { ...WO_FILTER_DEFAULT, ...JSON.parse(sessionStorage.getItem('libre.woFilter') || '{}') };
  F.labels = F.labels || {};
  if (params.view !== undefined) { Object.assign(F, WO_FILTER_DEFAULT, { labels: {} }); F.status = 'view:' + params.view; }
  const state = { sort: '', dir: 'asc', offset: 0, limit: 50, total: 0, rows: [], selected: new Set(), allMatching: false };
  const writer = e.canWrite;
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);

  const query = () => {
    const o = { q: F.q };
    if (F.status.startsWith('view:')) o.view = F.status.slice(5);
    else if (F.status.startsWith('status:')) o.f_status = F.status.slice(7);
    Object.assign(o, { f_type: F.type, f_priority: F.priority, f_assigned_to: F.unassigned ? 'null' : F.assigned, f_team_id: F.team,
      asset_facility: F.facility, asset_department: F.department, asset_category: F.category, asset_model: F.model, from_due_date: F.due_from, to_due_date: F.due_to });
    return o;
  };
  const persist = () => sessionStorage.setItem('libre.woFilter', JSON.stringify(F));
  const changed = () => { persist(); state.offset = 0; state.selected.clear(); state.allMatching = false; load(); };

  // ---- filter controls ----
  const select = (key, options, all = 'Any') => {
    const s = h('select', {}, all !== null ? h('option', { value: '' }, all) : null, options.map(o => (Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', { value: o }, o))));
    s.value = F[key];
    s.addEventListener('change', () => { F[key] = s.value; changed(); });
    return s;
  };
  const picker = (key, ref, extra = {}) => {
    const p = refPicker({ ref }, F[key] || null, F.labels[key] || '', extra);
    p.addEventListener('change', () => { F[key] = p.value || ''; F.labels[key] = $('input', p).value; changed(); });
    return p;
  };
  const dateInp = key => { const i = h('input', { type: 'date', value: F[key] }); i.addEventListener('change', () => { F[key] = i.value; changed(); }); return i; };
  const woStatus = e.fields.find(f => f.name === 'status').options;
  const statusSel = select('status', [['view:open', 'Current (not completed)'], ['view:overdue', 'Overdue'], ['view:unassigned', 'Unassigned'],
    ['view:mine', 'My open work'], ['view:my_teams', "My teams' queue"], ['view:pm', 'Open PMs'], ['view:awaiting_signoff', 'Awaiting sign-off'],
    ...woStatus.map(s => [`status:${s}`, `${translateUiText('Status: ')}${translateUiText(s)}`]), ['view:', translateUiText('All work orders')]], null);
  const categories = (await api('GET', '/api/distinct/models/category').catch(() => ({ values: [] }))).values;
  const unassigned = h('input', { type: 'checkbox', checked: F.unassigned, onchange: () => { F.unassigned = unassigned.checked; changed(); } });
  const search = h('input', { type: 'search', placeholder: 'WO #, asset tag, problem…', value: F.q });
  search.addEventListener('input', debounce(() => { F.q = search.value; changed(); }));
  const fld = (label, input) => h('div', { class: 'ff' }, h('label', {}, label), input);
  const moreFilters = h('details', { class: 'ff-more' }, h('summary', {}, 'More filters'), h('div', { class: 'filters-grid' },
    fld('Type', select('type', e.fields.find(f => f.name === 'type').options)),
    fld('Priority', select('priority', e.fields.find(f => f.name === 'priority').options)),
    fld('Technician', picker('assigned', 'users', { filter: { view: 'techs' } })),
    fld('Team', picker('team', 'teams')),
    fld('Facility', picker('facility', 'facilities')), fld('Department', picker('department', 'departments')),
    fld('Device Type', select('category', categories)), fld('Model', picker('model', 'models')),
    fld('Due from', dateInp('due_from')), fld('Due to', dateInp('due_to')),
    h('div', { class: 'ff' }, h('label', { class: 'check', style: 'padding-top:1.2rem' }, unassigned, 'No technician assigned')),
    h('div', { class: 'ff', style: 'align-self:end' }, h('button', { class: 'btn small', onclick: () => {
      sessionStorage.removeItem('libre.woFilter');
      if (location.hash === '#/list/work_orders?view=open') route(); else location.hash = '#/list/work_orders?view=open';
    } }, 'Reset filters'))));
  const filters = h('div', { class: 'card filters' }, fld('Status', statusSel), fld('Search', search), moreFilters);
  moreFilters.open = !!(F.type || F.priority || F.assigned || F.team || F.facility || F.department || F.category || F.model || F.due_from || F.due_to || F.unassigned);


  // ---- bulk action bar ----
  const bar = h('div', { class: 'bulkbar', style: 'display:none' });
  const count = () => (state.allMatching ? state.total : state.selected.size);
  const target = () => (state.allMatching ? { filter: query() } : { ids: [...state.selected] });
  const renderBar = () => {
    const n = count();
    const pageAll = state.rows.length && state.rows.every(r => state.selected.has(r.id));
    bar.style.display = n ? '' : 'none';
    bar.replaceChildren(
      h('strong', {}, `${n} work order${n === 1 ? '' : 's'} selected`),
      !state.allMatching && pageAll && state.total > state.rows.length
        ? h('a', { href: '#', onclick: ev => { ev.preventDefault(); state.allMatching = true; renderBar(); } }, `Select all ${state.total} matching this filter`) : null,
      state.allMatching ? h('span', { class: 'muted' }, '(every work order matching the current filter)') : null,
      h('span', { class: 'spacer' }),
      writer ? [
        h('button', { class: 'btn small primary', onclick: assignTech }, 'Assign technician'),
        h('button', { class: 'btn small primary', onclick: assignTeam }, 'Assign team'),
        h('button', { class: 'btn small', onclick: () => simple('Set priority', { name: 'priority', label: 'Priority', type: 'select', options: e.fields.find(f => f.name === 'priority').options }) }, 'Priority'),
        h('button', { class: 'btn small', onclick: () => simple('Set due date', { name: 'due_date', label: 'Due date (blank to clear)', type: 'date' }) }, 'Due date'),
        h('button', { class: 'btn small', onclick: () => simple('Set status', { name: 'status', label: 'Status', type: 'select', options: ['Open', 'Assigned', 'In Progress', 'Awaiting Parts', 'On Hold'], hint: 'Completing and closing require individual signatures.' }) }, 'Status'),
        isMgr ? h('button', { class: 'btn small danger', onclick: cancelSel }, 'Cancel WOs') : null,
      ] : null,
      h('button', { class: 'btn small', onclick: () => { state.selected.clear(); state.allMatching = false; load(); } }, 'Clear'));
  };

  async function runBulk(body, what) {
    const n = count();
    const r = await api('POST', '/api/wo/bulk', { ...target(), ...body });
    state.selected.clear(); state.allMatching = false;
    await load();
    if (r.skipped.length) {
      await modal('Bulk update results', h('div', { class: 'stack' }, h('p', {}, `${r.updated} of ${n} work order(s) updated (${what}). ${r.skipped.length} skipped:`),
        h('div', { class: 'pre small', style: 'max-height:260px;overflow:auto' }, r.skipped.map(s => `${s.wo_number || '#' + s.id}: ${s.reason}`).join('\n'))), [{ label: 'OK', cls: 'primary' }]);
    } else toast(`${r.updated} work order(s) updated: ${what}`);
  }

  async function assignTech() {
    const w = await api('GET', '/api/workload');
    let chosen;
    const rows = w.techs.map(t => {
      const radio = h('input', { type: 'radio', name: 'tech', value: t.id, onchange: () => { chosen = t.id; } });
      return h('tr', { class: 'click', onclick: ev => { if (ev.target !== radio) { radio.checked = true; chosen = t.id; } } },
        h('td', {}, radio), h('td', {}, t.full_name, t.available ? '' : h('span', { class: 'pill warn', style: 'margin-left:.4rem' }, 'unavailable')),
        h('td', { class: 'small muted' }, t.teams || ''), h('td', { class: 'num' }, t.open), h('td', { class: 'num' }, t.overdue ? h('span', { class: 'pill bad' }, t.overdue) : 0),
        h('td', { class: 'num' }, t.urgent ? h('span', { class: 'pill warn' }, t.urgent) : 0));
    });
    const unassignRadio = h('input', { type: 'radio', name: 'tech', value: '', onchange: () => { chosen = null; } });
    const body = h('div', { class: 'stack' }, h('p', {}, `Assign ${count()} work order(s) to:`),
      h('div', { class: 'table-wrap', style: 'max-height:340px;overflow:auto' }, h('table', {},
        h('thead', {}, h('tr', {}, ['', 'Technician', 'Teams', 'Open', 'Overdue', 'Urgent'].map(x => h('th', {}, x)))), h('tbody', {}, rows))),
      h('label', { class: 'check', style: 'padding:0' }, unassignRadio, 'Remove the technician (leave unassigned / in team queue)'),
      h('p', { class: 'small muted' }, 'Open, Overdue and Urgent show each person\'s current workload. Assigned technicians receive one summary notification.'));
    const ok = await modal('Assign technician', body, [{ label: 'Cancel' }, { label: 'Assign', cls: 'primary', action: () => {
      if (chosen === undefined) { toast('Choose a technician', true); return false; }
      return true;
    } }], { wide: true });
    if (!ok) return;
    const name = chosen ? w.techs.find(t => t.id === chosen).full_name : 'unassigned';
    await runBulk({ changes: { assigned_to: chosen } }, `technician → ${name}`).catch(fail);
  }

  async function assignTeam() {
    const w = await api('GET', '/api/workload');
    if (!w.teams.length) {
      const go2 = await modal('No teams yet', h('p', {}, 'Create teams under People → Teams and add members first.'), [{ label: 'Cancel' }, { label: 'Create a team', cls: 'primary', value: true }]);
      if (go2) go('#/teams/new');
      return;
    }
    let chosen;
    const clear = h('input', { type: 'checkbox', checked: true });
    const rows = w.teams.map(t => {
      const radio = h('input', { type: 'radio', name: 'team', value: t.id, onchange: () => { chosen = t.id; } });
      return h('tr', { class: 'click', onclick: ev => { if (ev.target !== radio) { radio.checked = true; chosen = t.id; } } },
        h('td', {}, radio), h('td', {}, t.name), h('td', { class: 'small muted' }, t.specialty || ''), h('td', { class: 'num' }, t.members), h('td', { class: 'num' }, t.open), h('td', { class: 'num' }, t.queue));
    });
    const removeRadio = h('input', { type: 'radio', name: 'team', value: '', onchange: () => { chosen = null; } });
    const body = h('div', { class: 'stack' }, h('p', {}, `Assign ${count()} work order(s) to team:`),
      h('div', { class: 'table-wrap', style: 'max-height:300px;overflow:auto' }, h('table', {},
        h('thead', {}, h('tr', {}, ['', 'Team', 'Specialty', 'Members', 'Open', 'Unclaimed'].map(x => h('th', {}, x)))), h('tbody', {}, rows))),
      h('label', { class: 'check', style: 'padding:0' }, removeRadio, 'Remove from any team'),
      h('label', { class: 'check', style: 'padding:0' }, clear, 'Remove the individual technician so any team member can pick it up'),
      h('p', { class: 'small muted' }, 'Team members see these in "My teams\' queue" and on their dashboard, and get one summary notification.'));
    const ok = await modal('Assign team', body, [{ label: 'Cancel' }, { label: 'Assign', cls: 'primary', action: () => {
      if (chosen === undefined) { toast('Choose a team', true); return false; }
      return true;
    } }], { wide: true });
    if (!ok) return;
    const name = chosen ? w.teams.find(t => t.id === chosen).name : 'no team';
    await runBulk({ changes: { team_id: chosen }, clear_technician: chosen ? clear.checked : false }, `team → ${name}`).catch(fail);
  }

  async function simple(title, field) {
    const r = await promptBox(`${title} for ${count()} work order(s)`, [field]);
    if (!r) return;
    await runBulk({ changes: { [field.name]: r[field.name] || null } }, `${field.label.split(' (')[0].toLowerCase()} → ${r[field.name] || 'cleared'}`).catch(fail);
  }
  async function cancelSel() {
    const r = await promptBox(`Cancel ${count()} work order(s)`, [{ name: 'reason', label: 'Reason (recorded on every work order)', type: 'textarea', required: true }]);
    if (!r) return;
    await runBulk({ cancel_reason: r.reason }, 'cancelled').catch(fail);
  }

  // ---- table ----
  const tableHost = h('div');
  const summary = h('span', { class: 'muted small' });
  async function load() {
    const r = await api('GET', '/api/e/work_orders?' + qs({ ...query(), sort: state.sort, dir: state.dir, offset: state.offset, limit: state.limit }));
    state.total = r.total; state.rows = r.rows;
    summary.textContent = `${r.total} matching work order(s)`;
    tableHost.replaceChildren(renderTable(e, r.rows, {
      selected: writer ? state.selected : null, onSelect: () => { state.allMatching = false; renderBar(); },
      onSort: f => { state.dir = state.sort === f && state.dir === 'asc' ? 'desc' : 'asc'; state.sort = f; load(); }, sort: state.sort, dir: state.dir,
    }), h('div', { class: 'pager' }, h('span', { class: 'muted' }, `${r.total ? state.offset + 1 : 0}–${Math.min(state.offset + state.limit, r.total)} of ${r.total}`),
      h('button', { class: 'btn small', disabled: state.offset === 0, onclick: () => { state.offset = Math.max(0, state.offset - state.limit); load(); } }, '‹ Prev'),
      h('button', { class: 'btn small', disabled: state.offset + state.limit >= r.total, onclick: () => { state.offset += state.limit; load(); } }, 'Next ›')));
    renderBar();
  }

  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Work Orders'), summary),
      h('div', { class: 'actions' }, ...actionBar([
        isMgr ? h('button', { class: 'btn', onclick: async () => { const r = await api('POST', '/api/pm/generate', {}).catch(fail); if (r) { toast(`${r.created.length} PM work order(s) generated`); load(); } } }, 'Generate due PMs') : null,
        h('button', { class: 'btn', onclick: () => { location.href = '/api/e/work_orders?' + qs({ ...query(), format: 'csv', export: 1 }); } }, 'Export CSV'),
        writer ? h('a', { class: 'btn primary', href: '#/work_orders/new' }, '+ New Work Order') : null]))),
    filters, bar, tableHost);
  await load();
}

async function importDialog(name, done) {
  const e = ent(name);
  const file = h('input', { type: 'file', accept: '.csv,text/csv' });
  const cols = e.fields.filter(f => f.name && !f.readonly).map(f => f.name);
  const body = h('div', { class: 'stack' },
    h('p', {}, `Upload a CSV file. The first row must contain column names (field names or labels). Rows whose ${e.fields.find(f => f.unique)?.label || 'unique key'} already exists are updated.`),
    h('p', { class: 'small muted' }, 'Columns: ', cols.join(', ')),
    name === 'assets' ? h('p', { class: 'small muted' }, 'For the Model column you may use "Manufacturer|Model" - missing models are created automatically. Rows matching an existing model + serial number are reported as duplicates.') : null,
    h('a', { class: 'small', href: '#', onclick: ev => { ev.preventDefault(); const blob = new Blob([cols.join(',') + '\r\n'], { type: 'text/csv' }); const a = h('a', { href: URL.createObjectURL(blob), download: `${name}-template.csv` }); a.click(); } }, 'Download template'),
    file);
  await modal(`Import ${e.plural}`, body, [{ label: 'Cancel' }, { label: 'Import', cls: 'primary', action: async () => {
    if (!file.files[0]) { toast('Choose a file', true); return false; }
    const r = await api('POST', `/api/import/${name}`, await file.files[0].text(), { raw: true, type: 'text/csv' });
    await modal('Import results', h('div', { class: 'stack' }, h('p', {}, `${r.created} created, ${r.updated} updated, ${r.errors.length} problems.`),
      r.errors.length ? h('div', { class: 'pre small', style: 'max-height:300px;overflow:auto' }, r.errors.join('\n')) : null), [{ label: 'OK', cls: 'primary' }]);
    done && done();
  } }]);
}

// ======================================================================
// Reference picker
// ======================================================================
function refPicker(f, value, label, opts = {}) {
  const wrap = h('div', { class: 'picker' });
  const inp = h('input', { type: 'text', value: label || '', placeholder: 'Type to search…', autocomplete: 'off' });
  const list = h('div', { class: 'opts', style: 'display:none' });
  const clear = h('button', { type: 'button', class: 'clear', title: 'Clear', onclick: () => { wrap.value = null; inp.value = ''; wrap.dispatchEvent(new Event('change')); } }, '×');
  wrap.value = value ?? null;
  let hl = -1; let items = [];
  const search = debounce(async () => {
    const r = await api('GET', `/api/e/${f.ref}?` + qs({ q: inp.value, limit: 20, ...(opts.filter || {}) })).catch(() => ({ rows: [] }));
    items = r.rows; hl = -1;
    list.replaceChildren(...(items.length ? items.map((row, i) => h('div', { onmousedown: ev => { ev.preventDefault(); pick(i); } }, row._label)) : [h('div', { class: 'muted' }, 'No matches')]));
    list.style.display = '';
  }, 200);
  const pick = i => { const row = items[i]; if (!row) return; wrap.value = row.id; inp.value = row._label; list.style.display = 'none'; wrap.dispatchEvent(new Event('change')); };
  inp.addEventListener('input', () => { wrap.value = null; search(); });
  inp.addEventListener('focus', search);
  inp.addEventListener('blur', () => setTimeout(() => { list.style.display = 'none'; if (!wrap.value) inp.value = ''; }, 150));
  inp.addEventListener('keydown', ev => {
    const divs = $$('div', list);
    if (ev.key === 'ArrowDown') { hl = Math.min(hl + 1, divs.length - 1); } else if (ev.key === 'ArrowUp') { hl = Math.max(hl - 1, 0); } else if (ev.key === 'Enter') { ev.preventDefault(); pick(Math.max(hl, 0)); return; } else return;
    divs.forEach((d, i) => d.classList.toggle('hl', i === hl));
  });
  wrap.append(inp, clear, list);
  return wrap;
}

// ======================================================================
// Forms
// ======================================================================
function buildForm(e, row = {}, opts = {}) {
  const inputs = {};
  const hide = new Set(opts.hide || []);
  const nodes = [];
  for (const f of e.fields) {
    if (f.section) { nodes.push(h('div', { class: 'section-title' }, f.section)); continue; }
    if (hide.has(f.name) || f.computed) continue;
    const isNew = !row.id;
    if (f.readonly && (isNew || row[f.name] == null)) continue;
    let v = row[f.name];
    if (isNew && v == null && f.default !== undefined) v = f.default;
    if (isNew && v == null && f.defaultToday) v = today();
    let inp;
    if (f.readonly) inp = h('div', { class: 'v' }, show(f, row));
    else if (f.type === 'ref') inp = refPicker(f, v, row._labels?.[f.name] || (v != null ? `#${v}` : ''), { filter: f.ref === 'assets' && f.name === 'test_equipment' ? { view: 'test_equipment' } : {} });
    else if (f.type === 'bool') inp = h('input', { type: 'checkbox', checked: !!v });
    else if (f.type === 'select') {
      const options = f.options || S.meta.lookups[f.lookup] || [];
      inp = h('select', {}, h('option', { value: '' }, ''), [...options, ...(v && !options.includes(v) ? [v] : [])].map(o => h('option', { value: o }, o)));
      inp.value = v ?? '';
    } else if (f.type === 'textarea') inp = h('textarea', { rows: f.rows || 4 }, v ?? '');
    else if (f.type === 'datetime') inp = h('input', { type: 'datetime-local', value: v ? new Date(new Date(v).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '' });
    else inp = h('input', { type: { date: 'date', int: 'number', number: 'number', money: 'number', email: 'email' }[f.type] || 'text', step: f.type === 'int' ? '1' : 'any', value: v ?? '' });
    if (!f.readonly) inputs[f.name] = { f, inp };
    const wide = f.type === 'textarea';
    nodes.push(f.type === 'bool'
      ? h('div', { class: 'field' }, h('label', { class: 'check' }, inp, f.label))
      : h('div', { class: 'field' + (wide ? ' wide' : '') }, h('label', { class: f.required ? 'req' : '' }, f.label), inp, f.hint ? h('div', { class: 'hint' }, f.hint) : null));
  }
  const form = h('div', { class: 'form' }, h('div', { class: 'fields' }, nodes));
  form.values = () => {
    const out = {};
    for (const [k, { f, inp }] of Object.entries(inputs)) {
      if (f.type === 'ref') out[k] = inp.value;
      else if (f.type === 'bool') out[k] = inp.checked ? 1 : 0;
      else if (f.type === 'datetime') out[k] = inp.value ? new Date(inp.value).toISOString() : null;
      else out[k] = inp.value === '' ? null : inp.value;
    }
    return out;
  };
  form.inputs = inputs;
  return form;
}

async function viewForm(el, name, id, params = {}) {
  const e = ent(name);
  let row = {};
  let similarOf = null;
  if (id) row = (await api('GET', `/api/e/${name}/${id}`)).row;
  else {
    if (name === 'assets' && params.similar) {
      // "Add similar": copy model, device class, lifecycle and purchase details; the
      // tag, serial number and location-specific fields are left for the user.
      similarOf = (await api('GET', `/api/e/assets/${Number(params.similar)}`)).row;
      for (const k of SIMILAR_FIELDS) if (similarOf[k] != null && similarOf[k] !== '') row[k] = similarOf[k];
      row._labels = { ...similarOf._labels };
    }
    for (const [k, v] of Object.entries(params)) {
      const f = e.fields.find(x => x.name === k);
      if (f) { row[k] = f.type === 'ref' ? Number(v) : v; }
    }
    // Pre-load labels for prefilled refs
    for (const f of e.fields.filter(x => x.type === 'ref' && row[x.name])) {
      const r = await api('GET', `/api/e/${f.ref}/${row[f.name]}`).catch(() => null);
      if (r) (row._labels = row._labels || {})[f.name] = r.row._label;
      // New asset from a known model: show the values the model provides.
      if (r && name === 'assets' && f.name === 'model_id' && !similarOf) {
        const m = r.row;
        row.description = row.description || [m.manufacturer, m.model, m.category ? `(${m.category})` : ''].filter(Boolean).join(' ');
        row.criticality = row.criticality || m.criticality || undefined;
        row.expected_life_years = row.expected_life_years ?? m.expected_life_years ?? undefined;
      }
    }
  }
  const form = buildForm(e, row);
  const save = async () => {
    try {
      const data = form.values();
      const r = id ? await api('PUT', `/api/e/${name}/${id}`, data) : await api('POST', `/api/e/${name}`, data);
      toast(`${e.label} saved`);
      if (name === 'assets' && !id) return afterAssetCreated(r.row);
      go(`#/${name}/${r.row.id}`);
    } catch (ex) { fail(ex); }
  };
  const headActions = [h('button', { class: 'btn', onclick: () => history.back() }, 'Cancel'), h('button', { class: 'btn primary', onclick: save }, 'Save')];
  if (name === 'assets' || name === 'models') {
    headActions.unshift(h('button', { class: 'btn', onclick: () => lookupIntoForm(name, form, row) }, '\u{1F50D} Look up device'));
  }
  const top = [];
  if (similarOf) {
    top.push(h('div', { class: 'banner info' }, h('strong', {}, `Adding another ${similarOf._labels?.model_id || similarOf.description || 'asset'} `),
      `(copied from ${similarOf.asset_tag}). Model, manufacturer, device class and lifecycle details are filled in. Enter the asset tag and serial number, and choose the owning account for this unit.`));
  }
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('h1', {}, id ? `${translateUiText('Edit ')}${translateUiText(e.label)}: ${row._label}` : similarOf ? translateUiText('Add Similar Asset') : `${translateUiText('New ')}${translateUiText(e.label)}`),
      h('div', { class: 'actions' }, headActions)),
    ...top,
    h('div', { class: 'card' }, form),
    h('div', { class: 'actions', style: 'display:flex;gap:.5rem;justify-content:flex-end' }, h('button', { class: 'btn', onclick: () => history.back() }, 'Cancel'), h('button', { class: 'btn primary', onclick: save }, 'Save')));
  if (similarOf) {
    // Draw attention to the per-unit fields: identity and owning account.
    for (const k of ['asset_tag', 'serial_number', 'facility_id', 'department_id']) form.inputs[k]?.inp.closest('.field')?.classList.add('attention');
    setTimeout(() => (form.inputs.asset_tag?.inp)?.focus(), 50);
  }
  if (name === 'work_orders' && !id) {
    // Show warranty/contract coverage as soon as an asset is picked.
    const assetInp = form.inputs.asset_id?.inp;
    const banner = h('div');
    form.prepend(banner);
    const check = async () => {
      banner.replaceChildren();
      if (!assetInp.value) return;
      const r = await api('GET', `/api/e/assets/${assetInp.value}`).catch(() => null);
      if (r) banner.replaceChildren(coverageBanner(r.coverage));
    };
    assetInp?.addEventListener('change', check);
    if (assetInp?.value) check();
  }
}

// ======================================================================
// Add similar asset + PM schedule prompt
// ======================================================================
const SIMILAR_FIELDS = ['model_id', 'description', 'criticality', 'risk_score', 'facility_id', 'department_id', 'owner', 'parent_asset_id',
  'purchase_date', 'install_date', 'purchase_price', 'po_reference', 'warranty_expires', 'contract_id', 'expected_life_years', 'replacement_date',
  'end_of_support', 'is_loaner', 'is_test_equipment', 'network_segment', 'os_version', 'software_version', 'firmware_version', 'cyber_risk', 'patch_status', 'sbom_reference'];

const addMonthsLocal = (d, m) => { const x = new Date(d + 'T12:00:00'); x.setMonth(x.getMonth() + Number(m)); return x.toISOString().slice(0, 10); };

async function afterAssetCreated(asset) {
  const model = asset.model_id ? (await api('GET', `/api/e/models/${asset.model_id}`).catch(() => null))?.row : null;
  const interval = model?.pm_interval_months;
  const pmBox = h('input', { type: 'checkbox', checked: !!interval });
  const due = h('input', { type: 'date', value: interval ? addMonthsLocal(asset.install_date || today(), interval) : '', style: 'width:auto' });
  let procSel = null;
  if (interval) {
    const procs = (await api('GET', '/api/e/procedures?' + qs({ view: 'approved', f_model_id: asset.model_id })).catch(() => ({ rows: [] }))).rows;
    if (procs.length) procSel = h('select', { style: 'width:auto' }, h('option', { value: '' }, '(no procedure)'), procs.map(p => h('option', { value: p.id }, p._label)));
    if (procSel && procs.length) procSel.value = procs[0].id;
  }
  const label = model ? `${model.manufacturer} ${model.model}` : asset.description || 'asset';
  const body = h('div', { class: 'stack' },
    h('div', { class: 'banner ok' }, `Asset ${asset.asset_tag} (${label}) saved.`),
    interval ? h('div', { class: 'card', style: 'margin:0' },
      h('label', { class: 'check', style: 'padding:0' }, pmBox, `Create a PM schedule every ${interval} month(s)`),
      h('div', { class: 'toolbar', style: 'margin:.5rem 0 0 1.6rem' }, h('span', { class: 'small muted' }, 'First due'), due, procSel ? [h('span', { class: 'small muted' }, 'Procedure'), procSel] : null),
      h('div', { class: 'small muted', style: 'margin-left:1.6rem' }, `PM interval from the ${label} model record${model.lookup_source ? ` (${model.lookup_source})` : ''}.`))
      : h('div', { class: 'small muted' }, model ? 'Tip: set a PM interval on the equipment model (or use Device Lookup) to be offered a PM schedule automatically.' : null),
    h('p', {}, model ? `Add another ${label}? The model, manufacturer, device class and purchase details carry over; you enter the tag, serial number and owning account.` : 'Add another similar asset?'));
  const choice = await modal('Asset added', body, [{ label: 'Done', value: 'done' }, { label: '+ Add another similar', cls: 'primary', value: 'similar' }], { sticky: true });
  if (interval && pmBox.checked) {
    await api('POST', '/api/e/pm_schedules', { asset_id: asset.id, interval_months: interval, next_due: due.value || today(), procedure_id: procSel?.value || null, active: 1, program: 'Manufacturer Recommended' })
      .then(() => toast('PM schedule created')).catch(fail);
  }
  if (choice === 'similar') {
    if (location.hash.startsWith(`#/assets/new?similar=${asset.id}`)) route(); else go(`#/assets/new?similar=${asset.id}`);
  } else go(`#/assets/${asset.id}`);
}

// ======================================================================
// Device Lookup (FDA GUDID / classification / recalls + MediCore reference)
// ======================================================================
const LOOKUP_FIELDS = [
  ['manufacturer', 'Manufacturer'], ['model', 'Model / Model Number'], ['common_name', 'Common Name / Brand'], ['description', 'Description'],
  ['category', 'Device Type'], ['risk_class', 'FDA Device Class', ['Class I', 'Class II', 'Class III', 'Unclassified', 'Not classified', 'HDE']],
  ['criticality', 'Criticality', ['Low', 'Medium', 'High', 'Life Support']], ['pm_interval_months', 'Suggested PM Interval (months)', 'number'],
  ['expected_life_years', 'Expected Service Life (years)', 'number'], ['fda_device_name', 'FDA Device Name'], ['fda_product_code', 'FDA Product Code'],
  ['regulation_number', 'FDA Regulation (21 CFR)'], ['medical_specialty', 'Medical Specialty'], ['gmdn_term', 'GMDN Term'], ['udi_di', 'UDI-DI'],
  ['fda_510k', 'FDA 510(k) Clearance(s)'], ['umdns_code', 'ECRI UMDNS Code / Term'], ['life_sustaining', 'Life-Sustaining / Supporting', 'bool'],
];

// mode: 'page' (save to catalog / add asset), 'asset' (pick a model for an asset form),
// 'model' (fill an equipment-model form), 'refresh' (update an existing model).
function deviceLookupPanel({ initial = {}, mode = 'page', model_id = null, onDone }) {
  const writer = ['admin', 'supervisor', 'technician'].includes(S.user.role);
  const modelInp = h('input', { type: 'text', value: initial.model || '', placeholder: 'e.g. 8015, LIFEPAK 15, Force FX' });
  const mfrInp = h('input', { type: 'text', value: initial.manufacturer || '', placeholder: 'optional, e.g. BD, Stryker' });
  const status = h('div');
  const results = h('div');
  const linksHost = h('div');
  const panel = h('div', { class: 'lookup' });

  const field = (k, label, kind, value, basis) => {
    let inp;
    if (Array.isArray(kind)) { inp = h('select', {}, h('option', { value: '' }, ''), kind.map(o => h('option', {}, o))); inp.value = value ?? ''; }
    else if (kind === 'bool') inp = h('input', { type: 'checkbox', checked: !!value });
    else inp = h('input', { type: kind === 'number' ? 'number' : 'text', value: value ?? '', step: 'any' });
    inp.dataset.k = k;
    return kind === 'bool' ? h('div', { class: 'field' }, h('label', { class: 'check' }, inp, label), basis ? h('div', { class: 'hint' }, basis) : null)
      : h('div', { class: 'field' }, h('label', {}, label), inp, basis ? h('div', { class: 'hint' }, `Source: ${basis}`) : null);
  };
  const readFields = host => Object.fromEntries($$('[data-k]', host).map(i => [i.dataset.k, i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.value]));

  function renderLinks(list) {
    linksHost.replaceChildren(h('h3', {}, 'More references'), h('div', { class: 'small muted' }, 'ECRI and AAMI resources require a membership or purchase; OEM manuals are on the manufacturer\'s site.'),
      h('ul', { class: 'linklist' }, (list || []).map(l => h('li', {}, h('a', { href: safeHttpUrl(l.url) ? l.url : '#', target: '_blank', rel: 'noopener' }, l.name, ' ↗')))));
  }

  async function review(c) {
    const host = h('div', { class: 'form' });
    const b = c.basis || {};
    host.append(
      c.warning ? h('div', { class: 'banner warn' }, c.warning) : null,
      c.note ? h('div', { class: 'banner info' }, c.note) : null,
      !c.equipment && c.fda_product_code ? h('div', { class: 'banner info' }, c.implant ? 'FDA lists this as an implant - no equipment maintenance suggested.' : 'This looks like an accessory or consumable rather than maintainable equipment - no PM interval suggested.') : null,
      h('div', { class: 'fields' }, LOOKUP_FIELDS.map(([k, label, kind]) => field(k, label, kind, c[k], b[k]))),
      c.typical_tests ? h('div', { class: 'small', style: 'margin-top:.6rem' }, h('strong', {}, 'Typical PM tests: '), c.typical_tests) : null,
      h('div', { class: 'small muted', style: 'margin-top:.4rem' }, 'Suggested PM interval and service life are typical starting points. Confirm with the OEM service manual and your AEM / risk-based maintenance program.'));
    const recallsHost = h('div');
    const saveModel = async (extra = {}) => api('POST', '/api/device-lookup/apply', { ...readFields(host), lookup_source: c.fda_product_code ? 'FDA GUDID / Product Classification via openFDA' : 'Libre Device Lookup', ...extra });
    const btns = [];
    if (mode === 'page' && writer) {
      btns.push(h('button', { class: 'btn', onclick: async () => {
        const r = await saveModel().catch(fail); if (r) { toast(r.created ? 'Equipment model created' : 'Existing equipment model updated'); go(`#/models/${r.row.id}`); }
      } }, 'Save to equipment models'));
      btns.push(h('button', { class: 'btn primary', onclick: async () => {
        const r = await saveModel().catch(fail); if (r) go(`#/assets/new?model_id=${r.row.id}`);
      } }, 'Save & add asset'));
    }
    if (mode === 'asset') btns.push(h('button', { class: 'btn primary', onclick: async () => { const r = await saveModel().catch(fail); if (r) onDone({ model: r.row }); } }, 'Use for this asset'));
    if (mode === 'model') btns.push(h('button', { class: 'btn primary', onclick: () => onDone({ fields: readFields(host) }) }, 'Fill in the form'));
    if (mode === 'refresh') {
      const over = h('input', { type: 'checkbox' });
      btns.push(h('label', { class: 'check', style: 'padding:0' }, over, 'Overwrite values already on the model'),
        h('button', { class: 'btn primary', onclick: async () => { const r = await saveModel({ model_id, overwrite: over.checked }).catch(fail); if (r) onDone({ model: r.row }); } }, 'Update model'));
    }
    btns.push(h('button', { class: 'btn', onclick: async () => {
      recallsHost.replaceChildren(h('div', { class: 'muted' }, 'Checking FDA recalls…'));
      const f = readFields(host);
      const r = await api('GET', '/api/device-lookup/recalls?' + qs({ model: f.model || c.model, manufacturer: f.manufacturer })).catch(fail);
      if (!r) return;
      if (!r.rows.length) return recallsHost.replaceChildren(h('div', { class: 'banner ok' }, r.message || 'No FDA recalls found that mention this model.'));
      recallsHost.replaceChildren(h('h3', {}, `FDA recalls mentioning ${f.model || c.model}`), h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Recall #', 'Class', 'Initiated', 'Status', 'Reason', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, r.rows.map(x => h('tr', {}, h('td', { class: 'nowrap' }, x.recall_number), h('td', {}, pill(x.classification)), h('td', { class: 'nowrap' }, x.initiated), h('td', {}, x.status),
          h('td', { class: 'small' }, String(x.reason || '').slice(0, 220)),
          h('td', {}, x.already_imported ? h('span', { class: 'pill ok' }, 'In MediCore') : writer ? h('button', { class: 'btn small', onclick: async ev => {
            const m = model_id ? { model_id } : {};
            const ir = await api('POST', '/api/device-lookup/recall', { ...x, ...m, model: f.model || c.model }).catch(fail);
            if (ir) { ev.target.replaceWith(h('a', { class: 'pill ok', href: `#/recalls/${ir.row.id}`, target: '_blank' }, 'Imported')); toast(`Recall ${x.recall_number} imported - use "Find Affected Assets" on it`); }
          } }, 'Import') : null)))))));
    } }, 'Check FDA recalls'));
    results.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'toolbar' }, h('button', { class: 'btn small', onclick: () => search(false) }, '← Back to results'),
      h('strong', {}, `${c.manufacturer || ''} ${c.model || ''}`)), host, h('div', { class: 'toolbar', style: 'margin-top:1rem' }, btns), recallsHost));
    renderLinks(c.links);
  }

  let last = null;
  async function search(refresh) {
    if (!modelInp.value.trim()) return toast('Enter a model or model number', true);
    if (refresh !== false || !last) {
      status.replaceChildren(h('div', { class: 'muted' }, 'Searching your catalog and the FDA device database…'));
      results.replaceChildren();
      try { last = await api('GET', '/api/device-lookup?' + qs({ model: modelInp.value, manufacturer: mfrInp.value, refresh: refresh ? 1 : '' })); } catch (e) { status.replaceChildren(); return fail(e); }
    }
    const r = last;
    status.replaceChildren(r.message ? h('div', { class: `banner ${r.online ? 'info' : 'warn'}` }, r.message) : null,
      r.hidden ? h('div', { class: 'small muted' }, `${r.hidden} result(s) from other manufacturers hidden. Clear the manufacturer to see everything.`) : null,
      r.online ? h('div', { class: 'small muted' }, `Sources: ${r.sources.map(s => `${s.name} (${s.records})`).join(', ')}. Data from openFDA is unvalidated - review before saving.`) : null);
    const local = r.local.length ? h('div', { class: 'card' }, h('h3', {}, 'Already in your equipment catalog'),
      r.local.map(m => h('div', { class: 'lookup-cand' }, h('div', { class: 'main' }, h('strong', {}, `${m.manufacturer} ${m.model}`), m.category ? ` · ${m.category}` : '', m.risk_class ? [' ', pill(m.risk_class)] : null,
        h('div', { class: 'small muted' }, [m.common_name, m.pm_interval_months ? `PM every ${m.pm_interval_months} mo` : null, `${m.asset_count} asset(s)`].filter(Boolean).join(' · '))),
        mode === 'asset' ? h('button', { class: 'btn small primary', onclick: () => onDone({ model: m }) }, 'Use') :
          mode === 'page' ? [h('a', { class: 'btn small', href: `#/models/${m.id}` }, 'Open'), writer ? h('a', { class: 'btn small primary', href: `#/assets/new?model_id=${m.id}` }, 'Add asset') : null] : null))) : null;
    const cands = r.candidates.length ? h('div', { class: 'card' }, h('h3', {}, 'FDA device database matches'),
      r.candidates.map(c => h('div', { class: 'lookup-cand' + (c.equipment ? '' : ' dim') },
        h('div', { class: 'main' },
          h('div', {}, h('strong', {}, `${c.manufacturer} — ${c.model}`), ' ', c.risk_class ? pill(c.risk_class) : null, c.life_sustaining ? [' ', h('span', { class: 'pill bad' }, 'Life-sustaining')] : null,
            !c.equipment ? [' ', h('span', { class: 'pill' }, c.implant ? 'Implant' : 'Accessory / consumable?')] : null, c.warning ? [' ', h('span', { class: 'pill warn' }, 'Verify type')] : null,
            c.source === '510k' ? [' ', h('span', { class: 'pill info', title: 'Found in FDA 510(k) clearances; no UDI records' }, 'Older model · 510(k)')] : null),
          h('div', {}, [c.common_name, c.category].filter(Boolean).join(' · ')),
          h('div', { class: 'small muted' }, [c.gmdn_term ? `GMDN: ${c.gmdn_term}` : null, c.fda_product_code ? `FDA ${c.fda_product_code} ${c.fda_device_name || ''}` : null, c.regulation_number ? `21 CFR ${c.regulation_number}` : null,
            c.source === 'udi' && c.variants > 1 ? `${c.variants} UDI records` : null, c.source === '510k' ? `${c.variants} clearance(s) ${String(c.first_cleared || '').slice(0, 4)}–${String(c.last_cleared || '').slice(0, 4)}` : null].filter(Boolean).join(' · ')),
          c.pm_interval_months ? h('div', { class: 'small' }, `Suggested: PM every ${c.pm_interval_months} months · ${c.expected_life_years}-year life · ${c.criticality} criticality`) : null),
        h('button', { class: 'btn small primary', onclick: () => review(c) }, 'Select')))) : null;
    const manual = h('div', { class: 'card' }, h('h3', {}, 'Not listed?'), h('p', { class: 'small muted' }, 'Enter the details yourself, then save them to your equipment catalog.'),
      h('button', { class: 'btn', onclick: () => review({ manufacturer: mfrInp.value, model: modelInp.value, equipment: true, basis: {}, links: r.links }) }, 'Enter manually'));
    results.replaceChildren(local, cands, manual);
    renderLinks(r.links);
  }

  panel.append(h('div', { class: 'card form' }, h('div', { class: 'lookup-search' },
    h('div', {}, h('label', {}, 'Model or model number'), modelInp), h('div', {}, h('label', {}, 'Manufacturer'), mfrInp),
    h('button', { class: 'btn primary', onclick: () => search() }, 'Look up'),
    h('button', { class: 'btn small', title: 'Ignore cached results and ask the FDA database again', onclick: () => search(true) }, 'Refresh')), status),
  h('div', { class: 'lookup-cols' }, results, h('div', { class: 'card' }, linksHost)));
  [modelInp, mfrInp].forEach(i => i.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); search(); } }));
  renderLinks([]);
  if (initial.model) setTimeout(() => search(), 0);
  setTimeout(() => modelInp.focus(), 50);
  return panel;
}

function viewDeviceLookup(el, params) {
  el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Device Lookup'),
    h('div', { class: 'muted' }, 'Type a model or model number (and optionally the manufacturer). MediCore checks your catalog and the FDA device database (GUDID, product classification, recalls) and suggests device type, FDA class, criticality, PM interval and service life.'))),
  deviceLookupPanel({ initial: { model: params.model || '', manufacturer: params.manufacturer || '' }, mode: 'page' }));
}

// Dialog used from the asset form, model form and model page.
function deviceLookupDialog(initial, mode = 'refresh') {
  let closeFn;
  const done = v => closeFn && closeFn(v);
  const panel = deviceLookupPanel({ initial, mode, model_id: initial.model_id || null, onDone: done });
  return modal('Device Lookup', panel, [{ label: 'Close', value: null }], { wide: true, onOpen: c => { closeFn = c; } });
}

async function lookupIntoForm(name, form, row) {
  const val = k => form.inputs[k]?.inp;
  if (name === 'assets') {
    const pickerText = val('model_id') ? $('input', val('model_id')).value : '';
    const [mf, ...rest] = pickerText.split(' - ');
    const r = await deviceLookupDialog({ model: rest.join(' - ') || pickerText || '', manufacturer: rest.length ? mf : '' }, 'asset');
    if (!r?.model) return;
    const m = r.model;
    const picker = val('model_id');
    picker.value = m.id; $('input', picker).value = m._label || `${m.manufacturer} - ${m.model}`;
    const setIfEmpty = (k, v) => { const i = val(k); if (i && !i.value && v != null && v !== '') i.value = v; };
    setIfEmpty('description', [m.manufacturer, m.model, m.category ? `(${m.category})` : ''].filter(Boolean).join(' '));
    setIfEmpty('criticality', m.criticality);
    setIfEmpty('expected_life_years', m.expected_life_years);
    toast(`Model set to ${m.manufacturer} ${m.model}`);
  } else {
    const r = await deviceLookupDialog({ model: val('model')?.value || row.model || '', manufacturer: val('manufacturer')?.value || row.manufacturer || '' }, 'model');
    if (!r?.fields) return;
    for (const [k, v] of Object.entries(r.fields)) {
      const i = val(k); if (!i || v === '' || v == null) continue;
      if (i.type === 'checkbox') i.checked = !!Number(v); else i.value = v;
    }
    toast('Form filled from lookup - review and Save');
  }
}

function coverageBanner(c) {
  if (!c) return '';
  if (!c.covered) return h('div', { class: 'banner info' }, 'No active warranty or service contract - in-house / billable service.');
  const bits = [];
  if (c.warranty) bits.push(`Under manufacturer warranty until ${c.warranty_expires}.`);
  if (c.contract) bits.push(`Covered by ${c.contract.type || 'service'} contract "${c.contract.name}" with ${c.contract.vendor || 'vendor'}${c.contract.vendor_phone ? ' (' + c.contract.vendor_phone + ')' : ''} until ${c.contract.end_date || 'n/a'}` +
    ` - labor: ${c.contract.covers_labor ? 'yes' : 'no'}, parts: ${c.contract.covers_parts ? 'yes' : 'no'}, PM: ${c.contract.covers_pm ? 'yes' : 'no'}${c.contract.response_hours ? `, response ${c.contract.response_hours}h` : ''}.`);
  return h('div', { class: 'banner warn' }, h('strong', {}, 'Coverage check: '), bits.join(' '), ' Contact the vendor before authorizing billable work.');
}

// ======================================================================
// Detail view
// ======================================================================
async function viewDetail(el, name, id) {
  const e = ent(name);
  const res = await api('GET', `/api/e/${name}/${id}`);
  const row = res.row;
  const reload = () => route();
  const actions = [];
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);
  const extraTop = [];
  if (res.coverage && (name === 'work_orders' || name === 'assets')) extraTop.push(coverageBanner(res.coverage));

  // ---- entity-specific actions ----
  if (name === 'work_orders') woActions(row, actions, extraTop, reload);
  if (name === 'assets') {
    if (row.status === 'Out of Service') {
      const st = await api('GET', `/api/assets/${id}/stop-status`).catch(() => ({ open: null }));
      const o = st.open;
      extraTop.push(h('div', { class: 'banner bad' },
        translateUiText('This equipment is STOPPED (Out of Service).'), o ? h('div', { class: 'small' }, `${translateUiText('Reason for stopping (write it by hand)')}: ${o.reason}`) : null,
        o ? h('div', { class: 'small muted' }, `${o.stopped_at || ''} ${o.stopped_by ? '· ' + o.stopped_by : ''}`) : null,
        o && o.work_order_id ? h('div', { class: 'small' }, h('a', { href: `#/work_orders/${o.work_order_id}` }, translateUiText('Open the linked work order'))) : null));
    }
    if (row.utl_since) extraTop.push(h('div', { class: 'banner bad' }, `UNABLE TO LOCATE since ${row.utl_since}. Scanning it in an inventory or completing work on it marks it located.`));
    const fl = await api('GET', `/api/assets/${id}/flags`).catch(() => ({ flags: [] }));
    const shown = fl.flags.filter(f => f.level !== 'info' && f.code !== 'utl');
    if (shown.length) extraTop.push(h('div', { class: 'flagchips' }, shown.map(f => h(f.link ? 'a' : 'span', { class: `flagchip ${f.level}`, href: f.link || null }, f.text))));
    if (e.canWrite) {
      actions.push(row.utl_since
        ? h('button', { class: 'btn', onclick: async () => {
          const r = await promptBox('Mark asset located', [{ name: 'notes', label: 'Where was it found?' }]); if (!r) return;
          await api('POST', `/api/assets/${id}/located`, r).then(() => { toast('Marked located'); reload(); }).catch(fail);
        } }, 'Mark Located')
        : h('button', { class: 'btn', onclick: async () => {
          const r = await promptBox('Mark Unable To Locate', [{ name: 'notes', label: 'Where did you search?', type: 'textarea', required: true }]); if (!r) return;
          await api('POST', `/api/assets/${id}/utl`, r).then(() => { toast('Marked Unable To Locate'); reload(); }).catch(fail);
        } }, 'Unable To Locate'));
    }
    if (row.is_test_equipment && (!row.cal_due_date || row.cal_due_date < today())) extraTop.push(h('div', { class: 'banner bad' }, 'Test equipment calibration is overdue - do not use for testing.'));
    actions.push(h('a', { class: 'btn primary', href: `#/work_orders/new?asset_id=${row.id}` }, '+ Work Order'),
      h('a', { class: 'btn', href: `#/pm_schedules/new?asset_id=${row.id}` }, '+ PM Schedule'),
      h('a', { class: 'btn', href: `#/labels?ids=${row.id}` }, 'Print Label'));
    if (e.canWrite && row.status !== 'Out of Service') {
      actions.push(h('button', { class: 'btn danger keep', onclick: async () => {
        const r = await promptBox('Stop device', [
          { name: 'reason', label: 'Reason for stopping (write it by hand)', type: 'textarea', required: true },
          { name: 'create_work_order', label: 'Also open a corrective work order with this reason', type: 'checkbox' }]); if (!r) return;
        await api('POST', `/api/assets/${id}/stop`, r).then(res => {
          toast(res.work_order_id ? 'Device stopped and work order opened' : 'Device stopped');
          if (res.work_order_id) go(`#/work_orders/${res.work_order_id}`); else reload();
        }).catch(fail);
      } }, 'Stop device'));
    }
    if (e.canWrite && row.status === 'Out of Service') {
      actions.push(h('button', { class: 'btn primary', onclick: async () => {
        const r = await promptBox('Restore to service', [{ name: 'note', label: 'Verification before return to service (required): tests, calibration, who checked', type: 'textarea' }]); if (!r) return;
        await api('POST', `/api/assets/${id}/restore`, r).then(() => { toast('Device restored to service'); reload(); }).catch(fail);
      } }, 'Restore to service'));
    }
    if (e.canWrite) actions.push(h('a', { class: 'btn', href: `#/assets/new?similar=${row.id}` }, '+ Add Similar'));
  }
  if (name === 'procedures') {
    if (row.status === 'Draft' && isMgr) actions.push(h('button', { class: 'btn primary', onclick: () => procAct(id, 'approve', 'Approve this procedure? It will be locked, and any previously approved version will be retired.') }, 'Approve'));
    if (row.status !== 'Draft' && e.canWrite) actions.push(h('button', { class: 'btn', onclick: () => procAct(id, 'revise', 'Create a new draft revision of this procedure?') }, 'New Revision'));
    if (row.status === 'Approved' && isMgr) actions.push(h('button', { class: 'btn danger', onclick: () => procAct(id, 'retire', 'Retire this procedure? It can no longer be used for new tests.') }, 'Retire'));
    if (row.status !== 'Draft') extraTop.push(h('div', { class: 'banner info' }, `Version ${row.version} is ${row.status.toLowerCase()} and locked${row.approved_by ? ` (approved by ${row.approved_by}, ${dt(row.approved_at)})` : ''}. Use New Revision to make changes.`));
  }
  if (name === 'recalls' && e.canWrite) {
    actions.push(h('button', { class: 'btn primary', onclick: async () => {
      const r = await api('POST', `/api/recalls/${id}/match`, {}).catch(fail);
      if (r) { toast(`Scanned ${r.scanned} assets across ${r.models} model(s); ${r.added} newly flagged as affected.`); reload(); }
    } }, 'Find Affected Assets'), h('button', { class: 'btn', onclick: async () => {
      if (!await confirmBox('Generate work orders', 'Create a Recall / FCA work order for every affected asset that does not have one yet?')) return;
      const r = await api('POST', `/api/recalls/${id}/workorders`, {}).catch(fail);
      if (r) { toast(`${r.created.length} work order(s) created`); reload(); }
    } }, 'Generate Work Orders'));
  }
  if (name === 'service_requests' && !row.work_order_id && e.canWrite) {
    actions.push(h('button', { class: 'btn primary', onclick: async () => {
      const r = await api('POST', `/api/requests/${id}/convert`, {}).catch(fail);
      if (r) { toast(`Work order ${r.row.wo_number} created`); go(`#/work_orders/${r.row.id}`); }
    } }, 'Convert to Work Order'));
  }
  if (name === 'parts' && e.canWrite) {
    actions.push(h('button', { class: 'btn primary', onclick: async () => {
      const r = await promptBox('Stock transaction', [
        { name: 'type', label: 'Type', type: 'select', options: ['Receive', 'Adjust', 'Return', 'Count'], hint: 'Count sets the on-hand quantity to the number entered.' },
        { name: 'quantity', label: 'Quantity (negative to remove for Adjust)', type: 'number', required: true },
        { name: 'unit_cost', label: 'Unit cost (Receive only, optional)', type: 'number' }, { name: 'note', label: 'Note' }]);
      if (!r) return;
      if (r.unit_cost === '') delete r.unit_cost;
      await api('POST', `/api/parts/${id}/stock`, r).then(() => { toast('Stock updated'); reload(); }).catch(fail);
    } }, 'Receive / Adjust Stock'));
  }
  if (name === 'purchase_orders') {
    const ap = await api('GET', `/api/po/${id}/approval`).catch(() => null);
    if (ap?.required && ap.approved) extraTop.push(h('div', { class: 'banner ok' }, `Approved for ${money(ap.approved_total)}: ${ap.signature} (${dt(ap.approved_at)}).`));
    else if (ap?.required) {
      extraTop.push(h('div', { class: 'banner warn' }, h('strong', {}, 'Supervisor approval required. '),
        `This PO totals ${money(ap.total)}, at or above the ${money(ap.limit)} approval limit${ap.voided ? `; it was approved for ${money(ap.approved_total)} but the total has since increased` : ''}. It cannot be ordered or received until a supervisor signs.`));
      if (isMgr && row.status !== 'Cancelled') actions.push(h('button', { class: 'btn primary', onclick: async () => {
        const r = await signature(`Approve ${row.po_number} for ${money(ap.total)}`); if (!r) return;
        await api('POST', `/api/po/${id}/approve`, { password: r.password }).then(() => { toast('PO approved'); reload(); }).catch(fail);
      } }, '\u270D Approve PO'));
    }
  }
  if (name === 'purchase_orders' && e.canWrite && row.status !== 'Received') {
    actions.push(h('button', { class: 'btn primary', onclick: async () => {
      if (!await confirmBox('Receive PO', 'Receive all remaining quantities on this PO into stock?')) return;
      await api('POST', `/api/po/${id}/receive`, {}).then(() => { toast('Received into stock'); reload(); }).catch(fail);
    } }, 'Receive All'));
  }
  if (name === 'pm_schedules' && isMgr) {
    actions.push(h('button', { class: 'btn', onclick: async () => {
      const r = await promptBox('Approve PM deferral / exception', [{ name: 'until', label: 'Defer until', type: 'date', required: true }, { name: 'reason', label: 'Reason / risk justification', type: 'textarea', required: true }]);
      if (!r) return;
      await api('POST', `/api/pm/${id}/defer`, r).then(() => { toast('Deferral approved'); reload(); }).catch(fail);
    } }, 'Approve Deferral'));
  }
  if (name === 'models' && e.canWrite) {
    actions.push(h('button', { class: 'btn', onclick: async () => {
      const saved = await deviceLookupDialog({ model: row.model, manufacturer: row.manufacturer, model_id: row.id });
      if (saved) { toast('Model updated from lookup'); reload(); }
    } }, '\u{1F50D} Look Up / Refresh'));
  }
  if (name === 'models' && isMgr) {
    actions.push(h('button', { class: 'btn', onclick: async () => {
      const procs = await api('GET', `/api/e/procedures?` + qs({ view: 'approved', f_model_id: id }));
      const r = await promptBox('Create PM schedules for all assets of this model', [
        { name: 'procedure_id', label: 'Procedure', type: 'select', options: [{ value: '', label: '(none)' }, ...procs.rows.map(p => ({ value: p.id, label: p._label }))] },
        { name: 'interval_months', label: 'Interval (months)', type: 'number', value: row.pm_interval_months ?? '' },
        { name: 'next_due', label: 'First due date', type: 'date', value: today() },
        { name: 'program', label: 'Program', type: 'select', options: ['Manufacturer Recommended', 'AEM (Alternative Equipment Maintenance)', 'Risk-Based', 'Regulatory', 'Supplemental'] }]);
      if (!r) return;
      const out = await api('POST', '/api/pm/bulk', { ...r, model_id: id }).catch(fail);
      if (out) toast(`${out.created.length} PM schedule(s) created`);
    } }, 'Bulk PM Schedules'));
  }
  if (name === 'users' && S.user.role === 'admin') {
    actions.push(h('button', { class: 'btn', onclick: async () => {
      const r = await promptBox(`Set password for ${row.full_name}`, [{ name: 'password', label: 'New password', type: 'password', required: true, hint: 'The user will be asked to change it at next sign-in.' }]);
      if (!r) return;
      await api('POST', `/api/users/${id}/password`, r).then(() => toast('Password set')).catch(fail);
    } }, 'Set Password'));
  }
  if (name === 'test_runs') actions.push(h('a', { class: 'btn primary', href: `#/run/${id}` }, row.status === 'In Progress' ? 'Continue Test' : 'View Results'));

  if (e.canWrite && !(name === 'work_orders' && row.status === 'Closed') && !(name === 'procedures' && row.status !== 'Draft')) actions.push(h('a', { class: 'btn keep', href: `#/${name}/${id}/edit` }, 'Edit'));
  actions.push(h('button', { class: 'btn', onclick: () => window.print() }, 'Print'));
  if (e.canDelete) actions.push(h('button', { class: 'btn danger', onclick: async () => {
    if (!await confirmBox(`Delete ${e.label}`, `Delete ${row._label}? This is recorded in the audit trail and cannot be undone.`, 'Delete', 'danger')) return;
    await api('DELETE', `/api/e/${name}/${id}`).then(() => { toast('Deleted'); go(`#/list/${name}`); }).catch(fail);
  } }, 'Delete'));

  // ---- fields ----
  const nodes = [];
  let pendingSection = null;
  for (const f of e.fields) {
    if (f.section) { pendingSection = f.section; continue; }
    const v = row[f.name];
    if (v == null || v === '') continue;
    if (pendingSection) { nodes.push(h('div', { class: 'section-title' }, pendingSection)); pendingSection = null; }
    nodes.push(h('div', { class: 'field' + (f.type === 'textarea' ? ' wide' : '') }, h('div', { class: 'k' }, f.label), h('div', { class: 'v' }, show(f, row))));
  }
  nodes.push(h('div', { class: 'field wide muted small' }, `${translateUiText('Created')} ${dt(row.created_at)} ${translateUiText('by')} ${row.created_by || '?'} · ${translateUiText('Updated')} ${dt(row.updated_at)} ${translateUiText('by')} ${row.updated_by || '?'}`));

  // ---- tabs: children, attachments, history ----
  const tabs = [];
  for (const c of e.children) {
    const ce = ent(c.entity); if (!ce) continue;
    tabs.push({ title: c.title || ce.plural, render: host => childList(host, c, ce, row, reload) });
  }
  if (name === 'work_orders') tabs.unshift({ title: 'Testing', render: host => woTesting(host, row, reload) });
  if (name === 'assets') tabs.push({ title: 'Network', render: host => { host.replaceChildren(h('p', { class: 'muted' }, 'Network and cybersecurity fields are shown in the details above. See the Cybersecurity report for the full networked-device inventory.'), h('a', { class: 'btn', href: '#/reports/cybersecurity' }, 'Open report')); } });
  tabs.push({ title: 'Attachments', render: host => attachments(host, name, id, e.canWrite || name === 'service_requests') });
  tabs.push({ title: 'History', render: host => historyTab(host, name, id) });
  const tabHost = h('div');
  const tabBar = h('div', { class: 'tabs' });
  const select = i => { $$('button', tabBar).forEach((b, j) => b.classList.toggle('active', i === j)); tabHost.replaceChildren(h('div', { class: 'muted' }, 'Loading…')); tabs[i].render(tabHost); };
  tabs.forEach((t, i) => tabBar.append(h('button', { class: i >= 5 ? 'tab-extra' : '', onclick: () => select(i) }, t.title)));
  if (tabs.length > 6) {
    const moreTab = h('button', { class: 'tab-more', onclick: () => { tabBar.classList.toggle('expanded'); moreTab.textContent = translateUiText(tabBar.classList.contains('expanded') ? 'Fewer' : 'More'); } }, 'More');
    tabBar.append(moreTab);
  }

  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'muted small' }, h('a', { href: `#/list/${name}` }, e.plural)),
      h('h1', {}, row._label, ' ', row.status ? pill(row.status) : '')), h('div', { class: 'actions' }, ...actionBar(actions))),
    ...extraTop, h('div', { class: 'card' }, h('div', { class: 'fields' }, nodes)), tabBar, tabHost);
  select(0);

  async function procAct(pid, action, text) {
    if (!await confirmBox('Procedure', text)) return;
    const r = await api('POST', `/api/procedures/${pid}/${action}`, {}).catch(fail);
    if (r) { toast('Done'); go(`#/procedures/${r.row.id}`); if (r.row.id === pid) reload(); }
  }
}

async function childList(host, c, ce, parent, reload) {
  const filter = { [`f_${c.fk}`]: parent.id, limit: 500 };
  if (c.orderBy) { filter.sort = c.orderBy; filter.dir = 'asc'; }
  const r = await api('GET', `/api/e/${c.entity}?` + qs(filter));
  const inline = ['wo_labor', 'wo_parts', 'procedure_steps', 'po_lines', 'recall_assets', 'certifications'].includes(c.entity);
  const cols = listColumns(ce).filter(f => f.name !== c.fk);
  const add = ce.canWrite ? h('button', { class: 'btn small primary', onclick: () => inline ? childModal(ce, { [c.fk]: parent.id }, c.fk, reload) : go(`#/${c.entity}/new?${c.fk}=${parent.id}`) }, `+ Add ${ce.label}`) : null;
  const rowActions = inline && (ce.canWrite || ce.canDelete) ? row => [
    ce.canWrite ? h('button', { class: 'btn small', onclick: () => childModal(ce, row, c.fk, reload) }, 'Edit') : null, ' ',
    ce.canDelete ? h('button', { class: 'btn small danger', onclick: async () => {
      if (!await confirmBox('Remove', `Remove this ${ce.label.toLowerCase()}?`, 'Remove', 'danger')) return;
      await api('DELETE', `/api/e/${c.entity}/${row.id}`).then(reload).catch(fail);
    } }, '×') : null] : null;
  host.replaceChildren(h('div', { class: 'toolbar' }, add, h('span', { class: 'muted small' }, `${r.total} record(s)`)),
    renderTable(ce, r.rows, { columns: cols, rowActions, onRow: inline ? (row => ce.canWrite && childModal(ce, row, c.fk, reload)) : null }));
}

async function childModal(ce, row, fk, reload) {
  if (row.id) row = (await api('GET', `/api/e/${ce.name}/${row.id}`)).row;
  if (!row.id && ce.name === 'procedure_steps') {
    const r = await api('GET', `/api/e/procedure_steps?` + qs({ f_procedure_id: row.procedure_id, sort: 'seq', dir: 'desc', limit: 1 }));
    row.seq = (r.rows[0]?.seq || 0) + 1;
  }
  const form = buildForm(ce, row, { hide: [fk] });
  await modal(`${row.id ? 'Edit' : 'Add'} ${ce.label}`, form, [{ label: 'Cancel' }, { label: 'Save', cls: 'primary', action: async () => {
    const data = { ...form.values(), [fk]: row[fk] };
    if (row.id) await api('PUT', `/api/e/${ce.name}/${row.id}`, data); else await api('POST', `/api/e/${ce.name}`, data);
    toast('Saved');
  } }], { wide: true });
  reload();
}

async function attachments(host, name, id, canWrite) {
  const r = await api('GET', `/api/files?` + qs({ entity: name, id }));
  const file = h('input', { type: 'file', multiple: true, accept: 'image/*,application/pdf,video/*,.doc,.docx,.xls,.xlsx,.csv,.txt,.zip' });
  const upload = async () => {
    for (const f of file.files) {
      await api('POST', `/api/files?` + qs({ entity: name, id, name: f.name }), f, { raw: true, type: f.type || 'application/octet-stream' }).catch(fail);
    }
    toast('Uploaded'); attachments(host, name, id, canWrite);
  };
  file.addEventListener('change', upload);
  host.replaceChildren(
    canWrite ? h('div', { class: 'toolbar' }, h('label', { class: 'btn small primary' }, '+ Upload photo / file', h('span', { style: 'display:none' }, file)), h('span', { class: 'muted small' }, 'Photos, PDFs, certificates, service reports. On phones this opens the camera.')) : null,
    r.rows.length ? h('div', { class: 'table-wrap' }, h('table', {}, h('tbody', {}, r.rows.map(a => h('tr', {},
      h('td', {}, a.mime.startsWith('image/') ? h('a', { href: `/api/files/${a.id}`, target: '_blank' }, h('img', { src: `/api/files/${a.id}`, alt: a.filename, style: 'max-height:60px;max-width:90px;border-radius:4px' })) : ''),
      h('td', {}, h('a', { href: `/api/files/${a.id}`, target: '_blank' }, a.filename)), h('td', { class: 'muted' }, `${Math.ceil(a.size / 1024)} KB`),
      h('td', { class: 'muted' }, `${a.uploaded_by} · ${dt(a.created_at)}`),
      h('td', {}, canWrite ? h('button', { class: 'btn small danger', onclick: async () => {
        if (!await confirmBox('Remove attachment', `Remove ${a.filename}?`, 'Remove', 'danger')) return;
        await api('DELETE', `/api/files/${a.id}`).then(() => attachments(host, name, id, canWrite)).catch(fail);
      } }, '×') : null)))))) : h('p', { class: 'muted' }, 'No attachments.'));
}

async function historyTab(host, name, id) {
  const r = await api('GET', `/api/audit?` + qs({ entity: name, entity_id: id }));
  host.replaceChildren(r.rows.length ? auditTable(r.rows) : h('p', { class: 'muted' }, 'No history.'));
}

function auditTable(rows) {
  const fmtChanges = c => {
    if (!c) return '';
    try {
      const o = JSON.parse(c);
      return Object.entries(o).map(([k, v]) => Array.isArray(v) && v.length === 2 ? `${k}: ${v[0] ?? '∅'} → ${v[1] ?? '∅'}` : `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n');
    } catch { return c; }
  };
  return h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['When', 'User', 'Action', 'Record', 'Details'].map(x => h('th', {}, x)))),
    h('tbody', {}, rows.map(a => h('tr', {}, h('td', { class: 'nowrap' }, dt(a.ts)), h('td', {}, a.user_name), h('td', {}, h('span', { class: 'pill' + (a.action === 'e-signature' ? ' ok' : a.action === 'delete' ? ' bad' : '') }, a.action)),
      h('td', {}, a.entity && a.entity_id ? h('a', { href: `#/${a.entity}/${a.entity_id}` }, `${a.entity} #${a.entity_id}`) : a.entity || ''),
      h('td', {}, h('div', {}, a.summary || ''), h('div', { class: 'pre small muted' }, fmtChanges(a.changes))))))));
}

// ======================================================================
// Work order workflow
// ======================================================================
function woActions(row, actions, extraTop, reload) {
  const id = row.id;
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);
  const writer = ['admin', 'supervisor', 'technician'].includes(S.user.role);
  const act = async (action, body = {}) => {
    const r = await api('POST', `/api/wo/${id}/${action}`, body).catch(fail);
    if (r) { toast(`${r.row.wo_number}: ${r.row.status}`); if (r.row.id !== id) go(`#/work_orders/${r.row.id}`); else reload(); }
  };
  if (!writer) return;
  const open = !['Completed', 'Closed', 'Cancelled'].includes(row.status);
  if (open && row.status !== 'In Progress') actions.push(h('button', { class: 'btn primary', onclick: () => act('start') }, 'Start Work'));
  if (open) actions.push(h('button', { class: 'btn primary', onclick: async () => {
    const r = await signature('Complete work order & sign', [
      { name: 'work_performed', label: 'Work performed', type: 'textarea', value: row.work_performed || '', required: true },
      { name: 'return_to_service', label: 'Return to service verified? (yes/no)', type: 'select', options: ['yes', 'no'] }]);
    if (r) act('complete', { ...r, return_to_service: r.return_to_service === 'yes' });
  } }, 'Complete & Sign'));
  if (row.status === 'Completed' && isMgr) actions.push(h('button', { class: 'btn primary', onclick: async () => {
    const r = await signature('Supervisor review & sign-off'); if (r) act('supervisor_sign', r);
  } }, 'Supervisor Sign-off'));
  if (['Completed', 'Closed', 'Cancelled'].includes(row.status) && isMgr) actions.push(h('button', { class: 'btn', onclick: async () => {
    const r = await promptBox('Reopen work order', [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }]); if (r) act('reopen', r);
  } }, 'Reopen'));
  if (open) actions.push(h('button', { class: 'btn', onclick: async () => {
    const r = await promptBox('Cancel work order', [{ name: 'reason', label: 'Reason', type: 'textarea', required: true }]); if (r) act('cancel', r);
  } }, 'Cancel WO'));
  actions.push(h('button', { class: 'btn', onclick: async () => {
    const r = await promptBox('Create follow-up corrective work order', [{ name: 'problem', label: 'Problem', type: 'textarea', required: true }, { name: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Normal', 'High', 'Urgent', 'Emergency'], value: 'High' }]);
    if (r) act('followup', r);
  } }, 'Follow-up WO'));
  if (row.unable_to_locate) {
    extraTop.push(h('div', { class: 'banner bad' }, `UNABLE TO LOCATE - reported ${dt(row.utl_reported_at)}. This work order is on hold until the asset is found (an inventory scan releases it automatically).`));
    actions.push(h('button', { class: 'btn primary', onclick: async () => {
      const r = await promptBox('Asset located', [{ name: 'notes', label: 'Where was it found?' }]); if (r) act('located', r);
    } }, 'Asset Located'));
  } else if (open && row.asset_id) {
    actions.push(h('button', { class: 'btn danger', onclick: async () => {
      const r = await promptBox('Unable To Locate', [{ name: 'notes', label: 'Where did you search? (recorded for the department and Clinical Engineering metrics)', type: 'textarea', required: true }]);
      if (r) act('utl', r);
    } }, 'Unable To Locate'));
  }
  if (row.tech_signature) extraTop.push(h('div', { class: 'banner ok' }, `✔ Technician: ${row.tech_signature} · ${dt(row.tech_signed_at)}`, row.supervisor_signature ? h('div', {}, `✔ Supervisor: ${row.supervisor_signature} · ${dt(row.supervisor_signed_at)}`) : ''));
  if (row.due_date && row.due_date < today() && open) extraTop.push(h('div', { class: 'banner bad' }, `Overdue - was due ${row.due_date}.`));
}

async function woTesting(host, wo, reload) {
  const runs = await api('GET', `/api/e/test_runs?` + qs({ f_work_order_id: wo.id }));
  const canStart = ['admin', 'supervisor', 'technician'].includes(S.user.role) && !['Closed', 'Cancelled'].includes(wo.status);
  const start = async () => {
    let model = null;
    if (wo.asset_id) model = (await api('GET', `/api/e/assets/${wo.asset_id}`)).row.model_id;
    let procs = (await api('GET', '/api/e/procedures?' + qs({ view: 'approved', limit: 200 }))).rows;
    procs.sort((a, b) => (b.model_id === model) - (a.model_id === model));
    const te = (await api('GET', '/api/e/assets?' + qs({ view: 'test_equipment', limit: 200 }))).rows;
    if (!procs.length) return toast('No approved procedures exist yet. Create and approve one under Maintenance > Procedures.', true);
    const procSel = h('select', {}, procs.map(p => h('option', { value: p.id }, `${p._label}${p.model_id === model ? '  (matches model)' : ''}`)));
    const checks = te.map(t => {
      const bad = !t.cal_due_date || t.cal_due_date < today();
      const cb = h('input', { type: 'checkbox', value: t.id });
      return { cb, bad, node: h('label', { class: 'check', style: 'padding-top:.3rem' }, cb, `${t._label} — cal due ${t.cal_due_date || 'unknown'}`, bad ? h('span', { class: 'pill bad' }, 'OVERDUE') : '') };
    });
    const override = h('input', { type: 'checkbox' });
    const body = h('div', { class: 'form stack' }, h('div', {}, h('label', {}, 'Procedure (approved versions only)'), procSel),
      h('div', {}, h('label', {}, 'Test equipment used'), checks.length ? checks.map(c => c.node) : h('div', { class: 'muted' }, 'No test equipment registered (mark assets as test equipment).')),
      ['admin', 'supervisor'].includes(S.user.role) ? h('label', { class: 'check' }, override, 'Supervisor override: allow test equipment with overdue calibration') : null);
    const r = await modal('Start test record', body, [{ label: 'Cancel' }, { label: 'Start', cls: 'primary', action: async () => api('POST', '/api/runs', {
      work_order_id: wo.id, procedure_id: Number(procSel.value), test_equipment_ids: checks.filter(c => c.cb.checked).map(c => Number(c.cb.value)), override_cal: override.checked,
    }) }]);
    if (r) go(`#/run/${r.run.id}`);
  };
  host.replaceChildren(h('div', { class: 'toolbar' }, canStart ? h('button', { class: 'btn small primary', onclick: start }, '+ Start Test / Checklist') : null,
    h('span', { class: 'muted small' }, 'Guided procedures with automatic pass/fail against approved limits.')),
  renderTable(ent('test_runs'), runs.rows, { onRow: r => go(`#/run/${r.id}`) }));
}

// ======================================================================
// Test runner (guided procedure)
// ======================================================================
async function viewRun(el, id) {
  let data = await api('GET', `/api/runs/${id}`);
  const pending = {};
  let saving = Promise.resolve();
  const save = debounce(() => {
    saving = saving.then(async () => {
      const entries = Object.values(pending); for (const k in pending) delete pending[k];
      if (!entries.length) return;
      try { data = await api('PUT', `/api/runs/${id}/results`, { results: entries }); render(); } catch (e) { fail(e); }
    });
  }, 500);
  const render = () => {
    // Re-rendering replaces inputs, so remember focus and caret and overlay unsaved typing.
    const active = document.activeElement?.dataset?.k;
    const caret = active ? document.activeElement.selectionStart : null;
    const { run } = data;
    const results = data.results.map(r => (pending[r.id] ? { ...r, ...pending[r.id] } : r));
    const editable = run.status === 'In Progress';
    const failed = new Set(results.filter(r => r.result === 'Fail').map(r => r.seq));
    const set = (r, patch) => { pending[r.id] = { id: r.id, value: r.value, note: r.note, as_found: r.as_found, ...pending[r.id], ...patch }; save(); };
    const steps = results.map(r => {
      const hidden = r.only_if_step != null && !failed.has(r.only_if_step);
      if (hidden) return null;
      const lim = r.step_type === 'Measurement' ? [r.lower_limit != null ? `≥ ${r.lower_limit}` : '', r.upper_limit != null ? `≤ ${r.upper_limit}` : ''].filter(Boolean).join('  ') + (r.unit ? ` ${r.unit}` : '') : '';
      let input;
      if (!editable) input = h('div', {}, r.value ?? '', r.unit && r.value ? ` ${r.unit}` : '', r.as_found ? h('div', { class: 'small muted' }, `As found: ${r.as_found}`) : '');
      else if (r.step_type === 'Pass/Fail') input = h('div', { class: 'seg' }, [['Pass', 'p'], ['Fail', 'f'], ['N/A', 'n']].map(([v, c]) => h('button', { class: `${c} ${r.value === v ? 'on' : ''}`, onclick: () => { set(r, { value: v, result: v }); render(); } }, v)));
      else if (r.step_type === 'Instruction') input = h('label', { class: 'check', style: 'padding:0' }, h('input', { type: 'checkbox', checked: !!r.value, onchange: ev => set(r, { value: ev.target.checked ? 'Done' : '' }) }), 'Done');
      else if (r.step_type === 'Measurement') {
        const asFound = h('input', { type: 'text', inputmode: 'decimal', 'data-k': `${r.id}:as_found`, placeholder: 'As found (optional)', value: r.as_found ?? '', oninput: ev => set(r, { as_found: ev.target.value }) });
        input = h('div', { class: 'stack' }, h('input', { type: 'text', inputmode: 'decimal', 'data-k': `${r.id}:value`, placeholder: r.unit ? `Value (${r.unit})` : 'Value', value: r.value ?? '', oninput: ev => set(r, { value: ev.target.value }) }), asFound);
      } else input = h('textarea', { rows: 2, 'data-k': `${r.id}:value`, oninput: ev => set(r, { value: ev.target.value }) }, r.value ?? '');
      return h('div', { class: `step ${r.result === 'Fail' ? 'fail' : r.result === 'Pass' ? 'pass' : ''} ${r.only_if_step != null ? 'cond' : ''}` },
        h('div', { class: 'n' }, r.seq),
        h('div', {}, h('div', {}, r.prompt, r.required ? '' : h('span', { class: 'muted small' }, ' (optional)')),
          r.only_if_step != null ? h('div', { class: 'small', style: 'color:var(--warn)' }, `Shown because step ${r.only_if_step} failed`) : null,
          lim ? h('div', { class: 'lim' }, `Limits: ${lim}${r.nominal != null ? ` · nominal ${r.nominal}` : ''}`) : null,
          safeHttpUrl(r.media_url) ? h('a', { class: 'small', href: r.media_url, target: '_blank', rel: 'noopener' }, 'Reference / image') : null,
          r.error_pct != null ? h('div', { class: 'lim' }, `Error: ${r.error_pct}%`) : null,
          editable ? h('input', { type: 'text', 'data-k': `${r.id}:note`, placeholder: 'Note', value: r.note ?? '', style: 'margin-top:.35rem', oninput: ev => set(r, { note: ev.target.value }) }) : (r.note ? h('div', { class: 'small muted' }, r.note) : null)),
        input, h('div', {}, pill(r.result)));
    }).filter(Boolean);
    const done = results.filter(r => r.result).length;
    el.replaceChildren(
      h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'muted small' }, h('a', { href: `#/work_orders/${run.work_order_id}` }, run._labels.work_order_id || 'Work order')),
        h('h1', {}, `Test Record ${run.run_number} `, pill(run.status === 'Completed' ? run.result : run.status)),
        h('div', { class: 'muted' }, `${run._labels.procedure_id || ''} · Asset ${run._labels.asset_id || ''} · ${run._labels.technician_id || ''}`)),
      h('div', { class: 'actions' },
        editable ? h('button', { class: 'btn primary', onclick: async () => {
          await new Promise(r => setTimeout(r, 600)); await saving;
          const s = await signature('Complete & sign test record');
          if (!s) return;
          const r = await api('POST', `/api/runs/${id}/complete`, s).catch(fail);
          if (!r) return;
          data = r; render();
          if (r.followup) toast(`Test FAILED - corrective work order ${r.followup.wo_number} created and asset marked out of service.`, true);
          else toast('Test record completed: PASS');
        } }, 'Complete & Sign') : null,
        editable ? h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox('Discard test record', 'Discard this in-progress test record and all entered values?', 'Discard', 'danger')) return;
          await api('DELETE', `/api/runs/${id}`).then(() => go(`#/work_orders/${run.work_order_id}`)).catch(fail);
        } }, 'Discard') : null,
        h('button', { class: 'btn', onclick: () => window.print() }, 'Print / PDF'))),
      h('div', { class: 'print-only' }, h('h2', {}, S.meta.org_name)),
      h('div', { class: 'card' }, h('div', { class: 'fields' },
        [['Work order', run._labels.work_order_id], ['Asset', run._labels.asset_id], ['Procedure', run._labels.procedure_id],
          ['Technician', run._labels.technician_id], ['Started', dt(run.started_at)], ['Completed', dt(run.completed_at)], ['Progress', `${done} of ${results.length} steps recorded`]]
          .map(([k, v]) => h('div', { class: 'field' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, v || ''))),
        h('div', { class: 'field wide' }, h('div', { class: 'k' }, 'Test equipment'), h('div', { class: 'v pre' }, run.test_equipment || 'None recorded')),
        run.signature ? h('div', { class: 'field wide' }, h('div', { class: 'k' }, 'Electronic signature'), h('div', { class: 'v' }, run.signature)) : null)),
      h('div', { class: 'card', style: 'padding:0' }, steps));
    if (active) {
      const elx = el.querySelector(`[data-k="${active}"]`);
      if (elx) { elx.focus(); try { elx.setSelectionRange(caret, caret); } catch { /* not a text input */ } }
    }
  };
  render();
}

// ======================================================================
// Reports
// ======================================================================
async function viewReports(el, name, params) {
  if (!name) {
    el.replaceChildren(h('div', { class: 'page-head' }, h('h1', {}, 'Reports & KPIs')),
      h('div', { class: 'grid g3' }, S.meta.reports.map(r => h('a', { class: 'kpi', href: `#/reports/${r.key}` }, h('div', { style: 'font-weight:600' }, r.title),
        h('div', { class: 'l' }, r.filters.length ? `Filters: ${r.filters.map(f => f === 'category' ? 'device type' : f.replace('_id', '')).join(', ')}` : 'No filters')))));
    return;
  }
  const meta = S.meta.reports.find(r => r.key === name);
  const filters = {};
  const filterNodes = [];
  for (const f of meta.filters) {
    let inp;
    if (f === 'from' || f === 'to') inp = h('input', { type: 'date', value: params[f] || '' });
    else if (f.endsWith('_id')) {
      const refName = { facility_id: 'facilities', department_id: 'departments', technician_id: 'users', model_id: 'models', inventory_id: 'inventories' }[f];
      inp = refPicker({ ref: refName }, params[f] ? Number(params[f]) : null, '');
      if (params[f]) { const p = inp; api('GET', `/api/e/${refName}/${params[f]}`).then(r => { $('input', p).value = r.row._label; }).catch(() => {}); }
    } else if (f === 'utl_status') inp = h('select', {}, h('option', { value: '' }, 'All'), h('option', {}, 'Open'), h('option', {}, 'Resolved'));
    else if (f === 'source') inp = h('select', {}, h('option', { value: '' }, 'All sources'), ['Inventory', 'PM Work Order', 'Work Order', 'Manual'].map(o => h('option', {}, o)));
    else if (f === 'flag') inp = h('select', {}, h('option', { value: '' }, 'Red and Yellow'), h('option', {}, 'Red'), h('option', {}, 'Yellow'));
    else if (f === 'type') inp = h('select', {}, h('option', { value: '' }, 'All types'), ent('work_orders').fields.find(x => x.name === 'type').options.map(o => h('option', {}, o)));
    else if (f === 'result') inp = h('select', {}, h('option', { value: '' }, 'All'), h('option', {}, 'Pass'), h('option', {}, 'Fail'));
    else if (f === 'status') inp = h('select', {}, h('option', { value: '' }, 'All'), ent('assets').fields.find(x => x.name === 'status').options.map(o => h('option', {}, o)));
    else if (f === 'category') {
      const types = (await api('GET', '/api/distinct/models/category').catch(() => ({ values: [] }))).values;
      inp = h('select', {}, h('option', { value: '' }, 'All device types'), types.map(o => h('option', {}, o)));
    } else inp = h('input', { type: 'text', value: params[f] || '' });
    if (inp.tagName === 'SELECT' && params[f]) inp.value = params[f];
    filters[f] = inp;
    const flabel = { utl_status: 'status', from: 'from', to: 'to', category: 'device type' }[f] || f.replace('_id', '').replace('_', ' ');
    filterNodes.push(h('div', { style: 'min-width:170px' }, h('label', { class: 'small muted' }, flabel), inp));
  }
  const vals = () => Object.fromEntries(Object.entries(filters).map(([k, i]) => [k, i.value ?? '']));
  // Printed reports state the filters used (e.g. which department), for presentation.
  const printFilters = h('div', { class: 'small' });
  const describeFilters = () => Object.entries(filters).map(([k, i]) => {
    const v = i.classList?.contains('picker') ? (i.value ? $('input', i).value : '') : i.value;
    return v ? `${filterNodes.find(n => n.contains(i))?.querySelector('label')?.textContent || k}: ${v}` : null;
  }).filter(Boolean).join(' · ');
  const out = h('div');
  const run = async () => {
    const r = await api('GET', `/api/reports/${name}?` + qs(vals()));
    printFilters.textContent = `${describeFilters() || 'All records'} · Generated ${new Date().toLocaleString()}`;
    out.replaceChildren(h('div', { class: 'muted small', style: 'margin-bottom:.5rem' }, `${r.rows.length} row(s) · generated ${new Date().toLocaleString()}`),
      r.rows.length ? h('div', { class: 'table-wrap' }, h('table', { class: 'report' }, h('thead', {}, h('tr', {}, r.columns.map(c => h('th', {}, c.label)))),
        h('tbody', {}, r.rows.map(row => h('tr', {}, r.columns.map(c => {
          const v = row[c.key];
          const txt = v == null ? '' : c.type === 'money' ? money(v) : c.type === 'pct' ? `${num(v)}%` : c.type === 'number' ? num(v) : ['status', 'result', 'recommendation', 'priority', 'cyber_risk', 'patch_status', 'flag'].includes(c.key) ? pill(v) : String(v);
          const long = ['problem', 'work_performed', 'test_equipment', 'title', 'reasons', 'notes', 'resolution'].includes(c.key);
          return h('td', { class: (['money', 'pct', 'number', 'int'].includes(c.type) ? 'num' : '') + (long ? ' wrap' : '') }, txt);
        })))))) : h('div', { class: 'card muted' }, 'No data for these filters.'));
  };
  el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'muted small' }, h('a', { href: '#/reports' }, 'Reports')), h('h1', {}, meta.title)),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { location.href = `/api/reports/${name}?` + qs({ ...vals(), format: 'csv' }); } }, 'Export CSV / Excel'),
      h('button', { class: 'btn', onclick: () => window.print() }, 'Print / PDF'))),
  h('div', { class: 'print-only' }, h('h2', {}, `${S.meta.org_name} - ${meta.title}`), printFilters),
  filterNodes.length ? h('div', { class: 'card toolbar', style: 'align-items:flex-end' }, filterNodes, h('button', { class: 'btn primary', onclick: () => run().catch(fail) }, 'Run')) : null, out);
  await run();
}

// ======================================================================
// Audit trail
// ======================================================================
async function viewAudit(el, params) {
  const f = { user: h('input', { type: 'text', placeholder: 'username', value: params.user || '' }), action: h('select', {}, ['', 'create', 'update', 'delete', 'e-signature', 'login', 'login-failed', 'import', 'attach', 'settings', 'backup', 'stock', 'reopen'].map(a => h('option', { value: a }, a || 'All actions'))),
    entity: h('select', {}, h('option', { value: '' }, 'All records'), Object.values(S.meta.entities).map(e => h('option', { value: e.name }, e.plural))),
    from: h('input', { type: 'date' }), to: h('input', { type: 'date' }) };
  const out = h('div');
  const vals = () => Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value]));
  const run = async () => { const r = await api('GET', '/api/audit?' + qs({ ...vals(), limit: 500 })); out.replaceChildren(auditTable(r.rows)); };
  el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Audit Trail'), h('div', { class: 'muted small' }, 'Every create, change, delete, signature, login and export is recorded. Entries cannot be edited or deleted from the application.')),
    h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { location.href = '/api/audit?' + qs({ ...vals(), format: 'csv' }); } }, 'Export CSV'))),
  h('div', { class: 'card toolbar', style: 'align-items:flex-end' }, Object.entries(f).map(([k, i]) => h('div', {}, h('label', { class: 'small muted' }, k), i)), h('button', { class: 'btn primary', onclick: () => run().catch(fail) }, 'Filter')), out);
  await run();
}

// ======================================================================
// Settings (admin)
// ======================================================================
async function viewSettings(el) {
  const s = await api('GET', '/api/settings');
  const b = await api('GET', '/api/backups');
  const inp = {
    org_name: h('input', { type: 'text', value: s.settings.org_name }),
    public_url: h('input', { type: 'text', value: s.settings.public_url, placeholder: 'https://cmms.example.org' }),
    portal_enabled: h('select', {}, h('option', { value: '1' }, 'Enabled'), h('option', { value: '0' }, 'Disabled')),
    portal_message: h('textarea', { rows: 2 }, s.settings.portal_message),
    sla_emergency_hours: h('input', { type: 'number', value: s.settings.sla_emergency_hours || 1 }),
    sla_urgent_hours: h('input', { type: 'number', value: s.settings.sla_urgent_hours || 4 }),
    sla_high_hours: h('input', { type: 'number', value: s.settings.sla_high_hours || 24 }),
    po_approval_limit: h('input', { type: 'number', min: 0, step: '0.01', value: s.settings.po_approval_limit || '', placeholder: 'No limit' }),
    label_code: h('select', {}, h('option', { value: 'qr' }, 'QR code'), h('option', { value: 'barcode' }, 'Barcode (Code 128)'), h('option', { value: 'both' }, 'QR code + barcode')),
    label_qr_content: h('select', {}, h('option', { value: 'url' }, 'Service request link (any phone camera)'), h('option', { value: 'tag' }, 'Asset tag only')),
    label_size: h('select', {}, Object.entries(LABEL_SIZES).map(([k, v]) => h('option', { value: k }, v.label))),
    label_printer_station: h('input', { type: 'text', value: s.settings.label_printer_station || 'MediCore Hospital Print Station' }),
    label_material_spec: h('textarea', { rows: 2 }, s.settings.label_material_spec || 'Industrial PET/polyester + permanent acrylic adhesive + resin thermal-transfer ribbon'),
  };
  inp.portal_enabled.value = s.settings.portal_enabled === '0' ? '0' : '1';
  inp.label_code.value = s.settings.label_code || 'qr';
  inp.label_qr_content.value = s.settings.label_qr_content || 'url';
  inp.label_size.value = s.settings.label_size || 'standard';
  const field = (label, i, hint) => h('div', { class: 'field' }, h('label', {}, label), i, hint ? h('div', { class: 'hint' }, hint) : null);
  const lists = {};
  for (const l of s.lookups) (lists[l.list] = lists[l.list] || []).push(l.value);
  const lookupBoxes = Object.entries(lists).map(([list, values]) => {
    const ta = h('textarea', { rows: 8 }, values.join('\n'));
    return h('div', { class: 'field' }, h('label', {}, list.replace('_', ' ')), ta, h('button', { class: 'btn small', style: 'margin-top:.4rem', onclick: () =>
      api('PUT', `/api/lookups/${list}`, { values: ta.value.split('\n') }).then(() => toast('Saved')).catch(fail) }, 'Save list'));
  });
  el.replaceChildren(h('div', { class: 'page-head' }, h('h1', {}, 'Settings & Backups')),
    h('div', { class: 'card form' }, h('h2', {}, 'Organization & portal'), h('div', { class: 'fields' },
      field('Organization name', inp.org_name), field('Public URL', inp.public_url, 'Used on printed asset labels so staff can scan to request service.'),
      field('Service request portal', inp.portal_enabled, 'Allows anyone who can reach the server to submit requests at /portal'), field('Portal message', inp.portal_message),
      field('PO approval limit ($)', inp.po_approval_limit, 'Purchase orders totaling this amount or more need a supervisor\u2019s signature before they can be ordered. Leave blank for no approval step.'),
      field('Escalate Emergency WOs after (hours)', inp.sla_emergency_hours), field('Escalate Urgent WOs after (hours)', inp.sla_urgent_hours), field('Escalate High WOs after (hours)', inp.sla_high_hours),
      h('div', { class: 'section-title' }, 'Asset labels (defaults; can be changed when printing)'),
      field('Code type', inp.label_code), field('QR code contains', inp.label_qr_content, 'The service request link lets anyone scan with a phone camera to report a problem with that device. Requires Public URL.'),
      field('Label size', inp.label_size),
      field('Printer station name', inp.label_printer_station, 'Name of the shared Windows workstation inside the hospital that is connected to the label printer.'),
      field('Label material', inp.label_material_spec, 'Recommended baseline only: validate adhesive, ribbon and face stock against the actual disinfectants, moisture and device surfaces before procurement.')),
    h('button', { class: 'btn primary', style: 'margin-top:1rem', onclick: () => api('PUT', '/api/settings', Object.fromEntries(Object.entries(inp).map(([k, i]) => [k, i.value])))
      .then(async () => { S.meta = await api('GET', '/api/meta'); localStorage.removeItem('libre.labels'); toast('Settings saved'); }).catch(fail) }, 'Save settings')),
    emailSettingsCard(s),
    h('div', { class: 'card form' }, h('h2', {}, 'Failure, cause & action codes'), h('div', { class: 'fields' }, lookupBoxes)),
    h('div', { class: 'card' }, h('h2', {}, 'Backups'),
      h('p', { class: 'muted' }, `Automatic daily backups are written to ${b.dir}. Copy this folder to another machine or offsite storage regularly.`),
      h('button', { class: 'btn primary', onclick: () => api('POST', '/api/backups', {}).then(r => { toast(`Backup ${r.file} created`); route(); }).catch(fail) }, 'Back up now'),
      h('div', { class: 'table-wrap', style: 'margin-top:.75rem' }, h('table', {}, h('tbody', {}, b.rows.map(r => h('tr', {}, h('td', {}, r.name), h('td', { class: 'num' }, `${(r.size / 1048576).toFixed(2)} MB`),
        h('td', {}, h('a', { href: `/api/backups/${encodeURIComponent(r.name)}` }, 'Download')))))))),
    h('div', { class: 'card' }, h('h2', {}, 'Server'), h('div', { class: 'fields' }, Object.entries(s.server).map(([k, v]) => h('div', { class: 'field' }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, String(v)))))));
}

// ======================================================================
// Unable To Locate: select by department, PDF report, email department managers
// ======================================================================
async function viewUtl(el, params) {
  const writer = ['admin', 'supervisor', 'technician'].includes(S.user.role);
  const st = { facility: params.facility_id || '', q: params.q || '', depts: new Set(params.department_id ? [Number(params.department_id)] : []), selected: new Set(), data: null };
  const facSel = h('select', { style: 'width:auto' }, h('option', { value: '' }, 'All facilities'));
  const search = h('input', { type: 'search', placeholder: 'Search asset tag, serial, model…', value: st.q });
  const chips = h('div', { class: 'dept-chips' });
  const host = h('div');
  const bar = h('div', { class: 'bulkbar', style: 'display:none' });
  const banner = h('div');
  const joinTo = v => (Array.isArray(v) ? v.join(', ') : v || '');

  const visible = () => st.data.rows.filter(r => !st.depts.size || st.depts.has(r.department_id || 0));
  function drawBar() {
    const n = st.selected.size;
    bar.style.display = n ? '' : 'none';
    const depts = new Set(st.data.rows.filter(r => st.selected.has(r.id)).map(r => r.department));
    bar.replaceChildren(h('strong', {}, `${n} selected`), h('span', { class: 'muted' }, ` from ${depts.size} department(s)`),
      writer ? h('button', { class: 'btn primary', onclick: () => utlEmailDialog([...st.selected], () => { st.selected.clear(); load(); }).catch(fail) }, '✉ Email department managers…') : null,
      h('a', { class: 'btn', href: `/api/utl/report.pdf?utl_ids=${[...st.selected].join(',')}`, target: '_blank' }, 'Download PDF'),
      h('button', { class: 'btn', onclick: () => { st.selected.clear(); draw(); } }, 'Clear'));
  }
  function drawChips() {
    const byDept = new Map();
    for (const r of st.data.rows) {
      const k = r.department_id || 0;
      if (!byDept.has(k)) byDept.set(k, { id: k, name: r.department, facility: r.facility, n: 0, manager: r.manager_email, mname: r.manager_name, notified: 0 });
      const d = byDept.get(k); d.n++; if (r.manager_notified_at) d.notified++;
    }
    if (!byDept.size) { chips.replaceChildren(); return; }
    chips.replaceChildren(h('div', { class: 'small muted', style: 'width:100%' }, 'Departments with assets that cannot be located. Click a name to show only that department; tick its box to select all of its assets.'),
      [...byDept.values()].map(d => {
        const on = st.depts.has(d.id);
        const ids = st.data.rows.filter(r => (r.department_id || 0) === d.id).map(r => r.id);
        const all = ids.every(i => st.selected.has(i));
        return h('div', { class: 'chip' + (on ? ' on' : ''), title: d.manager ? `Manager: ${d.mname || ''} <${d.manager}>` : 'No department manager email on file' },
          h('input', { type: 'checkbox', checked: all, title: 'Select all assets in this department', onchange: ev => { ids.forEach(i => (ev.target.checked ? st.selected.add(i) : st.selected.delete(i))); draw(); } }),
          h('span', { class: 'click', onclick: () => { if (on) st.depts.delete(d.id); else st.depts.add(d.id); draw(); } },
            h('strong', {}, d.name), ' ', h('span', { class: 'pill bad' }, d.n), d.manager ? '' : h('span', { class: 'pill warn', style: 'margin-left:.3rem' }, 'no manager email'),
            d.notified ? h('span', { class: 'small muted' }, ` · ${d.notified} emailed`) : '',
            !st.facility && d.facility ? h('div', { class: 'small muted' }, d.facility) : null));
      }));
  }
  function draw() {
    drawChips(); drawBar();
    const rows = visible();
    if (!rows.length) { host.replaceChildren(h('div', { class: 'card muted' }, st.data.rows.length ? 'No assets in the chosen departments.' : 'No open Unable To Locate assets.')); return; }
    const head = h('input', { type: 'checkbox', checked: rows.every(r => st.selected.has(r.id)), title: 'Select all shown', onchange: ev => { rows.forEach(r => (ev.target.checked ? st.selected.add(r.id) : st.selected.delete(r.id))); draw(); } });
    host.replaceChildren(h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', { class: 'sel' }, head), ['Asset Tag', 'Device', 'Serial #', 'Department', 'Last Seen', 'Reported', 'Days', 'Found Missing During', 'Manager Emailed'].map(x => h('th', {}, x)))),
      h('tbody', {}, rows.map(r => h('tr', { class: st.selected.has(r.id) ? 'selected' : '' },
        h('td', { class: 'sel' }, h('input', { type: 'checkbox', checked: st.selected.has(r.id), onchange: ev => { if (ev.target.checked) st.selected.add(r.id); else st.selected.delete(r.id); draw(); } })),
        h('td', {}, h('a', { href: `#/assets/${r.asset_id}` }, r.asset_tag)), h('td', {}, r.device), h('td', {}, r.serial_number),
        h('td', {}, r.department, h('div', { class: 'small muted' }, r.facility)), h('td', {}, r.last_seen, r.last_seen_date ? h('div', { class: 'small muted' }, r.last_seen_date) : null),
        h('td', {}, h('a', { href: `#/utl_events/${r.id}` }, r.reported)), h('td', { class: 'num' }, r.days_missing), h('td', {}, r.source),
        h('td', {}, r.manager_notified_at ? dt(r.manager_notified_at) : h('span', { class: 'muted' }, 'Not yet'))))))));
  }
  async function load() {
    st.data = await api('GET', '/api/utl/open?' + qs({ facility_id: st.facility, q: st.q }));
    const ids = new Set(st.data.rows.map(r => r.id));
    for (const i of [...st.selected]) if (!ids.has(i)) st.selected.delete(i);
    banner.replaceChildren(!st.data.email_configured && writer ? h('div', { class: 'banner warn' }, 'Email is not set up yet, so reports can be downloaded as PDF but not emailed. ',
      S.user.role === 'admin' ? h('a', { href: '#/settings' }, 'Set up email in Settings.') : 'Ask an administrator to set up email in Settings.') : null);
    draw();
  }
  const facilities = (await api('GET', '/api/e/facilities?limit=500&sort=name')).rows;
  facSel.append(...facilities.map(f => h('option', { value: f.id }, f.name)));
  facSel.value = st.facility;
  facSel.addEventListener('change', () => { st.facility = facSel.value; st.depts.clear(); load().catch(fail); });
  search.addEventListener('input', debounce(() => { st.q = search.value; load().catch(fail); }));
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Unable To Locate'),
      h('div', { class: 'muted' }, 'Assets Clinical Engineering could not find. Select assets from one or more departments to email each department manager a report asking for help locating them.')),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/reports/unable_to_locate?utl_status=Open' }, 'UTL report'), h('a', { class: 'btn', href: '#/list/utl_events?all=1' }, 'All UTL records (history)'))),
    banner, h('div', { class: 'card toolbar' }, facSel, search), h('div', { class: 'card' }, chips), bar, host);
  await load();
}

function sentResults(res) {
  const to = v => (Array.isArray(v) ? v.join(', ') : v || '');
  return h('div', {}, h('p', {}, `${res.sent} sent${res.failed ? `, ${res.failed} failed` : ''}.`),
    h('ul', {}, res.results.map(r => h('li', {}, r.ok ? '✅ ' : '❌ ', `${r.department || r.name}: ${to(r.to)}`, r.error ? h('div', { class: 'small', style: 'color:var(--bad)' }, r.error) : null))));
}

// Preview one email per department, let the user edit recipients and text, then send.
async function utlEmailDialog(ids, after) {
  const p = await api('POST', '/api/utl/email/preview', { utl_ids: ids });
  if (!p.email_configured) { toast('Email is not set up. An administrator can set it up in Settings.', true); return; }
  const forms = p.groups.map(g => {
    const to = h('input', { type: 'text', value: g.to, placeholder: 'manager@hospital.org' });
    const cc = h('input', { type: 'text', placeholder: 'Optional, comma separated' });
    const subject = h('input', { type: 'text', value: g.subject });
    const body = h('textarea', { rows: 9 }, g.body);
    const save = h('input', { type: 'checkbox', checked: !g.to });
    const include = h('input', { type: 'checkbox', checked: true });
    const node = h('div', { class: 'card stack', style: 'margin:0 0 .75rem' },
      h('label', { style: 'display:flex;gap:.5rem;align-items:center;flex-wrap:wrap' }, include, h('strong', {}, g.department), h('span', { class: 'muted small' }, `${g.facility} · ${g.count} asset(s)`),
        g.previously_notified ? h('span', { class: 'pill warn' }, `${g.previously_notified} emailed before`) : null),
      g.to ? h('div', { class: 'small muted' }, `Manager: ${g.manager.name || ''} <${g.to}> (from the ${g.manager.source})`) :
        h('div', { class: 'banner warn small' }, 'No department manager email on file. Type the manager’s email below.'),
      h('div', { class: 'fields' }, h('div', {}, h('label', {}, 'To'), to), h('div', {}, h('label', {}, 'Cc'), cc)),
      !g.to ? h('label', { class: 'small' }, save, ' Save as this department’s manager email') : null,
      h('div', {}, h('label', {}, 'Subject'), subject), h('div', {}, h('label', {}, 'Message'), body),
      h('div', { class: 'small muted' }, '\u{1F4CE} ', h('a', { href: `/api/utl/report.pdf?utl_ids=${g.utl_ids.join(',')}`, target: '_blank' }, `Unable To Locate report (PDF, ${g.count} asset(s))`),
        ` — ${g.assets.slice(0, 8).join(', ')}${g.assets.length > 8 ? '…' : ''}`));
    return { g, node, include, get: () => ({ department: g.department, department_id: g.department_id, utl_ids: g.utl_ids, to: to.value.trim(), cc: cc.value.trim(), subject: subject.value, body: body.value, save_as_manager: !g.to && save.checked }) };
  });
  const csv = h('input', { type: 'checkbox' });
  const ccMe = h('input', { type: 'checkbox', checked: true });
  const body = h('div', {}, h('p', { class: 'muted' }, `One email per department (${p.groups.length}), each with its own PDF report attached. You can edit any message before sending.`),
    forms.map(f => f.node), h('div', { style: 'display:flex;gap:1.5rem;flex-wrap:wrap' }, h('label', {}, csv, ' Also attach a CSV (spreadsheet)'), h('label', {}, ccMe, ' Send me a copy')));
  const res = await modal('Email Unable To Locate reports', body, [{ label: 'Cancel', value: null }, {
    label: 'Send', cls: 'primary', action: async () => {
      const groups = forms.filter(f => f.include.checked).map(f => f.get());
      if (!groups.length) { toast('Choose at least one department', true); return false; }
      const missing = groups.find(g => !g.to);
      if (missing) { toast(`Enter a To address for ${missing.department}`, true); return false; }
      return api('POST', '/api/utl/email', { groups, attach_csv: csv.checked, cc_me: ccMe.checked });
    },
  }], { wide: true, sticky: true });
  if (!res) return;
  await modal('Unable To Locate emails', sentResults(res), [{ label: 'OK', cls: 'primary', value: true }]);
  after?.();
}

// PM progress report by email to technicians and/or teams (supervisors and admins).
async function pmProgressDialog(month) {
  const [techs, teams] = await Promise.all([api('GET', '/api/e/users?' + qs({ view: 'techs', limit: 500, sort: 'full_name' })), api('GET', '/api/e/teams?limit=500&sort=name')]);
  const monthInp = h('input', { type: 'month', value: month || today().slice(0, 7) });
  const box = (row, label, sub) => { const c = h('input', { type: 'checkbox' }); return { c, row, node: h('label', { style: 'display:block' }, c, ' ', label, sub ? h('span', { class: 'small muted' }, ` ${sub}`) : null) }; };
  const tb = techs.rows.map(u => box(u, u.full_name, u.email ? '' : '(no email)'));
  const mb = teams.rows.map(t => box(t, t.name));
  const setAll = (list, v) => { list.forEach(b => { b.c.checked = v; }); showPreview(); };
  const preview = h('div', { class: 'small' });
  async function showPreview() {
    const b = tb.find(x => x.c.checked); const t = b ? null : mb.find(x => x.c.checked);
    if (!b && !t) { preview.replaceChildren(h('span', { class: 'muted' }, 'Tick a technician or team to preview their numbers.')); return; }
    const q = { month: monthInp.value, ...(b ? { user_id: b.row.id } : { team_id: t.row.id }) };
    const d = await api('GET', '/api/pm/progress?' + qs(q)).catch(fail); if (!d) return;
    preview.replaceChildren(h('strong', {}, b ? b.row.full_name : t.row.name), `: ${d.completed} of ${d.due} complete (${d.pct}%), ${d.remaining} remaining, ${d.overdue} overdue. `,
      h('a', { href: '/api/pm/progress.pdf?' + qs(q), target: '_blank' }, 'Preview PDF'));
  }
  [...tb, ...mb].forEach(b => b.c.addEventListener('change', showPreview));
  monthInp.addEventListener('change', showPreview);
  const ccMe = h('input', { type: 'checkbox' });
  const body = h('div', { class: 'stack' }, h('div', {}, h('label', {}, 'Month'), monthInp),
    h('div', { class: 'grid g2' },
      h('div', {}, h('h3', {}, 'Technicians ', h('button', { class: 'btn small', onclick: () => setAll(tb, true) }, 'All'), ' ', h('button', { class: 'btn small', onclick: () => setAll(tb, false) }, 'None')),
        h('div', { class: 'small muted' }, 'Each technician gets their own report.'), tb.length ? tb.map(b => b.node) : h('div', { class: 'muted' }, 'No technicians')),
      h('div', {}, h('h3', {}, 'Teams'), h('div', { class: 'small muted' }, 'Every team member gets the team’s report.'), mb.length ? mb.map(b => b.node) : h('div', { class: 'muted' }, 'No teams'))),
    preview, h('label', {}, ccMe, ' Send me a copy'),
    h('div', { class: 'small muted' }, 'A PDF listing the PMs still open is attached. The message text can be changed in Settings → Email.'));
  showPreview();
  const res = await modal('Email PM progress', body, [{ label: 'Cancel', value: null }, { label: 'Send', cls: 'primary', action: () => {
    const technician_ids = tb.filter(b => b.c.checked).map(b => b.row.id); const team_ids = mb.filter(b => b.c.checked).map(b => b.row.id);
    if (!technician_ids.length && !team_ids.length) { toast('Choose at least one technician or team', true); return false; }
    return api('POST', '/api/pm/progress/email', { month: monthInp.value, technician_ids, team_ids, cc_me: ccMe.checked });
  } }], { wide: true });
  if (!res) return;
  await modal('PM progress emails', sentResults(res), [{ label: 'OK', cls: 'primary', value: true }]);
}

// Settings: outgoing email (SMTP), message templates, automatic monthly PM progress.
function emailSettingsCard(s) {
  const v = k => s.settings[k] ?? '';
  const inp = {
    smtp_host: h('input', { type: 'text', value: v('smtp_host'), placeholder: 'smtp.office365.com' }),
    smtp_port: h('input', { type: 'number', value: v('smtp_port') || '587' }),
    smtp_security: h('select', {}, h('option', { value: 'starttls' }, 'STARTTLS (usually port 587)'), h('option', { value: 'ssl' }, 'SSL/TLS (usually port 465)'), h('option', { value: 'none' }, 'None (internal relay, usually port 25)')),
    smtp_user: h('input', { type: 'text', value: v('smtp_user'), autocomplete: 'off', placeholder: 'Leave blank for an unauthenticated relay' }),
    smtp_pass: h('input', { type: 'password', value: '', autocomplete: 'new-password', placeholder: s.settings.smtp_pass_set ? '•••••••• (saved; type to replace)' : '' }),
    smtp_from: h('input', { type: 'email', value: v('smtp_from'), placeholder: 'clinical.engineering@hospital.org' }),
    smtp_from_name: h('input', { type: 'text', value: v('smtp_from_name'), placeholder: 'Clinical Engineering' }),
    smtp_reply_to: h('input', { type: 'email', value: v('smtp_reply_to') }),
    smtp_allow_self_signed: h('select', {}, h('option', { value: '0' }, 'No (recommended)'), h('option', { value: '1' }, 'Yes (internal server with its own certificate)')),
    email_utl_subject: h('input', { type: 'text', value: v('email_utl_subject') }),
    email_utl_body: h('textarea', { rows: 12 }, v('email_utl_body')),
    email_pm_subject: h('input', { type: 'text', value: v('email_pm_subject') }),
    email_pm_body: h('textarea', { rows: 12 }, v('email_pm_body')),
    pm_progress_auto: h('select', {}, h('option', { value: '0' }, 'Off'), h('option', { value: '1' }, 'Email every active technician their PM progress each month')),
    pm_progress_day: h('input', { type: 'number', min: 1, max: 28, value: v('pm_progress_day') || '20' }),
    password_reset_enabled: h('select', {}, h('option', { value: '1' }, 'On: users can reset their password with an emailed link'), h('option', { value: '0' }, 'Off: an administrator resets passwords')),
  };
  inp.password_reset_enabled.value = v('password_reset_enabled') === '0' ? '0' : '1';
  const resetStatus = { available: 'Available on the sign-in page.', disabled: 'Turned off.', email: 'Not available until email is set up above.', public_url: 'Not available until the Public URL is set (Organization & portal); the emailed link points there.' }[s.settings.password_reset_status] || '';
  inp.smtp_security.value = v('smtp_security') || 'starttls';
  inp.smtp_allow_self_signed.value = v('smtp_allow_self_signed') === '1' ? '1' : '0';
  inp.pm_progress_auto.value = v('pm_progress_auto') === '1' ? '1' : '0';
  const clearPass = h('input', { type: 'checkbox' });
  const field = (label, i, hint) => h('div', { class: 'field' }, h('label', {}, label), i, hint ? h('div', { class: 'hint' }, hint) : null);
  const save = () => {
    const body = Object.fromEntries(Object.entries(inp).map(([k, i]) => [k, i.value]));
    if (!body.smtp_pass) delete body.smtp_pass;
    if (clearPass.checked) body.smtp_pass_clear = true;
    return api('PUT', '/api/settings', body);
  };
  const reset = (k, def) => h('button', { class: 'btn small', type: 'button', onclick: () => { inp[k].value = def; } }, 'Restore default');
  return h('div', { class: 'card form' }, h('h2', {}, 'Email'),
    h('p', { class: 'muted small' }, 'Used to email Unable To Locate reports to department managers and PM progress reports to technicians and teams. Use your hospital’s mail server or relay (ask IT for the settings). Every email sent is recorded in the ', h('a', { href: '#/list/email_log' }, 'email log'), '.'),
    h('div', { class: 'fields' },
      field('SMTP server', inp.smtp_host), field('Port', inp.smtp_port), field('Security', inp.smtp_security), field('User name', inp.smtp_user),
      field('Password', inp.smtp_pass, s.settings.smtp_pass_set ? h('label', {}, clearPass, ' Remove the saved password') : 'Stored on the server only; never shown again.'),
      field('From address', inp.smtp_from), field('From name', inp.smtp_from_name), field('Reply-to address', inp.smtp_reply_to, 'Optional. Replies from managers go here (for example a shared Clinical Engineering mailbox).'),
      field('Allow self-signed certificate', inp.smtp_allow_self_signed)),
    h('div', { style: 'display:flex;gap:.5rem;margin-top:1rem;flex-wrap:wrap' },
      h('button', { class: 'btn primary', onclick: () => save().then(() => { toast('Email settings saved'); inp.smtp_pass.value = ''; }).catch(fail) }, 'Save email settings'),
      h('button', { class: 'btn', onclick: async () => {
        const r = await promptBox('Send a test email', [{ name: 'to', label: 'Send to', type: 'email', value: S.user.email || '', required: true }]);
        if (!r) return;
        try { await save(); await api('POST', '/api/email/test', { to: r.to }); toast(`Test email sent to ${r.to}`); } catch (e) { fail(e); }
      } }, 'Send test email'),
      h('a', { class: 'btn', href: '#/list/email_log' }, 'Email log')),
    h('div', { class: 'section-title', style: 'margin-top:1.25rem' }, 'Unable To Locate email (sent to department managers, with the PDF report attached)'),
    h('div', { class: 'stack' }, field('Subject', inp.email_utl_subject), field('Message', inp.email_utl_body),
      h('div', {}, reset('email_utl_body', s.defaults?.email_utl_body || ''), ' ', h('span', { class: 'hint' }, 'Placeholders: {manager_name} {department} {facility} {count} {date} {sender_name} {sender_title} {sender_email} {org_name}'))),
    h('div', { class: 'section-title', style: 'margin-top:1.25rem' }, 'PM progress email (sent to technicians and teams, with the open PM list attached)'),
    h('div', { class: 'stack' }, field('Subject', inp.email_pm_subject), field('Message', inp.email_pm_body),
      h('div', {}, reset('email_pm_body', s.defaults?.email_pm_body || ''), ' ', h('span', { class: 'hint' }, 'Placeholders: {name} {month} {due} {completed} {remaining} {overdue} {pct} {sender_name} {org_name}'))),
    h('div', { class: 'section-title', style: 'margin-top:1.25rem' }, 'Forgot password'),
    h('div', { class: 'fields' }, field('Password reset by email', inp.password_reset_enabled, `${resetStatus} Links work once and expire after 60 minutes.`)),
    h('div', { class: 'section-title', style: 'margin-top:1.25rem' }, 'Automatic monthly PM progress'),
    h('div', { class: 'fields' }, field('Monthly email', inp.pm_progress_auto), field('Day of the month', inp.pm_progress_day, 'Sent once on or after this day, so technicians see what is left before month end.')),
    h('button', { class: 'btn primary', style: 'margin-top:1rem', onclick: () => save().then(() => toast('Email settings saved')).catch(fail) }, 'Save email settings'));
}

// ======================================================================
// Scan, labels, about
// ======================================================================
// ======================================================================
// Inventory Mode
// ======================================================================
async function viewInventoryStart(el) {
  const facilities = (await api('GET', '/api/e/facilities?limit=500&sort=name')).rows;
  const facSel = h('select', {}, facilities.length > 1 ? h('option', { value: '' }, 'Choose a facility…') : null, facilities.map(f => h('option', { value: f.id }, f.name)));
  const deptSel = h('select', {}, h('option', { value: '' }, 'Choose a department…'));
  const info = h('div', { class: 'muted small' });
  const loadDepts = async () => {
    deptSel.replaceChildren(h('option', { value: '' }, 'Choose a department…'));
    const q = facSel.value ? { f_facility_id: facSel.value } : {};
    const d = await api('GET', '/api/e/departments?' + qs({ ...q, limit: 1000, sort: 'name' }));
    deptSel.append(...d.rows.map(x => h('option', { value: x.id }, x.name)));
  };
  facSel.addEventListener('change', loadDepts);
  deptSel.addEventListener('change', async () => {
    info.textContent = '';
    if (!deptSel.value) return;
    const r = await api('GET', '/api/e/assets?' + qs({ f_department_id: deptSel.value, view: 'active', limit: 1 }));
    info.textContent = `${r.total} asset(s) are owned by this department. Assets last located here are also expected.`;
  });
  await loadDepts();
  const startBtn = h('button', { class: 'btn primary', onclick: async () => {
    if (!deptSel.value) return toast('Choose a department', true);
    const r = await api('POST', '/api/inventories', { facility_id: facSel.value || null, department_id: Number(deptSel.value) }).catch(fail);
    if (r) { if (r.resumed) toast('An inventory of this department was already in progress - resuming it'); go(`#/inventory/${r.id}`); }
  } }, 'Start inventory');
  const open = await api('GET', '/api/e/inventories?' + qs({ view: 'in_progress', limit: 50 }));
  const recent = await api('GET', '/api/e/inventories?' + qs({ view: 'completed', limit: 10 }));
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Inventory Mode'), h('div', { class: 'muted' }, 'Choose a department, then scan every asset you find there.'))),
    h('div', { class: 'card form stack', style: 'max-width:620px' }, h('h2', {}, 'Start a department inventory'),
      h('div', {}, h('label', {}, 'Facility'), facSel), h('div', {}, h('label', {}, 'Department'), deptSel), info, startBtn),
    open.rows.length ? h('div', { class: 'card' }, h('h2', {}, 'In progress'), renderTable(ent('inventories'), open.rows, { onRow: r => go(`#/inventory/${r.id}`) })) : null,
    recent.rows.length ? h('div', { class: 'card' }, h('h2', {}, 'Recently completed'), renderTable(ent('inventories'), recent.rows, { onRow: r => go(`#/inventory/${r.id}`) }),
      h('div', { style: 'margin-top:.5rem' }, h('a', { href: '#/list/inventories' }, 'All inventories →'))) : null);
}

// Short audible cue so the user can keep scanning without looking at the screen.
function beep(kind) {
  try {
    const ctx = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const tones = kind === 'red' ? [[220, 0], [220, 0.22]] : kind === 'yellow' ? [[520, 0]] : [[880, 0]];
    for (const [f, at] of tones) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.15, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.18);
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + 0.2);
    }
  } catch { /* audio unavailable */ }
}

const flagClass = lvl => ({ Red: 'red', Yellow: 'yellow', red: 'red', yellow: 'yellow' }[lvl] || 'green');
function flagList(flags) {
  const f = (flags || []).filter(x => x.text);
  return f.length ? h('div', { class: 'flags' }, f.map(x => h('div', { class: { red: 'r', yellow: 'y', info: 'i' }[x.level] }, (x.level === 'red' ? '● ' : x.level === 'yellow' ? '▲ ' : 'ℹ ') + x.text))) : null;
}

async function viewInventory(el, id) {
  let S2 = await api('GET', `/api/inventories/${id}/session`);
  const inv = S2.inventory;
  const deptName = inv._labels?.department_id || 'Department';
  const facName = inv._labels?.facility_id || '';
  if (inv.status !== 'In Progress') return viewInventorySummary(el, S2);

  const roomKey = `libre.invroom.${id}`;
  const room = h('input', { type: 'text', placeholder: 'e.g. Bed 4, Clean utility', value: sessionStorage.getItem(roomKey) || '' });
  room.addEventListener('input', () => sessionStorage.setItem(roomKey, room.value));
  const code = h('input', { type: 'text', class: 'code', placeholder: 'Scan or type asset tag, then Enter', autocomplete: 'off', autocapitalize: 'characters' });
  const result = h('div');
  const stats = h('div', { class: 'inv-head' });
  const scannedHost = h('div', { class: 'inv-list' });
  const remainingHost = h('div', { class: 'inv-list' });
  const video = h('video', { playsinline: true, muted: true, style: 'width:100%;max-width:420px;border-radius:8px;display:none;background:#000' });
  let busy = false;

  const refresh = async () => { S2 = await api('GET', `/api/inventories/${id}/session`); render(); };
  function render() {
    const exp = S2.expected;
    const found = exp.filter(x => x.scanned).length;
    const red = S2.scans.filter(s => s.flag_level === 'Red').length;
    const yellow = S2.scans.filter(s => s.flag_level === 'Yellow').length;
    const other = S2.scans.filter(s => s.result === 'Found - Other Department').length;
    const notIn = S2.scans.filter(s => s.result === 'Not In Inventory' || s.result === 'Added To Inventory').length;
    const k = (v, l, cls = '') => h('div', { class: `kpi ${cls}` }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
    stats.replaceChildren(k(`${found} / ${exp.length}`, 'Expected assets found', found === exp.length ? 'ok' : ''), k(exp.length - found, 'Not yet scanned', exp.length - found ? 'warn' : 'ok'),
      k(red, 'Red flags', red ? 'bad' : ''), k(yellow, 'Yellow flags', yellow ? 'warn' : ''), k(other, 'From other departments'), k(notIn, 'Not in inventory', notIn ? 'bad' : ''));
    scannedHost.replaceChildren(S2.scans.length ? S2.scans.map(s => h('div', { class: `inv-item ${flagClass(s.flag_level)}` },
      h('div', { class: 'main' }, h('div', {}, h('strong', {}, s.asset_tag || s.scanned_code), ' ', pill(s.result), s.room ? h('span', { class: 'muted small' }, ` · ${s.room}`) : ''),
        s.asset_id ? h('div', { class: 'small muted' }, `${s.description || ''}${s.serial_number ? ' · SN ' + s.serial_number : ''}`) : null, flagList(s.flags)),
      h('button', { class: 'btn small', title: 'Remove this scan', onclick: async () => {
        await api('DELETE', `/api/inventories/${id}/scans/${s.id}`).catch(fail); refresh();
      } }, '×'))) : h('div', { class: 'muted', style: 'padding:.6rem' }, 'Nothing scanned yet.'));
    const remaining = exp.filter(x => !x.scanned).sort((a, b) => ({ Red: 0, Yellow: 1, None: 2 }[a.flag_level] - { Red: 0, Yellow: 1, None: 2 }[b.flag_level]));
    remainingHost.replaceChildren(remaining.length ? remaining.map(x => h('div', { class: `inv-item ${flagClass(x.flag_level)}` },
      h('div', { class: 'main' }, h('div', {}, h('a', { href: `#/assets/${x.id}`, target: '_blank' }, x.asset_tag), ` ${x.description || ''}`),
        h('div', { class: 'small muted' }, [x.serial_number ? `SN ${x.serial_number}` : '', x.current_room || x.room ? `last at ${x.current_room || x.room}` : '', x.last_seen_at ? `seen ${x.last_seen_at.slice(0, 10)}` : 'never inventoried'].filter(Boolean).join(' · ')),
        flagList(x.flags.filter(f => f.level !== 'info'))))) : h('div', { class: 'muted', style: 'padding:.6rem' }, 'All expected assets have been scanned.'));
  }

  function showResult(r) {
    const s = r.scan;
    const cls = flagClass(s.flag_level);
    const title = r.duplicate ? 'Already scanned' : r.notFound ? 'NOT IN INVENTORY' : cls === 'red' ? 'RED FLAG' : cls === 'yellow' ? 'Yellow flag' : 'OK';
    result.replaceChildren(h('div', { class: `inv-result ${r.duplicate ? 'green' : cls}` },
      h('div', { class: 'big' }, `${title} — ${r.asset ? r.asset.asset_tag : s.scanned_code}`),
      r.asset ? h('div', {}, `${r.asset.description || ''}${r.asset.serial_number ? ' · SN ' + r.asset.serial_number : ''}`) : null,
      flagList(s.flags)));
    if (!r.duplicate) beep(cls);
  }

  async function doScan(value) {
    const v = String(value || '').trim();
    if (!v || busy) return;
    busy = true;
    try {
      const r = await api('POST', `/api/inventories/${id}/scan`, { code: v, room: room.value });
      showResult(r);
      code.value = '';
      await refresh();
      const recalls = (r.scan.flags || []).filter(f => f.alert);
      if (recalls.length && !r.duplicate) {
        await modal(`⚠ Recall alert — ${r.asset?.asset_tag || v}`, h('div', { class: 'stack' },
          recalls.map(f => h('div', { class: 'banner bad' }, f.text, f.link ? h('div', {}, h('a', { href: f.link, target: '_blank' }, 'Open recall')) : null)),
          h('p', {}, 'Follow your recall procedure (for example, remove from service or tag the device) before continuing.')),
        [{ label: 'Acknowledge', cls: 'primary', value: true }], { cls: 'alert-modal', sticky: true });
      }
      if (r.notFound && !r.duplicate) await offerAdd(r.scan);
    } catch (e) { fail(e); beep('red'); } finally { busy = false; code.focus(); }
  }

  async function offerAdd(scanRow) {
    const add = await modal('Not in inventory', h('div', { class: 'stack' },
      h('div', { class: 'banner bad' }, `"${scanRow.scanned_code}" does not match any asset tag, control number or serial number.`),
      h('p', {}, `Add it to the equipment inventory now? Facility, department${room.value ? ' and room' : ''} will be filled in from this inventory.`)),
    [{ label: 'Not now', value: false }, { label: 'Add to inventory', cls: 'primary', value: true }]);
    if (!add) return;
    const row = { asset_tag: scanRow.scanned_code, status: 'Active', facility_id: inv.facility_id, department_id: inv.department_id,
      current_facility_id: inv.facility_id, current_department_id: inv.department_id, room: room.value || null, current_room: room.value || null,
      _labels: { facility_id: facName, department_id: deptName, current_facility_id: facName, current_department_id: deptName } };
    const form = buildForm(ent('assets'), row);
    const saved = await modal('Add asset to inventory', form, [{ label: 'Cancel', value: null }, { label: 'Save asset', cls: 'primary', action: async () => {
      const a = await api('POST', '/api/e/assets', form.values());
      return a.row;
    } }], { wide: true });
    if (!saved) return;
    const l = await api('POST', `/api/inventories/${id}/scans/${scanRow.id}/link`, { asset_id: saved.id }).catch(fail);
    if (l) { toast(`${saved.asset_tag} added to inventory`); showResult({ ...l, notFound: false }); await refresh(); }
  }

  code.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); doScan(code.value); } });

  let stream = null; let timer = null; let lastCam = '';
  const stopCam = () => { if (stream) stream.getTracks().forEach(t => t.stop()); clearInterval(timer); stream = null; video.style.display = 'none'; };
  const camera = async () => {
    if (stream) return stopCam();
    if (!('BarcodeDetector' in window)) return toast('Camera scanning is not supported in this browser. Use a USB/Bluetooth scanner or type the tag.', true);
    try {
      const det = new window.BarcodeDetector();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; video.style.display = ''; frame.classList.add('live'); await video.play();
      timer = setInterval(async () => {
        const c = (await det.detect(video).catch(() => []))[0];
        if (c && c.rawValue !== lastCam && !busy) { lastCam = c.rawValue; doScan(c.rawValue); setTimeout(() => { lastCam = ''; }, 3000); }
      }, 350);
    } catch (e) { toast(`Camera unavailable: ${e.message}`, true); }
  };
  window.addEventListener('hashchange', stopCam, { once: true });

  const finish = async () => {
    const remaining = S2.expected.filter(x => !x.scanned);
    const boxes = remaining.map(x => ({ x, cb: h('input', { type: 'checkbox', checked: true }) }));
    const body = h('div', { class: 'stack' },
      h('p', {}, `Completing updates the current location of ${S2.scans.filter(s => s.asset_id).length} scanned asset(s) to ${deptName}. Owning departments are not changed.`),
      remaining.length ? [h('p', {}, h('strong', {}, `${remaining.length} expected asset(s) were not scanned.`), ' Checked items will be marked Unable To Locate:'),
        h('div', { class: 'inv-list', style: 'max-height:300px;border:1px solid var(--line);border-radius:6px' }, boxes.map(({ x, cb }) =>
          h('label', { class: `inv-item ${flagClass(x.flag_level)}`, style: 'cursor:pointer' }, cb, h('div', { class: 'main' }, h('strong', {}, x.asset_tag), ` ${x.description || ''}`, h('div', { class: 'small muted' }, x.serial_number ? `SN ${x.serial_number}` : ''))))),
      ] : h('div', { class: 'banner ok' }, 'Every expected asset was found.'));
    const ok = await modal(`Complete inventory ${inv.inventory_number}`, body, [{ label: 'Keep scanning', value: false }, { label: 'Complete inventory', cls: 'primary', value: true }], { wide: true });
    if (!ok) return;
    const r = await api('POST', `/api/inventories/${id}/complete`, { utl_asset_ids: boxes.filter(b => b.cb.checked).map(b => b.x.id) }).catch(fail);
    if (r) { sessionStorage.removeItem(roomKey); toast(`${inv.inventory_number} completed`); route(); }
  };

  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'muted small' }, h('a', { href: '#/inventory' }, 'Inventory Mode')),
      h('h1', {}, `${deptName} inventory `, pill(inv.status)), h('div', { class: 'muted' }, `${inv.inventory_number} · ${facName} · started ${dt(inv.started_at)} by ${inv.started_by}`)),
    h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: finish }, 'Complete inventory'),
      h('button', { class: 'btn danger', onclick: async () => {
        if (!await confirmBox('Cancel inventory', 'Cancel this inventory? Scans are kept for reference but no locations are updated.', 'Cancel inventory', 'danger')) return;
        await api('POST', `/api/inventories/${id}/cancel`, {}).then(() => go('#/inventory')).catch(fail);
      } }, 'Cancel'))),
    stats,
    h('div', { class: 'card' }, h('div', { class: 'inv-scan form' },
      h('div', {}, h('label', {}, 'Asset tag'), code), h('div', {}, h('label', {}, 'Current room (optional)'), room),
      h('button', { class: 'btn primary', onclick: () => doScan(code.value) }, 'Enter'), h('button', { class: 'btn', onclick: camera }, '\u{1F4F7} Camera')),
    video, result),
    h('div', { class: 'inv-cols' },
      h('div', { class: 'card', style: 'padding:0' }, h('h3', { style: 'padding:.75rem .75rem 0' }, 'Scanned'), scannedHost),
      h('div', { class: 'card', style: 'padding:0' }, h('h3', { style: 'padding:.75rem .75rem 0' }, 'Not yet scanned'), h('div', { class: 'small muted', style: 'padding:0 .75rem .5rem' }, 'Red items were previously Unable To Locate or have open recalls or repairs.'), remainingHost)));
  render();
  code.focus();
}

async function viewInventorySummary(el, S2) {
  const inv = S2.inventory;
  const deptName = inv._labels?.department_id || '';
  const k = (v, l, cls = '') => h('div', { class: `kpi ${cls}` }, h('div', { class: 'v' }, v ?? 0), h('div', { class: 'l' }, l));
  const scans = (await api('GET', '/api/e/inventory_scans?' + qs({ f_inventory_id: inv.id, limit: 2000 }))).rows;
  const utl = (await api('GET', '/api/e/utl_events?' + qs({ f_inventory_id: inv.id, limit: 2000 }))).rows;
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('div', { class: 'muted small' }, h('a', { href: '#/inventory' }, 'Inventory Mode')),
      h('h1', {}, `${deptName} inventory `, pill(inv.status)), h('div', { class: 'muted' }, `${inv.inventory_number} · ${inv._labels?.facility_id || ''} · completed ${dt(inv.completed_at)} by ${inv.completed_by || ''}`)),
    h('div', { class: 'actions' }, h('a', { class: 'btn primary', href: `#/reports/inventory_flags?inventory_id=${inv.id}` }, 'Red & Yellow flag report'),
      h('a', { class: 'btn', href: `#/reports/unable_to_locate?department_id=${inv.department_id}&utl_status=Open` }, 'Department UTL report'),
      h('button', { class: 'btn', onclick: () => window.print() }, 'Print'))),
    h('div', { class: 'print-only' }, h('h2', {}, `${S.meta.org_name} — ${deptName} equipment inventory ${inv.inventory_number}`)),
    h('div', { class: 'inv-head' }, k(inv.expected_count, 'Expected'), k(inv.found_count, 'Found', 'ok'), k(inv.missing_count, 'Unable To Locate', inv.missing_count ? 'bad' : 'ok'),
      k(inv.red_count, 'Red flags', inv.red_count ? 'bad' : ''), k(inv.yellow_count, 'Yellow flags', inv.yellow_count ? 'warn' : ''), k(inv.unexpected_count, 'From other departments'), k(inv.added_count, 'Added to inventory')),
    utl.length ? h('div', { class: 'card' }, h('h2', {}, 'Unable To Locate'), renderTable(ent('utl_events'), utl, { columns: ent('utl_events').fields.filter(f => ['asset_id', 'status', 'department_id', 'resolved_at'].includes(f.name)) })) : null,
    h('div', { class: 'card' }, h('h2', {}, 'Scans'), renderTable(ent('inventory_scans'), scans.sort((a, b) => ({ Red: 0, Yellow: 1 }[a.flag_level] ?? 2) - ({ Red: 0, Yellow: 1 }[b.flag_level] ?? 2)),
      { columns: ent('inventory_scans').fields.filter(f => ['asset_id', 'scanned_code', 'room', 'result', 'flag_level', 'flag_text'].includes(f.name)), onRow: r => r.asset_id && go(`#/assets/${r.asset_id}`) })));
}

// ======================================================================
// PM Planner (load balancing)
// ======================================================================
const monthLabel = (ym, long = false) => new Date(`${ym}-15T12:00:00`).toLocaleString(undefined, { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit' });

// Side-by-side monthly bars with an even-distribution target line. `after` (optional)
// draws a second bar per month for a before/after preview.
function planChart(fc, { measure = 'count', after = null, selected = null, onPick = null } = {}) {
  const val = m => (measure === 'hours' ? m.hours : m.count);
  const avg = measure === 'hours' ? fc.average.hours : fc.average.count;
  const afterBy = after ? Object.fromEntries(after.months.map(m => [m.month, m])) : null;
  const max = Math.max(1, ...fc.months.map(val), ...(after ? after.months.map(val) : []), avg * 1.2);
  const pct = v => `${(v / max) * 100}%`;
  const cls = v => (!avg ? '' : v > avg * 1.15 ? 'over' : v < avg * 0.85 ? 'under' : 'even');
  const cols = fc.months.map(m => {
    const v = val(m); const a = afterBy ? val(afterBy[m.month]) : null;
    const top = Object.entries(m.by_category).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, n]) => `${k}: ${n}`).join('\n');
    return h('div', { class: 'pcol' + (selected === m.month ? ' sel' : '') + (onPick ? ' click' : ''), title: `${monthLabel(m.month, true)}\n${m.count} PMs${m.completed ? ` (${m.completed} already completed)` : ''}, about ${m.hours} labor hours${m.life_support ? `\n${m.life_support} life-support` : ''}${top ? `\n\n${top}` : ''}`,
      onclick: onPick ? () => onPick(m.month) : null },
      h('div', { class: 'pbars' },
        h('div', { class: 'pavgmark', style: `bottom:${pct(avg)}` }),
        h('div', { class: `pbar ${after ? 'before' : cls(v)}`, style: `height:${pct(v)}` }, h('span', {}, measure === 'hours' ? Math.round(v) : v)),
        after ? h('div', { class: `pbar ${cls(a)}`, style: `height:${pct(a)}` }, h('span', {}, measure === 'hours' ? Math.round(a) : a)) : null),
      h('div', { class: 'plabel' }, monthLabel(m.month)));
  });
  return h('div', { class: 'pchart' }, h('div', { class: 'pcols' }, cols),
    h('div', { class: 'small muted' }, h('span', { class: 'pavgkey' }), ` even distribution: ${measure === 'hours' ? Math.round(avg) : avg} per month`, after ? [' · ', h('span', { class: 'pkey before' }), ' before ', h('span', { class: 'pkey' }), ' after'] : null));
}

const balanceText = cv => (cv <= 15 ? ['Even', 'ok'] : cv <= 30 ? ['Somewhat uneven', 'warn'] : ['Uneven', 'bad']);

async function viewPmPlanner(el, params) {
  const thisMonth = today().slice(0, 7);
  const st = { months: Number(params.months) || 12, measure: 'count', month: null, tab: 'month', offset: 0, limit: 100, total: 0, rows: [],
    selected: new Map(), allMatching: false, filters: {}, labels: {} };
  const writer = ['admin', 'supervisor', 'technician'].includes(S.user.role);
  const isMgr = ['admin', 'supervisor'].includes(S.user.role);
  const fq = () => ({ ...st.filters, months: st.months, start: thisMonth });

  // ---- filters ----
  const picker = (key, ref, extra) => {
    const p = refPicker({ ref }, null, '', extra);
    p.addEventListener('change', () => { st.filters[key] = p.value || ''; refreshAll(); });
    return p;
  };
  const types = (await api('GET', '/api/distinct/models/category').catch(() => ({ values: [] }))).values;
  const typeSel = h('select', {}, h('option', { value: '' }, 'All device types'), types.map(t => h('option', {}, t)));
  typeSel.addEventListener('change', () => { st.filters.category = typeSel.value; refreshAll(); });
  const progSel = h('select', {}, h('option', { value: '' }, 'All programs'), ent('pm_schedules').fields.find(f => f.name === 'program').options.map(o => h('option', {}, o)));
  progSel.addEventListener('change', () => { st.filters.program = progSel.value; refreshAll(); });
  const horizon = h('select', { style: 'width:auto' }, [12, 18, 24].map(n => h('option', { value: n }, `${n} months`)));
  horizon.value = String(st.months);
  horizon.addEventListener('change', () => { st.months = Number(horizon.value); refreshChart(); });
  const measureSel = h('div', { class: 'seg' }, [['count', 'PM work orders'], ['hours', 'Labor hours']].map(([v, l]) =>
    h('button', { class: v === st.measure ? 'on p' : '', onclick: ev => { st.measure = v; $$('button', ev.target.parentElement).forEach(b => b.className = b === ev.target ? 'on p' : ''); drawChart(); } }, l)));
  const fld = (label, input) => h('div', { class: 'ff' }, h('label', {}, label), input);
  const filters = h('div', { class: 'card filters' },
    fld('Facility', picker('facility_id', 'facilities')), fld('Department (owning)', picker('department_id', 'departments')), fld('Device Type', typeSel),
    fld('Team', picker('team_id', 'teams')), fld('Technician', picker('assigned_to', 'users', { filter: { view: 'techs' } })), fld('Program', progSel));

  // ---- chart ----
  let fc = null;
  const chartHost = h('div');
  const stats = h('div', { class: 'inv-head' });
  function drawChart() {
    if (!fc) return;
    const [bt, bc] = balanceText(fc.balance_cv);
    const k = (v, l, c = '') => h('div', { class: `kpi ${c}` }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
    stats.replaceChildren(k(fc.average.count, 'Average PMs / month'), k(fc.average.hours, 'Average labor hours / month'),
      k(fc.peak ? monthLabel(fc.peak, true) : '-', 'Busiest month'), k(bt, `Balance (variation ${fc.balance_cv}%)`, bc),
      k(fc.overdue.count, 'Overdue now (not in chart)', fc.overdue.count ? 'bad' : 'ok'), k(fc.schedules, 'Active PM schedules'));
    chartHost.replaceChildren(planChart(fc, { measure: st.measure, selected: st.month, onPick: m => { st.month = m; st.tab = 'month'; drawChart(); refreshList(); } }),
      h('div', { class: 'small muted', style: 'margin-top:.4rem' }, 'Bars are colored against the even-distribution line: ', h('span', { class: 'pill bad' }, 'over 115%'), ' ', h('span', { class: 'pill ok' }, 'within ±15%'), ' ', h('span', { class: 'pill info' }, 'under 85%'),
        '. Click a month to list its PMs. Hover a bar for the device types due.'));
  }
  async function refreshChart() {
    fc = await api('GET', '/api/pm/forecast?' + qs(fq()));
    if (!st.month || !fc.months.some(m => m.month === st.month)) st.month = fc.peak || fc.months[0].month;
    drawChart();
  }

  // ---- list ----
  const tabs = h('div', { class: 'tabs' });
  const listHost = h('div');
  const bar = h('div', { class: 'bulkbar', style: 'display:none' });
  const keyOf = r => (st.tab === 'unscheduled' ? `a${r.asset_id}` : `${r.id}|${r.occurrence}`);
  const listQuery = () => ({ ...st.filters, ...(st.tab === 'month' ? { month: st.month } : st.tab === 'overdue' ? { overdue: 1 } : {}) });
  function drawTabs() {
    const t = (key, label) => h('button', { class: st.tab === key ? 'active' : '', onclick: () => { st.tab = key; st.offset = 0; clearSel(); refreshList(); } }, label);
    tabs.replaceChildren(t('month', `Due in ${st.month ? monthLabel(st.month, true) : 'month'}`), t('all', 'All PM schedules'), t('overdue', 'Overdue'), t('unscheduled', 'Assets without a PM schedule'));
  }
  const clearSel = () => { st.selected.clear(); st.allMatching = false; };
  async function refreshList() {
    drawTabs();
    const q = { ...listQuery(), offset: st.offset, limit: st.limit };
    const r = st.tab === 'unscheduled' ? await api('GET', '/api/pm/unscheduled?' + qs(q)) : await api('GET', '/api/pm/plan?' + qs(q));
    st.total = r.total; st.rows = r.rows;
    const unsched = st.tab === 'unscheduled';
    const head = unsched ? ['Asset', 'Model', 'Device Type', 'Department', 'Criticality', 'Model PM interval']
      : ['Asset', 'Model', 'Device Type', 'Department', st.tab === 'month' ? 'Due in month' : 'Next due', 'Every', 'Team / Technician', 'Est. hours'];
    if (writer) head.push('AI assistance');
    const allOnPage = r.rows.length && r.rows.every(x => st.selected.has(keyOf(x)));
    const headBox = writer ? h('input', { type: 'checkbox', checked: allOnPage, onchange: ev => { r.rows.forEach(x => (ev.target.checked ? st.selected.set(keyOf(x), x) : st.selected.delete(keyOf(x)))); st.allMatching = false; refreshListOnly(); } }) : null;
    function refreshListOnly() { drawRows(); drawBar(); }
    const tbody = h('tbody');
    function drawRows() {
      tbody.replaceChildren(...r.rows.map(x => {
        const k = keyOf(x);
        const cb = writer ? h('input', { type: 'checkbox', checked: st.selected.has(k), onchange: ev => { if (ev.target.checked) st.selected.set(k, x); else st.selected.delete(k); st.allMatching = false; drawBar(); tr.classList.toggle('selected', ev.target.checked); } }) : null;
        const cells = unsched
          ? [h('a', { href: `#/assets/${x.asset_id}` }, x.asset_tag), `${x.manufacturer || ''} ${x.model || ''}`, x.category || '', x.department || '', pill(x.criticality), x.pm_interval_months ? `${x.pm_interval_months} mo` : h('span', { class: 'muted' }, 'not set')]
          : [h('a', { href: `#/assets/${x.asset_id}` }, x.asset_tag), `${x.manufacturer || ''} ${x.model || ''}`, x.category || '', x.department || '',
            x.occurrence < today() ? h('span', { class: 'pill bad' }, x.occurrence) : x.occurrence, `${x.interval_months} mo`, [x.team, x.technician].filter(Boolean).join(' / '), x.est_hours];
        if (writer) cells.push(h('a', { class: 'btn small', href: '#/medicore-ai?asset_id=' + x.asset_id + '&source=pm-planner' }, 'Ask MediCore AI'));
        const tr = h('tr', { class: st.selected.has(k) ? 'selected' : '' }, writer ? h('td', { class: 'sel' }, cb) : null, cells.map(c => h('td', {}, c)));
        return tr;
      }));
    }
    drawRows();
    listHost.replaceChildren(r.rows.length ? h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, writer ? h('th', { class: 'sel' }, headBox) : null, head.map(x => h('th', {}, x)))), tbody))
      : h('div', { class: 'card muted' }, unsched ? 'Every active asset that matches the filters has a PM schedule.' : 'No PMs here for these filters.'),
    h('div', { class: 'pager' }, h('span', { class: 'muted' }, `${r.total ? st.offset + 1 : 0}–${Math.min(st.offset + st.limit, r.total)} of ${r.total}`),
      h('button', { class: 'btn small', disabled: st.offset === 0, onclick: () => { st.offset = Math.max(0, st.offset - st.limit); refreshList(); } }, '‹ Prev'),
      h('button', { class: 'btn small', disabled: st.offset + st.limit >= r.total, onclick: () => { st.offset += st.limit; refreshList(); } }, 'Next ›')));
    drawBar();
  }
  const count = () => (st.allMatching ? st.total : st.selected.size);
  function drawBar() {
    const n = count();
    bar.style.display = n ? '' : 'none';
    const pageAll = st.rows.length && st.rows.every(x => st.selected.has(keyOf(x)));
    const unsched = st.tab === 'unscheduled';
    bar.replaceChildren(h('strong', {}, `${n} ${unsched ? 'asset' : 'PM'}${n === 1 ? '' : 's'} selected`),
      !st.allMatching && pageAll && st.total > st.rows.length ? h('a', { href: '#', onclick: ev => { ev.preventDefault(); st.allMatching = true; drawBar(); } }, `Select all ${st.total} matching`) : null,
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn small primary', onclick: () => moveDialog(unsched) }, unsched ? 'Schedule into a month…' : 'Move to month…'),
      h('button', { class: 'btn small', onclick: () => { clearSel(); refreshList(); } }, 'Clear'));
  }

  // ---- move / schedule dialog with before/after preview ----
  async function moveDialog(unsched) {
    const n = count();
    const monthSel = h('select', {}, fc.months.map(m => h('option', { value: m.month }, `${monthLabel(m.month, true)} — ${m.count} PMs`)));
    // Suggest the lightest month.
    const lightest = fc.months.reduce((a, b) => (b.count < a.count ? b : a), fc.months[0]);
    monthSel.value = lightest.month;
    const modes = [['spread', 'Spread evenly across the working days of the month'], ['keep', 'Keep each PM\'s day of the month'], ['date', 'All on one date:']];
    let mode = 'spread';
    const dateInp = h('input', { type: 'date', style: 'width:auto', disabled: true });
    const radios = modes.filter(([v]) => !unsched || v !== 'keep').map(([v, l]) => h('label', { class: 'check', style: 'padding:0' },
      h('input', { type: 'radio', name: 'pmode', value: v, checked: v === mode, onchange: () => { mode = v; dateInp.disabled = v !== 'date'; } }), l, v === 'date' ? [' ', dateInp] : null));
    const intervalInp = unsched ? h('input', { type: 'number', min: 1, placeholder: 'from model', style: 'width:8rem' }) : null;
    const reason = h('textarea', { rows: 2, placeholder: 'Required when PMs move later than their due date plus grace period (a deferral). Recorded in the audit trail.' });
    const preview = h('div');
    const body = h('div', { class: 'stack form' },
      h('p', {}, unsched ? `Create PM schedules for ${n} asset(s), first due in:` : `Move ${n} PM(s) so they fall in:`),
      monthSel, h('div', { class: 'stack' }, radios),
      unsched ? h('div', {}, h('label', {}, 'PM interval (months)'), intervalInp, h('div', { class: 'hint' }, 'Leave blank to use each model\'s PM interval.')) : null,
      !unsched ? h('div', {}, h('label', {}, `Reason${isMgr ? '' : ' (moving PMs past their grace period needs a supervisor)'}`), reason) : null,
      h('div', { class: 'small muted' }, unsched ? '' : 'Each schedule\'s whole cycle shifts by the same amount, so later PMs move too.'),
      preview);
    const payload = extra => {
      const p = { target_month: monthSel.value, day_mode: mode, date: dateInp.value || undefined, forecast: fq(), ...extra };
      if (unsched) {
        Object.assign(p, st.allMatching ? { filter: listQuery() } : { asset_ids: [...st.selected.values()].map(x => x.asset_id) });
        if (intervalInp.value) p.interval_months = Number(intervalInp.value);
      } else {
        Object.assign(p, st.allMatching ? { filter: listQuery() } : { items: [...st.selected.values()].map(x => ({ schedule_id: x.id, from: x.occurrence })) });
        p.reason = reason.value;
      }
      return p;
    };
    const url = unsched ? '/api/pm/schedule-assets' : '/api/pm/reschedule';
    const doPreview = async () => {
      preview.replaceChildren(h('div', { class: 'muted' }, 'Calculating…'));
      try {
        const r = await api('POST', url, payload({ dry_run: true }));
        const [bt0] = balanceText(fc.balance_cv); const [bt1, bc1] = balanceText(r.after.balance_cv);
        preview.replaceChildren(h('div', { class: 'card', style: 'margin:0' },
          h('div', { class: 'toolbar' }, h('strong', {}, 'Before / after'), h('span', { class: 'pill' }, `before: ${bt0} (${fc.balance_cv}%)`), h('span', { class: `pill ${bc1}` }, `after: ${bt1} (${r.after.balance_cv}%)`)),
          planChart(fc, { measure: st.measure, after: r.after }),
          h('div', { class: 'small', style: 'margin-top:.4rem' }, unsched ? `${r.created} schedule(s) would be created.` : `${r.moved} PM(s) would move${r.unchanged ? `, ${r.unchanged} already there` : ''}${r.later ? `, ${r.later} past their grace period (deferral)` : ''}.`,
            r.skipped.length ? h('div', { class: 'banner warn', style: 'margin-top:.4rem' }, `${r.skipped.length} skipped: `, r.skipped.slice(0, 5).map(s => `${s.asset_tag || '#' + s.schedule_id} (${s.reason})`).join('; '), r.skipped.length > 5 ? '…' : '') : null)));
        return r;
      } catch (e) { preview.replaceChildren(h('div', { class: 'banner bad' }, e.message)); return null; }
    };
    const ok = await modal(unsched ? 'Schedule PMs into a month' : 'Move PMs to a month', body, [
      { label: 'Cancel', value: null },
      { label: 'Preview', action: async () => { await doPreview(); return false; } },
      { label: unsched ? 'Create schedules' : 'Move PMs', cls: 'primary', action: async () => {
        const r = await api('POST', url, payload({}));
        toast(unsched ? `${r.created} PM schedule(s) created` : `${r.moved} PM(s) moved to ${monthLabel(monthSel.value, true)}`);
        if (r.skipped?.length) toast(`${r.skipped.length} skipped`, true);
        return true;
      } }], { wide: true, onOpen: () => setTimeout(doPreview, 50) });
    if (ok) { clearSel(); await refreshChart(); await refreshList(); }
  }

  async function refreshAll() { st.offset = 0; clearSel(); await refreshChart(); await refreshList(); }

  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'PM Planner'), h('div', { class: 'muted' }, 'Forecast of scheduled preventive maintenance, month by month. Spread the work evenly and move PMs between months.')),
      h('div', { class: 'actions' }, horizon, measureSel, isMgr ? h('button', { class: 'btn', onclick: () => pmProgressDialog(thisMonth).catch(fail) }, '✉ Email PM progress…') : null, h('a', { class: 'btn', href: '#/list/pm_schedules' }, 'PM Schedules'))),
    filters, stats, h('div', { class: 'card' }, chartHost), tabs, bar, listHost);
  await refreshChart();
  await refreshList();
}

function viewScan(el) {
  const inp = h('input', { type: 'text', placeholder: 'Asset tag, control # or serial #', autofocus: true });
  const video = h('video', { playsinline: true, muted: true, class: 'scan-video', style: 'display:none' });
  const frame = h('div', { class: 'scan-frame' }, video, h('div', { class: 'hud-beam' }), h('i', { class: 'c tl' }), h('i', { class: 'c tr' }), h('i', { class: 'c bl' }), h('i', { class: 'c br' }));
  const msg = h('div', { class: 'muted small' });
  const result = h('div', { class: 'stack' });
  let busy = false; let round = null;
  const startRound = () => {
    stop(); if (window.MCVoice) MCVoice.stopSpeaking();
    round = MCVoice.patrol({ lang: currentUiLanguage(), api, onOpenDevice: (id) => { round.stop(); location.hash = `#/assets/${id}`; } });
    el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, translateUiText('Device round')),
      h('div', { class: 'muted small' }, translateUiText('Walk between devices. Each one is recognised and announced.')))), round.el);
    window.addEventListener('hashchange', () => round && round.stop(), { once: true });
  };
  const find = async code => {
    if (busy) return;
    const m = String(code).match(/[?&]asset=([^&#]+)/);
    if (m) code = decodeURIComponent(m[1]); // a scanned label QR link
    busy = true;
    try {
      const r = await api('GET', '/api/lookup/asset?' + qs({ code }));
      stop();
      const hud = scanHud(); result.replaceChildren(hud.el);
      beep(660, .08);
      const [{ row }, brief] = await Promise.all([api('GET', `/api/e/assets/${r.id}`), briefingCard(r.id, false), hud.run()]);
      msg.textContent = '';
      beep(990, .12); try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch { /* ignore */ }
      const eng = window.MCVoice ? MCVoice.copilot({ lang: currentUiLanguage(), api, assetId: r.id, assetName: `${row.asset_tag} · ${row.description || ''}`, title: translateUiText('Talk to the engineer'), onChange: () => find(code) }) : null;
      result.replaceChildren(assetSummaryCard(row), brief.el, eng ? eng.el : null);
      result.classList.add('reveal'); brief.start();
    } catch (e) { msg.textContent = e.message; } finally { busy = false; }
  };
  let stream = null; let timer = null;
  const stop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); clearInterval(timer); stream = null; frame.classList.remove('live'); };
  const camera = async () => {
    if (!('BarcodeDetector' in window)) { msg.textContent = 'This browser does not support camera barcode scanning. Use a USB/Bluetooth barcode scanner (it types into the box) or enter the tag.'; return; }
    try {
      const det = new window.BarcodeDetector();
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; video.style.display = ''; frame.classList.add('live'); await video.play();
      msg.textContent = 'Point the camera at the asset barcode or QR code…';
      timer = setInterval(async () => {
        const codes = await det.detect(video).catch(() => []);
        if (codes[0]) {
          let v = codes[0].rawValue;
          const m = v.match(/[?&]asset=([^&]+)/); if (m) v = decodeURIComponent(m[1]);
          find(v);
        }
      }, 400);
    } catch (e) { msg.textContent = `Camera unavailable: ${e.message}. Camera access requires HTTPS on remote devices.`; }
  };
  window.addEventListener('hashchange', stop, { once: true });
  el.replaceChildren(h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Scan / Find Asset'),
      h('div', { class: 'muted small' }, 'Scan the equipment QR code, then report a fault or open its record.'))),
    h('div', { class: 'scan-layout' },
      h('div', { class: 'card stack scan-input' },
        h('form', { class: 'toolbar', onsubmit: e => { e.preventDefault(); find(inp.value.trim()); } }, inp, h('button', { class: 'btn primary' }, 'Find')),
        h('button', { class: 'btn scan-cam', onclick: camera }, icon('scan', 18), ' ', translateUiText('Scan with camera')),
        window.MCVoice ? h('button', { class: 'btn', type: 'button', onclick: startRound }, translateUiText('Start a device round')) : null, frame, msg),
      result));
}

// Spoken status of a scanned device: what is happening with it now, read aloud by the browser's own voice.
async function briefingCard(assetId) {
  const lang = currentUiLanguage();
  const b = await api('GET', `/api/assets/${assetId}/briefing?lang=${lang}`).catch(() => null);
  if (!b) return { el: h('div'), start() {} };
  const canSpeak = 'speechSynthesis' in window;
  const speak = () => {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(b.text);
    u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    speechSynthesis.speak(u);
  };
  const voiceOn = () => { try { return localStorage.getItem('medicore.voice') !== 'off'; } catch { return true; } };
  const toggle = h('label', { class: 'small muted' }, h('input', { type: 'checkbox', checked: voiceOn() ? true : null,
    onchange: e => { try { localStorage.setItem('medicore.voice', e.target.checked ? 'on' : 'off'); } catch { /* ignore */ } } }), ' ', translateUiText('Read it aloud automatically'));
  const g = healthGauge(b.health, lang);
  const el = h('div', { class: 'card briefing' },
    h('div', { class: 'briefing-top' }, g.el, h('div', {}, h('h3', {}, translateUiText('Device briefing')),
      h('p', { class: 'briefing-text', dir: 'auto' }, b.text))),
    h('div', { class: 'toolbar' },
      canSpeak ? h('button', { class: 'btn primary', type: 'button', onclick: speak }, translateUiText('Listen')) : h('span', { class: 'muted small' }, translateUiText('This browser cannot read aloud.')),
      canSpeak ? h('button', { class: 'btn', type: 'button', onclick: () => speechSynthesis.cancel() }, translateUiText('Stop')) : null, toggle));
  return { el, start() { g.start(); if (canSpeak && voiceOn()) { try { speak(); } catch { /* the browser may need a tap first */ } } } };
}

// Condition ring: counts up to the score; tapping it lists exactly what lowered the score.
function healthGauge(hl, lang) {
  const score = hl ? hl.score : 100, R = 52, C = 2 * Math.PI * R;
  const tone = score >= 80 ? 'ok' : score >= 50 ? 'warn' : 'bad';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'gauge-svg');
  svg.innerHTML = `<circle cx="60" cy="60" r="${R}" class="g-bg"/><circle cx="60" cy="60" r="${R}" class="g-fg ${tone}" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 60 60)"/>`;
  const num = h('span', { class: 'g-num' }, '0');
  const why = h('div', { class: 'g-why', hidden: true }, (hl && hl.factors.length ? hl.factors.map(f => h('div', {}, `${f.delta}  ${lang === 'ar' ? f.ar : f.en}`)) : [h('div', {}, lang === 'ar' ? 'لا توجد ملاحظات' : 'No issues recorded')]));
  const el = h('button', { type: 'button', class: 'gauge', title: lang === 'ar' ? 'اضغط لمعرفة السبب' : 'Tap for the reason', onclick: () => { why.hidden = !why.hidden; } },
    svg, h('span', { class: 'g-label' }, num, h('small', {}, lang === 'ar' ? 'سلامة الجهاز' : 'Condition')), why);
  return { el, start() {
    const fg = svg.querySelector('.g-fg'), t0 = performance.now(), dur = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1100;
    const tick = t => { const k = dur ? Math.min(1, (t - t0) / dur) : 1, e = 1 - Math.pow(1 - k, 3);
      num.textContent = Math.round(score * e); fg.setAttribute('stroke-dashoffset', C * (1 - (score / 100) * e)); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  } };
}

// Sci-fi analysis screen shown for a moment while the device record is gathered.
function scanHud() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ar = currentUiLanguage() === 'ar';
  const steps = ar ? ['تحديد الجهاز', 'قراءة سجل الصيانة', 'فحص أوامر العمل', 'تحليل الحالة'] : ['Identifying device', 'Reading maintenance history', 'Checking work orders', 'Analysing condition'];
  const lines = steps.map(t => h('li', {}, h('span', { class: 'dot' }), t));
  const el = h('div', { class: 'card hud' }, h('div', { class: 'hud-frame' }, h('div', { class: 'hud-beam' }), h('i', { class: 'c tl' }), h('i', { class: 'c tr' }), h('i', { class: 'c bl' }), h('i', { class: 'c br' }),
    h('div', { class: 'hud-core' }, icon('scan', 56))), h('ul', { class: 'hud-steps' }, lines));
  return { el, run: () => new Promise(res => {
    const gap = reduce ? 0 : 380; let i = 0;
    const next = () => { if (i > 0) lines[i - 1].classList.add('done'); if (i >= lines.length) return setTimeout(res, reduce ? 0 : 250); lines[i].classList.add('on'); i++; setTimeout(next, gap); };
    next();
  }) };
}
// Tiny WebAudio blip so the scan feels responsive; silent if the browser blocks audio.
function beep(freq, len) {
  try {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = beep.c || (beep.c = new A()), o = c.createOscillator(), g = c.createGain();
    o.frequency.value = freq; g.gain.value = .04; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + len);
  } catch { /* ignore */ }
}

// Asset card shown after a scan: identifies the equipment and gives the two employee actions.
function assetSummaryCard(row) {
  const L = row._labels || {};
  return h('div', { class: 'card asset-found' },
    h('div', { class: 'af-head' }, h('span', { class: 'af-ic', 'aria-hidden': 'true' }, icon('hospital', 22)),
      h('div', {}, h('strong', {}, row.asset_tag || `#${row.id}`), h('div', { class: 'muted small' }, row.description || ''))),
    h('dl', { class: 'af-grid' },
      h('dt', {}, translateUiText('Status')), h('dd', {}, pill(row.status || '–')),
      h('dt', {}, translateUiText('Department')), h('dd', {}, L.department_id || '–'),
      h('dt', {}, translateUiText('Location')), h('dd', {}, row.room || '–'),
      h('dt', {}, 'Serial #'), h('dd', {}, row.serial_number || '–')),
    h('div', { class: 'af-actions' },
      h('a', { class: 'btn primary', href: `#/report/${row.id}` }, translateUiText('Report a fault')),
      h('a', { class: 'btn', href: `#/assets/${row.id}` }, translateUiText('Maintenance record'))));
}

// Employee fault report: short mobile form that creates a Service Request for this asset.
async function viewReportFault(el, id) {
  const { row } = await api('GET', `/api/e/assets/${Number(id)}`);
  const urgencyLabels = { Low: 'Low', Normal: 'Normal', High: 'High', 'Patient Care Impacted': 'Patient care impacted' };
  const urgency = h('select', {}, Object.entries(urgencyLabels).map(([v, l]) => h('option', { value: v }, translateUiText(l))));
  urgency.value = 'Normal';
  const problem = h('textarea', { required: true, rows: 4, placeholder: translateUiText('Describe the problem: what happened, what you see…') });
  const name = h('input', { type: 'text', required: true, value: S.user.full_name || '' });
  const email = h('input', { type: 'email', required: true, value: S.user.email || '' });
  const phone = h('input', { type: 'text', placeholder: translateUiText('Phone / extension') });
  const msg = h('div', { class: 'banner warn', style: 'display:none' });
  const submit = h('button', { class: 'btn primary report-submit', type: 'submit' }, translateUiText('Send report'));
  const form = h('form', { class: 'card stack report-form', onsubmit: async e => {
    e.preventDefault();
    if (!problem.value.trim()) { msg.style.display = ''; msg.textContent = translateUiText('Please describe the problem.'); return; }
    submit.disabled = true; msg.style.display = 'none';
    try {
      const r = await api('POST', '/api/e/service_requests', {
        asset_id: row.id, asset_text: row.asset_tag || '', problem: problem.value.trim(), urgency: urgency.value,
        requester_name: name.value.trim(), requester_email: email.value.trim(), requester_phone: phone.value.trim(),
        department_id: row.department_id || null, room: row.room || '',
      });
      el.replaceChildren(reportSentCard(r.row));
    } catch (err) { msg.style.display = ''; msg.textContent = err.message; submit.disabled = false; }
  } },
    h('label', {}, translateUiText('Urgency'), urgency),
    h('label', {}, translateUiText('Problem'), problem),
    h('div', { class: 'two-col' }, h('label', {}, translateUiText('Your name'), name), h('label', {}, 'Email', email)),
    h('label', {}, translateUiText('Phone / extension'), phone),
    msg, submit);
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, translateUiText('Report a fault')),
      h('div', { class: 'muted small' }, `${row.asset_tag || ''} · ${row.description || ''}`))),
    h('div', { class: 'report-layout' }, assetSummaryCard(row), form));
}

function reportSentCard(sr) {
  return h('div', { class: 'card report-sent' },
    h('div', { class: 'rs-ic', 'aria-hidden': 'true' }, '\u2713'),
    h('h1', {}, translateUiText('Report sent')),
    h('p', { class: 'muted' }, `${translateUiText('Request')} ${sr.request_number || ''} — ${translateUiText('The biomedical engineering team will review it.')}`),
    h('div', { class: 'af-actions' },
      h('a', { class: 'btn primary', href: '#/list/service_requests' }, translateUiText('Track my reports')),
      h('a', { class: 'btn', href: '#/scan' }, translateUiText('Scan another asset'))));
}

const LABEL_SIZES = {
  small: { label: '2" × 1" (thermal)', w: 2, h: 1 },
  standard: { label: '2.25" × 1.25" (thermal)', w: 2.25, h: 1.25 },
  large: { label: '3" × 2"', w: 3, h: 2 },
  sheet: { label: '2.625" × 1" (Avery 5160 / 30 per sheet)', w: 2.625, h: 1, sheet: true },
};
const portalUrl = tag => `${(S.meta.labels.public_url || location.origin).replace(/\/+$/, '')}/portal?asset=${encodeURIComponent(tag)}`;

async function viewLabels(el, params) {
  let printCopies = Math.max(1, Math.min(100, Number(params.copies) || 1));
  let r;
  if (params.request) {
    const job = await api('GET', `/api/label-requests/${Number(params.request)}/preview`);
    printCopies = job.quantity;
    r = { rows: await Promise.all(job.asset_ids.map(i => api('GET', `/api/e/assets/${i}`).then(x => x.row))) };
  } else if (params.ids) {
    r = { rows: await Promise.all(params.ids.split(',').map(i => api('GET', `/api/e/assets/${i}`).then(x => x.row))) };
  } else {
    r = await api('GET', '/api/e/assets?' + qs({ view: params.view, limit: 1000 }));
  }
  // Defaults come from Settings; choices made here are remembered on this device.
  const saved = JSON.parse(localStorage.getItem('libre.labels') || '{}');
  const opt = { code: S.meta.labels.code, qr_content: S.meta.labels.qr_content, size: S.meta.labels.size, perPage: false, ...saved };
  if (!LABEL_SIZES[opt.size]) opt.size = 'standard';
  const sel = (key, options) => {
    const s = h('select', { style: 'width:auto' }, Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
    s.value = opt[key];
    s.addEventListener('change', () => { opt[key] = s.value; save(); render(); });
    return s;
  };
  const perPage = h('input', { type: 'checkbox', checked: opt.perPage, onchange: () => { opt.perPage = perPage.checked; save(); render(); } });
  const save = () => localStorage.setItem('libre.labels', JSON.stringify(opt));
  const sheet = h('div', { class: 'label-sheet' });
  const warn = h('div');
  const pageStyle = h('style');

  function label(a) {
    const tag = a.asset_tag || String(a.id);
    const qrText = opt.qr_content === 'url' ? portalUrl(tag) : tag;
    const sz = LABEL_SIZES[opt.size];
    const qr = opt.code !== 'barcode' ? h('div', { class: 'qr', html: window.LibreQR.svg(qrText, { ecl: 'M', border: 2 }) }) : null;
    const bar = opt.code !== 'qr' ? h('div', { class: 'bar', html: window.LibreBarcode.svg(tag) }) : null;
    const text = h('div', { class: 'txt' }, h('div', { class: 'org' }, S.meta.org_name), h('div', { class: 'model' }, a._labels?.model_id || a.description || ''),
      opt.code === 'barcode' ? bar : null, h('div', { class: 'tag' }, tag), h('div', { class: 'sn' }, `SN ${a.serial_number || '-'}`),
      opt.code !== 'barcode' && opt.qr_content === 'url' ? h('div', { class: 'hint' }, 'Scan for service') : null);
    // QR + barcode: QR and text on top, barcode across the full label width (narrow bars do not scan).
    const body = opt.code === 'both' ? [h('div', { class: 'top' }, qr, text), bar] : [qr, text];
    return h('div', { class: `asset-label code-${opt.code}`, style: `width:${sz.w}in;height:${sz.h}in` }, ...body);
  }
  function render() {
    const sz = LABEL_SIZES[opt.size];
    sheet.className = 'label-sheet' + (opt.perPage ? ' per-page' : '') + (sz.sheet ? ' avery' : '');
    pageStyle.textContent = opt.perPage ? `@media print { @page { size: ${sz.w}in ${sz.h}in; margin: 0; } }` : '';
    sheet.replaceChildren(...r.rows.flatMap(asset => Array.from({ length: printCopies }, () => label(asset))));
    const host = (S.meta.labels.public_url || location.origin);
    warn.replaceChildren(opt.code !== 'barcode' && opt.qr_content === 'url' && /\/\/(localhost|127\.|\[::1\])/.test(host)
      ? h('div', { class: 'banner warn' }, `QR codes will point to ${host}, which phones cannot reach. An administrator should set Settings → Public URL to the address staff use (e.g. https://cmms.hospital.org).`) : '');
  }
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Asset Labels'), h('div', { class: 'muted small' }, `${r.rows.length} asset(s) · ${printCopies} copy/copies each`)),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/label-requests' }, 'Print station queue'),
        params.request ? h('button', { class: 'btn primary', onclick: () => window.print() }, 'Print approved labels') : null)),
    h('div', { class: 'card toolbar no-print', style: 'align-items:flex-end' },
      h('div', {}, h('label', { class: 'small muted' }, 'Code type'), sel('code', { qr: 'QR code', barcode: 'Barcode (Code 128)', both: 'QR code + barcode' })),
      h('div', {}, h('label', { class: 'small muted' }, 'QR code contains'), sel('qr_content', { url: 'Service request link (any phone camera)', tag: 'Asset tag only' })),
      h('div', {}, h('label', { class: 'small muted' }, 'Label size'), sel('size', Object.fromEntries(Object.entries(LABEL_SIZES).map(([k, v]) => [k, v.label])))),
      h('label', { class: 'check', style: 'padding-bottom:.5rem' }, perPage, 'One label per page (thermal label printer)'),
      !params.request && ['admin', 'supervisor', 'technician'].includes(S.user.role) ? h('div', { class: 'label-request-controls' },
        h('label', {}, 'Copies per asset', h('input', { type: 'number', min: 1, max: 100, value: '1', id: 'label-copies' })),
        h('label', {}, 'Priority', h('select', { id: 'label-priority' }, h('option', { value: 'Normal' }, 'Normal'), h('option', { value: 'High' }, 'High'), h('option', { value: 'Urgent' }, 'Urgent'))),
        h('button', { class: 'btn primary', onclick: async () => {
          const copies = Number($('#label-copies').value);
          if (!Number.isInteger(copies) || copies < 1 || copies > 100) return toast('Copies must be between 1 and 100', true);
          const result = await api('POST', '/api/label-requests', { asset_ids: r.rows.map(x => x.id), quantity: copies, priority: $('#label-priority').value }).catch(fail);
          if (result) { toast(`Print request #${result.id} submitted by ${result.requested_by_name}`); go('#/label-requests'); }
        } }, 'Request hospital printing')) : null),
    h('div', { class: 'no-print' }, warn,
      h('div', { class: 'banner info' }, `${S.meta.labels.printer_station || 'MediCore Hospital Print Station'} · ${S.meta.labels.material_spec || 'Industrial PET/polyester + permanent acrylic adhesive + resin thermal-transfer ribbon'}. Validate the chosen stock against hospital disinfectants before procurement.`)), pageStyle, sheet);
  render();
}

async function viewLabelRequests(el) {
  const result = await api('GET', '/api/label-requests');
  const rows = result.rows || [];
  const manager = ['admin', 'supervisor'].includes(S.user.role);
  const station = h('input', { type: 'text', value: S.meta.labels.printer_station || 'MediCore Hospital Print Station' });
  const cards = rows.map(row => {
    const assetIds = row.asset_ids || JSON.parse(row.asset_ids_json || '[]');
    const preview = manager && ['Printing', 'Printed'].includes(row.status)
      ? h('button', { class: 'btn small primary', onclick: () => {
        const query = new URLSearchParams({ ids: assetIds.join(','), copies: String(row.quantity), request: String(row.id) });
        window.open('/#/labels?' + query.toString(), '_blank', 'noopener');
      } }, 'Print preview') : null;
    const actions = [];
    if (manager && row.status === 'Pending') {
      actions.push(h('button', { class: 'btn small primary', onclick: async () => { await api('POST', `/api/label-requests/${row.id}/action`, { action: 'approve' }); toast('Request approved'); route(); } }, 'Approve'));
      actions.push(h('button', { class: 'btn small danger', onclick: async () => { await api('POST', `/api/label-requests/${row.id}/action`, { action: 'reject' }); toast('Request rejected'); route(); } }, 'Reject'));
    }
    if (manager && row.status === 'Approved') actions.push(h('button', { class: 'btn small', onclick: async () => { await api('POST', `/api/label-requests/${row.id}/action`, { action: 'start', station_name: station.value }); toast('Print job started'); route(); } }, 'Start printing'));
    if (manager && row.status === 'Printing') actions.push(h('button', { class: 'btn small', onclick: async () => { await api('POST', `/api/label-requests/${row.id}/action`, { action: 'printed' }); toast('Print completion recorded'); route(); } }, 'Confirm printed'));
    if (manager && row.status === 'Printed') actions.push(h('button', { class: 'btn small', onclick: async () => { await api('POST', `/api/label-requests/${row.id}/action`, { action: 'printed' }); toast('Reprint recorded'); route(); } }, 'Record reprint'));
    return h('div', { class: 'card label-request-card' },
      h('div', { class: 'section-title' }, `Request #${row.id}`, pill(row.status)),
      h('div', { class: 'fields' },
        h('div', {}, h('div', { class: 'k' }, 'Requested by'), h('strong', {}, row.requested_by_name), h('div', { class: 'small muted' }, '@' + row.requested_by_username)),
        h('div', {}, h('div', { class: 'k' }, 'Assets'), h('strong', {}, row.asset_count), h('div', { class: 'small muted' }, (row.asset_tags || []).join(', '))),
        h('div', {}, h('div', { class: 'k' }, 'Copies per asset'), h('strong', {}, row.quantity)),
        h('div', {}, h('div', { class: 'k' }, 'Priority'), pill(row.priority)),
        h('div', {}, h('div', { class: 'k' }, 'Department(s)'), row.department_summary || '—'),
        h('div', {}, h('div', { class: 'k' }, 'Submitted'), dt(row.created_at)),
        h('div', {}, h('div', { class: 'k' }, 'Print station'), row.station_name),
        h('div', {}, h('div', { class: 'k' }, 'Label material'), row.label_material || '—')),
      row.approved_by_name ? h('div', { class: 'small muted' }, 'Approved by ' + row.approved_by_name) : null,
      row.printed_by_name ? h('div', { class: 'small muted' }, 'Printed by ' + row.printed_by_name + ' · ' + dt(row.printed_at) + ' · Reprints: ' + row.reprint_count) : null,
      h('div', { class: 'actions' }, preview, ...actions));
  });
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'QR label print requests'), h('div', { class: 'muted' }, 'Requests from staff are reviewed and printed at the shared workstation inside the hospital.')),
      h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/list/assets' }, 'Equipment'), h('a', { class: 'btn', href: '#/labels?view=active' }, 'Create labels'))),
    manager ? h('div', { class: 'card form' }, h('h2', {}, 'Hospital print station'), h('label', {}, 'Printer station name', station),
      h('p', { class: 'muted small' }, 'Use this page on the Windows workstation physically connected to the hospital thermal-transfer label printer. The browser print dialog sends the approved label sheet to the printer selected by the operator.')) : null,
    h('div', { class: 'banner info' }, 'Recommended label stock: industrial PET/polyester face stock, permanent acrylic adhesive and resin thermal-transfer ribbon. Confirm resistance to the hospital’s actual disinfectants, moisture, heat and abrasion using sample labels before bulk purchase.'),
    cards.length ? cards : h('div', { class: 'card muted' }, 'No print requests yet.'));
}

function viewAbout(el) {
  el.replaceChildren(h('div', { class: 'card', style: 'max-width:720px' }, h('h1', {}, 'MediCore'), h('p', { class: 'muted' }, 'Healthcare Technology Management · Biomedical Equipment Management'),
    h('p', {}, `Version ${S.meta.version}`),
    h('p', {}, 'MediCore provides a clear, branded workspace for healthcare technology management and medical equipment service.'),
    h('p', {}, 'This edition is based on Libre CMMS. Copyright © 2026 CreativeMed LLC. Licensed under the GNU Affero General Public License v3.0 or later. This program comes with ABSOLUTELY NO WARRANTY. The source code is available to all users of this server under the terms of the AGPL.'),
    h('p', { class: 'muted small' }, 'The underlying platform supports regulatory documentation but does not by itself establish compliance with any standard. Results, signatures and automated recommendations must be reviewed by qualified personnel.')));
}


 

 

 

 
// Explainable engineering prioritization over existing CMMS evidence.
// The rules are transparent and read-only; the points are not a prediction.
async function viewEngineeringReview(el) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading engineering review…'));
  try {
    const [facilities, departments] = await Promise.all([
      api('GET', '/api/e/facilities?limit=500'),
      api('GET', '/api/e/departments?limit=1000'),
    ]);
    const facility = h('select', {}, h('option', { value: '' }, 'All facilities'),
      ...(facilities.rows || []).map(x => h('option', { value: x.id }, x.name)));
    const department = h('select', {}, h('option', { value: '' }, 'All departments'));
    const refreshDepartments = () => department.replaceChildren(
      h('option', { value: '' }, 'All departments'),
      ...(departments.rows || []).filter(x => !facility.value || String(x.facility_id) === facility.value)
        .map(x => h('option', { value: x.id }, x.name))
    );
    facility.addEventListener('change', () => { refreshDepartments(); load(); });
    department.addEventListener('change', load);
    const results = h('div');
    const summary = report => {
      const s = report.summary || {};
      return h('div', { class: 'kpis' },
        h('div', { class: 'kpi bad' }, h('div', { class: 'v' }, s.immediate_review || 0), h('div', { class: 'l' }, 'Immediate review')),
        h('div', { class: 'kpi warn' }, h('div', { class: 'v' }, s.high_review || 0), h('div', { class: 'l' }, 'High review')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.review || 0), h('div', { class: 'l' }, 'Review')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.monitor || 0), h('div', { class: 'l' }, 'Monitor')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.routine || 0), h('div', { class: 'l' }, 'Routine'))
      );
    };
    async function openDecisionDialog(item) {
      const decision = h('select', {},
        ...['Action Planned', 'Deferred', 'Not Applicable', 'Escalated', 'More Information Required']
          .map(value => h('option', { value }, value)));
      const notes = h('textarea', { rows: 5, placeholder: 'Record the engineering rationale and next review or follow-up.' });
      const saved = await modal('Record engineering decision',
        h('div', {},
          h('p', {}, (item.asset_tag || 'Asset #' + item.asset_id) + ' · ' + item.review_priority),
          h('label', {}, 'Decision'), decision,
          h('label', {}, 'Engineering rationale (required)'), notes,
          h('p', { class: 'muted small' }, 'This records the human decision only. It does not change the asset, work order or inventory.')),
        [
          { label: 'Cancel', value: null },
          { label: 'Save decision', cls: 'primary', value: 'saved', action: async () => {
            if (notes.value.trim().length < 5) { toast('Enter at least five characters of engineering rationale.', true); return false; }
            await api('POST', '/api/medicore/engineering-review/decisions', {
              asset_id: item.asset_id,
              decision: decision.value,
              notes: notes.value.trim(),
              work_order_id: ['Action Planned', 'Escalated'].includes(decision.value) ? (item.open_work_order_id || undefined) : undefined,
            });
            toast('Engineering decision saved');
            return true;
          } },
        ], { wide: true });
      if (saved === true) await load();
    }

    async function load() {
      results.replaceChildren(h('div', { class: 'boot' }, 'Updating engineering review…'));
      try {
        const data = await api('GET', '/api/medicore/engineering-review?' + qs({
          facility_id: facility.value || undefined,
          department_id: department.value || undefined,
        }));
        const cards = data.items.map(item => {
          const evidence = item.evidence.length ? h('ul', {},
            ...item.evidence.map(ev => h('li', {},
              h('strong', {}, ev.label + ' · +' + ev.points),
              h('div', { class: 'muted small' }, ev.detail || 'Recorded in CMMS'))))
            : h('p', { class: 'muted' }, 'No active evidence triggers.');
          const recommendations = h('ol', {},
            ...item.recommendations.map(x => h('li', {}, x)));
          const trend = item.maintenance_trend || {};
          const trendSignals = (trend.signals || []).length
            ? h('ul', {}, ...(trend.signals || []).map(signal =>
                h('li', {}, h('strong', {}, signal.label), h('div', { class: 'muted small' }, signal.detail))))
            : h('p', { class: 'muted small' }, 'No repeated pattern detected in the available history.');
          const trendPanel = h('div', { class: 'card' },
            h('div', { class: 'page-head' },
              h('h3', {}, 'Maintenance trend indicators'),
              h('span', { class: 'pill ' + (trend.status === 'Pattern To Review' ? 'warn' : '') }, trend.status || 'Insufficient History')),
            h('div', { class: 'grid g2' },
              h('div', {}, h('div', { class: 'muted small' }, 'Recent 90 days: ', Number(trend.recent_90_day_count || 0)),
                h('div', { class: 'muted small' }, 'Previous 90 days: ', Number(trend.preceding_90_day_count || 0))),
              h('div', {}, h('div', { class: 'muted small' }, 'Most repeated failure code: ', trend.most_repeated_failure_code_365_days || 'Not recorded'),
                h('div', { class: 'muted small' }, 'Occurrences in 365 days: ', Number(trend.most_repeated_failure_code_count_365_days || 0)))),
            trendSignals,
            h('p', { class: 'muted small' }, 'Descriptive history only — not a failure prediction.'));
          const workLink = item.open_work_order_id
            ? h('a', { class: 'btn primary', href: '#/work_orders/' + item.open_work_order_id },
                'Open ' + (item.open_work_order_number || 'active work order'))
            : h('a', { class: 'btn primary', href: '#/work_orders/new?' + qs({
                asset_id: item.asset_id,
                department_id: item.department_id || undefined,
                type: 'Inspection',
                problem: ('MediCore engineering review: ' + item.evidence.map(x => x.label).join('; ')).slice(0, 900),
              }) }, 'Prepare work order');
          return h('article', { class: 'card' },
            h('div', { class: 'page-head' },
              h('div', {}, h('h2', {}, item.asset_tag || ('Asset #' + item.asset_id)),
                h('div', { class: 'muted small' }, [
                  item.manufacturer, item.model || item.asset_description, item.device_category,
                  item.facility, item.department,
                ].filter(Boolean).join(' · '))),
              h('div', { class: 'actions' },
                h('span', { class: 'pill ' + (item.review_priority === 'Immediate Review' ? 'bad' : item.review_priority === 'High Review' ? 'warn' : '') }, item.review_priority),
                h('span', { class: 'pill' }, item.priority_points + ' points'))),
            h('div', { class: 'grid g2' },
              h('div', {}, h('div', { class: 'muted small' }, 'Current asset register condition'),
                h('p', {}, item.asset_status || 'Not recorded'),
                h('div', { class: 'muted small' }, 'Criticality: ' + (item.asset_criticality || 'Not recorded')),
                h('div', { class: 'muted small' }, 'Latest completed round: ' + (item.latest_round_status || 'No completed round'))),
              h('div', {}, h('div', { class: 'muted small' }, 'Maintenance context'),
                h('p', {}, 'Overdue PM schedules: ' + item.overdue_pm_count),
                h('p', {}, 'Open recall associations: ' + item.open_recall_count),
                h('p', {}, 'Registered risk score: ' + (item.asset_risk_score == null ? 'Not entered' : item.asset_risk_score + ' / 20')))),
            trendPanel,
            h('div', { class: 'grid g2' },
              h('div', {}, h('h3', {}, 'Evidence used'), evidence),
              h('div', {}, h('h3', {}, 'Suggested engineering actions'), recommendations)),
            h('div', { class: 'toolbar' },
              h('a', { class: 'btn', href: '#/assets/' + item.asset_id }, 'Open asset'),
              workLink,
              h('button', { class: 'btn', onclick: () => openDecisionDialog(item) }, 'Record engineering decision'),
              h('a', { class: 'btn', href: '#/medicore-decisions' }, 'Decision history'),
              h('a', { class: 'btn primary', href: '#/medicore-ai?asset_id=' + item.asset_id + '&source=engineering-review' }, 'Ask MediCore AI'),
              item.latest_round_date ? h('span', { class: 'muted small' }, 'Latest round: ' + item.latest_round_date) : null)
          );
        });
        const failurePatterns = data.failure_patterns || [];
        const failurePatternPanel = h('section', { class: 'card' },
          h('div', { class: 'page-head' },
            h('h2', {}, 'Failure patterns by device model'),
            h('span', { class: 'pill' }, 'Last 365 days')),
          h('p', { class: 'muted small' }, 'Completed corrective work orders grouped by recorded category, manufacturer and model. These are historical counts, not failure rates or predictions.'),
          ...(failurePatterns.length ? failurePatterns.map(group =>
            h('div', { class: 'card' },
              h('h3', {}, [group.manufacturer, group.model].filter(Boolean).join(' · ') || 'Unspecified model'),
              h('div', { class: 'muted small' }, group.category || 'Unclassified category'),
              h('ul', {}, ...(group.failure_codes || []).map(pattern =>
                h('li', {}, h('strong', {}, pattern.failure_code),
                  h('div', { class: 'muted small' },
                    pattern.completed_corrective_work_orders + ' completed work orders · ' + pattern.affected_assets + ' affected assets'))))))
            : [h('p', { class: 'muted' }, 'No coded completed corrective work orders were found in the selected period.')])
        );
        results.replaceChildren(
          summary(data),
          failurePatternPanel,
          h('div', { class: 'banner info' },
            h('strong', {}, 'Rule-based engineering decision support · version ' + data.rule_version),
            h('p', {}, 'This is an explainable deterministic rules engine, not a trained predictive AI model.'),
            h('p', {}, 'Points rank review attention only; they are not a probability, clinical risk certification or device-safety decision. Qualified human reviewers are responsible for every action.')),
          ...(cards.length ? cards : [h('div', { class: 'card muted' }, 'No matching assets were found.')])
        );
      } catch (e) {
        results.replaceChildren(h('div', { class: 'banner warn' }, e.message || 'Unable to load engineering review.'));
      }
    }
    el.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'MediCore Engineering Review'),
          h('div', { class: 'muted' }, 'Evidence-based equipment prioritization from existing CMMS records.')),
        h('div', { class: 'actions' },
          h('a', { class: 'btn', href: '#/medicore-decisions' }, 'Decision history'),
          h('a', { class: 'btn', href: '#/medicore-overview' }, 'Engineering Overview'))),
      h('div', { class: 'card toolbar' },
        h('div', {}, h('label', {}, 'Facility'), facility),
        h('div', {}, h('label', {}, 'Department'), department),
        h('button', { class: 'btn', onclick: load }, 'Refresh')),
      results
    );
    refreshDepartments();
    await load();
  } catch (e) {
    el.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'MediCore Engineering Review'),
      h('div', { class: 'banner warn' }, e.message || 'Unable to load review filters.')));
  }
}


 
async function viewEngineeringDecisionLog(el) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading engineering decision history…'));
  try {
    const data = await api('GET', '/api/medicore/engineering-review/decisions?limit=200');
    const rows = data.map(item => h('tr', {},
      h('td', {}, item.decided_at ? new Date(item.decided_at).toLocaleString() : '—'),
      h('td', {}, h('a', { href: '#/assets/' + item.asset_id }, item.asset_tag || ('Asset #' + item.asset_id))),
      h('td', {}, item.facility || '—'),
      h('td', {}, item.department || '—'),
      h('td', {}, item.decision),
      h('td', {}, item.review_priority + ' · ' + item.priority_points),
      h('td', {}, item.decided_by || '—'),
      h('td', {}, item.wo_number ? h('a', { href: '#/work_orders/' + item.work_order_id }, item.wo_number) : '—'),
      h('td', {}, item.notes || '—'),
      h('td', {}, h('details', {},
        h('summary', {}, 'Evidence snapshot'),
        h('ul', {}, ...(item.evidence_snapshot?.evidence || []).map(ev =>
          h('li', {}, ev.label + ' · +' + ev.points + (ev.detail ? ' — ' + ev.detail : ''))))))
    ));
    el.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Engineering Decision Log'),
          h('div', { class: 'muted' }, 'Human-reviewed decisions captured against the evidence available at the time of review.')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', onclick: () => viewEngineeringDecisionLog(el) }, 'Refresh'),
          h('a', { class: 'btn primary', href: '#/medicore-engineering-review' }, 'Engineering Review'))),
      h('div', { class: 'card' },
        h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, ['Date', 'Asset', 'Facility', 'Department', 'Decision', 'Priority at decision', 'Reviewer', 'Work order', 'Rationale', 'Evidence'].map(x => h('th', {}, x)))),
          h('tbody', {}, rows.length ? rows : [h('tr', {}, h('td', { colspan: '10', class: 'muted' }, 'No engineering decisions have been recorded.'))])))),
      h('p', { class: 'muted small' }, 'Decision history records the human reviewer’s rationale and a snapshot of the rule evidence. It is not an automatic authorization to repair, release or return equipment to clinical use.')
    );
  } catch (e) {
    el.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'Engineering Decision Log'),
      h('div', { class: 'banner warn' }, e.message || 'Unable to load decision history.')));
  }
}


 
// Conversational assistant. Replies come from the server; proposed changes are shown as
// cards and change nothing until the user presses Confirm on each one.
function viewMediCoreChat(el) {
  const history = [];
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
  const input = h('textarea', { class: 'input chat-input', rows: 3, maxlength: 1500, placeholder: translateUiText('Ask about open work orders, out-of-service equipment, overdue maintenance…') });
  const send = h('button', { class: 'btn primary' }, translateUiText('Send'));
  const note = h('div', { class: 'muted small' }, translateUiText('MediCore AI can propose changes. Nothing changes until you confirm each proposed change.'));
  const bubble = (role, text) => {
    const node = h('div', { class: 'bubble ' + role }, text);
    log.append(node);
    log.scrollTop = log.scrollHeight;
    return node;
  };
  const actionCard = (action) => {
    const status = h('div', { class: 'muted small' });
    const confirm = h('button', { class: 'btn primary small' }, translateUiText('Confirm'));
    const dismiss = h('button', { class: 'btn small' }, translateUiText('Dismiss'));
    confirm.onclick = async () => {
      confirm.disabled = dismiss.disabled = true;
      try {
        const r = await api('POST', '/api/assistant/execute', { action: { type: action.type, params: action.params } });
        status.textContent = translateUiText('Done: ') + (r.summary || action.summary);
        toast(translateUiText('Change saved.'));
      } catch (e) {
        status.textContent = e.message;
        confirm.disabled = dismiss.disabled = false;
      }
    };
    dismiss.onclick = () => { card.remove(); };
    const card = h('div', { class: 'action-card' },
      h('div', { class: 'action-title' }, translateUiText('Proposed change')),
      h('div', {}, action.summary),
      h('div', { class: 'row' }, confirm, dismiss),
      status);
    return card;
  };
  const extBox = h('input', { type: 'checkbox', id: 'ext-ai' });
  const extWrap = h('label', { class: 'muted small', hidden: true }, extBox, ' ', translateUiText('Allow sending this message to the external AI provider (otherwise answered locally)'));
  const ask = async () => {
    const text = input.value.trim();
    if (text.length < 2) return;
    bubble('user', text);
    input.value = '';
    send.disabled = true;
    const thinking = bubble('assistant muted', translateUiText('Thinking…'));
    try {
      const r = await api('POST', '/api/assistant/chat', { message: text, history: history.slice(-16), external_ai_consent: !!(extBox && extBox.checked) });
      if (extWrap) extWrap.hidden = !r.external_available;
      thinking.remove();
      bubble('assistant', r.reply);
      for (const a of r.actions || []) log.append(actionCard(a));
      if (r.card) log.append(h('div', { class: 'ai-card' }, h('b', {}, `${r.card.name || ''} · ${r.card.manufacturer || ''} ${r.card.model || ''}`),
        r.card.risk_class ? h('span', { class: 'pill' }, r.card.risk_class) : null, r.card.criticality ? h('span', { class: 'pill' }, r.card.criticality) : null,
        r.card.pm_interval_months ? h('span', { class: 'pill' }, `PM ${r.card.pm_interval_months}m`) : null, r.card.recalls_total ? h('span', { class: 'pill bad' }, `${r.card.recalls_total} recalls`) : null));
      log.querySelectorAll('.ai-chips').forEach(x => x.remove());
      if ((r.suggestions || []).length) log.append(h('div', { class: 'ai-chips' }, r.suggestions.map(sg => h('button', { type: 'button', class: 'ai-chip', onclick: () => { input.value = sg.text; input.focus(); if (!sg.fill) ask(); } }, sg.label))));
      log.scrollTop = log.scrollHeight;
      history.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply });
    } catch (e) {
      thinking.remove();
      bubble('error', e.message);
    } finally {
      send.disabled = false;
      input.focus();
    }
  };
  send.onclick = ask;
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } });
  el.replaceChildren(
    h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, translateUiText('Chat with MediCore AI')),
      h('div', { class: 'muted small' }, translateUiText('Ask questions about your equipment and maintenance, in Arabic or English.')))),
    window.MCVoice ? h('details', { class: 'voice-details' }, h('summary', {}, translateUiText('Talk to the engineer')), MCVoice.copilot({ lang: currentUiLanguage(), api, title: translateUiText('Talk to the engineer') }).el) : null,
    h('div', { class: 'card chat-card' }, log, extWrap,
      h('div', { class: 'chat-compose' }, input, send),
      note));
  bubble('assistant', translateUiText('Hello. Ask me about open work orders, out-of-service equipment or overdue maintenance.'));
}

async function viewMediCoreAiAssistant(el, params = {}) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading MediCore AI assistant…'));
  try {
    const [status, review] = await Promise.all([
      api('GET', '/api/medicore/ai/status'),
      api('GET', '/api/medicore/engineering-review'),
    ]);
    const items = review.items || [];
    const hasExternalProvider = status.external_provider_configured === true;
    const asset = h('select', { class: 'input' },
      h('option', { value: '' }, 'Select equipment'),
      ...items.map(item => h('option', { value: item.asset_id },
        [item.asset_tag, item.manufacturer, item.model, item.asset_description].filter(Boolean).join(' · '))));
    if (items.some(item => String(item.asset_id) === String(params.asset_id || ''))) asset.value = String(params.asset_id);
    const question = h('textarea', { rows: 4, maxlength: 1500, placeholder: 'Example: Based on these findings, what inspection checks should a biomedical engineer perform first?' });
    const guidancePresets = {
      general: 'Review the available equipment and maintenance evidence. Summarize the main engineering concerns, identify missing information, and suggest a prioritized verification checklist for qualified biomedical staff.',
      pm: 'Prepare an advisory preventive-maintenance planning checklist for this equipment. Include applicable checks to verify against the OEM service manual, required tools and safety precautions, documentation, and escalation criteria. Do not invent model-specific intervals or tolerances.',
      troubleshooting: 'Provide a safe, step-by-step engineering troubleshooting approach based only on the available evidence. Start with non-invasive checks, identify when the device must remain out of service, and state what information is needed before proceeding. Do not instruct bypassing alarms or protective systems.',
      safety: 'Create an advisory electrical and functional safety verification checklist appropriate to this equipment category. Distinguish visual inspection, protective-earth/leakage testing where applicable, functional checks, and required calibrated test equipment. Refer to the OEM procedure and applicable local standards; do not invent acceptance limits.',
      documentation: 'Identify the maintenance and equipment-record information that should be documented for traceability, including findings, measurements, test-equipment identification, parts, software/configuration changes, reviewer sign-off, and unresolved issues.'
    };
    const focus = h('select', { class: 'input' },
      ...[['general','General engineering review'],['pm','Preventive maintenance planning'],['troubleshooting','Troubleshooting approach'],['safety','Safety verification checklist'],['documentation','Maintenance documentation']].map(([value,label]) => h('option', { value }, label)));
    const applyFocus = () => { question.value = guidancePresets[focus.value] || guidancePresets.general; };
    focus.addEventListener('change', applyFocus);
    if (params.source === 'daily-round') question.value = 'Review the latest daily biomedical round evidence for this equipment. What engineering checks and follow-up should be considered?';
    else if (params.source === 'engineering-review') question.value = 'Explain the engineering review evidence and suggest a prioritized checklist for qualified biomedical staff to verify.';
    else if (params.source === 'pm-planner') question.value = 'Review this equipment’s preventive-maintenance context. What maintenance planning checks, documentation and engineering follow-up should be verified?';

    const output = h('div', { class: 'stack' });
    const consent = h('input', { type: 'checkbox', class: 'check' });
    const consentRow = hasExternalProvider
      ? h('label', { class: 'check-row' }, consent,
          'Optional: use the configured external AI provider for this request. I approve sending the selected equipment context and my question outside this server, and confirm the question contains no patient-identifiable information.')
      : h('div', { class: 'muted small' },
          'Offline mode only: no API key, internet connection or external data sharing is required.');
    const askButton = h('button', { class: 'btn primary', disabled: !status.enabled || !items.length, onclick: async () => {
      if (!asset.value) { toast('Select equipment first.', true); return; }
      if (question.value.trim().length < 8) { toast('Enter a specific engineering question.', true); return; }
      const useExternalProvider = hasExternalProvider && consent.checked;
      askButton.disabled = true;
      askButton.textContent = 'Preparing guidance…';
      output.replaceChildren(h('div', { class: 'muted' }, 'Preparing an advisory response from the selected equipment evidence…'));
      try {
        const result = await api('POST', '/api/medicore/ai/ask', {
          asset_id: Number(asset.value),
          question: question.value.trim(),
          external_ai_consent: useExternalProvider
        });
        output.replaceChildren(
          h('div', { class: 'card' },
            h('div', { class: 'toolbar' },
              pill(result.mode === 'external' ? 'External AI advisory' : 'Offline rules advisory'),
              h('span', { class: 'muted small' }, result.model || 'MediCore guidance')),
            h('div', { class: 'pre' }, result.answer),
            h('div', { class: 'muted small' }, 'Evidence codes: ' + (result.evidence_codes || []).join(', '))),
          h('div', { class: 'banner warn' }, result.disclaimer || 'Guidance requires qualified engineering verification.'));
      } catch (e) {
        output.replaceChildren(h('div', { class: 'banner bad' }, e.message || 'AI request failed.'));
      } finally {
        consent.checked = false;
        askButton.disabled = !status.enabled || !items.length;
        askButton.textContent = 'Ask MediCore AI';
      }
    } }, 'Ask MediCore AI');

    const configuration = hasExternalProvider
      ? h('div', { class: 'banner ok' }, 'Offline evidence guidance is always available. The external AI provider is optional and is used only when you select the consent checkbox for a request.')
      : h('div', { class: 'banner ok' }, 'MediCore offline engineering guidance is ready. It uses recorded maintenance evidence and transparent rules; it is not a generative language model and sends no data outside this server.');

    el.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'MediCore AI Assistant'),
          h('div', { class: 'muted' }, 'Engineering decision support based on the selected equipment record.')),
        h('a', { class: 'btn', href: '#/medicore-engineering-review' }, 'Engineering Review')),
      configuration,
      h('div', { class: 'card stack' },
        h('div', { class: 'banner warn' }, 'Do not enter patient names, medical record numbers, clinical notes or other patient-identifiable information. AI advice is not a safety certification or authorization to return equipment to clinical use.'),
        h('label', {}, 'Equipment'),
        asset,
        h('label', {}, 'Engineering task template'),
        focus,
        h('div', { class: 'muted small' }, 'Templates provide a starting point only. Review and edit the question before sending.'),
        h('label', {}, 'Engineering question'),
        question,
        consentRow,
        askButton,
        output)
    );
  } catch (e) {
    el.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'MediCore AI Assistant'),
      h('div', { class: 'banner bad' }, e.message || 'Unable to load the AI assistant.')));
  }
}
// Engineering Reports: read-only summaries of completed and in-progress inspection rounds.
async function viewMemeReports(el) {
  const toDate = new Date();
  const fromDate = new Date(Date.now() - 29 * 86400000);
  const fromInput = h('input', { type: 'date', value: fromDate.toISOString().slice(0, 10) });
  const toInput = h('input', { type: 'date', value: toDate.toISOString().slice(0, 10) });
  const host = h('div');
  const load = async () => {
    try {
      if (!fromInput.value || !toInput.value) return toast('Choose both report dates', true);
      const report = await api('GET', '/api/medicore/reports/rounds?' + qs({ from: fromInput.value, to: toInput.value }));
      const s = report.summary || {};
      const pct = (done, total) => total ? Math.round(done / total * 100) + '%' : '—';
      const deptRows = report.by_department.length ? report.by_department.map(r => h('tr', {},
        h('td', {}, r.facility || '—'), h('td', {}, r.department || '—'), h('td', {}, r.rounds),
        h('td', {}, r.inspected_checks + ' / ' + r.expected_checks),
        h('td', {}, pct(r.inspected_checks, r.expected_checks)),
        h('td', {}, r.needs_attention_checks), h('td', {}, r.out_of_service_checks),
        h('td', {}, r.followups_required))) :
        [h('tr', {}, h('td', { colspan: '8', class: 'muted' }, 'No round data in this date range.'))];
      const dayRows = report.by_day.length ? report.by_day.map(r => h('tr', {},
        h('td', {}, r.round_date), h('td', {}, r.rounds),
        h('td', {}, r.inspected_checks + ' / ' + r.expected_checks),
        h('td', {}, r.needs_attention_checks), h('td', {}, r.out_of_service_checks))) :
        [h('tr', {}, h('td', { colspan: '5', class: 'muted' }, 'No daily records available.'))];
      host.replaceChildren(
        h('div', { class: 'kpis' },
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.rounds ?? 0), h('div', { class: 'l' }, 'Rounds')),
          h('div', { class: 'kpi ok' }, h('div', { class: 'v' }, s.completed_rounds ?? 0), h('div', { class: 'l' }, 'Completed rounds')),
          h('div', { class: 'kpi warn' }, h('div', { class: 'v' }, s.in_progress_rounds ?? 0), h('div', { class: 'l' }, 'In-progress rounds')),
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, pct(s.inspected_checks || 0, s.expected_checks || 0)), h('div', { class: 'l' }, 'Inspection completion')),
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.operational_checks ?? 0), h('div', { class: 'l' }, 'Operational checks')),
          h('div', { class: 'kpi warn' }, h('div', { class: 'v' }, s.needs_attention_checks ?? 0), h('div', { class: 'l' }, 'Needs attention')),
          h('div', { class: 'kpi bad' }, h('div', { class: 'v' }, s.out_of_service_checks ?? 0), h('div', { class: 'l' }, 'Out of service')),
          h('div', { class: 'kpi' }, h('div', { class: 'v' }, s.followups_required ?? 0), h('div', { class: 'l' }, 'Follow-ups required'))),
        h('div', { class: 'card' }, h('h2', {}, 'Performance by department'),
          h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, ['Facility','Department','Rounds','Inspected','Completion','Needs attention','Out of service','Follow-ups'].map(x => h('th', {}, x)))),
            h('tbody', {}, deptRows)))),
        h('div', { class: 'card' }, h('h2', {}, 'Daily activity'),
          h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, ['Date','Rounds','Inspected / Expected','Needs attention','Out of service'].map(x => h('th', {}, x)))),
            h('tbody', {}, dayRows)))),
        h('p', { class: 'muted small' }, 'Reports summarize recorded round observations only. They do not independently confirm equipment safety, regulatory compliance, or return-to-service status.')
      );
    } catch (e) {
      host.replaceChildren(h('div', { class: 'banner warn' }, e.message || 'Unable to load engineering reports.'));
    }
  };
  el.replaceChildren(
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', {}, 'Engineering Reports'),
        h('div', { class: 'muted' }, 'Biomedical inspection coverage and department trends.')),
      h('a', { class: 'btn', href: '#/medicore-overview' }, 'Engineering Overview')),
    h('div', { class: 'card toolbar' },
      h('div', {}, h('label', {}, 'From'), fromInput),
      h('div', {}, h('label', {}, 'To'), toInput),
      h('button', { class: 'btn primary', onclick: load }, 'Generate report')),
    host
  );
  await load();
}

// Biomedical Alerts: current actionable findings from the latest round evidence.
// Guidance is rule-based and advisory; no maintenance or clinical action is executed.
async function viewBiomedicalAlerts(el) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading biomedical alerts…'));
  try {
    const alerts = await api('GET', '/api/medicore/alerts');
    const outOfService = alerts.filter(x => x.alert_type === 'Out of Service').length;
    const needsAttention = alerts.filter(x => x.alert_type === 'Needs Attention').length;
    const followups = alerts.filter(x => x.alert_type === 'Follow-up').length;
    const cards = alerts.map(alert => h('article', { class: 'card' },
      h('div', { class: 'page-head' },
        h('div', {}, h('h2', {}, alert.asset_tag || ('Asset #' + alert.asset_id)),
          h('div', { class: 'muted small' }, [
            alert.manufacturer, alert.model || alert.asset_description,
            alert.facility, alert.department, alert.round_date
          ].filter(Boolean).join(' · '))),
        h('span', { class: 'pill ' + (alert.alert_type === 'Out of Service' ? 'bad' : alert.alert_type === 'Needs Attention' ? 'warn' : '') }, alert.alert_type)),
      h('div', { class: 'grid g2' },
        h('div', {}, h('div', { class: 'muted small' }, 'Inspection finding'),
          h('p', { class: 'pre' }, alert.findings || 'No written finding was recorded.')),
        h('div', {}, h('div', { class: 'muted small' }, 'Current asset register status'),
          h('p', {}, alert.asset_status || 'Not recorded'),
          h('div', { class: 'muted small' }, 'Inspection recorded by ' + (alert.reviewed_by || 'Unknown')))),
      h('div', { class: 'card', style: 'background:var(--info-bg)' },
        h('strong', {}, alert.recommendation.title),
        h('p', {}, alert.recommendation.guidance),
        h('p', {}, h('strong', {}, 'Suggested next step: '), alert.recommendation.next_step),
        h('div', { class: 'muted small' }, 'Rule-based engineering guidance from the recorded finding. It is not an AI diagnosis, a substitute for the OEM manual, or authorization to return equipment to service.')),
      h('div', { class: 'toolbar' },
        h('a', { class: 'btn', href: '#/assets/' + alert.asset_id }, 'Open asset record'),
        alert.open_work_order_id
          ? h('a', { class: 'btn primary', href: '#/work_orders/' + alert.open_work_order_id }, 'Open ' + (alert.open_work_order_number || 'linked work order'))
          : h('a', { class: 'btn primary', href: '#/work_orders/new?' + qs({ asset_id: alert.asset_id, department_id: alert.department_id, type: 'Corrective', problem: ('MediCore biomedical round #' + alert.round_id + ': ' + (alert.findings || 'Follow-up requested')).slice(0, 900) }) }, 'Prepare work order'),
        h('a', { class: 'btn', href: '#/medicore-rounds/' + alert.round_id }, 'Open inspection round'))
    ));
    el.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'Biomedical Alerts'),
          h('div', { class: 'muted' }, 'Actionable findings derived from Daily Biomedical Rounds.')),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', onclick: () => viewBiomedicalAlerts(el) }, 'Refresh'),
          h('a', { class: 'btn', href: '#/medicore-overview' }, 'Engineering Overview'))),
      h('div', { class: 'kpis' },
        h('div', { class: 'kpi bad' }, h('div', { class: 'v' }, outOfService), h('div', { class: 'l' }, 'Out of service observations')),
        h('div', { class: 'kpi warn' }, h('div', { class: 'v' }, needsAttention), h('div', { class: 'l' }, 'Needs attention')),
        h('div', { class: 'kpi' }, h('div', { class: 'v' }, followups), h('div', { class: 'l' }, 'Other requested follow-ups'))),
      h('div', { class: 'banner info' }, 'Alerts remain active until a later completed inspection records a new condition for the same asset. A pending or incomplete check does not clear an existing alert.'),
      ...(cards.length ? cards : [h('div', { class: 'card muted' }, 'No active biomedical alerts from recorded rounds.')])
    );
  } catch (e) {
    el.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'Biomedical Alerts'),
      h('p', { class: 'banner warn' }, e.message || 'Unable to load biomedical alerts.'),
      h('button', { class: 'btn primary', onclick: () => viewBiomedicalAlerts(el) }, 'Retry')));
  }
}

// Engineering Overview: combines native MediCore KPIs with biomedical round history.
async function viewMemeOverview(el) {
  el.replaceChildren(h('div', { class: 'boot' }, 'Loading MediCore engineering dashboard…'));
  try {
    const [dashboard, rounds, alerts, engineering] = await Promise.all([
      api('GET', '/api/dashboard'),
      api('GET', '/api/medicore/rounds'),
      api('GET', '/api/medicore/alerts'),
      api('GET', '/api/medicore/engineering-review'),
    ]);
    const k = dashboard.kpi || {};
    const recent = (Array.isArray(rounds) ? rounds : []).slice(0, 6);
    const details = await Promise.all(recent.map(r => api('GET', '/api/medicore/rounds/' + r.id).catch(() => null)));
    const inspected = details.flatMap(d => d?.items || []);
    const count = status => inspected.filter(i => i.status === status).length;
    const reviewSummary = engineering.summary || {};
    const highAttention = (reviewSummary.immediate_review || 0) + (reviewSummary.high_review || 0);
    const failurePatterns = Array.isArray(engineering.failure_patterns) ? engineering.failure_patterns.slice(0, 6) : [];
    const pmPct = k.pm_completion_pct;
    const tile = (value, label, href, cls = '') =>
      h('a', { class: 'kpi ' + cls, href }, h('div', { class: 'v' }, value ?? '–'), h('div', { class: 'l' }, label));
    const rows = recent.length ? recent.map(r => h('tr', {},
      h('td', {}, h('a', { href: '#/medicore-rounds/' + r.id }, 'Round #' + r.id)),
      h('td', {}, r.facility || '—'), h('td', {}, r.department || '—'),
      h('td', {}, r.round_date || '—'), h('td', {}, pill(r.status)),
      h('td', {}, (r.reviewed_items ?? 0) + ' / ' + (r.total_items ?? 0)))) :
      [h('tr', {}, h('td', { colspan: '6', class: 'muted' }, 'No biomedical rounds recorded yet.'))];
    const failureRows = failurePatterns.length ? failurePatterns.map(group =>
      h('tr', {},
        h('td', {}, group.category || 'Unclassified'),
        h('td', {}, [group.manufacturer, group.model].filter(Boolean).join(' · ') || 'Unspecified model'),
        h('td', {}, (group.failure_codes || []).slice(0, 2).map(x =>
          h('div', {}, h('strong', {}, x.failure_code), ' · ', x.completed_corrective_work_orders, ' WOs / ', x.affected_assets, ' assets')))))
      : [h('tr', {}, h('td', { colspan: '3', class: 'muted' }, 'No coded corrective failure history in the last 365 days.'))];
    const priorityRows = (engineering.items || []).filter(x => x.review_priority === 'Immediate Review' || x.review_priority === 'High Review').slice(0, 6);
    const priorityTable = priorityRows.length ? priorityRows.map(x => h('tr', {},
      h('td', {}, h('a', { href: '#/' + 'assets/' + x.asset_id }, x.asset_tag || ('Asset #' + x.asset_id))),
      h('td', {}, x.asset_description || '—'),
      h('td', {}, pill(x.review_priority)),
      h('td', {}, (x.evidence || []).slice(0, 2).map(e => h('div', { class: 'small' }, e.label)))))
      : [h('tr', {}, h('td', { colspan: '4', class: 'muted' }, 'No assets currently meet the immediate or high review rules.'))];
    el.replaceChildren(
      h('div', { class: 'page-head' },
        h('div', {}, h('h1', {}, 'MediCore Biomedical Engineering Dashboard'),
          h('div', { class: 'muted' }, 'Equipment status, maintenance delivery, rounds and explainable review indicators · ' + new Date().toLocaleDateString())),
        h('div', { class: 'actions' },
          h('a', { class: 'btn primary', href: '#/medicore-rounds' }, 'Start / View Rounds'),
          h('a', { class: 'btn', href: '#/work_orders/new' }, 'Create Work Order'),
          h('a', { class: 'btn', href: '#/medicore-engineering-review' }, 'Engineering Review'),
          h('a', { class: 'btn', href: '#/medicore-reports' }, 'Engineering Reports'))),
      h('div', { class: 'kpis' },
        tile(Number(k.active_assets || 0).toLocaleString(), 'Active medical assets', '#/list/assets?view=active'),
        tile(k.open_wos ?? 0, 'Open maintenance work orders', '#/list/work_orders?view=open'),
        tile(k.overdue_wos ?? 0, 'Overdue work orders', '#/list/work_orders?view=overdue', k.overdue_wos ? 'bad' : 'ok'),
        tile(k.overdue_pms ?? 0, 'Overdue PM schedules', '#/list/pm_schedules?view=overdue', k.overdue_pms ? 'bad' : 'ok'),
        tile(k.down_assets ?? 0, 'Equipment out of service / awaiting parts', '#/list/assets?view=down', k.down_assets ? 'bad' : 'ok'),
        tile(pmPct == null ? '–' : Math.round(pmPct) + '%', 'PM completion · due this month', '#/reports/pm_compliance', pmPct == null ? '' : pmPct >= 95 ? 'ok' : pmPct >= 85 ? 'warn' : 'bad'),
        tile(highAttention, 'Assets needing high-priority review', '#/medicore-engineering-review', highAttention ? 'warn' : 'ok'),
        tile(alerts.length, 'Active biomedical alerts', '#/medicore-alerts', alerts.length ? 'warn' : 'ok'),
        tile(rounds.length, 'Biomedical rounds recorded', '#/medicore-rounds'),
        tile(k.unassigned_wos ?? 0, 'Unassigned maintenance work', '#/list/work_orders?view=unassigned', k.unassigned_wos ? 'warn' : 'ok')),
      h('div', { class: 'grid g2' },
        h('div', { class: 'card' },
          h('div', { class: 'page-head' }, h('h2', {}, 'Assets requiring engineering review'),
            h('a', { class: 'btn', href: '#/medicore-engineering-review' }, 'Open full review')),
          h('p', { class: 'small muted' }, 'Rule-based review queue using recorded asset condition, PM, recall and inspection evidence. Human review remains mandatory.'),
          h('div', { class: 'table-wrap' }, h('table', {},
            h('thead', {}, h('tr', {}, ['Asset', 'Description', 'Review priority', 'Evidence'].map(x => h('th', {}, x)))),
            h('tbody', {}, priorityTable)))),
        h('div', { class: 'card' },
          h('div', { class: 'page-head' }, h('h2', {}, 'Maintenance delivery'),
            h('a', { class: 'btn', href: '#/pm-planner' }, 'PM Planner')),
          h('div', { class: 'kpis' },
            tile(k.overdue_pms ?? 0, 'Overdue PM schedules', '#/list/pm_schedules?view=overdue', k.overdue_pms ? 'bad' : 'ok'),
            tile(k.awaiting_signoff ?? 0, 'Awaiting supervisor sign-off', '#/list/work_orders?view=awaiting_signoff'),
            tile(k.mttr_hours == null ? '–' : k.mttr_hours + ' h', 'Mean time to repair · 90 days', '#/reports/reliability')))),
      h('div', { class: 'card' },
        h('div', { class: 'page-head' }, h('h2', {}, 'Failure patterns by device model'),
          h('span', { class: 'pill' }, 'Historical · 365 days')),
        h('p', { class: 'small muted' }, 'Counts of completed corrective work orders with structured failure codes. These are not normalized failure rates or predictions.'),
        h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, ['Device category', 'Manufacturer / model', 'Most recorded failure codes'].map(x => h('th', {}, x)))),
          h('tbody', {}, failureRows)))),
      h('div', { class: 'card' },
        h('div', { class: 'page-head' }, h('h2', {}, 'Recent Biomedical Rounds'),
          h('a', { class: 'btn', href: '#/medicore-rounds' }, 'Round history')),
        h('div', { class: 'small muted' }, 'Recent inspection outcomes: ' + count('Needs Attention') + ' needs attention · ' + count('Out of Service') + ' out of service · ' + count('Pending') + ' pending checks.'),
        h('div', { class: 'table-wrap' }, h('table', {},
          h('thead', {}, h('tr', {}, ['Round', 'Facility', 'Department', 'Date', 'Status', 'Inspected'].map(x => h('th', {}, x)))),
          h('tbody', {}, rows)))),
      h('div', { class: 'grid g2' },
        h('div', { class: 'card' }, h('h2', {}, 'Maintenance control'),
          h('p', {}, 'MediCore CMMS remains the source of truth for assets, work orders, preventive maintenance, parts and service history.'),
          h('a', { class: 'btn', href: '#/list/work_orders?view=open' }, 'Open maintenance queue')),
        h('div', { class: 'card' }, h('h2', {}, 'Biomedical inspection'),
          h('p', {}, 'Rounds capture observed condition. Inspection findings do not automatically change asset status or close maintenance work.'),
          h('a', { class: 'btn primary', href: '#/medicore-rounds' }, 'Open Daily Biomedical Rounds')))
    );
  } catch (e) {
    el.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'MediCore Biomedical Engineering Dashboard'),
      h('p', { class: 'muted' }, 'The dashboard could not load all CMMS data.'),
      h('p', { class: 'banner warn' }, e.message || 'Unexpected error'),
      h('button', { class: 'btn primary', onclick: () => viewMemeOverview(el) }, 'Retry')));
  }
}

// A reset link pasted into a tab that is showing the sign-in page.
window.addEventListener('hashchange', () => { if (!S.user && location.hash.startsWith('#/reset-password')) boot(); });
boot();
