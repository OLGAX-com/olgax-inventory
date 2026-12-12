# Admin A06 — Branches & Warehouses

Implemented on `feature/admin-branches-warehouses` for frontend review. This is a fictional, in-memory demo, not a location API, stock ledger, staff directory or approved permission matrix.

## Design and existing architecture

Inspected the live Figma file `tMWWOQTDuH2XsolSOPMaKH` using the Figma design-to-code skill:

| UI | Light | Dark |
| --- | --- | --- |
| Main screen | 33:774 | 33:931 |
| Add Location | 1149:3523 | 1149:3560 |
| Active actions | 1150:3534 | 1150:3599 |
| Storage actions | 1150:3551 | 1150:3616 |
| Planned actions | 1150:3568 | 1150:3633 |
| Deactivation confirmation | 1150:3523 | 1150:3588 |

The implementation reuses `AdminDashboard`, `AdminChrome`, `DashboardLayout`, shared theme state, Admin field/dialog components and CSS tokens. Ten exact Figma SVG layers are stored locally with their original dimensions. No packages were added.

This branch contains Dashboard, Users & Roles, A07 and A08, but **does not contain the earlier A04 Admin Settings implementation**. Settings stays as it was on this branch. A04 and A09 have not been recreated or imported from another branch.

## Behavior

- Sidebar **Branches** and Dashboard **Manage branches** open `#/admin/branches`. The sidebar highlights Branches. Browser back/forward and the skip link work without a reload.
- Initial fictional records: HQ / Main Branch, Branch 01, Branch 02, Central Warehouse, Branch Storage under Branch 01, and planned Overflow Location. Addresses are unspecified rather than presented as real addresses.
- The initial badges derive **3 active branches** and **1 independent active warehouse** from these records. Storage and planned facilities are excluded from independent warehouse counts. The company summary counts active non-storage locations.
- The hierarchy shows active locations. Desktop summarizes children in the parent node; narrow layouts expand nested children. Planned records appear in Planned Facilities, including newly created planned branches.
- Add/Edit validate before an atomic local save. Directories, counts, parent details and hierarchy use the same records. Changes survive Admin navigation and theme changes; logout or reload discards them.
- All context-menu items open their appropriate form, local details or explicit unavailable/review panel. The storage parent action opens the actual parent branch's details. Menus support arrow keys, Home, End, Tab and Escape; dialogs trap focus and return it to the original trigger.
- Staff assignments and inventory are unavailable. No invented people, quantities or backend records are shown.
- Review Activation explains that backend checks and policy are unavailable. It changes nothing. Selecting Active in a demo Add/Edit form changes only the fictional local presentation status; it is not operational approval.
- Deactivation is strictly review-only. Review Requirements lists **Active stock**, **Open requests** and **Assigned staff**, all **Unavailable**, with an explicit statement that no location was deactivated. Edit cannot change Active to Planned to bypass this boundary.

## Validation and provisional demo rules

These are defensive frontend constraints, not a finalized company hierarchy or lifecycle policy:

- Name and type are required. Names are unique across types/statuses after trimming, folding case and collapsing spaces. Names are limited to 120 characters; address to 300.
- Codes are generated because Figma has no Code input. Branch/Warehouse/Storage use the next unused BR/WH/ST code. Existing codes remain stable on edit; service validation also rejects duplicate/invalid explicitly supplied codes.
- Only Branch, Warehouse, Storage and Planned/Active are accepted.
- Storage requires a parent Branch, consistent with the Figma View Parent Branch action. Other types can be independent or have a non-storage parent. Active children require active parents.
- Missing parents, self-parenting, descendant-parent cycles and storage parents are rejected. A parent's type cannot change in a way that invalidates its children.

Final hierarchy rules, backend uniqueness checks, activation authority and deactivation rules still need agreed contracts.

## Demo/Real and authorization boundaries

`createAdminLocationService(session)` holds isolated cloned records in its closure. `AdminDashboard` creates one instance with `useMemo(..., [session])`, so navigating away does not recreate the data. There is no browser persistence or network call for A06.

Every service method requires the existing Admin role and Demo Mode. Real Mode rejects with an explicit unavailable error and never supplies fixtures or reports success. `AdminLocations` renders an error state and disables Add when data is unavailable.

`App.tsx` and authentication were not changed: Purchasing retains priority over Admin for existing multi-role demo sessions; other role portals retain their existing entry conditions. The current Real Admin session continues to use the existing authenticated account view, rather than being redirected into a demo workspace. No supported location endpoints exist in the current backend. Frontend guards are not backend authorization.

## Changed files

Paths below are relative to `src/frontend/`, except documentation:

| Files | Purpose |
| --- | --- |
| `src/modules/admin/pages/AdminLocations.tsx` | A06 hierarchy, directories, counts and dialog coordination |
| `src/modules/admin/components/LocationForm.tsx`, `LocationDialogs.tsx` | Add/Edit/parent forms, context menus, details and review-only workflows |
| `src/modules/admin/types/locationTypes.ts`, `utils/locations.ts` | Typed contracts, validation, hierarchy and counts |
| `src/modules/admin/data/mocks/locationData.ts`, `services/adminLocationService.ts` | Isolated demo fixtures/service and Real/Admin guards |
| `src/modules/admin/styles/locations.css`, `locationAssets.ts` | Scoped responsive themes and exact Figma asset mapping |
| `public/figma-assets/admin/locations/*.svg` | Ten downloaded Figma SVGs |
| `src/modules/admin/pages/AdminDashboard.tsx`, `accessTypes.ts`, `utils/access.ts` | Session-scoped service and local route integration |
| `src/modules/admin/components/AdminChrome.tsx`, `AdminIcon.tsx`, `AdminInsights.tsx` | Branches navigation, active icon, asset support and Quick Action |
| `tests/admin-locations.test.ts`, `admin-locations.browser.mjs` | A06 service/domain and browser checks |
| `tests/admin.browser.mjs` | Update disabled-action expectations now that Branches is implemented |
| `docs/admin-branches-warehouses.md`, `docs/README.md` | Implementation boundaries and verification instructions |

Login, Purchasing and other role implementation files, shared global CSS and root `package-lock.json` were not modified. The A06 stylesheet includes a body minimum-width override **only while A06 is mounted**, preventing a classic scrollbar from causing horizontal overflow at 320px.

## Verification

Run these from `src/frontend` in PowerShell:

```powershell
$env:VITE_APP_MODE='demo'
npm.cmd run build
$env:VITE_APP_MODE='real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
npx.cmd --no-install eslint src/App.tsx src/layouts src/modules/admin
node --test
```

Both builds passed. Scoped ESLint passed with no diagnostics. Node tests: **84 passed, 0 failed, 0 skipped**, including **12 new A06 tests**. Both builds retain Vite's warning about chunks above 500 kB; no bundle-size redesign was included.

Browser scripts need an isolated Chrome debugger on `127.0.0.1:9227`, a Demo production preview on `4173` and (for Real tests) the separate Real preview on `4174`. They are run sequentially because they share the test tab:

```powershell
node tests/admin-locations.browser.mjs
node tests/admin.browser.mjs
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

All listed browser checks passed. Real authentication checks use intercepted synthetic responses, not a live backend. Demo checks issue zero API requests. The existing role destination regression includes all seven roles.

A06 checks cover sidebar/Quick Action/history/skip navigation, counts/hierarchy, all three menus, local view/edit/parent actions, unavailable staff/inventory/activation, deactivation safeguards, form validation, duplicates, cancellation, storage creation/reassignment, local status changes, session isolation and keyboard focus. Both themes were checked at **320, 390, 600, 768, 900, 901, 1024, 1280 and 1440px**. All ten new SVGs loaded and rendered at native dimensions. Add dialogs were checked with forward/reverse Tab and Escape at 320 and 768px. Screenshots were visually reviewed against the supplied frames; this is not an automated pixel-diff certification.

Review screenshots are in `%TEMP%\aurevix-admin-locations-review`. Demo preview: `http://127.0.0.1:4173/#/admin/branches`; sign in with the existing public fictional Admin account shown on the Demo login screen.

No branch switches, staging, commits, pushes, merges or deployments were performed. Stop here for manual browser review.
