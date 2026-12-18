// Libre CMMS - Copyright (C) 2026 CreativeMed LLC
// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// End-to-end API test against a throwaway database: node --test test/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const aiEnvironment = Object.fromEntries([
  'MEDICORE_AI_PROVIDER', 'MEDICORE_AI_ENABLED', 'MEDICORE_AI_MODEL',
  'GEMINI_API_KEY', 'MEDICORE_AI_API_KEY', 'OPENAI_API_KEY',
  'MEDICORE_FOUNDER_CLAIM_TOKEN',
].map(name => [name, process.env[name]]));
for (const name of Object.keys(aiEnvironment)) delete process.env[name];
process.env.MEDICORE_FOUNDER_CLAIM_TOKEN = 'founder-test-token-must-be-at-least-32-characters';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'libre-test-'));
process.env.LIBRE_DATA_DIR = dir;
process.env.LIBRE_CONFIG = path.join(dir, 'none.json');
const { handle, db } = require('../server/server');

let base; let cookie = '';
async function api(method, url, body, raw) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': raw ? 'text/csv' : 'application/json', 'X-Libre': '1', Cookie: cookie },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const sc = res.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

test('Libre end-to-end', async (t) => {
  const server = http.createServer(handle);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    for (const [name, value] of Object.entries(aiEnvironment)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  await t.test('setup + login', async () => {
    assert.equal((await api('GET', '/api/setup/status')).data.needsSetup, true);
    assert.equal((await api('POST', '/api/setup', { username: 'admin', full_name: 'Admin User', password: 'short' , email: 'admin@example.org' })).status, 400);
    const s = await api('POST', '/api/setup', { org_name: 'Test Hospital', username: 'admin', full_name: 'Admin User', password: 'Password123', sample_data: true , email: 'admin@example.org' });
    assert.equal(s.status, 200, JSON.stringify(s.data));
    assert.equal((await api('POST', '/api/setup', { username: 'x', full_name: 'x', password: 'Password123' , email: 'admin@example.org' })).status, 409);
    assert.equal((await api('GET', '/api/meta')).status, 401);
    assert.equal((await api('POST', '/api/auth/login', { username: 'admin', password: 'wrong' })).status, 401);
    assert.equal((await api('POST', '/api/auth/login', { username: 'ADMIN', password: 'Password123' })).status, 200);
    const me = await api('GET', '/api/auth/me');
    assert.equal(me.data.user.role, 'admin');
    const governance = await api('GET', '/api/medicore/governance/status');
    assert.equal(governance.status, 200);
    assert.equal(governance.data.owner_claim_required, true);
    assert.equal(governance.data.founder, false);
    assert.equal(governance.data.mode, 'assistant');
    const preClaimOverview = await api('GET', '/api/medicore/founder/overview');
    assert.equal(preClaimOverview.status, 403, 'unclaimed administrator must not access Founder Command Center');

    const wrongClaim = await api('POST', '/api/medicore/governance/owner/claim', {
      claim_token: 'wrong', password: 'Password123',
    });
    assert.equal(wrongClaim.status, 401);
    const claimed = await api('POST', '/api/medicore/governance/owner/claim', {
      claim_token: 'founder-test-token-must-be-at-least-32-characters', password: 'Password123',
    });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    assert.equal(claimed.data.founder_claimed, true);
    const claimedStatus = await api('GET', '/api/medicore/governance/status');
    assert.equal(claimedStatus.data.owner_claim_required, false);
    assert.equal(claimedStatus.data.founder, true);
    const founderOverview = await api('GET', '/api/medicore/founder/overview');
    assert.equal(founderOverview.status, 200, JSON.stringify(founderOverview.data));
    assert.ok(founderOverview.data.totals.facilities >= 1);
    assert.ok(founderOverview.data.totals.assets >= 1);
    assert.equal(founderOverview.data.sharing.enabled, false);
    const serializedFounderData = JSON.stringify(founderOverview.data);
    assert.doesNotMatch(serializedFounderData, /patient_name|medical_record_number|serial_number|staff_email|username/i);
    assert.ok(Array.isArray(founderOverview.data.facilities));
    const founderUserId = db.prepare('SELECT user_id FROM medicore_owner_identity WHERE id = 1').get().user_id;
    const adminPasswordReset = await api('POST', `/api/users/${founderUserId}/password`, { password: 'UnexpectedReset123' });
    assert.equal(adminPasswordReset.status, 403, 'ordinary admin password-reset route must not override Founder credentials');

    const away = await api('POST', '/api/medicore/governance/control', {
      action: 'founder_away',
      permission_profile: { allowed_autonomous_actions: ['monitor', 'draft', 'test', 'document', 'report'] },
    });
    assert.equal(away.status, 200, JSON.stringify(away.data));
    assert.equal(away.data.founder_away, true);
    assert.equal(away.data.autonomous_execution_available, false);

    const unsafeProfile = await api('POST', '/api/medicore/governance/control', {
      action: 'set_permission_profile',
      permission_profile: { allowed_autonomous_actions: ['monitor', 'export_all_data', 'run_shell'] },
    });
    assert.equal(unsafeProfile.status, 400);

    const autonomous = await api('POST', '/api/medicore/governance/control', {
      action: 'set_mode', mode: 'founder_autonomous',
    });
    assert.equal(autonomous.status, 409);
    assert.match(autonomous.data.error, /task executor/i);
    assert.equal((await api('GET', '/api/medicore/governance/status')).data.mode, 'assistant');

    const sampleAsset = (await api('GET', '/api/e/assets?q=RGH-00001')).data.rows[0];
    const pause = await api('POST', '/api/medicore/governance/control', { action: 'pause' });
    assert.equal(pause.status, 200);
    assert.equal((await api('POST', '/api/medicore/ai/ask', {
      asset_id: sampleAsset.id, question: 'What should I inspect first?',
    })).status, 503);
    assert.equal((await api('POST', '/api/medicore/ai/design', {
      brief: 'Design an auditable equipment workflow.',
    })).status, 503);
    assert.equal((await api('POST', '/api/medicore/ai/test', { provider: 'ollama' })).status, 503);
    const resume = await api('POST', '/api/medicore/governance/control', { action: 'resume' });
    assert.equal(resume.status, 200);

    const returned = await api('POST', '/api/medicore/governance/control', { action: 'take_back_control' });
    assert.equal(returned.status, 200, JSON.stringify(returned.data));
    assert.equal(returned.data.founder_away, false);
    assert.equal(returned.data.mode, 'assistant');
    assert.equal(returned.data.paused, true);
    assert.equal((await api('POST', '/api/medicore/ai/design', {
      brief: 'Design an auditable equipment workflow.',
    })).status, 503);
    const afterReturnResume = await api('POST', '/api/medicore/governance/control', { action: 'resume' });
    assert.equal(afterReturnResume.status, 200);
  });


  await t.test('QR label print request records requester and hospital print-station lifecycle', async () => {
    const asset = (await api('GET', '/api/e/assets?q=RGH-00001')).data.rows[0];
    assert.ok(asset?.id, 'sample asset exists');
    const created = await api('POST', '/api/label-requests', { asset_ids: [asset.id], quantity: 3, priority: 'Urgent' });
    assert.equal(created.status, 200, JSON.stringify(created.data));
    assert.equal(created.data.status, 'Pending');
    assert.equal(created.data.requested_by_name, 'Admin User');
    let queue = await api('GET', '/api/label-requests');
    let request = queue.data.rows.find(r => r.id === created.data.id);
    assert.equal(request.requested_by_name, 'Admin User');
    assert.equal(request.asset_count, 1);
    assert.equal(request.quantity, 3);
    assert.match(request.label_material, /Industrial PET/i);
    assert.equal(request.station_name, 'MediCore Hospital Print Station');
    assert.equal(request.status, 'Pending');
    assert.equal((await api('POST', '/api/label-requests/' + created.data.id + '/action', { action: 'approve' })).status, 200);
    assert.equal((await api('GET', '/api/label-requests/' + created.data.id + '/preview')).status, 409, 'approved jobs cannot be previewed before the print station starts them');
    assert.equal((await api('POST', '/api/label-requests/' + created.data.id + '/action', { action: 'printed' })).status, 409, 'printing cannot be confirmed before the job starts');
    assert.equal((await api('POST', '/api/label-requests/' + created.data.id + '/action', { action: 'start', station_name: 'Biomedical Engineering Print Desk' })).status, 200);
    const preview = await api('GET', '/api/label-requests/' + created.data.id + '/preview');
    assert.equal(preview.status, 200, JSON.stringify(preview.data));
    assert.deepEqual(preview.data.asset_ids, [asset.id]);
    assert.equal(preview.data.quantity, 3);
    assert.equal((await api('POST', '/api/label-requests/' + created.data.id + '/action', { action: 'printed' })).status, 200);
    queue = await api('GET', '/api/label-requests');
    request = queue.data.rows.find(r => r.id === created.data.id);
    assert.equal(request.status, 'Printed');
    assert.equal(request.printed_by_name, 'Admin User');
    assert.equal(request.station_name, 'Biomedical Engineering Print Desk');
    assert.equal(request.reprint_count, 0);
    assert.equal((await api('GET', '/api/label-requests/' + created.data.id + '/preview')).status, 200, 'completed jobs can be previewed for an explicitly recorded reprint');
    assert.equal((await api('POST', '/api/label-requests/' + created.data.id + '/action', { action: 'printed' })).status, 200);
    queue = await api('GET', '/api/label-requests');
    request = queue.data.rows.find(r => r.id === created.data.id);
    assert.equal(request.reprint_count, 1);
  });

  await t.test('csrf header required', async () => {
    const res = await fetch(base + '/api/e/vendors', { method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: '{"name":"x"}' });
    assert.equal(res.status, 403);
  });

  await t.test('external AI requires consent while local rules remain available without Ollama', async () => {
    assert.equal((await api('GET', '/api/medicore/ai/status')).status, 200);
    const response = await api('POST', '/api/medicore/ai/design', {
      brief: 'Design a safer department maintenance workflow.',
      provider: 'external',
      external_ai_consent: false,
    });
    assert.equal(response.status, 400, JSON.stringify(response.data));

    const asset = (await api('GET', '/api/e/assets?q=RGH-00001')).data.rows[0];
    const local = await api('POST', '/api/medicore/ai/ask', {
      asset_id: asset.id,
      question: 'What manual-backed checks should be prioritized?',
      provider: 'local',
    });
    assert.equal(local.status, 200, JSON.stringify(local.data));
    assert.equal(local.data.external_data_shared, false);
    assert.ok(['local', 'offline'].includes(local.data.mode));
    if (local.data.mode === 'offline') assert.match(local.data.answer, /MediCore local guidance/);
  });

  await t.test('AI provider settings are server-side, admin-controlled, and secret-free', async () => {
    const initial = await api('GET', '/api/medicore/ai/status');
    assert.deepEqual(initial.data.providers.map(provider => provider.id), ['ollama', 'gemini', 'openai']);
    assert.equal(JSON.stringify(initial.data).includes('GEMINI_API_KEY'), false);
    const tested = await api('POST', '/api/medicore/ai/test', { provider: 'gemini' });
    assert.equal(tested.status, 200);
    assert.equal(typeof tested.data.available, 'boolean');

    const changed = await api('POST', '/api/medicore/ai/settings', {
      provider: 'gemini',
      enabled: false,
      model: 'gemini-2.5-flash',
    });
    assert.equal(changed.status, 200, JSON.stringify(changed.data));
    const disabled = await api('GET', '/api/medicore/ai/status');
    assert.equal(disabled.data.active_provider, 'gemini');
    assert.equal(disabled.data.ai_enabled, false);
    assert.equal(disabled.data.provider.model, 'gemini-2.5-flash');

    const request = await api('POST', '/api/medicore/ai/design', { brief: 'Design an auditable equipment workflow.', provider: 'gemini', external_ai_consent: true });
    assert.equal(request.status, 503, JSON.stringify(request.data));

    const restored = await api('POST', '/api/medicore/ai/settings', { provider: 'ollama', enabled: true });
    assert.equal(restored.status, 200);
    assert.equal((await api('GET', '/api/medicore/ai/status')).data.active_provider, 'ollama');
  });

  await t.test('meta, dashboard, search', async () => {
    const m = await api('GET', '/api/meta');
    assert.ok(m.data.entities.assets.fields.length > 10);
    const d = await api('GET', '/api/dashboard');
    assert.equal(d.status, 200, JSON.stringify(d.data));
    assert.ok(d.data.kpi.active_assets >= 10);
    assert.ok(d.data.kpi.open_wos >= 2);
    const s = await api('GET', '/api/search?q=MV-300');
    assert.ok(s.data.results.length > 0);
  });

  let woId;
  await t.test('asset + work order lifecycle', async () => {
    const assets = await api('GET', '/api/e/assets?q=RGH-00001');
    assert.equal(assets.status, 200);
    const asset = assets.data.rows[0];
    assert.ok(asset._labels.model_id.includes('Medivance'));
    const w = await api('POST', '/api/e/work_orders', { type: 'Corrective', asset_id: asset.id, problem: 'Door alarm', priority: 'High' });
    assert.equal(w.status, 200, JSON.stringify(w.data));
    woId = w.data.row.id;
    assert.match(w.data.row.wo_number, /^WO-\d{4}-\d{6}$/);
    assert.equal((await api('POST', `/api/wo/${woId}/start`, {})).data.row.status, 'In Progress');
    const part = (await api('GET', '/api/e/parts?q=BAT-MV300')).data.rows[0];
    const before = part.quantity_on_hand;
    assert.equal((await api('POST', '/api/e/wo_parts', { work_order_id: woId, part_id: part.id, quantity: 2 })).status, 200);
    assert.equal((await api('GET', `/api/e/parts/${part.id}`)).data.row.quantity_on_hand, before - 2);
    await api('POST', '/api/e/wo_labor', { work_order_id: woId, hours: 1.5 });
    const wo = (await api('GET', `/api/e/work_orders/${woId}`)).data.row;
    assert.equal(wo.labor_hours, 1.5);
    assert.equal(wo.parts_cost, 179);
    assert.equal((await api('POST', `/api/wo/${woId}/complete`, { work_performed: 'Replaced latch', password: 'bad' })).status, 401);
    const done = await api('POST', `/api/wo/${woId}/complete`, { work_performed: 'Replaced latch', password: 'Password123', return_to_service: true });
    assert.equal(done.data.row.status, 'Completed');
    const signed = await api('POST', `/api/wo/${woId}/supervisor_sign`, { password: 'Password123' });
    assert.equal(signed.data.row.status, 'Closed');
    assert.equal((await api('PUT', `/api/e/work_orders/${woId}`, { problem: 'changed' })).status, 409);
    const audit = await api('GET', `/api/audit?entity=work_orders&entity_id=${woId}`);
    assert.ok(audit.data.rows.some(r => r.action === 'e-signature'));
  });

  await t.test('PM test record with tolerance evaluation and failure follow-up', async () => {
    const pms = await api('GET', '/api/e/work_orders?view=pm');
    const pm = pms.data.rows.find(r => r.problem && r.problem.includes('PM-INF-01'));
    assert.ok(pm, 'PM work order auto-generated');
    const proc = (await api('GET', '/api/e/procedures?q=PM-INF-01')).data.rows[0];
    const te = (await api('GET', '/api/e/assets?view=test_equipment')).data.rows;
    const run = await api('POST', '/api/runs', { work_order_id: pm.id, procedure_id: proc.id, test_equipment_ids: te.map(x => x.id) });
    assert.equal(run.status, 200, JSON.stringify(run.data));
    const rs = run.data.results;
    const flow = rs.find(r => r.seq === 5);
    assert.equal(flow.lower_limit, 95); assert.equal(flow.upper_limit, 105);
    const entries = rs.map(r => ({ id: r.id, value: { Instruction: 'Done', 'Pass/Fail': 'Pass', Measurement: '0.1', 'Text Entry': '' }[r.step_type] }));
    entries.find(e => e.id === flow.id).value = '92.5';
    entries.find(e => e.id === rs.find(r => r.seq === 6).id).value = '15';
    const rec = await api('PUT', `/api/runs/${run.data.run.id}/results`, { results: entries });
    assert.equal(rec.data.results.find(r => r.seq === 5).result, 'Fail');
    assert.equal(rec.data.results.find(r => r.seq === 5).error_pct, -7.5);
    const fin = await api('POST', `/api/runs/${run.data.run.id}/complete`, { password: 'Password123' });
    assert.equal(fin.status, 200, JSON.stringify(fin.data));
    assert.equal(fin.data.run.result, 'Fail');
    assert.ok(fin.data.followup.wo_number);
    // Approved procedures are locked
    assert.equal((await api('PUT', `/api/e/procedures/${proc.id}`, { name: 'x' })).status, 409);
    const rev = await api('POST', `/api/procedures/${proc.id}/revise`);
    assert.equal(rev.data.row.version, 2);
    assert.equal((await api('POST', `/api/procedures/${rev.data.row.id}/approve`)).data.row.status, 'Approved');
    assert.equal((await api('GET', `/api/e/procedures/${proc.id}`)).data.row.status, 'Retired');
  });

  await t.test('recalls', async () => {
    const r = (await api('GET', '/api/e/recalls')).data.rows[0];
    const m = await api('POST', `/api/recalls/${r.id}/match`);
    assert.equal(m.data.added, 6);
    const w = await api('POST', `/api/recalls/${r.id}/workorders`);
    assert.equal(w.data.created.length, 6);
  });

  await t.test('work order filters, teams and bulk assignment', async () => {
    // Filters: device type (via asset -> model category), multi-status, due range
    const pumps = await api('GET', '/api/e/work_orders?' + new URLSearchParams({ view: 'open', asset_category: 'Infusion Pump', limit: 500 }));
    assert.equal(pumps.status, 200, JSON.stringify(pumps.data));
    assert.ok(pumps.data.total >= 6);
    assert.ok(pumps.data.rows.every(r => r._labels.asset_id.includes('Infusion Pump')));
    const statuses = await api('GET', '/api/e/work_orders?fin_status=Open,Assigned&limit=500');
    assert.ok(statuses.data.rows.every(r => ['Open', 'Assigned'].includes(r.status)));
    const ranged = await api('GET', `/api/e/work_orders?from_due_date=2000-01-01&to_due_date=2000-12-31`);
    assert.equal(ranged.data.total, 0);
    const cats = await api('GET', '/api/distinct/models/category');
    assert.ok(cats.data.values.includes('Infusion Pump'));

    const users = (await api('GET', '/api/e/users?view=techs')).data.rows;
    const achen = users.find(u => u.username === 'achen');
    const teams = (await api('GET', '/api/e/teams')).data.rows;
    assert.ok(teams.length >= 2, 'sample teams exist');
    const team = await api('POST', '/api/e/teams', { name: 'Night Shift', facility_id: achen.facility_id, active: 1 });
    assert.equal(team.status, 200, JSON.stringify(team.data));
    await api('POST', '/api/e/team_members', { team_id: team.data.row.id, user_id: achen.id });
    assert.equal((await api('POST', '/api/e/team_members', { team_id: team.data.row.id, user_id: achen.id })).status, 409, 'no duplicate membership');

    // Bulk assign every open infusion-pump work order (by filter) to one technician
    const filter = { view: 'open', asset_category: 'Infusion Pump' };
    const b1 = await api('POST', '/api/wo/bulk', { filter, changes: { assigned_to: achen.id } });
    assert.equal(b1.status, 200, JSON.stringify(b1.data));
    assert.equal(b1.data.updated, pumps.data.total);
    const after = await api('GET', '/api/e/work_orders?' + new URLSearchParams({ ...filter, limit: 500 }));
    assert.ok(after.data.rows.every(r => r.assigned_to === achen.id && r.status !== 'Open'));

    // Bulk assign selected ids to a team queue, clearing the technician; closed WO is skipped
    const ids = after.data.rows.slice(0, 3).map(r => r.id);
    const b2 = await api('POST', '/api/wo/bulk', { ids: [...ids, woId], changes: { team_id: team.data.row.id }, clear_technician: true });
    assert.equal(b2.data.updated, 3);
    assert.equal(b2.data.skipped.length, 1);
    assert.match(b2.data.skipped[0].reason, /closed/);
    for (const id of ids) {
      const w = (await api('GET', `/api/e/work_orders/${id}`)).data.row;
      assert.equal(w.team_id, team.data.row.id);
      assert.equal(w.assigned_to, null);
      assert.equal(w.status, 'Open');
    }
    const q = await api('GET', `/api/e/work_orders?f_team_id=${team.data.row.id}&f_assigned_to=null`);
    assert.equal(q.data.total, 3);

    // Validation
    assert.equal((await api('POST', '/api/wo/bulk', { ids, changes: { status: 'Completed' } })).status, 400);
    assert.equal((await api('POST', '/api/wo/bulk', { ids, changes: {} })).status, 400);
    assert.equal((await api('POST', '/api/wo/bulk', { ids, changes: { assigned_to: 999999 } })).status, 400);

    // Workload, audit and one summary notification per person
    const wl = await api('GET', '/api/workload');
    assert.ok(wl.data.techs.find(x => x.id === achen.id).open >= pumps.data.total - 3);
    assert.equal(wl.data.teams.find(x => x.name === 'Night Shift').queue, 3);
    const audit = await api('GET', '/api/audit?action=bulk-update');
    assert.equal(audit.data.rows.length, 2);
    const notes = db.prepare("SELECT message FROM notifications WHERE user_id = ? AND message LIKE '%assigned you%'").all(achen.id);
    assert.equal(notes.length, 1);
    const teamNotes = db.prepare("SELECT message FROM notifications WHERE user_id = ? AND message LIKE '%Night Shift queue%'").all(achen.id);
    assert.equal(teamNotes.length, 1);
  });

  await t.test('public portal', async () => {
    const saved = cookie; cookie = '';
    const s = await api('POST', '/api/public/requests', { requester_name: 'Nurse', requester_email: 'nurse@example.org', problem: 'Pump beeping', asset_text: 'RGH-00002', urgency: 'High' });
    assert.equal(s.status, 200, JSON.stringify(s.data));
    assert.equal(s.data.asset_found, true);
    const st = await api('GET', `/api/public/requests/${s.data.request_number}?token=${s.data.token}`);
    assert.equal(st.data.status, 'New');
    assert.equal((await api('GET', `/api/public/requests/${s.data.request_number}?token=nope`)).status, 404);
    cookie = saved;
    const sr = (await api('GET', `/api/e/service_requests?q=${s.data.request_number}`)).data.rows[0];
    const conv = await api('POST', `/api/requests/${sr.id}/convert`, {});
    assert.equal(conv.data.row.priority, 'High');
    const oldPortalSetting = db.prepare("SELECT value FROM settings WHERE key = 'portal_enabled'").get()?.value ?? '1';
    db.prepare("INSERT INTO settings (key, value) VALUES ('portal_enabled', '0') ON CONFLICT(key) DO UPDATE SET value = '0'").run();
    const hiddenLookup = await api('GET', '/api/public/asset/RGH-00001');
    assert.equal(hiddenLookup.status, 404, 'public asset lookup must follow the portal-enabled switch');
    db.prepare("INSERT INTO settings (key, value) VALUES ('portal_enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(oldPortalSetting);
  });

  await t.test('reports + csv', async () => {
    const list = (await api('GET', '/api/meta')).data.reports;
    for (const r of list) {
      const res = await api('GET', `/api/reports/${r.key}`);
      assert.equal(res.status, 200, `${r.key}: ${JSON.stringify(res.data)}`);
    }
    const csv = await api('GET', '/api/reports/asset_inventory?format=csv');
    assert.match(csv.data, /Asset Tag/);
    const ecsv = await api('GET', '/api/e/assets?format=csv');
    assert.match(ecsv.data, /RGH-00001/);
  });

  await t.test('csv import with duplicate detection', async () => {
    const csv = 'asset_tag,Model,serial_number,status\nIMP-1,Medivance|MV-300,NEW-1,Active\nIMP-2,Newco|NX-1,NEW-2,Active\nIMP-3,Medivance|MV-300,NEW-1,Active\n';
    const r = await api('POST', '/api/import/assets', csv, true);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.created, 2);
    assert.equal(r.data.duplicates, 1);
    // Old exports used the "Category" column; it still maps to Device Type.
    const m = await api('POST', '/api/import/models', 'Manufacturer,Model,Category\nAcme,CSV-1,Infusion Pump\n', true);
    assert.equal(m.data.created, 1, JSON.stringify(m.data));
    const m2 = await api('POST', '/api/import/models', 'manufacturer,model,Device Type\nAcme,CSV-2,Ventilator\n', true);
    assert.equal(m2.data.created, 1, JSON.stringify(m2.data));
    const rows = (await api('GET', '/api/e/models?q=CSV-')).data.rows;
    assert.deepEqual(rows.map(x => x.category).sort(), ['Infusion Pump', 'Ventilator']);
  });

  await t.test('MediCore biomedical alerts remain until a later completed inspection', async () => {
    const assetResult = await api('GET', '/api/e/assets?q=RGH-00001');
    assert.equal(assetResult.status, 200);
    const asset = assetResult.data.rows[0];
    assert.ok(asset && asset.facility_id && asset.department_id, 'sample asset has facility and department');

    const first = await api('POST', '/api/medicore/rounds', {
      facility_id: asset.facility_id, department_id: asset.department_id,
    });
    assert.equal(first.status, 200, JSON.stringify(first.data));
    const firstRound = await api('GET', '/api/medicore/rounds/' + first.data.id);
    assert.equal(firstRound.status, 200);
    assert.ok(firstRound.data.items.some(x => x.asset_id === asset.id), 'round includes target asset');

    for (const item of firstRound.data.items) {
      const isTarget = item.asset_id === asset.id;
      const saved = await api('PUT', '/api/medicore/rounds/' + first.data.id + '/items/' + item.id, {
        status: isTarget ? 'Out of Service' : 'Operational',
        findings: isTarget ? 'Functional inspection identified a fault requiring technical assessment.' : '',
        action_required: isTarget,
      });
      assert.equal(saved.status, 200, JSON.stringify(saved.data));
      if (isTarget) {
        const duplicate = await api('PUT', '/api/medicore/rounds/' + first.data.id + '/items/' + item.id, {
          status: 'Out of Service',
          findings: 'Functional inspection identified a fault requiring technical assessment.',
          action_required: true,
        });
        assert.equal(duplicate.status, 200, JSON.stringify(duplicate.data));
      }
    }
    const notifications = await api('GET', '/api/notifications');
    const biomedicalNotifications = notifications.data.rows.filter(x => x.message.includes('Daily biomedical round #' + first.data.id));
    assert.equal(biomedicalNotifications.length, 1, 'supervisors receive one deduplicated notification');
    assert.equal(biomedicalNotifications[0].link, '#/medicore-alerts');
    assert.equal((await api('POST', '/api/medicore/rounds/' + first.data.id + '/complete', {})).status, 200);

    let alerts = await api('GET', '/api/medicore/alerts');
    assert.equal(alerts.status, 200, JSON.stringify(alerts.data));
    let alert = alerts.data.find(x => x.asset_id === asset.id);
    assert.ok(alert, 'Out of Service finding creates an alert');
    assert.equal(alert.observation_status, 'Out of Service');
    assert.equal(alert.recommendation.code, 'OUT_OF_SERVICE_ASSESSMENT');
    assert.ok(alert.recommendation.guidance.includes('authorized biomedical engineer'));

    // Merely starting a new round must not clear the previous completed alert.
    const second = await api('POST', '/api/medicore/rounds', {
      facility_id: asset.facility_id, department_id: asset.department_id,
    });
    assert.equal(second.status, 200, JSON.stringify(second.data));
    alerts = await api('GET', '/api/medicore/alerts');
    assert.ok(alerts.data.some(x => x.asset_id === asset.id), 'pending round does not clear an existing alert');

    const secondRound = await api('GET', '/api/medicore/rounds/' + second.data.id);
    for (const item of secondRound.data.items) {
      const saved = await api('PUT', '/api/medicore/rounds/' + second.data.id + '/items/' + item.id, {
        status: 'Operational', findings: '', action_required: false,
      });
      assert.equal(saved.status, 200, JSON.stringify(saved.data));
    }
    assert.equal((await api('POST', '/api/medicore/rounds/' + second.data.id + '/complete', {})).status, 200);
    alerts = await api('GET', '/api/medicore/alerts');
    assert.ok(!alerts.data.some(x => x.asset_id === asset.id), 'later completed Operational inspection clears the alert');
  });

  await t.test('MediCore MEME reporting date filters and department aggregates', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const report = await api('GET', '/api/medicore/reports/rounds?' + new URLSearchParams({ from: today, to: today }));
    assert.equal(report.status, 200, JSON.stringify(report.data));
    assert.ok(report.data.summary.rounds >= 2);
    assert.ok(report.data.summary.expected_checks > 0);
    assert.ok(report.data.summary.inspected_checks > 0);
    assert.ok(report.data.by_department.length > 0);
    assert.ok(report.data.by_department.some(x => x.inspected_checks > 0));
    assert.ok(report.data.by_day.some(x => x.round_date === today));
    assert.equal((await api('GET', '/api/medicore/reports/rounds?from=2026-02-30&to=' + today)).status, 400);
    assert.equal((await api('GET', '/api/medicore/reports/rounds?from=2026-12-19&to=2026-12-18')).status, 400);
    assert.equal((await api('GET', '/api/medicore/reports/rounds?facility_id=invalid')).status, 400);
  });

  await t.test('MediCore engineering review is explainable, filtered and read-only', async () => {
    const assetResult = await api('GET', '/api/e/assets?q=RGH-00001');
    assert.equal(assetResult.status, 200);
    const asset = assetResult.data.rows[0];
    assert.ok(asset && asset.facility_id && asset.department_id);

    const pm = await api('POST', '/api/e/pm_schedules', {
      asset_id: asset.id, interval_months: 1, next_due: '2000-01-01', active: 1,
    });
    assert.equal(pm.status, 200, JSON.stringify(pm.data));

    const recall = await api('POST', '/api/e/recalls', {
      title: 'Engineering review test notice',
      source: 'Internal',
      classification: 'Safety Notice',
      status: 'Open',
      action_required: 'Verify the affected serial number and document engineering review.',
    });
    assert.equal(recall.status, 200, JSON.stringify(recall.data));
    const association = await api('POST', '/api/e/recall_assets', {
      recall_id: recall.data.row.id,
      asset_id: asset.id,
      status: 'Affected',
      notes: 'Automated test association',
    });
    assert.equal(association.status, 200, JSON.stringify(association.data));

    const beforeWorkOrders = db.prepare('SELECT COUNT(*) AS n FROM work_orders').get().n;
    const review = await api('GET', '/api/medicore/engineering-review?' + new URLSearchParams({
      facility_id: String(asset.facility_id), department_id: String(asset.department_id),
    }));
    assert.equal(review.status, 200, JSON.stringify(review.data));
    assert.equal(review.data.rule_version, '1.0');
    assert.match(review.data.method, /deterministic/);
    const item = review.data.items.find(x => x.asset_id === asset.id);
    assert.ok(item, 'filtered review includes the selected asset');
    assert.equal(item.review_priority, 'Immediate Review');
    assert.ok(item.evidence.some(x => x.code === 'OPEN_RECALL'));
    assert.ok(item.evidence.some(x => x.code === 'OVERDUE_PM'));
    assert.ok(item.recommendations.some(x => x.includes('manufacturer')));

    const decision = await api('POST', '/api/medicore/engineering-review/decisions', {
      asset_id: asset.id,
      decision: 'Deferred',
      notes: 'Deferred pending engineering confirmation of the affected parts and maintenance plan.',
      work_order_id: item.open_work_order_id || woId,
    });
    assert.equal(decision.status, 200, JSON.stringify(decision.data));
    assert.equal(decision.data.decision, 'Deferred');
    assert.equal(decision.data.asset_id, asset.id);
    assert.equal(decision.data.decided_by, 'admin');
    assert.ok(decision.data.evidence_snapshot.evidence.some(x => x.code === 'OPEN_RECALL'));
    const history = await api('GET', '/api/medicore/engineering-review/decisions?' + new URLSearchParams({ asset_id: String(asset.id) }));
    assert.equal(history.status, 200, JSON.stringify(history.data));
    assert.ok(history.data.some(x => x.id === decision.data.id));
    assert.equal((await api('POST', '/api/medicore/engineering-review/decisions', {
      asset_id: asset.id, decision: 'Unknown', notes: 'Some rationale that should fail.',
    })).status, 400);
    assert.equal((await api('POST', '/api/medicore/engineering-review/decisions', {
      asset_id: asset.id, decision: 'Escalated', notes: 'no',
    })).status, 400);
    assert.equal((await api('GET', '/api/medicore/engineering-review/decisions?limit=501')).status, 400);

    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM work_orders').get().n, beforeWorkOrders,
      'review and decision capture do not create work orders');
    assert.equal((await api('GET', '/api/e/assets/' + asset.id)).data.row.status, asset.status,
      'review endpoint does not change asset status');
    assert.equal((await api('GET', '/api/medicore/engineering-review?facility_id=not-a-number')).status, 400);
    assert.equal((await api('GET', '/api/medicore/engineering-review?department_id=0')).status, 400);
  });

  await t.test('roles enforced', async () => {
    const tech = (await api('GET', '/api/e/users?q=mtorres')).data.rows[0];
    assert.equal((await api('POST', `/api/users/${tech.id}/password`, { password: 'TechPass123' })).status, 200);
    const saved = cookie; cookie = '';
    await api('POST', '/api/auth/login', { username: 'mtorres', password: 'TechPass123' });
    assert.equal((await api('GET', '/api/meta')).status, 428); // must change password
    assert.equal((await api('POST', '/api/auth/password', { current: 'TechPass123', password: 'TechPass456' })).status, 200);
    assert.equal((await api('GET', '/api/meta')).status, 200);
    assert.equal((await api('POST', '/api/e/users', { username: 'x', full_name: 'x', role: 'admin' })).status, 403);
    assert.equal((await api('GET', '/api/settings')).status, 403);
    assert.equal((await api('POST', '/api/e/vendors', { name: 'Tech Vendor' })).status, 200);
    assert.equal((await api('DELETE', '/api/e/vendors/1')).status, 403);
    cookie = saved;
  });

  await t.test('attachments + backup', async () => {
    const up = await fetch(`${base}/api/files?entity=assets&id=1&name=photo.txt`, { method: 'POST', headers: { 'X-Libre': '1', Cookie: cookie }, body: 'hello' });
    assert.equal(up.status, 200);
    const list = await api('GET', '/api/files?entity=assets&id=1');
    assert.equal(list.data.rows.length, 1);
    const dl = await fetch(`${base}/api/files/${list.data.rows[0].id}`, { headers: { Cookie: cookie } });
    assert.equal(await dl.text(), 'hello');
    const b = await api('POST', '/api/backups');
    assert.equal(b.status, 200);
    assert.ok(fs.existsSync(path.join(dir, 'backups', b.data.file)));
  });

  await t.test('facility-scoped API denies cross-facility records and global administration', async () => {
    const adminCookie = cookie;
    const facilityAAsset = (await api('GET', '/api/e/assets?q=RGH-00001')).data.rows[0];
    const qrFacilityA = await api('POST', '/api/label-requests', { asset_ids: [facilityAAsset.id], quantity: 1 });
    assert.equal(qrFacilityA.status, 200, JSON.stringify(qrFacilityA.data));
    const foreignFacility = await api('POST', '/api/e/facilities', { name: 'Facility B' });
    assert.equal(foreignFacility.status, 200, JSON.stringify(foreignFacility.data));
    const foreignDepartment = await api('POST', '/api/e/departments', {
      name: 'Emergency B', facility_id: foreignFacility.data.row.id,
    });
    assert.equal(foreignDepartment.status, 200, JSON.stringify(foreignDepartment.data));
    const foreignAsset = await api('POST', '/api/e/assets', {
      asset_tag: 'FAC-B-001', description: 'Facility B monitor',
      facility_id: foreignFacility.data.row.id,
      department_id: foreignDepartment.data.row.id,
      status: 'Active',
    });
    assert.equal(foreignAsset.status, 200, JSON.stringify(foreignAsset.data));
    const qrFacilityB = await api('POST', '/api/label-requests', { asset_ids: [foreignAsset.data.row.id], quantity: 2 });
    assert.equal(qrFacilityB.status, 200, JSON.stringify(qrFacilityB.data));
    const mixedFacilityLabels = await api('POST', '/api/label-requests', {
      asset_ids: [facilityAAsset.id, foreignAsset.data.row.id], quantity: 1,
    });
    assert.equal(mixedFacilityLabels.status, 400, 'one label-print request cannot mix hospitals');
    const foreignWorkOrder = await api('POST', '/api/e/work_orders', {
      type: 'Corrective', asset_id: foreignAsset.data.row.id,
      department_id: foreignDepartment.data.row.id, problem: 'Facility B test work order',
    });
    assert.equal(foreignWorkOrder.status, 200, JSON.stringify(foreignWorkOrder.data));

    const localAdmin = await api('POST', '/api/e/users', {
      username: 'facility-b-admin', full_name: 'Facility B Admin',
      role: 'admin', email: 'facility-b-admin@example.org',
      facility_id: foreignFacility.data.row.id,
    });
    assert.equal(localAdmin.status, 200, JSON.stringify(localAdmin.data));
    assert.equal((await api('POST', `/api/users/${localAdmin.data.row.id}/password`, {
      password: 'FacilityPass123',
    })).status, 200);

    cookie = '';
    assert.equal((await api('POST', '/api/auth/login', {
      username: 'facility-b-admin', password: 'FacilityPass123',
    })).status, 200);
    assert.equal((await api('POST', '/api/auth/password', {
      current: 'FacilityPass123', password: 'FacilityPass456',
    })).status, 200);

    const visibleAssets = await api('GET', '/api/e/assets');
    assert.equal(visibleAssets.status, 200, JSON.stringify(visibleAssets.data));
    assert.deepEqual(visibleAssets.data.rows.map(row => row.asset_tag), ['FAC-B-001']);
    const scopedLabelQueue = await api('GET', '/api/label-requests');
    assert.equal(scopedLabelQueue.status, 200, JSON.stringify(scopedLabelQueue.data));
    assert.deepEqual(scopedLabelQueue.data.rows.map(row => row.id), [qrFacilityB.data.id],
      'facility B administrator must see only facility B label requests');
    assert.equal((await api('POST', `/api/label-requests/${qrFacilityA.data.id}/action`, { action: 'reject' })).status, 404,
      'facility B administrator cannot reject facility A label requests');
    assert.equal((await api('GET', `/api/label-requests/${qrFacilityA.data.id}/preview`)).status, 404,
      'facility B administrator cannot preview facility A labels');

    const technician = await api('POST', '/api/e/users', {
      username: 'facility-b-tech', full_name: 'Facility B Technician',
      role: 'technician', email: 'facility-b-tech@example.org',
      facility_id: foreignFacility.data.row.id,
    });
    assert.equal(technician.status, 200, JSON.stringify(technician.data));
    assert.equal((await api('POST', '/api/e/user_departments', {
      user_id: technician.data.row.id, department_id: foreignDepartment.data.row.id, active: 1,
    })).status, 200);
    assert.equal((await api('POST', `/api/users/${technician.data.row.id}/password`, {
      password: 'TechPass123',
    })).status, 200);

    cookie = '';
    assert.equal((await api('POST', '/api/auth/login', {
      username: 'facility-b-tech', password: 'TechPass123',
    })).status, 200);
    assert.equal((await api('POST', '/api/auth/password', {
      current: 'TechPass123', password: 'TechPass456',
    })).status, 200);
    const technicianQueueBefore = await api('GET', '/api/label-requests');
    assert.equal(technicianQueueBefore.status, 200, JSON.stringify(technicianQueueBefore.data));
    assert.equal(technicianQueueBefore.data.rows.length, 0,
      'technician must not see label requests submitted by another user');
    const technicianRequest = await api('POST', '/api/label-requests', {
      asset_ids: [foreignAsset.data.row.id], quantity: 1,
    });
    assert.equal(technicianRequest.status, 200, JSON.stringify(technicianRequest.data));
    const technicianQueueAfter = await api('GET', '/api/label-requests');
    assert.deepEqual(technicianQueueAfter.data.rows.map(row => row.id), [technicianRequest.data.id],
      'technician sees only their own authorized label requests');
    assert.equal((await api('POST', `/api/label-requests/${qrFacilityB.data.id}/action`, { action: 'approve' })).status, 403,
      'technician cannot approve hospital print requests');

    cookie = '';
    assert.equal((await api('POST', '/api/auth/login', {
      username: 'facility-b-admin', password: 'FacilityPass456',
    })).status, 200);
    assert.equal((await api('GET', `/api/e/assets/${foreignAsset.data.row.id}`)).status, 200);
    const originalAsset = (await api('GET', '/api/e/assets?q=RGH-00001')).data;
    assert.equal(originalAsset.total, 0, 'assets from Facility A are not visible');
    const originalWorkOrders = await api('GET', '/api/e/work_orders');
    assert.equal(originalWorkOrders.data.rows.some(row => row.id === woId), false);
    assert.equal((await api('GET', `/api/e/work_orders/${woId}`)).status, 404);
    assert.equal((await api('PUT', `/api/e/assets/${(await api('GET', '/api/e/assets?q=FAC-B-001')).data.rows[0].id}`, {
      description: 'Updated within Facility B',
    })).status, 200);

    const dashboard = await api('GET', '/api/dashboard');
    assert.equal(dashboard.status, 200, JSON.stringify(dashboard.data));
    assert.equal(dashboard.data.kpi.active_assets, 1);
    assert.equal(dashboard.data.kpi.open_wos, 1);
    const report = await api('GET', '/api/reports/asset_inventory');
    assert.equal(report.status, 200, JSON.stringify(report.data));
    assert.deepEqual(report.data.rows.map(row => row.asset_tag), ['FAC-B-001']);

    assert.equal((await api('GET', '/api/audit')).status, 403);
    assert.equal((await api('GET', '/api/settings')).status, 403);
    assert.equal((await api('GET', '/api/backups')).status, 403);
    assert.equal((await api('POST', '/api/backups')).status, 403);
    assert.equal((await api('GET', '/api/files?entity=assets&id=1')).status, 404);

    // A local administrator cannot create a record in a different facility.
    const rejected = await api('POST', '/api/e/assets', {
      asset_tag: 'FAC-A-LEAK', description: 'Must be rejected',
      facility_id: 1, department_id: 1, status: 'Active',
    });
    assert.equal(rejected.status, 403);
    assert.equal((await api('GET', '/api/e/assets?q=FAC-A-LEAK')).data.total, 0);
    cookie = adminCookie;
  });
});
