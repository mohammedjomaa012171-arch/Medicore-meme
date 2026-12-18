# MediCore CMMS AI — Facility and department access policy

## Access model

MediCore enforces facility and department scope on the server. Hiding a row or filter in the browser is not an authorization control.

- The first account created through first-run setup is explicitly initialized as the global system administrator.
- A global administrator is an account whose role is `admin` and whose `facility_scope_all` flag is enabled.
- Only an existing global administrator can grant that flag to another administrator. A facility-local administrator cannot grant it to themselves.
- An administrator without the global flag, a supervisor, and a viewer are restricted to their assigned home facility.
- A technician is restricted to the home facility and the department memberships recorded in `user_departments`.
- A technician can belong to more than one department. Membership is many-to-many and each authorized department must belong to the user's home facility.
- A user with no home facility receives no access to facility-scoped operational records. The system does not infer facility or department membership from old work orders.

## What is scoped in this change

The shared CRUD API applies row filters to facilities, departments, assets, users, teams, user-department memberships, team memberships, work orders, PM schedules, service requests, inventories, inventory scans, asset movements, UTL events, recall-asset associations, asset-specific documents, test runs, and work-order-linked purchasing/parts records.

The server also checks the current row before update or delete and verifies the resulting row after create/update. Attempts to move a row outside the caller's scope are rejected; an update that would move a row across scope is restored before the error is returned.

MediCore daily biomedical rounds, their alert list and report, and Engineering Review asset/decision queries use the same facility/department boundary.

## Assignment and migration steps

1. Set a home facility for each staff account in Users.
2. For each technician, add one or more active rows under **User Department Access**. Each row links one user to one department.
3. Verify the department belongs to the user's home facility. The API rejects cross-facility memberships.
4. Test each role with one record in its allowed department, another department in the same facility, and a second facility.

Existing users are not automatically assigned to every department. This is intentional least-privilege behavior; an administrator must review and create the memberships.

## Boundaries still requiring implementation and acceptance testing

This change does not make the entire application production-ready. The dashboard KPI queries, generic report library and some specialized workflows still use direct SQL and need their own scope-aware review. Parts/catalogue, model/procedure/vendor reference data and some procurement records are still treated as shared instance-wide data unless linked to a scoped work order. The audit trail and specialized inventory/PM/procurement routes also require independent route-by-route tests before a multi-facility pilot.

Do not use this feature branch as evidence of a completed security certification. Before hospital use, complete API tests for every special endpoint, dashboard/report totals, attachments, exports, import, audit access, inventory, PM planning, procurement, and AI context.

## Regression tests

Run the automated suite with:

```powershell
node --test
```

The facility-scope tests use a temporary SQLite database and cover technician department membership, multiple department assignments, supervisor facility scope, cross-scope writes, update rollback, and explicit global administrator access.
