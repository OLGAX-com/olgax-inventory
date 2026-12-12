# Branch Manager portal

Real Mode requires the normal authenticated Branch Manager session and a successful branch workspace response. All stock counts, requests, reviews, messages, tasks, exports, profile saves, theme preferences and password changes use the existing APIs. The server determines the branch and authorized records. No schema changes or fixture provisioning are needed for this frontend work.

## Comparison and integration roadmap

API paths in the table are relative to `/api/branch`. The database column describes future work for the missing feature. Priorities reflect the remaining gaps in the original design.

| Page | Feature | Existing API | Missing API | Database requirements | Priority |
|---|---|---|---|---|---|
| Home | Reuses the original branch banner, KPI grid, priority actions and trend chart. Recent activity opens History. The chart shows recorded count adjustments. The separate preview chart shows requested and received units. | GET workspace | Actual inbound receipts and issues, historical comparisons, branch hours, phone and photo | Link fulfilment movements to branch/SKU/time and add optional location metadata | High |
| Inventory | Original stock table, status chips and CSV export, plus category filter, pagination, item details and physical count. Lot availability is a separate preview. | GET workspace, PUT stock | Per-lot stock, best-before dates and product media | Branch/SKU/lot balances and media references | High |
| Requests | Reuses the multi-line editor, status tabs, expandable warehouse requests and paging. Staff approval/rejection uses real request IDs. The preview shows the warehouse fulfilment stages. | GET workspace, POST warehouse-requests, PATCH entries/{id} | Warehouse acceptance, dispatch and receipt tracking | Link request groups/lines with warehouse decisions and deliveries | High |
| History | Original request, removal and download panels plus searchable activity, date and status filters, expandable details and paging. Warehouse fulfilment history is a separate preview. | GET workspace, POST report-exports | Server-side search, immutable export snapshots and downstream fulfilment events | Indexed branch/time events, snapshot or file references | Medium |
| Exceptions | Reuses summary cards, item tables, review controls and private staff message form. Item details expose the recorded note. Expiring lots use a separate preview. | GET workspace, PATCH entries/{id}, POST entries | Structured batch/expiry and expiry thresholds | Reference a lot from each applicable exception | High |
| Reports | Reuses filters, KPIs, category breakdown, highlights and CSV/print controls. Existing exports record the event before producing the file. Warehouse receipts use a separate preview chart. | GET workspace, POST report-exports | Actual receipt/issue series, dated valuation and saved report versions | Movement quantities, historical unit costs and snapshot references | Medium |
| Staff Details | Original directory, role filter and employee card. Displays active members, their assigned tasks and an operational assignment form. Shift coverage is a separate team-level preview. | GET workspace, POST entries | Authorized roster, shift and work-contact fields | Branch-scoped shift assignments and explicit field permissions | Medium |
| Profile | Original picture, editable personal/contact forms, save controls and eight read-only Employment & Account Details fields. Entirely live. | GET/PUT personal-details, GET me/employment | None for the current profile contract | Populate HR-owned data through the authorized process | Low |
| Settings | Original identity card, light/dark swatches, save/cancel and existing Change Password interface, validation and strength meter. Entirely live. | GET workspace, PUT settings, POST me/change-password | None for these controls | Existing membership and Identity state suffice | Low |
| Chat | Original directory search, bubbles, composer and new-conversation dialog. The empty directory uses the same layout. Entirely live. | GET workspace, POST entries | Dedicated conversation paging and read receipts if required | Participant and read cursor indexes for larger histories | Medium |
| Header and notifications | Original sidebar, search, account menu, Figma bell and notification popover. Stock alerts come from inventory. Marking activity read persists the cursor. A separately labelled delivery notice is preview-only. | GET workspace, PUT notifications/read | Per-alert dismiss/read, if required | Per-member event state for individual decisions | Low |

The authenticated scope includes only authorized branch contacts. Coworker salary, personal identity documents, phone numbers and employee-specific shift assignments are never populated from preview fixtures. The existing branch contract supplies product categories and barcodes, but no product images or branch photo; the live banner uses the existing AUREVIX brand asset.

## Development preview

`VITE_BRANCH_MANAGER_UI_PREVIEW=true` opts the Real Mode manager into read-only examples of *missing* lot, fulfilment, receipts and shift data. These panels share one fictional scenario and carry a visible “Preview data” label. No sample identifier is passed to any operational form. The preview is excluded in builds, including when the flag is explicitly supplied, in Vite preview and production mode, and in Demo Mode. Workspace failures show the existing error and Reload action. Profile, Settings, Chat, the active directory, genuine requests, operational notification counts and live stock always use authenticated data.

## Run on Kali

Use these commands from separate Zsh terminals after applying the frontend patch to the existing feature branch. Use existing credentials. No seeding or migration is part of this phase.

**Backend**

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory'
export DOTNET_ROOT=/opt/dotnet PATH="/opt/dotnet:$PATH"
export NUGET_PACKAGES=/var/tmp/aurevix-dotnet-sandeepa/packages
ASPNETCORE_ENVIRONMENT=Development AUREVIX_DATABASE_TARGET=neon-development \
  dotnet run --no-launch-profile --project src/backend/Aurevix.Api -- --urls http://localhost:5201
```

**Frontend with examples**

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
[[ -x node_modules/.bin/vite ]] || npm ci
VITE_APP_MODE=real VITE_BRANCH_MANAGER_UI_PREVIEW=true npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open http://127.0.0.1:5173 and sign in with the existing Branch Manager account. Stop Vite with Ctrl+C before switching configurations. Stop the backend with Ctrl+C in its terminal.

**Genuine Real Mode** (from the frontend directory)

```zsh
VITE_APP_MODE=real VITE_BRANCH_MANAGER_UI_PREVIEW=false npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

**Original Demo Mode** (from the frontend directory)

```zsh
VITE_APP_MODE=demo npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

## Verification

From the frontend directory:

```zsh
npm test
npm run test:typecheck
VITE_APP_MODE=demo npm run build
VITE_APP_MODE=real VITE_BRANCH_MANAGER_UI_PREVIEW=true npm run build
```

For a repeatable visual check, start Vite with the development preview above. Run the following from a third terminal. The browser test intercepts all API requests in its own browser context and uses fictional records. It checks all ten destinations at 1440, 820 and 390 pixels, including both themes, the product dialog, and workspace error handling. It can save screenshots without accessing Neon or exposing employee data.

```zsh
cd '/run/media/sandeepa/New Volume/olgax-inventory/src/frontend'
AUREVIX_BROWSER_PATH=/usr/bin/brave-browser AUREVIX_EXPECT_PREVIEW=true \
  AUREVIX_SCREENSHOT_DIR=/tmp/aurevix-manager-screens node tests/branch-manager-layout.browser.mjs
```

With the genuine Real Mode server running, repeat with `AUREVIX_EXPECT_PREVIEW=false` and another output directory. The existing `tests/branch-live.browser.mjs` checks live login, profile, refresh and logout using the two existing dedicated accounts.

## Files in this change

Compared with the feature branch working tree including the pending employment and password work.

| Change | Repository path |
|---|---|
| Created | `docs/branch-manager-ui.md` |
| Created | `src/frontend/src/app/managerPreview.ts` |
| Modified | `src/frontend/src/modules/branch/components/BranchOverview.tsx` |
| Modified | `src/frontend/src/modules/branch/components/InventoryTrendChart.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ChatPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/HomePage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/InventoryPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ProfilePage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/ReportsPage.tsx` |
| Modified | `src/frontend/src/modules/branch/pages/Shared.tsx` |
| Created | `src/frontend/src/modules/branch/real/ActivityHistory.tsx` |
| Modified | `src/frontend/src/modules/branch/real/BranchWorkflow.tsx` |
| Modified | `src/frontend/src/modules/branch/real/BranchWorkspace.tsx` |
| Created | `src/frontend/src/modules/branch/real/ManagerDialog.tsx` |
| Created | `src/frontend/src/modules/branch/real/ManagerNotifications.tsx` |
| Modified | `src/frontend/src/modules/branch/real/PersonalProfile.tsx` |
| Modified | `src/frontend/src/modules/branch/real/RealBranchSettings.tsx` |
| Modified | `src/frontend/src/modules/branch/real/RealManagerExceptions.tsx` |
| Modified | `src/frontend/src/modules/branch/real/RealManagerHistory.tsx` |
| Modified | `src/frontend/src/modules/branch/real/RealManagerRequests.tsx` |
| Modified | `src/frontend/src/modules/branch/real/RealManagerStaffDetails.tsx` |
| Modified | `src/frontend/src/modules/branch/real/WarehouseRequest.tsx` |
| Created | `src/frontend/src/modules/branch/real/managerRecords.ts` |
| Created | `src/frontend/src/modules/branch/real/preview/ManagerPreview.tsx` |
| Created | `src/frontend/src/modules/branch/real/preview/fulfilment.ts` |
| Modified | `src/frontend/src/modules/branch/styles/real.css` |
| Created | `src/frontend/tests/branch-manager-layout.browser.mjs` |
| Created | `src/frontend/tests/branch-manager-reconstruction.test.ts` |
| Modified | `src/frontend/vite.config.ts` |
