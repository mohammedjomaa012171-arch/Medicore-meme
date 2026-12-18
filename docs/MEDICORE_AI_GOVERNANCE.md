# MediCore AI Governance

## Human authority and enforcement

1. Founder / Owner — ultimate human owner for the installation.
2. Server-enforced authorization and Founder-approved policy — the technical enforcement boundary.
3. Human system administrators.
4. Supervisors.
5. Technicians and Engineers.
6. Requesters and Viewers.

MediCore AI is not a rung in the human authority hierarchy. It is a constrained service actor below human authority; it cannot grant itself permissions, override server policy, or overrule a human administrator.

The Founder must be an explicit persistent database identity. First-run setup creates only an administrator and does not automatically assign Founder authority.

## Founder claim

Existing installations require all of the following:

1. A global administrator session.
2. A valid `MEDICORE_FOUNDER_CLAIM_TOKEN` Windows environment value of at least 32 characters.
3. The user's current password.

The claim is one-time. The claim credential is server-only and is never returned to the browser or written to the database. The audit log records the claim action and identity.

## Sensitive operations

Founder control changes require a recent password re-authentication (15 minutes). Ordinary administrators cannot claim or transfer Founder authority. The API rejects all unauthorized control operations independently of UI behavior.

## AI boundaries

The default Assistant mode permits governed answers, drafts, reads and provider connectivity checks. Supervised mode permits preparation, recommendations and reports but requires human approval for sensitive actions. Founder Away records an explicit delegation state; it does not start a worker by itself.

**Autonomous execution is currently unavailable and the API rejects attempts to enable `founder_autonomous`.** The task queue and handover tables are only storage foundations; a verified worker, scoped tools, approval gates, cancellation, tamper-evident audit and rollback/recovery path have not yet been implemented or tested. The allowlist is restricted to monitoring, drafting, testing, documentation and reporting; arbitrary actions are rejected.

MediCore AI can never approve calibration or safety results, sign engineering records, clear recalls, change clinical return-to-service status or merge/deploy code.
