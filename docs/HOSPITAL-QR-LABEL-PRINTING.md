# MediCore hospital QR label printing

## Workflow

1. A biomedical engineer opens Equipment → Print labels and filters the equipment records to be labelled.
2. The engineer chooses the QR/barcode format, label size, copies per asset and priority, then submits a print request.
3. MediCore records the signed-in user's full name and username, selected asset IDs, department summary, requested quantity, priority, timestamp, configured station name and a snapshot of the configured label-material specification. The requester cannot type or impersonate another requester; later Settings changes do not rewrite older requests.
4. An administrator or supervisor reviews the QR label print requests queue and approves or rejects the request.
5. On the shared Windows print workstation, an administrator or supervisor starts the approved job. Only then does MediCore authorize its print preview; asset IDs and copy counts are loaded from the approved request, not from editable URL parameters.
6. The operator prints using the printer selected in the Windows/browser print dialog, then returns to the queue and confirms completion. MediCore records the operator, time, station and reprint count. Reprints are explicitly recorded as separate events.

The queue and audit trail remain inside the MediCore application. A staff member using a phone does not need a printer: the phone submits the request; the label is printed later at the hospital print station.

## Set up the hospital print station

- Select one managed Windows PC at Biomedical Engineering, Clinical Engineering or the central equipment office.
- Install the manufacturer's Windows driver for the chosen thermal-transfer label printer.
- Connect the printer by USB or the hospital's approved wired network. Configure its default label width, height, gap/black mark and print darkness in the Windows driver.
- Sign in to MediCore on that workstation using an authorized administrator/supervisor account and open QR label print requests.
- Set the printer station name under Settings & Backups → Asset labels.
- Use the browser print dialog to choose the installed label printer and verify paper size, scale (100% / actual size), orientation, margins and stock type. Disable browser headers/footers.
- Keep the print workstation on the hospital LAN and use the stable hospital MediCore URL. Set Public URL in Settings to an address that staff phones can reach. Do not encode localhost or a developer's temporary address in QR labels.

MediCore does not silently send jobs to a printer or require a printer on each phone. The operator explicitly selects the printer in the browser dialog; the operating system and printer driver perform the physical printing.

## Label material for hospital conditions

Recommended procurement starting point:

- **Face stock:** industrial PET / polyester, not ordinary paper.
- **Adhesive:** permanent acrylic adhesive rated by its manufacturer for the actual device surface and cleaning conditions.
- **Printing:** thermal-transfer resin ribbon compatible with the PET face stock; use a resin grade specified by the label/ribbon supplier for chemical and abrasion resistance.
- **Protection:** consider a compatible clear overlaminate where repeated wiping or abrasion is expected, provided it does not reduce QR readability.
- **QR design:** high-contrast dark code on a white/light background with a clear quiet zone. Do not place the QR on seams, curved edges, vents, hot surfaces or removable covers.

There is no universal label that is guaranteed to survive every hospital disinfectant. Before bulk purchase, obtain samples and test them on representative device surfaces using the hospital's actual alcohol, chlorine, peroxide or other approved wipes/agents, moisture, heat and repeated cleaning cycles. Check edge lift, adhesive residue, fading, abrasion and QR scanning after the test. Ask the supplier for documented chemical-resistance data and compatibility of the exact face-stock/adhesive/ribbon combination.

## Deployment notes

- The app generates QR codes locally in the browser with the existing bundled LibreQR encoder; no external QR provider is used.
- QR content can be configured as the service-request portal URL or the asset tag. The URL option is recommended for phone-camera scanning and service requests.
- The existing label-size controls remain available: 2 × 1 in, 2.25 × 1.25 in, 3 × 2 in and Avery 5160 sheet labels.
- Physical printer compatibility, media dimensions and disinfectant resistance require on-site validation before production use.
