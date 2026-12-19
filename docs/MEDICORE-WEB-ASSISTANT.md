# MediCore AI in the web app

Open **Chat with MediCore AI** in the sidebar (Engineering tools). You can ask questions
in Arabic or English about open work orders, equipment that is out of service, overdue
preventive maintenance, and recent activity.

## What it can see

- Only what your account can already see. The snapshot is built with the same
  permission and facility/department scope checks as the rest of the system.
- Viewers see work orders, assets and schedules they may read. The activity log is
  included only for administrators and supervisors.
- Patient names, medical record numbers and contact details are refused before anything
  is sent, and they are not part of the system snapshot.

## What it can change

It can **propose** up to three changes, and only two kinds:

- Create a work order (type, priority and problem text).
- Set an asset's status to Active, In Service, Out of Service or Awaiting Parts.

A proposal changes nothing until you press **Confirm** on its card. When you confirm,
the server checks your role, your scope and the values again, then makes the change
through the normal record rules. Each confirmed change is written to the audit log with
the words "proposed by MediCore AI, confirmed by <you>".

It cannot complete, close or delete work orders, sign anything, or change users,
settings, procedures or test records.

## Setup

The chat needs an OpenAI-compatible key on the server:
`MEDICORE_AI_API_KEY` or `OPENAI_API_KEY` (optional `MEDICORE_AI_MODEL`).
Without a key the screen says the assistant is not configured, and no data leaves the server.

Questions and the snapshot are sent to the model provider when a key is set. Do not use
the chat for patient information.
