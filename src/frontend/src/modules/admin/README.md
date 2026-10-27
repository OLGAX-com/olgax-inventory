# Admin Dashboard demo

**Audit & Activity Logs (A09)** is available from A10 Reports, with reciprocal navigation and Reports highlighted as the parent section. It adds read-only fictional history, timestamp-based filters, search, selection, details, available Before/After data and pagination. Existing A04 System appearance/drafts and A06/A10 state remain intact. See [A09 implementation, security boundaries, changed files and tests](../../../../../docs/admin-audit-logs.md). The integrated Node suite has **122 passing tests**; older milestone counts below are historical.

**Reports & Analytics (A10)** is available through Reports and the Dashboard View reports action. It preserves integrated A04 appearance/drafts and A06 location data. Functional demo period/location filters, KPI/chart calculations, and PDF/CSV preview interfaces use isolated fictional aggregates; Real reporting and file generation remain unavailable. See [A10 implementation, metric definitions, changed files and verification](../../../../../docs/admin-reports-analytics.md). The integrated Node suite has **109 passing tests**; older milestone counts below are historical.

Implemented from the directly inspected [approved Desktop Light frame, node 25:2](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=25-2), including its screenshot, detailed design context, and semantic variables. The repository's Inter fonts and existing logo are reused. The downloaded Figma logo was byte-identical to `public/figma-assets/aurevix-logo.png`; no duplicate logo is retained.

The Admin workspace now also includes **User Accounts** and **Roles & Permissions**, using their inspected Light/Dark designs and dialog prototypes. See [Users & Roles implementation and verification](../../../../../docs/admin-users-roles.md) for navigation, demo actions, source IDs, changed files, and backend boundaries.

**Product Catalog (A07)** and **Categories, Brands & Units (A08)** are available through Products. Their reciprocal navigation preserves saved demo changes and keeps Products active. A08 adds searchable references, forms, action menus, linked-product protection and descriptive unit conversion notes to the same in-memory service; A07 choices use active references. See [Product Catalog](../../../../../docs/admin-products.md) and [A08 implementation, files and verification](../../../../../docs/admin-references.md). The A08 milestone passed 52 Node tests; earlier milestone results below describe their original scopes.

**Account Settings (A04)** is available through Settings. It adds fictional profile editing, notification switches, saved/unsaved demo state, shared Light/Dark/System appearance, the inspected save confirmation and a password preview that clearly reports the unavailable backend. No password changes are simulated. See [A04 implementation, security boundaries, changed files and checks](../../../../../docs/admin-account-settings.md). The current full suite has **74 passing Node tests**, including current Purchasing P09 coverage; earlier milestone counts in this README are historical.

## Scope and behavior

- `App.tsx` enters this screen only for a **demo** session containing `Admin`, after the existing demo PurchasingManager condition. Existing role priority and every real-session destination are preserved.
- The five KPIs, movement illustration and Stock Flow, low-stock summary, Top Sellers, Recent Activity, and six Quick Actions follow the reference layout.
- All figures and activity are explicitly fictional. Admin data is a separate presentation snapshot; it does not aggregate or modify Purchasing's browser drafts.
- Light/Dark uses App's existing in-memory theme. Mobile has a collapsible workspace menu; the account menu provides Logout at every width. Sidebar Logout uses the same callback.
- The sidebar's unavailable-screen explanation is screen-reader-only and remains connected to the disabled navigation through `aria-describedby`. It adds no visible row below Chat. The existing main overview banner visibly labels all figures as fictional demo data.
- Dashboard, Products, Users & Roles and Settings navigation are available. Users & Roles opens User Accounts by default; both access pages keep it active. Manage users and Permissions Quick Actions open their corresponding pages. Other navigation/actions, global search, and header notifications remain unavailable. The chart's single illustrative period is text rather than an interactive selector; its accessible name and tooltip explicitly explain that period selection is unavailable.
- No API endpoint, backend permission, schema, package, authentication persistence, or financial/stock workflow was introduced. The REAL service explicitly rejects access rather than returning demo data.

The Light desktop frame is the visual source. Mobile and Dark are responsive adaptations using the existing app palette, not claims that additional approved Figma frames were inspected. The chart's final sample date is Oct 18 rather than the frame's Sep 18 so the fictional Sep 19–Oct 18 range is chronological. Meter fill widths agree with their displayed fixture values. Extra demo/unavailable labels identify the implemented behavior.

## Code organization

| File | Responsibility |
| --- | --- |
| `AdminDashboard.tsx` | Demo entry, module-local Dashboard/Users/Roles navigation, typed service injection, loading/error/retry |
| `types.ts`, `mocks/dashboardData.ts`, `services/adminDashboardService.ts` | Read-only replaceable service and isolated fictional snapshot |
| `components/AdminChrome.tsx` | Admin sidebar, mobile menu, header, account menu, theme and logout callbacks |
| `components/AdminInsights.tsx` | Low stock, sellers, activity, two available and four unavailable Quick Actions |
| `components/InventoryMovement.tsx` | Responsive illustrative chart and Stock Flow |
| `assets.ts`, `components/AdminIcon.tsx` | Typed local SVG references with original exported dimensions |
| `admin.css` | Admin-only layout and responsive styling |
| `../../layouts/DashboardLayout.tsx`, `../../layouts/dashboard-layout.css` | Configurable sidebar/header/content shell and scoped semantic variables |
| `../../components/dashboard/DashboardUI.tsx`, `../../components/dashboard/dashboard-ui.css` | Reusable typed panels, cards, and accessible summary meters |

Existing Login/App.css/index.css, authentication services, and Purchasing source files are unchanged. Shared component CSS is scoped to `.av-dashboard-layout`; Admin-specific CSS is scoped to `.aurevix-admin`.

## Asset provenance

All 35 SVGs are exact local exports under `public/figma-assets/admin/`. The chart asset is only the transparent trend line, not a screenshot of the dashboard. Its wrapper scales the original 528 × 308 asset together with the bars, preserving its proportions; headings and date labels remain readable text. Other SVGs retain their native width and height. Unit tests verify local files/dimensions; browser checks verify loaded images, rendered geometry, and all 35 distinct callsites.

| SVG | Original Figma layer(s) | Used by |
| --- | --- | --- |
| `d91d2.svg` | `999:228` Logout icon | Sidebar footer |
| `11309.svg` | `I25:6;13:60` layout-dashboard | Dashboard navigation |
| `6182e.svg` | `I25:6;13:66` package | Products navigation |
| `1a2bf.svg` | `I25:6;13:72` users | Users & Roles navigation |
| `13043.svg` | `I25:6;13:77` warehouse | Branches navigation |
| `74765.svg` | `I25:6;13:81` chart-column | Reports navigation |
| `2542f.svg` | `I25:6;13:87` settings | Settings navigation |
| `b7741.svg` | `I25:6;978:229`, `972:3645` message-circle | Chat navigation/action |
| `254bc.svg` | `I25:51;13:99` search | Header search |
| `4a2bb.svg` | `I25:51;13:103` Notification button | Header notifications |
| `5bc4c.svg` | `I25:51;13:109` sun | Theme control |
| `ca120.svg` | `I25:51;13:116` chevron-down | Account menu |
| `72346.svg` | `25:91` shield | Overview notice |
| `39902.svg` | `25:100` package | Total Products KPI |
| `ab06a.svg` | `25:110` alert-triangle | Low-Stock KPI |
| `5db8a.svg` | `25:119` shopping-cart | Pending POs KPI |
| `28ec2.svg` | `25:128` arrow-left-right | Today's Movements KPI |
| `f5d21.svg` | `25:135` wallet | Active Branches KPI |
| `0dc50.svg` | `I25:143;13:15` chevron-down | Illustrative period label |
| `6d001.svg` | `I25:143;13:33` Illustrative stock trend line | Movement plot |
| `e0b1b.svg` | `25:176` activity | Stock Flow |
| `8b179.svg` | `I25:184;12:35` State dot | Attention badge |
| `638c5.svg` | `25:207` package | First seller |
| `70a35.svg` | `25:218`, `25:229` package | Other sellers |
| `619f4.svg` | `I25:242;13:39` package | Featured activity |
| `fe343.svg` | `I25:242;13:46` clock | Featured activity time |
| `9ce3e.svg` | `I25:242;13:50` arrow-up-right | Featured activity decoration |
| `cae9d.svg` | `25:258` shopping-cart | PO activity |
| `686a8.svg` | `25:265` shield | Permissions activity |
| `5fe58.svg` | `25:275` users | Manage users action |
| `f2608.svg` | `25:281/290/301/310/319`, `972:3643` arrow-up-right | Quick Action decorations |
| `3e5fc.svg` | `25:285` building | Manage branches action |
| `bb93f.svg` | `25:294` package | Product catalog action |
| `76301.svg` | `25:305` shield | Permissions action |
| `7cc1c.svg` | `25:314` chart | View reports action |

## Run and verify

From `src/frontend` in PowerShell, with existing dependencies:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run dev
```

Use the fictional Admin account shown by the existing demo login. Nothing is sent to the API. Reloading requires another login.

Checks run for this change:

```powershell
npm.cmd run lint
node --test tests/*.test.ts
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
```

The Dashboard milestone passed its 21 Node tests. With Users & Roles, the suite contains **29 passing Node tests**, alongside both production builds and scoped lint. The main `dist` output remains the demo build for local review. The second build is isolated under the ignored `node_modules/.tmp/` directory. See the linked Users & Roles guide for current commands and results.

Browser checks use an isolated headless Chrome profile with remote debugging on 9227. Never use a personal browser profile. Run a demo preview on 4173 and a real preview on 4174:

```powershell
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
# In a separate terminal:
npm.cmd run preview -- --host 127.0.0.1 --port 4174 --strictPort --outDir node_modules/.tmp/admin-real-build
```

Run these sequentially against that dedicated test browser:

```powershell
node tests/admin.browser.mjs
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
$env:AUREVIX_TEST_ROLE = 'PurchasingManager'
node tests/purchasing-real.browser.mjs
$env:AUREVIX_TEST_ROLE = 'Admin'
node tests/purchasing-real.browser.mjs
```

All passed. Admin verification covers Login password visibility, the password-reset notice, invalid login, desktop sidebar Logout, mobile account Logout, refresh, five KPIs, all sections, and both directions of the theme toggle using Enter/Space. Search, notifications, period, navigation, and Quick Actions are checked for their expected working/read-only/unavailable behavior. Responsive checks cover 320/390/600/768/900/901/1024/1280/1440 widths in both themes, the 900/901 sidebar breakpoint, mobile/tablet menus, all 35 SVG geometries, storage isolation, and zero API requests. The theme icon's stroke/background contrast is checked in both themes. Admin screenshots are in `%TEMP%/aurevix-admin-review/`; desktop Light/Dark, tablet Light, and mobile Dark screenshots were visually inspected. Purchasing verification covers all eight screens, original filters/counts, drafts, persistence/reset, unsaved-edit guards, CSV, notifications, and unavailable real adapters. The existing other-role test now expects the new demo Admin screen; the five other generic role destinations remain covered.

REAL authentication checks use intercepted synthetic responses for both Admin and PurchasingManager. They verify the unchanged account screen, login/me endpoints, failed-login behavior, bearer verification, and session clearing on 401. A live ASP.NET/Identity integration was not tested. No commits, branch changes, push, merge, or deployment were performed.

## Review follow-up

The layout was preserved. Measurements before and after the sidebar fix at 1440 × 900 showed identical positions and sizes for the brand, active navigation item, Logout footer, header, content, KPIs, analytics grid, detail grid, and Quick Actions. Evidence is in `%TEMP%/aurevix-admin-followup/BEFORE_SIDEBAR.png` and `AFTER_SIDEBAR.png`.

The original slate theme SVG was difficult to distinguish on its Dark control tile. Only that button's Dark background now uses the existing `--dashboard-copy` color; the SVG, geometry, and Light appearance are unchanged.

Follow-up changes are limited to `components/AdminChrome.tsx`, `components/InventoryMovement.tsx`, `admin.css`, this README, and frontend `tests/admin.browser.mjs`. App/login/authentication, Purchasing source, shared styles, dependencies, and existing unrelated work are preserved.

Initial test setup failures were resolved: a second preview could not bind the occupied demo port, and the existing preview needed an explicit demo rebuild before fictional login worked. The expanded keyboard test initially omitted Enter's character event; sending the full key event verified the existing button without changing its behavior. All final builds, lint, Node tests, and browser suites passed; no outstanding regression failures remain.
