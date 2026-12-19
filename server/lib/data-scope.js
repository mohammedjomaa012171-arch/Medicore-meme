// MediCore CMMS - facility, department and assignment data scope.
// This is server-side row authorization. UI filters are never a security boundary.
'use strict';

function globalFacilityAdmin(user) {
  return !!user && user.role === 'admin' && Number(user.facility_scope_all) === 1;
}

function departmentSet(user) {
  if (user.role === 'technician') {
    return {
      sql: `SELECT ud.department_id FROM user_departments ud
        JOIN departments d ON d.id = ud.department_id
        WHERE ud.user_id = ? AND ud.active = 1 AND d.facility_id = ?`,
      params: [Number(user.id), Number(user.facility_id)],
    };
  }
  return {
    sql: 'SELECT d.id FROM departments d WHERE d.facility_id = ?',
    params: [Number(user.facility_id)],
  };
}

function assetSet(user) {
  const departments = departmentSet(user);
  return {
    sql: `SELECT a.id FROM assets a
      WHERE a.facility_id = ?
        AND (a.department_id IN (${departments.sql}) OR a.current_department_id IN (${departments.sql}))`,
    params: [Number(user.facility_id), ...departments.params, ...departments.params],
  };
}

function workOrderSet(user) {
  const departments = departmentSet(user);
  const assets = assetSet(user);
  return {
    sql: `SELECT w.id FROM work_orders w
      WHERE (
        (w.department_id IN (${departments.sql})
          AND (w.asset_id IS NULL OR w.asset_id IN (${assets.sql})))
        OR (w.department_id IS NULL AND w.asset_id IN (${assets.sql}))
      )`,
    params: [...departments.params, ...assets.params, ...assets.params],
  };
}

function userSet(user) {
  return { sql: 'SELECT u.id FROM users u WHERE u.facility_id = ?', params: [Number(user.facility_id)] };
}

function inventorySet(user) {
  const departments = departmentSet(user);
  return {
    sql: `SELECT i.id FROM inventories i
      WHERE i.facility_id = ? AND i.department_id IN (${departments.sql})`,
    params: [Number(user.facility_id), ...departments.params],
  };
}

function scopeSql(user, entity) {
  if (!user || globalFacilityAdmin(user)) return null;
  const name = typeof entity === 'string' ? entity : entity.name;
  const facilityId = Number(user.facility_id) || 0;
  const departments = departmentSet({ ...user, facility_id: facilityId });
  const assets = assetSet({ ...user, facility_id: facilityId });
  const workOrders = workOrderSet({ ...user, facility_id: facilityId });
  const users = userSet({ ...user, facility_id: facilityId });
  const inventories = inventorySet({ ...user, facility_id: facilityId });

  switch (name) {
    case 'facilities':
      return { sql: 'id = ?', params: [facilityId] };
    case 'customers':
      return { sql: `id IN (SELECT customer_id FROM facilities WHERE id = ?)`, params: [facilityId] };
    case 'contracts':
      return { sql: `id IN (SELECT contract_id FROM assets WHERE id IN (${assets.sql}))`, params: assets.params };
    case 'departments':
      return user.role === 'technician'
        ? { sql: `id IN (${departments.sql})`, params: departments.params }
        : { sql: 'facility_id = ?', params: [facilityId] };
    case 'assets':
      return { sql: `id IN (${assets.sql})`, params: assets.params };
    case 'users':
      return { sql: '(facility_id = ? OR id = ?)', params: [facilityId, Number(user.id)] };
    case 'teams':
      return { sql: 'facility_id = ?', params: [facilityId] };
    case 'user_departments':
      return {
        sql: `user_id IN (${users.sql}) AND department_id IN (${departments.sql})`,
        params: [...users.params, ...departments.params],
      };
    case 'team_members':
      return {
        sql: `team_id IN (SELECT t.id FROM teams t WHERE t.facility_id = ?)
          AND user_id IN (${users.sql})`,
        params: [facilityId, ...users.params],
      };
    case 'certifications':
      return { sql: `user_id IN (${users.sql})`, params: users.params };
    case 'work_orders':
      return {
        sql: `(
          (department_id IN (${departments.sql}) AND (asset_id IS NULL OR asset_id IN (${assets.sql})))
          OR (department_id IS NULL AND asset_id IN (${assets.sql}))
        )`,
        params: [...departments.params, ...assets.params, ...assets.params],
      };
    case 'pm_schedules':
      return { sql: `asset_id IN (${assets.sql})`, params: assets.params };
    case 'service_requests': {
      const own = user.role === 'requester' ? ' AND created_by = ?' : '';
      return {
        sql: `department_id IN (${departments.sql})${own}`,
        params: [...departments.params, ...(own ? [user.username] : [])],
      };
    }
    case 'inventories':
      return {
        sql: `facility_id = ? AND department_id IN (${departments.sql})`,
        params: [facilityId, ...departments.params],
      };
    case 'inventory_scans':
      return {
        sql: `inventory_id IN (${inventories.sql}) AND (asset_id IS NULL OR asset_id IN (${assets.sql}))`,
        params: [...inventories.params, ...assets.params],
      };
    case 'asset_moves':
    case 'utl_events':
    case 'asset_stops':
    case 'recall_assets':
      return { sql: `asset_id IN (${assets.sql})`, params: assets.params };
    case 'incidents':
      return {
        sql: `((asset_id IN (${assets.sql})) OR (asset_id IS NULL AND work_order_id IN (${workOrders.sql})))
          AND (work_order_id IS NULL OR work_order_id IN (${workOrders.sql}))`,
        params: [...assets.params, ...workOrders.params, ...workOrders.params],
      };
    case 'documents':
      return { sql: `asset_id IS NULL OR asset_id IN (${assets.sql})`, params: assets.params };
    case 'test_runs':
      return {
        sql: `((asset_id IN (${assets.sql}) OR (asset_id IS NULL AND work_order_id IN (${workOrders.sql})))
          AND (work_order_id IS NULL OR work_order_id IN (${workOrders.sql})))`,
        params: [...assets.params, ...workOrders.params, ...workOrders.params],
      };
    case 'test_results':
      return { sql: `run_id IN (SELECT id FROM test_runs WHERE ${scopeSql(user, 'test_runs').sql})`,
        params: [...scopeSql(user, 'test_runs').params] };
    case 'email_log':
      return { sql: 'sent_by = ?', params: [user.username] };
    case 'wo_parts':
      return { sql: `work_order_id IN (${workOrders.sql})`, params: workOrders.params };
    case 'part_transactions':
      // Central parts stock ledger is shared until facility-specific storerooms are modeled.
      return null;
    case 'purchase_orders':
      return {
        sql: `(facility_id = ? OR (facility_id IS NULL AND work_order_id IN (${workOrders.sql})))`,
        params: [facilityId, ...workOrders.params],
      };
    case 'po_lines': {
      const purchaseOrders = scopeSql(user, 'purchase_orders');
      return {
        sql: `po_id IN (SELECT po.id FROM purchase_orders po WHERE ${purchaseOrders.sql})`,
        params: purchaseOrders.params,
      };
    }
    default: {
      if (!facilityId) return { sql: '1 = 0', params: [] };
      const columns = typeof entity === 'string' ? [] : (entity.columns || []);
      if (columns.some(column => column.name === 'facility_id')) return { sql: 'facility_id = ?', params: [facilityId] };
      if (columns.some(column => column.name === 'department_id')) {
        return { sql: `department_id IN (${departments.sql})`, params: departments.params };
      }
      if (columns.some(column => column.name === 'asset_id')) {
        return { sql: `asset_id IN (${assets.sql})`, params: assets.params };
      }
      if (columns.some(column => column.name === 'work_order_id')) {
        return { sql: `work_order_id IN (${workOrders.sql})`, params: workOrders.params };
      }
      return null;
    }
  }
}

function visible(ctx, entity, id) {
  if (!ctx || ctx.internal || !ctx.user) return true;
  const scoped = scopeSql(ctx.user, entity);
  if (!scoped) return true;
  const name = typeof entity === 'string' ? entity : entity.name;
  return !!ctx.db.prepare(`SELECT 1 FROM "${name}" WHERE id = ? AND (${scoped.sql})`)
    .get(Number(id), ...scoped.params);
}

function canAccessFacility(ctx, facilityId) {
  if (ctx?.internal) return true;
  if (!ctx?.user) return false;
  if (globalFacilityAdmin(ctx.user)) return true;
  return Number(ctx.user.facility_id) > 0 && Number(ctx.user.facility_id) === Number(facilityId);
}

function canAccessDepartment(ctx, departmentId) {
  if (ctx?.internal) return true;
  if (!ctx?.user) return false;
  const scoped = scopeSql(ctx.user, 'departments');
  if (!scoped) return true;
  return !!ctx.db.prepare(`SELECT 1 FROM departments WHERE id = ? AND (${scoped.sql})`)
    .get(Number(departmentId), ...scoped.params);
}

function canAccessAsset(ctx, assetId) {
  return visible(ctx, 'assets', assetId);
}

function roundScope(ctx, alias = 'r') {
  if (ctx?.internal) return null;
  if (!ctx?.user) return { sql: '1 = 0', params: [] };
  if (globalFacilityAdmin(ctx.user)) return null;
  const scoped = scopeSql(ctx.user, 'departments');
  return {
    // scopeSql('departments') is a row predicate (for example, "id IN (...)"
    // or "facility_id = ?"), not a list of IDs. Apply it inside a departments
    // subquery instead of wrapping the predicate directly in IN (...).
    sql: `${alias}.facility_id = ? AND ${alias}.department_id IN (
      SELECT id FROM departments WHERE ${scoped.sql}
    )`,
    params: [Number(ctx.user.facility_id) || 0, ...scoped.params],
  };
}

module.exports = {
  globalFacilityAdmin, scopeSql, visible, canAccessFacility,
  canAccessDepartment, canAccessAsset, roundScope,
};
