# MediCore CMMS

**Healthcare Technology Management · Biomedical Equipment Management**

MediCore CMMS is a healthcare technology management platform for medical equipment inventory, maintenance, biomedical rounds, service requests, compliance evidence and reporting. It is developed on the open-source Libre CMMS foundation; upstream licensing and copyright notices remain in force.

**Product identity:** MediCore CMMS

Copyright © 2026 **CreativeMed LLC**. Licensed under the [GNU AGPL v3.0 or later](LICENSE). See [NOTICE](NOTICE).

MediCore CMMS uses the existing Libre CMMS foundation to manage the full lifecycle of medical equipment: inventory, work orders, preventive
maintenance, guided test procedures with automatic pass/fail, calibration traceability,
recalls, parts, vendors and contracts, compliance evidence and reporting. It runs on **one
Windows server in your facility** and everyone uses it through a web browser, on site or remotely.

* **Zero dependencies:** Node.js 22.13 or later (24 LTS recommended) and nothing else. No database server, no npm packages. The database is one SQLite file.
* **Traceable:** every test record ties together the asset, the approved procedure version, the technician, the test equipment and its calibration status, every measurement against its limits, and electronic signatures, in one auditable record.
* **Simple to own:** daily automatic backups, automatic database upgrades, one folder to back up.

## Quick start

1. Install Node.js 24 LTS (22.13 or later also works) from https://nodejs.org.
2. Open PowerShell in the project folder.
3. Run `node server/server.js`.
4. Open http://localhost:8080, create the administrator, and optionally load the demonstration data.

On Windows you can double-click `start-libre.cmd`. To install as a Windows startup service, see [docs/INSTALL.md](docs/INSTALL.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Windows server hardware, network, HTTPS, remote-access, client devices, backup |
| [docs/INSTALL.md](docs/INSTALL.md) | Windows installation, configuration, upgrades, backup/restore, troubleshooting |
| [docs/REMOTE-ACCESS.md](docs/REMOTE-ACCESS.md) | VPN, secure tunnels, reverse proxy and built-in HTTPS |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | Day-to-day use by role |
| [docs/MEDICORE-BRANDING.md](docs/MEDICORE-BRANDING.md) | MediCore CMMS identity and upstream attribution |
| [docs/MEDICORE-MOBILE-UX.md](docs/MEDICORE-MOBILE-UX.md) | Mobile navigation and responsive behavior |
| [docs/MEDICORE-PWA-INSTALLATION.md](docs/MEDICORE-PWA-INSTALLATION.md) | Install MediCore on Android and iPhone |
| [docs/HOSPITAL-QR-LABEL-PRINTING.md](docs/HOSPITAL-QR-LABEL-PRINTING.md) | Facility-scoped QR label requests and Windows print station |
| [docs/MEDICORE_PRODUCT_VISION.md](docs/MEDICORE_PRODUCT_VISION.md) | MediCore product scope and design principles |
| [docs/MEDICORE_IMPLEMENTATION_ROADMAP.md](docs/MEDICORE_IMPLEMENTATION_ROADMAP.md) | Phased delivery plan and current progress |
| [docs/MEDICORE-LANGUAGE-SUPPORT.md](docs/MEDICORE-LANGUAGE-SUPPORT.md) | Arabic/English support and known translation gaps |
| [docs/MEDICORE_AI_EVOLUTION.md](docs/MEDICORE_AI_EVOLUTION.md) | Arabic AI, biomedical knowledge and supervised continuous-learning architecture |
| [docs/FEATURES.md](docs/FEATURES.md) | Feature coverage and roadmap |
| [docs/API.md](docs/API.md) | REST API for integrations |

## Highlights

* Device Lookup: type a model number and Libre fills in manufacturer, device type, FDA class, product code, criticality and a suggested PM interval from the FDA device databases and its maintenance reference, plus recalls and links to ECRI, AAMI and OEM resources; add several of the same device quickly with "Add similar"
* Inventory Mode: department scanning with red/yellow flags (recalls, open repairs, previous Unable To Locate, end-of-life, PMs due), current-location updates, and Unable To Locate tracking and reports, with PDF reports emailed to each department manager
* Asset management: models, locations, parent/child components, warranty, lifecycle, network/cybersecurity data, QR code and/or barcode labels, CSV import with duplicate detection
* Work orders: 11 types, labor and parts costing, failure/cause/action codes, warranty/contract coverage check, technician and supervisor e-signatures, SLA escalation, filter-and-bulk-assign to technicians or team queues
* Preventive maintenance: schedules, AEM programs, automatic WO generation, deferral approvals, compliance tracking, and a **PM Planner** to forecast and load-balance PM work month by month
* Guided procedures: measurement limits and tolerances, conditional troubleshooting steps, version control and approval, automatic corrective WO on failure
* Test equipment calibration checks, recalls with serial-number matching, incidents
* Parts inventory, purchase orders with a supervisor e-signature above an admin-set approval limit, vendors, contracts
* Public service-request portal with status tracking and satisfaction surveys
* Email through your own mail server: Unable To Locate reports to department managers, monthly PM progress to technicians and teams, and self-service Forgot Password
* Dashboard plus 19 reports (PM compliance, MTBF/MTTR, cost, replacement priority, cybersecurity, Unable To Locate and inventory reports, and more), exported as CSV or printed to PDF from the browser; monthly PM progress and Unable To Locate emails use server-generated PDFs
* Roles: admin, supervisor, technician, requester, viewer. Full audit trail.

## Building a release

Run in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1
```

This produces Windows-ready application, source and demo ZIP archives plus SHA-256 checksums.

## Development

```powershell
node --test
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Contributions require agreeing to the CreativeMed LLC contributor license terms.

---
*Libre supports regulatory documentation but does not by itself establish compliance with any standard. It is not a medical device.*


## Hospital QR label printing

Staff can request QR/barcode labels from a phone. Requests are tied to one facility and authorized departments, reviewed only by managers in that facility, and printed from the hospital's shared Windows workstation. See [HOSPITAL-QR-LABEL-PRINTING.md](docs/HOSPITAL-QR-LABEL-PRINTING.md) for station setup, media selection and sample validation.
