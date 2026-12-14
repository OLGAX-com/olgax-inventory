# Admin User Accounts and Roles & Permissions

This document records the Users & Roles screen design and its fictional Demo behavior. The current integrated Real Mode implementation is documented in [A03 Users & Roles Real Mode](admin-users-permissions-real-mode.md). Real Mode uses the existing ASP.NET Core Identity/JWT session and server-side `AdminAccess` policy; it does not create a separate login system.

## Inspected design sources

All references are in [the AUREVIX Figma file](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH). Screenshots and detailed design context were inspected directly before implementation.

| View | Light | Dark |
| --- | --- | --- |
| User Accounts | `33:558` | `33:699` |
| Roles & Permissions | `30:314` | `30:476` |
| Invite User | `1140:3523` | `1140:3554` |
| Create role, step 1 | `263:1300` | `263:1365` |
| Configure existing role access | `263:1301` | `263:1366` |
| Configure new role access, step 2 | `264:1300` | `264:1339` |
| Active user action menu | `1141:3523` | `1141:3556` |
| Pending user action menu | `1141:3541` | `1141:3574` |

The existing logo, Inter fonts, shell, tokens, cards and Light icons are reused. The new screens use exact theme-specific SVG exports. All 26 additional SVGs are local under `src/frontend/public/figma-assets/admin/access/`; `accessAssets.ts` maps 38 theme slots, reusing 12 prior assets. Native exported dimensions are retained and tested.

| Asset slot | Light export | Dark export |
| --- | --- | --- |
| Inactive Dashboard navigation | `34b54.svg` | `b8486.svg` |
| Active Users & Roles navigation | `5a297.svg` | `599db.svg` |
| Products | Existing `6182e.svg` | `a30c0.svg` |
| Branches | Existing `13043.svg` | `ae3d0.svg` |
| Reports | Existing `74765.svg` | `4f047.svg` |
| Settings | Existing `2542f.svg` | `a5432.svg` |
| Chat | Existing `b7741.svg` | `14668.svg` |
| Header search | Existing `254bc.svg` | `b4363.svg` |
| Notifications | Existing `4a2bb.svg` | `bbfd8.svg` |
| Theme | Existing `5bc4c.svg` | `35215.svg` |
| Account chevron | Existing `ca120.svg` | `abb91.svg` |
| Logout | Existing `d91d2.svg` | `a5c42.svg` |
| Primary action arrow | `f1835.svg` | `938d0.svg` |
| Directory search | `e18a4.svg` | `288c6.svg` |
| Administrator role | Existing `72346.svg` | `df154.svg` |
| Branch role | `62334.svg` | `81dfb.svg` |
| Purchasing role | Existing `cae9d.svg` | `d8e29.svg` |
| Warehouse role | `bb917.svg` | `88de5.svg` |
| Supplier/Branch Staff roles | `7067d.svg` | `44dde.svg` |

Responsive layouts, native form controls, readable demo labels, validation, confirmation/details panels, and interaction feedback adapt the static prototypes for use. The two pages keep a single active Users & Roles navigation item, following the explicit navigation requirement instead of duplicating overlapping Figma navigation hotspots. No whole-screen screenshots or remote temporary asset URLs are used as UI assets.

## Navigation and behavior

- `#/admin/dashboard` returns to the existing Admin Dashboard.
- Sidebar **Users & Roles** always opens `#/admin/users`.
- User Accounts **Roles & Permissions →** opens `#/admin/roles`.
- Roles & Permissions **User Accounts →** returns to the directory.
- Browser back/forward works; the sidebar stays active on both pages.
- Dashboard Manage users and Permissions Quick Actions open the corresponding pages.
- The skip link focuses content without replacing the Admin hash route. The shared layout has an optional skip callback; its default behavior is unchanged.
- Existing theme state, account menu, desktop/mobile Logout, and role entry conditions are retained. Only Admin's own hash is cleared on Admin Logout.

## Fictional directory and actions

The initial snapshot contains 18 accounts, 17 non-admin directory entries, four active internal locations plus External, two pending invitations, and six display roles. The first four rows mirror Figma. Search matches name, email, ID, department, and location; role/location/status filters combine. Pagination shows four records per page, including correct empty and final-page states. The KPI totals describe the complete snapshot, not the filtered subset.

Invite User validates required fields, email uniqueness and references. Submission adds a **Pending demo record** and displays an explicit no-email/no-access message. User actions support details, editing fictional information, changing the assigned display role, local deactivation with confirmation, and a resend preview that explicitly sends no email. Administrator records are excluded from the non-admin directory and protected from the demo edit/deactivate methods.

All data and changes are isolated in a replaceable typed service. Changes survive navigation to the Dashboard and back during the same mounted Admin session. They disappear on reload or Logout. There are no API calls, localStorage writes, fake JWTs, changes to demo authentication fixtures, or writes to another module's data.

## Roles and permission examples

Role search, selection, and Edit Permissions work. New Role follows the inspected two-step flow: name/description/scope, then six initially unconfigured access controls. Back retains the unsaved first step. Saving adds a local role, selects it, and makes it available in directory forms and filters.

The Demo display catalog follows Figma's six roles; it does **not** replace the seven authentication roles. Only Branch Staff has illustrated initial permissions. Other Demo role settings remain unconfigured rather than inventing a final RBAC matrix. The four selectable example levels are No Access, View Only, Create & View, and Request Only. Unconfigured permissions confer no real access.

The inspected new-role prototype lists User Accounts, Product Catalog, Purchase Orders, Branch Inventory, Warehouse Transfers, and Reports & Audit. The existing Branch Staff prototype instead includes Stock Requests and Stock Adjustments. Both per-role shapes are preserved in the demo; their production normalization needs an approved contract. Scope labels and changes are illustrative, not server authorization. The full permissions matrix remains TBD-03.

Input limits in the Demo are local safeguards, not settled business rules: names up to 120 characters, role names 80, email 254, description 300. Real Mode uses backend API contracts and persisted Identity accounts. It does not use Demo fixtures as a fallback. The saved A05 values remain descriptive configuration and do not enforce endpoint permissions until TBD-03 and an endpoint mapping are approved.

## Current Real Mode status

- Real user listing, account creation/update/deactivation, Branch and Warehouse location assignment, and persistent role-setting operations are integrated with the existing API. New accounts follow the backend's required first-login setup; this operation does not send email.
- The seven Identity roles are fixed. Real Mode does not create new roles or grant API access from saved permission settings.
- Demo fixtures, edits, and theme/navigation behavior remain isolated from Real Mode. See the linked A03 integration document for the API shapes, migration, security boundaries, test status, and deployment notes.

## Files

Under `src/frontend/src/modules/admin/`:

- `AdminDashboard.tsx`: retained entry and Dashboard, now with Admin-only hash navigation and session-scoped access service.
- `AdminAccessWorkspace.tsx`: loading/error/retry, snapshot refresh, selection and feedback.
- `pages/UserAccountsPage.tsx`, `pages/RolesPermissionsPage.tsx`: the two functional screens.
- `components/AccessUI.tsx`, `AccountForm.tsx`, `RoleAccessForm.tsx`: typed accessible dialogs, fields, forms, labels and keyboard focus wrapping.
- `components/AdminChrome.tsx`, `AdminIcon.tsx`, `AdminInsights.tsx`: reused shell/icons and functional Quick Action handoffs.
- `accessTypes.ts`, `mocks/accessData.ts`, `services/adminAccessService.ts`, `utils/access.ts`: presentation contracts, isolated fixtures, validated demo operations and route/filter helpers.
- `access.css`, `accessAssets.ts`: scoped responsive/theme styles and exact local asset map.
- `README.md`: current feature link and Dashboard navigation documentation.

Also changed: `src/frontend/src/layouts/DashboardLayout.tsx` for the optional accessible skip callback; new `tests/admin-access.test.ts` and `tests/admin-access.browser.mjs`; existing Admin/Purchasing browser tests for enabled navigation and the current credentials/portal destinations. The root untracked `package-lock.json` was present before this task and is left untouched. No package installation or dependency change is required.

## Verification

Final results: **29/29 Node tests passed**, scoped ESLint passed, and both demo and real production builds passed. The Admin access, existing Admin Dashboard/Login, Purchasing dashboard/seven-role destination, and eight-screen Purchasing workspace browser suites passed. Real Admin and Purchasing Manager checks passed against the final real bundle using intercepted synthetic responses. No unresolved test failures remain.

The new access browser suite checked 36 page/theme/viewport combinations and saved 46 screenshots including dialogs. Desktop and responsive screenshots were reviewed against the inspected designs. A dialog Tab-focus escape and the skip link replacing the Admin route were found during verification and fixed; the final keyboard/navigation suite passed. Stale test credentials and portal expectations were corrected to match the current repository.

From `src/frontend`, using existing dependencies:

```powershell
node --test tests/*.test.ts
./node_modules/.bin/eslint.cmd src/modules/admin src/components/dashboard src/layouts tests/admin-access.test.ts
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
```

Browser tests use an isolated headless Chrome profile with debugging port 9227, a demo production preview on 4173, and a real preview on 4174. Run browser suites sequentially:

```powershell
node tests/admin-access.browser.mjs
node tests/admin.browser.mjs
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
$env:AUREVIX_TEST_ROLE = 'PurchasingManager'
node tests/purchasing-real.browser.mjs
$env:AUREVIX_TEST_ROLE = 'Admin'
node tests/purchasing-real.browser.mjs
```

The new browser suite covers both pages at 320/390/600/768/900/901/1024/1280/1440 in both themes; all 38 SVG slot dimensions/proportions; required reciprocal/sidebar/Dashboard navigation and history; directory totals/search/combined filters/empty states/pagination; Invite validation and duplicates; demo edit/deactivate; role search; two-step role creation and cancellation; permissions cancel/save; forward/reverse Tab containment, Escape and skip links; storage isolation; and reset on Logout/reload. Screenshots are in `%TEMP%/aurevix-admin-users-roles-review/`.

Earlier browser scripts contained stale credentials and expected generic placeholders for now-implemented portals. They now read the existing public fixture and check Branch, Branch Staff, Supplier, warehouse placeholders, and Purchasing destinations. The Login recovery check follows the current Forgot Password screen instead of the removed placeholder notice. No portal or login implementation was changed to satisfy a stale test.

The baseline production bundle already exceeded Vite's 500 kB chunk warning threshold before this feature. The warning is reported rather than changing unrelated module packaging. Real authentication browser tests use intercepted synthetic responses; they do not prove live ASP.NET/Identity integration.
