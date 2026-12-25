# Admin A11 — Private Chat

> **Historical milestone.** The Admin role now uses the shared chat screen (`src/frontend/src/modules/shared/chat/`) in Demo and Real Mode. The separate Admin chat screen, its style sheet and its browser script described below were removed. See [Shared Portal Modules](shared-portal-modules.md).

Implemented on `feature/admin-private-chat`, starting at `d6debc1`. A09 is absent from this branch and was not recreated. No authentication, backend, Purchasing implementation, dependencies, or other role modules were changed.

## Design references inspected

The Figma design-to-code skill was used to inspect screenshots and design context for all four frames in [AUREVIX](https://www.figma.com/design/tMWWOQTDuH2XsolSOPMaKH).

| Screen | Light | Dark |
| --- | --- | --- |
| Private Chat | `1233:3523` | `1233:3796` |
| Start a Private Chat | `1233:4069` | `1233:4094` |

The desktop layout retains the 346px directory, 746px conversation, 684px panels, 16px gap and 220×44px New Chat action at 1440px. Existing Admin SVGs, logo, Inter, tokens, sidebar and header are reused; no new assets or packages were needed. Mobile shows the directory or conversation with a Conversations back button. The existing mobile Admin menu provides navigation. Dialogs can scroll within shorter viewports.

Intentional differences from the illustrations:

- Fictional/sample/session-only labels and explicit no-delivery/no-E2EE wording replace unenforced production privacy claims. Every bubble distinguishes Sample from Local only / not delivered.
- The current login registry contains `nimal.kariyawasam`; it has no `dilini.fernando` or `amaya.perera` login. A05 has no registered username for Dilini and its Amaya record is pending. Those conversation slots therefore use existing registered Branch Manager and Warehouse Manager demo identities. Demo Supplier uses the actual registered Supplier username, `amaya.nawarathne`, rather than an invented `demo.supplier` account.
- Latest-message previews come from the actual final message, rather than the inconsistent Nimal preview in the illustration. Directory times are actual sample/local times in Asia/Colombo, not hardcoded Yesterday/Mon/Sun labels.
- Native keyboard focus outlines, validation feedback, empty/error states and responsive layouts extend the desktop prototypes. The low-contrast “User Actions” artifact in the main frame is not a working chat action and was omitted.

## Navigation and state

The sidebar Chat control opens exactly `#/admin/chat`, with Chat active. Direct links, browser Back/Forward and the existing skip link work. Unknown suffixes, query strings and case variants continue to fall back to Dashboard. Existing destinations and Dashboard quick-action boundaries are unchanged; A09 remains unavailable.

`AdminDashboard` owns the service and `{ search, selectedId, drafts }` for the lifetime of its authenticated session. Messages, selected contact, directory search and per-contact drafts survive navigation through the other Admin pages. A04 settings drafts, A06 location state, A07/A08 product/reference state and A10 filters retain their existing owners. A04's `useAdminAppearance` remains the only Admin appearance mechanism: Light/Dark, System media changes and explicit header overrides apply to A11.

The existing `App.tsx` Demo Admin guard and Purchasing-first role priority were not changed. Logout unmounts the Admin workspace and clears its hash through the existing callback. Reload requires login again. Both discard A11 local messages and drafts. Theme behavior remains governed by the existing app/hook.

## P09 reuse and privacy boundary

P09's `ChatContact`, `ChatMessage`, `ChatConversation`, `ChatSnapshot`, `PrivateChatService` contract and exported **2,000-character** message limit are reused. A11 adds a mode discriminator and optional local request ID to the compatible service. It uses the same `sample` / `local-only` origins and 200-message conversation limit.

P09's existing adapter stores readable JSON in identity-keyed `localStorage`. It also uses its own fictional contact allowlist, not the login registry. Reusing that persistence or its contacts would conflict with A11's privacy and registered-account requirements. A11 therefore uses **session-owned memory only**, never reads or writes either browser storage API, never reads another account's P09 records and never calls P09's factory. No P09 code or data was edited. Extracting a broader common messaging implementation would require coordinated work with the Purchasing owner.

Every A11 service operation checks the captured session mode, Admin role and canonical registered Demo Admin identity before exposing any data. Recipients come from a finite allowlist joined to the current demo login registry, excluding self. This list is a presentation boundary, **not a production permission matrix**. A05 invitations or custom roles do not create authenticated messaging accounts. Session/input/output snapshots are isolated; callers cannot alter fixtures or elevate an already captured non-Admin identity.

The Admin chat page remains a Demo-only UI and does not use the shared Real chat adapter. A separate shared API now exists at `api/chat`; it permits any authenticated active user with completed account setup and an Identity role to find another eligible user and start a private conversation. The Admin page has not been connected to that API, so its Real route continues to show unavailable rather than silently substituting demo data. The shared API enforces participant-scoped history and sending; this does not add cross-account access to Admin's demo fixtures or implement encryption, receipts, presence, or SignalR.

## Interaction behavior

- Conversation search matches registered username or fictional display name, ignoring case and an optional leading `@`. Counts derive from all conversations; filtering has an explicit no-results state. Lists sort by actual latest-message time.
- Opening a conversation acknowledges its unread sample count. Initial Nimal unread count 2 is part of the labeled sample preview; counts are state-derived thereafter. Local outgoing messages clear unread and update latest preview/time. No simulated incoming messages are generated.
- New Chat starts with an empty username. Blank, invalid, self and unknown/unpermitted lookups cannot start a chat. A single result can be started directly; multiple results require selection. Starting an existing contact reopens its one-to-one conversation. Cancel/Escape creates nothing; opening from the dialog clears an old directory search so the conversation remains findable.
- Dialogs reuse `AdminDialog`, trap Tab/reverse Tab, restore focus, and provide accessible labels/errors. Arrow/Home/End keys select directory and lookup entries. Focus moves after React commits enabled controls, avoiding a race with disabled composer fields.
- Sending trims outer whitespace, rejects blank and over-limit text, preserves failed drafts and adds a timestamped outgoing local-only message. The native textarea enforces its limit. A synchronous busy guard and a session-local request ID suppress accidental double submits; retrying an identical request does not append it again. Deliberately sending the same text later with a new request is allowed. The 200-message cap rejects additional messages without deleting history.
- No conversation deletion, attachments, real user invitation, message editing or delivery controls were added.

## Complete changed-file list

Paths below are relative to the repository root. All are unstaged.

| File | Purpose |
| --- | --- |
| `src/frontend/src/modules/admin/pages/AdminDashboard.tsx` | Session-owned A11 adapter/view and rendering |
| `src/frontend/src/modules/admin/types/accessTypes.ts` | Chat route type |
| `src/frontend/src/modules/admin/utils/access.ts` | Exact Chat hash parsing |
| `src/frontend/src/modules/admin/components/AdminChrome.tsx` | Chat navigation/active state and inactive Users icon |
| `src/frontend/src/modules/admin/chat/AdminPrivateChat.tsx` | Directory, history, composer and UI states |
| `src/frontend/src/modules/admin/chat/StartPrivateChat.tsx` | Registered username dialog |
| `src/frontend/src/modules/admin/chat/privateChat.css` | Scoped Light/Dark and responsive styles |
| `src/frontend/src/modules/admin/chat/types.ts` | P09-compatible Admin contracts |
| `src/frontend/src/modules/admin/chat/data.ts` | Registry-backed fictional fixtures |
| `src/frontend/src/modules/admin/chat/service.ts` | Guarded memory adapter and send idempotency |
| `src/frontend/src/modules/admin/chat/utils.ts` | Username validation, search/order and time formatting |
| `src/frontend/src/modules/admin/chat/tests/chatFixture.tsx` | Isolated error/empty/Real browser entry; excluded from the app bundle |
| `src/frontend/tests/admin-chat.test.ts` | 15 A11 service/route/privacy tests |
| `src/frontend/tests/admin-chat.browser.mjs` | A11 browser, accessibility and failure checks |
| `src/frontend/tests/admin.browser.mjs` | Dashboard regression now expects Chat enabled |
| `docs/admin-private-chat.md` | Implementation, boundaries and verification |
| `docs/README.md` | Link to this document |

The root untracked `package-lock.json` was not changed or staged. Starting SHA256: `1A393FEC22FB3940B6EB383E710CB316D2BC207ACD1D1D974B3A6882F8328888`. No branches, commits, merges, pushes or deployments were created.

## Verification

Run from `src/frontend` in PowerShell. Set `VITE_APP_MODE` explicitly because a local `.env.local` may override a Vite `--mode` name:

```powershell
$env:VITE_APP_MODE = 'demo'
npm run build
npx eslint src/App.tsx src/layouts src/modules/admin
node --test
$env:VITE_APP_MODE = 'real'
npm run build -- --outDir node_modules/.tmp/admin-chat-real-build
```

Browser checks require a Demo production preview on 4173, a Real production preview on 4174 and isolated Chrome debugging on 9227. Run the scripts sequentially because they share a debug tab. `admin-chat.browser.mjs` temporarily starts its isolated Vite fixture on 4175 and closes it afterward. Test fixtures do not change application authentication or provide production routes.

Final results (2026-10-27):

| Check | Result |
| --- | --- |
| Demo `npm run build`, explicit `VITE_APP_MODE=demo` | Exit 0; 249 modules; JS 841.01 kB / gzip 217.30 kB |
| Real build to `node_modules/.tmp/admin-chat-real-build`, explicit `VITE_APP_MODE=real` | Exit 0; 249 modules; JS 841.01 kB / gzip 217.31 kB |
| Scoped ESLint, also including the new A11 test files | Exit 0; 0 errors, 0 warnings |
| `node --test` | **124 passed, 0 failed, 0 skipped**; includes 15 new A11 tests and existing P09/auth/Admin regressions |
| `node tests/admin-chat.browser.mjs` | Passed; all nine widths **320, 390, 600, 768, 900, 901, 1024, 1280, 1440** in both themes; System + OS/header changes; mobile conversation/back; keyboard dialogs/menus; desktop panel geometry and all five initial bubbles fitting; no horizontal page overflow |
| Existing Admin browser scripts | **7 passed**: `admin.browser.mjs`, `admin-access.browser.mjs`, `admin-settings.browser.mjs`, `admin-locations.browser.mjs`, `admin-products.browser.mjs`, `admin-references.browser.mjs`, `admin-reports.browser.mjs` |
| Existing Purchasing Demo browser scripts | **6 passed**: `purchasing.browser.mjs`, `purchasing-workspace.browser.mjs`, `purchasing-integration.browser.mjs`, `purchasing-account.browser.mjs`, `purchasing-chat.browser.mjs`, `purchasing-delivery.browser.mjs` |
| Real authentication browser regression | `purchasing-real.browser.mjs` passed twice, with `AUREVIX_TEST_ROLE=Admin` and `PurchasingManager`; rejected login, actual login/me request paths, account destination, verification and expired-session clearing preserved |
| Git/lockfile checks | Correct branch; no staged changes; `git diff --check` clean; root lockfile SHA256 unchanged |

The Real authentication browser runs intercept synthetic API responses; **no live API or database was contacted or validated**. The isolated A11 fixture separately verifies unavailable Real messaging and denied non-Admin service access without returning contacts/messages. Demo browser suites report zero API requests. A11 also reports zero runtime exceptions and verifies that both browser storage APIs remain unchanged.

Review screenshots are in `%TEMP%\aurevix-admin-chat-review`, including initial desktop/unread, both themes at each width, mobile conversations, both Start Chat dialogs, responsive dialogs and empty/Real/denied states. Light/Dark desktop, dialog and narrow layouts were visually inspected against the four Figma references.

Verification found and fixed an intermittent mobile focus race and a test-fixture export lint error. There are no remaining check failures. Both builds retain Vite's warning about the shared application's single JS chunk exceeding 500 kB; this task did not restructure unrelated application loading. Real messaging and production authorization/delivery remain unsupported as described above.

For manual review, keep the Demo preview on `http://127.0.0.1:4173`, sign in with the existing public Admin demo credentials and choose **Chat**. No publish or Git action is needed.
