'use strict';
// Equipment downtime summary built from the Stop History (asset_stops).
// SPDX-License-Identifier: AGPL-3.0-or-later

const HOUR = 3600e3;
const round1 = n => Math.round(n * 10) / 10;

// rows: asset_stops joined with the asset tag/description. Pure function so it can be tested with fixed times.
function summarize(rows, now, days) {
  const windowStart = now - days * 24 * HOUR;
  const byAsset = new Map();
  const repairs = [];                                                          // every finished repair, for the overall average
  for (const r of rows) {
    const start = Date.parse(r.stopped_at);
    const end = r.restored_at ? Date.parse(r.restored_at) : now;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < windowStart || start > now) continue;
    const a = byAsset.get(r.asset_id) || { asset_id: r.asset_id, asset_tag: r.asset_tag, description: r.description, stops: 0, hours: 0, repairHours: [], open: false, last_reason: null, last_at: 0 };
    a.stops += 1;
    a.hours += (Math.min(end, now) - Math.max(start, windowStart)) / HOUR;   // only the part inside the period
    if (r.restored_at) { const h = (end - start) / HOUR; a.repairHours.push(h); repairs.push(h); } // full length of a finished repair
    else a.open = true;
    if (start >= a.last_at) { a.last_at = start; a.last_reason = r.reason; }
    byAsset.set(r.asset_id, a);
  }
  const assets = [...byAsset.values()].map(a => ({
    asset_id: a.asset_id, asset_tag: a.asset_tag, description: a.description, stops: a.stops,
    downtime_hours: round1(a.hours),
    mttr_hours: a.repairHours.length ? round1(a.repairHours.reduce((x, y) => x + y, 0) / a.repairHours.length) : null,
    currently_stopped: a.open, last_reason: a.last_reason,
  })).sort((x, y) => y.downtime_hours - x.downtime_hours);
  return {
    days,
    totals: {
      stops: assets.reduce((n, a) => n + a.stops, 0),
      downtime_hours: round1(assets.reduce((n, a) => n + a.downtime_hours, 0)),
      mttr_hours: repairs.length ? round1(repairs.reduce((x, y) => x + y, 0) / repairs.length) : null,
      currently_stopped: assets.filter(a => a.currently_stopped).length,
    },
    assets,
  };
}

function report(ctx, days, dataScope) {
  const scoped = dataScope.scopeSql(ctx.user, 'asset_stops');
  const where = scoped ? ` AND s.id IN (SELECT id FROM asset_stops WHERE ${scoped.sql})` : '';
  const since = new Date(Date.now() - days * 24 * HOUR).toISOString();
  const rows = ctx.db.prepare(
    `SELECT s.*, a.asset_tag, a.description FROM asset_stops s JOIN assets a ON a.id = s.asset_id
     WHERE (s.restored_at IS NULL OR s.restored_at >= ?)${where} ORDER BY s.id DESC LIMIT 5000`
  ).all(since, ...(scoped ? scoped.params : []));
  return summarize(rows, Date.now(), days);
}

module.exports = { summarize, report };
