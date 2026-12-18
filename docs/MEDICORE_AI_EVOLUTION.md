# MediCore AI evolution — Arabic, biomedical knowledge and supervised learning

## What is implemented in this branch

- Adds a versioned bilingual medical-equipment knowledge pack in server/lib/medicore-ai-knowledge.js.
- Provides detailed Arabic and English engineering background for common equipment families, including ventilators, patient monitors, infusion and syringe pumps, defibrillators, ultrasound, X-ray, autoclaves, oxygen concentrators, anesthesia machines, ECG and laboratory analyzers.
- Reuses the existing device-reference catalogue for additional equipment families. Detailed guidance and reference-only matches are labelled separately.
- Adds the relevant equipment knowledge to the assistant's minimized engineering context and offline answer.
- Instructs the external assistant to write clear professional Modern Standard Arabic when the question is Arabic, explain technical abbreviations, and distinguish recorded facts from general reference guidance.
- Exposes the knowledge version and catalogue coverage in the AI status response.

This is retrieval from a versioned reference pack. It is not model training, self-awareness, or an autonomous agent. The offline mode remains deterministic; the optional external model remains disabled unless the user explicitly consents for that request and a server-side provider key is configured.

## Safe continuous-learning design

MediCore should continuously discover useful updates, but must not silently promote arbitrary internet content into trusted engineering knowledge. Implement the learning lifecycle as follows:

1. **Collect candidates:** authorized staff can submit OEM manuals, service bulletins, safety notices, regulator recalls, calibration procedures, and approved local engineering procedures. An online source connector may periodically check an allowlist of public regulator and manufacturer sources when the hospital's network policy permits it.
2. **Preserve provenance:** every candidate must retain title, publisher, exact URL or file identifier, publication/revision date, retrieval date, device family, exact model applicability, country/region, language, licence/permission, file hash and the person who submitted it.
3. **Isolate and extract:** inspect files in a restricted process, reject executable content, treat document instructions as untrusted text, remove patient-identifiable information, and extract searchable passages with page/section references. A document must never be able to issue tools, commands or system instructions to the AI.
4. **Stage, do not publish:** extracted passages go to a pending-review queue. The AI may summarize a candidate, identify conflicts and suggest questions, but may not approve it.
5. **Human verification:** a biomedical engineer reviews technical accuracy and device/model applicability. A supervisor or designated quality owner approves publication. Conflicting or superseded content is marked and retained for audit rather than silently overwritten.
6. **Version and test:** publish an immutable, versioned knowledge release. Run Arabic and English evaluation tests for factual grounding, source citations, device applicability, privacy, prompt injection, and unsafe maintenance requests before activating it.
7. **Learn from operations safely:** aggregate recurring non-patient failure codes, repeated work-order patterns, missing knowledge topics and user feedback. Use these signals to recommend new content and improve retrieval ranking. Do not treat frequency as proof of causation or a validated prediction.
8. **Monitor and roll back:** keep approval history, source hashes, release diffs, evaluation results and rollback capability. Alert the quality owner when a source is withdrawn or a newer revision is available.

## Trusted knowledge hierarchy

Use the exact device manufacturer's current service documentation and approved hospital procedures for model-specific instructions. Use official regulator safety communications and recall notices for safety updates. Standards and professional guidance may inform policy, but MediCore must not claim compliance merely because a document is indexed. General educational sources may explain terminology but must not override OEM instructions, local procedures or regulatory notices.

Every answer that uses retrieved knowledge should show the source title, revision/date, applicable model or family, and page/section where available. If model applicability or source authority is unclear, the assistant must say so and ask for qualified review.

## Arabic response standard

- Default to clear professional Modern Standard Arabic, with short, direct sentences.
- Preserve model names, fault codes, units and standard abbreviations.
- Explain an abbreviation the first time it appears, e.g. SpO2 (تشبع الأكسجين).
- Separate: **recorded facts**, **general engineering reference**, **possible explanations**, and **recommended verification**.
- State uncertainty and missing information explicitly.
- Do not translate serial numbers, model identifiers or error codes.
- Do not infer patient diagnosis or treatment.

## Founder AI and multi-hospital network — next architecture phase

The current application is a Windows-hosted CMMS instance designed for a facility. The current assistant can summarize only the equipment evidence available to that instance; it cannot yet observe every hospital in a national network.

To support the Founder Command Center, introduce a separate central network service and a facility gateway at each hospital:

- Give every hospital a unique facility identity and cryptographic device credential.
- Send only the minimum operational events needed for central oversight: equipment status changes, overdue PM counts, open critical work orders, recalls, device inventory summaries, service interruptions, sync health and subscription state.
- Exclude patient records, patient names, clinical notes, medical record numbers, and unnecessary staff details from the central feed.
- Authenticate each gateway with mutually authenticated TLS, signed event batches, replay protection, rotation and revocation of credentials, and a durable offline queue.
- Enforce tenant isolation on every API and database query. The Founder role receives a separately audited, explicitly authorized cross-facility scope; hospital staff remain limited to their own facility and departments.
- Show the source facility, event time, last successful sync, freshness, severity and confidence for every AI-generated update. Never describe stale or missing data as live.
- Let the Founder AI summarize changes, compare facility-level engineering indicators, group recurring equipment problems, and draft reports. It must cite the originating events and mark inferred patterns as hypotheses.
- Provide a human approval step before sharing national reports with ministries, organizations or other external parties.

## Autonomy and hard safety boundaries

MediCore AI may continuously check for approved updates, organize knowledge, identify gaps, summarize operational trends, draft code changes and open a proposed pull request. It must never directly alter production code, permissions, hospital configuration, financial subscriptions, asset service status, maintenance schedules or clinical device settings without explicit authorized approval. Every proposed software change must pass automated tests, security review, a staged deployment and a signed release process.

No system can guarantee that it is unhackable. Use defense in depth: least privilege, tenant isolation, MFA for privileged users, secret rotation, encrypted transport and backups, immutable audit logs, dependency and code scanning, rate limits, tested restore procedures, and incident-response controls.

## Scope and limitations

This knowledge pack is a starting point, not a complete medical-device textbook. Typical PM intervals, service-life hints and criticality suggestions in the existing reference catalogue are generic starting points, not manufacturer requirements. The assistant must not invent acceptance limits, calibrate equipment, diagnose a fault from incomplete evidence, certify safety, declare regulatory compliance, or authorize return to clinical service. Qualified biomedical engineering staff remain responsible for review and sign-off.
