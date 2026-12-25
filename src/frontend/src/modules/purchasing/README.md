# Purchasing Manager frontend (P01-P11)

The Purchasing module runs in two modes. They never mix data.

| Mode | Data source                                        | Started with                   |
| ---- | -------------------------------------------------- | ------------------------------ |
| Real | The Purchasing API, using the signed-in session    | `VITE_APP_MODE=real` (default) |
| Demo | Fictional records and drafts saved in this browser | `VITE_APP_MODE=demo`           |

If a real request fails, the page shows an error and a Retry button. It never shows demo records instead.

## Screens

| Screen                     | Real mode page                                                    | Demo mode page                      |
| -------------------------- | ----------------------------------------------------------------- | ----------------------------------- |
| P01 Orders dashboard       | `pages/RealDraftDashboard.tsx`                                    | `pages/PurchasingDashboard.tsx`     |
| P02 Low stock              | `pages/RealLowStockPage.tsx`                                      | `pages/LowStockPage.tsx`            |
| P03 Reports                | `pages/RealDraftReportsPage.tsx`, `pages/IssuedOrders.tsx`        | `pages/ReportsPage.tsx`             |
| P04 Create or edit a draft | `pages/PurchaseOrderEditor.tsx`                                   | same page                           |
| P05 Order details          | `pages/OrderDetailsPage.tsx`                                      | same page                           |
| P06 Supplier comparison    | `pages/RealSupplierComparisonPage.tsx`                            | `pages/SupplierComparisonPage.tsx`  |
| P07 Requests and proposals | `pages/BranchRequests.tsx` and the Supplier inbox                 | `pages/ProposalsPage.tsx`           |
| P08 History                | `pages/RealDraftHistoryPage.tsx`, `pages/IssuedOrders.tsx`        | `pages/HistoryPage.tsx`             |
| P09 Private chat           | shared chat page                                                  | shared chat page                    |
| P10 Settings               | `pages/RealPurchasingPreferencesPage.tsx`                         | `account/AccountWorkspace.tsx`      |
| P11 Tracking               | `delivery/RealDeliveryReceiptsPage.tsx`, `pages/IssuedOrders.tsx` | `delivery/DeliveryTrackingPage.tsx` |

## Real mode behavior

- P01, P03, P08 and P11 use the authenticated buyer's Supplier workspace for issued orders, responses, shipments, order value and invoice status. Warehouse receipts remain separate. The issued order export has its own stage filter and includes all issue dates. Draft and quotation reports use their own period and supplier filters.
- P02 reads `GET /api/purchasing/purchase-orders/stock-positions`. Warehouse determines the status, including quarantine. A shortage with active catalog and warehouse links can open P04. The buyer enters the quantity. The portal does not infer an order quantity from incoming or reserved stock.
- P04 and P05 use registered suppliers, active warehouses and catalog SKUs. The API only supplies sample options in Testing. Issuing a draft uses the existing buyer release command with its revision and line prices. Superseded drafts and issued orders cannot be reissued. P08 can display revisions after issue.
- P06 supports manual quotation entry and catalog selection. Only matching supplier, SKU and unit identifiers enable the draft shortcut. A saved quotation records what the buyer entered. Supplier verification requires a separate contract.
- P07 reads `GET /api/purchasing/purchase-orders/branch-requests`. It groups Branch Manager warehouse requests by request group and displays the status maintained by Warehouse. Warehouse managers retain approval and rejection authority. Supplier proposal review uses the buyer inbox. Both demand endpoints require PurchasingManager and expose cross-site operational data without staff notes.
- P09 uses shared chat. P10 uses shared password change and versioned preferences. The browser test changes only an ephemeral account's password.

The [open decisions](../../../../../docs/open-decisions.md) cover PO approval, cancellation and closure, replenishment calculations, and supplier performance measures. Adding these actions needs confirmed permissions and transition rules.

## Where to find things

| Folder or file                                                                       | Purpose                                                                                       |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `RealPurchasingModule.tsx`                                                           | Starts `PurchasingModule.tsx` with the real API service                                       |
| `PurchasingModule.tsx`                                                               | Reads the URL hash, loads the workspace and protects unsaved edits                            |
| `pages/RealPurchasingScreens.tsx`, `pages/DemoPurchasingScreens.tsx`                 | Choose the page for each screen in one mode                                                   |
| `pages/`, `delivery/`, `account/`                                                    | One component for each screen                                                                 |
| `orders/`                                                                            | The parts of the P04 and P05 pages: product lines, saved drafts and revision history          |
| `quotations/`                                                                        | The parts of the P06 page: offers, table, details, history and form                           |
| `dashboard/`                                                                         | The parts of the real P01 page: order list, work queue and saved records                      |
| `stock/`                                                                             | The parts of the real P02 page: loading, stock details and sharing a shortage with a supplier |
| `reports/`                                                                           | The parts of the real P03 page: activity chart and report tables                              |
| `history/`                                                                           | The parts of the real P08 page: draft and quotation timelines, which share `useRevisions.ts`  |
| `components/`                                                                        | Layout, dialogs, lists and other reusable parts                                               |
| `services/realPurchasingService.ts`                                                  | Calls the Purchasing API                                                                      |
| `services/apiErrors.ts`                                                              | Turns every API error format into one user message                                            |
| `services/workspaceService.ts`                                                       | Saves demo drafts in the browser                                                              |
| `utils/drafts.ts`                                                                    | Draft validation. The API repeats these checks in `PurchaseOrderValidator.cs`                 |
| `utils/quotationForm.ts`                                                             | Quotation form values, and how two revisions are compared                                     |
| `utils/purchaseOrderLimits.ts`, `utils/quotationLimits.ts`, `utils/reportPeriods.ts` | Limits and report periods, checked against the C# values by `tests/purchasing-limits.test.ts` |
| `utils/issuedOrders.ts`                                                              | Filters, sorting and CSV columns of the issued-order list                                     |
| `utils/screenRules.ts`                                                               | Which screens need the drafts, allow search and use which heading                             |
| `utils/orderLifecycle.ts`                                                            | Which label each lifecycle stage gets on the P05 page                                         |
| `utils/notifications.ts`                                                             | Turns supplier updates into notification items                                                |
| `utils/businessDate.ts`                                                              | The current business date in Sri Lankan time                                                  |
| `utils/lowStock.ts`                                                                  | Status filter, sorting and the quantity check of the P02 page                                 |
| `utils/realDashboard.ts`                                                             | Order rows, filters and totals of the P01 page                                                |
| `utils/draftReports.ts`, `utils/quotationActivity.ts`, `utils/draftHistory.ts`       | Report and history rules, with their CSV columns                                              |
| `utils/workspace.ts`                                                                 | Route parsing, names and dates. CSV files are written by `src/utils/csv.ts`                   |
| `hooks/`                                                                             | Shared React hooks                                                                            |
| `styles/`                                                                            | Purchasing styles that follow Figma. The import order in `PurchasingModule.tsx` matters       |
| `chat/`                                                                              | Chat services used by the shared chat page                                                    |
| `types/domain.ts`                                                                    | Records, routes and the service contract                                                      |
| `data/mocks/`                                                                        | Fictional demo records                                                                        |
| `tests/`                                                                             | Small pages used only by browser scripts                                                      |

The API code is in `src/backend/Aurevix.Api/Modules/Purchasing/`.

## Demo data in the browser

| Storage key                                            | Content                      |
| ------------------------------------------------------ | ---------------------------- |
| `aurevix.purchasing.demo.v1`                           | Demo drafts and review notes |
| `aurevix.purchasing.account.demo.v1.<user>`            | Demo profile and theme       |
| `aurevix.purchasing.private-chat.v1:<user>:<username>` | Demo chat messages           |

Saved data is checked when it is loaded. Invalid data is ignored and a warning asks the user to reset it. No password or token is stored. Demo drafts are not shared with other browsers.

## Run the unit tests

From `src/frontend`:

```powershell
npm.cmd test
npm.cmd run test:typecheck
npm.cmd run lint
# One file only:
npx.cmd tsx --test tests/purchasing-workspace.test.ts
```

## Run the browser regression

From the repository root in PowerShell, with the existing npm packages, Playwright Chromium and .NET dependencies installed, run the following commands. The opt-in test uses a loopback ASP.NET Core host and isolated in-memory SQLite with separate request connections. It never requires a Neon connection.

```powershell
Push-Location src/frontend
$env:VITE_APP_MODE = 'demo'
npm.cmd run build -- --outDir dist/demo-review
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir dist/real-review
Pop-Location
$env:AUREVIX_PURCHASING_BROWSER = '1'
dotnet test src/backend/Aurevix.Api.Tests --filter FullyQualifiedName~PurchasingBrowserFlows
```

The older `tests/purchasing*.browser.mjs` scripts, except `purchasing-flows`, need a separate preview server and a Chrome debugger. They were written for earlier screens and need updating before use.

## Approved Figma references

File `tMWWOQTDuH2XsolSOPMaKH`:

| Screen | Desktop Light | Desktop Dark | Mobile Light | Mobile Dark |
| ------ | ------------- | ------------ | ------------ | ----------- |
| P01    | 42:1300       | 42:1492      | 42:4432      | 42:4616     |
| P02    | 42:1610       | 42:1824      | 42:4720      | 42:4910     |
| P03    | 42:1964       | 42:2156      | 42:5020      | 42:5204     |
| P04    | 42:2274       | 42:2479      | 42:5308      | 42:5489     |
| P05    | 42:2610       | 42:2833      | 42:5590      | 42:5789     |
| P06    | 42:2982       | 42:3196      | 42:5908      | 42:6098     |
| P07    | 42:3336       | 42:3550      | 42:6208      | 42:6398     |
| P08    | 42:3690       | 42:3904      | 42:6508      | 42:6698     |

P09: desktop 1361:3868 (light) and 1361:4548 (dark). P10: profile 1383:3575 and 1383:3844, settings 1383:4113 and 1383:4368. P11: 1398:3575 and 1398:3932.

## Decisions still required

These rules need team approval, so the related actions are not available yet.

| Reference | Restricted behavior                                                                                             |
| --------- | --------------------------------------------------------------------------------------------------------------- |
| TBD-03    | Approval/issuing authority and permission matrix: unavailable, never inferred from the role label               |
| TBD-05/06 | PO exceptional transitions, acceptance/rejection/amendments/cancellation/closure: no mutations                  |
| TBD-11    | Incoming/reserved/open-order replenishment formula: no computed suggested quantity                              |
| TBD-12    | Quotes, tax, freight, discounts, rounding: demo line subtotal only; no final financial total                    |
| TBD-13    | Partial/damaged receipts and stock/closure posting: Warehouse owns this; read-only evidence                     |
| TBD-14    | Supplier-facing visibility: a supplier sees only their own orders and offers; wider access needs approval       |
| TBD-21/22 | Expenses, report inclusion, on-time/lead-time/performance definitions: no financial spend or reliability scores |
