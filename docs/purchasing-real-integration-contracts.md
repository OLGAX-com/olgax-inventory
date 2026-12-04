# Purchasing REAL integration contracts

**Status: proposed integration requirements, not approved endpoint definitions.** No route names, database ownership, or cross-module permissions are established by this document. Match the owning module's existing API conventions when its owner approves the integration. Purchasing must not copy another module's master data into a second source of truth.

## Shared API expectations

Purchasing calls use the existing authenticated session. Each API must enforce role and record-level access on the server; client-supplied user IDs or role names are not authorization. Responses should use the repository's shared error format and stable IDs. List operations need agreed paging and filtering. Mutations need server validation, transaction boundaries, concurrency behavior, and audit semantics appropriate to the owning data.

Do not return a successful empty result when a source is unavailable. Return the agreed error with source context so REAL pages can show an explicit unavailable state. DEMO fixtures remain isolated from REAL adapters.

## Screen requirements and owning contracts

| Purchasing screen | Required source contract | Owner / open decision |
| --- | --- | --- |
| P01 Dashboard | Authenticated, visible PO list across the statuses allowed by policy; status and recorded event history; queue flags only when defined by server records. | Purchasing API; TBD-03/05/06. Current API returns the caller's Drafts only. |
| P02 Low-Stock Center | Product/variant and warehouse IDs, on-hand quantity, approved reorder threshold, and any reserved/incoming/open-order quantities used in prioritization. | Warehouse and Product owners; TBD-11. Do not calculate suggested quantities until the formula is agreed. |
| P03 Reports | Approved report definitions, permitted date/status/supplier filters, and complete records for each report. Monetary output needs agreed expense, receipt, currency, and rounding sources. | Purchasing/accounting coordination; TBD-12/21/22. Current REAL report is explicitly limited to Draft counts, lines, and quantities. |
| P04 Create/Edit | Stable selectable supplier, warehouse, product/variant, and unit IDs with display snapshots and active/selectable state. | Supplier, Warehouse, and Product/Admin owners. Current Development choices are fictional and not production master data. |
| P05 Details & Approval | Complete authorized PO detail, status history, actor/time audit data, and server-side approval eligibility/result. | Purchasing plus Administration authorization; TBD-03/05/06. Approval and transitions remain disabled until policy is agreed. |
| P06 Supplier Comparison | Supplier-owned offer/quotation records tied to stable product/variant IDs, quote revision, currency and price precision, availability, validity, and any approved delivery terms. A Purchasing-owned capture of an external quote is available as an interim record, but it is not Supplier-verified. | Supplier and Product owners; TBD-12. Taxes, freight, discounts, and final payable amounts require policy. |
| P07 Suggestions & Proposals | Branch-owned request/need identity and quantities, plus Supplier-owned proposal identity, status, revision, and referenced quotation. | Branch and Supplier owners; TBD-07/11/14. Purchasing may review only data the server authorizes. |
| P08 History & Performance | Authorized historical PO versions/status events, receipt timestamps and quantities, supplier deliveries, and approved performance definitions with source records. | Purchasing, Supplier, and Warehouse owners; TBD-05/06/13/22. Draft snapshots alone are not purchase history or performance evidence. |
| P09 Private Chat | Server-authorized contact search by username; conversation and message history; unread/read cursor; send acknowledgement and timestamps; authenticated live event contract if SignalR is adopted. | Shared authentication/chat and Supplier coordination; TBD-03/14. No cross-user demo delivery or end-to-end encryption claim. |
| P10 Profile & Settings | Identity/profile/security fields remain Administration-owned. Purchasing may persist only Purchasing-specific display, search, report-range and notification preferences for the current authenticated user. | Administration/authentication owner for identity. Purchasing-owned preference fields are isolated from profile and credential data. |
| P11 Delivery Tracking | Supplier-reported shipment events and references; separate Warehouse receipt/discrepancy records; authorized invoice metadata/document access and invoice state. | Supplier and Warehouse owners; TBD-13/14. Shipment events do not post stock; Purchasing remains read-only for receiving. |

## Implementation boundary

- Existing REAL endpoints under `api/purchasing/purchase-orders` support authenticated-user Draft reference lookup, list, create, retrieve, and update. The list is creator-scoped and the entity is Draft-only.
- P01 and P05 consume those persisted Draft records. P03 reports Draft activity only. P04 writes Drafts. These screens do not imply approval, sending, receipt, spend, or supplier-performance support.
- P06 has an interim Purchasing-owned quotation capture API at `api/purchasing/quotations`: authenticated `PurchasingManager` users can create, list, retrieve, update with an expected revision, and read immutable record history. Records store externally supplied Supplier/product IDs and display snapshots; they do not create master data, verify Supplier issuance, or provide Product/Supplier-authorized lookups. Unit prices and quantities use fixed precision and are serialized as decimal strings. No currency conversion, tax/freight/discount calculation, or automated winner selection is performed.
- P10 has a Purchasing-only preference API at `api/purchasing/preferences`, scoped to the authenticated Purchasing Manager. It does not read or write Identity profile, role, password or security fields. Notification preferences are stored choices only; they do not send notifications without the owning integrations.
- P02 remains dependent on Warehouse stock/threshold contracts: existing Warehouse APIs expose KPI summaries and targets, not product-by-warehouse stock, reserved quantity or replenishment data. P07 depends on Branch request and Supplier proposal feeds; its REAL view identifies those unavailable feeds and does not report their absence as an empty queue. P09 and P11 remain dependent on shared chat and Supplier/Warehouse APIs. The demo module remains separate.
- Do not use Administration-only master-data routes by widening their authorization from Purchasing. Request a role-approved read contract from the owner instead.
- Add database relationships only after ID types, ownership, delete behavior, and shared migration responsibility are agreed. Never edit an applied migration to retrofit a contract.
