// MediCore CMMS - built-in (offline) command understanding for the web assistant.
// Works with no AI key and sends nothing outside the server. It understands a fixed set of
// Arabic and English requests, answers from the scoped snapshot, and returns RAW proposals
// that assistant-chat validates exactly like proposals from an external model. Nothing here
// changes data; the user still confirms every proposal.
'use strict';

const crud = require('./crud');
const persona = require('./assistant-persona');
const briefing = require('./briefing');

const norm = s => String(s || '').toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '')       // Arabic diacritics and tatweel
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

const HAS = (text, words) => words.some(w => text.includes(norm(w)));

function findAsset(ctx, text) {
  const t = norm(text);
  const rows = crud.list(ctx, 'assets', { limit: 2000 }).rows;
  let best = null;
  for (const a of rows) {
    for (const key of [a.asset_tag, a.control_number]) {
      const k = norm(key);
      if (k && k.length >= 2 && t.includes(k) && (!best || k.length > best.len)) best = { asset: a, len: k.length };
    }
  }
  return best ? best.asset : null;
}

function findWorkOrder(snap, text) {
  const t = String(text || '').toUpperCase();
  const full = (t.match(/WO-\d{4}-\d{3,6}/) || [])[0];
  if (full) return snap.open_work_orders.find(w => String(w.wo_number).toUpperCase() === full) || null;
  const tail = (t.match(/\b(\d{3,6})\b/) || [])[1];
  if (tail) return snap.open_work_orders.find(w => String(w.wo_number).endsWith(tail.padStart(6, '0'))) || null;
  return null;
}

function after(text, markers) {
  for (const m of markers) {
    const i = text.indexOf(m);
    if (i >= 0) return text.slice(i + m.length).replace(/^[\s:،,-]+/, '').trim();
  }
  return '';
}

function priorityOf(t) {
  if (HAS(t, ['طارئ', 'emergency'])) return 'Emergency';
  if (HAS(t, ['عاجل', 'urgent'])) return 'Urgent';
  if (HAS(t, ['عالي', 'high'])) return 'High';
  return 'Normal';
}


const SEARCH_WORDS = ['ابحث', 'بحث', 'دور', 'معلومات', 'تفاصيل', 'اعطال', 'search', 'lookup', 'look up', 'info', 'details', 'faults', 'tell me about'];
const FILLER = new Set(['ابحث', 'بحث', 'دور', 'عن', 'لي', 'لنا', 'معلومات', 'تفاصيل', 'اعطال', 'ماهي', 'ما', 'هي', 'الجهاز', 'جهاز', 'موديل', 'الموديل', 'كل', 'و', 'في', 'من', 'search', 'lookup', 'look', 'up', 'info', 'information', 'details', 'faults', 'about', 'for', 'the', 'device', 'model', 'on', 'me', 'tell', 'of', 'and', 'in', 'a', 'an', 'what', 'are', 'is', 'its', 'known']);
function extractModel(message) {
  const toks = String(message || '').replace(/[؟?!.,،:]/g, ' ').split(/\s+/).filter(Boolean);
  const keep = toks.filter(w => !FILLER.has(norm(w)));
  const m = keep.join(' ').trim().slice(0, 60);
  return m.length >= 2 && /[\p{L}\p{N}]/u.test(m) ? m : '';
}

function summary(snap, ar) {
  const c = snap.counts;
  return ar
    ? `الوضع الحالي: ${c.open_work_orders} أمر عمل مفتوح، ${c.out_of_service_assets} جهاز خارج الخدمة، ${c.overdue_pm} جدول صيانة وقائية متأخر، من إجمالي ${c.assets} جهاز.`
    : `Current status: ${c.open_work_orders} open work orders, ${c.out_of_service_assets} devices out of service, ${c.overdue_pm} overdue PM schedules, out of ${c.assets} devices.`;
}

const HELP_AR = 'أستطيع تنفيذ هذه الأوامر بعد تأكيدك: «أوقف الجهاز <الرقم> بسبب <السبب>»، «أعد الجهاز <الرقم> للخدمة»، «افتح أمر عمل للجهاز <الرقم> المشكلة: ...»، «ابدأ أمر العمل <رقمه>»، «أسند أمر العمل <رقمه> إلى <اسم الفني>». واسألني أيضاً عن الأجهزة المتوقفة والصيانة المتأخرة.';
const HELP_EN = 'I can do these after you confirm: "stop device <tag> because <reason>", "return device <tag> to service", "open a work order for <tag>: <problem>", "start work order <number>", "assign work order <number> to <technician>". You can also ask about stopped devices and overdue maintenance.';

function interpret(ctx, message, snap, opts = {}) {
  const ar = /[\u0600-\u06FF]/.test(message);
  const t = norm(message);
  const out = { reply: '', actions: [] };
  const tone = persona.detect(message);
  if (tone.mood !== 'neutral' && message.trim().split(/\s+/).length <= 6) { out.reply = persona.smalltalk(tone, ctx.user); out.smalltalk = true; return out; }
  const named = findAsset(ctx, message);
  const GLOBAL = ['كل الاجهزه', 'جميع الاجهزه', 'كم جهاز', 'كم عدد', 'المستشفي', 'all devices', 'how many', 'whole hospital', 'every device'];
  const focusMode = !!(opts.focus && !named && !HAS(t, GLOBAL));
  const asset = named || (focusMode ? opts.focus : null);
  const wo = findWorkOrder(snap, message);
  const writer = snap.user.can_change_records;
  const needWriter = () => { out.reply = ar ? 'دورك الحالي لا يسمح بتغيير السجلات. يمكنني الإجابة عن الأسئلة فقط.' : 'Your role cannot change records. I can only answer questions.'; return out; };

  const wantsStop = HAS(t, ['اوقف', 'ايقاف', 'وقف', 'stop']) && !HAS(t, ['استئناف', 'resume']);
  const wantsRestore = HAS(t, ['اعد', 'اعاده', 'استئناف', 'restore', 'resume', 'return']) && HAS(t, ['خدمه', 'service', 'تشغيل']);
  const wantsStart = HAS(t, ['ابدا', 'بدء', 'start']) && wo;
  const wantsAssign = HAS(t, ['اسند', 'اسناد', 'assign']) && wo;
  const wantsWo = HAS(t, ['امر عمل', 'work order', 'افتح', 'انشئ', 'create', 'open']) && asset && !wantsStop && !wantsRestore;

  if (wantsAssign) {
    if (!writer) return needWriter();
    const tech = (snap.technicians || []).find(u => norm(message).includes(norm(u.full_name).split(' ')[0]));
    if (!tech) { out.reply = ar ? 'لم أجد اسم الفني. اكتب اسمه كما في قائمة المستخدمين.' : 'I could not find that technician. Use the name as it appears in the user list.'; return out; }
    out.reply = ar ? `سأسند ${wo.wo_number} إلى ${tech.full_name}. أكّد التغيير أدناه.` : `I will assign ${wo.wo_number} to ${tech.full_name}. Confirm below.`;
    out.actions.push({ type: 'assign_work_order', params: { wo_id: wo.id, user_id: tech.id } });
    return out;
  }
  if (wantsStart) {
    if (!writer) return needWriter();
    out.reply = ar ? `سأبدأ العمل على ${wo.wo_number}. أكّد التغيير أدناه.` : `I will start work on ${wo.wo_number}. Confirm below.`;
    out.actions.push({ type: 'start_work_order', params: { wo_id: wo.id } });
    return out;
  }
  if (asset && wantsStop) {
    if (!writer) return needWriter();
    const reason = after(message, ['بسبب', 'because', 'reason:', 'reason', 'السبب']);
    if (reason.length < 3) { out.reply = ar ? `اكتب سبب إيقاف ${asset.asset_tag}، مثلاً: «أوقف الجهاز ${asset.asset_tag} بسبب عطل في الشاشة».` : `Write the reason for stopping ${asset.asset_tag}, e.g. "stop device ${asset.asset_tag} because the screen is faulty".`; return out; }
    out.reply = ar ? `سأوقف ${asset.asset_tag} وأفتح أمر عمل تصحيحي. أكّد التغيير أدناه.` : `I will stop ${asset.asset_tag} and open a corrective work order. Confirm below.`;
    out.actions.push({ type: 'stop_device', params: { asset_id: asset.id, reason, create_work_order: true } });
    return out;
  }
  if (asset && wantsRestore) {
    out.reply = ar
      ? `لا أعيد الأجهزة إلى الخدمة بنفسي. إعادة ${asset.asset_tag} تحتاج تحققاً هندسياً موثّقاً (اختبار الوظيفة والسلامة والمعايرة وتوقيع مهندس مؤهل). افتح صفحة الجهاز واستخدم «إعادة للخدمة» بعد إتمامه.`
      : `I do not return devices to service myself. Returning ${asset.asset_tag} needs a documented engineering verification (function and safety tests, calibration, a qualified engineer's sign-off). Open the device page and use "Return to service" after completing it.`;
    return out;
  }
  if (wantsWo) {
    if (!writer) return needWriter();
    const problem = after(message, ['المشكله', 'المشكلة', 'problem:', 'problem', 'بسبب', 'because', ':']);
    if (problem.length < 3) { out.reply = ar ? `ما المشكلة في ${asset.asset_tag}؟ اكتبها بعد كلمة «المشكلة:».` : `What is the problem with ${asset.asset_tag}? Write it after "problem:".`; return out; }
    out.reply = ar ? `سأفتح أمر عمل تصحيحي للجهاز ${asset.asset_tag}. أكّد التغيير أدناه.` : `I will open a corrective work order for ${asset.asset_tag}. Confirm below.`;
    out.actions.push({ type: 'create_work_order', params: { asset_id: asset.id, type: 'Corrective', priority: priorityOf(t), problem } });
    return out;
  }

  if (focusMode) {
    const d = briefing.load(ctx.db, asset.id, Date.now());
    const lang = ar ? 'ar' : 'en';
    out.reply = briefing.answer(t, d, lang, HAS) || (briefing.compose(d, lang) + ' ' + briefing.nextStep(d, lang));
    return out;
  }
  const wantsInfo = HAS(t, SEARCH_WORDS);
  if (asset && wantsInfo) {
    const d = briefing.load(ctx.db, asset.id, Date.now());
    out.reply = briefing.compose(d, ar ? 'ar' : 'en');
    return out;
  }
  if (!asset && wantsInfo) {
    const model = extractModel(message);
    if (model) { out.search = { model }; out.reply = ar ? `سأبحث لك عن «${model}» خارج النظام…` : `Looking up "${model}" outside the system…`; return out; }
    out.reply = ar ? 'عن أي جهاز تريد أن أبحث؟ اكتب الموديل، مثلاً: ابحث عن Puritan Bennett 840.' : 'Which device? Type the model, e.g. look up Puritan Bennett 840.';
    return out;
  }
  if (HAS(t, ['متاخر', 'overdue', 'وقائيه', 'pm'])) {
    const list = snap.overdue_pm_schedules.slice(0, 8).map(p => p.asset_tag).filter(Boolean).join('، ');
    out.reply = summary(snap, ar) + (list ? (ar ? ` المتأخرة: ${list}.` : ` Overdue: ${list}.`) : '');
    return out;
  }
  if (HAS(t, ['خارج الخدمه', 'متوقف', 'out of service', 'stopped'])) {
    const list = snap.out_of_service_assets.slice(0, 8).map(a => a.asset_tag).join('، ');
    out.reply = list ? (ar ? `الأجهزة المتوقفة: ${list}.` : `Stopped devices: ${list}.`) : (ar ? 'لا توجد أجهزة متوقفة الآن.' : 'No devices are stopped right now.');
    return out;
  }
  if (HAS(t, ['مفتوح', 'open', 'اوامر', 'work orders', 'ملخص', 'حاله', 'status', 'summary'])) {
    const list = snap.open_work_orders.slice(0, 6).map(w => `${w.wo_number} (${w.priority})`).join('، ');
    out.reply = summary(snap, ar) + (list ? (ar ? ` أحدثها: ${list}.` : ` Latest: ${list}.`) : '');
    return out;
  }
  out.reply = summary(snap, ar) + ' ' + (ar ? HELP_AR : HELP_EN);
  out.unhandled = true;
  return out;
}

module.exports = { interpret };
