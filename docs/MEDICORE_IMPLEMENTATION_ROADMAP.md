# MediCore CMMS AI — Implementation Roadmap

This roadmap tracks delivery of MediCore on the existing Libre CMMS foundation. It is a planning document, not a claim that every listed item is complete. The current feature inventory is maintained in [FEATURES.md](FEATURES.md). Work should be delivered in small changes on feature branches, with tests and review before merging.

## Progress snapshot — December 18, 2026

- **Foundation:** existing application and backend modules are retained; Node.js 24 automated tests run in GitHub Actions.
- **Brand identity:** MediCore naming, logo assets, palette and core app/portal branding were merged into `main`.
- **Mobile UX:** responsive layout, bottom shortcuts, mobile drawer, safe-area support and readable table scrolling are under review in the current pull request.
- **Arabic / English:** a browser-stored language switch, an initial Arabic translation dictionary and RTL layout rules are implemented in this branch. Translation coverage is not yet complete; see [language support](MEDICORE-LANGUAGE-SUPPORT.md).
- **Technician workflow:** a first “My Work” view reuses the existing dashboard API and displays assigned/team-queue work with basic filters. Further workflow testing is still required.

## Current implementation status — December 18, 2026

The following incremental work is available in open pull requests and has not yet been merged into `main`:

- **Windows-only deployment cleanup (PR #9):** removes Linux and Docker deployment paths and documents Windows installation.
- **Daily Biomedical Rounds (PR #10):** department-based condition checks using the existing asset register, with progress, history and audit logging.
- **MEME Overview (PR #11):** consolidated CMMS and biomedical-round indicators.
- **Biomedical Alerts (PR #12):** derived alerts and advisory engineering guidance from round findings.
- **MEME Reports (PR #13):** date-range, department and daily inspection summaries.
- **Engineering Review (PR #14):** explainable prioritization from existing asset, PM, recall, calibration, cybersecurity and inspection evidence, plus deduplicated in-app supervisor notifications.
- **Engineering Decision Log (PR #15):** human decisions, required rationale, reviewer attribution and evidence snapshots.
- **Optional MediCore AI Assistant (PR #16):** server-side, opt-in generative assistance using structured equipment evidence, with data minimization, role checks, rate limits and advisory-only safeguards.

Windows CI passed for the engineering review and decision-history revisions (PR #14 and PR #15). The AI Assistant (PR #16) passed Windows CI run #102 with 69 tests and 0 failures, including per-request consent and metadata-only audit coverage. The feature pull requests are chained incrementally and remain open; none of PR #9–#16 is merged into `main`. Review and merge the chain in dependency order only after the corresponding checks and code review pass.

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
