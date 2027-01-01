'use strict';
// Spoken/written status briefing for one device, built only from recorded data.
// SPDX-License-Identifier: AGPL-3.0-or-later

const DAY = 86400e3;
const ago = (iso, now, ar) => {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const d = Math.floor((now - t) / DAY);
  if (ar) return d <= 0 ? 'اليوم' : d === 1 ? 'أمس' : `قبل ${d} يوماً`;
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

const daysSince = (iso, now) => { const t = Date.parse(iso); return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / DAY)) : null; };
const STATUS_AR = { 'Active': 'نشط', 'In Service': 'في الخدمة', 'Out of Service': 'خارج الخدمة', 'Retired': 'متقاعد', 'Loaned': 'معار' };
// d: { asset, openWos[], lastDone, openStop, lastStop, nextPm, now }
function compose(d, lang = 'ar') {
  const ar = lang === 'ar', now = d.now, a = d.asset, lines = [];
  const name = a.description || a.asset_tag;
  lines.push(ar ? `الجهاز ${name}، رقم ${a.asset_tag}. الحالة: ${STATUS_AR[a.status] || a.status}.`
                : `Device ${name}, tag ${a.asset_tag}. Status: ${a.status}.`);
  if (d.openStop) lines.push(ar
    ? `الجهاز متوقف ${(n => n ? 'منذ ' + n + ' يوم' : 'منذ اليوم')(daysSince(d.openStop.stopped_at, now))}. السبب: ${d.openStop.reason}.`
    : `It has been stopped ${(n => n ? 'for ' + n + ' days' : 'since today')(daysSince(d.openStop.stopped_at, now))}. Reason: ${d.openStop.reason}.`);
  if (d.openWos.length) {
    const w = d.openWos[0];
    lines.push(ar ? `لديه ${d.openWos.length} أمر عمل مفتوح. الأحدث ${w.wo_number}${w.problem ? '، المشكلة: ' + w.problem : ''}.`
                  : `It has ${d.openWos.length} open work order(s). Latest ${w.wo_number}${w.problem ? ', problem: ' + w.problem : ''}.`);
  } else lines.push(ar ? 'لا توجد أوامر عمل مفتوحة.' : 'There are no open work orders.');
  if (d.lastDone) lines.push(ar
    ? `آخر عمل أُنجز ${ago(d.lastDone.completed_at, now, true)}: ${d.lastDone.work_performed || d.lastDone.type}.`
    : `The last job was completed ${ago(d.lastDone.completed_at, now, false)}: ${d.lastDone.work_performed || d.lastDone.type}.`);
  else if (!d.openStop && !d.openWos.length) lines.push(ar ? 'لا يوجد سجل صيانة منجزة لهذا الجهاز.' : 'No completed maintenance is on record.');
  if (d.nextPm) {
    const late = Date.parse(d.nextPm) < now;
    lines.push(ar ? `الصيانة الوقائية القادمة ${d.nextPm}${late ? '، وهي متأخرة' : ''}.` : `Next preventive maintenance ${d.nextPm}${late ? ', which is overdue' : ''}.`);
  }
  if (a.is_test_equipment && a.cal_due_date && Date.parse(a.cal_due_date) < now)
    lines.push(ar ? 'تنبيه: معايرة الجهاز منتهية.' : 'Warning: calibration is overdue.');
  return lines.join(' ');
}

// 0-100 condition score from recorded facts; each deduction is listed so the number can be explained.
function health(d) {
  const f = [], now = d.now;
  if (d.openStop) f.push({ en: 'Stopped', ar: 'متوقف', delta: -40 });
  if (d.openWos.length) f.push({ en: `${d.openWos.length} open work order(s)`, ar: `${d.openWos.length} أمر عمل مفتوح`, delta: -Math.min(30, 10 * d.openWos.length) });
  if (d.nextPm && Date.parse(d.nextPm) < now) f.push({ en: 'Preventive maintenance overdue', ar: 'صيانة وقائية متأخرة', delta: -20 });
  if (d.asset.is_test_equipment && d.asset.cal_due_date && Date.parse(d.asset.cal_due_date) < now) f.push({ en: 'Calibration overdue', ar: 'معايرة منتهية', delta: -20 });
  const score = Math.max(0, 100 + f.reduce((a, x) => a + x.delta, 0));
  return { score, factors: f };
}
function load(db, assetId, now = Date.now()) {
  const asset = db.prepare('SELECT id, asset_tag, description, status, is_test_equipment, cal_due_date FROM assets WHERE id = ?').get(assetId);
  const openWos = db.prepare("SELECT wo_number, problem FROM work_orders WHERE asset_id = ? AND status NOT IN ('Completed','Closed','Cancelled') ORDER BY id DESC").all(assetId);
  const lastDone = db.prepare("SELECT type, work_performed, completed_at FROM work_orders WHERE asset_id = ? AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 1").get(assetId);
  const openStop = db.prepare("SELECT reason, stopped_at FROM asset_stops WHERE asset_id = ? AND status = 'Stopped' ORDER BY id DESC LIMIT 1").get(assetId);
  const pm = db.prepare('SELECT MIN(next_due) AS n FROM pm_schedules WHERE asset_id = ? AND active = 1').get(assetId);
  return { asset, openWos, lastDone, openStop, nextPm: pm && pm.n, now };
}

const pmLate = d => d.nextPm && Date.parse(d.nextPm) < d.now;
const calLate = d => d.asset.is_test_equipment && d.asset.cal_due_date && Date.parse(d.asset.cal_due_date) < d.now;

// One short spoken line per device, for walking rounds.
function brief(d, lang = 'ar') {
  const ar = lang === 'ar', a = d.asset, name = a.description || a.asset_tag, now = d.now, bits = [];
  if (d.openStop) { const n = daysSince(d.openStop.stopped_at, now); bits.push(ar ? `متوقف${n ? ' منذ ' + n + ' يوم' : ' منذ اليوم'}` : `stopped${n ? ' for ' + n + ' days' : ' today'}`); }
  else bits.push(ar ? 'يعمل' : 'running');
  if (d.openWos.length) bits.push(ar ? `${d.openWos.length} أمر عمل مفتوح` : `${d.openWos.length} open work order(s)`);
  if (pmLate(d)) bits.push(ar ? 'صيانة وقائية متأخرة' : 'preventive maintenance overdue');
  if (calLate(d)) bits.push(ar ? 'معايرة منتهية' : 'calibration overdue');
  if (bits.length === 1 && !d.openStop) bits.push(ar ? 'لا توجد ملاحظات مسجلة' : 'nothing flagged in the records');
  return `${name}، ${a.asset_tag}. ` + bits.join(ar ? '، ' : ', ') + '.';
}

// What a careful engineer would do next, from recorded facts only. Never says a device is safe to use.
function nextStep(d, lang = 'ar') {
  const ar = lang === 'ar', w = d.openWos[0];
  if (d.openStop && !w) return ar ? 'الجهاز متوقف ولا يوجد أمر عمل. افتح أمر عمل تصحيحياً الآن.' : 'The device is stopped and has no work order. Open a corrective work order now.';
  if (d.openStop) return ar ? `تابع أمر العمل ${w.wo_number}. لا يعود الجهاز للخدمة قبل التحقق الهندسي الموثق والمعايرة وتوقيع مهندس مؤهل.` : `Follow up work order ${w.wo_number}. The device must not return to service before documented engineering verification, calibration and a qualified engineer's sign-off.`;
  if (w) return ar ? `أكمل أمر العمل ${w.wo_number}${w.problem ? ' (' + w.problem + ')' : ''}.` : `Complete work order ${w.wo_number}${w.problem ? ' (' + w.problem + ')' : ''}.`;
  if (calLate(d)) return ar ? 'المعايرة منتهية. عاير الجهاز قبل أي استخدام للقياس.' : 'Calibration is overdue. Calibrate before any measurement use.';
  if (pmLate(d)) return ar ? 'الصيانة الوقائية متأخرة. جدولها وافتح أمر عمل وقائياً.' : 'Preventive maintenance is overdue. Schedule it and open a preventive work order.';
  return ar ? 'لا إجراء مطلوباً حسب السجلات. افحص بصرياً الكابلات والملحقات وأبلغني بأي ملاحظة لأفتح لك أمر عمل.' : 'Nothing is required according to the records. Check cables and accessories visually and tell me about anything you notice so I can open a work order.';
}

// Answers to common questions about ONE device (the one just scanned), or null when the question is not about it.
function answer(t, d, lang = 'ar', has) {
  const ar = lang === 'ar', now = d.now;
  if (has(t, ['ماذا افعل', 'ماذا يجب', 'ما العمل', 'الخطوه', 'انصح', 'next step', 'what should i do', 'what now', 'recommend', 'advice'])) return nextStep(d, lang);
  if (has(t, ['الصيانه القادمه', 'متى الصيانه', 'موعد الصيانه', 'next pm', 'when is pm', 'preventive', 'وقائيه'])) {
    if (!d.nextPm) return ar ? 'لا يوجد جدول صيانة وقائية لهذا الجهاز.' : 'This device has no preventive maintenance schedule.';
    return ar ? `الصيانة الوقائية القادمة ${d.nextPm}${pmLate(d) ? '، وهي متأخرة' : ''}.` : `Next preventive maintenance ${d.nextPm}${pmLate(d) ? ', which is overdue' : ''}.`;
  }
  if (has(t, ['منذ متى', 'كم يوم', 'سبب التوقف', 'لماذا متوقف', 'how long', 'why is it stopped', 'why stopped', 'stop reason'])) {
    if (!d.openStop) return ar ? 'الجهاز غير متوقف حسب السجلات.' : 'The device is not stopped according to the records.';
    const n = daysSince(d.openStop.stopped_at, now);
    return ar ? `متوقف ${n ? 'منذ ' + n + ' يوم' : 'منذ اليوم'}. السبب: ${d.openStop.reason}.` : `Stopped ${n ? 'for ' + n + ' days' : 'today'}. Reason: ${d.openStop.reason}.`;
  }
  if (has(t, ['اخر صيانه', 'اخر عمل', 'اخر اصلاح', 'last service', 'last job', 'last repair', 'last maintenance'])) {
    if (!d.lastDone) return ar ? 'لا يوجد عمل منجز مسجل لهذا الجهاز.' : 'No completed job is on record for this device.';
    return ar ? `آخر عمل أُنجز ${ago(d.lastDone.completed_at, now, true)}: ${d.lastDone.work_performed || d.lastDone.type}.` : `The last job was completed ${ago(d.lastDone.completed_at, now, false)}: ${d.lastDone.work_performed || d.lastDone.type}.`;
  }
  if (has(t, ['اوامر العمل', 'اوامر مفتوحه', 'work orders', 'open jobs'])) {
    if (!d.openWos.length) return ar ? 'لا توجد أوامر عمل مفتوحة لهذا الجهاز.' : 'There are no open work orders for this device.';
    return d.openWos.slice(0, 4).map(w => `${w.wo_number}${w.problem ? ': ' + w.problem : ''}`).join(ar ? '؛ ' : '; ') + '.';
  }
  if (has(t, ['حالته', 'حاله', 'تفاصيل', 'ملخص', 'status', 'details', 'briefing', 'summary', 'tell me', 'اخبرني', 'احكي'])) return compose(d, lang);
  return null;
}

module.exports = { compose, load, health, brief, nextStep, answer };
