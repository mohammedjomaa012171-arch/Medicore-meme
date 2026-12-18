# MediCore

MediCore is a branded healthcare technology management workspace for medical equipment inventory, maintenance, service requests, compliance evidence and reporting. This edition is based on the open-source Libre CMMS platform; upstream licensing and copyright notices remain in force.

**Brand identity:** MediCore · Healthcare Technology Management

Copyright © 2026 **CreativeMed LLC**. Licensed under the [GNU AGPL v3.0 or later](LICENSE). See [NOTICE](NOTICE).

Libre manages the full lifecycle of medical equipment: inventory, work orders, preventive
maintenance, guided test procedures with automatic pass/fail, calibration traceability,
recalls, parts, vendors and contracts, compliance evidence and reporting. It runs on **one
Windows server in your facility** and everyone uses it through a web browser, on site or remotely.

* **Simple deployment:** Node.js 24 and nothing else. No database server or npm packages. The database is one SQLite file.
* **Traceable:** every test record ties together the asset, the approved procedure version, the technician, the test equipment and its calibration status, every measurement against its limits, and electronic signatures, in one auditable record.
* **Simple to own:** daily automatic backups, automatic database upgrades, one folder to back up.

## Quick start — Windows

1. Install Node.js 24 LTS from https://nodejs.org.
2. Double-click `start-libre.cmd` or open PowerShell in the project folder and run:

   ```powershell
   node server/server.js
   ```

3. Open http://localhost:8080 and create the administrator account.

For a persistent Windows startup service, see [docs/INSTALL.md](docs/INSTALL.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Windows server hardware, network, HTTPS, client devices and backup |
| [docs/INSTALL.md](docs/INSTALL.md) | Windows installation, configuration, upgrades and backup/restore |
| [docs/REMOTE-ACCESS.md](docs/REMOTE-ACCESS.md) | VPN, secure tunnel, IIS/Caddy reverse proxy and HTTPS |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | Day-to-day use by role |
| [docs/SECURITY-DEPARTMENT-SCOPING.md](docs/SECURITY-DEPARTMENT-SCOPING.md) | Department access boundaries and account setup |
| [docs/MEDICORE-BRANDING.md](docs/MEDICORE-BRANDING.md) | MediCore identity and upstream attribution |
| [docs/MEDICORE-MOBILE-UX.md](docs/MEDICORE-MOBILE-UX.md) | Mobile navigation and responsive behavior |
| [docs/MEDICORE-PWA-INSTALLATION.md](docs/MEDICORE-PWA-INSTALLATION.md) | Install MediCore on Android and iPhone |
| [docs/MEDICORE_PRODUCT_VISION.md](docs/MEDICORE_PRODUCT_VISION.md) | MediCore product scope and design principles |
| [docs/MEDICORE_IMPLEMENTATION_ROADMAP.md](docs/MEDICORE_IMPLEMENTATION_ROADMAP.md) | Phased delivery plan and current progress |
| [docs/MEDICORE-LANGUAGE-SUPPORT.md](docs/MEDICORE-LANGUAGE-SUPPORT.md) | Arabic/English support and known translation gaps |
| [docs/FEATURES.md](docs/FEATURES.md) | Feature coverage and roadmap |
| [docs/API.md](docs/API.md) | REST API for integrations |

## Highlights

* Device Lookup: type a model number and Libre fills in manufacturer, device type, FDA class, product code, criticality and a suggested PM interval from the FDA device databases and its maintenance reference, plus recalls and links to ECRI, AAMI and OEM resources; add several of the same device quickly with "Add similar"
* Inventory Mode: department scanning with red/yellow flags (recalls, open repairs, previous Unable To Locate, end-of-life, PMs due), current-location updates, and Unable To Locate tracking and reports, with PDF reports emailed to each department manager
* Asset management: models, locations, parent/child components, warranty, lifecycle, network/cybersecurity data, QR code and/or barcode labels, CSV import with duplicate detection
* Work orders: 11 types, labor and parts costing, failure/cause/action codes, warranty/contract coverage check, technician and supervisor e-signatures, SLA escalation, filter-and-bulk-assign to technicians or team queues
* Preventive maintenance: schedules, AEM programs, automatic WO generation, deferral approvals, compliance tracking, and a PM Planner to forecast and load-balance PM work month by month
* Guided procedures: measurement limits and tolerances, conditional troubleshooting steps, version control and approval, automatic corrective WO on failure
* Test equipment calibration checks, recalls with serial-number matching, incidents
* Parts inventory, purchase orders with a supervisor e-signature above an admin-set approval limit, vendors, contracts
* Public service-request portal with status tracking and satisfaction surveys
* Email through your own mail server: Unable To Locate reports to department managers, monthly PM progress to technicians and teams, and self-service Forgot Password
* Dashboard plus 15 reports (PM compliance, MTBF/MTTR, cost, replacement priority, cybersecurity, and more) exporting to CSV/Excel and PDF
* Roles: admin, supervisor, technician, requester, viewer. Department-scoped access is enforced by the server for assigned technicians, viewers and requesters.

## Building a Windows release

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1
```

This produces a ready-to-install ZIP, source ZIP, fictional-data demo ZIP and SHA-256 checksums. The release package contains Windows launch and installation scripts only.

## Development

```powershell
node --test
```

See [CONTRIBUTING.md](CONTRIBUTING.md). Contributions require agreeing to the CreativeMed LLC contributor license terms.

---

*Libre supports regulatory documentation but does not by itself establish compliance with any standard. It is not a medical device.*
