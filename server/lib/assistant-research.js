// MediCore AI - looks a device up outside the system (FDA GUDID / 510(k) / recalls via device-lookup)
// and turns the result into a short, readable answer. Only the model text the user typed leaves
// this server, exactly as in the Device Lookup page; Settings can turn it off.
'use strict';

const deviceLookup = require('./device-lookup');

const CLASS_AR = { 'Class I': 'الفئة I (خطورة منخفضة)', 'Class II': 'الفئة II (خطورة متوسطة)', 'Class III': 'الفئة III (خطورة عالية)' };
const CRIT_AR = { Low: 'منخفضة', Medium: 'متوسطة', High: 'عالية', 'Life Support': 'دعم حياة' };

async function research(ctx, model, ar, { lookup = deviceLookup.lookup, recalls = deviceLookup.recalls } = {}) {
  const info = await lookup(ctx, { model });
  const best = info.candidates && info.candidates.find(c => !c.accessory) || (info.candidates || [])[0];
  const out = { model, found: !!best, card: null, reply: '' };
  if (!best) {
    const local = (info.local || []).length;
    out.reply = ar
      ? `لم أجد «${model}» في قواعد بيانات FDA${info.message ? ` (${info.message})` : ''}.${local ? ` لكن لديك ${local} سجل مشابه في كتالوج مستشفاك.` : ''} جرّب رقم الموديل كما هو مكتوب على ملصق الجهاز، أو رقم الكتالوج REF.`
      : `I could not find "${model}" in the FDA databases${info.message ? ` (${info.message})` : ''}.${local ? ` You do have ${local} similar record(s) in your catalog.` : ''} Try the model number exactly as on the device label, or the REF/catalog number.`;
    out.links = info.links || null;
    return out;
  }
  let rec = { rows: [], total: 0 };
  try { rec = await recalls(ctx, { model, manufacturer: best.manufacturer }); } catch { /* offline: skip recalls */ }
  const reasons = [...new Set((rec.rows || []).map(r => String(r.reason || '').trim()).filter(Boolean))].slice(0, 3).map(r => r.slice(0, 160));
  out.card = {
    manufacturer: best.manufacturer || null, model: best.model || model, name: best.common_name || best.fda_device_name || null,
    risk_class: best.risk_class || null, criticality: best.criticality || null, life_sustaining: !!best.life_sustaining,
    pm_interval_months: best.pm_interval_months || null, expected_life_years: best.expected_life_years || null, typical_tests: best.typical_tests || null,
    recalls_total: rec.total || (rec.rows || []).length, reported_issues: reasons, local_matches: (info.local || []).length, links: info.links || null,
  };
  const c = out.card;
  const L = [];
  if (ar) {
    L.push(`${c.name || 'جهاز'} — ${c.manufacturer || 'الشركة غير معروفة'}، موديل ${c.model}.`);
    if (c.risk_class) L.push(`التصنيف: ${CLASS_AR[c.risk_class] || c.risk_class}${c.life_sustaining ? '، وهو جهاز داعم للحياة' : ''}.`);
    if (c.pm_interval_months) L.push(`المعتاد: صيانة وقائية كل ${c.pm_interval_months} شهراً، وعمر متوقع حوالي ${c.expected_life_years || '؟'} سنة${c.criticality ? `، وأهميته ${CRIT_AR[c.criticality] || c.criticality}` : ''}.`);
    if (c.typical_tests) L.push(`فحوصات معتادة: ${c.typical_tests}.`);
    if (c.recalls_total) L.push(`سجّلت FDA ${c.recalls_total} استدعاء/إشعار لهذا الموديل${reasons.length ? '. من الأسباب المُبلَّغة (وهي أعطال يجب الانتباه لها): ' + reasons.join(' | ') : ''}.`);
    else L.push('لا استدعاءات مسجّلة لهذا الموديل في FDA حالياً.');
    if (c.local_matches) L.push(`لديك ${c.local_matches} سجل مطابق في كتالوج مستشفاك.`);
    L.push('هذه معلومات عامة؛ يجب أن يتحقق مهندس مؤهل منها بكتيب الشركة المصنّعة قبل أي قرار.');
  } else {
    L.push(`${c.name || 'Device'} — ${c.manufacturer || 'unknown maker'}, model ${c.model}.`);
    if (c.risk_class) L.push(`Class: ${c.risk_class}${c.life_sustaining ? ' (life-sustaining)' : ''}.`);
    if (c.pm_interval_months) L.push(`Typical practice: PM every ${c.pm_interval_months} months, expected life about ${c.expected_life_years || '?'} years${c.criticality ? `, criticality ${c.criticality}` : ''}.`);
    if (c.typical_tests) L.push(`Typical checks: ${c.typical_tests}.`);
    if (c.recalls_total) L.push(`FDA lists ${c.recalls_total} recall(s) for this model${reasons.length ? '. Reported issues: ' + reasons.join(' | ') : ''}.`);
    else L.push('No FDA recalls are listed for this model.');
    if (c.local_matches) L.push(`You have ${c.local_matches} matching record(s) in your hospital catalog.`);
    L.push('This is general information; a qualified engineer must verify it against the OEM manual before any decision.');
  }
  out.reply = L.join('\n');
  return out;
}

module.exports = { research };
