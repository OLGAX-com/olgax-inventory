# Supplier Phase 2B — Delivery Notes and Digital Invoice Completion

**Status:** Implemented against the supplied Phase 2B acceptance request; awaiting owner review.

## Requirement traceability and source limits

| Requirement | Scope and outcome | Evidence / source status |
|---|---|---|
| FR-SUP-010 | Supplier delivery progression and order-associated delivery notes and invoices. Existing shipment progression and invoice issuance were retained. Persisted, printable Supplier delivery notes were added to the existing Order Tracking/details experience and are visible in the existing Purchasing Supplier inbox. | The Phase 2B request supplied for this task identifies FR-SUP-010 and its acceptance points. The exact FR-SUP-010 text from the SRS is **unavailable**: the SRS PDF/DOCX listed in `docs/README.md` is outside this repository and was not available in this session. `docs/requirements.md` summarizes Supplier responsibilities in SRS §4.5 but does not contain the FR-SUP-010 text. Full SRS conformance cannot be claimed from the summary alone. |
| FR-SUP-001, 002, 003 | Online Supplier application and onboarding are explicitly outside this implementation scope; accounts are provisioned administratively. | Owner scope decision in the supplied Phase 2B request. These are not claimed as implemented. |
| FR-SUP-009 | Order-linked communication is deferred to final integration. Shared Chat, its API, entities, navigation and UI were not changed. | Owner scope decision in the supplied Phase 2B request. FR-SUP-009 remains unimplemented/deferred. |

The requirement ID and detailed acceptance list above come from the supplied Phase 2B task text. The repository’s requirements guide remains a summary rather than the missing SRS source document.

## Existing functionality reused

- `SupplierController` and `SupplierPortalService` already enforce Supplier ownership for issued POs, maintain accepted-order shipment states, and expose Warehouse receipts separately.
- Supplier shipment updates remain Supplier-reported progress only. The delivery-note route does not call Warehouse receiving, create goods receipts, post stock, or confirm inspection.
- Invoice issuance remains in the existing endpoint and UI. Its existing eligibility checks require an accepted order, full Warehouse receipt, no reported returns, and no prior invoice. Issuance increments the order version and records the existing Supplier event/outbox notification.
- The existing HTML invoice review and browser print flow remain in place. Purchasing continues to read the Supplier order view through the existing Supplier inbox integration.

## Newly implemented delivery-note functionality

- Added authenticated `POST /api/supplier/orders/{id}/delivery-note`. It resolves the PO using the authenticated Supplier ID, rejects unknown or other-Supplier orders, requires `Accepted`, rejects an order after Warehouse receipt has started, and validates distinct positive line quantities against the remaining issued PO line quantities.
- Delivery notes persist an ID, unique human-readable reference, UTC issue time, PO link, Supplier and destination warehouse snapshots, and PO revision-line-linked product/SKU/unit/quantity snapshots. Multiple partial delivery notes can be recorded while the existing shipment workflow remains eligible; the cumulative documented quantity cannot exceed the PO line quantity.
- The existing Supplier order version protects against stale duplicate submissions. A successful issue increments that version; replaying the request with the old version returns conflict. The database also constrains positive quantities, unique document references, and unique line references within each note.
- Supplier workspace and Purchasing Supplier inbox data include delivery notes scoped through their existing Supplier/Buyer PO relationship.
- Existing Order Tracking order details provide small quantity controls and show persisted notes. Each note has a reviewable, printable HTML view using the existing browser print/Save PDF path. The controls use the existing Supplier styling and do not add navigation.

## Invoice behavior and document distinction

The invoice flow was preserved and verified rather than replaced. The API persists invoice issuance state and its order relationship through existing `SupplierOrder` fields; invoice values are displayed from the immutable released PO revision and Supplier order prices. The existing UI renders a printable invoice view.

The application does **not** persist an invoice PDF file. “Printable” means the user can review the generated HTML and invoke the browser print dialog, including “Save as PDF.” The supplied Phase 2B request states that an immutable stored PDF is not established as mandatory, so no file storage or new dependency was added. Delivery notes follow the same printable-view approach; their business records and line snapshots are persisted.

No tax, discount, freight, payment or accounting rules were introduced.

## UI changes

- Preserved all eight Supplier sidebar entries, labels and order.
- Added the delivery-note form and existing-style printable note within the current Supplier Order Tracking details modal.
- Added read-only delivery-note visibility to the existing Supplier inbox PO details used by Purchasing.
- No shared Chat, Purchasing navigation, Warehouse page, branding, or layout redesign was made.
- The browser acceptance run captured nine screenshots to a temporary test directory. They were not copied into the repository; no before/after pixel comparison was performed.

## API, database, authorization and business rules

- Added EF entities and an additive migration `20261220093824_SupplierDeliveryNotes` for `SupplierDeliveryNotes` and `SupplierDeliveryNoteLines` only. The migration was not applied to Neon or any other shared database.
- Supplier creation is role protected and scoped by authenticated Supplier ownership. Purchasing sees associated notes through its existing Buyer-scoped Supplier inbox; other Suppliers receive no order access.
- A delivery note is a Supplier declaration. Warehouse receipt, rejected quantities, inspection and inventory posting remain Warehouse-owned.
- Existing shipment and invoice behavior is unchanged. No new SRS transition, tax or fulfilment policy was added.
- The SRS’s detailed FR-SUP-010 text and any additional approved document-retention rules remain unavailable, as stated above.

## Verification

| Check | Result |
|---|---|
| `dotnet test ... --filter FullyQualifiedName~SupplierPortalTests` (Release) | **7 passed, 0 failed, 0 skipped.** Includes accepted/ineligible orders, Supplier ownership denial, cumulative partial-note quantities, stale duplicate replay, persistence to Supplier and Purchasing views, and assertion that note creation made no Warehouse receipt. Existing invoice eligibility, duplicate invoice and Warehouse return flow also passed. |
| `AUREVIX_SUPPLIER_BROWSER=1 dotnet test ... --filter FullyQualifiedName~SupplierBrowserTests` (Release, isolated SQLite) | **1 passed, 0 failed, 1 skipped.** The browser test exercised delivery-note creation and print view, Warehouse receipt separation, and existing invoice review/print. The PostgreSQL browser case was skipped because its opt-in flag and local isolated connection were not supplied for this run. |
| `npm run test:typecheck` | Passed. |
| `VITE_APP_MODE=real npm run build` | Passed. |
| `VITE_APP_MODE=demo npm run build` | Passed. |
| `dotnet ef migrations script 20261217021000_AddSharedChatClearCursor 20261220093824_SupplierDeliveryNotes ...` | Generated and inspected without applying it. SQL contains only the two new delivery-note tables and their indexes/constraints. |
| `node --check src/frontend/tests/supplier-real.browser.mjs` | Passed. |
| `git diff --check` | Passed before report creation; repeat before commit. |
| `npm test` | **Could not start:** Node 24 failed before test discovery with `uv_os_get_passwd returned ENOMEM`. No frontend unit tests ran. |

Builds retained the repository’s existing Vite warning about a JavaScript chunk above 500 kB. No dependency was installed. No real external email was sent.

## Scope decisions and Git baseline

- FR-SUP-001/002/003 online onboarding remains intentionally out of scope; Admin provisions Supplier accounts.
- FR-SUP-009 order-linked Chat remains deferred to final integration; shared Chat was untouched.
- Work began on `feature/supplier-delivery-documents` from local `feature/supplier-rfq-quotation` at `0d0f450` (the Supplier acceptance branch). The locally cached `origin/main` was `ee3e89e`. The acceptance commits were not ancestors of that cached `origin/main`, so this branch retains a dependency on the acceptance branch.
- GitHub was unreachable during this task. Therefore the prior acceptance PR’s live status and the current remote `main` tip could not be verified. No push, PR, merge, or shared database operation was performed.
- The nine pre-existing untracked Supplier reports were preserved and are not included in this report’s change set.

## Remaining limitations

- Full FR-SUP-010 SRS conformance remains unverified until the exact approved SRS requirement text is available.
- No immutable invoice or delivery-note PDF binary is stored; each document is rendered for review and browser printing from persisted business data.
- Delivery-note quantities are Supplier declarations and are not reconciled automatically with Warehouse accepted/rejected receipt quantities. Warehouse remains the authority for actual receipt and inventory.
- The PostgreSQL browser acceptance was not rerun in this task; only the isolated SQLite browser acceptance was run.
- Frontend unit tests did not run because Node 24 failed in OS user-information lookup before test discovery.

## Git status

The implementation is on `feature/supplier-delivery-documents`. Code and focused tests were committed locally as `36bf130` (`feat(supplier): persist printable delivery notes`). This report is a separate local documentation commit. No existing untracked report was staged or changed. No remote action is authorized or planned in this milestone.
