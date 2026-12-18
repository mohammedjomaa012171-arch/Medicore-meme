# MediCore CMMS AI — Role and permission matrix

This matrix describes entity-level permissions declared in `server/schema.js`. Facility and department row-level enforcement is implemented separately in `server/lib/data-scope.js`.

| Role | Facility scope | Department scope | Account administration |
|---|---|---|---|
| Global administrator | All facilities only when `facility_scope_all=1` | All departments | User and access administration |
| Facility administrator | Home facility | All departments in home facility | User administration within assigned facility |
| Supervisor | Home facility | All departments in home facility | Operational and department membership management; no user-account administration |
| Technician | Home facility | Only active memberships in `user_departments`; multiple departments supported | No user-account administration |
| Requester | Home facility | Request-facing records and own service requests | No operational record writes |
| Viewer | Home facility | All departments in home facility | Read-only |

## Enforcement rules

- The first account created through first-run setup is explicitly initialized as the global system administrator.
- Every new non-global account must have a home facility. Existing accounts without a facility remain blocked until an administrator reviews and assigns one; a single-facility legacy upgrade has a limited backfill described in the access policy.
- Only an existing global administrator can grant global facility access to another admin. A facility-local administrator cannot grant the flag to themselves.
- A technician with no active department membership receives no access to department-scoped assets, work orders, PM schedules, rounds or related records.
- The user's home facility must match every department membership. Cross-facility memberships are rejected.
- Generic CRUD list/detail/create/update/delete operations enforce scope on the server. A write that would move a row outside scope is rejected.
- MediCore biomedical rounds, alerts, round reports, Engineering Review, dashboard KPIs, PM planner, workload views and report-library queries apply facility/department scope.
- Global SMTP settings, settings administration, reference lookup lists, manual email tests, unfiltered audit access and database backups are reserved for a global administrator.
- Public QR asset lookup and token-based service-request status/feedback remain intentionally public and need dedicated exposure testing.

## Remaining boundaries

The current feature branch is not production security certification. Shared device models, procedures, vendors, recalls and parts catalogue remain instance-wide reference data. Purchase orders are facility-owned, with an upgrade backfill from linked work orders or the creator's home facility. Parts stock and stock transactions remain instance-wide because the current model has no facility-specific warehouse allocation. Public QR lookup and token-based requester endpoints remain intentionally public. Although dashboard, report, PM, inventory, round and Engineering Review paths now apply scoped filters, each needs endpoint-level acceptance testing against multi-facility test data before pilot use.

See [FACILITY-DEPARTMENT-ACCESS.md](FACILITY-DEPARTMENT-ACCESS.md) for account assignment, migration and test requirements.

## Regression tests

Run all automated tests with:

```powershell
node --test
```

The role-permission suite tests entity grants. The facility-scope suite uses temporary SQLite databases to test row-level scope, department memberships, cross-scope writes and explicit global administrator access.
