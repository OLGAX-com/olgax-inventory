# Purchasing Manager frontend (P01-P11)

## Current REAL workflows

The [desktop](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=42-1300) frames guide the layouts. The portal uses the shared sidebar, account controls and Private Chat. Historical implementation notes below describe earlier milestones.

- P01, P03, P08 and P11 use the authenticated buyer's Supplier workspace for issued orders, responses, shipments, order value and invoice status. Warehouse receipts remain separate. The issued order export has its own stage filter and includes all issue dates. Draft and quotation reports use their own period and supplier filters.
- P02 reads `GET /api/purchasing/purchase-orders/stock-positions`. Warehouse determines the status, including quarantine. A shortage with active catalog and warehouse links can open P04. The buyer enters the quantity. The portal does not infer an order quantity from incoming or reserved stock.
- P04 and P05 use registered suppliers, active warehouses and catalog SKUs. The API only supplies sample options in Testing. Issuing a draft uses the existing buyer release command with its revision and line prices. Superseded drafts and issued orders cannot be reissued. P08 can display revisions after issue.
- P06 supports manual quotation entry and catalog selection. Only matching supplier, SKU and unit identifiers enable the draft shortcut. A saved quotation records what the buyer entered. Supplier verification requires a separate contract.
- P07 reads `GET /api/purchasing/purchase-orders/branch-requests`. It groups Branch Manager warehouse requests by request group and displays the status maintained by Warehouse. Warehouse managers retain approval and rejection authority. Supplier proposal review uses the buyer inbox. Both demand endpoints require PurchasingManager and expose cross-site operational data without staff notes.
- P09 uses shared chat. P10 uses shared password change and versioned preferences. The browser test changes only an ephemeral account's password.

The [open decisions](../../../../../docs/open-decisions.md) cover PO approval, cancellation and closure, replenishment calculations, and supplier performance measures. Adding these actions needs confirmed permissions and transition rules.

### Run the browser regression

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

## Historical integration notes

The pending merge combines feature commit `c8ebcec` with `origin/main` at `c2c1f27`. P09 comes from the existing main history (PR #12); it was not cherry-picked or separately merged again. Incoming Admin users/roles, product/reference management and shared-layout work are retained unchanged.

The module entry, navigation, route types/names and this README required manual conflict resolution. P09 keeps its independent service/loading/error/demo notices and mobile Chat navigation; P10 retains one Settings entry, section URLs, legacy Profile-link normalization and unsaved-edit protection; P11 retains delivery/PO links. A duplicate `demoPassword` import in an automatically merged browser test was removed. The former P09-only test assumption that P10/P11 were unavailable was updated for the approved integrated workspace.

`tests/purchasing-integration.browser.mjs` exercises low stock -> comparison -> saved draft, then Chat -> unified Settings -> Delivery Tracking -> PO details in one demo session. It verifies reload persistence, both themes, independent account/chat/draft resets, logout and zero API requests. It uses the same dedicated test Chrome/preview setup as the other Purchasing browser scripts and writes screenshots to `%TEMP%/aurevix-purchasing-integration-review/`.

Storage keys remain distinct: `aurevix.purchasing.demo.v1` for drafts/review notes; `aurevix.purchasing.account.demo.v1.<identity>` for account presentation data; `aurevix.purchasing.private-chat.v1:<identity>:<username>` for local chat messages. No migration, backend, real delivery, password change or shared cross-user persistence is introduced. REAL authentication remains shared; unavailable Purchasing adapters reject rather than substitute mocks.

## P11 Order Delivery Tracking

P11 is a desktop-only, read-only DEMO page at `#/purchasing/P11`, available from Purchasing navigation and relevant P05 purchase-order details. It uses the committed P10 foundation; P09 is integrated from main alongside P10 and P11. No authentication, teammate-module, backend, migrations, database, Docker, API or SignalR implementation is changed.

Directly inspected Figma Light `1398:3575` and Dark `1398:3932`, including prototype reactions and all twelve delivery/invoice overlays (`1399:3575` through the explicitly linked `1399:3877` variants). Implemented policy banner, four summary cards, incoming-delivery table, selected delivery, workflow, reference/ETA/discrepancy notes, tracking dialogs and invoice previews. The existing header search matches delivery/PO/product/supplier/warehouse/status text and filters both tables; summary cards always describe the complete dataset. Both tables provide empty states; service loading/error/retry and explicit REAL-unavailable states are supported. Dialogs reuse the native Purchasing feedback dialog with P11-local styles and Escape/focus handling.

Module-local files: `delivery/types.ts`, `fixtures.ts`, `service.ts`, `DeliveryTrackingPage.tsx`, `DeliveryPreviews.tsx`, `delivery.css`. Fourteen exact Light/Dark SVG exports retain their intrinsic dimensions. No dependencies were added.

Fictional records reconcile with existing PO lines rather than creating a competing dataset:

| Delivery | Existing PO | Supplier-reported shipped | Warehouse received / accepted | Inspection evidence | Invoice |
| --- | --- | --- | --- | --- | --- |
| DEL-202 | PO-2395 | 50 | Not reported | Pending Warehouse verification | None |
| DEL-188 | PO-2398 | 50 | 20 / 18 | 2 damaged; fictional return reference | INV-717, adjustment pending |
| DEL-185 | PO-2391 | 50 | 50 / 50 | No discrepancy recorded | INV-718, awaiting review |
| DEL-182 | PO-2351 | 50 | 20 / 19 | 1 expired; fictional return reference | None |

Products, suppliers, warehouses and unit prices are projected from those same PO lines. Metrics derive to **4 tracked, 1 in transit, 3 with receiving evidence, 1 invoice awaiting review**. Supplier reports do not confirm physical receipt; received and accepted quantities remain separate. Partial receipts do not close orders. Inspection labels/references are fictional read-only evidence, not a Warehouse workflow. Missing ETA/carrier references are displayed as unconfirmed/not provided. Milestone chips describe possible supplier report labels, not events claimed completed for every delivery.

Invoices are HTML sample previews, not real documents or finalized accounts. The unadjusted supplied gross amount uses recorded line quantity and price; credits, tax, freight, rounding and final payable policy remain unresolved. INV-717 has no invented credit amount or credit approval. No PDF download, invoice sending, status updates, receipt verification, approval, credit posting, order closure or stock mutation is performed. REAL adapter operations reject explicitly without endpoints or a mock fallback.

P11 introduces **no localStorage writes** because delivery/receipt/invoice evidence is read-only. Selection uses local page state or typed `deliveryId` / `orderId` hash parameters. Existing Purchasing drafts, profile settings and browser persistence remain unchanged. Browser demonstration data is not shared and does not represent supplier/Warehouse activity performed in the app.

Visual differences from Figma: existing compact shell and History/Settings navigation are retained, P09 navigation is integrated, and fictional records/amounts use existing POs. Read-only clarifications, a PO link and non-final credit wording add some height. Native dialog close/focus controls are retained. Desktop layout, colors, typography, cards, table structure, exact icons and Light/Dark states follow P11. Mobile navigation is unchanged; a direct P11 URL explains desktop availability instead of introducing a mobile design.

Run the app using the existing DEMO command above, then choose **Delivery Tracking**. Verification commands from `src/frontend`:

```powershell
node --test tests/*.test.ts
./node_modules/.bin/eslint.cmd src/modules/purchasing
./node_modules/.bin/tsc.cmd --noEmit --project tsconfig.app.json --strict
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
```

`tests/purchasing-delivery.test.ts` checks record reconciliation, network isolation, REAL rejection, route handling and exact SVG dimensions. `tests/purchasing-delivery.browser.mjs` uses the existing dedicated Chrome/CDP setup (preview 4173, debugging 9227, fixture port 4175) to check both desktop themes, every delivery/invoice dialog, asset geometry, search/empty results, PO handoffs, missing selection, Escape, logout, mobile navigation preservation and isolated loading/error/retry/empty/REAL scenarios. The test-only `tests/deliveryFixture.tsx` entry is not imported by production. Screenshots are written to `%TEMP%/aurevix-p11-review/`.

Task 3 verification: 31 Node tests, strict TypeScript, Purchasing lint, DEMO/REAL production builds, P11 browser checks and P01-P08/P10 browser regression passed. Full-project lint still reports 17 pre-existing errors in Branch, Branch Staff and Supplier modules; those files were preserved. The shared production bundle still emits the size warning. Live Supplier/Warehouse APIs, actual invoice documents and backend permissions were not tested or implemented.

## P10 Settings: My Profile and Security & Appearance

Desktop DEMO **Settings** opens **My Profile** by default at `#/purchasing/P10Settings`. The internal **Security & Appearance** section uses `#/purchasing/P10Settings?section=security`; `?section=profile` explicitly selects My Profile. The old `#/purchasing/P10` bookmark is normalized to Settings/My Profile and is no longer a standalone screen or sidebar entry. P09 is integrated through the merge of origin/main.

Directly inspected Figma frames: Profile Light `1383:3575`, Profile Dark `1383:3844`, Settings Light `1383:4113`, Settings Dark `1383:4368`. Prototype actions and their eight Light/Dark feedback overlays were also inspected. Local exported navigation icons, existing fonts/logo/shell and module dialogs are reused. The sidebar keeps History and one Settings entry; Profile is an internal Settings section. P09 Chat is available in the same workspace. P11 desktop tracking is documented above. The existing compact header, explicit demo banner, fictional identity, accessible native date/select controls, storage/reset notices and working forms differ from the static prototype. No mobile designs were created or changed; P10 content and entry points are desktop-only, with an explanatory notice on a direct narrow-screen URL.

`account/model.ts` defines the fictional account and validation; `account/service.ts` handles versioned, identity-scoped storage. `AccountPages.tsx` implements photo, personal/contact details, administrator-managed read-only employment/access fields, account settings, theme choices and password preview. `AccountWorkspace.tsx` coordinates save/reset feedback, theme restoration and navigation. Styles stay in `account/account.css`.

Profile and Settings share `aurevix.purchasing.account.demo.v1.<encoded-demo-user-id>`. Only fictional account fields, an optional JPG/PNG data URL and theme are saved. Account aliases do not change shared login credentials, roles, JWTs or authentication. Browser data is local and not shared. Invalid envelopes are preserved until an explicit reset; quota/storage denial gives an honest in-memory warning. The separate account reset preserves Purchasing drafts, messages, other accounts and other modules. The existing Reset Demo Data continues to reset drafts/notes only.

Photos accept JPG/PNG up to 5 MB, check decoded image validity, support removal and are committed only by Save Changes. Browser storage quotas may be lower than the image allowance; that limitation is reported without claiming persistence. Required names/contact fields, email, Sri Lankan mobile input, birth date and account alias are validated. Age derives from birth date. Demo validation is not a final backend or privacy policy; enter fictional information only.

The updated live Figma frames were re-inspected after the Settings merge: `1383:3575`/`1383:3844` are Settings/My Profile; `1383:4113`/`1383:4368` are Settings/Security & Appearance. Internal prototype links, cancellation destinations, save/photo/password feedback and theme switching were read directly. Reused forms and the existing version-1 account storage preserve saved data without migration. Four exact matching tab icons are reused from existing assets; four new exports cover inactive Profile and active Security in both themes.

Internal section changes use typed hash navigation, the existing unsaved-edit guard, browser Back/Forward and active sidebar/section indicators. Cancel in Security returns to My Profile; Cancel in My Profile returns to Orders. Opening Settings through the sidebar always selects My Profile. Clicking the active section keeps current edits.

Theme choices preview immediately. Save persists the choice with this account; Cancel or discarding navigation restores its saved theme. Restoring a saved theme happens when opening P10, without changing shared login or other modules. Unsaved profile/settings edits use the existing Purchasing navigation/logout guard.

Password preview follows the visible Figma complexity guidance and matching confirmation. It never checks a current credential, stores password values, calls an API or changes a password. Successful preview clears all three fields. REAL-mode P10 has an explicit unavailable message and no demo fallback; shared REAL authentication remains unchanged. Real profile, identity/email changes, photo storage, password verification and role/access changes require approved Admin-owned contracts and policies.

Run from `src/frontend` in PowerShell:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run dev
node --test tests/*.test.ts
npm.cmd run lint
npm.cmd run build
```

Sign in with the existing public Purchasing demo account, then choose Settings and its internal sections. `tests/purchasing-account.test.ts` covers validation/storage; `tests/purchasing-account.browser.mjs` requires a DEMO preview on port 4173 and isolated Chrome debugging on 9227, and captures 1440px screenshots in the system temporary `aurevix-p10-settings-review` directory. Browser tests use fictional local data and should run in a dedicated test browser profile.

This module extends the existing React application. PurchasingManager DEMO sessions retain the complete P01-P11 demonstration workspace. REAL PurchasingManager sessions use the shared login/JWT flow and a separate API adapter. The connected REAL surface includes P01 saved Drafts and persisted quotation activity, P03 Draft and quotation reports/compatible comparisons/CSV export, P04 create/edit, P05 read-only Draft details with revision activity, P06 Purchasing-owned quotation capture/comparison, P08 persisted Draft and quotation revision history, P10 Purchasing-only preferences, and P11 read-only linked Warehouse receipts. P02 now has a Purchasing-owned REAL page and typed read seam, but no Warehouse feed is wired until its owner approves and implements the safe endpoint. P07 and P09 remain dependent on Branch/Supplier/shared-chat contracts. No REAL route silently loads demo fixtures. Shared authentication, other roles, and non-Purchasing modules are preserved.

### Current REAL capability boundary

- P01 lists only Drafts and quotations returned by authenticated Purchasing APIs. It provides search, supplier/month filters, persisted record counts, recent quotation activity, and navigation to details, edit, reports, history, and P06. It does not report outstanding, received, or historical orders.
- P03 filters persisted Draft and quotation records by date range, month, supplier, and search; it reports quotation/product/line counts and decimal-safe quantities, with compatible quoted unit-price rows only for identical product references, units, and currencies. CSV contains filtered API records. It does not calculate spend, savings, supplier performance, tax, freight, discounts, or delivery metrics.
- P04 creates and edits authenticated-user Drafts through the existing API. Development supplier/warehouse/product choices are visibly identified as fictional samples. The API and PostgreSQL persist order headers and quantities; prices and totals remain excluded pending TBD-12.
- P05 displays the selected persisted Draft as read-only details, with edit navigation back to P04 and its recorded revision actors, timestamps, and field-change summary. It does not approve, dispatch, receive, or transition an order.
- P06 records the Purchasing Manager's transcription of an externally received quotation. It stores external Supplier/product IDs and name/code/unit snapshots without creating Supplier or Product master records. The API owner-scopes records, validates dates and decimal precision, uses optimistic revisions, and persists immutable capture history. Comparison keeps each currency and unit visible and never ranks a winner or calculates tax, freight, discounts, or a final payable amount. This does not verify that a Supplier issued the quote; Supplier and Product lookup APIs are not available.
- P10 stores the authenticated user's preferred Purchasing screen, compact/comfortable display, default search text, report period and notification choices through `GET/PUT /api/purchasing/preferences`. Compact density is applied within the Purchasing workspace. These settings do not edit the user's identity, profile, role or credentials. Notification choices are saved preferences only and do not send notifications while their owning APIs are absent.
- P08 lists persisted Drafts and quotations returned by the authenticated Purchasing APIs. It loads immutable Draft snapshots through `GET /api/purchasing/purchase-orders/drafts/{id}/revisions` and quotation snapshots through `GET /api/purchasing/quotations/{id}/history`. It supports month/supplier/search filters, actor/timestamp timelines, two-snapshot comparison, P05/P06 links, and CSV export of currently loaded history snapshots. Existing Draft history begins when revision tracking is deployed; earlier actor/change snapshots are not fabricated. The API does not retain status events, completed purchase orders, supplier performance, or Draft unit prices, so those remain unavailable.
- P07 indicates that Branch purchase-request and Supplier proposal sources are disconnected; empty counts are explicitly labelled unknown rather than presented as a confirmed empty queue. It does not create proposals from missing or invented external records.
- P02 REAL has typed `PurchasingStockPosition` records, an injectable reader boundary, Warehouse-status-based low-stock identification, search and warehouse filtering, and loading/empty/error/401/403/unavailable states. It makes no request until a Warehouse-approved reader is supplied. The existing Warehouse inventory and overview routes remain unsuitable: they are limited to Warehouse Manager/Staff, omit verified product-master and canonical warehouse identifiers plus unit/reserved quantity, and can seed Development baseline data on reads. No endpoint or response is claimed as approved. TBD-11 still blocks available-stock and suggested-quantity calculations. P09 lacks the shared authorized chat API; P11 has only the linked Warehouse receipt feed and lacks Supplier shipment/invoice APIs. P10 identity/profile/security fields remain Administration-owned. No external records or permissions are fabricated.

## Implemented screens and flows

| Screen | Supported demo behavior |
| --- | --- |
| P01 Orders | Derived all-record totals and queue; search/status/supplier/month filters; responsive pagination; details and navigation |
| P02 Low stock | Severity/location/status/search filters, selected stock evidence, existing open PO lines, links to suggestions/comparison/draft |
| P03 Reports | Period/supplier/status filters, order-count chart, status/supplier count previews, real CSV downloads |
| P04 Create/Edit | Supplier/warehouse/product selection, add/remove lines, whole-unit and two-decimal-price validation, optional date/notes, simulated draft saves/edits |
| P05 Details | Recorded lifecycle events, item/receipt evidence, separate supplier response and delivery previews, document metadata, history dialog; only Draft editing enabled |
| P06 Supplier comparison | Product/category/supplier/search filters, checkbox comparison dialog, explicit offer selection, quoted LKR prices/availability/validity, draft handoff |
| P07 Suggestions/proposals | Source/status/urgency/search filters, selected evidence, browser review notes, comparison/draft handoff; no accept/reject mutation |
| P09 Private Chat | Username lookup in an explicit fictional allowlist, one-to-one conversations, unread sample counts, local outgoing messages, identity-scoped persistence/reset; no cross-user delivery |
| P08 History/performance | Historical/all-activity scope, search/status/supplier/period filters, selected details, descriptive supplier counts, CSV download |

The connected path is **low stock -> compare offers -> explicitly select an offer -> prepare/edit Draft -> details -> history**. Proposal preparation does not accept a proposal. Notifications are a fictional read-only buyer inbox; invoice references have no downloadable real documents. No supplier or Warehouse workflow is implemented.

## Source files and integration

- `PurchasingModule.tsx`: module-local hash navigation, loading/error/retry, service injection, feedback, unsaved-draft guards and reset.
- `PurchasingDashboard.tsx`, `purchasing.css`: preserved P01 foundation, now with working Purchasing links.
- `pages/`: one component per Purchasing screen plus common typed page props; `RealSupplierComparisonPage.tsx` is the REAL P06 view.
- `components/`: existing shell/icons/P01 controls plus reusable filters, pagination, detail panels and accessible native dialogs.
- `domain.ts`, `types.ts`: typed records, routes, draft input and replaceable service contracts.
- `mocks/dashboardData.ts`, `mocks/workspaceData.ts`: fictional Sri Lankan supplier/warehouse/product records; no fixtures in components.
- `services/workspaceService.ts`: isolated DEMO persistence; `services/realPurchasingService.ts` keeps authenticated API calls separate and fails closed without demo fallback.
- `utils/drafts.ts`: safe input checks and exact-cent demo line subtotals; no tax/discount/freight or final invoice policy.
- `utils/workspace.ts`: route parsing, shared display helpers, actual CSV generation with formula-injection protection.
- `workspace.css`: scoped P02-P08 styles using existing P01 tokens, Light/Dark and mobile/table layouts.
- `tests/`: isolated test-only React entries; never imported by production.
- Frontend `tests/purchasing*.test.ts` and `tests/purchasing*.browser.mjs`: service/domain and Chrome browser checks (paths relative to frontend are `tests/`).

No runtime dependencies were added. The original App.tsx change remains only a PurchasingManager DEMO entry; authentication logic is untouched.

## Fictional data and browser persistence

The base dataset preserves P01's 14 orders: 12 outstanding, five flagged for review, three partial receipts and three supplier replies. It includes three fictional suppliers, three demo warehouses, eight products, 24 offers, 11 stock alerts and 14 suggestions/proposals. Counts come from records, not the illustrative Figma numbers. Stock priorities are fixture labels, not a replenishment formula. Recorded receipt quantities are separate from supplier-reported delivery events.

`aurevix.purchasing.demo.v1` stores a versioned envelope of local drafts and proposal review notes only. Restored data is validated for shape, references, quantities, prices, dates, unique IDs, and limits. Invalid data is ignored without overwriting it; the warning asks the user to reset. Storage denial/quota failures keep changes in memory and show a warning. A failed reset warns that old saved drafts might return. Reset removes only this Purchasing key, preserving other browser keys.

**Browser data is not shared with teammates, users, other browsers, or devices.** Sessions, theme and filters retain their existing in-memory behavior. After reloading, sign in again to reopen saved Purchasing drafts. Draft subtotal is a positive whole-unit demo calculation only; it is not a final payable total. Demo input limits (50 lines, 100 saved drafts, 2,000-character notes, whole quantities up to 1,000,000) are local safety limits, not approved business rules.

## Approved Figma references

All four variants were inspected directly in file `tMWWOQTDuH2XsolSOPMaKH`:

| Screen | Desktop Light | Desktop Dark | Mobile Light | Mobile Dark |
| --- | --- | --- | --- | --- |
| P01 | 42:1300 | 42:1492 | 42:4432 | 42:4616 |
| P02 | 42:1610 | 42:1824 | 42:4720 | 42:4910 |
| P03 | 42:1964 | 42:2156 | 42:5020 | 42:5204 |
| P04 | 42:2274 | 42:2479 | 42:5308 | 42:5489 |
| P05 | 42:2610 | 42:2833 | 42:5590 | 42:5789 |
| P06 | 42:2982 | 42:3196 | 42:5908 | 42:6098 |
| P07 | 42:3336 | 42:3550 | 42:6208 | 42:6398 |
| P08 | 42:3690 | 42:3904 | 42:6508 | 42:6698 |

Also inspected Flow C 47:82, draft/validation/report/action-not-permitted feedback, supplier acceptance, four delivery notification variants, and invoice notification metadata. Existing logo, Inter fonts and exact exported shell icons are reused.

Visual adaptations: the existing profile/theme/logout shell is retained; History is an additional navigation item. Fictional data, derived counts, explicit unavailable actions and demo labels replace illustrative placeholders. Mobile stacks usable filters, forms and detail panels rather than rendering the static record-only preview. Comparison tables scroll inside their panel. Additional explanatory text and record pagination change panel heights. Feedback uses the approved centered rounded-card pattern. Prototype-only feedback-test links are omitted. This is not a pixel-identical reproduction of every static frame.

## Decisions still required

| Reference | Restricted behavior |
| --- | --- |
| TBD-03 | Approval/issuing authority and permission matrix: unavailable, never inferred from the role label |
| TBD-05/06 | PO exceptional transitions, acceptance/rejection/amendments/cancellation/closure: no mutations |
| TBD-11 | Incoming/reserved/open-order replenishment formula: no computed suggested quantity |
| TBD-12 | Quotes, tax, freight, discounts, rounding: demo line subtotal only; no final financial total |
| TBD-13 | Partial/damaged receipts and stock/closure posting: Warehouse owns this; read-only evidence |
| TBD-14 | Supplier-facing visibility: no Supplier portal or communication API |
| TBD-21/22 | Expenses, report inclusion, on-time/lead-time/performance definitions: no financial spend or reliability scores |

Final source review includes the interim SRS Purchasing FR-PUR-001 through FR-PUR-018 and current repository requirements/open decisions. Implemented browser behavior is a safe demo, not evidence of approved real transactions.

## Run and verify locally

From `src/frontend` in PowerShell, using existing installed dependencies:

```powershell
$env:VITE_APP_MODE = 'demo'
npm.cmd run dev
```

This explicitly selects mocks; no backend, PostgreSQL or Docker is required. Sign in using the existing fictional PurchasingManager demo account listed on the shared demo login. No account or credential changes are made here.

Switch to REAL in a separate process (stop/restart Vite):

```powershell
$env:VITE_APP_MODE = 'real'
npm.cmd run dev
```

REAL is the configuration default when no override exists. Existing API configuration/backend availability is required for real login. The Purchasing API currently supports persisted Drafts for P01/P03/P04/P05/P08 only; other routes show their missing integration requirements. Vite mode variables are compiled into a production build, so rebuild after changing them.

```powershell
npm.cmd run lint
node --test tests/*.test.ts
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Browser tests use Node 24 WebSocket/CDP and installed Chrome, without a new dependency. Start a dedicated headless Chrome on port 9227 with a temporary user-data directory (never your normal profile); run these sequentially from `src/frontend`:

```powershell
node tests/purchasing.browser.mjs
node tests/purchasing-workspace.browser.mjs
```

The first checks the original P01, six other roles and empty/error/REAL fixtures. The second checks all eight screens, widths 320/390/768/900/1024/1440, 32 theme screenshots, draft/notes persistence and reset, navigation, empty searches, corrupt storage, CSV download and isolated loading/error/empty/REAL fixtures. They clear only the dedicated test profile's localhost preview data. Screenshots are under `%TEMP%/aurevix-purchasing-complete-review/`. Tests use ports 4173/4175; run them sequentially. REAL regression uses `tests/purchasing-real.browser.mjs` with a separately built REAL production bundle previewed on port 4174, intercepted synthetic login/me responses and the same dedicated Chrome instance. It checks rejected login, verified profile and expired-session handling without contacting a live backend.

```powershell
$env:VITE_APP_MODE = 'real'
npm.cmd run build -- --outDir "$env:TEMP/aurevix-purchasing-final-review/real-dist"
npm.cmd run preview -- --host 127.0.0.1 --port 4174 --strictPort --outDir "$env:TEMP/aurevix-purchasing-final-review/real-dist"
# In another terminal, from src/frontend:
node tests/purchasing-real.browser.mjs
```

The browser tests also verify work-queue record counts, duplicate-line error focus, dialog Escape handling and preservation of source context when comparing a different product. Each CSV check uses a new temporary download folder, preventing a stale file from making a failed download appear successful. Strict TypeScript can be checked without changing shared configuration using `./node_modules/.bin/tsc.cmd --noEmit --project tsconfig.app.json --strict`.

Review corrections: the 100-entry storage limit counts first-time fixture overrides; source-reference validation is consistent on save and restore; impossible stored timestamps are rejected. Charts include recent weekly counts and an Earlier bucket for older records, so future local drafts remain counted. Dashboard queue links use the same fixture flags as their totals. Form errors expose field associations and receive focus after rendering; route headings receive focus; blank dialog padding does not dismiss the dialog. Search is explicitly unavailable on screens without list search. Legacy P01 wrapper/service/fixture exports remain used by regression tests; production uses PurchasingModule. The original 36 local SVG slots remain referenced; P10 Settings reuses the profile icon in its internal navigation and P10/P11 add separate exports. The identical Light/Dark avatar exports are retained intentionally for the theme asset naming contract.

## File inventory for this completion milestone

The P01 foundation remains in place. The following inventory compares the complete module with the original P01 snapshot:

| Change | Module-relative file |
| --- | --- |
| Created | `PurchasingModule.tsx` |
| Created | `components/FeedbackDialog.tsx` |
| Created | `components/WorkspaceUI.tsx` |
| Created | `domain.ts` |
| Created | `mocks/workspaceData.ts` |
| Created | `pages/HistoryPage.tsx` |
| Created | `pages/LowStockPage.tsx` |
| Created | `pages/OrderDetailsPage.tsx` |
| Created | `pages/ProposalsPage.tsx` |
| Created | `pages/PurchaseOrderEditor.tsx` |
| Created | `pages/ReportsPage.tsx` |
| Created | `pages/SupplierComparisonPage.tsx` |
| Created | `pages/pageTypes.ts` |
| Created | `services/workspaceService.ts` |
| Created | `tests/workspaceFixture.tsx` |
| Created | `utils/drafts.ts` |
| Created | `utils/workspace.ts` |
| Created | `workspace.css` |
| Modified | `PurchasingDashboard.tsx` |
| Modified | `README.md` |
| Modified | `components/PurchaseOrderList.tsx` |
| Modified | `components/PurchasingLayout.tsx` |
| Modified | `components/PurchasingWorkQueue.tsx` |

Outside the module: `src/frontend/src/App.tsx` changes only the prior approved Purchasing entry's import/component from PurchasingDashboard to PurchasingModule. `src/frontend/tests/purchasing-workspace.test.ts` and `src/frontend/tests/purchasing-workspace.browser.mjs` are new verification files. The prior P01 tests and assets are retained. `src/frontend/.gitignore` and shared App.css are byte-for-byte unchanged from this task's starting snapshot.

Verification: lint, 18 Node tests, DEMO and REAL production builds, original P01/other-role browser checks, and the all-screen workflow checks passed. REAL authentication was checked with intercepted synthetic responses; a live ASP.NET/Identity integration and actual supplier documents remain untested. Verification does not start containers, run migrations, or connect to remote databases.

## P09 Private Chat

Design sources: Desktop Light [1361:3868](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=1361-3868) and Desktop Dark [1361:4548](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=1361-4548), inspected directly. No P09 mobile frame was supplied: the responsive list/detail view is an adaptation, not a claimed mobile Figma implementation. Existing Purchasing desktop density, theme/logout and History navigation are retained; Unified Settings (P10) and Delivery Tracking (P11) are integrated in this workspace; their desktop-only behavior is preserved.

Open `#/purchasing/P09` using the Purchasing demo session, or choose **Chat** in the sidebar / mobile **More** menu. The contact directory, avatars, selected conversation, message bubbles and composer follow the supplied frames. Sample names and messages are fictional copies of design examples, not records from real user accounts. Chat quantities/dates are illustrative text and do not update authoritative POs or stock. Previews are derived from actual messages rather than the inconsistent preview sentence in the static frame. Extra demo/local-only labels, failure states and reset controls are intentional. Small-text contrast is increased slightly, including a darker blue for outgoing messages and dark-theme primary buttons.

Files: `chat/types.ts` defines the replaceable service contract; `chat/fixtures.ts` owns fictional contacts and messages; `chat/service.ts` handles demo persistence and explicit REAL unavailability; `chat/PrivateChatPage.tsx` and `chat/privateChat.css` implement the page. Route additions are in `domain.ts` and `utils/workspace.ts`; module entry and owned navigation are in `PurchasingModule.tsx` and `components/PurchasingLayout.tsx`. Two exported Figma chat SVGs are local assets. No dependency was added and no teammate chat hooks/components, shared authentication, App.tsx, backend, database or SignalR configuration was changed.

### Demo boundaries and persistence

- The demo directory is an explicit fictional allowlist, not the complete registered-user directory or a production permission matrix. Lookup matches username, case-insensitively, with an optional leading `@`. Self contacts are excluded. New chat reopens an existing contact thread instead of creating duplicates.
- Four seeded conversations match the design. The selected fixture retains its two sample unread messages until explicitly opened; opening clears the local unread count. This is not a server read receipt. No incoming replies, online state or cross-user delivery are simulated.
- **Send** saves an outgoing message locally, labelled **Local only ? not delivered**. Composer drafts are in memory, separate for each contact, and are not persisted until Send. Failed sends retain the text. Demo limits are 2,000 characters and 200 messages per contact; these are local safety limits, not finalized backend policy.
- Versioned storage keys begin `aurevix.purchasing.private-chat.v1:` and include the demo user's ID and username. They contain messages and local unread counts only, never passwords/JWTs. Shape, ownership, contact references, duplicate IDs, message size, timestamps, origin and unread bounds are validated. Sample incoming messages must match fixtures; restored local messages must be outgoing.
- Invalid or unreadable saved data is not silently overwritten. The warning explains that changes remain in memory until reset. Quota errors keep the current session usable and disclose the failure.
- **Reset Chat Demo** requires confirmation and removes only this identity's chat key. Purchasing draft reset remains separate. Neither reset clears other module/identity data. If storage cannot be cleared, a warning explains that old messages may return.
- Browser storage is neither shared nor an access-control boundary. It can be read/modified by scripts on the same origin. Use fictional content only. There is no end-to-end encryption claim.

### REAL integration dependencies

`PrivateChatService` provides load, authorized username search, open, send, mark-read and reset operations. The REAL adapter rejects every operation explicitly and never calls a guessed endpoint or substitutes demo records. REAL Purchasing users enter the Purchasing workspace, where P09 displays an explicit unavailable state until the shared chat contract exists.

Before enabling REAL chat, coordinate with authentication/shared chat/Supplier owners on:

1. Server-enforced directory visibility (TBD-03/14) and authenticated participant-only conversation/message access. A user-supplied role or contact ID must never grant permission.
2. Approved DTOs, identity mapping, one-to-one uniqueness, history pagination, length limits, server timestamps and unread/read-cursor semantics.
3. Message submission acknowledgement, retry/idempotency and error contracts; only an actual server acknowledgement may report a real send.
4. Authenticated SignalR hub/event contracts, group membership checks, reconnection and logout cleanup. Hub routes and event names remain undecided.
5. Retention, privacy, notification visibility and deployment policies. No chat endpoint, hub, package or database schema has been invented here.

### P09 verification

From `src/frontend`, with existing dependencies:

```powershell
node --test tests/*.test.ts
./node_modules/.bin/eslint.cmd src/modules/purchasing
./node_modules/.bin/tsc.cmd --noEmit --project tsconfig.app.json --strict
$env:VITE_APP_MODE = 'demo'
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
# In another terminal, with a dedicated headless Chrome profile on port 9227:
node tests/purchasing-chat.browser.mjs
node tests/purchasing-workspace.browser.mjs
```

The isolated `tests/chatFixture.tsx` entry exercises loading, failure/retry, empty conversations, search failure, send failure, denied/corrupt storage and REAL unavailability; it is not imported into production. Browser tests use fictional demo credentials imported from the shared fixture, inspect zero API requests and preserve unrelated storage keys. Run browser tests sequentially; the fixture server uses port 4175. P09 screenshots are written to `%TEMP%/aurevix-p09-review/`. Live cross-account delivery and SignalR cannot be tested until the shared backend exists. Run `VITE_APP_MODE=real` production build separately to verify compilation; this does not make chat available.

P09 verification result: all 30 Node tests pass (including nine chat tests), Purchasing-only lint and strict TypeScript pass, and DEMO/REAL production builds pass. P09 and P01-P08 browser suites pass, including zero demo API requests. Repository-wide lint currently reports 17 pre-existing errors in Branch, Branch Staff and Supplier; those files were not modified. The existing production bundle-size warning remains.
