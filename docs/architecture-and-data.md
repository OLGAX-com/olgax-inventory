# Architecture, integration, and data model

## Planned architecture versus code

The sources propose a React/Vite/TypeScript single-page client, ASP.NET Core Web API, PostgreSQL with EF Core, and ASP.NET Core Identity/JWT. SignalR chat/notifications, barcode libraries, report exporters and Docker deployment are planned or proposed integrations. Exact runtime, packages, deployment host, email provider and API routes are not settled by the SRS. [IR Ch. 3, PDF pp. 18–21; PRES p. 10; SRS §§2.4, 3.3–3.4, PDF pp. 9, 11–12; §9, pp. 45–46]

At repository commit `dcab646`, code contained a React login scaffold and one .NET API with Identity/JWT and an initial **Identity** migration. This is a time-specific code observation, not evidence that the full ER model below exists. Reinspect code on each new task. PRES p. 10 proposed “.NET 8 or 9,” but the team confirmed .NET 10 on 2026-10-22; the API project now targets `net10.0` with compatible EF Core 10 packages. Hosting choices in SRS TBD-17 remain open. [CODE `src/backend/Aurevix.Api/Aurevix.Api.csproj`; PRES p. 10; SRS TBD-17, PDF p. 57; team decision supplied in chat]

## Cross-module handoffs

| Handoff | Intended interaction | Source/status |
| --- | --- | --- |
| Branch → Warehouse | Branch requests stock; warehouse evaluates, dispatches; branch records receipt. | Baseline flow, but StockRequest identity/status storage is open. [SRS §§4.3, 4.6, PDF pp. 16–18, 23–26; TBD-07, p. 56] |
| Warehouse → Purchasing | Warehouse balance, thresholds and incoming quantities inform purchasing requirements. | Shortage visibility baseline; exact replenishment formula open. [SRS §4.4, pp. 18–19; §9.2, p. 46; TBD-11, p. 56] |
| Purchasing → Supplier | Authorized purchase order dispatch, supplier response, proposal/quote and order-linked communication. | Baseline; SENT/Ordered/ACCEPTED mapping and exceptional transitions open. [SRS §§4.4–4.5, pp. 19–23; TBD-05/06, p. 55] |
| Supplier → Warehouse | Supplier reports delivery; warehouse staff records accepted/rejected physical goods and movements. | Distinct events; supplier status alone does not post stock. [SRS §§4.5–4.6, pp. 23–26; BR-04/05/14, pp. 33–35] |
| Shared auth/reporting | API checks roles and location/supplier scope; reports use permitted data and consistent filters. | Baseline; permission matrix and metrics definitions open. [SRS §§4.1, 4.8, pp. 13–14, 28–29; TBD-03/22, pp. 55, 58] |

## Logical ER vocabulary, not migration instructions

The proposed diagram groups entities into access (`User`, `Role`, `Permission`, junctions and audit), catalogue/organization (`Branch`, `Warehouse`, `Product`, `ProductVariant`, category/brand/unit), stock/location (`StorageLocation`, `Bin`, `StockBalance`, `BinStock`, `StockMovement`), transfers/counts/adjustments, purchasing/supplier, and receipts/communications. The SRS lists these as **visible in the supplied model**, not as tables verified in PostgreSQL. [SRS §8.1–8.2, PDF pp. 40–41; ER p. 1]

Purchasing-centered relationships that the SRS states explicitly:

- One `Supplier` can have many `PurchaseOrder` records; each order has many `PurchaseOrderLine` and `PurchaseOrderStatusHistory` records.
- `SupplierProduct` joins a supplier to a `ProductVariant`; `SupplierPrice` carries quoted price and validity context.
- A `StockBalance` is identified by `Warehouse` + `ProductVariant` in the proposed ER; `BinStock` represents separate bin quantities.
- Each `GoodsReceiptLine` references a `GoodsReceipt` and PO line, allowing accepted and rejected quantities to be tracked separately.
- `StockMovement` is intended as an append-only record tied to variant, warehouse and a source event; exact source-reference cardinality/optionality is **unverified**.

[SRS §§8.3–8.4, PDF pp. 42–44; UML pp. 22–23]. The class diagram describes object behavior, not physical SQL constraints; user-role and role-permission assignments use junction tables in the ER interpretation. [SRS §8.5, p. 45]

Do not convert the diagram directly into EF migrations yet. The SRS flags missing/uncertain `StockRequest`, reservation, batch/expiry, price snapshot and transaction/expense representations. The one-page ER export is too dense for reliable extraction of every FK, uniqueness rule and nullable field. [SRS §8.4, p. 44; Appendix C TBD-07–09, TBD-12, TBD-21, PDF pp. 56–58]

## Diagram guide

`UML_Merged.pdf` pp. 1–4 show Purchasing sequences (shortage review, supplier comparison, PO creation/approval and purchasing cost flow). Its p. 22 is the ER drawing, p. 23 the class diagram, p. 24 the use-case overview and pp. 25–26 activity diagrams. These views explain intended interactions and responsibilities; they do not independently settle database constraints or permission grants. For crowded ER/class labels, use the SRS textual §8.4 (PDF p. 44) and confirm details with the team before migration work.
