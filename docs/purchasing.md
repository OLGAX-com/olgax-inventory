# Purchasing Manager requirements and workflow

This is the **requirements review baseline**. For what the code does today, see the [Purchasing module README](../src/frontend/src/modules/purchasing/README.md). The Purchasing Manager module is Member 3's scope in the work charts. [WORK PDFs p. 1; PRES p. 18]

## Responsibilities and screens

The Purchasing Manager reviews warehouse shortages and low-stock alerts, sees quantities already on order, compares suppliers by price/availability/history, requests or reviews quotations, evaluates suggestions and supplier proposals, creates and edits POs, obtains authorized approval, dispatches eligible orders, follows supplier responses/delivery and reviews costs/history. [STORIES, “Purchasing Manager User Stories” 1–12; ROLES p. 1; SRS §4.4, PDF pp. 18–21]

| Screen ID | Design purpose | Source |
| --- | --- | --- |
| P01 | Purchase Order Dashboard | SRS Table 3.1, PDF p. 11; Table B.3, pp. 53–54 |
| P02 | Low-Stock Notification Center | Same; UI Appendix C §C.5 |
| P03 | Purchasing Reports | Same |
| P04 | Create/Edit Purchase Order | SRS §4.4, pp. 19–20; UI Fig. C.20 |
| P05 | PO Details and Approval | SRS §4.4, pp. 19–20; UI Fig. C.21 |
| P06 | Supplier Catalog and Price Comparison | SRS §4.4, pp. 18–19; UI Fig. C.22 |
| P07 | Purchase Suggestions and Supplier Proposals | SRS Table 3.1, p. 11; UI Fig. C.23 |
| P08 | Purchase History and Supplier Performance | SRS §4.4, pp. 20–21; UI Fig. C.24 |

The live Figma file contains desktop and mobile Light/Dark frames with these names; see [design references](design-references.md). Illustrative metrics and controls in a screenshot are not independently approved business formulas.

## Purchase-order path and evidence status

1. **Identify need:** display warehouse shortfalls, reorder thresholds and relevant variants (**B**). Showing already ordered/incoming quantities as part of the need calculation is **V**; the formula is open (TBD-11). [SRS §4.4, PDF p. 18; UML purchasing sequence p. 1]
2. **Compare and communicate:** show suppliers, stated prices, quotation context and purchase history (**B**). Negotiation/request-message detail and preferred-supplier selection are **V** until the supplier contract is reconciled. [SRS §4.4, pp. 18–19; UML p. 2]
3. **Draft:** create a PO with supplier, destination warehouse, delivery requirements and one or more lines; save a valid new order as **Draft** (**B**). Detailed pricing validation is **V**. [SRS §4.4, p. 19; UML p. 3]
4. **Approve:** only an authorized actor may move an eligible Draft to **Approved**; record actor, time and status history (**B**). Editable states beyond Draft and exact approval grants need the final policy/matrix. [SRS §4.4, pp. 19–20; TBD-03/06, p. 55]
5. **Dispatch and track:** send only an appropriately approved PO to its selected supplier; retain supplier response and delivery updates linked to the order (**B**). The canonical order states are **Draft → Approved → Ordered → Partially Received → Received → Closed**. `SENT` and supplier `ACCEPTED` in sequence diagrams are events/alternate vocabulary needing mapping, not extra approved PO states. [SRS §4.4, p. 20; BR-01/02, p. 33; UML pp. 3–4; TBD-05/06, p. 55]
6. **Receive and report:** supplier delivery messages do **not** add warehouse stock. Warehouse staff records physical accepted/rejected goods; Purchasing sees order history, outstanding POs, supplier performance and cost summaries. Amount calculations and report metrics need final rules. [SRS §§4.4–4.6, pp. 20–25; §9.2, p. 46; TBD-12/13/22, pp. 57–58]

Do not implement rejection, amendment, cancellation, reopen, close eligibility, tax/discount/freight or rounding rules from mockups. They are unresolved in [open decisions](open-decisions.md). The sequence diagram shows a “Purchasing Transaction Database” but the ER overview does not clearly model a corresponding accounting record; this also needs reconciliation. [UML p. 4; SRS TBD-21, PDF p. 58]
