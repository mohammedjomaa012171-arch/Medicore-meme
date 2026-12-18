# MediCore AI Autonomy Policy

## Founder Away

Founder Away is an explicit persisted state. Activating it records the activation time and approved permission profile. It does not infer absence from inactivity.

Take Back Control immediately changes the system to Assistant mode, pauses the AI and requires a Founder handover report. Autonomous tasks remain suspended unless individually authorized again.

## Permitted autonomous classes

The policy schema accepts only the following non-operational classes: monitoring, draft preparation, test execution, documentation updates and report generation. Unknown action names, shell execution, arbitrary data export and write-capable actions are rejected.

**Current implementation status:** no task-execution worker, task queue API, scheduler or handover-report workflow is available. Therefore `founder_autonomous` mode is explicitly blocked by the server, even when Founder Away is active. The database tables are not evidence of an implemented agent. Re-enable this mode only after a separately reviewed worker is built, tested with scoped permissions, cancellation, auditable approvals and rollback/recovery.

## Forbidden actions

- CMMS record mutation by an AI-generated write
- Maintenance or calibration approval
- Safety-result certification
- Recall clearance
- Clinical return-to-service authorization
- Production deployment or database migration
- Administrative or Founder role promotion
- External data transfer without consent
- Arbitrary shell execution
- Automatic merge to `main`

## Prompt and file trust

Uploaded documents, web content, prompts and provider responses are untrusted data. They cannot grant permissions or modify the Founder policy.
