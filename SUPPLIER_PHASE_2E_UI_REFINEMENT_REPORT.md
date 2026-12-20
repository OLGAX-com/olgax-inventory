# Supplier Phase 2E — UI Refinement and Regression Verification

**Branch:** `feature/supplier-low-stock-opportunities`  
**Date:** 2026-12-21  
**UI commit:** `c8fc0e3` (`feat(supplier): refine delivery and invoice workflows`)

## Acceptance context

The owner reported manually verifying the major Supplier workflows in the isolated PostgreSQL preview: structured proposals and Purchasing feedback, shared low-stock opportunities, Supplier order response, partial delivery notes, shipment updates, partial and full Warehouse receipts, invoice issuance and Purchasing visibility, offer history and historical pricing, Supplier data isolation, draft persistence, and general Supplier account features. These are owner-reported acceptance results; this Phase 2E work did not repeat live PostgreSQL or authenticated browser testing.

The prior proposal workspace regression test in `src/backend/Aurevix.Api.Tests/SupplierPortalTests.cs` predates Phase 2E. It remains an unrelated, uncommitted change and was not included in the Phase 2E commit.

## Refinements

### Delivery-note quantity feedback

- Added per-line remaining quantity validation for integer quantities across multi-line orders.
- Invalid values show the allowed remaining range under the field, set `aria-invalid`, and reference the help/error text through `aria-describedby`.
- Issuance is disabled for invalid quantities and while a request is pending. Server-side failures appear beside the delivery-note action, and the existing server contract remains authoritative.
- Preserved the current accepted-order and no-receipt delivery-note eligibility checks and kept Warehouse receipt/inventory behavior unchanged.

### Printable delivery notes and invoices

- Replaced the basic print content with AUREVIX-branded A4 documents, linked PO and document references, supplier/destination, issue date, readable line tables and page-break handling.
- Delivery notes retain the statement that supplier-reported quantities do not constitute Warehouse receipt or inventory posting.
- Invoice lines use the immutable issued-order line prices and quantities. No address, tax, signature, payment, or accounting data was added. Browser-generated headers and footers are not included as application content.

### Invoice confirmation

- Added a review step showing PO, Supplier, destination warehouse, fully received quantities by line, unit prices, line totals and final LKR amount.
- Opening or cancelling the review does not call the API. Confirm uses the existing invoice endpoint/version contract and current `canInvoice` eligibility guard.
- Pending requests disable repeated confirmation. Server errors remain visible in the confirmation for retry. Escape returns to the invoice action and focus is restored.
- Invoice numbering, Sent state, replay protection, role authorization and backend eligibility rules were not changed.

### Dashboard and offer history

- Added consistent horizontal inset and long-text wrapping to the shared opportunity card; the existing prepare-proposal callback, disclosure scope, navigation, counters, and empty state remain in place.
- Offer history now labels current versus historical revisions and shows the recorded status for each. The current effective status reflects expiry or withdrawal without changing stored history or offer eligibility.
- The Supplier sidebar retains all eight entries in their existing order.

## Files changed

- `src/frontend/src/modules/supplier/pages/LiveOperations.tsx`
- `src/frontend/src/modules/supplier/pages/SupplierRemainingPages.tsx`
- `src/frontend/src/modules/supplier/SupplierModule.tsx`
- `src/frontend/src/modules/supplier/components/LowStockOpportunityCard.tsx`
- `src/frontend/src/modules/supplier/services/workflowPresentation.ts`
- `src/frontend/src/modules/supplier/styles/supplier-live.css`
- `src/frontend/tests/supplier-workflow-presentation.test.ts`
- `src/frontend/tests/supplier-refinement.fixture.html`
- `src/frontend/tests/supplier-refinement.fixture.tsx`
- `src/frontend/tests/supplier-refinement.browser.mjs`

No API, database, migration, authorization, shared Chat, Purchasing, or Warehouse business logic changed.

## Verification and evidence

- Frontend unit suite: **275 passed, 0 failed, 0 skipped**. Node 24 required a temporary process-only `os.userInfo` bootstrap because this session's Node runtime reported `uv_os_get_passwd returned ENOMEM`; the bootstrap was removed after the test run.
- Frontend test TypeScript check: **passed**.
- New targeted workflow unit tests: **3 passed**, covering multi-line remaining quantities, invalid/decimal/excess quantities, immutable invoice line-price calculations, received quantity display, and current/historical offer status labels.
- Focused Playwright browser harness: **passed**. It covers invalid and valid delivery quantities, disabled issuance, invoice cancellation with no API call, invoice eligibility, visible server failure and recovery, pending/duplicate prevention, successful Sent state, print document contents, and mobile overflow/alignment.
- The browser harness generated A4 PDFs from the production print-frame documents and checked the rendered document text, A4 page rule, PDF signature, and output size. It also saved desktop/mobile screenshots under `%TEMP%\aurevix-supplier-phase-2e\`. Those screenshots and PDFs are temporary evidence, not committed artifacts. The browser harness uses an in-memory mock `Portal`; it does not establish live authenticated PostgreSQL behavior.
- Sequential Real and Demo production builds: **both passed**. Vite emitted a large-bundle advisory (about 1.66 MB minified JS); no build errors occurred.
- Supplier backend tests: **9 passed, 0 failed, 0 skipped**. These tests did not connect to PostgreSQL.
- `git diff --check`: **passed**.
- Targeted ESLint still reports **2 existing hook-effect errors and 1 dependency warning** in `LiveOperations.tsx`, at the pre-existing low-stock proposal preselection and offer search pagination effects. These unrelated behaviors were preserved.

## Runtime limits

The Codex session did not have `AUREVIX_TEST_POSTGRES_CONNECTION`. The existing preview database was not contacted, modified, reseeded, or deleted. Authenticated browser acceptance against that database, real Chrome print-dialog interaction, and owner confirmation of generated PDF output remain pending owner execution. The local Playwright test did render A4 PDFs from the application print documents; it did not test browser-specific header/footer preferences.

## Git and safety

- UI changes were committed locally as `c8fc0e3`.
- No push, merge, rebase, shared Neon access, or existing-preview database operation occurred.
- The older `src/backend/Aurevix.Api.Tests/SupplierPortalTests.cs` modification remains unstaged and uncommitted.
- The nine pre-existing untracked Supplier reports and untracked `tools/local-preview` work were preserved and not staged.
- No credential, connection string, token, or generated preview artifact was committed.

## Owner preview instructions

In the PowerShell terminal that has the isolated administrative connection variable, resume the existing database and accounts:

```powershell
Set-Location C:\Users\Amaya\Downloads\olgax-inventory
.\tools\local-preview\Resume-SupplierPreview.ps1 -DatabaseName 'aurevix_supplier_preview_346ed1ad54bc86628c39010241b81d53'
```

Start the Real Mode frontend in a separate PowerShell terminal:

```powershell
Set-Location C:\Users\Amaya\Downloads\olgax-inventory
.\tools\local-preview\Run-PreviewFrontend.ps1
```

Open `http://127.0.0.1:5173` and log in with the credentials saved during provisioning. In Order Tracking, verify the delivery quantity error and issuance lock on an accepted unreceived order. For invoice confirmation, use an order currently marked **Ready to send** (the seeded `PO-PREVIEW-003` if it remains eligible); do not reissue the already-issued `PO-PREVIEW-001`. Open the invoice review, cancel once to verify no issuance, then confirm only after checking the displayed line prices and total. Confirm the Supplier workspace request returns HTTP 200 in Chrome Network. Stop the API and frontend with `Ctrl+C`; the preview database remains in place.
