# Admin Categories, Brands & Units (A08)

Implemented in the existing Admin workspace on `feature/admin-products`. A07 and A08 share a typed, session-scoped demo service. Records are fictional and changes remain in memory until Logout/reload. No package, authentication, backend, database or other portal implementation was changed.

## Design sources

Screenshots and high-fidelity context were inspected directly in [the AUREVIX Figma file](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH).

| View | Light | Dark |
| --- | --- | --- |
| Updated A08, including back button | `34:904` | `34:1078` |
| Updated A07 navigation | `33:1022` | `33:1193` |
| Add Category | `1175:3523` | `1175:3622` |
| Add Brand | `1175:3556` | `1175:3655` |
| Add Unit | `1175:3589` | `1175:3688` |
| Category Actions (Grocery) | `1176:3523` | `1176:3715` |
| Brand Actions (Alpha) | `1176:3587` | `1176:3779` |
| Unit Actions (Each) | `1176:3651` | `1176:3843` |

The other `1176:*` category/brand/unit menu instances were located through desktop-page metadata. The six representative menu designs above were read with their full context and screenshots. Edit forms reuse the inspected Add layouts with prefilled values. Details/usage and status confirmation panels adapt the available designs for working frontend behavior; they are not claimed as additional approved frames.

## Navigation and layout

- A07 **Categories, Brands & Units →** opens `#/admin/references` without reloading.
- A08 **← Product Catalog** returns to `#/admin/products` without reloading.
- Products remains the sole active sidebar item on both screens; clicking it always opens A07.
- Browser back/forward, the existing skip link, Dashboard, User Accounts and Roles & Permissions work.
- The updated back button uses the exact 276 × 37 px desktop dimensions, 8 px radius, x=1136/y≈171 at 1440 px, and Figma Light/Dark colors (`#eaf2ff`/`#2563eb`, `#193c65`/`#60a5fa`). Its width adapts on mobile.
- Three desktop cards become two columns on smaller desktops/tablets and one column on narrow screens. Long reference lists scroll inside their cards, including keyboard focus and native scroll behavior.
- Existing AdminChrome, DashboardLayout, theme state, Logout callbacks, Inter, logo, tokens and accessible field/dialog components are reused. New CSS is scoped to `.av-admin-access--references`.

The first four records in each section follow Figma. Existing A07 Snacks, Demo Harvest, Demo Care and Gram remain available after those rows. The initial lists contain five categories, six brands and five units. Existing product IDs/reference IDs remain stable; the unit names are now Each/Kilogram/Litre/Pack/Gram with codes. A07 unit choices display name plus code to distinguish them clearly. Linked-product counts are calculated from the actual demo product references instead of retaining Figma's placeholder dashes.

## Search and actions

Each section has independent trimmed, case-insensitive search across name/code/status/description and applicable unit type/conversion metadata. Empty results are explicit. All records remain searchable, including inactive ones.

Categories and brands support View Details, Edit, View Linked Products, Activate and Deactivate. Units support View Unit Details, Edit, View Product Usage, Activate and Deactivate. Menus follow the `1176` layout, use labeled buttons, and support Tab, Arrow Up/Down, Home/End, Escape and Close. Dialogs keep focus contained and restore it to the initiating Add/action button.

Add/Edit validates required names/codes and the unit measurement type. Duplicate names/codes are checked within each reference list, case-insensitively, including inactive records and normalized whitespace. Cancel/Escape discards unsaved input. Save messages only appear after the shared service succeeds and explicitly describe demo memory state.

Status uses native keyboard-accessible radio inputs with the exact 12 px Figma SVG indicators. Inactive references are excluded from A07 Add/Edit Product choices and rejected by the product service. Product filtering still lists all categories so historical records can be inspected.

## Reference integrity and conversions

Deactivation is blocked whenever **any** demo product links to the category, brand or base unit, including inactive products. Both Edit/Save and the status service enforce this. The status dialog explains a blocked operation and makes no success claim. Reassign those products in A07 before deactivating their old reference.

Edits retain stable reference IDs and update the displayed metadata in A07. A linked unit's measurement type cannot change. There is no deletion operation or automatic cascading reassignment. Unit usage is based on explicit product base-unit IDs; existing free-text variant labels are not parsed into unit relationships.

The optional Conversion field stores and displays a **descriptive conversion note**, as in the Figma form. It does not execute formulas, convert inventory quantities, or establish a physical stock policy. Machine-executable conversions, dimensional validation, barcode/unit modeling and production lifecycle rules require an approved backend contract.

Local demo input safeguards, not a finalized team specification: name 120 characters; code 1–32 letters/numbers/dots/hyphens/underscores starting with a letter or number; description 300 characters; optional single-line conversion note 160 characters. Unit types are Count, Weight, Volume and Packaging.

## Demo and real boundaries

`createAdminProductService` now provides `createReference`, `updateReference` and `setReferenceStatus` alongside A07 reads/saves. It owns one cloned catalog per mounted Admin session, validates before mutation, copies explicit fields, and clones returned records. A07/A08 navigation uses that same instance. Fresh sessions reset products and references together.

There are no Fetch/storage/auth calls in the demo service, no fake JWTs, and no mutations to another module's fixtures or browser data. Every real-mode read/write rejects explicitly without a demo fallback. The screen has loading/error/Retry states and shows no sample records after an unavailable read. App's existing real Admin account destination and Purchasing-before-Admin demo priority are preserved.

Backend endpoints/DTOs, server authorization, database uniqueness/relationships, persistence, audit events and executable conversions remain unavailable. Frontend rules are not backend authorization or production referential constraints.

## Files changed for A08

Paths are relative to `src/frontend/`, except the documentation paths.

| Files | Change |
| --- | --- |
| `src/modules/admin/pages/AdminReferences.tsx` | New A08 screen, sections, searches, counts, loading/error and dialog coordination |
| `src/modules/admin/components/ReferenceForm.tsx` | Add/Edit fields, status radios, validation and saves |
| `src/modules/admin/components/ReferenceDialogs.tsx` | Action menus, details/usage, guarded status confirmation |
| `src/modules/admin/types/referenceTypes.ts`, `utils/references.ts` | Typed contracts, search, linked usage and validation |
| `src/modules/admin/assets/referenceAssets.ts`, `references.css` | Exact local SVGs and responsive Light/Dark styling |
| `public/figma-assets/admin/references/*.svg` | Fourteen new exact exports, native dimensions preserved |
| `src/modules/admin/types/productTypes.ts`, `mocks/productData.ts`, `services/adminProductService.ts` | Enriched shared references and validated demo operations |
| `src/modules/admin/utils/products.ts`, `components/ProductForm.tsx`, `ProductCatalogPanels.tsx` | Active reference assignment and consistent product choices/details |
| `src/modules/admin/pages/AdminDashboard.tsx`, `AdminProductCatalog.tsx` | Shared service and reciprocal A07/A08 handoffs |
| `src/modules/admin/types/accessTypes.ts`, `utils/access.ts`, `components/AdminChrome.tsx`, `AdminIcon.tsx` | Exact route, Products active state and new icon slots |
| `tests/admin-references.test.ts`, `tests/admin-references.browser.mjs` | New unit/browser coverage |
| `tests/admin-products.test.ts`, `admin-products.browser.mjs`, `admin-access.test.ts` | Updated navigation expectations |
| Repository `docs/admin-references.md`, `docs/admin-products.md`, Admin `README.md` | Current behavior, boundaries and verification |

New asset pairs (Light/Dark): banner `46fea`/`c1d39` at 19 px; Categories `cc03b`/`b4568`, Brands `6fee8`/`b6273`, Units `9b563`/`384cb` at 23 px; search `445a3`/`611de` at 17 px; empty radio `6c73b`/`ff3a8`, selected radio `dcabd`/`e9542` at 12 px. Shared logo/header/sidebar/action arrows reuse existing exports. No screenshot is used as UI and no temporary Figma URL remains in runtime code.

The working tree already contained the uncommitted A07 implementation when A08 started. It is retained and extended. The untracked repository-root `package-lock.json` is untouched; no staging, branch changes, commits, push, merge or deployment occurred.

## Verification

Run from `src/frontend` with existing dependencies:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
npx.cmd --no-install eslint src/App.tsx src/layouts src/modules/admin
node --test
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
```

Demo and real builds passed. The requested scoped ESLint passed. `node --test` passed **52 tests, 0 failed, 0 skipped**, including twelve new A08 unit tests. Vite still reports its existing >500 kB chunk warning (main JS approximately 683.89 kB); it is not a build failure.

Browser checks use a dedicated isolated Chrome profile on debug port 9227, a demo production preview on 4173 and a real preview on 4174. Run sequentially:

```powershell
node tests/admin-references.browser.mjs
node tests/admin-products.browser.mjs
node tests/admin-access.browser.mjs
node tests/admin.browser.mjs
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
$env:AUREVIX_TEST_ROLE = 'Admin'
node tests/purchasing-real.browser.mjs
$env:AUREVIX_TEST_ROLE = 'PurchasingManager'
node tests/purchasing-real.browser.mjs
```

The A08 browser suite passed reciprocal/sidebar/history/skip navigation; all searches; Add/Edit required and duplicate validation; Cancel; activation/deactivation; blocked linked-record changes; unit measurement protection; conversion notes; inactive A07 choices; a new product referencing all three new records; Dashboard/Users/Roles return; session reset and zero API requests. It preserved a Purchasing storage sentinel.

Both themes passed at 320/390/600/768/900/901/1024/1280/1440 widths, with no page overflow, exact back-button geometry/colors, all fourteen loaded SVGs/native geometry, six mobile/tablet dialog focus checks and keyboard action menus. Thirty-six screenshots are under `%TEMP%/aurevix-admin-references-review/`. Desktop Light/Dark, forms, menus and mobile screenshots were visually reviewed against the inspected frames.

The stricter color assertion caught an inherited Dark token overriding the intended back-button fill; the A08-only selector was corrected and the final suite passed. Form spacing was also aligned to the prototypes. Existing A07, Users & Roles, Dashboard/Login and Purchasing browser suites passed. Real-session browser tests use intercepted synthetic responses, not a live ASP.NET/Identity backend.

For manual review, open the demo preview or run `$env:VITE_APP_MODE='demo'; npm.cmd run dev`, sign in using the displayed fictional Admin account, then Products → Categories, Brands & Units. Use the new back button to return to the catalog without losing saved demo changes.
