# MediCore AI Architecture and Repository Audit

## Verified baseline

- The application is Node.js on a built-in `node:http` server with SQLite through `node:sqlite`.
- Libre CMMS remains the source of truth for equipment, work orders, inventory, PM schedules, rounds, recalls and audit history.
- The Windows-only deployment and release scripts are under `scripts/`, `.github/workflows/`, and `docs/INSTALL.md`.
- Facility and department isolation is implemented by server-side scope helpers and generic CRUD validation.
- The existing MediCore AI assistant is server-driven and uses a provider-independent manager for Ollama, Gemini and OpenAI.
- Local and deterministic fallback guidance is available; external providers require explicit per-request consent.
- Existing tests run with `node --test`; no runtime dependency is required for the governance implementation.

## Highest-priority gaps

1. A persistent Founder identity and protected claim/recovery process are required.
2. AI operating modes, Founder Away state, permission policies and handover reports need persistent server-side records.
3. AI task queue and action history must be separated from ordinary application audit text.
4. Operations monitoring and the restricted development worker remain staged work.
5. The first implementation must not permit AI writes to CMMS records, approvals, safety records or production deployment.

## Stage 1 audit result

Repository, routes, database migrations, authentication, role enforcement, AI provider code, tests and Windows CI were inspected. The existing application is retained; no architecture replacement or Linux deployment requirement was introduced.

Verified defects or release gates remain: live provider credentials, physical Windows/Ollama validation, real printer acceptance, hospital authorization review and controlled deployment validation require environment or human approval.
