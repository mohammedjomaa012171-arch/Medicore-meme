# MediCore CMMS AI — Offline engineering guidance and optional external AI

MediCore provides a local evidence-based engineering guidance mode by default. A generative AI provider is optional and is never called unless the staff member explicitly opts in for that individual request.

## Modes

### Built-in offline guidance (default)

- Includes a versioned bilingual device-knowledge baseline with detailed guidance for common device families and reference-only coverage for the existing device catalogue.
- When the question is Arabic, the optional generative assistant is instructed to use clear professional Modern Standard Arabic, explain technical abbreviations and separate recorded evidence from general reference information.
- The current knowledge release and device catalogue coverage are exposed by the AI status endpoint.

- Runs inside the MediCore Windows server process.
- Requires no API key, external provider account, additional npm package or internet access.
- Summarizes the selected equipment's structured engineering-review evidence and recorded maintenance indicators.
- Produces safe, fixed-rule checklists for common topics such as alarms, power/battery, calibration, preventive maintenance and cybersecurity.
- Does not send the question or equipment context outside the hospital server.

This is a deterministic rules-and-evidence feature, **not a local generative language model**. It does not read OEM manuals, diagnose a fault, calculate a failure probability, validate acceptance limits or determine fitness for clinical use.

### Optional external generative AI

To enable the external option, configure a provider key in the Windows server process environment:

```powershell
$env:MEDICORE_AI_API_KEY = "YOUR_PROVIDER_API_KEY"
$env:MEDICORE_AI_MODEL = "gpt-4.1-mini"
npm start
```

For a Windows service, set the variables in the service account's environment and restart the service. Do not put keys in `config/libre.config.json`, source files, browser code, screenshots, issue reports, GitHub commits or the application database. The server also recognizes `OPENAI_API_KEY`. The default model is `gpt-4.1-mini`.

The integration uses the OpenAI Chat Completions HTTPS API and Node.js built-in HTTPS support. Provider usage may incur charges under the API account. MediCore does not represent this option as free or offline.

The external option is selected through a separate checkbox for each request. When the box is not selected, MediCore uses its built-in offline mode even when an external API key is configured.

## Data handling and privacy

The offline mode stays on the MediCore server. The external option sends the staff question and a minimized, structured equipment/maintenance context only after explicit per-request consent.

The external context includes:
- Equipment category, manufacturer, model, criticality and registered service status.
- Fixed engineering-review rule codes and labels, numeric priority and static recommended actions.
- Structured preventive-maintenance counts/dates, recall count, open work-order status/priority, inspection status/date, calibration due date and cybersecurity flags.
- Limited work-order history counts and the latest completed work-order type/date.
- Structured maintenance-trend counts and rule codes.

The context deliberately excludes:
- Asset tags, serial numbers and free-text equipment descriptions.
- Free-text inspection findings, work-order problem/repair notes and free-text evidence details.
- Facility and department names, staff identity, work-order identifiers and patient records.

The staff-entered question is transmitted as entered only in external mode. The server blocks common obvious identifiers (for example MRN/medical-record labels, patient-name fields, email addresses and long numeric identifiers), but pattern checks cannot identify every person's name or sensitive detail. **Staff must never enter patient names, medical record numbers, clinical notes, contact information or other patient-identifiable information.** Review the hospital's privacy, security and procurement requirements before enabling the external provider.

API keys remain server-side. The question and generated answer are not written to the audit log; the audit event stores the asset reference, model/mode and evidence codes only.

## Safety boundaries

- All output is advisory and must be checked by qualified biomedical engineering staff.
- The assistant cannot diagnose patients, certify equipment safety, declare regulatory compliance or authorize return to clinical service.
- It cannot sign work, change asset status, create or close work orders, change stock, approve procedures or modify PM schedules.
- Do not use an AI response as a substitute for OEM instructions, approved procedures, calibration requirements or local acceptance criteria.
- Never bypass alarms, protective circuits or interlocks.
- The deterministic Engineering Review remains the traceable source of rule-based findings. Historical counts are descriptive, not validated predictions.

## Limits

- Questions are limited to 1,500 characters.
- Requests are limited to 10 per user per 15 minutes.
- External provider requests have a 30-second timeout and a 1 MiB response limit.
- Only administrator, supervisor and technician roles can use the assistant.
- Each request writes a metadata-only audit event.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/medicore/ai/status` | Reports that offline guidance is enabled and whether an external provider key is configured. |
| POST | `/api/medicore/ai/ask` | Body: `{ "asset_id": 123, "question": "...", "external_ai_consent": false }`. A false/missing consent value always selects offline mode. External inference occurs only when consent is exactly `true` and a server key is configured. |

All requests use the existing authenticated session and CSRF protection.

## Safe learning boundary

The current knowledge pack is curated reference retrieval, not autonomous model training. External sources and uploaded manuals must enter a pending-review workflow with source metadata, device/model applicability, revision history and human engineering approval before they become trusted knowledge. MediCore must not silently learn from arbitrary web pages or user prompts. See [MEDICORE_AI_EVOLUTION.md](MEDICORE_AI_EVOLUTION.md) for the learning lifecycle, founder-network architecture and autonomy boundaries.
