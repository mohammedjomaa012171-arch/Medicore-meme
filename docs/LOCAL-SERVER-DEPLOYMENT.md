# MediCore CMMS on one local server

Everything runs on one Windows computer or server inside the hospital or your
office: the web app, the database, the backups and the WhatsApp channel. No
cloud host is needed. The only outside connection is a secure tunnel that lets
Meta's WhatsApp servers reach the webhook.

## How it fits together

```
Staff browsers (LAN) ──► http://<server>:8080          MediCore CMMS (Node, Windows task)
WhatsApp (Meta) ──► https://medicore.example.com ──► Cloudflare Tunnel ──► http://localhost:8080
```

- The tunnel opens an **outbound** connection from the server. Nothing needs to be
  opened on the router or firewall for WhatsApp.
- Staff keep using the LAN address as before.
- The app's data stays in `data\` on this computer.

## What you need

1. A Windows 10/11 or Windows Server computer that stays on.
2. Node.js 24 LTS (22.13 or later), from nodejs.org.
3. A domain name whose DNS is managed by Cloudflare (the free plan is enough).
   You can buy a domain elsewhere and point its nameservers to Cloudflare.
4. A Meta developer app with WhatsApp, as described in `docs/MEDICORE-WHATSAPP.md`.

## Steps (Administrator PowerShell, in the repository folder)

**1. Install MediCore as a startup task**
```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```
Check it at `http://localhost:8080`.

**2. Publish the webhook through Cloudflare Tunnel**
```powershell
powershell -ExecutionPolicy Bypass -File deploy\windows\setup-tunnel.ps1 -Hostname medicore.example.com
```
The first run opens a browser for you to sign in to Cloudflare and pick your domain.
The script installs cloudflared, creates the tunnel, adds the DNS record, and runs
the tunnel as a Windows service that starts with the computer.

**3. Store the secrets on this computer**
```powershell
powershell -ExecutionPolicy Bypass -File deploy\windows\set-secrets.ps1
```
Enter the WhatsApp values and, if you want free conversation, the AI key, at the
hidden prompts. The script saves them as machine variables and restarts MediCore.
They are never written to the repository or to a file in the project folder.

**4. Connect Meta**
- In Meta's webhook settings, set the callback URL to
  `https://medicore.example.com/api/whatsapp/webhook`, and the verify token to the
  value you stored as `WHATSAPP_VERIFY_TOKEN`.
- Subscribe to the `messages` field.
- Set `WHATSAPP_ALLOWED_NUMBERS` to the numbers that may use the bot (step 3).

**5. Test**
- From your phone on mobile data: `https://medicore.example.com/api/health` should return `{"ok":true,...}`.
- Send `مستجدات` from an allowed number. The bot should reply.

## Keeping it running

- Both MediCore and cloudflared start at boot. Check them in Task Scheduler
  (`MediCore CMMS`) and Services (`cloudflared`).
- Keep the computer on and connected. Turn off sleep and hibernation for AC power
  (Settings → System → Power).
- Use a UPS if power is unreliable.

## Backups (important on a single machine)

MediCore keeps its own daily backups in `data\backups` (14 kept). They are on the
same disk, so also copy them to another drive or machine each week. A USB drive or
a network share works. Test a restore before you need one.

## Limits of this setup

- If the computer or its internet link goes down, WhatsApp replies stop until it returns.
- The tunnel forwards **every** path of the app, not only the webhook, so the
  app's login is the only protection for the public address. Use strong passwords,
  keep the address private, and add Cloudflare Access (a free login gate in front of
  the site) if you want staff-only access. To expose only the webhook, edit
  `C:\ProgramData\cloudflared\config.yml` and add a path rule for `/api/whatsapp/`.
- AI replies use an external provider when an OpenAI key is set. A fully offline AI would need a local model server; that is a separate change.
- Meta's rules still apply: free replies within 24 hours of a person's message, and approved templates for daily summaries.

## Updating

```powershell
git pull
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```
The script keeps the data folder and the saved secrets.
