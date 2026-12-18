# Installing MediCore CMMS on Windows

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

Check [REQUIREMENTS.md](REQUIREMENTS.md) first. The supported server deployment in this project is Windows.

## Windows 10/11 and Windows Server 2016+

1. **Install Node.js 24 LTS** from https://nodejs.org using the Windows Installer (.msi).
2. **Unzip** the release archive to a permanent folder, for example `C:\MediCore`.
3. **Run the installer** in an Administrator PowerShell window:

   ```powershell
   cd C:\MediCore
   powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
   ```

   The installer:
   - Checks the Node.js version.
   - Creates `config\libre.config.json` if it does not exist.
   - Adds a Windows Firewall rule for the configured port.
   - Registers a **MediCore CMMS** scheduled task that starts the service at computer startup and restarts it after failure.
   - Starts the web server and writes logs under `data\logs`.

   Options: `-Port 8443`, `-NoService` (create configuration/firewall rule only), `-NoFirewall`.

4. Open **http://localhost:8080** on the server, or `http://<server-name>:8080` from another authorized device.
5. Complete first-time setup and create the administrator account. Demonstration data is optional; do not use demonstration accounts or records for real hospital operations.

To run manually during evaluation, double-click `start-libre.cmd`.

**Uninstall:** Run `scripts\install-windows.ps1 -Uninstall` from Administrator PowerShell. This removes the scheduled task and firewall rule. Your `data` folder is not deleted.

## Configuration

Copy `config\libre.config.example.json` to `config\libre.config.json` and edit it. Restart MediCore after changes.

| Setting | Default | Meaning |
|---|---|---|
| `host` | `0.0.0.0` | Listen address. Use `127.0.0.1` behind a reverse proxy on the same Windows server. |
| `port` | `8080` | TCP port. |
| `dataDir` | `data` | Database, uploads and backups. Relative paths are resolved from the MediCore folder. |
| `https.enabled` | `false` | Built-in HTTPS. Set `certFile` and `keyFile` to PEM files. |
| `https.redirectHttpPort` | `0` | Optional HTTP redirect listener. |
| `trustProxy` | `false` | Enable only when using a correctly configured trusted reverse proxy. |
| `lookup.openFdaApiKey` | `""` | Optional free openFDA API key for heavier Device Lookup use. |
| `sessionHours` | `12` | Session lifetime. |
| `maxUploadMB` | `50` | Largest attachment allowed. |
| `backup.enabled / hour / keep / dir` | `true / 2 / 14 / data/backups` | Automatic daily backup. |

Environment variables `LIBRE_PORT`, `LIBRE_HOST`, `LIBRE_DATA_DIR` and `LIBRE_CONFIG` override the configuration file.

## Upgrading

1. In MediCore, use **Settings → Back up now** (or copy the `data` folder while the service is stopped).
2. Stop the service: `Stop-ScheduledTask -TaskName "MediCore CMMS"`.
3. Replace program files, preserving `data\` and `config\libre.config.json`.
4. Start the service: `Start-ScheduledTask -TaskName "MediCore CMMS"`.
5. Confirm the dashboard and database health check before returning the system to use.

## Backup and restore

- Automatic backups are saved daily under `data\backups\` (14 kept by default).
- Use **Settings → Back up now** for an on-demand backup.
- Copy backups to a separate, access-controlled storage device on a regular schedule.
- To restore: stop the service, back up the current data folder, restore the selected database backup as `data\libre.db`, remove stale `libre.db-wal` and `libre.db-shm` files if present, then restart the service.
- Test restoration on a separate copy before relying on a backup for recovery.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `node is not recognized` | Install Node.js 24 and open a new PowerShell window. |
| `EADDRINUSE` | Another program uses the port. Change `port` in the configuration file. |
| Other PCs cannot connect | Check the Windows Firewall rule and confirm `host` is `0.0.0.0`. |
| Camera scanning does not work on phones | Phones require HTTPS for camera access. Enable HTTPS or use a barcode scanner. |
| Forgot the admin password | Another admin can use **Users → Set Password**. If no admin can sign in, stop MediCore and run `node scripts/reset-password.js <username> <new-password>`. |
