# Purchasing Manager frontend (P01-P09)

This module extends the existing React application. Only PurchasingManager **DEMO** sessions enter it through the approved App.tsx integration. Shared login/password handling, JWT verification, logout state, other roles, backend, migrations and Docker are preserved. REAL login remains on the existing shared account screen. The replaceable REAL Purchasing adapter explicitly rejects operations until approved API contracts exist; it never falls back to mocks or invents endpoints.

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
- `pages/`: one component per P02-P08 plus common typed page props.
- `components/`: existing shell/icons/P01 controls plus reusable filters, pagination, detail panels and accessible native dialogs.
- `domain.ts`, `types.ts`: typed records, routes, draft input and replaceable service contracts.
- `mocks/dashboardData.ts`, `mocks/workspaceData.ts`: fictional Sri Lankan supplier/warehouse/product records; no fixtures in components.
- `services/workspaceService.ts`: isolated DEMO persistence and explicit unavailable REAL adapter.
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

REAL is the configuration default when no override exists. Existing API configuration/backend availability is required for real login; Purchasing APIs are not implemented by this task. Vite mode variables are compiled into a production build, so rebuild after changing them.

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

Review corrections: the 100-entry storage limit counts first-time fixture overrides; source-reference validation is consistent on save and restore; impossible stored timestamps are rejected. Charts include recent weekly counts and an Earlier bucket for older records, so future local drafts remain counted. Dashboard queue links use the same fixture flags as their totals. Form errors expose field associations and receive focus after rendering; route headings receive focus; blank dialog padding does not dismiss the dialog. Search is explicitly unavailable on screens without list search. Legacy P01 wrapper/service/fixture exports remain used by regression tests; production uses PurchasingModule. All 36 local SVG slots are referenced. The identical Light/Dark avatar exports are retained intentionally for the theme asset naming contract.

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

Design sources: Desktop Light [1361:3868](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=1361-3868) and Desktop Dark [1361:4548](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH?node-id=1361-4548), inspected directly. No P09 mobile frame was supplied: the responsive list/detail view is an adaptation, not a claimed mobile Figma implementation. Existing Purchasing desktop density, theme/logout and History navigation are retained; Profile/Settings/Delivery Tracking from the surrounding design are outside this task and have not been implemented.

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

`PrivateChatService` provides load, authorized username search, open, send, mark-read and reset operations. The REAL adapter rejects every operation explicitly and never calls a guessed endpoint or substitutes demo records. P09 does not change the existing shared App routing: REAL users retain the current account screen until the shared owner integrates real Purchasing routes.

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
