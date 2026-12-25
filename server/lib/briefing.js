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

const STATUS_AR = { 'Active': 'نشط', 'In Service': 'في الخدمة', 'Out of Service': 'خارج الخدمة', 'Retired': 'متقاعد', 'Loaned': 'معار' };
// d: { asset, openWos[], lastDone, openStop, lastStop, nextPm, now }
function compose(d, lang = 'ar') {
  const ar = lang === 'ar', now = d.now, a = d.asset, lines = [];
  const name = a.description || a.asset_tag;
  lines.push(ar ? `الجهاز ${name}، رقم ${a.asset_tag}. الحالة: ${STATUS_AR[a.status] || a.status}.`
                : `Device ${name}, tag ${a.asset_tag}. Status: ${a.status}.`);
  if (d.openStop) lines.push(ar
    ? `الجهاز متوقف منذ ${ago(d.openStop.stopped_at, now, true)}. السبب: ${d.openStop.reason}.`
    : `It has been stopped since ${ago(d.openStop.stopped_at, now, false)}. Reason: ${d.openStop.reason}.`);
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
module.exports = { compose, load, health };
