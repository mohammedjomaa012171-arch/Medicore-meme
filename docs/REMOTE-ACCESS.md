# Remote access to MediCore

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

MediCore runs on a server inside your network. To use it from home, from another
facility, or from field-service vehicles, choose one of the options below, listed
from most to least secure. **Always use HTTPS for anything beyond the local network.**

## Option A — Hospital VPN (recommended)

Users connect to the VPN and then browse to `https://cmms.hospital.local`. Ask IT to provide TLS and allow only the required application access through the VPN.

## Option B — Zero-trust tunnel (Tailscale, Cloudflare Tunnel, etc.)

Install the tunnel agent on the MediCore server. Nothing needs to be opened on the firewall.

* **Tailscale:** install it on the server and on users' devices. Enable Tailscale HTTPS certificates and use `https://<server-tailnet-name>`.
* **Cloudflare Tunnel:** `cloudflared tunnel --url http://localhost:8080`, then protect the hostname with Cloudflare Access (SSO / one-time PIN). Set `"trustProxy": true`.

## Option C — Internet-facing reverse proxy with automatic HTTPS (Caddy)

Requirements: a DNS name (e.g. `cmms.example.org`) pointing to your public IP, and
ports 80/443 forwarded to the server.

1. Configure MediCore to listen only locally. In `config/libre.config.json`:
   ```json
   { "host": "127.0.0.1", "port": 8080, "trustProxy": true }
   ```
2. Install Caddy (https://caddyserver.com) and create a `Caddyfile`:
   ```
   cmms.example.org {
       encode gzip
       reverse_proxy 127.0.0.1:8080
   }
   ```
3. Start Caddy. It obtains and renews a Let's Encrypt certificate automatically.

For Windows servers, use IIS with Application Request Routing or Caddy as the reverse proxy. Configure the proxy to forward HTTPS traffic to the local MediCore address and enable `trustProxy`. MediCore refuses to bind a non-loopback HTTP listener; use built-in HTTPS for direct remote connections.

Hardening checklist for internet exposure:
* Keep Node.js, IIS/Caddy and Windows patched.
* Restrict by source IP or put a web application firewall (WAF) in front where possible.
* Disable the public service-request portal in **Settings** if it should only be used internally.
* Enforce strong passwords. MediCore locks accounts after 5 failed sign-ins.
* Monitor the **Audit Trail** for `login-failed` events.

## Option D — Cloud-hosted server

Run MediCore on a small cloud VM (2 vCPU / 4 GB RAM / 40 GB SSD is plenty for most hospitals)
and follow option C on that VM. Take provider-level disk snapshots in addition to MediCore's own backups.

## Built-in HTTPS (no proxy)

If you have a certificate from your organization's CA:
```json
{
  "host": "0.0.0.0",
  "port": 443,
  "https": { "enabled": true, "certFile": "config/cert.pem", "keyFile": "config/key.pem", "redirectHttpPort": 80 }
}
```

## Settings → Public URL

Set **Settings → Public URL** to the address users actually use (for example `https://cmms.example.org`).
Printed asset labels include `<Public URL>/portal?asset=<tag>` so staff can request service for that device.
