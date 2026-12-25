// MediCore founder / system-designer interface: product-level view across the whole installation.
const { t, h, icon, api } = MC;
MC.boot({
  title: t('واجهة المؤسس ومصمم النظام', 'Founder and system designer'), subtitle: t('نظرة على المنصة كمنتج: الصحة والاستخدام والذكاء الاصطناعي', 'The platform as a product: health, usage and AI'),
  allow: u => u.role === 'admin' && Number(u.facility_scope_all) === 1, denied: t('هذه الواجهة لمالك النظام (مدير بنطاق شامل) فقط.', 'This interface is for the system owner (global-scope administrator) only.'),
  async start(me, root, logout) {
    const kpi = (v, l, c = '') => h('div', { class: 'mc-kpi ' + c }, h('b', {}, v), h('span', {}, l));
    const [c, dash, ai, st] = await Promise.all([api('GET', '/api/admin/console'), api('GET', '/api/dashboard').catch(() => ({})), api('GET', '/api/medicore/ai/status').catch(() => ({})), api('GET', '/api/system/state')]);
    const roles = Object.entries(c.people.active_users_by_role).map(([r, n]) => h('li', {}, `${r}: ${n}`));
    const readiness = [
      [t('قاعدة البيانات سليمة', 'Database integrity ok'), c.system.database_integrity === 'ok'],
      [t('توجد نسخة احتياطية', 'A backup exists'), c.backups.count > 0],
      [t('المساعد الذكي يعمل', 'AI assistant available'), ai.enabled !== false],
      [t('النظام يعمل غير متوقف', 'System is running'), !st.stop],
    ];
    const hdr = h('div', { class: 'mc-head' }, h('div', { class: 'mc-row' }, h('img', { src: '/logo.jpg', alt: 'MediCore', style: 'height:48px;border-radius:12px' }), h('h1', {}, t('لوحة المؤسس', 'Founder board'))),
      h('div', { class: 'mc-row' }, MC.tools(), h('a', { class: 'mc-btn', href: '/admin' }, t('مدير المنصة', 'Platform manager')), h('button', { class: 'mc-btn', onclick: logout }, icon('out', 18))));
    root.append(h('main', { class: 'mc-main', style: 'margin:auto' }, hdr,
      h('div', { class: 'mc-grid' }, kpi('v' + c.system.version, t('إصدار المنصة', 'Platform version')), kpi(Object.values(c.people.active_users_by_role).reduce((a, b) => a + b, 0), t('مستخدمون نشطون', 'Active users')),
        kpi(c.work.open_work_orders, t('أوامر عمل مفتوحة', 'Open work orders')), kpi(c.work.assets_out_of_service, t('أجهزة متوقفة', 'Stopped devices'), c.work.assets_out_of_service ? 'warn' : 'ok'), kpi(c.work.overdue_pm, t('صيانة متأخرة', 'Overdue PM'), c.work.overdue_pm ? 'warn' : 'ok')),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('جاهزية الإنتاج', 'Production readiness')), h('ul', {}, ...readiness.map(([l, ok]) => h('li', {}, h('span', { class: 'mc-badge ' + (ok ? 'ok' : 'bad') }, ok ? '✓' : '✗'), ' ', l)))),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('الذكاء الاصطناعي', 'AI')), h('p', {}, `${t('النموذج', 'Model')}: ${ai.model || '—'}`), h('p', {}, `${t('الوضع', 'Mode')}: ${ai.mode || '—'}`), h('p', { class: 'mc-muted small' }, ai.privacy || '')),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('توزيع المستخدمين', 'Users by role')), h('ul', {}, ...roles)),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('اسأل المساعد عن المنصة', 'Ask the assistant')), MC.assistant())));
  },
});
