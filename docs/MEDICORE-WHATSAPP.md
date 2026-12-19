# MediCore CMMS on WhatsApp

MediCore can answer read-only questions over WhatsApp through the official
WhatsApp Cloud API (Meta). Only the phone numbers you list in `WHATSAPP_ALLOWED_NUMBERS` can talk to it.
All other numbers get no reply. The list is empty by default, so nobody can
use the bot until you add numbers.

## What it can do

| Message | Reply |
| --- | --- |
| `status` / `الحالة` | Open work orders, high or critical ones, assets out of service |
| `asset RGH-00012` / `أصل RGH-00012` | Device, status, department, room and its open work orders |
| `RGH-00012` or a serial number | Same as `asset …` |
| `help` / `مساعدة` or anything else | The command menu |

Replies never change records and never include patient data. Every query is
written to the audit log as `whatsapp-query`.

## One-time setup (Meta side)

These steps need your own Meta account. The server cannot do them for you.

1. Create an app at developers.facebook.com, type **Business**, and add the
   **WhatsApp** product.
2. Under WhatsApp → API Setup, add the phone number you want to use, or use
   the test number Meta provides for development. Note the **Phone number ID**.
3. Create a permanent system-user access token with `whatsapp_business_messaging`
   and `whatsapp_business_management` permissions. Temporary tokens expire in 24 hours.
4. Under App settings → Basic, copy the **App secret**.
5. Under WhatsApp → Configuration → Webhook, set:
   - Callback URL: `https://<your-server>/api/whatsapp/webhook`
   - Verify token: any long random string you choose (this becomes `WHATSAPP_VERIFY_TOKEN`)
   - Subscribe to the **messages** field.
6. Under WhatsApp → API Setup, add each allowed number as a recipient and
   verify it with the code Meta sends. In development mode only verified
   recipients can receive replies.

The webhook must be reachable over **HTTPS** from the internet. Use the
reverse proxy or HTTPS setup from `docs/REMOTE-ACCESS.md`.

## Server configuration

Set these environment variables on the server (for Windows, in the service
or start script; never commit them to the repository):

| Variable | Purpose |
| --- | --- |
| `WHATSAPP_VERIFY_TOKEN` | Must match the token typed in Meta's webhook page |
| `WHATSAPP_APP_SECRET` | Used to check the signature of every delivery |
| `WHATSAPP_ACCESS_TOKEN` | System-user token used to send replies |
| `WHATSAPP_PHONE_NUMBER_ID` | The sending number's ID from API Setup |
| `WHATSAPP_ALLOWED_NUMBERS` | Comma-separated numbers allowed to use the bot, with country code, e.g. `249121716831,15550001111`. Empty by default (nobody allowed) |
| `WHATSAPP_API_VERSION` | Optional. Defaults to `v21.0` |

Check the setup as an administrator: `GET /api/whatsapp/status` returns
`configured: true` once all four required values are present. It never
returns the secrets.

## Security notes

- Requests without a valid `X-Hub-Signature-256` header are rejected with 401.
- The GET handshake only answers when the verify token matches.
- Only allow-listed numbers receive a reply; other senders are ignored.
- The webhook is the one API route exempt from the `x-libre` header check,
  because Meta cannot send that header. Signature checking replaces it there.
- Replies are capped at 3,500 characters and inbound text at 300 characters.
- Rate limits: 600 deliveries per minute per IP.

## Limits

- It answers commands only. Free-text engineering questions get the menu
  rather than an AI answer; the in-app AI assistant is still the place for those.
- It cannot create, close or edit work orders from WhatsApp.
- Meta only allows free-form replies within 24 hours of the owner's last
  message. Outside that window Meta requires a pre-approved template, which
  this version does not send.
