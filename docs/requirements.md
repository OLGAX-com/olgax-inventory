# Requirements, roles, and module scope

## Product boundary

AUREVIX is a centralized web inventory system for multiple branches, warehouses, purchasing staff, and external suppliers. It covers shared product data, inventory movements, purchase orders, supplier collaboration, notifications, audits and reports. Sales-related stock reductions are recorded; a complete POS, checkout and payment system is excluded. Average-cost valuation is the review baseline; FIFO is optional. **Baseline**, not proof of implementation. [SRS §1.4, PDF p. 7; §§2.1–2.2, p. 8; business rules, pp. 33–35; PRES pp. 4–8]

The SRS review candidate lists 39 **screen groups**: Administration 10, Branch 5, Purchasing 8, Warehouse 8 and Supplier 8. These are design coverage, not 39 completed routes or evidence of formal sign-off. [SRS §1.4, PDF p. 7; §3.1, pp. 10–11]

## Roles and responsibilities

The seven primary system roles are below. These descriptions give *responsibility and intended data scope*, **not** a complete grant matrix. A read-only/additional-staff class is only proposed. [SRS Table 2.1, PDF pp. 8–9; ROLES pp. 1–2; PRES p. 8]

| Role | Intended responsibilities | Scope/qualification |
| --- | --- | --- |
| Admin | Users, roles, branch/warehouse setup, catalogue, central reports and audits | Organization-wide operations need specific permissions. |
| Branch Manager | Assigned branch stock, low-stock review, requests, adjustments, damaged/expired goods and staff activity | Branch-scoped. |
| Branch Staff | Scan/enter identifiers, receive branch stock, record damage/expiry | Assigned branch only. |
| Purchasing Manager | Requirements, supplier comparisons/quotations, PO drafts, eligible approval/dispatch, delivery and cost tracking | Approval is a **distinct authorization**, not automatic from the role name. |
| Warehouse Manager | Stock and storage, branch request review, transfers, counts and adjustment decisions | Warehouse-scoped. |
| Warehouse Staff | Scan/enter goods, record accepted/rejected receipt quantities and stock changes | Assigned warehouse only. |
| Supplier | Onboarding, own catalogue/prices, addressed POs, responses, delivery updates, invoices and order-linked chat | Isolated to the supplier organization. |

The work charts allocate Admin, Branch, Purchasing, Warehouse and Supplier modules to Members 1–5 respectively. Shared identity, product IDs, warehouse IDs and integration contracts require coordination across these owners. [WORK, both PDFs p. 1; SRS §2.5, PDF p. 9]

## Functional review baseline

- **Identity and access:** authenticate active accounts; load assigned roles/permissions; support account administration and password journeys; apply branch, warehouse and supplier scope in API queries. A complete permission matrix is still missing. [SRS §4.1, PDF pp. 12–14]
- **Administration/catalogue:** manage branches, warehouses, categories, brands, units, products and variants; validate SKU/barcode uniqueness under the final rule; audit important changes. [SRS §4.2, pp. 14–16]
- **Branch:** show authorized stock/low-stock, record sales-linked reductions, request warehouse stock, track outcomes, receive goods with scan or manual entry, and record damage/expiry. [SRS §4.3, pp. 16–18; STORIES, “Branch Manager” and “Branch Staff”]
- **Purchasing:** assess requirements and pending orders, compare suppliers, create Draft POs, seek authorized approval, dispatch approved orders, track supplier responses/delivery and report costs/history. Detailed classifications are in [Purchasing](purchasing.md). [SRS §4.4, pp. 18–21; STORIES, “Purchasing Manager”]
- **Supplier:** submit applications, offer products/prices, view only addressed POs, respond, send order-linked messages and report delivery progress. Supplier updates cannot by themselves confirm physical warehouse receipt. [SRS §4.5, pp. 21–23]
- **Warehouse:** manage locations, branch requests/transfers, counts, traceable adjustments, goods receipts and stock movement history. [SRS §4.6, pp. 23–26; STORIES, “Warehouse Manager” and “Warehouse Staff”]
- **Inventory/reporting:** maintain traceable movements and low-stock events; provide role-scoped dashboards and authorized PDF/Excel/CSV exports. Report formulas and some notification rules remain open. [SRS §§4.7–4.8, pp. 26–29]

## Quality and security constraints

Protected actions need **server-side authorization**, including location and supplier scoping; hidden buttons do not authorize or secure data. Password/reset material must not be disclosed in plaintext. Stock corrections must preserve the movement trail; invalid receipts must not change stock. Desktop/mobile and Light/Dark presentation are part of the design baseline. Numeric speed, availability and concurrency targets have **not** been approved. [SRS §§5.1–5.4, PDF pp. 30–33]

Some SRS entries are V, E or OPEN rather than baseline. Read their status and [open decisions](open-decisions.md) before treating detailed validation behavior as a rule. The SRS says no measured performance, completed integration or real customer dataset has been confirmed. [SRS PDF p. 2; §2.7, p. 10]
