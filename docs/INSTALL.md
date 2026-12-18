# Installing MediCore on Windows

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

Check [REQUIREMENTS.md](REQUIREMENTS.md) first. Installation takes about 10 minutes.

## Supported platform

Windows 10/11 or Windows Server 2016 and later. MediCore is maintained and deployed as a Windows application.

## Installation

1. **Install Node.js 24 LTS** from https://nodejs.org (Windows Installer `.msi`, default options).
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
| `ai.port` | `8091` | Loopback-only MediCore AI service port; do not expose it through the firewall. |
| `ai.ollamaUrl` | `http://127.0.0.1:11434` | Ollama on this computer; non-loopback hosts are rejected. |
| `ai.model` | `qwen2.5:7b` | Local Ollama chat model. |
| `ai.embeddingModel` | `nomic-embed-text` | Embeddings model used for readiness and the local provider interface. |

Environment variables `LIBRE_PORT`, `LIBRE_HOST`, `LIBRE_DATA_DIR` and `LIBRE_CONFIG` override the file.

### Optional local AI

Install Ollama on the same Windows host and install the configured model(s) before disconnecting that host from the internet. See [MediCore AI setup](MEDICORE_AI_ASSISTANT.md). The MediCore startup task starts its private AI service automatically; Ollama must also be running. Do not add a Windows Firewall rule for ports 8091 or 11434. If Ollama is offline or the model is missing, CMMS operations continue and AI reports the local provider unavailable.

### Optional Gemini/OpenAI providers

The default provider is local Ollama. An administrator can switch between configured providers in **MediCore AI → AI Settings**; this setting is stored in the existing SQLite settings table. Setting `MEDICORE_AI_PROVIDER` in the Windows machine environment makes the provider environment-managed instead of UI-editable. `MEDICORE_AI_MODEL` similarly locks the selected model. API credentials are read only by the MediCore server and are never returned to the browser or written to application logs. Gemini and OpenAI requests require explicit per-request user consent.

Supported environment variables:

| Variable | Purpose |
|---|---|
| `MEDICORE_AI_PROVIDER` | Optional server-managed provider: `ollama`, `gemini`, or `openai`. Defaults to the administrator's saved preference, then `ollama`. |
| `GEMINI_API_KEY` | Google Gemini key, required only when Gemini is selected. |
| `MEDICORE_AI_MODEL` | Optional server-managed model for the selected provider. Without it, the administrator can set provider-supported Gemini/OpenAI models in AI Settings. |
| `OLLAMA_BASE_URL` | Optional Ollama URL; must resolve to a loopback address on the same computer. Defaults to `http://127.0.0.1:11434`. |
| `MEDICORE_AI_API_KEY` | Optional OpenAI-compatible API key (legacy MediCore variable). |
| `OPENAI_API_KEY` | Optional OpenAI key; used when `MEDICORE_AI_API_KEY` is not set. |
| `MEDICORE_AI_ENABLED` | Set to `false` to force AI off; this cannot be overridden in the UI. |

Set secrets at the Windows machine scope for the account running the MediCore scheduled task, then restart the task so it receives the updated environment. Avoid typing keys as command-line arguments or committing them to configuration files. One option is to prompt securely in an elevated PowerShell session:

```powershell
function Set-MediCoreMachineSecret([string]$Name) {
  $secure = Read-Host "Enter $Name" -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try {
    $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    [Environment]::SetEnvironmentVariable($Name, $value, 'Machine')
    $value = $null
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}
Set-MediCoreMachineSecret 'GEMINI_API_KEY'
Restart-ScheduledTask -TaskName 'MediCore CMMS'
```

For OpenAI, prompt for `OPENAI_API_KEY` instead. For local-only operation, select Ollama and install the model; no API key or paid AI account is needed. The settings page's **Test connection** action is administrator-only and sends no equipment or conversation content.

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
| `node is not recognized` | Install Node.js 24 and open a new PowerShell window. |
| `EADDRINUSE` | Another program uses the port. Change `port` in the config. |
| Other PCs cannot connect | Check Windows Firewall and that `host` is `0.0.0.0`. Use the server's IP address or DNS name. |
| Camera scanning does not work on phones | Phones require HTTPS for camera access. Enable HTTPS or use a barcode scanner. |
| Forgot the admin password | Another admin can use **Users → Set Password**. If no admin can sign in, stop MediCore and run `node scripts/reset-password.js <username> <new-password>`. |
