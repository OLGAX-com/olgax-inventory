# Supplier Phase 2A — Existing Functionality Final Verification

**Date:** 2026-12-19
**Branch:** `feature/supplier-rfq-quotation`
**Starting commit:** `404b7a83a969ff9ba4cec922c60a3d504a44fc47` (`docs: record supplier phase 2a completion`)
**Previous implementation commit:** `db14d9ac2755ca696607329cc8d67c8f50c332b9`

## Scope and outcome

This round added an opt-in Playwright acceptance test for existing Supplier Real Mode and a report. It did not change Supplier, Purchasing, Warehouse, shared UI, API behavior, database schemas, or dependencies. The browser test exercised the current application against authenticated controllers hosted by the test suite and an isolated SQLite store. No API mocks were used for the end-to-end workflows, and test email delivery remained in the test host.

The existing UI baseline was preserved: the browser asserted the eight Supplier sidebar labels and their order, visited and captured each page, and checked desktop overflow at 1440 px. It also checked selected Supplier screens at 1024, 768, and 390 px. No page UI source changed, so there is no before/after UI delta. These are current-state screenshots, not a visual comparison against an earlier capture.

No confirmed product-code defect was found in the flows exercised. Some existing controls and edge cases remain unverified or outside the current contract; see the acceptance matrix and limitations below. This report does not claim every visible control is fully verified.

## Acceptance matrix

| Page | Existing Feature | UI Verification | API Verification | Persistence | Status | Remaining Issue |
|---|---|---|---|---|---|---|
| Supplier Portal | Dashboard, metrics, empty state, navigation, refresh shell | Visited, screenshot captured; checked for known demo PO/product/company values; desktop and selected responsive widths | Authenticated Supplier workspace is used by the app; focused frontend service tests cover authorized workspace data and no-demo-fallback behavior | Browser-created data is reflected in the same isolated test store | **Implemented; core view verified** | Quick-action targets, notification count/dismiss actions, dashboard after each workflow, and all dashboard error states were not individually asserted in the browser run. |
| Purchase Order | Issued orders, details, Supplier response | Opened issued order details; selected `Accepted`; refreshed and confirmed status; verified response followed by dispatch in Tracking | Real Purchasing draft/issue UI used; Supplier response endpoint used by UI; Warehouse receive endpoint exercised with Warehouse token; second Supplier workspace checked empty | Shared isolated EF test store; partial then full receipt and duplicate receipt attempt | **Implemented; core flow verified** | Browser did not exercise all response choices (`Needs clarification`, `On hold`, `Unable to fulfil`), stale UI conflict, or a pre-issue draft visibility assertion. Focused backend lifecycle tests cover ownership/state validation. |
| Proposal | Form fields, draft, preview, submission, buyer review and revision | Filled all existing proposal fields; saved; reloaded; reopened with values; previewed and asserted no additional proposal POST; submitted; buyer requested revision; Supplier edited/resubmitted; buyer approved; Supplier saw final status and feedback | Real Supplier proposal endpoints and Purchasing P07 Supplier inbox endpoints; selected generated Purchasing Manager identity | Draft, revision, final decision and business events persisted in the isolated store across reloads | **Implemented; end-to-end verified for draft, revision and approval** | Rejection, invalid-field combinations, duplicate/stale submits, and every optional field’s boundary values were not all browser-tested. Backend focused tests cover representative validation and ownership cases. |
| Proposal / My Product Offers | Canonical SKU, publish, edit, revision history, expiry, withdrawal | Published canonical SKU, saw it in P06 comparison, revised price/availability, opened two revisions, waited for expiry, filtered `Expired`, withdrew, and confirmed no active offer remained in P06 | Supplier offer create/update/history/withdraw APIs and Purchasing P06 comparison feed | Two immutable revisions and withdrawal were persisted in the isolated store | **Implemented; core lifecycle verified** | Search and pagination boundaries were not exercised. |
| History | PO, proposal, receipt/return activity | Visited page; verified return note and PO reference appeared after warehouse return | Workspace-derived Supplier history data; backend portal tests check supplier-scoped records | Reads were from persisted isolated workflow records | **Implemented; partial UI verification** | Every section, search/filter behavior, ordering and counter was not asserted individually. |
| Order Tracking | Shipment updates, receipt-linked invoice eligibility and invoice display | Reported `Dispatched`; refreshed; after complete receipt issued invoice once, saw `Sent`, reopened invoice and verified Print / Save PDF control | Shipment and invoice requests used real Supplier API; duplicate replay of the captured invoice request returned HTTP 409; partial/full Warehouse receipts used Warehouse API | Shipment, receipt and invoice state persisted in the isolated store | **Implemented; core flow verified** | Other shipment transitions, partial-receipt invoice ineligibility in the browser, PDF output bytes, and buyer notification contents were not directly asserted. Focused backend tests cover invalid shipment and invoice lifecycle. |
| Purchase Order / Goods Supplied to Warehouse | Receipt and return visibility | Supplier PO page was visited; return row and its note/reason were asserted; delivery/return history displayed the return and linked PO | Warehouse Manager received 1 unit then the outstanding 2 units; a further duplicate receipt returned HTTP 400. Warehouse recorded a damaged return; Supplier workspace returned only that Supplier’s data; Warehouse role was denied Supplier workspace access (403). | Receipts, return and associated events persisted in the isolated store | **Implemented; API and return UI verified; receipt-table UI partially verified** | Browser run did not assert each receipt row’s displayed sent/received quantities, the receipt detail dialog, or return detail dialog. Those visible controls remain to be verified. |
| Chat | Contact search/start chat, send message, conversation display | Started a private chat with generated Purchasing Manager contact; sent a message and verified it in the conversation | Existing shared authenticated chat implementation; tests cover server-authorized directory search, persistence, isolation and no demo fallback | The message remained visible in the conversation; shared chat service tests passed | **Implemented; send flow verified** | Receive/unread behavior, clear/read actions, notifications, and the full contact search result set were not exercised by this browser run. |
| Profile | Display name and account profile save | Edited display name and saved through existing shared Profile page | Real `/api/supplier/profile` call through shared Supplier service | Subsequent settings reload used the same account; backend tests verify profile persistence and version checks | **Implemented; save verified** | Browser did not assert the updated display name text after a separate logout/login cycle. |
| Settings | Theme and notification preference | Changed to dark theme; toggled notifications off and back on; reloaded between changes and verified each state persisted | Real profile update endpoint; existing shared Settings implementation | Theme/notification preference reloaded from the isolated store | **Implemented; verified** | Password change, email verification and security controls were not invoked. No verification email was sent. |
| Shared navigation | Eight existing Supplier entries, names and order | Asserted exact labels and order; visited every entry; captured page screenshots | Existing role-specific navigation adapter and shared shell | Not applicable | **Verified for Supplier navigation** | Mobile checks covered Supplier Portal, Purchase Order, Proposal, History, Order Tracking, Settings; Chat/Profile narrow layouts were not asserted. Logout was not tested. |

## Browser evidence

The end-to-end test is `SupplierBrowserTests.SupplierRealModePagesAndWorkflowsUseTheIsolatedApi`. It starts an ephemeral Kestrel API from the test application factory, creates generated Supplier, second Supplier, Purchasing Manager and Warehouse Manager identities, seeds one canonical SKU and warehouse assignment, and launches the installed local Chromium against the built Real Mode SPA. Calls from the page use the Vite proxy; direct authenticated test requests target only the factory’s loopback API.

The successful run reported **1 passed, 0 failed, 0 skipped**. It covered proposal draft/revision/approval, issued PO response/dispatch, partial and full receipt, duplicate receipt rejection, invoice issuance/replay rejection, damaged return visibility, offer revision/expiry/withdrawal, chat send, profile/settings, navigation and responsive width checks. SMTP was not sent to an external service.

Nine screenshots were captured to a temporary folder outside the repository:

`%TEMP%\Aurevix-Supplier-Browser-91036f956ea64a0c95b801cd63d8835c`

They cover all eight desktop pages plus a 390 px Purchase Order page. They are not committed. They show the current approved UI only; no pre-change screenshot set was captured.

## Backend, database and security

- No production API or frontend implementation changes were needed for the verified flows.
- No schema changes or EF migrations were made.
- Browser workflows used generated identities and an isolated test store. This run did **not** use PostgreSQL.
- The focused Supplier portal tests in this run used the test suite’s SQLite configuration: **7 passed, 0 failed, 0 skipped**.
- Supplier ownership was checked by querying the second Supplier workspace after the first Supplier’s PO; it returned no orders. The Warehouse Manager was forbidden from Supplier workspace access (403). Warehouse receipt and return operations used the Warehouse Manager bearer token and its assigned warehouse.
- Duplicate invoice replay returned 409; duplicate receipt returned 400; the existing focused backend lifecycle suite also exercises invalid shipment, ownership, receipt and invoice guards.
- Purchasing P07 in this repository contains the actual Supplier proposal inbox. P07’s separate Branch Request feed is not the Supplier proposal integration. No unsupported approval transitions or return-credit behavior were added.
- The nine existing untracked Supplier reports were preserved and not modified.

### PostgreSQL run unavailable in this session

`AUREVIX_TEST_POSTGRES_CONNECTION` was unset in the Codex process. Although the expected loopback port was listening and the expected data directory existed, without a connection string the database’s actual `data_directory` could not be queried. No attempt was made to connect to Neon or another database. The owner’s earlier focused PostgreSQL result of **9 passed, 0 failed, 0 skipped** is recorded as owner-reported, not as a run performed here.

To rerun focused backend verification from the owner’s PowerShell session, first make sure its environment variable points to the isolated test server. This script validates loopback host/port and the server-reported data directory before running tests, and does not print the connection string:

```powershell
$connectionString = $env:AUREVIX_TEST_POSTGRES_CONNECTION
if ([string]::IsNullOrWhiteSpace($connectionString)) { throw 'Set AUREVIX_TEST_POSTGRES_CONNECTION to the disposable local test database first.' }

$npgsqlPath = Join-Path $PWD 'src/backend/Aurevix.Api.Tests/bin/Debug/net10.0/Npgsql.dll'
Add-Type -Path $npgsqlPath
$builder = [Npgsql.NpgsqlConnectionStringBuilder]::new($connectionString)
if ($builder.Host -notin @('127.0.0.1', 'localhost', '::1') -or $builder.Port -ne 55432) {
    throw 'Refusing to run: connection must target the local isolated PostgreSQL port 55432.'
}

$connection = [Npgsql.NpgsqlConnection]::new($connectionString)
try {
    $connection.Open()
    $command = $connection.CreateCommand()
    $command.CommandText = "SELECT current_setting('data_directory')"
    $actualDirectory = [IO.Path]::GetFullPath([string]$command.ExecuteScalar())
    $expectedDirectory = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Temp/aurevix-pg-utf8-4701b7ad3cc54829a9cda3c8167fc6a1'))
    if (-not [string]::Equals($actualDirectory, $expectedDirectory, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Refusing to run: PostgreSQL data_directory does not match the expected isolated test directory.'
    }
}
finally { $connection.Dispose() }

dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --filter FullyQualifiedName~SupplierPortalTests --logger 'console;verbosity=minimal'
```

The focused tests use the project’s disposable test database behavior. Do not substitute a shared or production connection.

## Verification commands and results

| Command / check | Result |
|---|---|
| `$env:VITE_APP_MODE='real'; npm run build` | Passed; TypeScript project build and Vite production build. Vite emitted its existing >500 kB chunk advisory. |
| `$env:VITE_APP_MODE='demo'; npm run build` | Passed; TypeScript project build and Vite production build. Same existing chunk advisory. |
| `dotnet build src/backend/Aurevix.Api/Aurevix.Api.csproj --configuration Release --no-restore` | Passed; 0 warnings, 0 errors. |
| `AUREVIX_SUPPLIER_BROWSER=1` and local Chromium; `dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --filter FullyQualifiedName~SupplierBrowserTests --logger 'console;verbosity=normal'` | Passed; 1 passed, 0 failed, 0 skipped; 3m 17s. |
| `dotnet test src/backend/Aurevix.Api.Tests/Aurevix.Api.Tests.csproj --filter FullyQualifiedName~SupplierPortalTests --logger 'console;verbosity=minimal'` | Passed with SQLite test configuration; 7 passed, 0 failed, 0 skipped. |
| `node --import "data:text/javascript,import%20os%20from%20'node:os'%3Bos.userInfo%3D()%3D%3E(%7Busername%3A'test'%7D)" --import tsx --test tests/supplier-real.test.ts tests/shared-navigation.test.ts tests/purchasing-chat-real.test.ts` | Passed; 22 passed, 0 failed, 0 skipped. The `os.userInfo` shim works around this local Node/tsx environment issue without changing repository code. |
| `git diff --check` | Passed before the report was added; rerun after final edits/commit. |
| PostgreSQL focused Supplier suite in this session | Blocked: connection variable unavailable, so actual server data directory could not be verified. Owner previously reported 9/0/0. |

The focused Purchasing and Warehouse backend suites were not rerun independently because no application implementation changed; the browser flow exercised draft/issue, warehouse receipt and return endpoints, and Supplier portal tests cover the cross-module API lifecycle. No SMTP delivery, deployment, push, or migration was performed.

## Changes and Git state

Only these task files are intended as new deliverables:

- `src/backend/Aurevix.Api.Tests/SupplierBrowserTests.cs` — opt-in browser acceptance host and generated test data.
- `src/frontend/tests/supplier-real.browser.mjs` — Playwright workflow against the actual Real Mode UI and isolated API.
- `SUPPLIER_EXISTING_FUNCTIONALITY_FINAL_REPORT.md` — this report.

No dependencies, application files, schema, migrations or unrelated reports changed. The nine pre-existing untracked reports remain untracked. The final local verification commit hash is provided in the handoff; this report is included in that commit. No push or merge was performed.

## Recommended next phase

Run the owner-verified isolated PostgreSQL Supplier suite using the PowerShell guard above, then expand browser coverage only for the remaining acceptance gaps listed in the matrix: Supplier receipt detail rows, return detail action, all response/shipment states, search/filter/pagination, notification dismiss/unread behavior, account security/password/email verification, logout and full mobile chat/profile checks. Keep the existing UI and confirmed contract boundaries in place while doing so.
