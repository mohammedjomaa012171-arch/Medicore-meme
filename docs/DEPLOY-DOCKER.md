# Deploying MediCore with Docker

MediCore can run in a Docker container with a persistent named volume for the SQLite database, uploaded files and automatic backups. The included optional Caddy service provides automatic HTTPS for a real public DNS name.

## Requirements

- Docker Engine with the Docker Compose plugin.
- For public phone access: a domain name whose DNS points to the server, and inbound TCP ports 80 and 443 available.
- At least the server resources described in [System Requirements](REQUIREMENTS.md).

## 1. Local or private-network test

From the repository directory:

```bash
docker compose up -d --build
```

Open `http://localhost:8080` on the Docker host and complete first-time administrator setup. The published port is intentionally bound to loopback, not exposed to the public network. To access from another device, use the HTTPS setup below or a properly configured trusted reverse proxy.

## 2. Public HTTPS deployment (recommended for phones)

1. Create a DNS A/AAAA record for your MediCore hostname pointing to this server.
2. Copy `.env.example` to `.env` and set `MEDICORE_DOMAIN` to the exact hostname. Do not commit the `.env` file.
3. Allow inbound TCP 80 and 443 (and optionally UDP 443 for HTTP/3) through the server firewall.
4. Start MediCore and Caddy together:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d --build
   ```

5. Open `https://your-hostname` and complete first-time administrator setup.

Caddy obtains and renews the TLS certificate automatically once DNS and public connectivity are correct. The container listens internally on HTTP; Caddy terminates HTTPS and forwards requests to MediCore. The included container configuration enables trusted-proxy handling for this setup.

## 3. Persistent data and backups

- SQLite database, uploaded files and scheduled backups live in the Docker volume `medicore-data`.
- Recreating or upgrading the container does not remove this named volume.
- MediCore keeps daily backups under `/data/backups` (14 by default). Copy these backups off the Docker host regularly. For example:

  ```bash
  mkdir -p ./medicore-backups
  docker compose cp medicore:/data/backups ./medicore-backups
  ```

- Keep an independent off-site backup before upgrades and test restoration periodically.
- Do not delete the `medicore-data` volume when removing containers. In particular, avoid `docker compose down -v` unless you intentionally want to erase the application database and uploads.

## 4. Updating

Pull the updated repository source, then rebuild and recreate the containers:

```bash
docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d --build
```

The data volume is retained. Check startup and health with:

```bash
docker compose ps
docker compose logs -f medicore
```

## Security notes

- The direct MediCore port is bound to `127.0.0.1:8080`. Do not change it to a public `0.0.0.0:8080` host binding.
- Use the Caddy HTTPS profile or an equivalent properly configured reverse proxy for access beyond a trusted local network. PWA installation and phone camera features require HTTPS.
- Use strong unique administrator passwords, restrict access to the server, patch Docker/host software and copy backups off-site.
- Do not store patient health information in MediCore unless the facility has separately approved and secured that use. See the security and compliance section in [REQUIREMENTS.md](REQUIREMENTS.md).
- No default administrator credentials are created. The first administrator is created through the setup screen.

## What this deployment does not do

This configuration prepares the application for self-hosting; it does not create a cloud account, register a domain, configure your DNS or open your network firewall. A working phone installation link exists only after you deploy the server to a reachable HTTPS hostname and verify it on real devices.
