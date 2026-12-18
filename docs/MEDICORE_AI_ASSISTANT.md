# MediCore CMMS AI — Multi-Provider Engineering Intelligence

MediCore AI uses a server-side provider manager for Ollama (local), Google Gemini and OpenAI. Libre CMMS remains the source of truth for assets, work orders, inventory and maintenance schedules; AI is read-only and advisory. The default is Ollama. External providers are optional and require explicit consent on every equipment question and design request.

## Windows setup

1. Install Ollama for Windows from [ollama.com/download/windows](https://ollama.com/download/windows).
2. On the MediCore server, download the configured local models while internet access is available:

   ```powershell
   ollama pull qwen2.5:7b
   ollama pull nomic-embed-text
   ollama list
   ```

3. Keep the Ollama service running on the same Windows computer as MediCore. The MediCore Windows startup task automatically starts its separate loopback-only AI service.
4. Configure model names and the loopback ports in `config/libre.config.json` under `ai`, then restart MediCore.
5. In MediCore AI → **AI Settings**, select Ollama and test the connection. If the selected model is not installed or Ollama is stopped, the existing rules-based guidance remains available.

The first model download requires internet access; inference after installation runs locally and can operate offline. MediCore sends no prompts or CMMS context to Ollama cloud or other remote hosts. The Ollama URL is restricted to loopback addresses. The local AI service binds only to `127.0.0.1` and uses a random in-memory bearer token shared with the MediCore parent process. It is not opened in Windows Firewall.

Default settings:

| Setting | Default | Purpose |
|---|---|---|
| `ai.port` | `8091` | Private MediCore AI service port; loopback only |
| `ai.ollamaUrl` | `http://127.0.0.1:11434` | Local Ollama endpoint; remote hosts are rejected |
| `ai.model` | `qwen2.5:7b` | Local chat model |
| `ai.embeddingModel` | `nomic-embed-text` | Local embeddings model and readiness indicator |

`OLLAMA_BASE_URL` (or legacy `MEDICORE_OLLAMA_URL`), `MEDICORE_OLLAMA_MODEL` and `MEDICORE_OLLAMA_EMBED_MODEL` can override these settings for the Windows service process. `MEDICORE_AI_MODEL` can also select the local model. No npm dependency or paid AI account is required for local inference.

If Ollama is unavailable, the assistant falls back to the existing deterministic offline rules-and-evidence guidance. This fallback requires no model, API key or internet connection; it does not read OEM manuals and is not generative AI.

## Gemini and OpenAI provider configuration

Provider selection is available under **MediCore AI → AI Settings** for administrators. Provider and enabled preferences are stored in the existing SQLite `settings` table; optional Gemini/OpenAI model preferences are also non-secret settings. `MEDICORE_AI_PROVIDER` and `MEDICORE_AI_MODEL` in the Windows environment override UI-managed selection/model. Set `MEDICORE_AI_ENABLED=false` to force-disable AI. The server reads these API keys only from its process environment:

| Provider | Required environment variable | Default model |
|---|---|---|
| Google Gemini | `GEMINI_API_KEY` | `gemini-2.5-flash` |
| OpenAI | `MEDICORE_AI_API_KEY` or `OPENAI_API_KEY` | `gpt-4.1-mini` |
| Ollama | None | `qwen2.5:7b` |

Use the secure Windows environment-variable setup in [INSTALL.md](INSTALL.md). Credentials are never included in status/test responses, browser code, application audit records or the local AI child process. The admin-only **Test connection** operation checks the selected provider/model and sends no equipment, question, or conversation data. It requires external network access for Gemini/OpenAI. External calls send data only after per-request consent. With Ollama, requests remain restricted to loopback; a remote `OLLAMA_BASE_URL` is rejected.

## System Design Lead

The **MediCore AI Design Lead** is a separate workflow for turning a product need into a reviewable proposal. It does not change application files or the database. It must preserve the existing MediCore/Libre application and apply these fixed design constraints: Windows deployment, real backend/database integration, server-enforced roles and department scope, Arabic RTL and English, responsive mobile and desktop behavior, audit/data integrity, and human approval.

The user submits a design brief of up to 5,000 characters. Ollama sends it to the local service; Gemini/OpenAI can process it only when configured and explicitly consented to per request. Do not include patient-identifiable information, credentials or secrets. The response is expected to identify scope, workflow/UI, API and database changes, authorization, privacy/audit, migration/backup/rollback, bilingual/mobile behavior, tests, acceptance criteria, risks and phased delivery. These are requested response sections, not proof that the proposal is correct or implemented.

Only admin, supervisor and technician roles may request a design proposal. The server validates brief size, applies the existing per-user rate limit and records metadata only (model, provider and mode) in the audit log; it does not store the submitted brief or generated answer. Each proposal must be reviewed by a human system owner before implementation.

## Data handling and privacy

Local inference and retrieval stay on the hospital computer. Before using Gemini or OpenAI, the user must select that provider and actively approve an explicit consent checkbox for every request. Consent covers the current question/brief, authorized structured equipment context, and (for equipment questions) the displayed conversation history. Without that approval the server rejects the request. Provider connectivity tests transmit no CMMS data.

For local equipment assistance, MediCore sends to the local AI service:
- Structured equipment category, manufacturer, model, criticality and registered service status.
- Engineering review priority, evidence codes/findings and advisory recommendations.
- Structured preventive-maintenance, recall, inspection status, calibration and cybersecurity evidence.
- A privacy-minimized work-order history summary: total and completed counts, plus the type and completion date of the latest completed work order. Work-order numbers, identifiers, requester details and free-text problem/repair notes are excluded.
- Descriptive maintenance-trend indicators derived from completed corrective work orders: counts in two consecutive 90-day periods, and the most repeated recorded failure code over 365 days. No free-text repair notes or work-order identifiers are sent. These indicators describe recorded history; they do not calculate failure probability or predict a failure date.
- Up to five authorized local knowledge excerpts. Retrieval uses the current user's document permissions, the selected equipment/model, and a local BM25-style lexical ranker. It reads `Documents & Knowledge` article text and `.txt` / `.md` attachments; PDF and office-document text extraction is not yet implemented.
- The staff member's engineering question.

The assistant context omits asset tags, serial numbers, free-text equipment descriptions, free-text inspection findings, facility and department names, user identity, work-order identifiers, free-text work-order problem/repair notes and patient records. The staff-entered question and the retrieved local documents remain on the computer in local mode. If Ollama is unavailable, deterministic built-in rules summarize authorized structured evidence; this fallback does not call an AI provider.

Gemini/OpenAI send the staff question, prior conversation turns and the structured equipment/maintenance context only after per-request consent; they do not receive local RAG excerpts. The server rejects common explicit identifiers such as labeled patient names/MRNs, email addresses, telephone numbers and long numeric identifiers. This input check is not a complete de-identification system: staff must not enter patient information, and external AI must not be used for patient data. Review the organization's privacy, security and procurement requirements before configuring external credentials. Local mode does not require an external provider or paid account.

The staff-entered question is transmitted as entered only in external mode. The server blocks common obvious identifiers (for example MRN/medical-record labels, patient-name fields, email addresses and long numeric identifiers), but pattern checks cannot identify every person's name or sensitive detail. **Staff must never enter patient names, medical record numbers, clinical notes, contact information or other patient-identifiable information.** Review the hospital's privacy, security and procurement requirements before enabling the external provider.

API keys remain server-side. The question and generated answer are not written to the audit log; the audit event stores the asset reference, model/mode and evidence codes only.

## Safety and implementation boundaries

- AI output is advisory and must be verified by qualified biomedical engineering staff.
- It cannot diagnose patients, certify equipment safety, declare regulatory compliance or authorize return to clinical service.
- It cannot change asset status, create or close work orders, change stock, or modify maintenance schedules.
- The deterministic engineering review remains the traceable source of recorded rule evidence.
- Maintenance-trend indicators are descriptive only. They must not be presented as a validated predictive-maintenance model, failure probability, remaining useful life or a maintenance interval recommendation.
- Local requests are limited to 1,500 question characters, a five-minute inference timeout, 10 requests per user per 15 minutes and 1 MiB request payloads.
- System-design briefs are limited to 5,000 characters. Design proposals are not executed, saved as approved decisions or applied to source code.
- Only administrator, supervisor and technician roles can access the assistant.
- Local service credentials remain in memory and are never returned by the status endpoint. The AI service itself has no CMMS database credentials or write tools.
- AI usage writes a metadata-only event to the existing audit log (asset reference, model/provider, source document IDs and evidence codes). The submitted question and generated answer are not written to the audit log.
- Conversation history is retained only in the current browser page, can be cleared by the user, and is reset when equipment changes. It is not persisted by the server or included in audit records; if an external provider is selected, prior turns are transmitted only after the user explicitly consents again for that request.
- The separate ML failure-analysis pipeline, task-execution engine and project-management dashboard are not yet implemented. LLM output is not treated as a predictive model or execution approval.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/medicore/ai/status` | Returns active provider/model, configured provider availability and enabled state, without API keys. |
| POST | `/api/medicore/ai/test` | Admin-only provider connection test; sends no equipment or conversation content. |
| POST | `/api/medicore/ai/settings` | Admin-only save of provider, enabled state and optional Gemini/OpenAI model. Environment variables override UI settings. |
| POST | `/api/medicore/ai/ask` | Body: `{ "asset_id": 123, "question": "...", "provider": "ollama", "history": [] }`; uses the configured provider if omitted. Gemini/OpenAI require `{ "external_ai_consent": true }` on each request. Returns advisory text, authorized local citations, evidence codes and disclaimer. |
| POST | `/api/medicore/ai/design` | Body: `{ "brief": "...", "provider": "ollama" }`; returns a human-reviewable advisory system-design draft. Gemini/OpenAI require `external_ai_consent: true`. |

All requests use the existing authenticated session and CSRF protection. Only administrators can change AI settings or test a provider; only admin, supervisor and technician roles can use assistant/design requests. The local AI service is private to the application process and is not a user-facing API.


## Device-model failure patterns

Engineering Review groups completed corrective work orders from the last 365 days by recorded category, manufacturer, model and structured failure code. It displays historical counts only, not failure rates or predictions. Fleet size, utilization, age and reporting completeness are not normalized.
