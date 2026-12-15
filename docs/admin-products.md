# Admin Product Catalog (A07)

Implemented in the existing React/Vite/TypeScript Admin workspace on `feature/admin-products`. This is a fictional frontend demo, with no backend catalog, stock posting, pricing, image upload, or persisted changes. No dependencies were added.

The same workspace now includes [A08 Categories, Brands & Units](admin-references.md), sharing this catalog's reference records and service. Current verification has 52 passing Node tests. The original A07 milestone results below remain historical.

## Inspected Figma sources

The screenshots and high-fidelity design context for all ten requested frames were inspected directly in [the approved Figma file](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH).

| View | Light | Dark |
| --- | --- | --- |
| Product Catalog | `33:1022` | `33:1193` |
| Add Product | `1162:3523` | `1162:3649` |
| Edit Product | `1162:3563` | `1162:3689` |
| Manage Variants | `1162:3603` | `1162:3729` |
| Product Filters | `1162:3624` | `1162:3750` |

The catalog preserves the title/description, preview banner, search/filter panel, five illustrated rows, pagination and detail panel. Figma's two-column desktop composition becomes a stacked list/detail view on smaller screens; narrow product rows use readable stacked fields. Native dialogs scroll inside short viewports. Native form controls and visible focus/error states adapt the static prototypes for keyboard use. Clicking a variant row opens its local editor; the expanded size/SKU/optional barcode fields and draft-removal control are functional adaptations because no expanded Add Variant design was supplied.

## Navigation and shared behavior

- Sidebar **Products** opens `#/admin/products` and becomes the sole active item.
- Dashboard, User Accounts and Roles & Permissions remain accessible; browser history and the existing skip link work.
- **Categories, Brands & Units →** opens A08 at `#/admin/references`. Its new **← Product Catalog** button returns here. Products stays active on both screens, browser history works, and saved demo changes survive navigation.
- App's existing Admin demo entry still follows the PurchasingManager condition. `App.tsx`, real-session destinations and authentication are unchanged.
- The existing shared sidebar, header, layout, theme state, Logout callbacks, Inter font, logo, tokens and accessible dialogs/fields are reused. A07 CSS is scoped to `.av-admin-access--products`.
- The shared field component only gains an optional placeholder prop. Other forms retain their current defaults. `DashboardLayout` and all other portal source files are unchanged.

## Demo records, search and filters

The five initial products are Coffee Beans, Cleaning Liquid, Rice Bag, Snack Pack and Cooking Oil, with 2/1/3/2/2 variants respectively. Names, SKUs and the initial Coffee details match the frame. Other brands/suppliers and `DEMO-*` barcode strings are explicitly fictional fixtures; the barcodes are not commercial barcode assignments. All fixture references resolve to the catalog's own category/brand/supplier/unit options.

A08 adds reference codes, descriptions, status, measurement types and optional conversion notes. Existing A07 records and IDs remain intact. Add/Edit Product offers active category/brand/unit choices from this shared snapshot; inactive references are rejected by the service. Units show name plus code. Product filters retain all categories for inspection. See the A08 guide for linked-product protection and conversion limitations.

Search is trimmed and case-insensitive across product names, product SKUs, variant labels, variant SKUs and barcodes. Category, status and variant-presence filters combine with search. Filter changes stay in a draft until Apply; Escape discards the draft. Reset restores draft defaults, then Apply commits them. Clear search and filters restores the full view immediately.

Pagination displays five records per page. Adding a sixth product opens page two and selects it. Search/filter changes reset pagination; the details panel uses the selected visible record or the first matching record. Empty results show an explicit message without stale edit controls. Arrow Up/Down and Home/End select/focus visible product rows; Enter/Space and Tab use native buttons.

## Add, edit and variants

Add and Edit follow the inspected two-step flow: product details, then Manage Variants. Required fields are name, unique product SKU, category and base unit. Brand, supplier and packaging are optional; status is Active or Inactive. Back retains the current draft. Cancel/Escape discards unsaved changes. Editing status supports local inactivation; no destructive product-deletion screen was designed or added.

Manage Variants displays existing size/SKU rows. Add Variant opens inline fields; rows can also be edited, and a variant can be removed from the draft. Done validates without persisting. Save Product validates and saves product details and all variants together. Invalid variant input never partially saves changed product details. A base product can be saved without variants; variant filters distinguish none, any and multiple.

SKU uniqueness is case-insensitive across all products and variants, including within the current draft. Variant size/labels must be nonblank and unique within the product. Names and packaging are trimmed. Inline errors are associated with fields; an alert summary receives focus after failed submission. Dialogs wrap forward/reverse Tab, restore focus and close with Escape.

Local demo safeguards, **not approved production business rules**: product name 120 characters; SKU 1–64 letters/numbers/dots/hyphens/underscores starting with a letter or number; packaging/variant label 80 characters; optional single-line barcode 64 characters. Physical unit conversions, commercial barcode validation, pricing, inventory quantities and category maintenance remain outside this screen's scope.

## Service and real-mode boundary

`createAdminProductService(mode)` provides typed `getCatalog`, `createProduct` and `updateProduct` methods. Each mounted Admin session owns one isolated service instance. Input/result snapshots are cloned. Validation completes before mutation; fields are explicitly copied rather than accepting arbitrary submitted properties.

Changes survive navigation away from Products within the same Admin session, and reset on Logout/reload or a fresh session. The service does not call Fetch, storage APIs, auth services or another module's service. It never changes real inventory or Identity roles. The visible demo label and save feedback explain this behavior.

Every real-mode method explicitly rejects with an unavailable-backend message and no mock fallback. The catalog supports loading, unavailable/error and Retry states without showing sample rows after a failed load. The existing App intentionally still directs real Admin sessions to the existing account screen; adding real Admin routes requires a separate agreed integration. Backend endpoints/DTOs, server-side authorization, uniqueness constraints, lifecycle policy and persistence remain unimplemented. No frontend permission controls are treated as authorization.

## Changed files

Paths below are relative to `src/frontend/` unless noted.

| Files | Purpose |
| --- | --- |
| `src/modules/admin/pages/AdminProductCatalog.tsx` | Catalog loading, state, search/filter/selection/pagination, feedback |
| `src/modules/admin/components/ProductCatalogPanels.tsx` | Reusable product list and details panel |
| `src/modules/admin/components/ProductForm.tsx` | Add/Edit and Manage Variants workflow |
| `src/modules/admin/components/ProductFilters.tsx` | Draft/reset/apply filter dialog |
| `src/modules/admin/types/productTypes.ts`, `mocks/productData.ts` | Typed replaceable contracts and isolated fictional fixtures |
| `src/modules/admin/services/adminProductService.ts`, `utils/products.ts` | Validated atomic in-memory operations, filtering/selection helpers and real boundary |
| `src/modules/admin/assets/productAssets.ts`, `products.css` | Exact local asset map and scoped light/dark/responsive CSS |
| `src/modules/admin/pages/AdminDashboard.tsx` | Session-scoped catalog service and content handoff |
| `src/modules/admin/types/accessTypes.ts`, `utils/access.ts` | Exact Products destination in existing Admin routing |
| `src/modules/admin/components/AdminChrome.tsx`, `AdminIcon.tsx` | Products navigation and exact active/inactive theme icons |
| `src/modules/admin/components/AccessUI.tsx` | Optional reusable field placeholder |
| `public/figma-assets/admin/products/*.svg` | Seven exact new Figma exports |
| `tests/admin-products.test.ts`, `tests/admin-products.browser.mjs` | New unit and browser coverage |
| `tests/admin.browser.mjs` | Disabled-sidebar count updated from five to four because Products is enabled |
| `src/modules/admin/README.md`, repository `docs/admin-products.md` | Current feature and verification documentation |

Asset slots: Products active `30a81`/`b7089` (19px), Users inactive existing `1a2bf`/new `a13df` (19px), filter arrow `ee76d`/`08cca` (16px), product package `ea1c6`/`5c3a9` (21px), Light/Dark respectively. Remaining icons reuse the existing theme asset map. SVG native dimensions are retained; no remote temporary URLs, whole-screen images or replacement icons are used.

## Verification and local review

Run from `src/frontend` using existing dependencies:

```powershell
node --test tests/*.test.ts
./node_modules/.bin/eslint.cmd src/modules/admin src/layouts tests/admin-products.test.ts
node --check tests/admin-products.browser.mjs
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir node_modules/.tmp/admin-real-build
```

The Node suite has **40 passing tests**, including 11 new A07 tests. Scoped ESLint and both production builds pass. The existing Vite warning about chunks larger than 500 kB remains (final main JS approximately 666.25 kB); it also existed before A07. No new packages or bundling redesign were introduced.

Browser suites run sequentially with a dedicated isolated Chrome profile on debugging port 9227, demo preview 4173 and real preview 4174:

```powershell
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

The A07 browser suite passed selection/keyboard navigation, all four search fields, combined filters/reset/apply/cancel, A08 boundary feedback, Add/Edit/variants, required/duplicate-SKU errors, retained Back drafts, cancel isolation, pagination, session reset, Dashboard/Users/Roles/history/skip navigation, and eight narrow/tablet dialog focus/Escape checks. Both themes passed at 320/390/600/768/900/901/1024/1280/1440, including loaded/native SVG geometry, no page overflow, and the selected-row background. It made zero API requests and preserved a Purchasing storage sentinel. Thirty-four screenshots are saved under `%TEMP%/aurevix-admin-products-review/`; desktop Light/Dark, tablet, mobile and dialog screenshots were visually reviewed against the inspected frames.

Existing Admin Dashboard/Login and Users & Roles browser suites passed. Purchasing dashboard/seven-role destination and all eight Purchasing workspace screens passed their browser regressions, including draft storage, reset, CSV and responsive checks. Real Admin and Purchasing Manager login/me/401 checks passed against the final real build. All listed suites passed; there are no unresolved test failures.

Verification found and fixed a dark selected-row specificity override and refined list/detail spacing. The initial sandboxed headless browser could not start; the browser tests ran successfully after launching an authorized isolated profile. These are resolved, not outstanding failures. Real-session browser checks use intercepted synthetic responses, not a live ASP.NET/Identity backend.

For manual review, run `$env:VITE_APP_MODE='demo'; npm.cmd run dev` and use the fictional Admin credentials shown by the existing login. Click Products. The untracked repository-root `package-lock.json` was present before this task and is untouched. No commits, staging, push, merge or deployment were performed.
