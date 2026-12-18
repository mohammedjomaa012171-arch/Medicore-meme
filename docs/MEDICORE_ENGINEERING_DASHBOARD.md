# MediCore Biomedical Engineering Dashboard

## Purpose
The MediCore MEME overview is an operational command dashboard built on the existing Libre CMMS records and workflows. It does not replace the native CMMS dashboard, asset register, work-order queue, PM planner or biomedical rounds.

## Dashboard sections
- **Operational KPIs:** active assets, open and overdue work orders, overdue PM schedules, out-of-service / awaiting-parts assets, monthly PM completion, unassigned work and MTTR.
- **Engineering review queue:** the first six assets with Immediate Review or High Review priority from the deterministic engineering-review rules, including their recorded evidence.
- **Maintenance delivery:** links to PM planning and supervisor sign-off workload.
- **Device-model failure patterns:** the leading structured failure codes from completed corrective work orders in the last 365 days, grouped by device category, manufacturer and model.
- **Biomedical rounds:** recent rounds and summarized inspection outcomes.

## Data sources
The dashboard reads the existing authenticated APIs: `/api/dashboard`, `/api/medicore/rounds`, `/api/medicore/alerts` and `/api/medicore/engineering-review`. It does not introduce duplicate operational records or write to assets, work orders, PM schedules or inspection results.

## Interpretation and safety
- KPI values describe the records currently held in the CMMS and depend on data completeness.
- Engineering review priorities are rule-based review prompts, not clinical risk certification or automated device-safety decisions.
- Failure-pattern values are historical counts, not normalized failure rates, reliability estimates or predictions. They are not adjusted for fleet size, utilization, equipment age or reporting completeness.
- Biomedical round findings do not automatically change an asset's service status or close a work order.
- A qualified biomedical engineer or authorized supervisor remains responsible for reviewing evidence and deciding actions.
- Patient information and free-text repair narratives are not sent to external AI services by this dashboard.

## Language
Dashboard labels are available in English and Arabic through the existing Libre UI language mechanism.
