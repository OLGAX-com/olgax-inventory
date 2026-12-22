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

## Final migration and compatibility update — 20 December 2026

This update supersedes earlier verification and remote-status statements above where they conflict.

### Owner-executed verification results

The owner reports these results as completed after the previous report. They were not rerun during this turn:

| Check | Owner-reported result |
|---|---|
| Full frontend unit suite | **271 passed, 0 failed, 0 skipped.** |
| SQLite Supplier browser acceptance | **Passed.** |
| Verified isolated PostgreSQL Supplier browser acceptance | **Passed.** |
| Combined browser acceptance | **2 passed, 0 failed, 0 skipped.** |
| Real Mode frontend production build | **Passed.** |
| Release backend build | **Passed.** |

These are owner-executed results as supplied; no new logs were available to independently inspect.

### PostgreSQL migration verification

Inspection of `20261220093824_SupplierDeliveryNotes` shows an additive migration creating `SupplierDeliveryNotes` and `SupplierDeliveryNoteLines`, with required PKs, positive-quantity and reference checks, a unique document reference, a unique note/revision-line pair, and FKs to Supplier orders, delivery notes, and purchase-order revision lines. No prior table or column is altered by the migration.

Added `SupplierDeliveryMigrationCompatibilityTests` as an opt-in harness. It refuses connections unless the parsed host is the literal `127.0.0.1` and port is `55432`; then checks PostgreSQL `data_directory` equals `%LOCALAPPDATA%\Temp\aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1` before creating anything. It creates a GUID-named database with a fixed prefix, migrates to `20261217021000_AddSharedChatClearCursor`, seeds existing Supplier, Purchasing, Warehouse and related records, snapshots their selected persisted values, applies the delivery-note migration, and checks the snapshot, migration history, tables, constraints, unique indexes and persisted note. A `finally` block drops only the validated database name created by that invocation. It also stages same-version concurrent delivery notes whose combined attempted quantity would exceed the remaining PO quantity and asserts only one save succeeds, with persisted totals capped at the PO quantity.

The connection variable `AUREVIX_TEST_POSTGRES_CONNECTION` was unavailable in this session. The harness compiled successfully, but its filtered test was **skipped** because explicit opt-in was not set; it has not performed a real PostgreSQL upgrade or concurrency run. No database was created or migrated. After setting `AUREVIX_TEST_POSTGRES_CONNECTION` to the owner’s dedicated isolated local administrative connection, run this exact PowerShell command from the repository root:

```powershell
if ([string]::IsNullOrWhiteSpace($env:AUREVIX_TEST_POSTGRES_CONNECTION)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the dedicated isolated 127.0.0.1:55432 test server first.' }
$env:AUREVIX_SUPPLIER_MIGRATION_VERIFY = '1'
try {
    dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --configuration Release --no-restore --filter FullyQualifiedName~SupplierDeliveryMigrationCompatibilityTests --logger "console;verbosity=normal"
}
finally {
    Remove-Item Env:AUREVIX_SUPPLIER_MIGRATION_VERIFY -ErrorAction SilentlyContinue
}
```

The command and test will not fall back to Neon or another server. Actual upgrade, schema, data-preservation, persistence and concurrent-write status remains **pending owner execution**.

### PostgreSQL assertion failure and correction

The owner subsequently ran the guarded test against the isolated server. Backend compilation succeeded, but it failed at the expected FK-name assertion for `FK_SupplierDeliveryNoteLines_PurchaseOrderRevisionLines_RevisionLineId`.

Root cause: that generated identifier is 70 characters, above PostgreSQL’s 63-byte identifier limit. PostgreSQL truncates long identifiers, so looking for the full generated name in `pg_constraint.conname` was invalid. The failure was in the harness assertion, not evidence of a missing relationship. The generated SQL contains the FK from `SupplierDeliveryNoteLines.RevisionLineId` to `PurchaseOrderRevisionLines.Id` with `ON DELETE RESTRICT`; `SupplierModel.Configure` defines the same relationship and delete behavior.

Corrected only the harness. It retains both check-constraint name assertions and now checks all three FKs using `pg_constraint` catalog metadata: source table and ordered source columns, referenced table and ordered columns, plus delete action. This verifies the SupplierOrder FK (`RESTRICT`), revision-line FK (`RESTRICT`) and delivery-note parent FK (`CASCADE`) without depending on potentially shortened generated identifiers. The schema, application behavior and migration remain unchanged. Historical-data preservation, migration history, table/index, persisted-note and concurrency checks remain in the harness.

The corrected harness builds successfully. Its filtered run in this session was skipped because the connection variable and opt-in are unavailable. Therefore the owner’s first run confirms the failure before this correction; a successful real PostgreSQL run of the corrected harness is still **pending owner execution**. Use the exact PowerShell command above after setting the dedicated isolated connection. No PostgreSQL database was created in this session.

### Partial delivery and concurrency compatibility

Warehouse receiving supports multiple partial receipts and validates the cumulative received amount against outstanding quantities. The Supplier shipment eligibility and delivery-note endpoint currently stop further Supplier shipment/document submissions after Warehouse receipt has started. Therefore, a Supplier cannot currently create a later delivery note for the remaining quantity after an earlier partial Warehouse receipt.

The repository SRS source available here does not contain the exact FR-SUP-010 text, and `docs/open-decisions.md` leaves partial receipts and PO closure unresolved under TBD-13. No approved source establishes whether Supplier submissions should continue after the first Warehouse receipt. This is recorded as an unresolved cross-module compatibility question; no fulfilment behavior was changed.

Existing service validation calculates cumulative delivery-note quantities against issued PO line quantities, and the Supplier order version is used as an optimistic concurrency token. Existing Supplier API tests cover stale duplicate replay. The new PostgreSQL harness adds a real-provider concurrent save check, but since it has not run here, concurrent PostgreSQL enforcement remains unverified. No code change was justified from the available evidence.

### Remote and local Git status

`origin/main` was fetched and is at `ee3e89e8847bfcb5e74484b51a534d9179ab7156` (PR #60 merge). At fetch time `feature/supplier-delivery-documents` had 8 commits ahead and 0 behind; this harness/report commit makes the current count **9 ahead, 0 behind**. The Supplier acceptance branch tip is not an ancestor of fetched main, so its commits are not integrated into current main. The live GitHub PR object’s open/closed state could not be checked because `gh` is unavailable and GitHub API access failed; no claim about that PR’s UI state is made.

No rebase, merge, push, PR creation, shared Neon operation or source change to Supplier UI, the eight sidebar entries, shared Chat, Purchasing UI or Warehouse workflow was made in this update. The nine pre-existing untracked Supplier reports were left untouched. The harness source and this report update are the only intended files for the next local commits.

## Owner Final Migration Verification - 2026-12-20

The corrected PostgreSQL migration compatibility harness completed successfully.

- Tests: 1 passed, 0 failed, 0 skipped.
- Exit code: 0.
- Historical data preservation: Passed.
- Migration schema and foreign key verification: Passed.
- Delivery note persistence: Passed.
- Concurrent-write verification: Passed.
- Backend Release build: Passed.

The targeted Phase 2B verification scope is complete. The previously documented partial-receipt business-rule limitation remains unchanged.

No shared Neon migration was performed.
Ready for team integration review.
