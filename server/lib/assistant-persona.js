// MediCore AI - conversational style. Detects how the user writes (language, Sudanese-dialect
// markers, formality, brevity, urgency, mood) and shapes the reply to match, so the assistant
// feels like a colleague rather than a form. Purely local: nothing here leaves the server.
'use strict';

const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const has = (t, words) => words.some(w => t.includes(norm(w)));

const SUDANESE = ['شنو', 'دحين', 'هسه', 'كدا', 'كده', 'ياخ', 'يا زول', 'زول', 'عايز', 'عاوز', 'شوية', 'اها', 'ياخي', 'ماشي', 'بتاع', 'ديل', 'دي ', 'برضو', 'خلاص', 'تمام'];
const FORMAL = ['حضرتك', 'من فضلك', 'لو سمحت', 'please', 'kindly', 'could you', 'would you', 'دكتور', 'مهندس', 'استاذ'];
const URGENT = ['عاجل', 'طارئ', 'urgent', 'emergency', 'حالا', 'الان', 'فورا', 'asap', 'خطر', 'مريض'];
const FRUSTRATED = ['ما شغال', 'مش شغال', 'معطل', 'عطلان', 'خربان', 'تعبان', 'مشكله', 'مشكلة', 'ما بشتغل', 'لا يعمل', 'not working', 'broken', 'problem', 'failed', 'تعبت'];

function detect(message) {
  const raw = String(message || ''); const t = norm(raw);
  const ar = /[\u0600-\u06FF]/.test(raw);
  const words = raw.trim().split(/\s+/).filter(Boolean).length;
  let mood = 'neutral';
  if (has(t, ['السلام عليكم', 'سلام', 'صباح الخير', 'مساء الخير', 'اهلا', 'مرحبا', 'هلا']) || /^(hi|hello|hey|good (morning|evening))\b/i.test(raw.trim())) mood = 'greet';
  else if (has(t, ['شكرا', 'جزاك', 'تسلم', 'يعطيك العافيه', 'thanks', 'thank you', 'thx'])) mood = 'thanks';
  else if (has(t, ['من انت', 'مين انت', 'انت منو', 'عرفني بنفسك', 'who are you', 'what are you'])) mood = 'identity';
  else if (has(t, ['كيف حالك', 'اخبارك', 'كيفك', 'how are you', 'شلونك', 'اخبارك'])) mood = 'howare';
  return {
    ar, sudanese: ar && has(t, SUDANESE), formal: has(t, FORMAL), short: words <= 4,
    urgent: has(t, URGENT), frustrated: has(t, FRUSTRATED), emoji: /\p{Extended_Pictographic}/u.test(raw), mood,
  };
}

const first = u => String(u?.full_name || '').trim().split(/\s+/)[0] || '';

function smalltalk(tone, user) {
  const n = first(user);
  const nm = n ? (tone.ar ? ` يا ${n}` : `, ${n}`) : '';
  const e = tone.emoji ? ' 🙂' : '';
  const MAP = {
    greet: tone.ar ? `وعليكم السلام ورحمة الله${nm}${e}. كيف أخدمك اليوم؟ أستطيع إخبارك بما توقف من أجهزتك، أو تنفيذ أمر، أو البحث عن جهاز.` : `Hello${nm}${e} What can I do for you today? I can tell you what is down, run a command, or look up a device.`,
    thanks: tone.ar ? (tone.sudanese ? `العفو${nm}، أي خدمة${e}` : `العفو${nm}، في الخدمة دائماً${e}`) : `You're welcome${nm}${e} Anything else?`,
    identity: tone.ar ? 'أنا MediCore AI، مساعدك في ضمان جاهزية أجهزة المستشفى. أجيب عن حالة الأجهزة، وأنفّذ الأوامر بعد تأكيدك، وأبحث لك عن معلومات أي جهاز وأعطاله من خارج النظام.' : 'I am MediCore AI, your assistant for keeping hospital equipment ready. I report device status, run commands after you confirm, and look up any device and its known faults outside the system.',
    howare: tone.ar ? `بخير والحمد لله${nm}${e}. وأنت كيف الحال؟ أي أجهزة تحتاج متابعتها اليوم؟` : `Doing well, thanks${nm}${e} Which devices should we look at today?`,
  };
  return MAP[tone.mood] || null;
}

// Wraps a reply: empathy when the user is stressed, a confirming word when work is proposed.
function frame(reply, tone, { proposals = 0 } = {}) {
  let out = reply;
  if (tone.frustrated || tone.urgent) {
    const lead = tone.ar ? (tone.sudanese ? 'أبشر، ' : 'حاضر، ') + (tone.urgent ? 'سأتعامل معها كأولوية. ' : 'سنرتّبها معاً. ') : (tone.urgent ? "On it - treating this as a priority. " : "Let's sort this out. ");
    out = lead + out;
  }
  if (proposals && !tone.short) out += tone.ar ? '\nلن أغيّر شيئاً قبل أن تؤكد.' : '\nI will not change anything until you confirm.';
  return out;
}

function suggestions(snap, tone) {
  const ar = tone.ar; const c = snap.counts; const s = [];
  if (c.out_of_service_assets) s.push({ label: ar ? 'ما الأجهزة المتوقفة؟' : 'What is stopped?', text: ar ? 'ما الأجهزة المتوقفة؟' : 'What devices are out of service?' });
  if (c.overdue_pm) s.push({ label: ar ? 'الصيانة المتأخرة' : 'Overdue maintenance', text: ar ? 'ما الصيانة المتأخرة؟' : 'What maintenance is overdue?' });
  s.push({ label: ar ? 'ملخص الحالة' : 'Status summary', text: ar ? 'ملخص الحالة' : 'Status summary' });
  s.push({ label: ar ? 'ابحث عن جهاز…' : 'Look up a device…', text: ar ? 'ابحث عن ' : 'Look up ', fill: true });
  return s.slice(0, 4);
}

// Style instructions for an external model, derived from how the user writes.
function styleHint(tone, user) {
  const L = ['Style: you are a warm, capable colleague, not a form. Mirror the user: same language'
    + (tone.sudanese ? ' and a light Sudanese-Arabic touch (simple, friendly, never mocking)' : '') + (tone.formal ? ', keep a respectful formal register' : ', keep it relaxed and natural')
    + (tone.short ? ', and answer briefly' : '') + (tone.emoji ? ', one emoji is fine' : ', no emoji') + '.'];
  if (tone.urgent || tone.frustrated) L.push('The user sounds stressed or the matter is urgent: acknowledge it in one short phrase, then act.');
  if (first(user)) L.push(`Address the user by first name (${first(user)}) at most once.`);
  L.push('When useful end with one short follow-up question or next step.');
  return L.join(' ');
}

module.exports = { styleHint, detect, smalltalk, frame, suggestions, first };
