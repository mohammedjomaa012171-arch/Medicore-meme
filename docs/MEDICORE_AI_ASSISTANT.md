# MediCore CMMS AI — Optional AI Engineering Assistant

The assistant is an optional external AI integration for qualified biomedical engineering staff. It supplements the deterministic engineering review; it does not replace it.

## Configuration on Windows

The assistant is disabled by default. Configure an API key on the Windows machine that runs MediCore:

```powershell
$env:MEDICORE_AI_API_KEY = "YOUR_PROVIDER_API_KEY"
$env:MEDICORE_AI_MODEL = "gpt-4.1-mini"
npm start
```

For a Windows service, set these variables in the service account's environment and restart the service. Do not put API keys in `config/libre.config.json`, source files, browser code, screenshots, GitHub commits or the application database. The server also recognizes `OPENAI_API_KEY` for environments that already use that standard variable. `MEDICORE_AI_MODEL` is optional; the default is `gpt-4.1-mini`.

The integration uses the OpenAI Chat Completions HTTPS API and Node.js built-in HTTPS support. No additional npm package is required. Provider usage may incur charges under the API account; it is not represented as a free or offline AI model. MediCore continues to work without a configured provider.

## What leaves the hospital server

Before sending, the user must actively approve an explicit consent checkbox confirming that the equipment context and question will be shared with the configured external AI provider and that the question contains no patient-identifiable information. Without this approval, the browser does not submit the request.

When a biomedical staff member explicitly submits a question, MediCore sends:
- Structured equipment category, manufacturer, model, criticality and registered service status.
- Engineering review priority, evidence codes/findings and advisory recommendations.
- Structured preventive-maintenance, recall, inspection status, calibration and cybersecurity evidence.
- A privacy-minimized work-order history summary: total and completed counts, plus the type and completion date of the latest completed work order. Work-order numbers, identifiers, requester details and free-text problem/repair notes are excluded.
- Descriptive maintenance-trend indicators derived from completed corrective work orders: counts in two consecutive 90-day periods, and the most repeated recorded failure code over 365 days. No free-text repair notes or work-order identifiers are sent. These indicators describe recorded history; they do not calculate failure probability or predict a failure date.
- The staff member's engineering question.

The integration intentionally omits asset tags, serial numbers, free-text equipment descriptions, free-text inspection findings, facility and department names, user identity, work-order identifiers, free-text work-order problem/repair notes and patient records. The staff-entered question is transmitted as submitted, so staff must not include patient-identifiable information. Staff must not enter patient names, medical record numbers, clinical notes or other patient-identifiable information in the question.

Review the organization's privacy, security and procurement requirements before enabling any external AI provider. The administrator is responsible for API credentials, provider billing, network access and approval to transmit this limited equipment context.

## Workflow entry points

Biomedical staff can open the assistant directly from an equipment card in Daily Biomedical Rounds, Engineering Review or PM Planner. The equipment is preselected and the question is prefilled for that workflow; staff can edit it before sending. PM Planner exposes the entry point to biomedical staff for both scheduled PM rows and assets without a PM schedule. The assistant still obtains its context from the structured engineering-review API. Free-text round findings are not added to the provider context, and every external request requires a fresh consent confirmation.

## Safety boundaries

- AI output is advisory and must be verified by qualified biomedical engineering staff.
- It cannot diagnose patients, certify equipment safety, declare regulatory compliance or authorize return to clinical service.
- It cannot change asset status, create or close work orders, change stock, or modify maintenance schedules.
- The deterministic engineering review remains the traceable source of recorded rule evidence.
- Maintenance-trend indicators are descriptive only. They must not be presented as a validated predictive-maintenance model, failure probability, remaining useful life or a maintenance interval recommendation.
- Each request is limited to 1,500 question characters, 10 requests per user per 15 minutes, a 30-second provider timeout and a 1 MiB provider response.
- Only administrator, supervisor and technician roles can access the assistant.
- Provider credentials remain server-side and are never returned by the status endpoint.
- AI usage writes a metadata-only event to the existing audit log (asset reference, model and evidence codes). The submitted question and generated answer are not written to the audit log.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/medicore/ai/status` | Returns whether the optional provider is configured and the selected model. |
| POST | `/api/medicore/ai/ask` | Body: `{ "asset_id": 123, "question": "...", "external_ai_consent": true }`; the server rejects requests without explicit per-request consent and returns advisory text, evidence codes and a mandatory disclaimer. |

All requests use the existing authenticated session and CSRF protection.


## Device-model failure patterns

Engineering Review groups completed corrective work orders from the last 365 days by recorded category, manufacturer, model and structured failure code. It displays historical counts only, not failure rates or predictions. Fleet size, utilization, age and reporting completeness are not normalized.
