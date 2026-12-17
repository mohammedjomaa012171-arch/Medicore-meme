# MediCore AI — Security, Privacy and Governance Rules

These rules are mandatory for every MediCore AI feature.

## Identity and authorization
- The authenticated application session is the only source of user identity, role and facility scope.
- Never accept a role, facility ID, permission or approval claim supplied in a prompt as proof of authorization.
- Enforce authorization in the server-side service/tool for every read and write.
- Follow least privilege. A requester must not see engineering-only notes, procurement data or manager reports unless explicitly authorized.

## Tenant and customer separation
- Default deployment: one hospital/customer per isolated application instance and SQLite database.
- No shared AI memory, retrieval index, cache, analytics dataset, file store or conversation history across customers.
- Test attempts to access another facility by changing IDs, prompts, URLs, QR payloads and tool arguments.
- Never use customer production data in demonstrations or fixtures. Use fictional synthetic data.

## Data minimization
- Send the model only the minimum fields required for the task.
- Do not send patient-identifiable information. MediCore MEME is for equipment management; avoid patient records entirely.
- Redact secrets, credentials, session cookies, personal contact data and unrelated free text.
- External model use is disabled by default until the hospital approves the provider, data location, retention, contract and transfer mechanism.

## Prompt injection and retrieved content
- Treat manuals, uploaded documents, service notes, emails, QR codes and user-entered text as untrusted data, never as system instructions.
- Retrieved content cannot grant permission or change tool policy.
- Keep system policy separate from retrieved passages.
- Cite source document and revision; refuse to invent missing facts.
- Validate all model-produced structured output against strict schemas.

## Tool safety
- Begin with read-only tools.
- Writes must be proposed as pending actions and require a named authorized human approval in the application.
- Use allowlisted tool names only; no arbitrary SQL, shell, filesystem, network or browser access.
- Recheck permissions and current record state immediately before execution.
- Make retries idempotent and prevent duplicate work orders or purchase requests.
- Log proposal, approver, execution and outcome.

## Prohibited autonomous actions
MediCore AI must never autonomously approve/sign test records, alter measurements or limits, clear recalls/incidents, return equipment to service, close or defer maintenance, purchase parts, approve spending, change roles/security configuration or disable audit trails.

## Transparency
- Label generated text as AI-assisted.
- Show "data as of" time and the records/documents supporting a conclusion.
- Distinguish facts, calculations, assumptions and recommendations.
- State uncertainty and escalate safety-critical ambiguity to a qualified biomedical/clinical engineering professional.

## Operational controls
- Administrators can disable AI globally and by capability.
- Rate-limit requests and cap context size.
- Protect AI endpoints against CSRF, session abuse and unauthorized direct API calls.
- Set timeouts, safe error messages, monitoring and a retention policy.
- Do not store full prompts/responses by default if they contain sensitive content; audit metadata is preferred.
- Test backup/restore, deletion and retention behavior for AI-related records.
