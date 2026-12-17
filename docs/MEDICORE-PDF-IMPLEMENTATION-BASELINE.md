# MediCore MEME — PDF Architecture Implementation Baseline

**Controlling product specification:** `MediCore_MEME_Software_Engineering_AR.pdf`, version 1.0, dated 18 December 2026.
**Repository:** MediCore fork of BetterBiomed/libre-cmms.
**Purpose:** translate the PDF into an auditable implementation plan without discarding working Libre CMMS capabilities.

## 1. Non-negotiable rules from the PDF

1. The UI communicates only with Repository interfaces. Components must not know whether data comes from LocalStorage or an API.
2. Business rules live in pure domain functions, independent of React and persistence.
3. Dashboard values, counters and alerts are derived from source records; do not persist duplicate aggregates.
4. Visible text comes from Arabic and English translation dictionaries. Arabic must use full RTL and English LTR.
5. The prototype uses deterministic seed data and local persistence; it must not contain real hospital or patient data.
6. Production is a separate stage with authenticated APIs, organization isolation, audit logging, synchronization and PostgreSQL.
7. Offline writes use unique client operation IDs. Replays must be idempotent; conflicting edits must be surfaced, not silently overwritten.
8. AI, when introduced, is advisory, explainable, optional and subject to authorized human review.
9. Every domain rule and API contract change requires tests and documentation.
10. Preserve upstream license, NOTICE, copyright and contributor requirements.

## 2. PDF implementation sequence

| PDF step | Required capability | Acceptance evidence |
|---|---|---|
| 1 | App shell, navigation, design tokens, Arabic/English RTL/LTR | Responsive shell and complete language switching |
| 2 | Pure domain rules, Repository interfaces, LocalStorage adapter, deterministic seed | Unit tests for domain rules and repository contract |
| 3 | Equipment list, create/edit form, detail view and filters | Add/edit/search/filter flows; stable unique asset IDs |
| 4 | QR generation, labels, print/export, camera scanner and deep links | Scan opens the correct asset; clear camera error states |
| 5 | Preventive/corrective maintenance and valid status transitions | Work-order lifecycle tests; invalid transitions rejected |
| 6 | Mobile daily rounds and inspection records | Inspection updates asset status/activity and alerts |
| 7 | Dashboard, computed alerts and global search | All indicators derived from current repository data |
| 8 | PWA, automated tests, README and Netlify deployment | Installable build; refresh-safe deep links; tests pass |

## 3. Stage boundaries

### Stage A — prototype
- React 18, TypeScript, Vite and React Router.
- LocalStorage-backed repositories and deterministic fictional seed data.
- PWA shell and service-worker caching.
- No real hospital data, no patient records, and no claim of clinical readiness.
- Netlify static deployment.

### Stage B — production
- Django REST Framework, PostgreSQL and WebSocket support as specified in the PDF.
- Server-enforced authorization and organization isolation on every query.
- Append-only audit records, secrets in environment configuration, backup/restore and tested upgrades.
- IndexedDB write queue with unique client UUIDs, idempotent replay and visible conflict resolution.
- MediCore Box deployment and security/quality review before operational use.

## 4. Baseline observed in the Libre CMMS fork

The current repository is an inherited, working Libre CMMS implementation. Its documented stack is a plain HTML/CSS/JavaScript client, Node.js HTTP server and SQLite database, with no npm runtime dependencies. The repository documentation describes extensive equipment inventory, QR/barcode labels, work orders, PM scheduling, procedures, parts, audit trail, reporting and a service-request portal.

The following are **documented in the repository**, not independently certified as complete:
- Equipment registry, QR/barcode labels, inventory scanning and lifecycle.
- Corrective/preventive work orders, PM schedules, test procedures and calibration traceability.
- Dashboard, reports, role-based access, audit trail and REST API.
- Initial Arabic/English switch and RTL layout.

Known gaps or mismatches against the PDF, based on repository documentation:
- The current client/server architecture is not the PDF's React 18 + TypeScript + Vite + Repository/LocalStorage architecture.
- Arabic translation coverage is explicitly partial.
- PWA/mobile support is documented as partial; full offline write queue and synchronization are not established.
- The PDF's dedicated daily-rounds workflow and its acceptance tests require explicit verification.
- The PDF's Django/PostgreSQL production API contract is not the current Node/SQLite backend contract.
- The PDF's exact asset model, status transitions, due-date rules and alert rules require a field-by-field compatibility audit against Libre's existing schema before migration.

## 5. Safe migration strategy

Do not replace the Libre application in one rewrite. First map existing UI routes, API handlers, database tables, domain logic and tests to the PDF. Then introduce the Repository boundary behind existing user workflows, keeping the current server adapter operational while the client is refactored in small increments. Add LocalStorage only for the isolated Stage A prototype/demo path; do not create competing sources of truth for live hospital records.

Do not change the production backend to Django/PostgreSQL until a separately reviewed migration plan covers data migration, authorization, organization isolation, audit history, backups and rollback. Keep the existing Libre service usable during the transition.

## 6. Required safety and quality constraints

- No patient data in this equipment-management system or its logs.
- No physical deletion of assets with history; use retirement/decommissioning.
- Invalid equipment status transitions must be rejected explicitly.
- QR deep links must not expose sensitive records without authorization.
- All API authorization is enforced server-side.
- No AI-generated recommendation may sign work, clear recalls, approve maintenance or return equipment to service.
- Do not claim regulatory compliance, predictive accuracy or production readiness without independent evidence.
- Keep all existing tests and add regression tests for every changed workflow.

## 7. Immediate next engineering milestones

1. Complete a code-level route/schema/domain/test audit against this matrix.
2. Identify existing daily-rounds support and the smallest safe way to meet PDF step 6.
3. Define TypeScript domain types and Repository contracts from the PDF data model.
4. Implement a tested adapter seam without breaking existing Libre API workflows.
5. Deliver equipment → QR → inspection/round → maintenance → dashboard as one end-to-end tested journey.
6. Only then proceed to PWA/offline synchronization and the production backend transition.
