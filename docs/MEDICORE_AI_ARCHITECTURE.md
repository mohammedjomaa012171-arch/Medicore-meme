# MediCore AI — Architecture and Integration Blueprint

**Product:** MediCore MEME (Medical Equipment Management Ecosystem)  
**AI operator:** MediCore AI  
**Branch:** feature/medicore-ai-manager  
**Status:** Architecture baseline; implementation must follow repository inspection and tests.

## 1. Mission

MediCore AI is the operational intelligence and assistant layer inside MediCore MEME. It helps the hospital's authorized platform manager and biomedical engineering team understand equipment operations, identify risks, prepare decisions and complete permitted administrative workflows. It is not a separate CMMS and must not duplicate the asset, work-order, PM, calibration, inventory or audit modules already provided by the Libre CMMS foundation.

The CMMS remains the system of record. MediCore AI is a controlled assistant that reads authorized data, explains findings, drafts actions and invokes narrowly-scoped tools only when policy allows.

## 2. Product boundaries

- This repository is exclusively for MediCore MEME and its MediCore AI integration.
- Do not import data, prompts, credentials, configuration, assets or business logic from SCOPE, Skymed, biomo, pharmacy prototypes or unrelated MediCore experiments.
- Do not copy production data into tests, prompts, issue descriptions or model-provider logs.
- The separate `Medicore-ai` prototype repository is not a runtime dependency. Reuse an idea only after reviewing it and explicitly porting the relevant implementation.
- Preserve the existing Libre CMMS application and its upstream notices, license and contributor requirements.

## 3. Target architecture

1. **MediCore MEME application:** existing Node.js server, browser client and SQLite database. It remains the source of truth.
2. **AI orchestration service/module:** server-side MediCore AI coordinator. It receives authenticated requests, builds a minimal context, selects an approved tool, validates output and records the interaction.
3. **Tool registry:** explicit read and write tools with JSON schemas, role checks, facility scope, input validation, timeouts and audit events.
4. **Knowledge retrieval:** approved equipment manuals, service bulletins, SOPs and local policies. Every retrieved passage carries document title, revision, page/section and access scope.
5. **Model adapter:** provider-neutral interface. Support a local model endpoint first where feasible (for example, an administrator-configured local runtime); external providers remain disabled until privacy, contract, retention and network policies are approved.
6. **Approval queue:** proposed changes requiring human review are displayed to an authorized person and are not executed merely because the model suggested them.
7. **Audit and observability:** record actor, role, request time, tool name, resource IDs, decision, approval, result and model/config version. Never log passwords, API keys, session tokens or unnecessary sensitive payloads.

## 4. MediCore AI capabilities

### A. Manager briefing
- Summarize total assets, operational status, out-of-service assets, overdue PM, open work orders, calibration due, recalls and unresolved high-priority incidents.
- Explain trends and compare periods only when the underlying records support the comparison.
- Generate daily, weekly and monthly management reports with source links/record identifiers and a clear "data as of" timestamp.

### B. Equipment intelligence
- Answer questions about an asset's identity, location, lifecycle, warranty, maintenance history and current work status.
- Identify missing or inconsistent fields and prepare a data-quality task.
- Highlight repeat failures, long downtime and unusual maintenance patterns with transparent evidence.

### C. Maintenance planning
- Summarize PM workload and upcoming due work.
- Suggest prioritization based on criticality, due date, downtime, service impact and available engineering capacity.
- Draft work orders or PM plans for review; do not silently assign, close or defer work.

### D. Parts, vendors and cost insight
- Analyze stock levels, consumption, lead times, vendor and contract records when present.
- Flag possible shortages or unusual costs with calculation details.
- Draft requisitions only; purchasing and financial commitments require authorized human approval.

### E. Knowledge assistant
- Search approved manuals, SOPs, service notes and manufacturer documents.
- Provide grounded answers with document citations and revision context.
- When evidence is absent or conflicting, say so and route to qualified engineering review.

### F. Administrative copilot
- Help the platform manager find records, prepare exports, draft notices, summarize audit activity and explain configuration.
- Never grant permissions, create privileged accounts, change security settings or disable audit controls autonomously.

## 5. Tool contract

Every tool must declare:
- unique name and purpose;
- read/write classification;
- allowed roles and resource scope;
- validated input/output schema;
- required approval level;
- idempotency behavior for writes;
- timeout, retry and failure behavior;
- audit event requirements;
- automated tests.

Start with read-only tools. Proposed write tools should create pending approval records rather than mutate business records directly. Only after approval should the application execute the underlying existing CMMS service function. Never let the model construct raw SQL, call arbitrary URLs, execute shell commands, read arbitrary files or invoke unrestricted server functions.

## 6. Data isolation

The initial deployment model should be one independently configured MediCore MEME instance and database per hospital/customer unless the existing code is explicitly extended and security-tested for multi-tenancy.

- Every AI request must inherit the authenticated user's facility/tenant and role from the server session, never from model-supplied text.
- Apply authorization again inside each server-side tool, not only in the UI.
- Do not allow cross-facility queries, retrieval, caches, embeddings, exports or conversation history.
- If shared hosting is introduced later, use enforced tenant IDs, database-level or equivalent isolation, tenant-scoped encryption keys where feasible, and cross-tenant penetration tests before release.
- Keep AI conversation memory scoped to the current user and facility. Do not treat model memory as an authoritative equipment record.

## 7. Human control and safety

MediCore AI is decision support, not a biomedical engineer, medical device, clinical decision system or regulatory certification. It must not:
- approve or sign maintenance/test records;
- change measured values, tolerance limits or procedure versions;
- clear recalls or incident flags;
- return equipment to service or mark equipment safe;
- close work orders, defer PM or override safety interlocks;
- purchase parts, approve invoices or commit funds;
- change user roles, passwords, audit settings or retention policies.

These actions remain with authorized personnel through existing application workflows. AI may explain risks and prepare drafts, never impersonate a person or apply an electronic signature.

## 8. Deployment and configuration

Preserve the current supported deployment baseline (Node.js 24 and SQLite) until a measured requirement justifies a change. The target customer environment includes Windows installations and constrained hospital connectivity.

- AI must be optional and the CMMS must remain fully usable when the model is offline or disabled.
- Provide a no-AI fallback for every critical workflow.
- Keep model credentials server-side in environment variables or the approved secret store; never put them in browser code or commit them.
- Make provider, model, endpoint, timeout, data-sharing mode and feature switches administrator-configurable.
- Default to no external transmission of hospital data.
- Support local inference only after resource requirements, Windows compatibility, access controls and operational support are tested.

## 9. Delivery sequence

1. Inspect actual API routes, authorization middleware, schema, audit model and tests.
2. Produce a verified integration map; do not assume documented endpoints exist without checking code.
3. Implement read-only manager briefing and asset/work-order lookup.
4. Add approved-document retrieval with citations and access filtering.
5. Add report drafting and data-quality insights.
6. Add approval-backed draft actions.
7. Run security, isolation, prompt-injection, regression, performance and restore tests.
8. Enable AI in a pilot only after explicit administrator configuration.

## 10. Definition of done

A capability is not complete until:
- role and facility checks are enforced server-side;
- outputs are grounded in retrieved records or clearly labeled estimates;
- errors and unavailable data are handled safely;
- audit events are recorded without secrets;
- AI-off mode works;
- English and Arabic user-facing strings are covered;
- automated tests pass;
- user and administrator documentation is updated.
