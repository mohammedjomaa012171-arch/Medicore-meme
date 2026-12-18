# MediCore AI Governance

## Authority hierarchy

1. Founder / Owner
2. MediCore AI
3. System Administrators
4. Supervisors
5. Technicians and Engineers
6. Requesters and Viewers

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

The default Assistant mode permits answers, drafts and reads. Supervised mode permits preparation, recommendations and reports but requires human approval for sensitive actions. Founder-delegated autonomous mode is denied by default and becomes usable only after explicit Founder Away activation plus an approved action allowlist.

MediCore AI can never approve calibration or safety results, sign engineering records, clear recalls, change clinical return-to-service status or merge/deploy code.
