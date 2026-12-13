# Installing MediCore on a phone

MediCore is a responsive web application with an installable Progressive Web App (PWA) shell.

## Requirements

- Deploy the complete MediCore server to a host reachable by the phone.
- Serve it over HTTPS (required by Android Chrome and iOS web-app installation; localhost is for development only).
- Keep the Node.js server and its SQLite database running on the host. The PWA is a client, not a standalone APK.
- Do not publish a static GitHub Pages copy: MediCore needs its server-side API and database.

## Android

1. Open the deployed HTTPS MediCore address in Chrome.
2. Sign in using your facility account.
3. Open Chrome's menu and choose **Install app** or **Add to Home screen**.
4. Confirm. The MediCore icon will appear on the home screen.

## iPhone / iPad

1. Open the deployed HTTPS address in Safari.
2. Tap **Share**, then **Add to Home Screen**.
3. Confirm the name and tap **Add**.

## Offline behavior and data safety

The service worker caches only the application shell and static assets to make the interface load more reliably. API requests, credentials, patient/facility data, work orders and all authenticated responses are deliberately excluded from caching. Live functions require a connection to the MediCore server.

## Current deployment status

This repository does not contain a public production server URL or a signed Android APK. A working install link can be shared only after the server is deployed to an HTTPS domain and its database is initialized.
