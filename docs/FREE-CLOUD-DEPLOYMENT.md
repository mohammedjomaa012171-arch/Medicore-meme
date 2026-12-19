# MediCore CMMS on a free cloud server

This guide puts MediCore on an always-on server with HTTPS, so the WhatsApp
webhook can reach it. The app stores its data in a single SQLite file, so the
server needs a **persistent disk** and must stay running. Serverless or
sleeping free tiers are not suitable.

## Which free option

| Option | Fit | Limits to know |
| --- | --- | --- |
| **Oracle Cloud Always Free (Arm, Ubuntu)** — recommended | Best fit: always on, persistent disk | Arm allowance is currently **2 OCPU and 12 GB** in total. Instances above the limit are stopped until resized. The home region is chosen at sign-up and cannot be changed. Arm capacity is sometimes unavailable ("out of host capacity"), so try another time or region. |
| **Google Cloud Free Tier (e2-micro, Ubuntu)** — backup choice | Always on with a persistent disk | One e2-micro per month in **us-west1, us-central1 or us-east1**. 30 GB standard disk and 1 GB of outbound transfer from North America per month. 1 GB of RAM is enough for this app but leaves little room. |

Free tiers change. Check the current limits in the provider's console before you
rely on them, and keep the monthly backup copy described below.

## What you need

1. A domain name. A free DuckDNS name (`yourname.duckdns.org`) works: create it
   at duckdns.org and point it to the server's public IP.
2. An Ubuntu 22.04 or 24.04 VM with a public IPv4 address.
3. Ports **80 and 443** open to the internet in the cloud firewall. Oracle
   uses security lists or network security groups, and Google uses VPC firewall
   rules. Open **22** only for your own IP if you can.

## Install

On the server, as a user with sudo:

```bash
git clone https://github.com/mohammedjomaa012171-arch/Medicore-meme.git
cd Medicore-meme
git checkout feature/medicore-whatsapp      # or main, once merged
sudo bash deploy/setup-ubuntu.sh yourname.duckdns.org
```

The script:
- installs Node.js 24 (the app needs 22.13 or later),
- installs Caddy, which obtains and renews the HTTPS certificate,
- creates a `medicore` system user, copies the app to `/opt/medicore`, and keeps data in `/var/lib/medicore`,
- writes the server config to `/etc/medicore/libre.config.json` and an env template to `/etc/medicore/medicore.env`,
- starts the `medicore` service and opens only SSH, HTTP and HTTPS.

Review the script before you run it. The Node and Caddy installers are
downloaded from their official sources.

## Add the secrets

Edit `/etc/medicore/medicore.env` (root only, mode 600) and fill in the
WhatsApp values and, if you want free conversation, the OpenAI key. Then:

```bash
sudo systemctl restart medicore
```

Never put these values in the repository or in a chat.

## Check it works

```bash
systemctl status medicore --no-pager
curl -s https://yourname.duckdns.org/api/health      # expect {"ok":true,...}
```

Open `https://yourname.duckdns.org` in a browser. The first visit creates the
administrator account.

Then, in Meta's webhook settings, use
`https://yourname.duckdns.org/api/whatsapp/webhook` as the callback URL.

## Backups

The app keeps its own daily backups in `/var/lib/medicore/data/backups`, 14 of them.
Those files stay on the same disk, so also copy them off the server regularly.
For example, from your own computer:

```bash
scp -r user@yourname.duckdns.org:/var/lib/medicore/data/backups ./medicore-backups
```

Test a restore on a second machine before you need it.

## Updating

```bash
cd Medicore-meme && git pull
sudo bash deploy/setup-ubuntu.sh yourname.duckdns.org   # copies code; keeps data and secrets
```

## Things to watch

- Oracle may reclaim or stop idle Always Free instances. Check the provider's
  current policy and keep the server in use.
- Free tiers can change or end. Keep the backups off the server.
- The app listens only on `127.0.0.1:8080`. Caddy is the only public entry point.
