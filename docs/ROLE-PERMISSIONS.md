# MediCore CMMS AI — Role and permission matrix

This matrix describes the entity-level permissions declared in `server/schema.js`. It is a code-level reference, not a substitute for endpoint-level acceptance testing.

| Role | Read access | Create / update | Delete / administration |
|---|---|---|---|
| Administrator | All entities granted to the role | All permitted entities, including users | Full entity delete permissions and user administration |
| Supervisor | Staff operational entities | Maintenance and operational records | Manager-level entity deletion; cannot administer user accounts |
| Technician | Staff operational entities | Operational records where the entity permits technician writes | No manager-only deletion; cannot administer user accounts |
| Requester | Limited request-facing records: departments and service requests | No direct entity writes | No entity deletion |
| Viewer | Staff operational entities | Read-only | No entity deletion |

## Important boundaries

- `requester` is intentionally excluded from the `STAFF` role group. It receives read access only to the limited entities explicitly listing it, such as departments and service requests.
- `viewer` is a read-only role.
- Technicians may write assets and work orders where allowed by entity permissions, but cannot delete manager-controlled records or administer accounts.
- Supervisors can manage operational records but user-account creation and deletion remain administrator-only.
- Unauthenticated users receive no entity permissions. Public portal endpoints are separate and must be assessed independently.
- These are entity-level permissions, not department-, facility-, or assignment-based row-level restrictions. A technician or viewer with read access may see records across the whole configured instance unless a separate filter or endpoint rule applies. Do not assume department isolation from role names alone.
- Special workflow endpoints may apply additional checks beyond entity-level permissions. Verify each workflow in the deployed application before pilot use.

## Regression tests

Run the permission regression suite with:

```powershell
node --test test/role-permissions.test.js
```

The tests exercise the shared authorization helper against the actual role and entity definitions. They do not prove row-level isolation, every special route, or the security of a production deployment.
