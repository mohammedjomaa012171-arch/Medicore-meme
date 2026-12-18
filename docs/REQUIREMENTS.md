# MediCore — Windows System Requirements

Copyright © 2026 CreativeMed LLC. MediCore is licensed under the GNU AGPL v3.0 or later.

MediCore is a self-hosted web application. One Windows computer on your hospital network runs the program and stores the database. Staff use a normal web browser on PCs, phones and tablets.

## 1. Server software

| Item | Requirement |
|---|---|
| Runtime | Node.js 24 LTS or later (minimum 22.13), downloaded from https://nodejs.org. No database server or npm packages are required. |
| Database | Built in (SQLite, included in Node.js), stored in `data/libre.db`. |
| Operating system | Windows 10/11 or Windows Server 2016 and later. |
| Internet access | Not required for normal local-network operation. Internet is needed only for software updates, optional Device Lookup, email relay or remote-access services. |

## 2. Server hardware

| Deployment size | Assets | Concurrent users | CPU | RAM | Disk |
|---|---:|---:|---:|---:|---:|
| Small department / evaluation | up to 5,000 | up to 10 | 2 cores | 4 GB | 20 GB free |
| Hospital | up to 25,000 | up to 50 | 4 cores | 8 GB | 100 GB free |
| Multi-facility system | up to 150,000 | up to 200 | 8 cores | 16 GB | 250 GB+ free |

An SSD and UPS are strongly recommended. Keep the database folder on a local disk, not a network share. A fixed IP address or DNS name is recommended.

## 3. Network

| Item | Requirement |
|---|---|
| Port | TCP 8080 by default, or TCP 443 when HTTPS is enabled. |
| Firewall | Allow inbound traffic from the hospital networks that use MediCore. |
| Bandwidth | Minimal for normal pages; attachment sizes vary. |
| Outbound | Optional Device Lookup uses HTTPS to `api.fda.gov`. Email reports require access to the hospital SMTP relay. |

## 4. HTTPS and remote access

Use HTTPS whenever MediCore is reachable beyond a trusted isolated network. Phone camera scanning also requires HTTPS (or localhost). HTTPS can be provided by the built-in server certificate support or by an approved Windows-compatible reverse proxy such as IIS with Application Request Routing or Caddy.

For remote staff access, use the hospital VPN or an approved secure tunnel. Do not expose the application directly to the public internet without HTTPS, access controls and an IT security review.

## 5. Client devices

| Device | Requirement |
|---|---|
| Desktop / laptop | Current Chrome, Edge, Firefox or Safari. |
| Phones / tablets | iOS 16+ Safari or Android 10+ Chrome. |
| Barcode scanning | USB or Bluetooth keyboard-wedge scanner; phone camera scanning works over HTTPS. |
| Label printing | Any printer available to the browser. QR and Code 128 labels are supported. |

## 6. Backup and recovery

MediCore creates daily backups in `data/backups/` and keeps 14 copies by default. Copy backups to separate protected storage regularly. To restore, stop the MediCore scheduled task, replace `data/libre.db` with a backup copy, then start the task.

## 7. Security and compliance

* Use Windows security updates, endpoint protection, disk encryption (BitLocker), HTTPS and restricted accounts.
* Passwords use scrypt hashing; accounts lock after repeated failed sign-ins.
* Changes, logins, signatures, exports and attachments are recorded in the audit trail.
* Do not store patient health information unless the facility has separately approved and secured that use.
* MediCore supports compliance documentation but does not by itself establish compliance with any standard.
