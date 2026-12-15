# Shared portal modules

## Architecture and scope

The public entry point is `src/frontend/src/modules/shared/index.ts`. Shared pages render caller-supplied values and invoke callbacks; authorization, account identity, persistence, demo fixtures and API calls remain role-owned. Importability alone is not a completed role integration. The table below describes the existing route wiring in this source snapshot, not a claim that every role has a live backend.

```text
src/frontend/src/modules/shared/
  chat/       ChatPage.tsx, types.ts, chat.css
  profile/    ProfilePage.tsx, ReadOnlyDetailsGrid.tsx, types.ts
  settings/   SettingsPage.tsx, ChangePassword.tsx, AppearanceOptions.tsx, types.ts
  styles/     shared.css
  index.ts
```

Use existing role shell/navigation and shared pages inside its content area. Shared styling maps the existing Branch, Branch Staff, Warehouse, Warehouse Staff, Purchasing, Supplier and Admin theme tokens at the page root. It does not change their business dashboards.

## Actual route integration

| Role | Chat | Profile | Settings | Route adapter(s), relative to `src/frontend/src/modules` |
|---|---|---|---|---|
| Admin | Existing Demo UI; shared Real API not wired into this route | Combined account page (shared settings account fields) | Shared; retains Admin password dialog | `admin/chat/SharedAdminChat.tsx`, `admin/AdminAccountSettings.tsx` |
| Branch Manager | Shared Demo/Real | Shared Demo/Real; protected employment extension in Real | Shared Demo/Real; shared password form in Real | `branch/pages/ChatPage.tsx`, `branch/real/BranchChat.tsx`, `branch/pages/ProfilePage.tsx`, `branch/real/PersonalProfile.tsx`, `branch/pages/SettingsPage.tsx`, `branch/real/RealBranchSettings.tsx`, `branch/real/PasswordSettings.tsx` |
| Branch Staff | Shared Demo/Real | Shared Demo/Real | Shared Demo/Real; shared password form in Real | `branchStaff/pages/Chat.tsx`, `branch/real/BranchChat.tsx`, `branchStaff/pages/Profile.tsx`, `branch/real/PersonalProfile.tsx`, `branchStaff/pages/Settings.tsx`, `branch/real/RealStaffSettings.tsx` |
| Warehouse Manager | Shared Demo | Shared Demo | Shared Demo | `warehouse/pages/{ChatPage,ProfilePage,SettingsPage}.tsx` |
| Warehouse Staff | Shared Demo | Shared Demo | Shared Demo | `warehouseStaff/pages/{Chat,Profile,Settings}.tsx` |
| Purchasing Manager | Shared Demo; Real uses the shared role-neutral REST API and application-wide active-user directory | Shared Demo; Real identity profile unavailable | Shared Demo; Real uses shared shell with existing revision-aware preferences form | `purchasing/chat/SharedPrivateChatPage.tsx`, `purchasing/account/{AccountPages,AccountWorkspace}.tsx`, `purchasing/pages/RealPurchasingPreferencesPage.tsx` |
| Supplier | Shared Demo; an eligible active Supplier Identity user is permitted by the shared Real API, but the Supplier page is not wired to it | Shared Demo (no photo persistence) | Shared Demo | `supplier/SupplierSharedPages.tsx` |

Warehouse Manager/Staff and Supplier have no equivalent Real portal routes in the current application. The shared private-chat API policy is approved for all eligible active Identity users regardless of role; it does not grant access to conversations unless the caller is a participant. Existing role-owned chat pages have not been replaced or connected automatically. Admin uses one combined profile/settings route; its existing password dialog is intentionally retained. Purchasing Real P10 keeps its specialized preferences controls, revision checks and validation as a shared settings extension. Legacy files outside these routes are not removed merely because names are similar; review imports and teammate ownership before deletion.

## Backend integration (separate from UI)

| Role | Chat | Profile | Settings | Password | Outstanding |
|---|---|---|---|---|---|
| Admin | Demo UI; shared REST API available but not wired to Admin route | Existing account settings service (combined) | Existing account service; Real notifications unavailable | Existing Admin service/dialog | Owner-coordinated shared chat UI adapter and notification preferences |
| Branch Manager | Branch workspace messages | Personal details and manager-only employment | Branch settings | `/api/branch/me/change-password` | HR record population and live end-to-end regression |
| Branch Staff | Branch workspace messages | Branch personal details | Branch settings | `/api/auth/change-password` | Live end-to-end regression |
| Warehouse Manager | Demo store | Demo store | Demo store/theme | Unavailable | Authorized Real portal and APIs |
| Warehouse Staff | Demo store | Demo store | Demo store/theme | Unavailable | Authorized Real portal and APIs |
| Purchasing Manager | Shared Demo; shared REST API for all eligible active roles | Demo account only | Real P10 preferences; Demo account | Unavailable | Other role-owned chat UI adapters, Real identity profile/password; notification delivery |
| Supplier | Local Demo UI; shared REST API permits eligible active Supplier Identity accounts | Local Demo fields | Local Demo fields/theme | Unavailable | Supplier Real portal and APIs, Identity-to-Supplier master linkage, chat UI adapter, photo persistence |

The shared chat REST API enforces authenticated active-user eligibility and conversation-participant authorization server-side. UI configuration is not an authorization boundary. The shared API does not expose Supplier master-record names because no Supplier-to-Identity relationship exists in the current backend.

## Integration examples

These are examples of caller-supplied values, not new API contracts. Use the authenticated role's existing service or explicit Demo adapter. Do not pass fabricated values into genuine Real Mode. Mount role/account adapters with a stable account-specific key when the authenticated identity changes.

```tsx
import { ChatPage, ProfilePage, SettingsPage } from '../../shared'
import type { SharedProfileAdapter, SharedSettingsAdapter } from '../../shared'

<ChatPage
  conversations={authorizedConversations}
  contacts={authorizedContacts}
  deliveryMode="live"
  service={{ sendMessage: (id, text) => roleChatService.send(id, text) }}
/>

const profileAdapter: SharedProfileAdapter = {
  state: 'ready',
  account: { name: currentAccount.name, role: currentAccount.role },
  sections: [{ id: 'personal', title: 'Personal information', fields: [
    { key: 'name', label: 'Full name', value: currentAccount.name, required: true },
  ] }],
  avatarEditable: false,
  onSave: async values => { await roleProfileService.save({ name: values.name }) },
}
<ProfilePage adapter={profileAdapter}/>

const settingsAdapter: SharedSettingsAdapter = {
  account: [{ key: 'username', label: 'Username', value: currentAccount.username, readOnly: true }],
  theme: { value: theme, options: ['light', 'dark'], supported: true, onChange: saveTheme },
  password: { supported: false, unavailableMessage: 'No authorized password service is available.' },
}
<SettingsPage adapter={settingsAdapter}/>
```

- Chat: role-owned adapters must supply only data permitted by their API. The shared `/api/chat` adapter instead uses the approved application-wide active-user directory and participant-only conversation access; it has no role, location or business-relationship filter. `deliveryMode` defaults to `local`; set `live` only for a real delivery operation. Loading and unavailable states hide the composer and new-chat action. A failed send preserves the draft. Optional select/add callbacks are role-owned. A callback returning `false` is not a successful send.
- Profile: use `state` (`loading`, `error`, `unavailable`, `ready`), `sections`, and an authorized `onSave`. Mark unsupported fields read-only or omit them. Set `avatarEditable: false` if the adapter does not persist images. Optional `onChange`/`onAvatarChange` support an owning page's draft guard. Throw on failed persistence; do not resolve a failed save as success. `ReadOnlyDetailsGrid` and `extension` support protected employment information without exposing a new endpoint.
- Settings: use account fields, theme, notification capabilities, password adapter and optional role-specific `extension`. `onChangeAccount` receives the complete current field draft; use one atomic update. `dirtyMessage` is owned by the role, not globally tied to Admin. Throw on unsuccessful saves. An unsupported password service must not provide a simulated successful callback.
- ChangePassword: `supported`, an authorized `changePassword(current, next)` callback, optional rules/strength and `signsOut`. Branch Manager passes the manager-specific backend; other roles must not call that endpoint unless explicitly authorized. The callback owns session changes and must reject errors. The UI does not store passwords in fixtures or local storage.

For another role: verify its permission contract, adapt its existing service, keep its route/shell, add tests for field permissions, session ownership, unavailable behavior and persistence. Shared component changes then apply to those routes using the component. Keep Demo fixtures local; never automatically fall back to them in Real Mode.

## Verification commands

From `src/frontend`:

```sh
npm test
npm run test:typecheck
npm run lint
VITE_APP_MODE=real npm run build
VITE_APP_MODE=demo npm run build
```

In separate terminals, start a local Vite Real dev server and run the mocked browser tests with an installed Playwright-compatible Chromium. All `/api/**` traffic in these tests is intercepted; do not point them at shared Neon.

```sh
VITE_APP_MODE=real npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
AUREVIX_FRONTEND_URL=http://127.0.0.1:5173 AUREVIX_BROWSER_PATH=/usr/bin/chromium node tests/branch-manager-layout.browser.mjs
AUREVIX_FRONTEND_URL=http://127.0.0.1:5173 AUREVIX_BROWSER_PATH=/usr/bin/chromium node tests/branch-manager-password.browser.mjs
```

Use the actual executable path or omit `AUREVIX_BROWSER_PATH` to use a locally installed Playwright Chromium. The layout fixture uses domain/path cookie parameters with Secure, HttpOnly and SameSite Strict, and verifies the restore request carries the fixture cookie. No production auth security is weakened. Browser results must be reported separately from compilation and SSR/component tests. Backend regression tests require a disposable local test database and the project .NET SDK; never use the shared Neon connection for automated tests.
