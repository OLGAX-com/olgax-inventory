# Supplier Phase 2A Completion Report

## Scope and baseline

- Branch: `feature/supplier-rfq-quotation`
- Starting HEAD: `ee3e89e8847bfcb5e74484b51a534d9179ab7156`
- Working tree before work: no tracked changes; the nine existing untracked Supplier reports were preserved.
- Starting tracked baseline matched the requested commit.
- No branch switch, push, merge, or remote operation was performed.

## Existing functionality verified

The implementation already contained the Supplier Real Mode lifecycle; this round did not introduce duplicate endpoints or tables.

- Purchasing draft references resolve to real registered Supplier users, active warehouses, and active canonical SKU records. The lifecycle test gets the reference choices, creates a draft with those IDs, and confirms the draft is absent from the Supplier workspace until issuance.
- The Purchasing Manager’s existing release endpoint publishes the latest owned revision with positive LKR unit prices. The immutable order revision and issued price records are separate from later drafts. Releasing the same order twice is rejected.
- The intended Supplier receives the issued PO and sees the buyer’s private draft notes excluded. Another Supplier cannot see or act on the order; the endpoint returns not found for the foreign order.
- Supplier response options are server-derived: Accepted, Needs clarification, On hold, and Unable to fulfil. Stale versions and unavailable transitions are rejected. The buyer workspace reflects participant events and notifications.
- Accepted orders expose the supported shipment progression. Invalid shipment states are rejected. Supplier shipment updates do not create warehouse receipts or write stock.
- Only an authorized user assigned to the destination warehouse can receive the issued order. Receipt quantities and SKUs are checked against outstanding issued lines; duplicate receipt attempts are rejected. Supplier views show linked receipts and return records.
- Warehouse return reporting is role restricted and bounded by received, unreturned quantity. Return records are linked to receipt lines and surfaced to the owning Supplier. No Supplier return acknowledgement, replacement, credit, or inventory movement contract exists in this workflow.
- Invoice eligibility requires an accepted order, matching full warehouse receipt quantities, no recorded returns, and no previous invoice. The invoice records issuance and notifies the buyer. An attempt before receipt and a replay after issuance are rejected. No tax, freight, or payment processing was added.
- Proposal draft, submit, buyer review, revision feedback, ownership isolation, version conflicts, and notifications are exercised by the existing lifecycle test. Offers remain a distinct Supplier-owned catalog concept with revisions; buyer-entered external quotations remain in Purchasing.
- Existing Supplier offer pagination, filtering and client ownership boundaries are covered by frontend tests. The two backend offer persistence tests require PostgreSQL and were skipped in this environment.

## Confirmed defects and changes

- Purchase Order metrics mixed padded and unpadded count values. A shared Supplier presentation helper now consistently renders counts as two digits (and leaves larger values intact).
- Empty Purchase Order, receipt and return tables reserved fixed heights and wide table widths despite having no rows. Supplier scoped CSS now sizes those cards to their content and removes unnecessary empty-table minimum widths.
- Return creation dates were presented under “Return Status.” The Supplier view now labels these values “Reported on” and uses a matching typed field.
- Sample return detail text implied a replacement/credit workflow that is not present in the API. It now says these outcomes are not tracked in this workflow. The dashboard proposal action now describes proposing a new product, distinct from publishing product offers.
- Added lifecycle assertions that duplicate PO release and replayed invoice issuance are rejected.
- Empty table messages expose status semantics to assistive technology.

## Files changed

- `src/backend/Aurevix.Api.Tests/SupplierPortalTests.cs` — duplicate release and invoice replay assertions.
- `src/frontend/src/modules/supplier/SupplierModule.tsx` — shared count formatting and clearer proposal copy.
- `src/frontend/src/modules/supplier/pages/LiveOperations.tsx` — shared count formatting.
- `src/frontend/src/modules/supplier/pages/SupplierPurchaseOrders.tsx` — consistent counts, truthful return labels/copy, and accessible empty states.
- `src/frontend/src/modules/supplier/services/presentation.ts` — shared Supplier count formatter.
- `src/frontend/src/modules/supplier/styles/supplier-purchase-orders.css` — compact empty-state sizing.
- `src/frontend/tests/supplier-real.test.ts` — count-format unit coverage.
- `SUPPLIER_PHASE_2A_COMPLETION_REPORT.md` — this report.

## API, database, and migration implications

- No API routes, request/response contracts, entity definitions, or migrations changed.
- No database update, reset, truncate, migration execution, or shared database connection was used.
- The test factory uses a fresh isolated SQLite in-memory database for the passing lifecycle verification. PostgreSQL tests require `AUREVIX_TEST_POSTGRES_CONNECTION`, which was not configured. The two PostgreSQL-only Supplier Offer tests were skipped; no shared Neon fallback was attempted.
- Supplier endpoints remain scoped to authenticated identities and server-authorized roles. Supplier users cannot invoke warehouse return reporting or warehouse receipt routes.

## Verification results

- Backend focused suite: `dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --filter "FullyQualifiedName~SupplierPortalTests|FullyQualifiedName~SupplierOfferTests" --no-restore` — **7 passed, 2 skipped, 0 failed**. Skips are the two PostgreSQL Supplier Offer tests.
- Supplier frontend/service tests — **10 passed, 0 failed**. The test process needed a process-local Node `os.userInfo()` override because this environment reports `uv_os_get_passwd returned ENOMEM`; no repository tooling was changed.
- Shared navigation/chat tests — **24 passed, 0 failed**.
- Frontend test TypeScript check — passed.
- Real Mode production build — passed.
- Demo Mode production build — passed.
- Both builds report the existing large-chunk warning (largest JavaScript bundle is approximately 1.64 MB before gzip).
- One overlapping build attempt failed while both builds concurrently cleared the shared `dist` directory. The builds were rerun sequentially and both passed.
- `git diff --check` — passed.
- Browser integration — not run. There is no Supplier browser test in the repository, no isolated PostgreSQL connection is configured, and no disposable authenticated lifecycle environment was available. Shared navigation and chat behavior was checked with their existing automated frontend tests, not represented as browser validation.

## Browser/manual end-to-end checklist

Run only against a disposable local PostgreSQL instance and generated identities; configure `AUREVIX_TEST_POSTGRES_CONNECTION` only with that isolated test server. Do not use Neon.

1. Create Supplier, Purchasing Manager, Warehouse Manager, and second Supplier test identities. Create an active warehouse, active product/SKU, and warehouse assignment.
2. Sign in as Purchasing Manager. Fetch PO references and create a draft using the registered Supplier, warehouse, and SKU IDs.
3. Sign in as Supplier and confirm the draft is absent. Issue it from the manager’s authorized release workflow with LKR prices; confirm it appears only in the intended Supplier account.
4. As Supplier, submit a response; replay a stale version; try an invalid shipment state; confirm the buyer sees valid response/shipment events.
5. Report dispatch as Supplier and confirm no warehouse receipt or stock change occurred. Confirm an unassigned Warehouse role cannot receive the order.
6. As the assigned Warehouse role, record a partial receipt and then the remaining quantity. Confirm duplicate and over-receipt attempts fail and Supplier sees only its linked receipt rows.
7. Record a bounded damaged or expired return as Warehouse. Confirm the Supplier can read it while another Supplier cannot, and that the Supplier cannot modify warehouse quantities or report the Warehouse return.
8. Confirm invoice issuance is unavailable until matching full receipt, rejected after a return exists, and succeeds exactly once for an eligible order. Confirm the Purchasing Manager sees the issued total.
9. Regression-check offers and proposal draft/revision/review, all eight Supplier navigation entries, SharedSidebar/SharedTopbar, chat, and light/dark/mobile layouts.

## Remaining blockers and limitations

- PostgreSQL provider-specific and browser lifecycle verification remain unexecuted pending an explicitly isolated PostgreSQL test connection and disposable browser test identities/runtime.
- No return acknowledgement, replacement/credit follow-up, return status state machine, or RFQ behavior was added; the relevant business policy is not represented by the existing workflow and must not be inferred here.
- Existing tests do not prove all UI breakpoints or color themes in an actual browser.

## Phase 2B RFQ integration proposal

Repository search found no RFQ entity, request workflow, or Supplier RFQ endpoint. P06 has an existing buyer-owned quotation capture workflow; Supplier offers are publishable catalog prices; Supplier proposals are product suggestions reviewed by a buyer. Keep all three separate.

Smallest integration to evaluate for Phase 2B:

- Supplier: add a Quotation Requests tab in the existing Proposal workspace, if the approved requirements and designs support it.
- Purchasing: extend the existing P06 Quotations workspace to create and track buyer-owned requests addressed to selected registered suppliers.
- Define an explicit shared request/response contract, visibility rules, expiry and revision semantics, and authorization before schema or endpoint implementation. Reuse SupplierDirectory and canonical SKU/warehouse references.
- Keep existing external quotations, published product offers, and product proposals unchanged and linked by their own concepts. Do not add an RFQ subsystem in Phase 2A.

## Commits and final status

- Implementation commit: `db14d9ac2755ca696607329cc8d67c8f50c332b9` (`fix: clarify supplier lifecycle states and empty views`).
- This report is committed separately as the documentation handoff; its commit hash is provided in the final response.
- Branch remains `feature/supplier-rfq-quotation`.
- Tracked working tree is clean. The nine pre-existing untracked Supplier Markdown reports remain unmodified and unstaged.
