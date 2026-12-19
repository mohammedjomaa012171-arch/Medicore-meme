#!/usr/bin/env bash
# MediCore CMMS - first-time install on a fresh Ubuntu 22.04/24.04 server.
# Run from the repository root as a sudo-capable user:
#   sudo bash deploy/setup-ubuntu.sh medicore-example.duckdns.org
set -euo pipefail

DOMAIN="${1:-}"
if [[ -z "$DOMAIN" ]]; then echo "Usage: sudo bash deploy/setup-ubuntu.sh <domain>" >&2; exit 1; fi
if [[ $EUID -ne 0 ]]; then echo "Run with sudo." >&2; exit 1; fi

REPO="$(cd "$(dirname "$0")/.." && pwd)"
APP=/opt/medicore
DATA=/var/lib/medicore
CONF=/etc/medicore

# 1. Node.js 22.13+ (the app uses the built-in node:sqlite module, no npm packages).
need_node=1
if command -v node >/dev/null 2>&1; then
  if node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=13)?0:1)'; then need_node=0; fi
fi
if [[ $need_node -eq 1 ]]; then
  apt-get update -y
  apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
node -e 'const [a,b]=process.versions.node.split(".").map(Number); if(!(a>22||(a===22&&b>=13))){console.error("Node 22.13+ required");process.exit(1)}'

# 2. Caddy (HTTPS reverse proxy with automatic certificates).
if ! command -v caddy >/dev/null 2>&1; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y
  apt-get install -y caddy
fi

# 3. Service account, folders and code.
id medicore >/dev/null 2>&1 || useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin medicore
install -d -o root -g root -m 755 "$APP"
rsync -a --delete --exclude data --exclude .git --exclude node_modules "$REPO/" "$APP/" 2>/dev/null || cp -a "$REPO/." "$APP/"
install -d -o medicore -g medicore -m 750 "$DATA" "$DATA/data"
install -d -o root -g root -m 755 "$CONF"

# 4. Configuration (kept out of the repository).
install -m 644 "$REPO/deploy/libre.config.json" "$CONF/libre.config.json"
if [[ ! -f "$CONF/medicore.env" ]]; then
  install -m 600 -o root -g root "$REPO/deploy/medicore.env.example" "$CONF/medicore.env"
  echo "Created $CONF/medicore.env. Fill in the WhatsApp and AI values before relying on them."
fi

# 5. Service and proxy.
install -m 644 "$REPO/deploy/medicore.service" /etc/systemd/system/medicore.service
sed "s/medicore-example.duckdns.org/$DOMAIN/" "$REPO/deploy/Caddyfile" > /etc/caddy/Caddyfile
systemctl daemon-reload
systemctl enable --now medicore
systemctl restart caddy

# 6. Firewall: SSH, HTTP and HTTPS only. The app port stays on localhost.
if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH || true
  ufw allow 80/tcp || true
  ufw allow 443/tcp || true
  ufw --force enable || true
fi

echo
echo "Done. Check the service:   systemctl status medicore --no-pager"
echo "Open:                      https://$DOMAIN"
echo "First visit creates the administrator account."
