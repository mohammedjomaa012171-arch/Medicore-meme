# Libre REST API

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

All endpoints are JSON over HTTP(S) under `/api`. Authentication uses the session cookie set by
`POST /api/auth/login`. **Every non-GET request must include the header `X-Libre: 1`** (CSRF protection).
Permissions follow the signed-in user's role.

## Authentication
| Method | Path | Body |
|---|---|---|
| POST | `/api/auth/login` | `{ "username", "password" }` |
| POST | `/api/auth/logout` | |
| GET | `/api/auth/me` | |
| POST | `/api/auth/password` | `{ "current", "password" }` |

## Generic records
Entities: `facilities, departments, customers, models, assets, asset_moves, work_orders, wo_labor, wo_parts, pm_schedules, procedures, procedure_steps, test_runs, parts, part_transactions, purchase_orders, po_lines, vendors, contracts, service_requests, recalls, recall_assets, incidents, documents, users, teams, team_members, certifications, inventories, inventory_scans, utl_events`.
Field definitions: `GET /api/meta` or `server/schema.js`.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/e/{entity}` | Query: `q` (search), `view` (named filter), `f_{field}=value` (exact match, `null` for empty), `fin_{field}=a,b` (any of), `from_{field}` / `to_{field}` (range), and for asset-linked records `asset_facility`, `asset_department`, `asset_model`, `asset_category` (device type), `sort`, `dir`, `limit` (≤1000), `offset`, `format=csv` |
| GET | `/api/e/{entity}/{id}` | Returns `{ row, coverage? }`. Reference fields have display text in `row._labels`. |
| POST | `/api/e/{entity}` | Create |
| PUT | `/api/e/{entity}/{id}` | Partial update |
| DELETE | `/api/e/{entity}/{id}` | Refused if other records reference it |
| POST | `/api/import/{entity}` | Body: CSV text (supervisor) |

## Workflows
| Method | Path | Body |
|---|---|---|
| POST | `/api/wo/{id}/start` · `complete` · `supervisor_sign` · `reopen` · `cancel` · `followup` | `complete`: `{ work_performed, return_to_service, password }`. `supervisor_sign`: `{ password }`. `reopen`/`cancel`: `{ reason }`. `followup`: `{ problem, priority }`. |
| POST | `/api/wo/bulk` | `{ ids: [..] }` or `{ filter: {list query} }`, plus `changes: { assigned_to, team_id, priority, due_date, status }`, `clear_technician`, or `cancel_reason`. Returns `{ updated, skipped: [{ wo_number, reason }] }`. |
| GET | `/api/workload` | Open/overdue/urgent counts per technician and team queue sizes |
| POST | `/api/pm/generate` | Create due PM work orders now |
| POST | `/api/pm/bulk` | `{ model_id, procedure_id?, interval_months?, next_due?, program? }` |
| POST | `/api/pm/{id}/defer` | `{ until, reason }` (supervisor) |
| POST | `/api/procedures/{id}/approve` · `revise` · `retire` | |
| POST | `/api/runs` | `{ work_order_id, procedure_id, test_equipment_ids: [], override_cal? }` → `{ run, results }` |
| GET | `/api/runs/{id}` | |
| PUT | `/api/runs/{id}/results` | `{ results: [ { id or seq, value, as_found?, note? } ] }`. **Instrument integration point:** send measurements by step `seq`. |
| POST | `/api/runs/{id}/complete` | `{ password }` |
| POST | `/api/recalls/{id}/match` · `workorders` | |
| POST | `/api/requests/{id}/convert` | `{ asset_id?, assigned_to? }` |
| POST | `/api/parts/{id}/stock` | `{ type: Receive/Adjust/Return/Count, quantity, unit_cost?, note? }` |
| GET | `/api/po/{id}/approval` | → `{ limit, total, required, approved, voided, approved_total }` |
| POST | `/api/po/{id}/approve` | `{ password }` (supervisor or admin; electronic signature). Needed before ordering when the total is at or above the `po_approval_limit` setting. |
| POST | `/api/po/{id}/receive` | |

## PM Planner
| Method | Path | Body / query |
|---|---|---|
| GET | `/api/pm/forecast` | `?months=12&start=YYYY-MM` plus filters `facility_id, department_id, category, model_id, team_id, assigned_to, program` -> `{ months: [{ month, count, hours, completed, life_support, by_category }], average, balance_cv, peak, overdue, schedules }` |
| GET | `/api/pm/plan` | `?month=YYYY-MM` (PMs due in that month) or `?overdue=1`, plus filters, `q`, `offset`, `limit` |
| GET | `/api/pm/unscheduled` | active assets with no active PM schedule (filters, `q`) |
| POST | `/api/pm/reschedule` | `{ items: [{ schedule_id, from }] or filter, target_month, day_mode: spread/keep/date, date?, reason?, dry_run?, forecast? }` -> `{ moved, unchanged, later, skipped, after? }` |
| POST | `/api/pm/schedule-assets` | `{ asset_ids or filter, target_month, day_mode?, date?, interval_months?, program?, team_id?, assigned_to?, dry_run? }` |

## Device Lookup
| Method | Path | Body / query |
|---|---|---|
| GET | `/api/device-lookup` | `?model=&manufacturer=&refresh=1` → `{ local: [models], candidates: [{ manufacturer, model, common_name, category, risk_class, criticality, pm_interval_months, expected_life_years, fda_product_code, fda_device_name, regulation_number, medical_specialty, gmdn_term, udi_di, life_sustaining, equipment, confidence, warning, basis, links }], links, online, message }` |
| GET | `/api/device-lookup/recalls` | `?model=&manufacturer=` → FDA enforcement reports mentioning the model |
| POST | `/api/device-lookup/apply` | candidate fields (+ `model_id`, `overwrite`) → creates or fills an equipment model |
| POST | `/api/device-lookup/recall` | an FDA recall row (+ `model_id`) → creates a Libre recall |

## MediCore AI Assistant
| Method | Path | Body |
|---|---|---|
| GET | `/api/medicore/ai/status` | Returns the selected provider/model, configured provider availability, and AI enabled state. API keys are never returned. |
| POST | `/api/medicore/ai/test` | `{ provider: "ollama" \| "gemini" \| "openai" }`; admin-only connectivity check. Sends no CMMS data. |
| POST | `/api/medicore/ai/settings` | `{ provider, enabled, model? }`; admin-only. Saves non-secret preferences in SQLite. `MEDICORE_AI_PROVIDER` and `MEDICORE_AI_MODEL` environment variables override the UI. |
| POST | `/api/medicore/ai/ask` | `{ asset_id, question, provider?, history? }`; provider is `ollama`, `gemini` or `openai`, defaulting to the configured provider. External providers require `external_ai_consent: true` on every request. Returns advisory text, authorized source citations and evidence references. |
| POST | `/api/medicore/ai/design` | `{ brief, provider? }`; creates a human-reviewable system-design draft. Gemini/OpenAI requires `external_ai_consent: true`. |

Only admin, supervisor and technician roles may use the assistant. Only administrators may test providers or change AI settings. Gemini and OpenAI credentials remain in the Windows server environment; external requests require fresh consent, and provider health checks send no CMMS data. Ollama is loopback-only. Requests are rate-limited and cannot change operational records. See [MEDICORE_AI_ASSISTANT.md](MEDICORE_AI_ASSISTANT.md) for Windows setup and privacy details.

The system-design endpoint does not load or transmit equipment records. Its brief is limited to 5,000 characters, shares the existing per-user AI rate limit, and records only request metadata in the audit log. Its output is a draft and is never applied to source code, database schema or operational records.

## MediCore Daily Biomedical Rounds
Daily Biomedical Rounds is an equipment-condition inspection workflow, separate from Inventory Mode (physical asset verification). It snapshots active assets in the selected department and records inspection observations without silently changing the asset register's service status.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/medicore/rounds` | Recent rounds with inspection progress (admin, supervisor, technician) |
| POST | `/api/medicore/rounds` | `{ facility_id, department_id, round_date?, notes? }`; creates/resumes the day's department round |
| GET | `/api/medicore/rounds/{id}` | Round details and equipment inspection items |
| PUT | `/api/medicore/rounds/{id}/items/{itemId}` | `{ status, findings?, action_required? }`; status: Pending, Operational, Needs Attention, Out of Service, Not Available |
| POST | `/api/medicore/rounds/{id}/complete` | `{ notes? }`; refused while any equipment item remains Pending |

Only admin, supervisor and technician roles can use this workflow. Non-operational findings require a written description. Every round and inspection update is recorded in the existing audit log. Results of Needs Attention, Out of Service, or any item marked for follow-up generate a deduplicated in-app notification for active administrators and supervisors, linking to Biomedical Alerts. An inspection result is an observation; it does not automatically alter the equipment's service status or close/create a work order.

## MediCore Biomedical Alerts
| Method | Path | Notes |
|---|---|---|
| GET | `/api/medicore/alerts` | Current actionable findings from the latest biomedical inspection evidence (admin, supervisor, technician). Includes asset and department details, inspection evidence, a matching open work order when present, and advisory engineering guidance. |

Alerts are derived from Daily Biomedical Rounds rather than stored as a second alert register. A later completed inspection supersedes an earlier observation for the same asset; simply starting an incomplete round does not clear an alert. The v1 recommendation rules are deterministic and transparent, not a connected generative-AI model. They are advisory only: they do not change asset status, create or close work orders, or authorize a return to clinical use.

## MediCore MEME Reports
| Method | Path | Notes |
|---|---|---|
| GET | `/api/medicore/reports/rounds?from=YYYY-MM-DD&to=YYYY-MM-DD` | Read-only round summaries by date, department and day (admin, supervisor, technician). Optional `facility_id` and `department_id` filters are supported. |

The report returns summary counts, department aggregates and daily activity. Invalid calendar dates, reversed date ranges and invalid numeric filters are rejected. Metrics describe recorded inspections only; they are not a certification of equipment safety, regulatory compliance or clinical availability.

## MediCore Biomedical Engineering Review
| Method | Path | Notes |
|---|---|---|
| GET | `/api/medicore/engineering-review` | Read-only equipment prioritization from existing asset, PM, work-order, recall, calibration, cybersecurity and latest completed-round records. Optional `facility_id` and `department_id` filters are supported. |

The response includes a rule version, evidence codes, point contributions, review-priority band and suggested engineering actions. This v1 is a transparent deterministic rules engine, not a trained predictive model or connected external AI service. Points rank review attention only; they are not a probability, clinical risk certification or device-safety decision. The endpoint never changes asset status, creates or closes work orders, changes inventory, or authorizes return to service. A qualified human reviewer remains responsible for every action.

### Engineering decision history
| Method | Path | Body / query |
|---|---|---|
| POST | `/api/medicore/engineering-review/decisions` | `{ asset_id, decision, notes, work_order_id? }`; decision is Action Planned, Deferred, Not Applicable, Escalated or More Information Required. Notes are required. An optional work order must belong to the selected asset. |
| GET | `/api/medicore/engineering-review/decisions?asset_id=&limit=` | Read-only decision history (limit 1–500; optional asset filter). Returns the reviewer, rationale, optional linked work order and an immutable snapshot of the rule evidence used at decision time. |

Decision capture records human judgement only. It does not create or update work orders, alter asset service status, change inventory or approve equipment for clinical use.

## Inventory Mode & Unable To Locate
| Method | Path | Body |
|---|---|---|
| POST | `/api/inventories` | `{ facility_id, department_id }` → `{ id, resumed }` |
| GET | `/api/inventories/{id}/session` | expected assets with flags, and scans |
| POST | `/api/inventories/{id}/scan` | `{ code, room? }` → `{ scan (flag_level, flags), asset, notFound, duplicate }` |
| POST | `/api/inventories/{id}/scans/{scanId}/link` | `{ asset_id }` after adding an unknown asset |
| DELETE | `/api/inventories/{id}/scans/{scanId}` | remove a mistaken scan |
| POST | `/api/inventories/{id}/complete` | `{ utl_asset_ids: [] }` |
| POST | `/api/inventories/{id}/cancel` | |
| GET | `/api/assets/{id}/flags` | current red/yellow flags |
| POST | `/api/assets/{id}/utl` · `located` | `{ notes }` |
| POST | `/api/wo/{id}/utl` · `located` | `{ notes }` |
| GET | `/api/utl/open` | `?facility_id&department_id&q` → open UTL rows with department manager |
| GET | `/api/utl/report.pdf` | `?utl_ids=1,2,3` (or facility_id / department_id) → PDF report |
| POST | `/api/utl/email/preview` | `{ utl_ids }` → one draft email per department `{ groups: [{ department, to, subject, body, utl_ids, manager }] }` |
| POST | `/api/utl/email` | `{ groups: [{ utl_ids, to, cc?, subject, body, save_as_manager? }], attach_csv?, cc_me? }` → `{ sent, failed, results }` |

## Email & PM progress
| Method | Path | Body |
|---|---|---|
| GET | `/api/pm/progress` | `?month=YYYY-MM&user_id=` or `team_id=` → `{ due, completed, remaining, overdue, pct, open }` |
| GET | `/api/pm/progress.pdf` | same query → PDF |
| POST | `/api/pm/progress/email` | `{ month, technician_ids: [], team_ids: [], cc_me? }` (supervisor) |
| POST | `/api/email/test` | `{ to }` (admin) |

SMTP settings (`smtp_host`, `smtp_port`, `smtp_security`, `smtp_user`, `smtp_pass`, `smtp_from`, `smtp_from_name`, `smtp_reply_to`) and templates (`email_utl_subject/body`, `email_pm_subject/body`) are set with `PUT /api/settings`. The password is write-only. Sent mail is listed at `GET /api/e/email_log` (supervisors).

## Other
`GET /api/dashboard`, `GET /api/reports/{name}?format=csv`, `GET /api/search?q=`, `GET /api/lookup/asset?code=`,
`GET/POST /api/files?entity=&id=&name=` (POST body = raw file bytes), `GET/DELETE /api/files/{id}`,
`GET /api/audit`, `GET /api/notifications`, admin-only: `GET/PUT /api/settings`, `PUT /api/lookups/{list}`, `GET/POST /api/backups`.

## Public (no login)
`GET /api/public/info`, `GET /api/public/asset/{tag}`, `POST /api/public/requests` (`requester_name`, `requester_email` and `problem` are required),
`GET /api/public/requests/{number}?token=`, `POST /api/public/requests/{number}/feedback?token=`.

Forgot password (no login): `POST /api/auth/forgot` `{ identifier }` (user name or email; always answers with the same message, 5 requests per IP per 15 minutes) · `POST /api/auth/reset/check` `{ token }` → `{ username, full_name, expires_at }` · `POST /api/auth/reset` `{ token, password }`. `GET /api/setup/status` reports `password_reset: true|false` (email set up, Public URL set and the `password_reset_enabled` setting on).
