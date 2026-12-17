# MediCore MEME + MediCore AI — Continuation Handoff

> This file is the durable project handoff. Update it at the end of every development session so a new ChatGPT conversation or developer can continue without reconstructing the project.

## Project identity
- Product: **MediCore MEME** — Medical Equipment Management Ecosystem.
- Embedded assistant: **MediCore AI**.
- Sole scope: medical equipment asset lifecycle, biomedical engineering maintenance, compliance evidence, parts/vendor operations and management intelligence.
- Base: existing Libre CMMS application in this repository.
- Current repository: `mohammedjomaa012171-arch/Medicore-meme`.
- Current working branch: `feature/medicore-ai-manager`.
- Main branch: `main`.

## Important repository separation
- This repository is the MediCore MEME product.
- `mohammedjomaa012171-arch/Medicore-ai` is a separate earlier single-file prototype. It is not the production backend and is not automatically integrated.
- Do not mix SCOPE, Skymed, biomo, personal study or unrelated project data/code into this repository.
- Do not copy production hospital data into prompts, tests, screenshots or examples.

## Existing foundation discovered
The repository README describes a Node.js 24 + SQLite single-server CMMS with asset register, QR/barcode inventory, work orders, preventive maintenance, guided procedures, calibration, recalls, parts, vendors/contracts, service request portal, dashboards, reports, roles and audit trail. It supports Windows startup.
The product vision says preserve the inherited application rather than replace it. The roadmap identifies security, bilingual UI, technician mobile workflow and optional AI assistance as staged work.

## Licensing checkpoint
The upstream README identifies GNU AGPL v3.0 or later and points to LICENSE and NOTICE, including CreativeMed LLC attribution and contributor terms. Preserve all upstream notices and comply with the applicable license and contributor requirements. Branding the product MediCore does not change upstream ownership or licensing. Obtain legal review before commercial distribution or hosted offering.

## AI product decision
MediCore AI is an assistant/orchestration layer, not a second CMMS. Existing application services and database remain the source of truth. Start read-only; introduce write proposals only through a human approval queue. AI must never sign, approve, clear recalls, return equipment to service, alter test values/limits, close/defer safety work or commit purchases.

## Data isolation decision
Initial deployment should be one independent instance and database per hospital/customer. Every AI request inherits authenticated identity, role and facility scope from the server session. No cross-customer memory, retrieval, cache, files, analytics or conversation history. External AI data transmission is disabled by default.

## Files created in this setup
- `docs/MEDICORE_AI_ARCHITECTURE.md` — target architecture, capabilities, tool contracts, isolation and phased integration.
- `docs/MEDICORE_AI_GOVERNANCE.md` — mandatory security, privacy, prompt-injection and approval rules.
- `docs/MEDICORE_AI_AGENT_SPEC.md` — canonical MediCore AI role and operating instructions.
- `docs/MEDICORE_AI_HANDOFF.md` — this continuation record.

## Current implementation status
- [x] Located and reviewed the upstream Libre CMMS repository.
- [x] Confirmed the user's account owns the existing MediCore MEME repository and has admin/push access.
- [x] Confirmed the source repository is readable but not writable by the connected account.
- [x] Created branch `feature/medicore-ai-manager` from `main`.
- [x] Added the initial AI architecture, governance, agent specification and handoff documents.
- [x] Inspected package.json: Node.js engine is >=22.13.0, runtime dependencies are empty, and tests run with `node --test`.
- [x] Inspected server/server.js startup: Node HTTP/HTTPS server, SQLite DB module, auth, CRUD, logic, reports, inventory, device lookup, PM planner, email/report modules; authorization helper `auth.can` is used when building role-filtered metadata.
- [x] Reviewed docs/API.md as the documented API contract: read surfaces include dashboard, workload, search, entity reads, reports, audit, notifications, PM forecast/plan/progress, asset flags and recall records. This is documentation-level mapping; exact route handlers and authorization behavior still require code inspection.
- [ ] Inspect exact route handlers, authorization middleware, DB schema, audit events and automated tests.
- [ ] Run baseline tests and record results.
- [ ] Verify each candidate read endpoint in the actual server route handlers and map it to a minimal read-only AI tool registry.
- [ ] Implement the first manager briefing and asset/work-order lookup.
- [ ] Add grounded document search and report drafting.
- [ ] Add pending approval workflow for selected draft actions.
- [ ] Security, tenant-isolation, prompt-injection, Arabic/English and regression testing.

## Exact next step
Continue on `feature/medicore-ai-manager`. Next inspect the actual server route handlers, auth module, schema, DB and tests (not only API.md). Produce a verified integration map before writing runtime AI code. Do not guess route names or database tables from documentation. Run the existing test suite before and after each change.

## Session update template
At the end of each work session update:
1. Date/time and branch.
2. Files changed and purpose.
3. Commit SHA(s).
4. Tests run and exact pass/fail result.
5. Known issues and security risks.
6. The single next actionable step.
7. Any decision requiring the product owner.
