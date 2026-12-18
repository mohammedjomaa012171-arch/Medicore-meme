# MediCore CMMS AI — Facility and department access policy

## Access model

MediCore enforces facility and department scope on the server. Hiding a row or filter in the browser is not an authorization control.

- The first account created through first-run setup is explicitly initialized as the global system administrator.
- A global administrator is an account whose role is `admin` and whose `facility_scope_all` flag is enabled.
- Only an existing global administrator can grant that flag to another administrator. A facility-local administrator cannot grant it to themselves.
- An administrator without the global flag, a supervisor, and a viewer are restricted to their assigned home facility.
- A technician is restricted to the home facility and the department memberships recorded in `user_departments`.
- A technician can belong to more than one department. Membership is many-to-many and each authorized department must belong to the user's home facility.
- New non-global accounts must be assigned a home facility before they can be created. Existing accounts with no home facility receive no access to facility-scoped operational records until an administrator assigns one; the system does not infer membership from old work orders except for the documented single-facility upgrade backfill.

## What is scoped in this change

The shared CRUD API applies row filters to facilities, customers, departments, assets, users, teams, user-department memberships, team memberships, work orders, PM schedules, service requests, inventories and their scans, asset movements, UTL events, recall-asset associations, incidents, asset-specific documents, test runs, certification records, contracts linked to visible assets, and work-order-linked labor/parts/procurement records. Email logs are limited to the current sender for facility-scoped administrators.

The server checks the current row before update or delete and verifies the resulting row after create/update. Attempts to move a row outside the caller's scope are rejected; an update that would move a row across scope is restored before the error is returned. Relationship validation also rejects cross-facility asset/department, technician/department, team/member, work-order/team and test-record/work-order assignments.

MediCore daily biomedical rounds, alerts, round reports and Engineering Review asset/decision queries use the same facility/department boundary. Dashboard KPIs, PM planner forecasts, technician workload and the report library now receive the authenticated user and apply the same scope. Unfiltered audit access, instance-wide settings, SMTP test, reference lookups and database backups are limited to a global administrator.

## Assignment and migration steps

1. Set a home facility for each staff account in Users.
2. For each technician, add one or more active rows under **User Department Access**. Each row links one user to one department.
3. Verify the department belongs to the user's home facility. The API rejects cross-facility memberships.
4. Test each role with one record in its allowed department, another department in the same facility, and a second facility.

On an upgrade where exactly one facility already exists, the migration assigns unassigned users to that facility and gives technicians active memberships only for departments found in their historical assigned work orders or PM schedules. It does not grant every department. On a multi-facility upgrade, users without a home facility remain blocked until an administrator assigns one and reviews technician memberships.

## Boundaries still requiring implementation and acceptance testing

This change is not a production security certification. Device models, procedure libraries, vendors, recalls and the parts catalogue are shared reference data. Purchase orders have facility ownership and existing orders are backfilled from linked work orders or the creator's home facility. The parts stock ledger is still instance-wide: the current data model has no store/warehouse-to-facility allocation, so stock-on-hand and stock transactions are not isolated by facility. Plan a separate store/location model before operating independent pharmacies or biomedical stores in one shared instance.

Public QR asset lookup and token-based service-request status/feedback remain intentionally public and require their own exposure review. Dashboard and report SQL, attachments, CSV import/export, inventory, PM planning, procurement, and AI-context behavior must still pass endpoint-level acceptance tests against representative multi-facility data. Some less-used routes have not yet been exhaustively exercised in a live Windows server.

Do not use this feature branch as evidence of a completed security certification or production readiness. Before a multi-facility pilot, verify every endpoint with at least two facilities, multiple departments, all roles, restore-tested backups, and a documented administrator setup/migration plan.

## Regression tests

Run the automated suite with:

```powershell
node --test
```

The facility-scope tests use a temporary SQLite database and cover technician department membership, multiple department assignments, supervisor facility scope, cross-scope writes, update rollback, and explicit global administrator access.
