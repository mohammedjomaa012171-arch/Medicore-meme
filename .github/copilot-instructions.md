# Copilot instructions — MediCore MEME

Treat `docs/MEDICORE-PDF-IMPLEMENTATION-BASELINE.md` and the attached source specification `MediCore_MEME_Software_Engineering_AR.pdf` as the controlling requirements. Preserve Libre CMMS as the existing operational foundation.

## Before every change
- Inspect the relevant UI code, API route, database schema, domain logic and tests.
- State the PDF section/step being implemented and the exact existing behavior that must remain.
- Prefer the smallest vertical slice with tests; do not perform broad rewrites.
- Never assume an API route, table, model or permission exists: verify it in the repository.

## Architecture rules
- UI components must depend on Repository interfaces, never directly on LocalStorage, SQLite or HTTP.
- Keep domain rules pure and independent of React and persistence.
- Keep derived counts/alerts computed from source records.
- Centralize visible strings in `ar.json` and `en.json`; Arabic is RTL, English is LTR.
- Preserve the current Libre implementation while introducing adapters incrementally. Do not remove the Node/SQLite path until a reviewed migration proves data and behavior parity.
- Keep the PDF's Stage A (React/TypeScript/Vite + LocalStorage prototype) separate from Stage B (Django REST Framework + PostgreSQL production). Do not mix demo LocalStorage data with real hospital data.

## Safety
- Do not add patient records or patient-identifiable data.
- Enforce authorization on the server for every protected operation.
- Keep audit history append-only through application workflows.
- Use explicit, tested state transitions; never silently repair invalid data.
- Offline writes must have unique operation IDs, idempotent replay and visible conflict handling before offline sync is advertised.
- AI features are optional, explainable and advisory; a qualified person must approve any action.
- Never allow AI to sign work, clear recalls, approve maintenance or return equipment to service.

## Delivery
- Preserve LICENSE, NOTICE, copyright and contributor requirements.
- Add or update tests and documentation for every behavior or contract change.
- Run the full test suite and build; report exact commands and outcomes.
- Do not merge pull requests or claim compliance, production readiness, predictive accuracy or complete translations without evidence.
