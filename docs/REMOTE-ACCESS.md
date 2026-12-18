# Secure remote access to MediCore

Copyright © 2026 CreativeMed LLC — AGPL-3.0-or-later

MediCore runs on a Windows server inside the hospital network. To use it from home, another facility or field-service vehicles, use one of the secure options below. **Always use HTTPS outside the local trusted network.**

## Option A — Hospital VPN (recommended)

No application changes are required. Users connect to the hospital VPN and browse to the server's internal HTTPS address. Ask the hospital IT team to allow the MediCore TCP port only to authorized VPN groups.

## Option B — Zero-trust tunnel

Install an approved tunnel agent on the Windows server and on authorized user devices. Examples include Tailscale or Cloudflare Tunnel. Restrict access with the hospital identity provider or an explicit access policy. Never expose the MediCore application port directly to the public internet.

For Cloudflare Tunnel, the tunnel can forward to `http://localhost:8080`; protect the hostname with Cloudflare Access and set `trustProxy: true` only for this trusted proxy configuration.

## Option C — Windows reverse proxy (IIS or Caddy)

For an internet-facing hostname, use a properly maintained reverse proxy on Windows.

1. Configure MediCore to listen locally in `config\libre.config.json`:

   ```json
   { "host": "127.0.0.1", "port": 8080, "trustProxy": true }
   ```

2. Configure IIS with Application Request Routing (ARR) and a valid TLS certificate, or install the Windows build of Caddy and create a `Caddyfile`:

   ```
   cmms.example.org {
       encode gzip
       reverse_proxy 127.0.0.1:8080
   }
   ```

3. Allow inbound HTTPS (TCP 443) only on the approved firewall profile. Keep the application port private and accessible only from the reverse proxy.

## Built-in HTTPS

A certificate from the hospital's certificate authority can be used directly by MediCore:

```json
{
  "port": 443,
  "https": {
    "enabled": true,
    "certFile": "config/cert.pem",
    "keyFile": "config/key.pem",
    "redirectHttpPort": 80
  }
}
```

## Security checklist

- Keep Windows Server, Node.js, IIS/Caddy and the tunnel agent patched.
- Restrict server access to authorized administrators.
- Enforce strong, unique passwords and review the Audit Trail regularly.
- Keep the public service-request portal disabled unless the hospital has approved its use.
- Keep independent backups off the server and test restoration.
- Set **Settings → Public URL** to the HTTPS address users actually use. Printed asset labels use this URL for device-linked service requests.
- Do not place patient health information in MediCore unless the facility has separately approved and secured that use.
