# Supplier Phase 2F — Final QA and Integration Readiness

**Branch:** `feature/supplier-low-stock-opportunities`
**Baseline:** `a0117c7` (`docs(supplier): clean phase 2E report formatting`)
**Scope:** final QA and integration preparation; no feature expansion, database mutation, push, merge, or rebase.

## Outcome

The opportunity preselection and offer-list pagination lint issues were resolved without state-setting effects. The API regression test for persisted legacy and structured proposals passed against its isolated SQLite test factory. No production API, database model, migration, authorization, shared Chat, or UI layout changes were needed.

The normal frontend and backend checks pass as listed below. The repository-wide frontend lint command still reports unrelated errors and warnings in unchanged Purchasing, Supplier service, Warehouse demo, and browser-fixture files. Real isolated PostgreSQL migration compatibility and authenticated PostgreSQL browser checks remain pending because `AUREVIX_TEST_POSTGRES_CONNECTION` is unavailable in this session. The existing owner preview database was not accessed.

## Requirement traceability and manual evidence

| Scope | Phase evidence | QA disposition |
|---|---|---|
| Supplier core workflows, roles, order response, manual shipment reporting, Warehouse receipt separation, invoice eligibility, history, account and notifications | Phase 2A report and owner-reported preview acceptance | Existing implementation retained. Automated SQLite/API coverage passed; owner-reported PostgreSQL workflow checks are recorded as owner evidence, not repeated here. |
| FR-SUP-007 — canonical proposal lines | Phase 2C report | Structured proposal lines remain linked to canonical SKUs and their Supplier proposal. Legacy free-text proposals remain supported. Regression checks cover authenticated Supplier workspace and Purchasing inbox visibility. |
| FR-SUP-008 — low-stock opportunities | Phase 2D report | Explicitly shared opportunities remain scoped to the selected Supplier and preselect the canonical SKU and buyer-entered quantity. No PO, stock reservation, or inventory mutation occurs. |
| FR-SUP-010 — delivery documents | Phase 2B report and Phase 2E report | Delivery-note snapshots and invoice behavior remain in the current Order Tracking flow. Supplier shipment statements remain separate from Warehouse receipts. |
| FR-SUP-001/002/003 onboarding | Phase 2B report | Supplier onboarding/application remains excluded; Administrators provision Supplier accounts. |
| FR-SUP-009 order-linked communication | Phase 2B report | Deferred. Existing general shared Chat was not changed. |

The exact approved SRS PDF is not present in the workspace. FR-SUP-007 and FR-SUP-008 text was supplied in the corresponding task requests; this report relies on those excerpts and previous phase reports. The exact FR-SUP-010 source text was unavailable in the repository and was not independently checked against the PDF. SRS TBD-11, TBD-13, and TBD-14 remain decisions for the team; no replenishment formula, receipt policy, or broader opportunity disclosure was invented.

The owner reported manually reviewing the Phase 2E invoice confirmation for `PO-PREVIEW-003`, which displayed 6 received units at LKR 125 and a total of LKR 750. That evidence confirms the displayed review values only; it does not by itself prove a cancellation or final issuance. The Phase 2E mock-browser run verified cancellation without an API call and successful issuance within its in-memory harness. This Phase 2F session did not access the owner preview database.

## Changes

- Replaced the opportunity-preselection effect with initial state derived from the selected opportunity. The canonical SKU, required quantity, catalogue proposal type, and explanatory notice are preserved. Normal proposal creation retains its existing defaults; draft `open()` editing logic was left unchanged.
- Replaced the offer-search reset effect with search-keyed page state. A changed global search derives page one immediately; offer-local search, status filters, and pagination still reset through their existing handlers.
- Added unit coverage for opportunity SKU/quantity preselection, regular new-product defaults, and page reset when global search changes.
- Updated the existing Real Mode browser acceptance script to match current Phase 2E document titles, explicit invoice confirmation, and current/historical offer revision labels. These were stale test expectations; no application behavior was changed for them.
- Kept the pre-existing `SupplierPortalTests.cs` change and verified it. It seeds production-compatible serialized `Offer` JSON for both a legacy proposal and a proposal with a canonical SKU line, then exercises both authenticated Supplier workspaces and the Purchasing inbox.

## Verification

| Check | Result |
|---|---|
| Full frontend unit suite (`npm test`) | **277 passed, 0 failed, 0 skipped.** A temporary process-only Node `os.userInfo()` bootstrap was needed because Node 24 reports `uv_os_get_passwd returned ENOMEM`; it was removed after execution. |
| Frontend test typecheck | **Passed** (`npm run test:typecheck`). |
| Targeted ESLint | **Passed** for changed Supplier source and test files, including `LiveOperations.tsx`. The prior two hook-effect errors and missing dependency warning are resolved. |
| Repository-wide ESLint | **Not clean:** the full run reported 6 errors and 5 warnings outside the changed files, including unchanged `RealLowStockPage.tsx`, `useSupplier.ts`, and the Phase 2E browser fixture. No unrelated lint cleanup was made. |
| Backend full Release suite | **221 passed, 0 failed, 28 skipped** (`249` total). Skips are existing opt-in PostgreSQL/browser cases; they are not counted as passes. |
| Proposal contract regression | **1 passed, 0 failed, 0 skipped** (`SerializedLegacyAndStructuredProposalDetailsLoadForBothSuppliersAndPurchasing`). It uses the test factory's isolated in-memory SQLite database and generated test identities, not PostgreSQL or preview credentials. |
| Backend Release build | **Passed**, 0 warnings, 0 errors. |
| Real Mode frontend production build | **Passed.** Existing large-bundle advisory remains (about 1.66 MB minified JS). |
| Demo Mode frontend production build | **Passed.** Same existing large-bundle advisory. |
| EF pending-model check | **Passed:** no model changes since the latest migration. |
| Supplier migration SQL review | Generated SQL from `20261217021000_AddSharedChatClearCursor` through `20261220123656_SupplierLowStockOpportunities`; inspected only, not applied. It adds the delivery-note tables, proposal-line table, and low-stock-opportunity table with their declared indexes, checks, and foreign keys. Existing history tables are not rewritten by these migrations. |
| Isolated PostgreSQL migration compatibility | **Pending owner execution.** Connection variable unavailable; no database was created and no shared or preview database was contacted. |
| Authenticated PostgreSQL browser acceptance | **Pending owner execution** for the same reason. |
| Local SQLite Real Mode browser acceptance | **1 passed, 0 failed, 1 skipped.** The PostgreSQL browser case skipped by its explicit opt-in guard. SQLite browser acceptance covered current delivery-note and invoice print titles, explicit invoice confirmation, issuance replay rejection, and current/historical offer history labels plus expiry and withdrawal. |
| `git diff --check` | Passed before final report/commits; rerun before commit. |

The SQLite browser acceptance initially exposed stale selectors left behind by Phase 2E's document-title and invoice-confirmation refinements, plus the revised offer-history labels. The test expectations were updated to the actual current UI contract and the browser acceptance passed. No application changes were needed for those failures.

## Migration readiness

Migration order is delivery notes (`20261220093824`), proposal lines (`20261220113207`), then low-stock opportunities (`20261220123656`). `dotnet ef migrations has-pending-model-changes` found no pending snapshot drift. The reviewed migration operations are additive and use restrictive deletes for document-to-order-line and opportunity identity/catalogue relationships; delivery-note child rows cascade only from their parent note, and proposal lines cascade from their proposal while SKU deletion is restricted.

The SQL script was generated to a temporary file and removed after inspection. No migration ran against Neon, any shared server, or the owner's preview database. Historical-data migration compatibility assertions were not executed here because their guarded isolated connection was unavailable.

## Security and behavior review

- Supplier workspace order, proposal, event, and active opportunity projections filter by the authenticated identity. Purchasing views filter by buyer identity and exclude drafts. Controller actions require the relevant Supplier/Purchasing roles; Supplier proposal update and delivery-note actions query through the acting Supplier's ownership.
- Supplier shipment updates remain distinct from Warehouse receipt endpoints and stock mutation. Warehouse receiving requires the assigned Warehouse identity and uses the issued line quantities.
- Invoice eligibility remains derived from complete matching Warehouse receipts, accepted order status, no returns, and no existing invoice; the endpoint checks ownership and order version. Replay is covered in existing tests.
- PO line prices are persisted separately as issued price snapshots; later offer changes do not rewrite issued order prices. Proposal review and opportunity sharing do not issue a PO or change inventory.
- Persisted proposal details use the production serializer contract; the new regression exercises both legacy and structured records through authenticated Supplier and Purchasing endpoints. No deserialization exceptions were suppressed.
- This is a targeted code and test review, not a security certification. No secrets or credentials were added to tracked files.

## Git, ancestry, and integration status

`git fetch origin` succeeded. At the fetched refs, `origin/main` (`ee3e89e`) is an ancestor of this branch; with the Phase 2F commits including this report, the branch is 23 commits ahead and 0 behind `origin/main`. The remote tracking branch `origin/feature/supplier-low-stock-opportunities` is 6 commits behind the current branch. The fetched proposal-integration and delivery-documents refs are ancestors of this branch. There is no current mainline merge-base divergence at the fetched tips, but the Supplier feature history remains a stack whose earlier Supplier work is not yet shown as integrated into `origin/main`.

GitHub PR state could not be confirmed: `gh` is not installed, and the public API endpoint was inaccessible from the web tool. No PR is claimed merged or open based solely on local refs.

Commits created in Phase 2F:

- `fe76f50` — `test(supplier): cover serialized proposal workspace visibility`.
- `1be7da3` — `fix(supplier): remove effect-driven workflow resets`.
- This report is committed separately after the two code/test commits; its containing commit is the Phase 2F report commit shown in the final Git status summary.

No push, merge, rebase, branch deletion, or shared database operation was performed.

## Pending owner-run isolated PostgreSQL checks

Run only in the PowerShell session where the owner has already set `AUREVIX_TEST_POSTGRES_CONNECTION` to the dedicated isolated PostgreSQL server at `127.0.0.1:55432`. Do not echo or display the variable. The existing migration harness validates host, port, and expected isolated data directory and cleans only databases it creates.

```powershell
Set-Location C:\Users\Amaya\Downloads\olgax-inventory
if ([string]::IsNullOrWhiteSpace($env:AUREVIX_TEST_POSTGRES_CONNECTION)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the verified isolated PostgreSQL server first.' }
$env:AUREVIX_SUPPLIER_MIGRATION_VERIFY = '1'
try {
    dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --configuration Release --no-restore --filter 'FullyQualifiedName~SupplierDeliveryMigrationCompatibilityTests|FullyQualifiedName~SupplierProposalLinesMigrationCompatibilityTests|FullyQualifiedName~SupplierLowStockOpportunitiesMigrationCompatibilityTests' --logger 'console;verbosity=minimal'
    if ($LASTEXITCODE -ne 0) { throw 'Guarded Supplier migration verification failed.' }
}
finally { Remove-Item Env:AUREVIX_SUPPLIER_MIGRATION_VERIFY -ErrorAction SilentlyContinue }
```

After building the frontend in Real Mode, the guarded PostgreSQL browser test can be run with:

```powershell
Set-Location C:\Users\Amaya\Downloads\olgax-inventory
if ([string]::IsNullOrWhiteSpace($env:AUREVIX_TEST_POSTGRES_CONNECTION)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the verified isolated PostgreSQL server first.' }
$env:VITE_APP_MODE = 'real'
Push-Location src/frontend
try { npm run build } finally { Pop-Location; Remove-Item Env:VITE_APP_MODE -ErrorAction SilentlyContinue }
if ($LASTEXITCODE -ne 0) { throw 'Real Mode frontend build failed.' }
$env:AUREVIX_SUPPLIER_BROWSER_POSTGRES = '1'
try {
    dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --configuration Release --no-restore --filter 'FullyQualifiedName~SupplierBrowserTests.SupplierRealModePagesAndWorkflowsUseTheVerifiedIsolatedPostgresApi' --logger 'console;verbosity=minimal'
}
finally { Remove-Item Env:AUREVIX_SUPPLIER_BROWSER_POSTGRES -ErrorAction SilentlyContinue }
```

## Recommended integration order and readiness

Recommended stacked review order is Supplier acceptance/Phase 2A, delivery documents/Phase 2B, proposal integration/Phase 2C, low-stock opportunities/Phase 2D, then Phase 2E and Phase 2F. Confirm the actual PR base/head graph and required reviews with the owner before integration. The current branch has local QA fixes and report commits and is ready for owner review after guarded isolated PostgreSQL migration and authenticated browser checks complete. It is not represented as fully SRS-complete: Supplier onboarding is excluded, order-linked Chat is deferred, the detailed SRS PDF is unavailable, and the listed TBD policies remain unresolved.

## Final working tree classification

- Intended production source change: `src/frontend/src/modules/supplier/pages/LiveOperations.tsx` and its focused helper in `workflowPresentation.ts`.
- Relevant regression tests: `supplier-workflow-presentation.test.ts`, the updated existing `supplier-real.browser.mjs`, and the pre-existing `SupplierPortalTests.cs` proposal contract regression.
- Temporary preview utilities: existing untracked `tools/`; preserved and not staged.
- Existing untracked reports: the nine pre-existing Supplier reports; preserved and not staged.
- New Phase 2F report: this file.
- No generated database data, preview credentials, connection strings, or test artifacts were added to the repository.

## Owner Final PostgreSQL Verification - 2026-12-21

The owner completed the previously pending isolated PostgreSQL verification against the final Phase 2F implementation.

- Supplier delivery-note migration compatibility: Passed.
- Supplier proposal-line migration compatibility: Passed.
- Supplier low-stock opportunity migration compatibility: Passed.
- Combined migration verification: 3 passed, 0 failed, 0 skipped.
- Historical data preservation and tested concurrency assertions: Passed.
- Real Mode frontend production build: Passed.
- Authenticated isolated PostgreSQL browser acceptance: 1 passed, 0 failed, 0 skipped.
- Backend Release build: Passed.

These results supersede the pending PostgreSQL verification status recorded earlier in this report.

Existing Vite bundle-size and local test-host warnings remain documented. Repository-wide lint limitations and unresolved SRS policy decisions remain unchanged.

No shared Neon migration was performed.

The agreed Supplier development scope is verified and ready for team integration review, subject to the repository's review and deployment requirements.
