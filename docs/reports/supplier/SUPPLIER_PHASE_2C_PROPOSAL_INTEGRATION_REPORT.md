# AUREVIX IMS — Phase 2C Supplier Proposal Integration

**Branch:** `feature/supplier-proposal-integration`
**Baseline:** `e44fba7` — verified Phase 2B delivery-documents branch tip
**Status:** Implemented locally; ready for owner review. No push or PR was created.

## Requirement traceability

**FR-SUP-007 (SRS §4.5, page 156):** “The system shall accept proposed supplier order lines and store them under the source supplier proposal.”

**Verification criterion:** “Each proposal and its line items retain supplier and variant references.”

The exact FR-SUP-007 excerpt was supplied in the Phase 2C request. The original `IT_27_Team Lumina.pdf` was not available in the workspace for independent inspection; this report traces the supplied text and does not claim additional SRS wording.

### Confirmed gap

Before Phase 2C, `SupplierProposal` stored one serialized free-text `Offer` object. It had a supplier FK and existing Draft / Pending review / Revision asked / Approved / Rejected status flow, but no child proposal lines and no canonical `ProductSku` or variant relationship. Existing `SupplierOffer` and revision records did retain canonical SKU references, but they were separate from Supplier proposals and were not proposal lines.

## Existing functionality reused

- The authenticated `/api/supplier/proposals` workflow still owns Supplier creation and editing. Draft and “Revision asked” proposals are editable using the existing version token. Submission and buyer review keep the existing events, email outbox, statuses, and response history.
- Free-text proposals for products absent from the catalogue remain supported with the existing product description, price, MOQ, available stock, lead time, shelf life, price validity, and message fields.
- The existing Supplier product selector endpoint supplies active canonical SKU choices. Each choice now also returns its existing `VariantId` where the SKU represents a variant.
- Purchasing continues to use its existing P07 `SupplierInbox` and role-scoped `/api/purchasing/supplier-portal` data. The current proposal review controls and notification flow remain in place.
- Supplier offers, revisions, and Purchasing supplier-price comparison remain separate and unchanged.

## Implemented proposal-line design

`SupplierProposalLine` is a child of `SupplierProposal`. Each line has:

- A required `SupplierProposalId` FK to its source proposal. Supplier ownership is retained through the proposal’s existing `SupplierId` FK.
- A required `ProductSkuId` FK to the canonical SKU registry. The SKU’s existing `VariantId` records its catalogue variant when present.
- SKU, product name, and unit snapshots for durable review display.
- `ProposedOrderQuantity`, unit price in LKR, minimum order quantity, and optional supplier-reported available quantity.

Proposed order quantity, MOQ, and available quantity are separate values. Order quantity and MOQ must be positive integers; available quantity may be absent or zero. No rule requires proposed order quantity to be less than available quantity or equal to MOQ. The line price must be positive and use at most two decimal places. Available quantity uses the existing Supplier offer precision of up to three decimal places. No stock is reserved or changed.

The new optional `Lines` member preserves existing proposal API requests. Omitting it on an update leaves existing lines intact; the updated UI sends an explicit empty array when switching to the legacy new-product path. Lines are server-validated against active canonical product SKUs, duplicate SKUs within one proposal are rejected, and a line is only editable through its owning Supplier’s Draft or Revision asked proposal. Purchasing sees submitted proposal lines through its existing Buyer-scoped inbox.

## API and database changes

- Added additive migration `20261220113207_SupplierProposalLines` creating one child table. It adds proposal and ProductSku FKs, a unique proposal/SKU index, positive quantity/price/MOQ checks, and a nonnegative optional available-quantity check. The proposal FK cascades with its parent; ProductSku deletion is restricted.
- The migration does not change existing proposal rows, product catalogue rows, Supplier offers, Purchasing orders, or Warehouse data. No migration has been applied to PostgreSQL or Neon in this session.
- Supplier submission still records the existing proposal event and email outbox notification. Purchasing approval remains a proposal status decision only; it does not create a PO, issue an order, create a catalogue item, or change warehouse inventory.

## UI preservation

- The existing Proposal page now has a small proposal-type selector within the current form: the existing new-product form or existing catalogue SKU lines. The existing new-product fields and preview remain available.
- Catalogue line controls are within the existing form. The preview and My Proposals table show line products/SKUs; the existing buyer selector, draft/submit actions, history/details modal, and status workflow remain.
- The Purchasing proposal list/review remains in P07. Its existing Supplier Inbox details now show line product/SKU/variant ID, quantity, unit price, MOQ, and available quantity before the unchanged review decision controls.
- No Supplier sidebar item, layout, theme tokens, or shared Chat screen was changed. The browser acceptance still asserts all eight Supplier sidebar labels/order and desktop width on each existing page.

## Verification

| Check | Result |
|---|---|
| Full Release backend suite | **217 passed, 0 failed, 27 skipped** on the final run. Skips include opt-in PostgreSQL and browser tests. |
| Focused Supplier portal tests | **8 passed, 0 failed**. Includes new canonical multi-line draft/revision/review, invalid and cross-Supplier input checks, persistence, and no PO/receipt/stock mutation. It also confirms an existing Supplier offer and its history remain unchanged. |
| Isolated SQLite Supplier browser acceptance | **1 passed**. The extended scenario saves and reloads a structured catalogue proposal, shows its SKU and separated quantities in Purchasing P07, and completes buyer review. Existing eight-entry navigation and desktop overflow checks passed. |
| Real Mode production build | **Passed.** Existing Vite warning remains for the large JavaScript chunk. |
| Demo Mode production build | **Passed.** Existing Vite warning remains for the large JavaScript chunk. |
| `npm run test:typecheck` | **Passed.** |
| `node --check tests/supplier-real.browser.mjs` | **Passed.** |
| Additive migration SQL script from `20261220093824_SupplierDeliveryNotes` to `20261220113207_SupplierProposalLines` | Generated and inspected. It creates only `SupplierProposalLines`, its FKs, checks and indexes. It was not applied. |
| Full frontend unit suite (`npm test`) | **Could not start:** Node 24.14.1 failed in `tsx` before test discovery with `uv_os_get_passwd returned ENOMEM`. No frontend unit tests ran. |
| PostgreSQL proposal-line historical-data verification | Harness compiled and was discovered, then **skipped** because `AUREVIX_TEST_POSTGRES_CONNECTION` is unavailable. The new migration has not been exercised against PostgreSQL. |

The full backend suite’s 27 skips are opt-in checks, including the Phase 2B PostgreSQL migration harness, the new Phase 2C migration harness, PostgreSQL Supplier offer tests, and both browser test cases when the full suite was run without opt-in. The Phase 2C browser acceptance was run separately against isolated SQLite and passed. The owner-reported Phase 2B isolated PostgreSQL verification remains the earlier milestone result; it does not verify this new migration.

After setting `AUREVIX_TEST_POSTGRES_CONNECTION` to the dedicated isolated connection at literal host `127.0.0.1`, port `55432`, run this exact PowerShell command from the repository root:

```powershell
if ([string]::IsNullOrWhiteSpace($env:AUREVIX_TEST_POSTGRES_CONNECTION)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the dedicated isolated 127.0.0.1:55432 test server first.' }
$env:AUREVIX_SUPPLIER_MIGRATION_VERIFY = '1'
try {
    dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --configuration Release --no-restore --filter FullyQualifiedName~SupplierProposalLinesMigrationCompatibilityTests --logger "console;verbosity=normal"
}
finally {
    Remove-Item Env:AUREVIX_SUPPLIER_MIGRATION_VERIFY -ErrorAction SilentlyContinue
}
```

The harness rejects any other host/port, verifies PostgreSQL’s data directory matches `%LOCALAPPDATA%\Temp\aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1` before creating a database, seeds an existing free-text proposal, Supplier offer/history, supplier/buyer, product, variant and SKU at the Phase 2B schema, captures those rows, upgrades, compares them, verifies migration/schema relationships and persists a proposal line. Its `finally` block drops only its invocation-owned database. It never falls back to Neon.

## Scope limits

- Supplier applications/onboarding, order-linked Chat, low-stock disclosure, RFQ workflows, independent catalogue management, and financial or fulfilment policies were not added.
- The proposal line values are supplier-submitted terms and references. They do not constitute a PO, inventory quantity, Supplier offer, stock reservation, or catalogue mutation.
- PostgreSQL migration execution remains pending owner-run verification because the connection variable is absent here.
- Frontend unit tests remain unverified in this environment due to the Node OS-user lookup failure; typecheck, both production builds, and isolated SQLite browser acceptance passed.

## Git baseline, dependencies, and status

- Fetched `origin`; `origin/feature/supplier-delivery-documents` was at `e44fba7`, matching the Phase 2B verified tip stated by the owner. `origin/feature/supplier-rfq-quotation` is an ancestor of that Phase 2B branch.
- Created `feature/supplier-proposal-integration` from `e44fba7`. Phase 2C depends on the Phase 2B branch and its Phase 2A history. The owner states Phase 2A PR #61 is awaiting integration and that Phase 2B has a dependent PR; both existing branches are preserved. No remote PR state was independently queried in this task.
- Implementation commit `25a92fe` contains only Phase 2C source, migration, focused tests, browser acceptance, and this report. Nine pre-existing untracked Supplier reports remain untouched and unstaged.
- No push, PR creation, merge, rebase, shared database operation, UI redesign, or shared Chat change was performed.

## Owner Final Verification - 2026-12-20

- Full frontend unit tests: 271 passed, 0 failed, 0 skipped.
- Real Mode frontend build: Passed.
- SQLite and isolated PostgreSQL browser acceptance: 2 passed, 0 failed, 0 skipped.
- PostgreSQL proposal-line migration compatibility: 1 passed, 0 failed, 0 skipped.
- Historical Supplier proposal, offer and catalogue data preservation: Passed.
- Backend Release build: Passed.
- Exit code: 0.

The previously outstanding owner-run verification checks are complete. No shared Neon database migration was performed.

Phase 2C is ready for team integration review.
