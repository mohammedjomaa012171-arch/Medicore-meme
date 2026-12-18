# MediCore CMMS AI — Windows deployment readiness

Copyright © 2026 CreativeMed LLC — GNU AGPL v3.0 or later. MediCore is developed on the Libre CMMS foundation; retain the upstream license and notices.

## Deployment model

- One Windows computer runs the Node.js web server and stores the SQLite database.
- Staff connect using a supported browser on the hospital's local network.
- The application has no npm package dependencies and does not require a separate database server.
- The normal local workflow does not require internet access. Optional integrations such as external AI, email relay, Device Lookup and remote access have separate network and privacy requirements.

## Before installation

1. Select a dedicated Windows 10/11 or Windows Server 2016+ computer. Confirm that its CPU, RAM and free disk meet the relevant size in [REQUIREMENTS.md](REQUIREMENTS.md).
2. Install Node.js 24 LTS from https://nodejs.org. The source declares Node.js >=22.13.0; Node.js 24 LTS is the documented deployment runtime.
3. Extract the release into a permanent local folder, for example `C:\MediCore`. Do not place the live SQLite database on a network share or inside a synchronized cloud folder.
4. Confirm Windows updates, endpoint protection, a restricted administrator account, disk encryption where available, and a UPS.
5. Plan a fixed local IP address or DNS name and coordinate the required TCP port with hospital IT.

## Install and start

Open PowerShell as Administrator in the application folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

The installer creates a protected local configuration and one-time setup token, adds an inbound Windows Firewall rule only for HTTPS remote listeners, registers the application as a startup scheduled task, and starts it. The default port is TCP 8080.

For a temporary evaluation without registering a startup task, run the installer in foreground mode so it creates and protects the one-time setup token:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -NoService -NoFirewall
```

Then open `http://localhost:8080` on the server. Enter the setup token configured by the administrator before creating the first account. Remote clients require built-in HTTPS or a trusted TLS reverse proxy; do not use plain HTTP from another computer. Use a unique strong password and a monitored administrator email address.

## Verify the Windows installation

After the server has started, run:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\test-windows.ps1
```

For a non-default address or port:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\test-windows.ps1 -Url https://cmms.hospital.local
```

The script checks the Node.js runtime, required application files, local configuration JSON, `/api/health` and `/api/setup/status`. A successful result confirms basic runtime and HTTP availability only. It does not replace role-by-role acceptance testing, a backup-restore drill, security review, or clinical engineering validation.

## Network and security acceptance

- Restrict inbound access to hospital subnets that need the application; do not expose TCP 8080 directly to the public internet.
- Use HTTPS for every remote connection and for phone-camera QR scanning. Coordinate certificate issuance and renewal with IT.
- For remote access, use the hospital-approved VPN or secure tunnel. Do not enable public access without an IT security review.
- Use named staff accounts and the least-privilege roles. Test admin, supervisor, technician, requester and viewer permissions before go-live.
- Do not enter patient-identifiable information into optional external AI prompts. External AI is optional, and its requests require explicit consent; verify the current privacy controls and hospital approval before enabling it.
- Keep API keys and mail credentials on the Windows server. Never put secrets in browser code, screenshots, issue reports or committed configuration files.

## Backup and recovery acceptance

1. Confirm automatic daily backups are enabled and the backup location is on protected local storage.
2. Run a manual backup from Settings and confirm a new backup file is created.
3. Copy a backup to a separate protected location with access limited to authorized administrators.
4. Schedule and document a restore drill on a separate test copy. Do not experiment with the live hospital database.
5. Confirm that the restored application starts, users can sign in, and representative asset, work-order and maintenance records are present.

A backup that has never been restored is not a verified recovery plan.

## Pre-pilot workflow acceptance

Use fictional demonstration data or approved de-identified records. Test each item with the actual hospital role that will perform it:

- Sign-in, sign-out, password reset and account lockout behavior.
- Asset creation, search, QR/barcode lookup and department/location assignment.
- Work-order request, assignment, status transitions, labor/parts entries and supervisor sign-off.
- PM schedule creation, due/overdue display and completion evidence.
- Biomedical round creation, inspection result recording, completion and history.
- Engineering Review evidence, decision log and audit trail.
- Arabic and English language switching, right-to-left layout, date/number display and mobile browser layout.
- AI assistant disabled state, per-request consent, role restrictions and advisory-only behavior.
- Viewer/requester restrictions against unauthorized edits, approvals and administrative pages.

Record each test as Pass, Fail or Not Tested, with the application version, tester role, date and a non-sensitive evidence reference. Do not use AI output as a substitute for OEM instructions, approved procedures, calibration requirements or a qualified engineer's judgement.

## Go-live gate

Do not describe the system as production-ready until the hospital has completed and signed off:
- Windows server and network security review;
- account and role matrix testing;
- backup and restore drill;
- Arabic/English workflow acceptance;
- asset and maintenance data-quality review;
- biomedical engineering approval of procedures and decision workflows;
- documented support, update and incident-response ownership.

MediCore supports maintenance records and compliance evidence; the software alone does not certify device safety or establish compliance with a standard.
