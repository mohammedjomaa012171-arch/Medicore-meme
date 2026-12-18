# MediCore CMMS AI — Implementation Roadmap

This roadmap tracks delivery of MediCore on the existing Libre CMMS foundation. It is a planning document, not a claim that every listed item is complete. The current feature inventory is maintained in [FEATURES.md](FEATURES.md). Work should be delivered in small changes on feature branches, with tests and review before merging.

## Progress snapshot — December 18, 2026

- **Governance stage 1 audit:** repository architecture, authentication, database migrations, authorization, AI routes and Windows deployment have been mapped for the Founder-authority implementation.
- **Governance stage 2 foundation:** persistent Founder identity, one-time claim state, recent password re-authentication, three AI operating modes, Founder Away / Take Back Control controls and deny-by-default AI action permissions are under implementation on a dedicated feature branch.
- **Founder Command Center (draft PR #35):** Founder-only aggregated overview across facilities in one installation, equipment-register completeness indicators, maintenance/biomedical-round KPIs, privacy-minimized JSON snapshot and external sharing disabled by default. Windows CI is pending; this is not yet merged or deployed.
- **National data foundation:** the first dashboard is installation-scoped, not a federation of independently hosted hospitals. National reporting requires governed terminology, facility metadata, data-sharing agreements, recipient controls, audit/provenance and human-approved AI report publication.

## Founder authority release gates

- **Completed:** repository architecture audit, secure persistent Owner schema, one-time environment-credential claim, password re-authentication, server-side mode/control APIs and deny-by-default action permissions.
- **Verified:** 128 `node --test` tests pass, including three focused Founder-authority tests and the existing 125-test CMMS/provider suite.
- **In progress:** Control Center UI, persistent handover reports and task/action queue management.
- **Blocked on Founder approval:** Owner claim in a real installation, founder policy assignment, production deployment and database migration approval.
- **Requires human/Windows validation:** live external providers, physical Windows/Ollama operation, real print hardware, backup/restore drill and hospital role acceptance.

- **Windows consolidation merged:** PR #30 was squash-merged into `main` as commit `480cc8ef8bf7b262bfca25097d7aba3ccb18b5d3`. The main branch now contains the Windows-only release path, Daily Biomedical Rounds, biomedical alerts and reports, Engineering Review, human decision history, facility/department authorization and the hospital QR print-request workflow.
- **Automated validation:** the Windows CI run for the consolidated release passed 101 tests and built the install, source and demo archives; post-merge `main` run #290 succeeded. PR #32 then passed 102 tests, JavaScript and PowerShell syntax checks, and all Windows release-package checks before being merged. These checks are software validation only; they are not a hospital deployment or security certification.
- **Linux deployment artifacts:** the consolidated Windows branch removed the Linux/Docker launch and deployment files from the default branch. The supported deployment documented for this release is Windows.
- **MediCore AI:** deterministic engineering review and the built-in offline rules-and-evidence assistant are merged into `main` via PR #32. Offline guidance needs no API key or internet connection and sends no equipment data outside the server. Optional external generative AI still requires a server-side key and explicit per-request consent. The offline mode is rules-based, not a local generative language model; free-text inspection findings are excluded from external context and common obvious identifiers in prompts are rejected.
- **Arabic / English and mobile:** bilingual labels, RTL rules and responsive/PWA behavior exist, but translation coverage and role-based phone workflows still require end-to-end acceptance testing.
- **Multi-provider AI feature branch:** adds Ollama, Gemini and OpenAI behind a server-side provider manager, bilingual assistant/settings screens, local knowledge retrieval, and a consent-gated system-design draft. It preserves the built-in offline rules fallback. Automated tests pass locally; live Gemini/OpenAI credentials, physical Windows/Ollama validation and hosted CI remain pending.

## Remaining release and pilot gates

1. **Authorization review:** test every protected API route with at least two facilities, multiple departments and all roles. The current facility/department scope implementation has automated coverage but is not a production security certification.
2. **Inventory boundaries:** the parts catalogue and stock transaction ledger remain instance-wide. Do not use one shared instance for independently controlled hospital storerooms until a store/location allocation model is implemented and tested.
3. **Public endpoints:** perform a separate exposure review for public asset lookup and token-based service-request status/feedback before enabling them in a hospital network.
4. **QR and physical printing:** test the real Windows print station, printer driver, QR scan reliability, label stock, adhesive and disinfectant resistance using the hospital's actual cleaning agents.
5. **Windows deployment:** install on the target Windows host, verify firewall/network behavior, perform an upgrade test, and complete a backup/restore drill.
6. **Clinical engineering acceptance:** validate workflows, role permissions, procedures, alerts and return-to-service controls with qualified hospital personnel. The application does not itself certify equipment safety or regulatory compliance.
7. **Language and phone acceptance:** test the full Arabic/English journeys, RTL layout, scanning, forms, signatures and tables on representative Android and iPhone browsers.

The PDF architecture baseline in [MEDICORE-PDF-IMPLEMENTATION-BASELINE.md](MEDICORE-PDF-IMPLEMENTATION-BASELINE.md) describes a separate React/LocalStorage prototype and Django/PostgreSQL production direction. The current merged application remains Node.js/SQLite. Do not replace that working foundation with the PDF architecture in a single rewrite; any migration requires a separately reviewed plan and data/behavior parity tests.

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
