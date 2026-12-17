# MediCore MEME repository instructions

This repository is exclusively the MediCore MEME medical-equipment management product and its embedded MediCore AI assistant.

- Preserve the existing Libre CMMS architecture and working capabilities. Inspect code before changing it.
- Do not import unrelated MediCore experiments or SCOPE, Skymed, biomo, or personal data.
- Keep the existing license, NOTICE, copyright and contributor requirements intact.
- Treat the CMMS database as the source of truth.
- Start AI integration read-only. Use an allowlisted server-side tool registry with strict schemas and server-enforced role/facility authorization.
- Never let the model execute raw SQL, shell commands, arbitrary filesystem/network operations or unrestricted server functions.
- Never allow AI to sign/approve tests, alter measurements or limits, clear recalls, return equipment to service, close/defer safety work, purchase parts, change roles or disable audit.
- Writes must be proposed and require explicit authorized human approval.
- Default to one isolated instance/database per hospital. No cross-customer AI memory, retrieval, cache, files or analytics.
- External AI provider transmission is disabled until explicitly approved and configured.
- AI is optional; the CMMS must work when AI is disabled or unavailable.
- Use synthetic data in tests and demos. Do not include patient-identifiable or production hospital data.
- Add tests for authorization, tenant isolation, audit behavior, prompt injection and regression.
- Support Arabic and English, including RTL.
- Update docs/MEDICORE_AI_HANDOFF.md after each session with changes, commits, tests and next step.
