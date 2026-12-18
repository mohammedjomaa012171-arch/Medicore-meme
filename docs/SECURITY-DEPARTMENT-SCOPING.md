# MediCore — Department Data Access and Authorization

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

## Purpose

MediCore is a hospital biomedical CMMS. Staff accounts must see and change only the records required for their role and assigned department. The browser interface is not a security boundary; the server enforces permissions and row scope for every API request.

## Role boundaries

| Role | Scope |
|---|---|
| Administrator | Hospital-wide administration and configuration |
| Supervisor | Hospital-wide operational oversight, approvals and reporting |
| Technician | Assigned department, plus shared catalogues and central procurement items created by that user |
| Viewer | Read-only records in the assigned department, plus shared catalogue data |
| Requester | Service requests submitted by that user; other department-owned operational records are not exposed |

A technician, viewer or requester without an assigned department fails closed for department-owned records. Administrators must assign each such user to a department before they begin work.

## Data rules

- Assets are scoped by their owning department.
- Work orders and service requests use their explicit department; historical rows are backfilled from the linked asset where the department was previously empty.
- PM schedules are scoped through their linked asset. The PM planner enforces the authenticated user's department even when a caller supplies a different department filter.
- Inventory sessions are scoped to their department. A technician may record that an asset from another department was physically encountered, but the scan must not reveal that department's private serial, description, repair, PM or UTL details. Only a generic ownership marker and applicable hospital-wide recall notice may be exposed.
- Completing an inventory in one department must not move or rewrite an asset owned by another department.
- Purchase orders created by technicians are visible to their creator. Supervisors and administrators retain wider procurement oversight. Approval rules remain enforced by the purchase-order business logic.
- Parts and vendors are shared hospital catalogues / central-store data in this edition. Their shared status should be reviewed if the hospital later requires separate departmental stores.
- Device models, approved procedures and other designated reference catalogues are shared master data.

## Server implementation

- Authenticated session context includes the user's assigned department.
- Generic CRUD list, get, update and delete operations apply row-scope checks on the server.
- Create/update operations verify department assignment and all referenced records; a client cannot create a record for another department by forging a department or asset ID.
- Reference labels are scoped too, preventing a visible record from disclosing a restricted record's description through a lookup label.
- Specialized routes (PM planning, inventory, asset lookup, work-order actions, test runs, purchase orders, reports and exports) must apply equivalent scope or explicit manager-only authorization.
- Hospital-wide dashboards and reports are reserved for manager roles; department dashboards use department-filtered queries.
- Database indexes and safe backfills support department filtering of historical records.

## Operational setup

1. Create the hospital facility.
2. Create the hospital departments under that facility.
3. Open **Users** as an administrator.
4. Assign every technician, viewer and requester to their correct department.
5. Review existing accounts with an empty department before enabling them for routine work.
6. Test a technician account from each department and verify that attempts to open another department's asset, work order or inventory return an inaccessible response.

## Release validation

The automated department-security test covers two departments and verifies:

- session department assignment;
- list/read/update/delete access boundaries;
- rejection of forged department changes and cross-department asset references;
- asset lookup and dashboard isolation;
- manager-only hospital reporting;
- inventory QR scans that mask foreign-department details and cannot change the foreign asset's location.

Passing automated tests does not replace a hospital security review, penetration testing, backup/restore validation, or operational sign-off. The application is a biomedical equipment management system, not a certified clinical decision system.
