// MediCore - voice layer: talk to the engineer (MediCore AI), device co-pilot on scan, and walking rounds.
// Uses the browser's own speech recognition and voice; nothing is sent anywhere except to this server.
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
window.MCVoice = (() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = { speak: 'speechSynthesis' in window, listen: !!SR };
  const AR = /[\u0600-\u06FF]/;
  const dirFor = s => (AR.test(s || '') ? 'rtl' : 'ltr'); // the language of the sentence decides its direction, not its first word
  const VOICE_KEY = 'medicore.voice';
  const enabled = () => { try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; } };
  const setEnabled = v => { try { localStorage.setItem(VOICE_KEY, v ? 'on' : 'off'); } catch { /* ignore */ } };

  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) n.append(k.nodeType ? k : document.createTextNode(String(k)));
    return n;
  };

  // ---------- speaking ----------
  let queue = [], speaking = false, keep = [];
  const clean = s => String(s || '').replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
  const chunks = text => {
    const out = []; let cur = '';
    for (const part of clean(text).split(/(?<=[.!?؟؛۔\n])\s+/)) {
      if ((cur + ' ' + part).length > 170 && cur) { out.push(cur); cur = part; } else cur = (cur + ' ' + part).trim();
    }
    if (cur) out.push(cur);
    return out;
  };
  function pickVoice(lang) {
    const vs = speechSynthesis.getVoices();
    const pre = lang.slice(0, 2);
    return vs.find(v => v.lang === lang) || vs.find(v => v.lang.slice(0, 2) === pre) || null;
  }
  function stopSpeaking() { queue = []; speaking = false; if (supported.speak) speechSynthesis.cancel(); }
  function speak(text, lang, onend) {
    if (!supported.speak || !enabled()) { if (onend) setTimeout(onend, 0); return; }
    stopSpeaking();
    const L = lang || (AR.test(text) ? 'ar' : 'en');
    const bcp = L === 'ar' ? 'ar-SA' : 'en-US';
    queue = chunks(text); speaking = true;
    const next = () => {
      if (!speaking) return;
      const part = queue.shift();
      if (!part) { speaking = false; if (onend) onend(); return; }
      const u = new SpeechSynthesisUtterance(part);
      u.lang = bcp; const v = pickVoice(bcp); if (v) u.voice = v; u.rate = L === 'ar' ? 0.95 : 1;
      u.onend = next; u.onerror = next;
      keep.push(u); if (keep.length > 8) keep.shift(); // some browsers drop utterances that are garbage collected
      speechSynthesis.speak(u);
    };
    next();
  }

  // ---------- listening ----------
  function listen(lang, cb) {
    if (!supported.listen) { cb.onerror && cb.onerror('unsupported'); return { stop() {} }; }
    const r = new SR(); r.lang = lang === 'ar' ? 'ar-SA' : 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let finalText = '', ended = false;
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const tx = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += tx; else interim += tx;
      }
      if (cb.onpartial) cb.onpartial((finalText + ' ' + interim).trim());
    };
    r.onerror = e => { if (cb.onerror) cb.onerror(e.error); };
    r.onend = () => { if (ended) return; ended = true; if (cb.onend) cb.onend(finalText.trim()); };
    try { r.start(); } catch (e) { if (cb.onerror) cb.onerror(String(e.message || e)); }
    return { stop() { try { r.stop(); } catch { /* ignore */ } } };
  }

  // ---------- orb ----------
  function orb() {
    const n = el('div', { class: 'vx-orb', 'data-state': 'idle', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
    return { el: n, set(s) { n.dataset.state = s; } };
  }

  const END_WORDS = { ar: ['توقف', 'انهاء', 'إنهاء', 'خلاص', 'اسكت', 'شكرا', 'شكراً', 'مع السلامة'], en: ['stop', 'end', 'goodbye', 'thanks', 'thank you', 'that is all'] };
  const YES_WORDS = { ar: ['تأكيد', 'أكد', 'اكد', 'نعم أكد', 'نعم اكد'], en: ['confirm', 'yes confirm', 'do it'] };
  const norm = s => String(s || '').toLowerCase().replace(/[.,!؟?،]/g, '').trim();
  const isOne = (s, list) => list.some(w => norm(w) === norm(s));

  // ---------- the engineer: a voice + text conversation, optionally about one device ----------
  // opts: { lang, api(method,url,body), assetId, title, compact, onChange }
  function copilot(opts) {
    const ar = opts.lang === 'ar', T = (a, e) => (ar ? a : e);
    let assetId = opts.assetId || null, assetName = opts.assetName || '';
    const history = []; let pending = []; let handsFree = false, rec = null, busy = false, misses = 0;
    const o = orb();
    const status = el('div', { class: 'vx-status' }, T('جاهز', 'Ready'));
    const log = el('div', { class: 'vx-log', 'aria-live': 'polite' });
    const input = el('input', { type: 'text', class: 'vx-input', placeholder: T('اكتب أو تحدث…', 'Type or talk…'), dir: 'auto', autocomplete: 'off' });
    const mic = el('button', { type: 'button', class: 'vx-mic', 'aria-label': T('تحدث', 'Talk'), title: T('اضغط وتحدث', 'Tap and talk') }, svg('mic'));
    const sendBtn = el('button', { type: 'button', class: 'vx-send', 'aria-label': T('إرسال', 'Send') }, svg('send'));
    const hf = el('button', { type: 'button', class: 'vx-hf', 'aria-pressed': 'false' }, T('محادثة حرة', 'Hands-free'));
    const quiet = el('button', { type: 'button', class: 'vx-quiet', 'aria-pressed': String(!enabled()) }, enabled() ? T('الصوت: يعمل', 'Voice: on') : T('الصوت: متوقف', 'Voice: off'));
    const chips = el('div', { class: 'vx-chips' });
    const ext = el('input', { type: 'checkbox' });
    const extWrap = el('label', { class: 'vx-ext', hidden: true }, ext, ' ', T('السماح بإرسال هذه الرسائل إلى مزوّد الذكاء الاصطناعي الخارجي', 'Allow sending these messages to the external AI provider'));

    const bubble = (who, text) => { const b = el('div', { class: 'vx-b ' + who, dir: dirFor(text) }, text); log.append(b); log.scrollTop = log.scrollHeight; return b; };
    const state = (s, label) => { o.set(s); status.textContent = label; };
    const setChips = () => {
      chips.replaceChildren(...(assetId
        ? [[T('حالة الجهاز', 'Status'), T('ما حالة الجهاز؟', 'What is its status?')], [T('ماذا أفعل؟', 'What now?'), T('ماذا أفعل الآن؟', 'What should I do now?')], [T('الصيانة القادمة', 'Next PM'), T('متى الصيانة القادمة؟', 'When is the next PM?')], [T('آخر عمل', 'Last job'), T('ما آخر عمل أُنجز؟', 'What was the last job?')]]
        : [[T('المتوقفة', 'Stopped'), T('ما الأجهزة المتوقفة؟', 'Which devices are stopped?')], [T('المتأخرة', 'Overdue'), T('ما الصيانة المتأخرة؟', 'What is overdue?')], [T('ملخص', 'Summary'), T('أعطني ملخصاً', 'Give me a summary')]])
        .map(([l, q]) => el('button', { type: 'button', class: 'vx-chip', onclick: () => ask(q) }, l)));
    };

    const proposal = a => {
      const card = el('div', { class: 'vx-prop' }, el('b', {}, T('تغيير مقترح', 'Proposed change')), el('p', {}, a.summary));
      const done = async () => {
        ok.disabled = true;
        try {
          const r = await opts.api('POST', '/api/assistant/execute', { action: { type: a.type, params: a.params }, lang: opts.lang });
          card.replaceChildren(el('p', { class: 'vx-ok' }, T('تم: ', 'Done: ') + r.summary));
          pending = pending.filter(x => x !== run); if (opts.onChange) opts.onChange();
          if (enabled() && handsFree) speak(T('تم التنفيذ.', 'Done.'), opts.lang, relisten);
        } catch (e) { ok.disabled = false; card.append(el('p', { class: 'vx-err' }, e.message)); }
      };
      const run = { done, card };
      const ok = el('button', { type: 'button', class: 'vx-btn primary', onclick: done }, T('تأكيد', 'Confirm'));
      card.append(el('div', { class: 'vx-row' }, ok, el('button', { type: 'button', class: 'vx-btn', onclick: () => { card.remove(); pending = pending.filter(x => x !== run); } }, T('تجاهل', 'Dismiss'))));
      pending.push(run); log.append(card); log.scrollTop = log.scrollHeight;
    };

    async function ask(text) {
      text = String(text || '').trim();
      if (text.length < 2 || busy) return;
      // Spoken "confirm" applies only to a change the engineer has just proposed, and only as the whole utterance.
      if (pending.length && isOne(text, YES_WORDS[opts.lang] || YES_WORDS.en)) { bubble('me', text); input.value = ''; pending[0].done(); return; }
      busy = true; input.value = ''; bubble('me', text); const w = bubble('ai muted', T('يفكر…', 'Thinking…'));
      state('thinking', T('يفكر…', 'Thinking…'));
      try {
        const r = await opts.api('POST', '/api/assistant/chat', { message: text, history: history.slice(-16), asset_id: assetId || undefined, external_ai_consent: ext.checked });
        extWrap.hidden = !r.external_available;
        w.className = 'vx-b ai'; w.textContent = r.reply; w.dir = dirFor(r.reply); history.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply });
        (r.actions || []).forEach(proposal);
        state('speaking', T('يتحدث…', 'Speaking…'));
        speak(r.reply + ((r.actions || []).length ? ' ' + T('قل: تأكيد، لتنفيذ التغيير.', 'Say: confirm, to apply the change.') : ''), opts.lang, () => { state('idle', T('جاهز', 'Ready')); relisten(); });
        if (!supported.speak || !enabled()) { state('idle', T('جاهز', 'Ready')); relisten(); }
      } catch (e) { w.className = 'vx-b err'; w.textContent = e.message; state('idle', T('جاهز', 'Ready')); }
      finally { busy = false; }
    }

    function stopListening() { if (rec) { rec.stop(); rec = null; } }
    function listenOnce() {
      if (!supported.listen) { status.textContent = T('هذا المتصفح لا يدعم التعرف على الكلام. اكتب سؤالك.', 'This browser cannot listen. Type your question.'); return; }
      stopSpeaking(); stopListening();
      state('listening', T('أستمع…', 'Listening…')); mic.classList.add('on');
      rec = listen(opts.lang, {
        onpartial: tx => { input.value = tx; },
        onerror: err => {
          mic.classList.remove('on');
          if (err === 'not-allowed' || err === 'service-not-allowed') { handsFree = false; syncHf(); status.textContent = T('اسمح للمتصفح باستخدام الميكروفون.', 'Allow the microphone for this site.'); }
        },
        onend: tx => {
          mic.classList.remove('on'); rec = null;
          if (!tx) { state('idle', T('جاهز', 'Ready')); if (handsFree && ++misses < 3) listenOnce(); else { misses = 0; if (handsFree) { handsFree = false; syncHf(); } } return; }
          misses = 0;
          if (handsFree && isOne(tx, END_WORDS[opts.lang] || END_WORDS.en)) { handsFree = false; syncHf(); bubble('me', tx); state('idle', T('انتهت المحادثة', 'Conversation ended')); return; }
          ask(tx);
        },
      });
    }
    function relisten() { if (handsFree && !busy) setTimeout(listenOnce, 250); }
    function syncHf() { hf.setAttribute('aria-pressed', String(handsFree)); hf.classList.toggle('on', handsFree); }

    mic.onclick = () => { if (rec) { stopListening(); mic.classList.remove('on'); state('idle', T('جاهز', 'Ready')); } else listenOnce(); };
    sendBtn.onclick = () => ask(input.value);
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ask(input.value); } });
    hf.onclick = () => { handsFree = !handsFree; syncHf(); if (handsFree) listenOnce(); else { stopListening(); stopSpeaking(); state('idle', T('جاهز', 'Ready')); } };
    quiet.onclick = () => { const v = !enabled(); setEnabled(v); if (!v) stopSpeaking(); quiet.textContent = v ? T('الصوت: يعمل', 'Voice: on') : T('الصوت: متوقف', 'Voice: off'); quiet.setAttribute('aria-pressed', String(!v)); };
    if (!supported.listen) mic.title = T('التعرف على الكلام غير مدعوم في هذا المتصفح', 'Speech recognition is not supported in this browser');

    const title = el('div', { class: 'vx-title' }, opts.title || T('تحدث مع المهندس', 'Talk to the engineer'));
    const sub = el('div', { class: 'vx-sub' }, assetName || '');
    const root = el('section', { class: 'vx' + (opts.compact ? ' compact' : '') },
      el('div', { class: 'vx-head' }, o.el, el('div', { class: 'vx-htxt' }, title, sub, status), el('div', { class: 'vx-tools' }, hf, quiet)),
      log, chips, extWrap,
      el('div', { class: 'vx-bar' }, input, mic, sendBtn));
    setChips();
    bubble('ai', assetId ? T('أنا معك على هذا الجهاز. اسألني عن حالته أو قل لي ما لاحظته.', 'I am with you on this device. Ask me about it or tell me what you notice.')
      : T('أنا مهندس MediCore الذكي. اسألني أو أعطني أمراً، أو اضغط الميكروفون وتحدث.', 'I am the MediCore engineer. Ask me, give me a command, or tap the mic and talk.'));
    return {
      el: root,
      ask,
      setAsset(id, name) { assetId = id; assetName = name || ''; sub.textContent = assetName; history.length = 0; pending = []; setChips(); },
      stop() { handsFree = false; syncHf(); stopListening(); stopSpeaking(); state('idle', T('جاهز', 'Ready')); },
    };
  }

  // ---------- icons ----------
  function svg(name) {
    const P = {
      mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
      send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
      scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    };
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', 20); s.setAttribute('height', 20); s.setAttribute('class', 'ic');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', 2); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.innerHTML = P[name] || '';
    return s;
  }
  function ring(score) {
    const R = 26, C = 2 * Math.PI * R, tone = score >= 80 ? 'ok' : score >= 50 ? 'warn' : 'bad';
    const w = el('div', { class: 'vx-ring ' + tone });
    w.innerHTML = `<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="${R}" class="bg"/><circle cx="32" cy="32" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - score / 100)}" transform="rotate(-90 32 32)"/></svg><b>${score}</b>`;
    return w;
  }
  function beep(freq, len) {
    try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = beep.c || (beep.c = new A()), o = c.createOscillator(), g = c.createGain(); o.frequency.value = freq; g.gain.value = .04; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + len); } catch { /* ignore */ }
  }

  // ---------- walking rounds: move between devices; each one is recognised, announced and remembered ----------
  // opts: { lang, api, onOpenDevice(id) }
  function patrol(opts) {
    const ar = opts.lang === 'ar', T = (a, e) => (ar ? a : e);
    const visited = new Map(); // id -> { b, at }
    let stream = null, timer = null, current = null, lastCode = '', lastAt = 0, busy = false, finished = false;
    const video = el('video', { playsinline: true, muted: true, class: 'vx-video' });
    const lock = el('div', { class: 'vx-lock' }, T('تم التعرف', 'LOCKED'));
    const stage = el('div', { class: 'vx-stage' }, video, el('div', { class: 'vx-beam' }), el('i', { class: 'c tl' }), el('i', { class: 'c tr' }), el('i', { class: 'c bl' }), el('i', { class: 'c br' }), lock,
      el('div', { class: 'vx-idle' }, svg('scan'), el('span', {}, T('وجّه الكاميرا إلى رمز الجهاز التالي', 'Point the camera at the next device'))));
    const msg = el('div', { class: 'vx-msg' });
    const target = el('div', { class: 'vx-target', hidden: true });
    const trail = el('div', { class: 'vx-trail' });
    const counter = el('span', { class: 'vx-count' }, '0');
    const code = el('input', { type: 'text', class: 'vx-input', placeholder: T('رقم الأصل أو امسح بقارئ باركود', 'Asset tag, or use a barcode reader'), dir: 'auto', autocomplete: 'off' });
    const camBtn = el('button', { type: 'button', class: 'vx-btn primary' }, svg('scan'), ' ', T('تشغيل الكاميرا', 'Start camera'));
    const endBtn = el('button', { type: 'button', class: 'vx-btn' }, T('إنهاء الجولة', 'Finish round'));
    const eng = copilot({ lang: opts.lang, api: opts.api, compact: true, title: T('المهندس معك في الجولة', 'Engineer on your round'), onChange: () => current && announce(current.id, true) });
    const summary = el('div', { class: 'vx-summary', hidden: true });

    function renderTrail() {
      counter.textContent = String(visited.size);
      trail.replaceChildren(...[...visited.values()].map(v => {
        const tone = v.b.health.score >= 80 ? 'ok' : v.b.health.score >= 50 ? 'warn' : 'bad';
        return el('button', { type: 'button', class: 'vx-dot ' + tone, title: v.b.short, onclick: () => show(v.b) }, v.b.asset.tag);
      }));
    }
    function show(b) {
      current = b.asset;
      eng.setAsset(b.asset.id, `${b.asset.name || ''} · ${b.asset.tag}`);
      const tone = b.health.score >= 80 ? 'ok' : b.health.score >= 50 ? 'warn' : 'bad';
      target.hidden = false; target.className = 'vx-target ' + tone;
      target.replaceChildren(ring(b.health.score), el('div', { class: 'vx-tinfo' },
        el('div', { class: 'vx-tname', dir: dirFor(b.asset.name) }, b.asset.name || b.asset.tag), el('div', { class: 'vx-ttag' }, b.asset.tag + ' · ' + b.asset.status),
        el('div', { class: 'vx-tline', dir: dirFor(b.short) }, b.short), el('div', { class: 'vx-tnext', dir: dirFor(b.next_step) }, b.next_step)),
        el('div', { class: 'vx-trow' }, opts.onOpenDevice ? el('button', { type: 'button', class: 'vx-btn', onclick: () => opts.onOpenDevice(b.asset.id, b.asset.tag) }, T('فتح الجهاز', 'Open device')) : null,
          el('button', { type: 'button', class: 'vx-btn', onclick: () => speak(b.text, opts.lang) }, T('التفاصيل صوتياً', 'Read details'))));
    }
    async function announce(id, quietly) {
      const b = await opts.api('GET', `/api/assets/${id}/briefing?lang=${opts.lang}`);
      const prev = visited.get(id);
      visited.set(id, { b, at: Date.now() }); show(b); renderTrail();
      if (!quietly && !(prev && Date.now() - prev.at < 60000)) speak(b.short + ' ' + (b.health.score < 80 ? b.next_step : ''), opts.lang);
    }
    async function onCode(raw) {
      raw = String(raw || '').trim(); if (!raw || busy || finished) return;
      const m = raw.match(/[?&]asset=([^&#]+)/); if (m) raw = decodeURIComponent(m[1]);
      if (raw === lastCode && Date.now() - lastAt < 8000) return; // the same label stays in view for a few seconds
      busy = true; lastCode = raw; lastAt = Date.now(); msg.textContent = '';
      try {
        const r = await opts.api('GET', '/api/lookup/asset?code=' + encodeURIComponent(raw));
        stage.classList.add('locked'); setTimeout(() => stage.classList.remove('locked'), 900);
        beep(880, .08); try { navigator.vibrate && navigator.vibrate([25, 35, 25]); } catch { /* ignore */ }
        await announce(r.id, false);
      } catch (e) { msg.textContent = T('لم أجد جهازاً بهذا الرمز: ', 'No device found for that code: ') + e.message; lastCode = ''; }
      finally { busy = false; }
    }
    async function startCamera() {
      if (!('BarcodeDetector' in window)) { msg.textContent = T('هذا المتصفح لا يقرأ الرموز بالكاميرا. استخدم قارئ باركود أو اكتب رقم الأصل، أو افتح الصفحة من Chrome على الهاتف.', 'This browser cannot read codes with the camera. Use a barcode reader, type the tag, or open this page in Chrome on your phone.'); return; }
      try {
        const det = new window.BarcodeDetector();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream; await video.play(); stage.classList.add('live'); camBtn.lastChild.textContent = T('إيقاف الكاميرا', 'Stop camera');
        timer = setInterval(async () => { const c = await det.detect(video).catch(() => []); if (c[0]) onCode(c[0].rawValue); }, 350);
      } catch (e) { msg.textContent = T('الكاميرا غير متاحة: ', 'Camera unavailable: ') + e.message + T('. تحتاج الكاميرا إلى HTTPS على الأجهزة البعيدة.', '. The camera needs HTTPS on remote devices.'); }
    }
    function stopCamera() { if (stream) stream.getTracks().forEach(t => t.stop()); clearInterval(timer); stream = null; stage.classList.remove('live'); camBtn.lastChild.textContent = T('تشغيل الكاميرا', 'Start camera'); }
    camBtn.onclick = () => (stream ? stopCamera() : startCamera());
    code.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = code.value; code.value = ''; onCode(v); } });

    async function finish() {
      if (finished) return; finished = true; stopCamera(); eng.stop(); stopSpeaking();
      const all = [...visited.values()].map(v => v.b), need = all.filter(b => b.health.score < 80);
      const line = all.length
        ? T(`انتهت الجولة. فحصت ${all.length} جهازاً، منها ${need.length} تحتاج متابعة.`, `Round finished. You checked ${all.length} device(s); ${need.length} need follow-up.`)
        : T('انتهت الجولة دون أجهزة.', 'Round finished with no devices.');
      summary.hidden = false;
      summary.replaceChildren(el('h3', {}, line), ...need.map(b => el('div', { class: 'vx-sline', dir: dirFor(b.short) }, el('b', {}, b.asset.tag), ' ', b.short)), el('button', { type: 'button', class: 'vx-btn', onclick: () => speak(line + ' ' + need.map(b => b.short).join(' '), opts.lang) }, T('استمع للملخص', 'Hear the summary')));
      speak(line, opts.lang);
      try { await opts.api('POST', '/api/patrol', { visited: [...visited.keys()] }); summary.append(el('div', { class: 'vx-note' }, T('سُجلت الجولة في سجل النشاط.', 'The round was saved to the activity log.'))); } catch { /* the round still shows locally */ }
    }
    endBtn.onclick = finish;

    const root = el('section', { class: 'vx-patrol' },
      el('div', { class: 'vx-phead' }, el('div', {}, el('div', { class: 'vx-title' }, T('جولة على الأجهزة', 'Device round')), el('div', { class: 'vx-sub' }, T('امشِ بين الأجهزة؛ يتعرف عليها المساعد ويخبرك بحالتها', 'Walk between devices; the engineer recognises each and tells you its state'))), el('div', { class: 'vx-counter' }, counter, el('small', {}, T('جهاز', 'devices')))),
      stage, msg, el('div', { class: 'vx-bar' }, code, camBtn, endBtn), target, trail, summary, eng.el);
    return { el: root, stop() { stopCamera(); eng.stop(); stopSpeaking(); }, onCode };
  }

  return { supported, speak, stopSpeaking, listen, copilot, patrol, orb, ring, enabled, setEnabled };
})();
