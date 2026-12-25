// MediCore founder / system-designer interface: product-level view across the whole installation.
const { t, h, icon, api } = MC;
MC.boot({
  title: t('واجهة المؤسس ومصمم النظام', 'Founder and system designer'), subtitle: t('نظرة على المنصة كمنتج: الصحة والاستخدام والذكاء الاصطناعي', 'The platform as a product: health, usage and AI'),
  allow: u => u.role === 'admin' && Number(u.facility_scope_all) === 1, denied: t('هذه الواجهة لمالك النظام (مدير بنطاق شامل) فقط.', 'This interface is for the system owner (global-scope administrator) only.'),
  async start(me, root, logout) {
    const kpi = (v, l, c = '') => h('div', { class: 'mc-kpi ' + c }, h('b', {}, v), h('span', {}, l));
    const [c, ov, ai, st, imp] = await Promise.all([api('GET', '/api/admin/console'), api('GET', '/api/founder/overview'), api('GET', '/api/medicore/ai/status').catch(() => ({})), api('GET', '/api/system/state'), api('GET', '/api/founder/improvements')]);
    const roles = Object.entries(c.people.active_users_by_role).map(([r, n]) => h('li', {}, `${r}: ${n}`));
    const readiness = [
      [t('قاعدة البيانات سليمة', 'Database integrity ok'), c.system.database_integrity === 'ok'],
      [t('توجد نسخة احتياطية', 'A backup exists'), c.backups.count > 0],
      [t('المساعد الذكي يعمل', 'AI assistant available'), ai.enabled !== false],
      [t('النظام يعمل غير متوقف', 'System is running'), !st.stop],
    ];
    const T = ov.totals, role = r => ({ admin: t('مدير', 'Admin'), supervisor: t('مشرف', 'Supervisor'), technician: t('فني', 'Technician'), requester: t('مقدم طلب', 'Requester'), viewer: t('مشاهد', 'Viewer') }[r] || r);
    const tone = s => (s >= 85 ? 'ok' : s >= 65 ? 'warn' : 'bad');
    const hospital = f => h('details', { class: 'mc-panel' },
      h('summary', { style: 'cursor:pointer;display:flex;gap:.8rem;align-items:center;justify-content:space-between;flex-wrap:wrap' },
        h('b', {}, f.name + (f.code ? ' · ' + f.code : '')), h('span', { class: 'mc-badge ' + (tone(f.health_score) === 'ok' ? 'ok' : tone(f.health_score) === 'bad' ? 'bad' : '') }, t('الصحة ', 'Health ') + f.health_score + '%')),
      h('div', { class: 'mc-grid', style: 'margin-top:.8rem' }, kpi(f.assets, t('الأجهزة', 'Devices')), kpi(f.assets_out_of_service, t('متوقفة', 'Stopped'), f.assets_out_of_service ? 'warn' : ''),
        kpi(f.open_work_orders, t('أوامر مفتوحة', 'Open orders')), kpi(f.overdue_pm, t('صيانة متأخرة', 'Overdue PM'), f.overdue_pm ? 'warn' : ''), kpi(f.work_orders_done_30d, t('منجزة (30 يوماً)', 'Done (30d)')), kpi(f.device_stops_30d, t('توقفات (30 يوماً)', 'Stops (30d)'))),
      h('p', { class: 'mc-muted' }, `${t('الأقسام', 'Departments')}: ${f.departments} · ${t('المستخدمون', 'Users')}: ` + (Object.entries(f.users).map(([r, k]) => `${role(r)} ${k}`).join('، ') || '0') + ` · ${t('آخر نشاط', 'Last activity')}: ${f.last_activity ? f.last_activity.slice(0, 10) : '—'}`));
    const stLabel = { proposed: t('مقترح', 'Proposed'), approved: t('معتمد', 'Approved'), rejected: t('مرفوض', 'Rejected'), done: t('منجز', 'Done') };
    const backlog = h('div', {});
    const drawBacklog = (items) => backlog.replaceChildren(...(items.length ? items.map(i => h('div', { class: 'mm-card', style: 'margin-bottom:.6rem' },
      h('div', { class: 'mc-row', style: 'justify-content:space-between' }, h('b', {}, i.title), h('span', { class: 'mc-badge ' + (i.status === 'approved' ? 'ok' : '') }, stLabel[i.status])),
      h('span', { class: 'mc-muted small' }, `${i.area} · ${i.priority}`), h('p', { style: 'margin:.2rem 0' }, i.evidence), h('p', { class: 'mc-muted', style: 'margin:0' }, i.proposal),
      h('div', { class: 'mc-row' }, ...[['approved', t('اعتماد', 'Approve'), 'primary'], ['rejected', t('رفض', 'Reject'), ''], ['done', t('تم التنفيذ', 'Mark done'), '']].map(([st2, l, cls]) =>
        h('button', { class: 'mc-btn ' + cls, onclick: async () => { try { await api('POST', '/api/founder/improvements/' + encodeURIComponent(i.id), { status: st2 }); drawBacklog((await api('GET', '/api/founder/improvements')).items); } catch (e) { MC.toast(e.message, true); } } }, l))))) : [h('p', { class: 'mc-muted' }, t('لا توجد اقتراحات الآن. النظام بحالة جيدة.', 'No suggestions right now. All good.'))]));
    drawBacklog(imp.items);
    const exportPlan = h('button', { class: 'mc-btn', onclick: async () => { const p = await api('GET', '/api/founder/plan.md'); const a = h('a', { href: URL.createObjectURL(new Blob([p.markdown], { type: 'text/markdown' })), download: 'medicore-development-plan.md' }); document.body.append(a); a.click(); a.remove(); } }, t('تصدير خطة التطوير المعتمدة', 'Export approved plan'));
    const hdr = h('div', { class: 'mc-head' }, h('div', { class: 'mc-row' }, h('img', { src: '/logo.jpg', alt: 'MediCore', style: 'height:48px;border-radius:12px' }), h('h1', {}, t('لوحة المؤسس', 'Founder board'))),
      h('div', { class: 'mc-row' }, MC.tools(), h('a', { class: 'mc-btn', href: '/admin' }, t('مدير المنصة', 'Platform manager')), h('button', { class: 'mc-btn', onclick: logout }, icon('out', 18))));
    root.append(h('main', { class: 'mc-main', style: 'margin:auto' }, hdr,
      h('div', { class: 'mc-grid' }, kpi(T.facilities, t('المستشفيات', 'Hospitals')), kpi(T.users, t('مستخدمون', 'Users')), kpi(T.assets, t('الأجهزة', 'Devices')), kpi(T.assets_out_of_service, t('متوقفة', 'Stopped'), T.assets_out_of_service ? 'warn' : 'ok'), kpi(T.open_work_orders, t('أوامر مفتوحة', 'Open orders')), kpi(T.overdue_pm, t('صيانة متأخرة', 'Overdue PM'), T.overdue_pm ? 'warn' : 'ok'), kpi(T.average_health == null ? '—' : T.average_health + '%', t('متوسط الصحة', 'Average health'))),
      ov.needs_attention ? h('section', { class: 'mc-panel' }, h('b', {}, t('يحتاج اهتماماً: ', 'Needs attention: ') + ov.needs_attention.name + ' (' + ov.needs_attention.health_score + '%)')) : null,
      h('h2', {}, t('كل مستشفى بالتفصيل', 'Every hospital in detail')), ...ov.facilities.map(hospital),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('تطوير المنصة بمساعدة الذكاء الاصطناعي', 'AI-assisted development')), h('p', { class: 'mc-muted' }, t('الذكاء الاصطناعي يراقب ويقترح فقط. لا يغيّر شيئاً تلقائياً: كل بند يحتاج اعتمادك، ثم يُنفَّذ ويُختبر ويُراجَع في طلب دمج.', 'The AI observes and proposes only. Nothing changes automatically: each item needs your approval, then is built, tested and reviewed in a pull request.')), backlog, exportPlan),
      h('div', { class: 'mc-grid' }, kpi('v' + c.system.version, t('إصدار المنصة', 'Platform version')), kpi(c.people.active_sessions, t('جلسات نشطة', 'Active sessions'))),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('جاهزية الإنتاج', 'Production readiness')), h('ul', {}, ...readiness.map(([l, ok]) => h('li', {}, h('span', { class: 'mc-badge ' + (ok ? 'ok' : 'bad') }, ok ? '✓' : '✗'), ' ', l)))),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('الذكاء الاصطناعي', 'AI')), h('p', {}, `${t('النموذج', 'Model')}: ${ai.model || '—'}`), h('p', {}, `${t('الوضع', 'Mode')}: ${ai.mode || '—'}`), h('p', { class: 'mc-muted small' }, ai.privacy || '')),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('توزيع المستخدمين', 'Users by role')), h('ul', {}, ...roles)),
      h('section', { class: 'mc-panel' }, h('h2', {}, t('اسأل المساعد عن المنصة', 'Ask the assistant')), MC.assistant())));
  },
});
