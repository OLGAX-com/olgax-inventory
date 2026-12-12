# Admin A09 — Audit & Activity Logs

Real Mode now shows server-generated account security events. The existing Reports link opens A09 in both modes. See [Phase 4 contracts and validation](admin-authentication-phase4.md) for the live endpoints, event definitions and operational requirements.

Final Phase 4 browser validation on 29 November 2026 passed both Real and Demo A09 suites using directly launched Playwright Chromium. Real checks used temporary accounts and disposable PostgreSQL 16. The Demo suite observed zero API requests. The Phase 4 report records the live coverage and the intercepted outage and delayed-response scenarios.

Implemented on `feature/admin-audit-logs`, starting at `7616149` with A10 already present. This is a read-only fictional preview, not captured activity or a genuine backend audit trail.

## Design and integration

Inspected current screenshots and design context from Figma file `tMWWOQTDuH2XsolSOPMaKH` using the Figma design-to-code skill:

| Screen | Light | Dark |
| --- | --- | --- |
| A09 Audit & Activity Logs | 34:1186 | 34:1342 |
| A10 Reports & Analytics | 34:1432 | 34:1571 |

The A09 layout includes filters, five visible activity rows, selected highlighting, a record-details panel, comparison and pagination. Six exact SVGs are stored locally at native dimensions; the shared shield, logo and Admin header assets are reused. No dependencies were added.

Two explicit navigation requirements take precedence over the static A09 frame: Reports is highlighted as the parent section instead of Dashboard, and a compact **← Reports & Analytics** control provides a keyboard-accessible return path.

## Routes and shared state

- A10's former unavailable button is now **View Audit & Activity Logs →**, opening `#/admin/audit-logs` through the existing hash router.
- Browser Back from A09 returns to A10 when opened there, and Forward restores A09. The return button also works when A09 is opened directly.
- Direct audit links resolve after an authorized Demo Admin login. Exact parsing rejects unsupported suffixes, query variants and aliases. Reports remains active on A09; clicking its sidebar item opens A10.
- No Audit link was added to Dashboard Recent Activity.
- `AdminDashboard` owns audit filters/page/selection, preserving them while navigating between Admin pages. Existing report filters, location service and Settings draft remain intact.
- Existing `useAdminAppearance` / `chooseAppearance` controls Light, Dark, System OS changes and explicit header overrides on both screens. Authentication, role priority and logout handling were not changed.

## Dataset, filtering and selection

The fixed, disclosed Demo clock is **22 Oct 2026, 23:59:59.999 Asia/Colombo**. The five illustrated records are timestamped 20–22 Oct and appear under default **All Events / Last 7 Days**. The variant record `LOG-002` is initially selected. Seven explicit older fictional fixtures dated August–October enable historical pagination; they are not generated when filters change or rebased to the current date.

Search normalizes case and whitespace and matches actor, role, record ID, event ID, action, summary and entity. Event-type filters cover User Accounts, Product Catalog, Warehouse, Purchasing and Administration. Time choices are Last 24 Hours, Last 7/30/90 Days and All Time. Filtering compares parsed timestamp instants against the fixed dataset clock: lower bound exclusive, upper bound inclusive. Future and invalid timestamps are excluded, including under All Time.

The list sorts newest first and shows five records per page. Default has one page; All Time has twelve records over three pages. When a filter changes, a still-matching selection is retained and its page becomes visible. Otherwise selection/page reset to the first matching record, or to an empty state. Explicit pagination selects the first visible record on the new page, keeping details aligned with the visible highlight. Out-of-range pages are clamped.

Arrow Up/Down, Home and End select visible event buttons with roving Tab focus. Enter/Space uses native button behavior. At narrow widths, **View selected record details ↓** scrolls and focuses the details panel without changing the route. Selects, search, pagination, return navigation and the shared menu remain keyboard-accessible.

## Details and read-only boundaries

Details show event ID/title, action, actor/role, entity, affected record ID and the original timestamp displayed in Asia/Colombo. The only supplied comparison is `LOG-002`'s variant label **250g → 250 g**, matching Figma. Other events explicitly say Before/After data is unavailable; no status transition, stock quantity or role change is inferred.

`createAdminAuditService(session)` exposes only `mode` and `getEvents()`. It returns cloned static fixtures and has no create/edit/delete, automatic event capture, subscription, export or browser-storage methods. Activities performed elsewhere in the demo do not append audit records. Actor display roles are fictional labels, not new JWT roles or permission grants.

The APPEND-ONLY badge describes the intended backend policy only. Visible explanatory text identifies this as a read-only preview, not captured activity, persisted backend logs or cryptographic tamper protection. No backend integrity guarantees are claimed.

Demo reads require a Demo Admin and use cloned fixtures. The Demo tests below describe that adapter. Real reads require a current Admin session and use separate list and detail API calls. Real filters are applied by the API, and failed calls show an error and Retry. The Real detail panel shows the actual outcome and any recorded profile field names. It displays no Demo comparisons.

Reload/logout reset audit view state through the existing session lifecycle. Other module storage is preserved. No backend contract, Login, Purchasing, Branch, Branch Staff or Supplier implementation file changed.

## Changed files

Frontend paths below are relative to `src/frontend/`:

| Files | Purpose |
| --- | --- |
| `src/modules/admin/pages/AdminAuditLogs.tsx` | A09 filters, history, pagination and selection |
| `src/modules/admin/components/AuditRecordDetails.tsx` | Read-only details and available comparison |
| `src/modules/admin/types/auditTypes.ts`, `utils/audit.ts` | Typed records, timestamp filtering and selection helpers |
| `src/modules/admin/data/mocks/auditData.ts`, `services/adminAuditService.ts` | Static fictional dataset and guarded read-only service |
| `src/modules/admin/styles/audit.css`, `auditAssets.ts` | Scoped responsive themes and asset mapping |
| `public/figma-assets/admin/audit/*.svg` | Six exact Figma exports |
| `src/modules/admin/pages/AdminDashboard.tsx`, `accessTypes.ts`, `utils/access.ts` | Session view/service and exact audit route |
| `src/modules/admin/pages/AdminReports.tsx` | Functional A10 → A09 button |
| `src/modules/admin/components/AdminChrome.tsx`, `AdminIcon.tsx` | Reports parent highlighting and additional icon mappings |
| `tests/admin-audit.test.ts`, `admin-audit.browser.mjs` | New A09 unit/browser coverage |
| `tests/admin-reports.browser.mjs`, `admin-reports.test.ts`, `admin-settings.test.ts` | Update A09 navigation/route expectations while retaining regression coverage |
| `docs/admin-audit-logs.md`, `docs/admin-reports-analytics.md`, `docs/README.md`, `src/modules/admin/README.md` | Current integration and verification documentation |

## Verification

Run from `src/frontend` in PowerShell:

```powershell
$env:VITE_APP_MODE='demo'
npm.cmd run build
$env:VITE_APP_MODE='real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
npx.cmd --no-install eslint src/App.tsx src/layouts src/modules/admin
node --test
```

Both builds pass with the existing Vite >500 kB chunk warning. Scoped ESLint passes without diagnostics. **122 Node tests pass, 0 fail, 0 skip**, including thirteen new A09 tests covering fixtures, search, timestamp boundaries, filters, pagination, selection, comparisons, read-only behavior, authorization, isolation, exact routes and asset geometry.

The A09 suites use direct Playwright Chromium and the previews described in the [Phase 4 report](admin-authentication-phase4.md). The other milestone scripts below historically used an isolated Chrome debugger on `127.0.0.1:9227`.

```powershell
node tests/admin-audit.browser.mjs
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

A09 checks cover A10 reciprocal/history/direct routing, Reports parent state, search/filter combinations, timestamp-based periods, pagination, retained/removed selection, details, comparison/unavailable values, read-only controls, empty/reset, keyboard selection, mobile details focus, Settings System/draft behavior, retained A10 filters, other Admin destinations, non-Admin deep-link denial, logout/reload/storage isolation and zero API calls.

Both themes are checked at **320, 390, 600, 768, 900, 901, 1024, 1280 and 1440px**, with all six SVGs loaded and rendered at native geometry. Screenshots in `%TEMP%\aurevix-admin-audit-review` were visually checked against the inspected frames; no pixel-diff certification is claimed. Existing Real authentication regressions use intercepted synthetic responses, not a live backend.

All sixteen browser runs listed above passed, including existing Admin/Login/Products/Settings/Branches/Reports/Purchasing regressions. The scoped lint/build/test commands above are the checks run for this task; a full-project lint result is not claimed.

During verification, an older Settings test still classified the new audit route as unknown; it now checks an invalid suffix instead. The audit browser harness now starts with a blank page and logs out its non-Admin test session, avoiding hash-only navigation retaining a prior session on reruns.

Review at `http://127.0.0.1:4173/#/admin/reports` or `#/admin/audit-logs` using the existing public fictional Admin account. No staging, root lockfile edits, branch changes, commits, pushes, merges or deployments were performed. Stop for manual review.
