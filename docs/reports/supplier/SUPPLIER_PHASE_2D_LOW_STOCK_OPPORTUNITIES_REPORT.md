# AUREVIX IMS — Phase 2D Supplier Low-Stock Opportunities

**Branch:** `feature/supplier-low-stock-opportunities`
**Baseline:** `d935da4` — Phase 2C proposal-integration tip
**Status:** Implemented locally; review ready. No push or PR was created.

## FR-SUP-008 traceability

The request supplied this FR-SUP-008 text (SRS §4.5, p. 157): “The system shall notify or display low-stock opportunities for relevant suppliers according to approved disclosure rules.” The supplied verification criterion is: “Supplier sees only intentionally shared product requirements.”

The exact excerpt and TBD-11 / TBD-14 statements were supplied in the Phase 2D request. The original `IT_27_Team Lumina.pdf` is not available in this workspace, so its page and surrounding text were not independently inspected.

## Existing functionality inspected and reused

- Purchasing P02 reads `PurchasingDemandService.StockAsync`; Warehouse status remains authoritative. Purchasing identifies only existing `Low Stock` and `Out of Stock` classifications and does not calculate suggested replenishment quantities.
- P02’s existing real-mode view already permits a Purchasing Manager to review a low-stock SKU. The new sharing controls are inside its selected-stock details area.
- Active Supplier offers are persisted against canonical `ProductSkuId`. The new chooser uses an exact-SKU, active, unexpired offer and an active Supplier account with completed setup. Supplier-reported available quantity is not used to calculate or reject buyer quantities.
- Supplier workspace data already uses authenticated Supplier scoping, and `SupplierEvent` is its durable notification area. The new Supplier workspace projection filters opportunities by the signed-in Supplier.
- Supplier proposals already support canonical structured SKU lines (Phase 2C). The shared opportunity opens that existing proposal form with its SKU and buyer-confirmed quantity preselected; Supplier price and MOQ remain Supplier-entered.

## Implemented functionality

The Purchasing Manager can select an existing low-stock P02 SKU, select an eligible Supplier with an active offer for that exact SKU, enter a positive whole-number requirement quantity, and explicitly share it. The server checks that the SKU remains active and appears in the authoritative P02 feed as low stock/out of stock, rechecks the Supplier and offer, and records the authenticated manager.

Each persisted record contains a UUID, stable `LSO-…` reference, canonical ProductSku FK, Purchasing Manager FK, Supplier FK, required quantity, UTC creation time, `Active` / `Withdrawn` state, and version. A filtered unique database index and server-side duplicate check prevent two active shares for the same Supplier and SKU. After withdrawal, a new share may be created with a new stable reference.

Only the originating Purchasing Manager can withdraw an active opportunity. Suppliers receive active opportunities through their authenticated workspace only; withdrawal removes the opportunity from subsequent workspace loads. Sharing and withdrawal also create participant-scoped Supplier events. No external email is sent.

Opening an opportunity preselects the canonical SKU and the buyer-confirmed quantity in the existing structured proposal form. It does not add or submit a proposal line automatically. The Supplier must enter their unit price and MOQ and use the existing save or submit actions.

The opportunity workflow does not create a PO, reserve stock, alter Supplier prices, modify catalogue records, or mutate Warehouse inventory. It does not grant Suppliers access to Warehouse endpoints.

## Disclosure policy and unresolved decisions

The implementation follows the owner-proposed policy from the request: a Purchasing Manager deliberately selects one low-stock SKU, an eligible Supplier, and a manually confirmed quantity. Only that Supplier receives the SKU/product identity, unit, quantity, stable reference, creation time, and active state. It receives no Warehouse name, physical stock, reorder level, branch, competing Supplier data, valuation, or internal financial information through the opportunity projection. If no eligible Supplier offer exists, P02 states that no eligible Supplier has an active offer for the exact SKU.

This is recorded as a **proposed disclosure implementation policy for team review**, not as a previously approved SRS policy. The original SRS TBD-14 remains subject to team confirmation. TBD-11 remains unresolved: no replenishment algorithm, open-PO/reservation adjustment, or quantity recommendation was added. Quantity is entered and confirmed by the Purchasing Manager; active Supplier availability is not treated as a demand calculation or fulfilment promise.

## UI and module boundaries

- The eight Supplier sidebar entries, labels, and order are unchanged. No Low Stock Opportunities page or navigation item was added.
- Supplier opportunities appear inline on the existing Dashboard. The existing Proposal page receives only the preselected context.
- Purchasing uses the existing P02 page and adds small sharing/withdrawal controls in the selected-stock details panel.
- No Warehouse UI, shared Chat UI, branding, shared navigation, or app-wide theme was changed.
- Browser acceptance confirmed Supplier sidebar ordering and Purchasing navigation stability. The new P02 interaction was checked at 390 px, 1280 px, and 1440 px; a 4 px overflow found in the first run was corrected before the passing run.

## Database and migration

Additive migration `20261220123656_SupplierLowStockOpportunities` creates only `LowStockOpportunities`, its three restrictive FKs, positive quantity/status/version checks, a unique reference index, lookup indexes, and a filtered unique active `(ProductSkuId, SupplierId)` index. It does not update existing Supplier, Purchasing, Warehouse, catalogue, or Chat data. EF reports no pending model changes.

The guarded migration compatibility test starts from `20261220113207_SupplierProposalLines`, seeds an existing Supplier offer/revision, catalogue SKU, Purchasing draft/line, and Warehouse zone/stock row, captures those records, applies the new migration, compares captured rows, verifies migration history/schema metadata and persists an opportunity linked to the seeded identities.

PostgreSQL execution is **pending** because `AUREVIX_TEST_POSTGRES_CONNECTION` is unavailable in this workspace. The harness checks literal host `127.0.0.1`, port `55432`, and the expected isolated data directory `%LOCALAPPDATA%\Temp\aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1` before it creates a database. It creates a uniquely named database and drops only that invocation-owned database in `finally`. It has no Neon or alternate-database fallback. No shared database was contacted or migrated.

Owner-run PowerShell command, after setting the dedicated isolated connection variable:

```powershell
if ([string]::IsNullOrWhiteSpace($env:AUREVIX_TEST_POSTGRES_CONNECTION)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the dedicated isolated PostgreSQL server at 127.0.0.1:55432 first.' }
$env:AUREVIX_SUPPLIER_MIGRATION_VERIFY = '1'
try {
    dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --configuration Release --no-restore --filter FullyQualifiedName~SupplierLowStockOpportunitiesMigrationCompatibilityTests --logger "console;verbosity=normal"
    $testExit = $LASTEXITCODE
}
finally {
    Remove-Item Env:AUREVIX_SUPPLIER_MIGRATION_VERIFY -ErrorAction SilentlyContinue
}
exit $testExit
```

## Verification results

| Check | Result |
|---|---|
| Focused `PurchasingLowStockOpportunityTests` | **3 passed, 0 failed.** Covers eligible sharing, active Supplier/SKU checks, isolation, owner-only withdrawal, duplicate concurrent submissions, withdrawn re-sharing, and no PO/Warehouse mutation. |
| Full Release backend suite | **220 passed, 0 failed, 28 skipped** (final run). Skips are opt-in PostgreSQL/browser checks. |
| Real Mode Purchasing browser acceptance | **1 passed** on final run. Includes P02 intentional sharing, Supplier dashboard visibility, SKU/quantity preselection in the structured proposal form, no automatic proposal submission, navigation stability, and mobile width. The first run found a 4 px P02 overflow at 1280 px; the control sizing was corrected before the passing run. |
| Real Mode Supplier browser acceptance | **1 passed** on final run. Existing Supplier workflows, sidebar labels/order, and responsive pages passed. The first attempt timed out waiting for login on the root preview bundle; after rebuilding the root output explicitly in Real Mode, the run passed. |
| Frontend TypeScript test typecheck | **Passed.** |
| Real Mode production build | **Passed.** Existing large JavaScript chunk warning remains. |
| Demo Mode production build | **Passed.** Existing large JavaScript chunk warning remains. |
| PostgreSQL migration compatibility test | **Skipped/pending owner execution** because the isolated connection variable is unavailable. No database was created by this test. |
| Frontend unit suite (`npm test`) | **Failed before test discovery** under Node 24.14.1 with `uv_os_get_passwd returned ENOMEM`; no unit tests ran. |

## Git baseline and integration dependencies

`git fetch origin` completed. The current `origin/main` (`ee3e89e`) is an ancestor of the Phase 2C baseline. `origin/feature/supplier-delivery-documents` (`e44fba7`) is an ancestor of Phase 2C, and `origin/feature/supplier-proposal-integration` is at `d935da4`. This Phase 2D branch was created directly from `d935da4`, preserving the Phase 2A → 2B → 2C feature history. The Git graph showed no divergence at branch creation; integration still depends on the earlier Supplier phases being merged in order.

The owner previously reported Phase 2A PR #61 awaiting integration. Its live status and the Phase 2B/2C PR status could not be independently checked in this workspace (`gh` is unavailable and the GitHub PR pages could not be opened). Treat the earlier PR status as owner-provided, not reverified here.

Nine pre-existing untracked Supplier reports were preserved and are not included in the Phase 2D change set. No push, PR creation, merge, rebase, main change, or shared Neon migration was performed.

Implementation and verification code is recorded in local commit `6b33f2a` (`feat(supplier): share controlled low-stock opportunities`). This report is committed separately.

## Owner Final Verification - 2026-12-20

- Full frontend tests: 272 passed, 0 failed, 0 skipped.
- Real Mode frontend build: Passed.
- SQLite and isolated PostgreSQL browser acceptance: 2 passed, 0 failed, 0 skipped.
- Low-stock opportunity PostgreSQL migration compatibility: 1 passed, 0 failed, 0 skipped.
- Existing Supplier, Purchasing and Warehouse data preservation: Passed.
- Backend Release build: Passed.
- Exit code: 0.

The outstanding targeted verification checks are complete. TBD-11 and TBD-14 remain subject to team confirmation.

No shared Neon database migration was performed.
Ready for team integration review.
