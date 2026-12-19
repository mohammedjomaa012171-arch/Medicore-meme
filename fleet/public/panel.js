// MediCore central panel - browser side. Plain JavaScript, no external libraries.
'use strict';
const app = document.getElementById('app');
const logoutBtn = document.getElementById('logout');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function api(method, url, body) {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Libre': '1' }, body: body === undefined ? undefined : JSON.stringify(body) });
  let data; try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) { const err = new Error(data.error || 'Request failed'); err.status = res.status; throw err; }
  return data;
}
function setError(id, msg) { const el = document.getElementById(id); if (el) el.textContent = msg || ''; }

function askReason(title, label, required = true) {
  return new Promise(resolve => {
    const dlg = document.getElementById('dlg'); const form = document.getElementById('dlgForm');
    form.innerHTML = `<h2>${esc(title)}</h2><label>${esc(label)}</label><textarea id="dlgText" rows="3" ${required ? 'required' : ''}></textarea>
      <div class="err" id="dlgErr"></div><div style="display:flex;gap:.5rem;justify-content:flex-start"><button class="btn primary" value="ok" id="dlgOk">تأكيد</button><button class="btn" value="cancel">إلغاء</button></div>`;
    dlg.onclose = () => resolve(dlg.returnValue === 'ok' ? document.getElementById('dlgText').value : null);
    document.getElementById('dlgOk').onclick = e => {
      const v = document.getElementById('dlgText').value.trim();
      if (required && v.length < 3) { e.preventDefault(); document.getElementById('dlgErr').textContent = 'اكتب السبب (ثلاثة أحرف على الأقل).'; return; }
      dlg.returnValue = 'ok';
    };
    dlg.showModal();
  });
}

function loginView(setup) {
  logoutBtn.classList.add('hidden');
  app.innerHTML = `<section class="card" style="max-width:420px;margin:2rem auto">
    <h1>${setup ? 'إنشاء حساب المالك' : 'تسجيل الدخول'}</h1>
    <form id="authForm">
      <label>اسم المستخدم</label><input id="u" autocomplete="username" required value="${setup ? 'owner' : ''}">
      <label>كلمة المرور${setup ? ' (10 أحرف على الأقل، أرقام وحروف)' : ''}</label><input id="p" type="password" autocomplete="${setup ? 'new-password' : 'current-password'}" required>
      <div class="err" id="authErr"></div>
      <button class="btn primary" type="submit">${setup ? 'إنشاء الحساب' : 'دخول'}</button>
    </form></section>`;
  document.getElementById('authForm').onsubmit = async e => {
    e.preventDefault();
    try {
      if (setup) { await api('POST', '/api/setup', { username: u.value, password: p.value }); }
      await api('POST', '/api/login', { username: u.value, password: p.value });
      start();
    } catch (err) { setError('authErr', err.message); }
  };
  const u = document.getElementById('u'); const p = document.getElementById('p');
}

function chip(site) {
  if (!site.online) return '<span class="chip off">لا يستجيب</span>';
  if (site.stop) return '<span class="chip stopped">متوقف</span>';
  return '<span class="chip on">يعمل</span>';
}

async function dashboard() {
  const [{ sites }, { rows }] = await Promise.all([api('GET', '/api/sites'), api('GET', '/api/log')]);
  app.innerHTML = `
    <section class="card"><h1>المستشفيات (${sites.length})</h1>
      ${sites.length ? `<table><thead><tr><th>المستشفى</th><th>الحالة</th><th>السبب</th><th>إجراء</th><th></th></tr></thead><tbody>
        ${sites.map(s => `<tr>
          <td>${esc(s.name)}<div class="muted">${esc(s.base_url)}</div></td>
          <td>${chip(s)}</td>
          <td class="muted">${s.stop ? esc(s.stop.reason) : (s.online ? '' : esc(s.error || ''))}</td>
          <td>${!s.online ? '' : s.stop
            ? `<button class="btn" data-act="resume" data-id="${s.id}">استئناف</button>`
            : `<button class="btn danger" data-act="stop" data-id="${s.id}">إيقاف</button>`}</td>
          <td><button class="btn ghost" data-act="remove" data-id="${s.id}">حذف</button></td>
        </tr>`).join('')}</tbody></table>` : '<p class="muted">لم تُضف أي مستشفى بعد.</p>'}
    </section>
    <section class="card"><h2>إضافة مستشفى</h2>
      <form id="addForm">
        <label>اسم المستشفى</label><input id="sName" required>
        <label>العنوان (https://)</label><input id="sUrl" required placeholder="https://medicore.hospital.org">
        <label>رمز الوصول من لوحة النظام في ذلك المستشفى</label><input id="sTok" required autocomplete="off">
        <div class="err" id="addErr"></div><button class="btn primary">إضافة</button>
      </form></section>
    <section class="card"><h2>سجل الإجراءات</h2>
      ${rows.length ? `<table><thead><tr><th>الوقت</th><th>المستشفى</th><th>الإجراء</th><th>السبب</th><th>النتيجة</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td class="muted">${esc(r.at)}</td><td>${esc(r.site_name || '—')}</td><td>${esc(r.action)}</td><td>${esc(r.reason || r.detail || '')}</td><td>${r.ok ? 'تم' : `<span style="color:var(--bad)">فشل: ${esc(r.detail)}</span>`}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا يوجد بعد.</p>'}
    </section>`;

  document.getElementById('addForm').onsubmit = async e => {
    e.preventDefault();
    try {
      await api('POST', '/api/sites', { name: sName.value, base_url: sUrl.value, token: sTok.value });
      dashboard();
    } catch (err) { setError('addErr', err.message); }
  };
  const sName = document.getElementById('sName'), sUrl = document.getElementById('sUrl'), sTok = document.getElementById('sTok');
  app.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
    const id = btn.dataset.id, act = btn.dataset.act;
    try {
      if (act === 'stop') {
        const reason = await askReason('إيقاف المستشفى', 'سبب الإيقاف (اكتبه يدوياً)');
        if (!reason) return;
        await api('POST', `/api/sites/${id}/stop`, { reason });
      } else if (act === 'resume') {
        await api('POST', `/api/sites/${id}/resume`, {});
      } else if (act === 'remove') {
        if (!confirm('حذف هذا المستشفى من اللوحة؟ لن يتأثر النظام نفسه.')) return;
        await api('DELETE', `/api/sites/${id}`);
      }
      dashboard();
    } catch (err) { alert(err.message); }
  });
}

async function start() {
  logoutBtn.classList.remove('hidden');
  try { await api('GET', '/api/me'); await dashboard(); }
  catch (err) { if (err.status === 401) return boot(); alert(err.message); }
}

async function boot() {
  const st = await api('GET', '/api/setup');
  if (st.needsSetup) return loginView(true);
  try { await api('GET', '/api/me'); return start(); } catch { return loginView(false); }
}

logoutBtn.onclick = async () => { await api('POST', '/api/logout', {}).catch(() => {}); boot(); };
boot().catch(err => { app.textContent = err.message; });
