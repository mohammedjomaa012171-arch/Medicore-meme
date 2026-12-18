# MediCore MEME — Implementation Roadmap

This roadmap tracks delivery of MediCore on the existing Libre CMMS foundation. It is a planning document, not a claim that every listed item is complete. The current feature inventory is maintained in [FEATURES.md](FEATURES.md). Work should be delivered in small changes on feature branches, with tests and review before merging.

## Progress snapshot — December 18, 2026

- **Baseline inventory:** [FEATURES.md](FEATURES.md) maps current asset, work-order, PM, testing, inventory, parts, vendor, portal, reporting, mobile, security and administrative functionality. Existing screens and routes are in the user guide and API reference.
- **Foundation:** the application remains a single-server Node.js and SQLite system with no runtime package dependencies. The existing full test suite passed locally before this slice; CI is configured for Node.js 24 and deployment checks.
- **Brand and usability:** MediCore branding, responsive mobile navigation and installable PWA support are present. Arabic/English support has an initial dictionary and RTL rules; translation coverage remains incomplete (see [language support](MEDICORE-LANGUAGE-SUPPORT.md)).
- **Technician workflow:** “My Work” reuses the existing dashboard API for assigned and team-queue work.
- **Email baseline:** SMTP settings, test email, password reset, Unable To Locate PDF email and monthly PM progress emails already exist. Automatic event notifications and recurring daily digests are not documented as implemented.
- **PR #10 checkpoint:** the draft Daily Biomedical Rounds slice adds inspection observations, role-checked APIs and audit events. Its changes must retain all pre-existing Linux/container deployment files, documentation, tests and CI checks.
- **Next roadmap item:** extend the existing email subsystem with opt-in notifications and daily digests; preserve current SMTP/report workflows and add focused regression coverage.

## Delivery rules

- Keep the existing application running; avoid broad rewrites.
- Inspect the relevant UI, API, schema and tests before changing a feature.
- Prefer incremental schema migrations and backward-compatible API changes.
- Do not add runtime dependencies without a documented technical reason.
- Every phase must include regression tests and an update to user documentation.
- Keep the main branch releasable.

## Phase 0 — Baseline and product foundation

**Goal:** establish a reliable understanding of the inherited application before product changes.

Tasks:
- Map current routes, client modules, server modules, database tables and migration behavior.
- Run the existing test suite in a supported Node.js environment and record the result.
- Inventory current screens and role permissions against the user guide.
- Identify upstream attribution, licensing and contributor obligations.
- Record known defects and deployment assumptions.

Exit criteria:
- A verified architecture map and feature baseline exist.
- Existing tests have a recorded pass/fail result and reproducible instructions.
- No production behavior has been changed merely to create the foundation documents.

## Phase 1 — MediCore identity and usability

**Goal:** establish consistent product identity while preserving existing workflows.

Tasks:
- Introduce MediCore product naming in user-facing surfaces where permitted by the repository's licensing and NOTICE requirements.
- Define a consistent navigation hierarchy for management, engineering and requester tasks.
- Review the most frequent workflows: asset lookup, work-order handling, PM completion and service requests.
- Improve mobile layouts for scanning, forms, tables and signatures.
- Establish shared design tokens for spacing, typography, colors and status indicators.

Exit criteria:
- Core screens have consistent naming and navigation.
- Technician workflows are usable on common phone widths.
- Existing functionality and permissions remain intact.

## Phase 2 — Arabic and English experience

**Goal:** deliver a complete bilingual interface, not partial translated labels.

Tasks:
- Inventory hard-coded user-facing strings in HTML and JavaScript.
- Introduce a centralized translation mechanism with English and Arabic dictionaries.
- Add language selection and persist the selected preference appropriately.
- Implement RTL layout rules for Arabic, including forms, tables, menus, dialogs and directional icons.
- Localize dates, numbers and validation messages without changing stored data formats.
- Test mixed Arabic/English equipment identifiers and serial numbers.

Exit criteria:
- Core user journeys work in both languages.
- RTL does not break tables, forms, dialogs or scanning workflows.
- No untranslated high-priority text remains in the tested journeys.

## Phase 3 — Technician mobile workflow

**Goal:** reduce the time and effort needed to complete field work.

Tasks:
- Optimize asset search and QR/barcode scanning entry points.
- Make work-order status, priority, location, safety flags and next action immediately visible.
- Simplify measurement and checklist entry for touch screens.
- Improve photo/document attachment and signature usability.
- Evaluate offline requirements with explicit sync, conflict-resolution and authentication designs before implementation.

Exit criteria:
- A technician can complete the agreed field workflow on a phone without desktop-only controls.
- Offline mode is not advertised unless synchronization and conflict tests pass.

## Phase 4 — Operational reliability and security

**Goal:** strengthen the system for real hospital deployments.

Tasks:
- Review role and facility/department authorization at API boundaries.
- Test backup, restore, upgrade and recovery procedures.
- Review session, password, CSRF, upload, logging and transport-security behavior.
- Add tests for audit events and sensitive approval paths.
- Document production deployment, network access and administrator responsibilities.

Exit criteria:
- Security-critical paths have explicit tests.
- Backup/restore and upgrade procedures are reproducible.
- Known limitations are documented rather than hidden.

## Phase 5 — Integrations and analytics

**Goal:** connect the system to approved external workflows only where customer value is clear.

Candidate tasks:
- Import approved medical-equipment reference data and recall feeds with source provenance.
- Integrate test instruments through controlled adapters after protocol and device validation.
- Add exports or APIs for finance, procurement or identity systems.
- Improve demand and workload analytics using transparent calculations.

Exit criteria:
- Each integration has authentication, error handling, audit behavior and a test strategy.
- External data is labeled with source and retrieval time.
- Automated actions require clear authorization and rollback behavior.

## Phase 6 — Optional AI assistance

**Goal:** provide safe decision support without taking control away from qualified personnel.

Candidate tasks:
- Search approved internal manuals and maintenance knowledge.
- Suggest work-order classification and draft summaries.
- Detect unusual maintenance or measurement patterns for human review.
- Evaluate privacy, hosting, retention and access controls before any external model is used.

Exit criteria:
- AI is opt-in and can be disabled.
- Recommendations are explainable and reviewable.
- No AI output can approve, sign, clear a recall or return equipment to service automatically.

## Prioritization method

Prioritize work by patient-safety relevance, frequency of use, time saved for technicians, data integrity, security exposure and implementation risk. Do not prioritize a feature solely because it is novel.

## Current baseline references

- [Product vision](MEDICORE_PRODUCT_VISION.md)
- [Feature coverage and existing roadmap](FEATURES.md)
- [User guide](USER-GUIDE.md)
- [Installation](INSTALL.md)
- [API reference](API.md)

## Execution checkpoint — PR #10

- **Inventory:** use `FEATURES.md` as the existing capability map; this change adds biomedical condition rounds rather than replacing Inventory Mode or the asset status workflow.
- **Preservation:** PR #10 must remain additive. Linux installers, Docker/Caddy configuration, deployment documentation, deployment tests, and CI validation are retained.
- **Regression coverage:** round access, role restrictions, resume, required findings, completion gating, audit records and separation from asset service status are exercised by `test/biomedical-rounds.test.js`.
- **Next bounded step:** begin ordered roadmap item 1 (email notifications and daily digests) in a separate focused change. Do not start offline synchronization or AI decision support before its earlier roadmap items and safety requirements are addressed.
