// MediCore - shared shell for the separate interfaces (platform admin, founder, mobile).
// Small and dependency-free: API helper, DOM helper, icons, theme, language, login and the AI assistant panel.
'use strict';
const MC = (() => {
  const LANG_KEY = 'medicore.ui.language', THEME_KEY = 'medicore.theme';
  let lang = localStorage.getItem(LANG_KEY) || 'ar';
  const t = (ar, en) => (lang === 'ar' ? ar : en);
  const ICONS = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0"/>',
    pulse: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    orders: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
    chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3zM12 9v4M12 17h.01"/>',
    power: '<path d="M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
    out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  };
  function icon(n, size = 20) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('class', 'ic');
    s.innerHTML = ICONS[n] || ICONS.home; return s;
  }
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  }
  async function api(method, url, body) {
    const init = { method, headers: { 'X-Libre': '1' }, credentials: 'same-origin' };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    const res = await fetch(url, init);
    const txt = await res.text(); let data; try { data = JSON.parse(txt); } catch { data = {}; }
    if (!res.ok) { const e = new Error(data.error || res.statusText); e.status = res.status; throw e; }
    return data;
  }
  function toast(msg, bad) {
    const el = h('div', { class: 'mc-toast' + (bad ? ' bad' : '') }, msg); document.body.append(el);
    setTimeout(() => el.remove(), 3500);
  }
  function applyTheme(m) { document.documentElement.dataset.theme = m; localStorage.setItem(THEME_KEY, m); }
  applyTheme(localStorage.getItem(THEME_KEY) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  function setLang(l) { localStorage.setItem(LANG_KEY, l); location.reload(); }
  const tools = () => h('div', { class: 'mc-tools' },
    h('button', { class: 'mc-icon', title: t('الوضع الليلي', 'Night mode'), onclick: () => { applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); } }, icon('moon')),
    h('button', { class: 'mc-pill', onclick: () => setLang(lang === 'ar' ? 'en' : 'ar') }, lang === 'ar' ? 'EN' : 'عربي'));

  // Sign-in screen. `allow(user)` decides whether this interface accepts the account.
  async function boot({ title, subtitle, allow, denied, start }) {
    const root = document.getElementById('app');
    const logout = async () => { try { await api('POST', '/api/auth/logout'); } catch {} location.reload(); };
    const form = (msg) => {
      const u = h('input', { autocomplete: 'username', placeholder: t('اسم المستخدم', 'Username') });
      const p = h('input', { type: 'password', autocomplete: 'current-password', placeholder: t('كلمة المرور', 'Password') });
      const err = h('p', { class: 'mc-err' }, msg || '');
      const go = async (ev) => {
        ev.preventDefault();
        try { await api('POST', '/api/auth/login', { username: u.value.trim(), password: p.value }); enter(); }
        catch (e) { err.textContent = e.message; }
      };
      root.replaceChildren(h('div', { class: 'mc-login' }, tools(),
        h('form', { class: 'mc-card', onsubmit: go }, h('img', { src: '/logo.svg', alt: 'MediCore', class: 'mc-logo' }),
          h('h1', {}, title), h('p', { class: 'mc-muted' }, subtitle), u, p, err,
          h('button', { class: 'mc-btn primary', type: 'submit' }, t('دخول', 'Sign in')))));
    };
    async function enter() {
      let me; try { me = (await api('GET', '/api/auth/me')).user; } catch { return form(); }
      if (!me) return form();
      if (!allow(me)) { await api('POST', '/api/auth/logout').catch(() => {}); return form(denied); }
      root.replaceChildren(); start(me, root, logout);
    }
    enter();
  }

  // AI assistant panel: chat + confirmable proposals (same server rules as the main app).
  function assistant(onChange) {
    if (window.MCVoice) return MCVoice.copilot({ lang, api, onChange }).el; // voice + text engineer
    const log = h('div', { class: 'mc-chat-log' });
    const input = h('input', { placeholder: t('اكتب طلبك… مثال: أوقف الجهاز <الرقم> بسبب عطل', 'Ask or command… e.g. stop device <tag> because …') });
    const history = [];
    const bubble = (cls, text) => { const b = h('div', { class: 'mc-bubble ' + cls }, text); log.append(b); log.scrollTop = log.scrollHeight; return b; };
    const proposal = (a) => {
      const card = h('div', { class: 'mc-proposal' }, h('strong', {}, t('تغيير مقترح', 'Proposed change')), h('p', {}, a.summary));
      const ok = h('button', { class: 'mc-btn primary', onclick: async () => {
        ok.disabled = true;
        try { const r = await api('POST', '/api/assistant/execute', { action: { type: a.type, params: a.params }, lang }); card.replaceChildren(h('p', { class: 'mc-ok' }, t('تم: ', 'Done: ') + r.summary)); if (onChange) onChange(); }
        catch (e) { ok.disabled = false; toast(e.message, true); }
      } }, t('تأكيد', 'Confirm'));
      card.append(h('div', { class: 'mc-row' }, ok, h('button', { class: 'mc-btn', onclick: () => card.remove() }, t('تجاهل', 'Dismiss'))));
      log.append(card); log.scrollTop = log.scrollHeight;
    };
    const extBox = h('input', { type: 'checkbox' });
    const extWrap = h('label', { class: 'mc-muted small', hidden: true }, extBox, ' ', t('السماح بإرسال هذه الرسالة إلى مزوّد الذكاء الاصطناعي الخارجي (وإلا يُجاب محلياً)', 'Allow sending this message to the external AI provider (otherwise answered locally)'));
    const send = async (ev) => {
      ev && ev.preventDefault(); const text = input.value.trim(); if (text.length < 2) return; input.value = '';
      bubble('me', text); const w = bubble('ai muted', t('يفكر…', 'Thinking…'));
      try {
        const r = await api('POST', '/api/assistant/chat', { message: text, history: history.slice(-16), external_ai_consent: extBox.checked });
        extWrap.hidden = !r.external_available;
        w.className = 'mc-bubble ai'; w.textContent = r.reply; history.push({ role: 'user', content: text }, { role: 'assistant', content: r.reply });
        (r.actions || []).forEach(proposal);
        if (r.card) log.append(h('div', { class: 'ai-card' }, h('b', {}, `${r.card.name || ''} · ${r.card.manufacturer || ''} ${r.card.model || ''}`), ...[r.card.risk_class, r.card.criticality, r.card.pm_interval_months ? 'PM ' + r.card.pm_interval_months + t('ش', 'm') : null].filter(Boolean).map(x => h('span', { class: 'mc-badge' }, x)), r.card.recalls_total ? h('span', { class: 'mc-badge bad' }, r.card.recalls_total + t(' استدعاء', ' recalls')) : null));
        log.querySelectorAll('.ai-chips').forEach(x => x.remove());
        if ((r.suggestions || []).length) log.append(h('div', { class: 'ai-chips' }, r.suggestions.map(sg => h('button', { type: 'button', class: 'ai-chip', onclick: () => { input.value = sg.text; input.focus(); if (!sg.fill) send(); } }, sg.label))));
        log.scrollTop = log.scrollHeight;
      } catch (e) { w.className = 'mc-bubble ai bad'; w.textContent = e.message; }
    };
    bubble('ai', t('مرحباً، أنا MediCore AI، رفيقك في ضمان جاهزية أجهزتك. اسألني، أو أعطني أمراً، أو اطلب مني البحث عن أي جهاز وأعطاله.', 'Hi, I am MediCore AI, your partner in keeping devices ready. Ask me, give me a command, or have me look up any device and its faults.'));
    return h('section', { class: 'mc-chat' }, log, extWrap, h('form', { class: 'mc-row', onsubmit: send }, input, h('button', { class: 'mc-btn primary', type: 'submit', 'aria-label': t('إرسال', 'Send') }, icon('send', 18))),
      h('p', { class: 'mc-muted small' }, t('لا يتغير أي شيء حتى تؤكد كل تغيير.', 'Nothing changes until you confirm each change.')));
  }
  return { t, h, icon, api, toast, boot, tools, assistant, get lang() { return lang; } };
})();
