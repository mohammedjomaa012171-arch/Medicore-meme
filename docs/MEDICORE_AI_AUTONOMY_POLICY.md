# MediCore AI Autonomy Policy

## Founder Away

Founder Away is an explicit persisted state. Activating it records the activation time and approved permission profile. It does not infer absence from inactivity.

Take Back Control immediately changes the system to Assistant mode, pauses the AI and requires a Founder handover report. Autonomous tasks remain suspended unless individually authorized again.

## Permitted autonomous classes

Only a Founder-approved allowlist can enable monitoring, draft preparation, test execution, documentation updates, branch preparation or report generation. Write-capable software tasks must use a restricted worker and still require human review and pull request approval.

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
