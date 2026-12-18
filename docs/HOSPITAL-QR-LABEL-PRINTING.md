# MediCore hospital QR label printing

## Workflow

1. A biomedical engineer selects equipment in **Equipment → Print labels** on a phone or computer.
2. The engineer chooses the label format, dimensions, copies per asset and priority, then submits a request.
3. MediCore records the signed-in requester, selected asset IDs, owning facility and authorized department IDs, quantity, priority, station and a snapshot of the media specification.
4. Only an administrator or supervisor authorized for that same facility can approve or reject the request.
5. The authorized manager starts the job on the shared Windows print workstation. The print preview is available only for an approved job that has started.
6. The operator chooses the installed printer in the Windows/browser print dialog, prints, then confirms completion. MediCore records the operator, time, station and reprint count.

A QR request from a phone does not require a printer on the phone. Physical printing is done later at the hospital's managed Windows workstation.

## Facility and department access

Every new request is associated with exactly one facility. A request cannot mix assets from multiple hospitals. Local administrators and supervisors see, approve, reject and print only requests belonging to their home facility. A global system administrator can oversee all facilities. Technicians can see only their own requests, and only while every asset in the request remains within their current department access.

The API repeats these checks for queue listing, print preview and every state-changing action. Hiding controls in the browser is not an authorization mechanism. Historical requests from an earlier build are backfilled only when all referenced assets resolve to one facility; ambiguous requests remain unassigned and hidden until reviewed.

## Hospital print station

- Select one managed Windows PC at Biomedical Engineering or Clinical Engineering.
- Install the manufacturer's Windows driver for the supported thermal-transfer label printer.
- Connect by USB or the hospital's approved wired network.
- Configure label width, height, gap/black mark and print darkness in the Windows driver.
- Sign in to MediCore with an authorized administrator/supervisor account and open **QR label print requests**.
- Set the station name in **Settings & Backups → Asset labels**.
- In the browser print dialog, select the installed printer and verify paper size, 100% scale, orientation and margins. Disable browser headers and footers.

MediCore does not silently dispatch jobs to an arbitrary printer. The operator explicitly selects the printer; Windows and its driver handle physical output.

## Label material for hospital conditions

A procurement starting point is industrial PET/polyester face stock, permanent acrylic adhesive and a compatible thermal-transfer resin ribbon. Consider a compatible clear overlaminate for surfaces that are wiped frequently, provided it does not reduce QR readability.

There is no universal label guaranteed to resist every hospital disinfectant. Test samples on representative equipment surfaces using the hospital's actual cleaning agents, moisture, heat and repeated wiping cycles. Check edge lift, residue, fading, abrasion and QR scan reliability before bulk purchase. Ask the supplier for documented chemical resistance for the exact face-stock/adhesive/ribbon combination.

## QR content and deployment

QR codes are generated locally using the bundled LibreQR encoder. Configure the QR to contain the service-request portal URL or the asset tag. For phone-camera scanning, use the stable MediCore URL reachable on the hospital network; do not encode localhost or a temporary developer address.

Physical printer compatibility, media dimensions, adhesive performance and disinfectant resistance require on-site validation before operational use.
