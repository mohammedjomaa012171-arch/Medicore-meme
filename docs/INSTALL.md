# Installing MediCore on Windows

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

Check [REQUIREMENTS.md](REQUIREMENTS.md) first. Installation takes about 10 minutes.

## Supported platform

Windows 10/11 or Windows Server 2016 and later. MediCore is maintained and deployed as a Windows application.

## Installation

1. **Install Node.js 24 LTS** (22.13 or later also works) from https://nodejs.org (Windows Installer `.msi`, default options).
2. **Unzip** the release archive to a permanent folder, for example `C:\\MediCore`.
3. **Run the installer** in an *Administrator* PowerShell window:
   ```powershell
   cd C:\\MediCore
   powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
   ```
   The script checks Node.js, creates the configuration, adds a Windows Firewall rule, registers a **MediCore CMMS** scheduled task to start at boot, and starts the application.
4. Open **http://localhost:8080** on the server, or `http://<server-name>:8080` from another PC.
5. Complete first-time setup by creating the administrator account.

To run MediCore manually for evaluation, double-click `start-libre.cmd`.

**Uninstall:** `scripts\install-windows.ps1 -Uninstall` removes the scheduled task and firewall rule. Your `data` folder is not touched.

## Configuration

Copy `config/libre.config.example.json` to `config/libre.config.json` and edit it. Restart MediCore after any change.

| Setting | Default | Meaning |
|---|---|---|
| `host` | `0.0.0.0` | Listen address. Use `127.0.0.1` when behind a reverse proxy on the same machine. |
| `port` | `8080` | TCP port. |
| `dataDir` | `data` | Database, uploads and backups. Relative paths are resolved from the MediCore folder. |
| `https.enabled` | `false` | Built-in HTTPS. Set `certFile` and `keyFile` to PEM files. |
| `https.redirectHttpPort` | `0` | Optionally listen on this port and redirect to HTTPS. |
| `trustProxy` | `false` | Set `true` behind a reverse proxy, to use forwarded client IPs and Secure cookies. |
| `lookup.openFdaApiKey` | `""` | Optional free openFDA API key for heavier Device Lookup use. |
| `sessionHours` | `12` | How long users stay signed in. |
| `maxUploadMB` | `50` | Largest attachment allowed. |
| `backup.enabled/hour/keep/dir` | `true/2/14/data/backups` | Automatic daily backup. |

Environment variables `LIBRE_PORT`, `LIBRE_HOST`, `LIBRE_DATA_DIR` and `LIBRE_CONFIG` override the file.

## Upgrading

1. In MediCore go to **Settings → Back up now** or copy the `data` folder.
2. Stop the **MediCore CMMS** scheduled task.
3. Replace the program files, keeping `data/` and `config/libre.config.json`.
4. Start the **MediCore CMMS** scheduled task. Database changes are applied automatically.

## Backup and restore

* Automatic daily backups are stored in `data/backups/` (14 kept). Manual backup is available from **Settings → Back up now**.
* Copy backups to a separate protected storage location.
* Restore: stop MediCore, copy a backup over `data/libre.db`, remove any matching `libre.db-wal` and `libre.db-shm` files, then start MediCore.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `node is not recognized` | Install Node.js 24 LTS (22.13 or later) and open a new PowerShell window. |
| `EADDRINUSE` | Another program uses the port. Change `port` in the config. |
| Other PCs cannot connect | Check Windows Firewall and that `host` is `0.0.0.0`. Use the server's IP address or DNS name. |
| Camera scanning does not work on phones | Phones require HTTPS for camera access. Enable HTTPS or use a barcode scanner. |
| Forgot the admin password | Another admin can use **Users → Set Password**. If no admin can sign in, stop MediCore and run `node scripts/reset-password.js <username> <new-password>`. |
