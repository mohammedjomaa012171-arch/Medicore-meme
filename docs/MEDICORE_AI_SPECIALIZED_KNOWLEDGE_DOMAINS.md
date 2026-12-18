# MediCore AI — Specialized Knowledge Domains Architecture

**Status:** Proposed architecture and implementation specification. This document does not claim that the knowledge services, ingestion pipelines, model training or UI described here are already implemented.

## 1. Purpose and product boundary

MediCore AI is the engineering intelligence layer inside MediCore MEME. Its purpose is to help biomedical/clinical engineering teams manage medical-equipment assets, maintenance, inspection, calibration, recalls, parts, service performance and technical knowledge. It is not a general-purpose chatbot and must not drift into unrelated domains.

The knowledge system is a collection of governed specialist domains coordinated by one MediCore AI orchestrator. Each domain has a defined scope, approved sources, retrieval rules, confidence requirements, output schema, owner and test set. Domains share approved evidence through a common knowledge registry; they do not independently rewrite one another's knowledge or production data.

## 2. Specialist knowledge domains

| ID | Domain | Core knowledge and responsibilities |
|---|---|---|
| KD-01 | Biomedical Engineering Fundamentals | Electrical safety concepts, grounding, leakage-current concepts, equipment classes, preventive/corrective maintenance principles and engineering terminology. |
| KD-02 | Medical Equipment & Device Families | Operating principles, components, common failure modes, maintenance considerations and model-specific metadata for monitors, ventilators, anesthesia machines, infusion/syringe pumps, defibrillators, ECG, ultrasound, X-ray, sterilizers, laboratory and other hospital devices. |
| KD-03 | OEM Manuals & Technical Documentation | Retrieval and comparison of approved manufacturer manuals, service bulletins, technical notices, parts lists and operating/service instructions, with exact edition/page/section citations. |
| KD-04 | Preventive Maintenance & Inspection | PM scheduling support, inspection checklists, due-date interpretation, procedure versioning and evidence completeness. Never invent OEM intervals or acceptance criteria. |
| KD-05 | Corrective Maintenance & Troubleshooting | Structured fault context, symptom-to-check guidance, safe diagnostic sequences, fault-code lookup and repair-history retrieval. Never advise bypassing protective systems. |
| KD-06 | Electrical Safety & Testing | Electrical safety testing concepts, test-equipment selection, calibration status, test records and standards-aware checklists. Numeric limits must come from an approved applicable procedure or source, not model memory. |
| KD-07 | Calibration & Metrology | Calibration traceability, reference standards, uncertainty concepts, due dates, out-of-tolerance handling and calibration evidence. |
| KD-08 | Parts, Procurement & Supply Chain | Spare-part compatibility evidence, approved substitutions, stock levels, reorder suggestions, vendor and procurement history. No unsupported compatibility claims. |
| KD-09 | Asset Lifecycle & Technology Planning | Asset inventory quality, age, obsolescence, utilization, service history, replacement planning and lifecycle evidence. |
| KD-10 | Recalls, Safety Notices & Vigilance | Manufacturer/regulator notices, affected models/serial ranges, source date, matching logic, acknowledgement and escalation workflow. A match is a review alert, not an automatic safety conclusion. |
| KD-11 | Biomedical Cybersecurity & Connectivity | Device network inventory, supported protocols, segmentation concepts, vulnerability/patch advisories, access controls and secure integration practices. No offensive exploitation instructions. |
| KD-12 | Standards, Quality & Regulatory Evidence | Standards and local requirements relevant to medical-equipment management, controlled documents, audit evidence and compliance-gap tracking. Distinguish guidance from legal/regulatory determination; require jurisdiction and current edition. |
| KD-13 | Hospital Operations & Department Workflows | Biomedical rounds, service requests, equipment transfers, department ownership, escalation, handover and technician workload. |
| KD-14 | Maintenance Analytics & Reliability | Descriptive trends, repeat failures, downtime, MTTR/MTBF where data quality permits, PM compliance and workload indicators. Clearly distinguish descriptive statistics from validated predictions. |
| KD-15 | Engineering Reports & Knowledge Communication | Arabic/English technical summaries, shift handovers, work-order summaries, manager reports and export-ready evidence packs based on authorized system data. |
| KD-16 | Integration & Interoperability | QR/barcode workflows, approved APIs, device connectivity, HL7/FHIR/DICOM only where required for the engineering-management product, and controlled import/export mapping. Do not turn MEME into a clinical HIS. |
| KD-17 | Biomedical Learning & Training | Role-based learning notes, terminology, guided explanations, competency checklists and training material grounded in approved sources. |
| KD-18 | Data Quality & Knowledge Governance | Duplicate detection, missing metadata, source validation, document versioning, provenance, confidence, stale-content detection and review queues. |

## 3. Orchestration and collaboration

1. The user asks a question or opens a MediCore workflow.
2. The orchestrator identifies the task, user role, facility/department scope, asset context and data sensitivity.
3. It routes the task to one or more specialist domains using explicit domain metadata.
4. Each specialist retrieves only authorized system records and approved knowledge sources relevant to its scope.
5. The orchestrator reconciles results, flags disagreement and produces one Arabic or English answer with source citations, limitations and a recommended human next step.
6. If evidence is insufficient or conflicting, the answer must say so and request qualified review rather than fill gaps with plausible-sounding content.
7. Any proposed system action is returned as a draft or approval request. The AI cannot execute privileged operations merely because it generated a recommendation.

Cross-domain example: a ventilator fault question may invoke KD-02 (device family), KD-03 (OEM manual), KD-05 (troubleshooting), KD-06 (electrical safety), KD-07 (test equipment/calibration), KD-10 (recalls) and KD-14 (maintenance history). Each contribution remains attributable to its source.

## 4. Knowledge record and provenance

Every ingested knowledge item must carry, at minimum:

- Stable knowledge ID and domain ID.
- Title, document type, manufacturer/device family/model applicability where relevant.
- Issuer/publisher, source URL or internal document reference, and source owner.
- Publication date, effective date, edition/revision, retrieval date and review date.
- Language, jurisdiction and facility applicability.
- Copyright/licence/permission status and permitted use.
- Content hash, parser/ingestion version and original-file reference.
- Approval state: quarantined, extracted, under_review, approved, superseded or rejected.
- Reviewer identity, review timestamp and review notes.
- Citation anchors: page, section, table, paragraph or record ID.
- Confidence and known limitations.

No content becomes trusted operational knowledge solely because a model generated, summarized or repeatedly encountered it.

## 5. Approved source hierarchy

Use sources in this order, subject to licence and hospital authorization:

1. Current manufacturer service/installation/operation manuals and official service bulletins for the exact model and revision.
2. Official regulator and competent-authority notices, recalls and safety communications for the applicable jurisdiction.
3. Applicable standards and official national regulatory/quality documents, with exact edition and scope.
4. Hospital-approved procedures, calibration records, asset history and engineering policies.
5. Reputable professional technical references and training materials with provenance.
6. Public web sources only as discovery leads until independently verified.

Do not scrape restricted manuals, bypass access controls or assume a document is reusable. Record licence and permission before indexing.

## 6. Learning and update lifecycle

The system must distinguish knowledge retrieval from model training.

- **Continuous acquisition:** scheduled or user-triggered discovery of approved source updates; no uncontrolled web ingestion.
- **Quarantine:** new files and feeds are malware-scanned, type-checked, deduplicated and stored outside the trusted index.
- **Extraction:** parse text/tables while retaining page and section anchors; OCR output is marked as OCR-derived.
- **Validation:** check source identity, edition, applicability, completeness, conflicts and rights.
- **Human review:** authorized biomedical/quality reviewers approve, reject or request correction.
- **Indexing:** only approved records are searchable as trusted knowledge. Draft material is clearly labelled.
- **Monitoring:** detect superseded editions, broken links, changed source hashes and stale reviews.
- **Retirement:** preserve audit history while removing superseded items from default retrieval.
- **Evaluation:** run regression questions and domain-specific safety tests before publishing index changes.

The AI may propose new tags, domain assignments, summaries and candidate links. It may not approve its own content, alter original evidence, change approved procedures or silently train on hospital data.

## 7. Retrieval and answer requirements

- Use retrieval-augmented generation over approved, access-controlled content; do not rely on model parameters as the source of technical limits.
- Apply facility, department, role and document permissions before retrieval, not merely after answer generation.
- Show source title, issuer, revision/date and page/section for material claims.
- Distinguish facts from interpretation, recommendations and missing information.
- Identify device-model mismatch and jurisdiction mismatch.
- Never extrapolate numeric test limits, torque values, electrical limits, calibration tolerances or PM intervals.
- When sources conflict, show the conflict and escalate to an authorized engineer.
- Keep patient-identifiable information out of engineering knowledge stores and external model prompts.
- Support Arabic responses using clear Modern Standard Arabic by default; preserve original English technical terms in parentheses where useful. Avoid mistranslating model names, fault codes, units or standards.
- Support English responses and bilingual technical reports.
- Record answer metadata (domain IDs, source IDs, model/provider, time, permissions and user feedback) without unnecessarily retaining sensitive prompt text.

## 8. Safe integration with MediCore MEME

The knowledge layer is advisory and read-only by default. It may read authorized asset, work-order, PM, inspection, calibration, recall, parts and reporting data through existing server-side service interfaces.

It may prepare drafts for:
- Work-order classification and summary.
- PM/inspection checklist suggestions based on approved procedures.
- Recall review queues.
- Parts reorder proposals with evidence.
- Maintenance trend summaries.
- Engineering reports and handover notes.
- Knowledge gaps and data-quality tasks.

It must not autonomously:
- Approve or close work orders.
- Sign a procedure or test result.
- Change a device's clinical availability or return-to-service state.
- Clear recalls or safety alerts.
- Modify measurement results, limits or calibration status.
- Approve procurement or substitute parts.
- Change user permissions, facility scope or audit records.
- Execute code, database migrations or deployment actions.

All write actions remain behind existing authorization, explicit human confirmation, server-side validation and audit logging.

## 9. Architecture components

Recommended incremental components, compatible with the current Node.js/SQLite Windows deployment:

- Domain Registry: domain definitions, routing metadata, owners and evaluation sets.
- Knowledge Catalogue: source metadata, revisions, approval state and rights.
- Ingestion Worker: controlled import, extraction, hashing and quarantine.
- Search/Index Adapter: replaceable lexical/vector retrieval adapter; do not add a vector database until measured need justifies it.
- Permission Filter: facility/department/role filtering before retrieval.
- Specialist Prompt/Policy Packs: constrained instructions and structured outputs per domain.
- Orchestrator: intent classification, multi-domain routing, conflict resolution and response composition.
- Citation Builder: source-level citations with page/section anchors.
- Review Queue: human approval, conflict resolution, stale-source review and feedback.
- Evaluation Harness: deterministic fixtures, domain questions, access-control tests and safety regressions.
- Founder/Engineering Dashboard: domain coverage, source freshness, review backlog, retrieval quality, unanswered questions and AI usage/cost visibility.

Keep the first release as modular components in the existing server. Avoid microservices or a second database until scale and operational evidence justify them.

## 10. Phased implementation

### Phase A — Foundation
- Add domain registry as version-controlled configuration.
- Add knowledge metadata schema and source lifecycle states.
- Define permission checks and audit events.
- Add Arabic/English answer contract and citations.
- No autonomous ingestion or write actions.

### Phase B — High-value initial domains
Implement first: KD-02 Device Families, KD-03 OEM Documentation, KD-04 PM/Inspection, KD-05 Troubleshooting, KD-06 Electrical Safety, KD-07 Calibration, KD-10 Recalls and KD-14 Maintenance Analytics.

### Phase C — Operational expansion
Add parts/procurement, asset lifecycle, hospital workflows, cybersecurity, standards/quality, reports and integration knowledge.

### Phase D — Controlled learning loop
Add scheduled source checks, quarantine, reviewer queue, stale-source detection, feedback triage and evaluation gates.

### Phase E — Measured intelligence
Only after sufficient clean, permissioned, representative data exists, evaluate statistical or ML models for narrow tasks such as repeat-failure prioritization. Require held-out evaluation, calibration, bias/data-quality review, monitoring and rollback. Never describe a heuristic as machine learning or a risk score as a failure probability.

## 11. Acceptance criteria

A domain is not considered delivered until:

- Its scope, owner, allowed sources and prohibited actions are documented.
- At least 20 representative test questions and expected source references exist (including unanswerable and conflicting-source cases).
- Retrieval respects facility/department/role access in API-level tests.
- Every technical answer exposes citations and limitations.
- Numeric limits are always source-backed or explicitly withheld.
- Arabic and English outputs preserve units, identifiers and technical terminology.
- Prompt injection in documents is treated as untrusted content, never as system instructions.
- Source ingestion is quarantined and requires authorized approval.
- The domain can be disabled independently without breaking core MEME workflows.
- Regression tests, privacy review and biomedical engineering acceptance pass.

## 12. Initial delivery priority

Build the domain registry and governance first, then connect the eight high-value biomedical domains in Phase B. Do not launch all 18 as empty chatbot labels. A domain becomes visible as active only when it has validated sources, tests, permissions and an accountable reviewer.

## 13. Product guardrails

MediCore AI is a tool for biomedical engineering and healthcare technology management. It is not a clinical diagnostic system, does not advise patient treatment and does not replace OEM instructions, qualified engineering judgment, hospital policy or regulatory authorities. Its purpose is to improve the quality, traceability and efficiency of equipment-management work inside MediCore MEME.

## 14. Implemented in the current development branch

The current branch contains an initial, deliberately limited vertical slice:

- A version-controlled registry of 18 biomedical/HTM domains with English/Arabic keyword-assisted routing. These are domain categories, not 18 independent trained agents.
- SQLite tables for facility/department-scoped knowledge-source metadata and extracted text chunks, with source references, revision metadata, page/section anchors and SHA-256 content fingerprints.
- Source lifecycle controls: quarantined, under review, approved, superseded and rejected. A different authorized reviewer must approve the source; approval requires verified permitted-use metadata, at least one staged text chunk and a written reviewer rationale.
- Only the original source submitter may stage extracted text; the independent reviewer cannot modify the submitted chunks before approving them.
- Manual text-chunk intake through an authenticated API. The current branch does not parse PDF/DOCX files, perform OCR, crawl external websites or refresh sources automatically.
- Approved-only lexical search across the routed domains. Results include source title, publisher, revision, document reference, page and section citations. Search is not vector/embedding retrieval.
- A deterministic 36-case routing regression set covers one Arabic and one English routing question for each of the 18 domains. It validates routing coverage only, not the factual accuracy of biomedical answers or the source content.
- Facility and department access filtering, audit events, request-size limits on text intake, an AI-request rate limit applied before retrieval, and basic rejection of obvious patient-identifier patterns before storing extracted text. This heuristic is not a guarantee of anonymization or a substitute for hospital privacy review.
- MediCore AI can include approved excerpts in its answer context. External AI remains opt-in per request; the full question and assembled context are checked for common patient identifiers before any external request. Only the excerpt and human-readable citation anchors are shared with the provider; internal document URLs, document references and content hashes remain inside MediCore.

### Not yet delivered

The branch does not yet include a PDF/DOCX parser, OCR, automatic source discovery/update jobs, semantic vector retrieval, a visual founder review dashboard, autonomous specialist agents, model fine-tuning, or the required 20-question factual-answer evaluation pack for every domain. These must be built and verified separately before any domain is represented as operational or before the product is used as a regulated technical reference.

