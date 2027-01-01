// MediCore phone interface: big touch targets for the field (scan, my work, report a fault, ask AI).
const { t, h, icon, api, toast } = MC;
MC.boot({
  title: 'MediCore', subtitle: t('تطبيق الهاتف للعاملين', 'Field app for staff'), allow: () => true, denied: '',
  start(me, root, logout) {
    const main = h('main', { class: 'mc-main', style: 'padding:1rem 1rem 90px' });
    const tabs = [['home', 'home', t('الرئيسية', 'Home')], ['scan', 'scan', t('مسح', 'Scan')], ['work', 'orders', t('عملي', 'My work')], ['round', 'pulse', t('جولة', 'Round')], ['ai', 'chat', t('المساعد', 'AI')]];
    const bar = h('div', { class: 'mc-bar', style: '--n:5' }, ...tabs.map(([k, ic, l]) => h('button', { 'data-k': k, onclick: () => go(k) }, icon(ic, 24), l)));
    root.append(h('div', { class: 'mm-top' }, h('img', { src: '/logo.svg', alt: 'MediCore' }), h('div', { class: 'mc-row' }, MC.tools(), h('button', { class: 'mc-icon', onclick: logout, 'aria-label': t('خروج', 'Sign out') }, icon('out', 18)))), main, bar);
    let stream = null; const stopCam = () => { if (stream) { stream.getTracks().forEach(x => x.stop()); stream = null; } };
    async function showAsset(code) {
      const { id } = await api('GET', '/api/lookup/asset?code=' + encodeURIComponent(code));
      const [a, b] = await Promise.all([api('GET', '/api/e/assets/' + id), api('GET', `/api/assets/${id}/briefing?lang=${MC.lang}`)]);
      const row = a.row || a; const stopped = row.status === 'Out of Service';
      const say = h('button', { class: 'mc-btn', onclick: () => { try { const u = new SpeechSynthesisUtterance(b.text); u.lang = MC.lang === 'ar' ? 'ar-SA' : 'en-US'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} } }, t('استماع', 'Listen'));
      const reason = h('input', { placeholder: t('سبب الإيقاف / العطل', 'Fault / stop reason') });
      const report = h('button', { class: 'mc-btn danger', onclick: async () => {
        try { await api('POST', `/api/assets/${id}/stop`, { reason: reason.value, create_work_order: true }); toast(t('تم إيقاف الجهاز وفتح أمر عمل', 'Device stopped, work order opened')); showAsset(code); } catch (e) { toast(e.message, true); } } }, t('إيقاف وإبلاغ عن عطل', 'Stop and report fault'));
      const vnote = h('input', { placeholder: t('ما الذي تم التحقق منه قبل الإعادة للخدمة؟ (اختبار، معايرة…)', 'What was verified before return to service? (tests, calibration…)') });
      const restore = h('button', { class: 'mc-btn primary', onclick: async () => { try { await api('POST', `/api/assets/${id}/restore`, { note: vnote.value }); toast(t('أُعيد للخدمة', 'Returned to service')); showAsset(code); } catch (e) { toast(e.message, true); } } }, t('إعادة للخدمة', 'Return to service'));
      main.replaceChildren(h('div', { class: 'mm-card' }, h('b', {}, `${row.asset_tag} — ${row.description || ''}`), h('span', { class: 'mc-badge ' + (stopped ? 'bad' : 'ok') }, row.status), h('p', {}, b.text), say),
        ['admin', 'supervisor', 'technician'].includes(me.role) ? h('div', { class: 'mm-card' }, stopped ? [vnote, restore] : [reason, report]) : null,
        window.MCVoice ? MCVoice.copilot({ lang: MC.lang, api, assetId: id, assetName: `${row.asset_tag} · ${row.description || ''}`, title: t('المهندس معك', 'Engineer with you'), onChange: () => showAsset(code) }).el : null,
        h('button', { class: 'mc-btn', onclick: () => go('scan') }, t('مسح جهاز آخر', 'Scan another')));
      if (window.MCVoice && MCVoice.enabled()) MCVoice.speak(b.short + ' ' + (b.health.score < 80 ? b.next_step : ''), MC.lang);
    }
    const views = {
      home: async () => {
        const a = me.role === 'requester' ? null : await api('GET', '/api/assurance').catch(() => null);
        const board = a ? h('div', { class: 'mm-card', style: 'background:linear-gradient(135deg,#0d1b2e,#14305a);color:#fff;border:0' },
          h('div', { class: 'mc-row', style: 'justify-content:space-between' }, h('div', {}, h('b', { style: 'font-size:2rem' }, (a.availability.percent ?? 100) + '%'), h('div', { class: 'small', style: 'opacity:.8' }, t('الأجهزة العاملة', 'Devices working'))),
            h('div', { style: 'text-align:end' }, h('b', { style: 'font-size:1.4rem;color:' + (a.down.length ? '#ffcc80' : '#80e0b0') }, a.down.length), h('div', { class: 'small', style: 'opacity:.8' }, t('متوقفة الآن', 'Stopped now')))),
          ...a.down.slice(0, 3).map(x => h('div', { class: 'small' }, `${x.asset_tag} · ${x.days_down ?? 0} ${t('يوم', 'd')}`))) : null;
        return [h('h2', {}, t('مرحباً ', 'Hello ') + me.full_name.split(' ')[0]), board, h('div', { class: 'mm-big' },
          h('button', { class: 'mm-action hot', onclick: () => go('scan') }, icon('scan', 28), t('امسح جهازاً', 'Scan a device')),
          h('button', { class: 'mm-action', onclick: () => go('work') }, icon('orders', 28), t('أوامر العمل الخاصة بي', 'My work orders')),
          h('button', { class: 'mm-action', onclick: () => go('ai') }, icon('chat', 28), t('اسأل MediCore AI', 'Ask MediCore AI')))];
      },
      scan: async () => {
        const code = h('input', { placeholder: t('رقم الجهاز أو الباركود', 'Device tag or barcode'), inputmode: 'text' });
        const find = async () => { try { stopCam(); await showAsset(code.value.trim()); } catch (e) { toast(e.message, true); } };
        const video = h('video', { playsinline: true, muted: true, style: 'width:100%;border-radius:16px;display:none;background:#000' });
        const cam = h('button', { class: 'mm-action hot', onclick: async () => {
          if (!('BarcodeDetector' in window)) return toast(t('الكاميرا غير مدعومة هنا، اكتب الرقم', 'Camera scanning is unsupported here, type the code'), true);
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); video.srcObject = stream; video.style.display = 'block'; await video.play();
            const det = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'code_39'] });
            const tick = async () => { if (!stream) return; try { const r = await det.detect(video); if (r[0]) { code.value = r[0].rawValue; if (navigator.vibrate) navigator.vibrate(60); return find(); } } catch {} requestAnimationFrame(tick); };
            tick();
          } catch { toast(t('تعذر فتح الكاميرا', 'Cannot open the camera'), true); }
        } }, icon('scan', 28), t('افتح الكاميرا', 'Open camera'));
        return [h('div', { class: 'mm-big' }, cam, video, code, h('button', { class: 'mc-btn primary', onclick: find }, t('بحث', 'Find')))];
      },
      work: async () => {
        const r = await api('GET', '/api/e/work_orders?limit=200');
        const mine = r.rows.filter(w => !['Completed', 'Closed', 'Cancelled'].includes(w.status) && (me.role !== 'technician' || w.assigned_to === me.id));
        return [h('h2', {}, t('أوامر العمل المفتوحة', 'Open work orders')), h('div', { class: 'mm-big' }, ...(mine.length ? mine.slice(0, 30).map(w => h('div', { class: 'mm-card' }, h('b', {}, w.wo_number), h('span', {}, `${w.type} · ${w.priority}`), h('span', { class: 'mc-muted' }, (w.problem || '').slice(0, 90)), h('span', { class: 'mc-badge' }, w.status),
          ['admin', 'supervisor', 'technician'].includes(me.role) && ['Open', 'Assigned', 'On Hold', 'Awaiting Parts'].includes(w.status) ? h('button', { class: 'mc-btn primary', onclick: async () => { try { await api('POST', `/api/wo/${w.id}/start`, {}); toast(t('بدأ العمل', 'Work started')); go('work'); } catch (e) { toast(e.message, true); } } }, t('ابدأ العمل', 'Start work')) : null)) : [h('p', { class: 'mc-muted' }, t('لا توجد أوامر مفتوحة.', 'Nothing open.'))]))];
      },
      round: async () => [MCVoice.patrol({ lang: MC.lang, api, onOpenDevice: (id, tag) => showAsset(tag).catch(e => toast(e.message, true)) }).el],
      ai: async () => [MC.assistant()],
    };
    async function go(k) {
      stopCam(); if (window.MCVoice) MCVoice.stopSpeaking(); [...bar.children].forEach(b => b.classList.toggle('on', b.dataset.k === k)); main.replaceChildren();
      try { main.append(...(await views[k]()).filter(Boolean)); } catch (e) { main.append(h('p', { class: 'mc-err' }, e.message)); }
    }
    go('home');
  },
});
