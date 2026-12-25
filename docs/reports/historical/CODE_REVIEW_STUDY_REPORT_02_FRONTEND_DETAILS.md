# Appendix 02 continued — Frontend execution and role modules

This addendum explains module execution paths. The previous Appendix 02 contains the generated exact-path catalog, imports and detected exported/public types for frontend source, configuration, tests, docs and assets.

## App shell and authentication

- `src/frontend/src/main.tsx` mounts React and imports the app/global styles. `App.tsx` coordinates mode selection, login/logout, in-memory session, expiry checks, theme state and role portal selection. It is a client flow coordinator, not an authorization boundary.
- `src/frontend/src/app/config.ts` parses the public `VITE_APP_MODE` setting. `app/services.ts` selects Demo or Real authentication. `managerPreview.ts` and `vite.config.ts` gate a development preview using build-time flags; verify the production branch cannot enable this path.
- `src/frontend/src/services/auth.ts` defines the discriminated DemoSession/RealSession contracts. `services/mock/authService.ts` and `services/api/authService.ts` implement those separately. The Real adapter sends login JSON, attaches bearer tokens to protected requests and distinguishes auth, authorization and service failures. Tokens are held in the current in-memory session in the inspected flow.
- `services/passwordRecoveryService.ts`, `shared/auth/*` and `modules/shared/settings/*` provide account setup, recovery, password change, validation feedback and email verification UI. Browser-side password rules improve feedback; ASP.NET Identity is authoritative.
- `layouts/DashboardLayout.tsx`, `components/dashboard/*`, global CSS and `DemoBanner.tsx` are presentation. Frontend guards and hidden controls do not protect an API route.

## Admin portal

`modules/admin/AdminDashboard.tsx` composes Admin navigation/pages and mode-aware services. Admin pages cover account settings, audit, access/users, dashboard, locations, product catalogue, references and reports. `services/` contains feature adapters; `data/mocks/` and `mocks/` contain fictional data; `utils/` holds filtering/validation/formatting; feature type files define UI/API contracts; `components/` and `assets/` are visual building blocks. For Real-mode claims, follow a service request to the corresponding Admin controller. Role/permission toggles in a UI are not effective grants unless saved and enforced by the backend.

Review each Admin page for mode-specific services. A form or table is not evidence of persistence. The live API request, backend policy and server-side validation are the evidence. Some documentation names features as Demo-only from earlier milestones; compare dates and current implementation before reporting status.

## Branch Manager and Branch Staff

`modules/branch/BranchManagerModule.tsx` chooses Demo UI or `branch/real/BranchWorkspace`. The Real workspace fetches through `branch/real/branchApi.ts`, renders manager views, and reuses Branch Staff shell/home components for staff sessions. It ignores stale reads using a generation counter, serializes writes with a lock, reports expired sessions and refreshes after save. `BranchWorkflow.tsx` connects screens to API actions; employment helpers/components cover manager records; preview panels are feature-gated and labeled.

`modules/branch-staff/` owns a separate role entry, pages and staff contracts/data. Shared display components do not make the underlying role scopes identical. Demo stores are local fictional state. Verify the Branch API derives branch scope from the authenticated assignment and does not accept a client-selected branch as authorization.

## Warehouse Manager and Warehouse Staff

Warehouse Manager Real sessions are wrapped by `modules/warehouse/data/WarehouseRealProvider.tsx`. It calls typed operations in `services/api/warehouseService.ts`, maps API DTOs into `warehouseStore.ts` view models, syncs theme, polls/reloads, cancels stale requests and prevents concurrent writes. `warehouse/pages` and `components` consume the store contract. `warehouseDemo.tsx` contains fixtures/provider logic and is not evidence of database state.

Warehouse Staff has its own module entry/pages/components and Real provider. The scan UI accepts identifiers; it does not prove integration with physical barcode hardware. Receipt/stock mutations require server-side quantity, assignment and state checks. Do not treat a rendered scan result as a posted stock movement.

## Supplier portal

`modules/supplier/SupplierModule.tsx` chooses `LiveSupplier` for a Real session or `SupplierShell` for Demo. `services/useSupplier.ts` and `services/supplierApi.ts` load/mutate the Real workspace; `types/portal.ts` types the response. `pages/LiveOperations.tsx` and `LiveAccount.tsx` bind live supplier operations. Other presentation files such as `SupplierRemainingPages.tsx`, `SupplierSharedPages.tsx`, `SupplierPurchaseOrders.tsx` and `services/presentation.ts` must be checked at the call site before describing their content as persisted. Real chat uses the shared authenticated chat module; fictional chat is only a demo.

The live supplier API adapter rejects the wrong role, setup-incomplete sessions and missing tokens before requesting data. It maps 401/403 to session expiry, checks minimum response shape, and does not silently substitute demo records. The server remains responsible for Supplier ID/PO ownership.

## Purchasing P01–P11 file and flow map

Screen routing is in `modules/purchasing/utils/workspace.ts`; shell/composition and mode selection are in `PurchasingModule.tsx`; navigation is in `components/purchasingNavigation.ts` and `PurchasingLayout.tsx`.

| Screen | Main frontend files and connected sources | Review boundary |
|---|---|---|
| P01 Orders | `pages/RealDraftDashboard.tsx`, `pages/IssuedOrders.tsx`, `utils/realDashboard.ts`; Draft API plus buyer Supplier workspace. | Draft and issued order sources are different. Do not merge their counts or imply a full status history. |
| P02 Low Stock | `pages/RealLowStockPage.tsx`; `getStockPositions` in `services/realPurchasingService.ts`; Purchasing demand endpoint. | Status and quantities originate from Warehouse. Do not calculate an order quantity unless the approved formula and input fields exist. |
| P03 Reports | `pages/RealDraftReportsPage.tsx`, report utilities, `IssuedOrders`. | Label which dataset each metric/export represents. No spend or supplier performance unless supported by complete source records and approved definitions. |
| P04 Create/Edit | `pages/PurchaseOrderEditor.tsx`; `validateRealDraft` in `utils/drafts.ts`; Real draft service. | Frontend validation is convenience; backend must resolve active IDs and bounds again. Draft totals/prices are not final payable values. |
| P05 Details/Approval | `pages/OrderDetailsPage.tsx`, `RealPurchasingPilot.tsx`, buyer Supplier inbox/release operation. | Draft details, approval and release are distinct operations. Confirm server-side authority, owner and revision checks. |
| P06 Supplier Comparison | `pages/RealSupplierComparisonPage.tsx`, `hooks/useRealQuotations.ts`, `utils/quotationActivity.ts`. | Saved quotations are buyer-entered snapshots. Same product/unit/currency is needed to compare. No automatic winner, currency conversion, tax or payable total. |
| P07 Suggestions/Proposals | `pages/BranchRequests.tsx` plus Supplier proposal inbox. | Branch requests and supplier proposals have different owners/states. Unavailable sources must not appear as an empty queue. |
| P08 History/Performance | `pages/RealDraftHistoryPage.tsx`, `utils/draftHistory.ts`; Draft/quotation revision endpoints and issued-order projection. | The available history is not necessarily a complete purchase ledger or approved performance measure. |
| P09 Private Chat | `modules/shared/chat/SharedPrivateChatPage.tsx`, `modules/shared/chat/*`, Purchasing route and Real chat service. | REST polling, participants, read cursors and clearing behavior need API-level checks. This is not SignalR. |
| P10 Profile/Settings | `pages/RealPurchasingPreferencesPage.tsx`, shared profile/security components and preferences service. | Purchasing preferences are separate from Identity profile/role/password. Demo account fields remain local. |
| P11 Delivery Tracking | `delivery/RealDeliveryReceiptsPage.tsx`, `pages/IssuedOrders.tsx`, Supplier portal data. | Supplier shipment, invoice issue and Warehouse receipt are separate events. Purchasing receipt view is not a stock write. |

`RealFeatureUnavailable.tsx` provides an explicit no-mock fallback for missing contracts. Demo counterpart pages and fixtures remain separate. CSS and SVG asset maps implement appearance only; `data/mocks/` and presentation services contain fictional records, not backend persistence.
