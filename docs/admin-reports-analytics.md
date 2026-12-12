# Admin A10 — Reports & Analytics

Implemented for manual review on `feature/admin-reports-analytics`, starting at integrated `e5d363b`. A04 and A06 remain in the same Admin workspace. No dependencies, authentication, backend, Purchasing or other role implementation files changed.

## Figma inspected

File: [AUREVIX](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH). Screenshots and design context were inspected using the Figma design-to-code skill before coding.

| Design | Light | Dark |
| --- | --- | --- |
| A10 desktop | 34:1432 | 34:1571 |
| Custom Date Range | 1229:3523 | 1229:3607 |
| Reporting Period | 1229:3539 | 1229:3623 |
| Report Locations | 1229:3555 | 1229:3639 |
| Export formats | 1229:3574 | 1229:3658 |
| PDF Preview | 1229:3575 | 1229:3659 |
| CSV Preview | 1229:3584 | 1229:3668 |
| Export status | 1156:3711 | 1156:3719 |

A09 is now available through **View Audit & Activity Logs →**, using `#/admin/audit-logs` with Reports as its active parent section. Browser history and the A09 return control preserve report filters. See [A09 implementation and read-only boundaries](admin-audit-logs.md). Export interfaces still generate no files, as specified by the prototypes. The export status label says Preview rather than implying a queued job.

## Integration and behavior

- Sidebar **Reports** and Dashboard **View reports** open `#/admin/reports`. Active icons, browser history and skip navigation work. Exact parsing preserves every existing Admin destination; unknown routes safely return to Dashboard.
- `AdminDashboard` retains the filters across navigation and creates `createAdminReportService(session, locationService)` using the same session-scoped A06 service. Reporting cannot reset or edit location definitions. Active Branch/Warehouse names and additions appear in report filters; planned and storage records are not independent report locations.
- A04's existing `useAdminAppearance` / `chooseAppearance` mechanism controls Reports, including OS changes in System mode and explicit header overrides. Settings drafts remain intact across Reports navigation.
- Last 7/30/90 Days and custom inclusive UTC ranges recalculate results. Missing, impossible and reversed dates are rejected. A local preview limit of 366 days prevents excessively broad requests. Cancel/Escape discards the date draft. Invalid/unavailable locations are rejected without silently switching scope.
- Loading, unavailable/retry/reset and empty states are explicit. Missing samples show unavailable KPI values and disable export; they do not imply zero physical stock. A06 additions without sample records remain selectable and get this empty state.
- Native shared dialogs support Tab, reverse Tab, Escape and focus restoration. Options support arrow keys, Home and End, with a keyboard-visible Close option. Form labels/errors are associated. A clipped wrapper around the chart's accessible numeric table prevents narrow-page overflow.

## Fictional data definitions

The fixed demo calendar ends **2026-10-27** and contains 90 days of numeric daily aggregates. These are separate reporting fixtures, not the five editable A07 products or live backend records. Initial values match Figma: **1,284 products**, **38 low-stock items**, **12 pending POs**, chart pairs **58/42, 72/56, 65/48, 86/71**, and low-stock counts **15/11/8/4**.

- Products are distinct overlapping fictional sets `report-product-1..N`, using the latest sampled snapshot within the selected range. Counts across locations are not naively summed.
- Low-stock and pending POs sum the selected locations' latest snapshot aggregates. These are illustrative counts, not approved replenishment formulas or lifecycle rules.
- Movements sum matching daily records. Four intervals partition the selected range; default Week 1–4 labels match Figma. Actual inclusive interval dates are in the accessible table. These bins are a preview convention, not an approved business calendar.
- Presets share an end date, so snapshot KPIs may stay the same while movement totals change. The visible scope note explains this distinction and the fixed calendar.
- Low-stock bars scale against the largest selected count, with a minimum denominator of one. They are not stock percentages or reorder thresholds.
- Samples already contain parent-level aggregates. Changing a storage definition does not move inventory or invent historical samples. A06 name edits appear immediately, but a newly added location has no fictional reporting history.

Production metric definitions, location permissions, export contracts and API endpoints still require team agreement.

## Export and mode boundaries

Export Report opens PDF/CSV choices and their prototype summaries. Expandable sample data shows the current period/location and numeric results. PDF summarizes KPIs and both chart datasets. CSV shows the first twelve daily rows and total matching count in an internally scrolling table. View export status explains the unavailable backend. Nothing downloads, prints, persists, generates or queues a file.

Every reporting service method requires Admin and matching Demo adapters. Real calls reject before reading locations or returning fixtures. Real UI cannot show a stale Demo result. There are no reporting endpoints in the current backend; Real sessions retain the existing authenticated account destination. `App.tsx`, role priority and authentication were not changed. Frontend checks are not backend authorization.

Demo queries make no network or browser-storage calls, clone input/output data and do not mutate fixtures. Logout/reload resets report filters and other session-only Admin data through the existing session lifecycle; shared theme behavior is preserved.

## Changed files

Frontend paths are relative to `src/frontend/`:

| Files | Purpose |
| --- | --- |
| `src/modules/admin/pages/AdminReports.tsx` | A10 page, load states, filters and dialogs |
| `src/modules/admin/components/ReportCharts.tsx`, `ReportDialogs.tsx` | Chart and preview components |
| `src/modules/admin/types/reportTypes.ts`, `utils/reports.ts` | Contracts, validation and aggregation |
| `src/modules/admin/data/mocks/reportData.ts`, `services/adminReportService.ts` | Fictional aggregates and guarded service |
| `src/modules/admin/styles/reports.css`, `reportAssets.ts` | Scoped themes/responsiveness and asset mapping |
| `public/figma-assets/admin/reports/*.svg` | Six exact Figma exports at native dimensions; existing shared shield/header assets reused |
| `src/modules/admin/pages/AdminDashboard.tsx`, `accessTypes.ts`, `utils/access.ts` | Session service, retained filters and exact route |
| `src/modules/admin/components/AdminChrome.tsx`, `AdminIcon.tsx`, `AdminInsights.tsx` | Sidebar, icon and Quick Action integration |
| `tests/admin-reports.test.ts`, `admin-reports.browser.mjs` | A10 automated coverage |
| `tests/admin.browser.mjs` | Enabled navigation expectations; no assertions removed |
| `src/modules/admin/README.md`, `docs/README.md`, this file | Implementation and verification notes |

A04/A06 feature implementation, global CSS and root `package-lock.json` were not modified. A10's body minimum-width override applies only while A10 is mounted, accommodating classic scrollbars at 320px.

## Verification

From `src/frontend` in PowerShell:

```powershell
$env:VITE_APP_MODE='demo'
npm.cmd run build
$env:VITE_APP_MODE='real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
npx.cmd --no-install eslint src/App.tsx src/layouts src/modules/admin
node --test
```

Both builds pass, retaining Vite's existing >500 kB chunk warning. Scoped ESLint passes. **109 Node tests pass, 0 fail, 0 skip**, including twelve new A10 tests for calculations, custom ranges, locations, empty states, previews, isolation, authorization, exact routes and asset geometry.

Full-project `npm.cmd run lint` was also run and **fails with 17 pre-existing errors** in untouched teammate files: Branch Staff `StaffNotifications.tsx`, `pages/Settings.tsx`, `staffDemo.tsx`; Branch `BranchNotifications.tsx`, `BranchPopup.tsx`, `BranchSidebar.tsx`, `data/portalDemo.tsx`; Supplier `SupplierModule.tsx`, `SupplierRemainingPages.tsx`. Rules include synchronous effect state updates, mixed Fast Refresh exports, an unnecessary regex escape and an unused variable. These files match the starting commit and were not modified to make this task's checks pass.

Browser scripts run sequentially using an isolated Chrome debugger on `127.0.0.1:9227`, Demo production preview `4173` and separate Real preview `4174`:

```powershell
node tests/admin-reports.browser.mjs
node tests/admin.browser.mjs
node tests/admin-settings.browser.mjs
node tests/admin-locations.browser.mjs
node tests/admin-access.browser.mjs
node tests/admin-products.browser.mjs
node tests/admin-references.browser.mjs
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
node tests/purchasing-chat.browser.mjs
node tests/purchasing-account.browser.mjs
node tests/purchasing-delivery.browser.mjs
node tests/purchasing-integration.browser.mjs
$env:AUREVIX_TEST_ROLE='Admin'
node tests/purchasing-real.browser.mjs
$env:AUREVIX_TEST_ROLE='PurchasingManager'
node tests/purchasing-real.browser.mjs
```

A10 checks include navigation/history/skip, KPI/chart reconciliation, all filters and custom validation/cancel/reset/empty states, previews/status/no files, Settings System/draft/header behavior, shared A06 names, storage isolation, logout/reload resets and zero API calls. Both themes are checked at **320, 390, 600, 768, 900, 901, 1024, 1280, 1440px**, with ten responsive keyboard dialog checks at 320/768px. Six SVGs load and render at native dimensions. Screenshots in `%TEMP%\aurevix-admin-reports-review` were visually compared with Figma; this is not pixel-diff certification. Real authentication regressions use intercepted synthetic responses, not a live backend.

All fifteen browser runs listed above passed. The initial narrow-screen chart-table overflow found during development was corrected and the full A10 browser suite rerun successfully.

Manual review: `http://127.0.0.1:4173/#/admin/reports`, using the existing public fictional Admin login. Changes remain unstaged. No branch switches, commits, pushes, merges or deployments were performed.
