# MediCore — Product Vision

**Product name:** MediCore MEME (Medical Equipment Management Ecosystem)  
**Brand display:** MediCore — the MEME acronym describes the product ecosystem and is not part of the approved logo lockup.  
**Positioning:** A practical, auditable platform for managing the complete service lifecycle of medical equipment in hospitals and healthcare organizations.  
**Foundation:** This product is being developed from the existing Libre CMMS codebase. The current implementation must be treated as the baseline, not replaced without a demonstrated need.

## 1. Product purpose

MediCore MEME helps clinical engineering and biomedical engineering teams keep medical equipment visible, safe, maintained, traceable and available for clinical use. It connects equipment records, maintenance work, technical testing, inventory, people, parts and management reporting in one operational system.

The product should prioritize dependable daily workflows over feature volume. A technician should be able to find an asset, understand its history, perform assigned work, record evidence and close the task with as few unnecessary steps as possible.

## 2. Product principles

1. **Preserve working capabilities:** extend the existing Libre CMMS modules instead of rebuilding equivalent functionality.
2. **Simple by default:** show each role the actions and information needed for its work; keep advanced settings out of routine workflows.
3. **Traceability first:** preserve asset history, procedure versions, measurements, approvals, signatures and audit events.
4. **Safety-aware workflows:** make overdue maintenance, open repairs, recalls, calibration status and out-of-service states visible. Software recommendations never replace qualified engineering judgment.
5. **Mobile-friendly operations:** support field work on phones through the responsive web interface; consider offline synchronization only after its data-conflict and security behavior is designed and tested.
6. **Configurable across facilities:** support facility and department structures without assuming every customer has the same organization.
7. **Bilingual-ready:** plan for Arabic and English, including right-to-left layout, date/number localization and translated validation messages.
8. **Incremental delivery:** ship small, tested improvements behind clear acceptance criteria.

## 3. Users and application surfaces

### Management and administration — web

Typical users: system administrators, clinical engineering managers and supervisors.

Core tasks:
- Manage facilities, departments, users, teams, roles and settings.
- Review equipment inventory, maintenance workload and overdue work.
- Approve controlled procedures, deferrals and purchase orders where configured.
- Monitor compliance, costs, service performance and replacement priorities.
- Export operational reports and maintain audit evidence.

### Biomedical / clinical engineering technician — mobile-friendly web

Typical users: biomedical engineers and technicians working in departments, workshops or on call.

Core tasks:
- Find an asset by search, QR code or barcode.
- Review device details, location, warranty, history and open work.
- Start and update work orders.
- Complete guided checklists and technical measurements.
- Record labor, used parts, notes and attachments.
- Sign completed work and return equipment to service when authorized.

### Clinical staff / requester — service portal

Typical users: nurses, clinicians and department staff.

Core tasks:
- Submit a service request with asset and location details.
- Receive a reference and follow request status.
- Provide feedback after service completion.

**Product boundary:** these are role-oriented experiences within the current web application and public request portal. A separate native mobile application is not assumed. It should be considered only if responsive web workflows prove insufficient.

## 4. Functional capability map

The existing repository already documents substantial functionality in these areas:

- Equipment models, asset register, hierarchy, location and lifecycle history.
- QR/barcode labels, scanning, CSV import and inventory checks.
- Corrective, preventive, inspection, calibration, recall and other work-order types.
- PM schedules, compliance tracking, deferrals and workload planning.
- Guided procedures, measurement limits, test records and calibration checks for test equipment.
- Technicians, teams, workload and electronic sign-off.
- Parts, stock transactions, purchase orders and suppliers.
- Vendors, contracts and warranty coverage.
- Recalls, incidents, cybersecurity fields and document records.
- Dashboards, reports, audit trail, REST API and service-request portal.

The detailed status of each capability remains in [FEATURES.md](FEATURES.md). Do not describe roadmap items there as already delivered.

## 5. Proposed product architecture

The current codebase is a lightweight, single-server Node.js application with a built-in SQLite database and a plain HTML/CSS/JavaScript client. It has no npm runtime dependencies according to the current package manifest.

The preferred evolution is to preserve this simple deployment model until a concrete requirement justifies a change:

- **Web client:** responsive browser interface, with role-aware navigation and reusable interaction patterns.
- **Application server:** Node.js HTTP/API layer; business rules remain server-side and are validated independently of the browser.
- **Persistence:** SQLite for the current single-server deployment; schema changes must use the existing migration approach and preserve customer data.
- **Evidence and files:** retain controlled access, integrity checks and auditable metadata for attachments and generated records.
- **Integration boundary:** use documented APIs and isolated adapters for external systems.
- **Operations:** secure configuration, backups, restore procedures, logging and tested upgrades.

This is a description of the current architectural direction, not a claim that every future integration or deployment mode exists today. Review the actual server modules and database schema before implementing structural changes.

## 6. AI and advanced assistance — later phase

AI must be optional, assistive and reviewable. Potential use cases include:
- Suggesting work-order categories from technician-entered descriptions.
- Searching approved manuals, service notes and troubleshooting knowledge.
- Highlighting unusual patterns in maintenance history or test measurements.
- Drafting summaries for engineers and managers.
- Suggesting spare-parts reorder priorities from historical usage.

AI must not autonomously approve maintenance, alter measurement results, sign work, clear recalls, return equipment to service or make clinical decisions. Recommendations must show their source/context and require an authorized person to review and accept them. Do not send patient-identifiable or sensitive hospital data to an external AI service without an approved privacy, security and contractual design.

## 7. Quality and acceptance expectations

Every change should be evaluated for:
- Correct authorization on both UI and API paths.
- Auditability of important changes and approvals.
- Data integrity and safe schema migration.
- Arabic/English readiness where user-facing text is changed.
- Responsive behavior on common desktop and phone screen sizes.
- Keyboard accessibility, readable contrast and clear error messages.
- Automated regression tests for existing behavior.
- Backup and restore compatibility for persisted data.

## 8. Scope discipline

The first goal is a stable, clearly branded and usable MediCore product based on the existing application. Do not introduce microservices, a second database, a separate native app, complex tenant isolation or AI automation merely for appearance. Each should be justified by a validated customer need, a security model and a maintainable implementation plan.

## 9. Licensing and attribution

The repository currently identifies the code as **AGPL-3.0-or-later** and contains a NOTICE file identifying CreativeMed LLC and restrictions on use of the Libre/CreativeMed names. Preserve the existing LICENSE, NOTICE, copyright notices and applicable contributor terms. MediCore branding does not itself change the license or ownership of upstream code. Obtain appropriate legal review before distribution, hosted deployment or commercial licensing decisions.
