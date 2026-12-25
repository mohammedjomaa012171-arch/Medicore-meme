// MediCore platform-manager interface: operate the system (not the hospital's daily work).
const { t, h, icon, api, toast } = MC;
MC.boot({
  title: t('واجهة مدير المنصة', 'Platform manager'), subtitle: t('تشغيل النظام والمستخدمون والنسخ الاحتياطية', 'Operate the system, users and backups'),
  allow: u => u.role === 'admin', denied: t('هذه الواجهة لمدير المنصة فقط.', 'This interface is for the platform manager only.'),
  start(me, root, logout) {
    const main = h('main', { class: 'mc-main' });
    const tabs = [['overview', 'home', t('نظرة عامة', 'Overview')], ['users', 'users', t('المستخدمون', 'Users')], ['backups', 'db', t('النسخ الاحتياطية', 'Backups')], ['ai', 'chat', t('المساعد الذكي', 'AI assistant')]];
    let cur = 'overview';
    const btns = tabs.map(([k, ic, label]) => h('button', { class: 'nav', 'data-k': k, onclick: () => go(k) }, icon(ic), label));
    const nav = h('nav', { class: 'mc-side' }, h('img', { src: '/logo.jpg', alt: 'MediCore' }), h('div', { class: 'who' }, me.full_name), ...btns, h('div', { class: 'sp' }),
      h('a', { class: 'nav', href: '/', style: 'color:inherit;padding:.65rem .8rem' }, t('تطبيق المستشفى', 'Hospital app')), h('button', { class: 'nav', onclick: logout }, icon('out'), t('خروج', 'Sign out')));
    const bar = h('div', { class: 'mc-bar', style: '--n:4' }, ...tabs.map(([k, ic, label]) => h('button', { 'data-k': k, onclick: () => go(k) }, icon(ic, 22), label)));
    root.append(h('div', { class: 'mc-layout' }, nav, main), bar);
    const kpi = (v, l, c = '') => h('div', { class: 'mc-kpi ' + c }, h('b', {}, v), h('span', {}, l));
    const date = s => new Date(s).toLocaleString(MC.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
    const views = {
      async overview() {
        const [c, st] = await Promise.all([api('GET', '/api/admin/console'), api('GET', '/api/system/state')]);
        const stopped = !!st.stop;
        const reason = h('input', { placeholder: t('سبب إيقاف النظام (اكتبه بيدك)', 'Reason for stopping the system') });
        const sw = h('button', { class: 'mc-btn ' + (stopped ? 'primary' : 'danger'), onclick: async () => {
          try { if (stopped) await api('POST', '/api/system/resume'); else await api('POST', '/api/system/stop', { reason: reason.value }); toast(t('تم', 'Done')); go('overview'); } catch (e) { toast(e.message, true); }
        } }, icon('power', 18), stopped ? t('استئناف تشغيل النظام', 'Resume system') : t('إيقاف النظام', 'Stop system'));
        return [
          h('div', { class: 'mc-grid' }, kpi(stopped ? t('متوقف', 'Stopped') : t('يعمل', 'Running'), t('حالة النظام', 'System state'), stopped ? 'bad' : 'ok'),
            kpi(c.work.open_work_orders, t('أوامر عمل مفتوحة', 'Open work orders')), kpi(c.work.assets_out_of_service, t('أجهزة متوقفة', 'Stopped devices'), c.work.assets_out_of_service ? 'warn' : ''),
            kpi(c.work.overdue_pm, t('صيانة وقائية متأخرة', 'Overdue PM'), c.work.overdue_pm ? 'warn' : ''), kpi(c.people.active_sessions, t('جلسات نشطة', 'Active sessions'))),
          h('section', { class: 'mc-panel' }, h('h2', {}, t('التحكم في تشغيل النظام', 'System control')), h('p', { class: 'mc-muted' }, stopped ? st.stop.reason : t('الإيقاف يمنع الجميع عدا المدير حتى تستأنف.', 'Stopping blocks everyone except administrators.')),
            h('div', { class: 'mc-row' }, stopped ? null : reason, sw)),
          h('section', { class: 'mc-panel' }, h('h2', {}, t('التكاملات والصحة', 'Integrations and health')),
            h('p', {}, t('الذكاء الاصطناعي الخارجي: ', 'External AI: '), h('span', { class: 'mc-badge ' + (c.integrations.ai_assistant_configured ? 'ok' : '') }, c.integrations.ai_assistant_configured ? t('مفعّل', 'On') : t('غير مفعّل (المساعد المدمج يعمل)', 'Off (built-in assistant works)'))),
            h('p', {}, t('واتساب: ', 'WhatsApp: '), h('span', { class: 'mc-badge ' + (c.integrations.whatsapp_configured ? 'ok' : '') }, c.integrations.whatsapp_configured ? t('مفعّل', 'On') : t('غير مفعّل', 'Off'))),
            h('p', {}, `${t('قاعدة البيانات', 'Database')}: ${c.system.database_integrity} · v${c.system.version}`)),
          h('section', { class: 'mc-panel' }, h('h2', {}, t('آخر النشاطات', 'Recent activity')), h('div', { class: 'tw' }, h('table', {}, h('tbody', {}, ...c.recent_activity.slice(0, 10).map(a => h('tr', {}, h('td', {}, date(a.ts)), h('td', {}, a.user_name), h('td', {}, a.action), h('td', {}, a.summary)))))))];
      },
      async users() {
        const r = await api('GET', '/api/e/users?limit=200');
        return [h('section', { class: 'mc-panel' }, h('h2', {}, t('المستخدمون وأدوارهم', 'Users and roles')), h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, ...[t('الاسم', 'Name'), t('المستخدم', 'Username'), t('الدور', 'Role'), t('الحالة', 'Status')].map(x => h('th', {}, x)))),
          h('tbody', {}, ...r.rows.map(u => h('tr', {}, h('td', {}, u.full_name), h('td', {}, u.username), h('td', {}, u.role), h('td', {}, h('span', { class: 'mc-badge ' + (u.active ? 'ok' : 'bad') }, u.active ? t('نشط', 'Active') : t('معطّل', 'Disabled')))))))),
          h('p', { class: 'mc-muted small' }, t('لإضافة مستخدم أو تعديل صلاحياته افتح تطبيق المستشفى > المستخدمون.', 'To add or edit users open Hospital app > Users.')))];
      },
      async backups() {
        const r = await api('GET', '/api/backups');
        const list = r.backups || r.rows || r.files || [];
        const make = h('button', { class: 'mc-btn primary', onclick: async () => { try { await api('POST', '/api/backups'); toast(t('تم إنشاء النسخة', 'Backup created')); go('backups'); } catch (e) { toast(e.message, true); } } }, icon('db', 18), t('إنشاء نسخة احتياطية الآن', 'Create backup now'));
        return [h('section', { class: 'mc-panel' }, h('h2', {}, t('النسخ الاحتياطية', 'Backups')), make,
          list.length ? h('ul', {}, ...list.slice(0, 12).map(b => h('li', {}, h('a', { href: '/api/backups/' + encodeURIComponent(b.name || b) }, b.name || b)))) : h('p', { class: 'mc-muted' }, t('لا توجد نسخ بعد.', 'No backups yet.')))];
      },
      async ai() { return [h('section', { class: 'mc-panel' }, h('h2', {}, t('المساعد الذكي', 'AI assistant')), MC.assistant())]; },
    };
    async function go(k) {
      cur = k; [...nav.querySelectorAll('button[data-k]'), ...bar.children].forEach(b => b.classList.toggle('on', b.dataset.k === k));
      main.replaceChildren(h('div', { class: 'mc-head' }, h('h1', {}, tabs.find(x => x[0] === k)[2]), MC.tools()));
      try { main.append(...await views[k]()); } catch (e) { main.append(h('p', { class: 'mc-err' }, e.message)); }
    }
    go('overview');
  },
});
