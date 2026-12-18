# MediCore AI Copilot Instructions

- Preserve Libre CMMS and the Node.js/SQLite architecture.
- Preserve Windows-only deployment; do not add Linux deployment requirements.
- Preserve facility and department authorization on every server route.
- Do not identify an administrator as Founder automatically.
- Founder actions require server-side authorization and recent password re-authentication.
- Default AI operating state is Assistant mode and deny-by-default permissions.
- AI output is advisory unless a separately authorized human approval exists.
- Never allow AI to approve safety, calibration, recalls or return-to-service.
- Never merge or deploy automatically.
- Use dedicated feature branches and reviewable pull requests.
- Run `npm test` and relevant syntax/release checks for every change.
- Update implementation and governance documentation with verified results.
