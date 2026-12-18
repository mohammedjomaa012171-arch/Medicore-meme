# MediCore Founder Command Center

## Purpose

The Founder Command Center provides the verified installation Founder with an installation-wide operational overview across registered facilities. It is not a replacement for each hospital's local CMMS workspace.

## Implemented in this phase

- Founder-only API authorization checks the persistent Founder identity and global installation scope on the server.
- Cross-facility counts for facilities, departments, registered assets, operational/unavailable assets, open/overdue work orders, overdue PM schedules and recent biomedical rounds.
- Facility-level aggregate comparison without staff or patient details.
- Equipment-register completeness indicators for missing model, owning department and criticality, plus a separate missing-serial count.
- MediCore AI governance status.
- Download of a JSON aggregate snapshot generated in the browser.
- The API response explicitly excludes patient records, staff names, usernames, contact details, serial numbers, free-text notes and individual work-order details.
- External sharing is explicitly disabled.

## Data ownership and sharing principles

Each hospital remains the source owner and responsible steward of its operational records. Founder visibility is a platform-administration capability; it is not blanket permission to disclose hospital records to ministries, NGOs, vendors or other third parties.

Before enabling external data exchange, define and approve:
1. Legal basis, data controller/steward, purpose and data-sharing agreement for each recipient.
2. Minimum dataset and aggregation thresholds appropriate to the recipient and purpose.
3. De-identification and re-identification risk review; remove patient data and personal identifiers by design.
4. Recipient identity, role-based access, time-limited authorization and per-export approval.
5. Export audit trail, dataset version, source facilities, time range, transformation rules and provenance.
6. Retention, revocation, correction, breach notification and deletion procedures.
7. Hospital-level opt-in / participation status and any applicable national health-information rules.

The current aggregate JSON is an administrative snapshot for review. It is not a nationally certified dataset, not a medical-device regulatory submission, and not proof of equipment safety or hospital compliance.

## MediCore AI data-preparation roadmap

1. **Data validation:** detect missing, malformed, conflicting and stale equipment-register fields; show source facility and evidence.
2. **Normalization:** map device types, manufacturers, models, ownership categories, criticality and maintenance/failure codes to a governed national terminology catalogue.
3. **Evidence-backed analysis:** calculate transparent indicators with denominators and time windows; distinguish counts, rates and predictions.
4. **Report drafting:** MediCore AI may prepare Arabic/English draft narratives and charts from the approved aggregate dataset, cite source periods and flag limitations. A human biomedical-engineering reviewer must approve each report.
5. **Controlled publication:** publish only the approved version to an explicitly authorized recipient, with a durable audit record and revocation path.

The current dashboard uses deterministic SQL aggregates. It does not claim that a generative AI report has already been produced. AI-generated analysis must not invent missing values, infer compliance, rank hospitals without validated denominators, or make clinical/equipment-safety decisions.

## Known limitations

- The current implementation aggregates one MediCore server installation. It is not yet a multi-tenant cloud federation across independently hosted hospital servers.
- Facility-level access and local data segregation still require the previously identified authorization review and parts-inventory isolation work.
- There is no external recipient portal, consent workflow, data-sharing agreement registry, scheduled publication or national terminology service yet.
- The completeness score is a limited engineering-register field-completeness measure only, not a quality, safety or regulatory score.
- Export is a local JSON snapshot. External transmission is not implemented.

## Acceptance checks

- Non-Founder and unclaimed administrators receive HTTP 403.
- Verified Founder can read the aggregate overview.
- The response contains no patient or staff identifiers, serial numbers or free-text record notes.
- External sharing remains disabled.
- Existing Windows Node.js tests, syntax checks and Windows release-package checks pass.
