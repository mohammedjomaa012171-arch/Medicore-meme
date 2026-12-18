# MediCore hospital QR labels and print station

## Purpose

The QR label workflow is part of MediCore MEME's existing asset-label feature. It does not create a separate application or require each department to own a printer.

## Roles and workflow

1. A biomedical engineer or technician opens **Assets → Print labels** from a phone or computer.
2. The user chooses the asset list, label code type, QR destination, label size, quantity per asset and priority, then submits a print request.
3. MediCore captures the requester's name from the authenticated account. The requester cannot overwrite the identity recorded in the audit trail.
4. A supervisor or administrator approves or rejects the request.
5. The shared hospital print-station operator signs in on the Windows workstation, opens **Hospital Print Station**, starts an approved job and opens its print-ready label sheet.
6. The operator prints through the Windows printer driver and browser print dialog, then confirms completion in MediCore.
7. Reprints of completed requests require supervisor or administrator approval. Status changes are audited.

Requesters can submit jobs from their phones without a printer. Physical printing takes place at the shared station, normally in the Biomedical Engineering Department.

## Shared Windows print station

- Use a fixed Windows PC at the Biomedical Engineering Department or another agreed hospital location.
- Install the manufacturer's Windows driver for a supported thermal-transfer label printer.
- Connect the printer by USB or the hospital LAN; Windows must be able to print a test label before MediCore is used.
- Open MediCore in a supported browser using the hospital's stable internal URL. Configure **Settings → Public URL** to the same reachable URL so QR codes do not point to localhost.
- Sign in with an authorized operator account. Open **Assets → Hospital Print Station**.
- The operator starts the approved request, opens the print-ready label page, checks the selected label stock and page size, prints, and confirms completion.

The system generates the QR/barcode in the browser. It does not silently print to a phone or attempt to bypass Windows/browser print controls. The browser print dialog is the handoff to the physical printer.

## Label material for hospital conditions

Recommended starting specification for sample evaluation:

- **Face stock:** industrial PET/polyester; consider polyimide only where the device surface is exposed to higher temperatures and the supplier confirms suitability.
- **Adhesive:** permanent acrylic; use high-tack acrylic only where the device housing and supplier permit it.
- **Ribbon:** resin thermal-transfer ribbon matched to the printer and face stock.
- **Protection:** clear protective laminate where repeated wiping or abrasion is expected.

Before bulk purchase, print sample labels and test them on representative device housings. Validate adhesion, readability and edge lift after exposure to the hospital's actual disinfectants and cleaning agents, moisture, abrasion and expected service temperature. Do not cover ventilation openings, controls, warnings, serial plates, electrical ratings, vents or manufacturer labels. Do not apply labels to surfaces where the manufacturer prohibits adhesives. A material is not considered approved until the hospital's biomedical engineering/IPC team completes and documents the sample test.

## QR contents and privacy

Use the configured MediCore portal URL with the asset tag, or asset-tag-only mode. Do not encode patient information, staff credentials, clinical notes or other sensitive data in the QR symbol. The QR should identify the equipment and lead to the appropriate MediCore workflow; access to restricted equipment records remains subject to login and role permissions.

## Configuration

Administrators configure these defaults under **Settings → Asset labels**:

- Code type: QR, Code 128 barcode or both.
- QR content: service-request URL or asset tag only.
- Label size.
- PET/polyester or approved alternate face stock.
- Adhesive type and resin ribbon.
- Protective laminate setting.
- Print-station name and physical location.

The print request stores a snapshot of the label specification so the operator can see which materials were requested even if defaults later change.

## Operational limitations

- A phone can submit and track a request but cannot physically print without a printer and print path.
- The Windows workstation and printer must be powered on, connected and configured by hospital IT/biomedical engineering.
- The browser print dialog requires the operator to select the correct printer, stock size, orientation and scaling. Use 100%/actual size where the printer and label stock require it.
- The software records operator confirmation; it cannot independently verify that a label physically emerged from the printer.
- Printer model, media width, adhesive chemistry and disinfectant compatibility must be validated at the hospital before deployment.
