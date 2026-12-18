# MediCore CMMS AI — Facility, Department and Assignment Access Scope

## Status

Design and implementation gate. This document records the current data model, the access-control gaps found during review, and the enforcement contract required before a multi-department hospital pilot. It does not claim that row-level isolation is already implemented.

## Current verified model

- `users.facility_id` is a home-facility reference; the authenticated session currently does not select it.
- `departments.facility_id` links a department to a facility.
- `assets.facility_id` and `assets.department_id` describe the owning facility and department.
- `assets.current_facility_id` and `assets.current_department_id` describe current location and must not silently replace ownership scope.
- `work_orders.asset_id`, `work_orders.department_id`, `work_orders.assigned_to` and `work_orders.team_id` provide several possible scope paths.
- `teams.facility_id` and `team_members(team_id,user_id)` already model multi-team membership.
- `biomedical_rounds` stores both `facility_id` and `department_id`; round items reference assets.
- Generic CRUD currently has only a requester-specific row filter for service requests. Generic get/update/delete do not consistently apply that filter, and create/update do not validate related-record scope.
- Dedicated MediCore routes (rounds, alerts, engineering review) query their own tables and need independent enforcement. Generic CRUD protection alone is insufficient.

## Proposed membership model

1. A user has one home facility through the existing `users.facility_id` field for identity and default UI context.
2. A user may be explicitly assigned to multiple departments in that same facility. Implement this as a many-to-many membership relation (for example, `user_departments(user_id, department_id, active, created_at, created_by)`) with a unique pair constraint.
3. Team membership remains a separate operational assignment and does not automatically grant department access.
4. Cross-facility access is denied by default. Any future cross-facility administrator role must be explicit, separately tested, and audited; the existing `admin` role must not be assumed to mean global access.
5. A technician may act only within an assigned department and only on work orders assigned directly to them or to a team they belong to, subject to the facility/department rules. Supervisors receive the explicitly assigned department scope; administrators manage accounts and memberships but are not implicitly granted clinical-operational access across every facility.
6. Requesters remain restricted to their own service requests and the minimum department lookup data required to submit them.

## Scope resolution rules

- Facility ownership is authoritative for tenant isolation.
- For an asset, `facility_id` + `department_id` define ownership. Current-location fields are operational location data and do not transfer ownership.
- For a work order, the linked asset is the primary scope anchor. If `department_id` is present, it must agree with the asset's owning department unless a documented cross-department service workflow is explicitly supported. Assignment is an additional restriction, never a way to bypass facility scope.
- For PM schedules, rounds, alerts, engineering reviews, inventory scans, recall associations, and attachments, scope must be derived through their parent asset, work order, round, inventory, or facility/department reference.
- Records without a trustworthy facility/department relationship are denied to scoped users until a safe relationship is established. Do not fall back to unscoped visibility.
- Writes must validate both the existing row and every referenced target row. Changing an asset, department, facility, team, or assignee must not allow a record to be moved outside the actor's authorized scope.
- Lists, counts, search, CSV exports, detail reads, downloads, reports, notifications, and dashboard aggregates must apply the same scope policy.

## Required enforcement layers

1. **Session identity:** include the user's active home-facility context in the authenticated server session, sourced from the database (never from a client-supplied facility id).
2. **Central access-scope service:** provide reusable checks for facility, department, asset, work-order, team, and assignment scope.
3. **Generic CRUD:** apply scope to list/count/search, get, create, update, delete, and CSV export. Reject mismatched references on writes.
4. **Dedicated workflows:** enforce scope inside each route/service, including biomedical rounds, round items, alerts, engineering review and decisions, inventory, UTL, incidents, attachments, email/PDF reports, and dashboard aggregations.
5. **Administration:** expose controlled user-department membership management to authorized administrators/supervisors, validate that the department belongs to the user's home facility, and audit membership changes.
6. **Privacy:** do not include patient identifiers or free-text clinical details in external AI context. Scope checks must happen before data is assembled for AI.

## Mandatory security tests

- Facility A users cannot list, search, count, export, read, update, or delete Facility B records.
- A user with memberships in Departments A and B can access both, but not Department C.
- A technician with no membership cannot access a department merely because a work order is unassigned or belongs to a team.
- Direct assignment and team assignment do not bypass facility or department membership.
- A work order whose department conflicts with its asset is rejected on create and update.
- An asset's current-location fields cannot grant access to another facility.
- Round list/detail/item update/complete and alert/review endpoints reject out-of-scope records.
- Inventory scan/link, attachment download, CSV/PDF export, UTL and dashboard endpoints enforce the same scope.
- Requesters cannot access assets or work orders and can read only their own service requests.
- Unscoped legacy records are not exposed to scoped users.
- Cross-facility access is denied unless a separately authorized and audited capability is introduced.

## Rollout and migration safety

- Add membership storage additively; do not delete or rewrite existing users, assets, work orders, rounds, or audit history.
- Existing users with a valid `facility_id` may receive no department membership automatically. They must be explicitly assigned by an administrator before department-scoped operational access is granted.
- Users with no facility assignment are denied scoped operational data until configured.
- Provide a read-only migration/readiness report listing users without facility assignments, assets with missing or inconsistent ownership references, and operational records that cannot be safely scoped.
- Test migration against a copy of representative legacy data before any production rollout.
- Keep the feature behind a controlled rollout until every mandatory test and dedicated route audit passes.

## Non-goals

- This change does not redefine the existing role permission matrix.
- This change does not make the dashboard or UI hide-only security.
- This change does not claim regulatory certification or production readiness.
